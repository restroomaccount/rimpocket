/**
 * 爆裂魔導士の魔法（囁き・祈り・詠唱・念じる・エクスプロージョン）。
 * - 囁き: 状態効果 'whisper'（攻撃魔法のダメージ↑。spellHit で掛ける）
 * - 祈り: 状態効果 'shield'（amt = 残りの吸収量。土台B。hurtColonist/hurtEnemy/hurtAnimal で先に吸収）
 * - 詠唱: 状態効果 'chant'（消費マナ↓。magic.ts の spellCost）
 * - 念じる: 状態効果 'bind'（その場から動けない。移動の倍率0。土台C）
 * - エクスプロージョン: 残りのマナをすべて使う超広範囲の爆発。ダメージは敵だけ、地形・建物は全部壊す。使ったあと 'exhaust'（疲れ）
 */
import { wakeNear } from './outsider';
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import {
  EXHAUST_MOVE, EXHAUST_WORK, SPELL_BY_KEY, TICKS_PER_SEC, bindEffect, chantEffect, explosionEffect, prayEffect, whisperEffect,
} from '../data/spells';
import { TICKS_PER_HOUR } from '../core/time';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { beginCast, cannotCast, profOf, type Mage } from './magic';
import { foesAll } from './necro';
import { spellHit } from './spellcast';
import type { World } from './world';

const buff = (u: Buffed, key: string) => u.buffs?.find((b) => b.key === key);
const inSquare = (o: { x: number; y: number }, x: number, y: number, r: number) => Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r;
const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o;

/** 囁き: 攻撃魔法のダメージの倍率 */
export function whisperMult(u: Buffed): number {
  const b = buff(u, 'whisper');
  return b ? 1 + whisperEffect(b.power).dmg : 1;
}
/** 詠唱: 消費マナの減り（0..1） */
export function chantCut(u: Buffed): number {
  const b = buff(u, 'chant');
  return b ? chantEffect(b.power).cut : 0;
}
/** 念じる・疲れ: 移動の倍率 */
export function blastMove(u: Buffed): number {
  if (!u.buffs) return 1;
  if (buff(u, 'bind')) return 0;
  return buff(u, 'exhaust') ? EXHAUST_MOVE : 1;
}
/** 疲れ: 作業の倍率 */
export function exhaustWork(u: Buffed): number {
  return u.buffs && buff(u, 'exhaust') ? EXHAUST_WORK : 1;
}
/** 祈りのシールドで先に吸収して、残りのダメージを返す */
export function shieldAbsorb(u: Buffed, dmg: number): number {
  const b = u.buffs && buff(u, 'shield');
  if (!b || dmg <= 0) return dmg;
  const take = Math.min(b.amt ?? 0, dmg);
  b.amt = (b.amt ?? 0) - take;
  if (b.amt <= 0) u.buffs = u.buffs!.filter((x) => x !== b);
  return dmg - take;
}

/** 自分にかける爆裂魔導士の魔法（castSpell から） */
export function castBlastSelf(u: Mage, w: World, key: string, p: number): void {
  const pawn = u as unknown as Buffed & { x: number; y: number };
  if (key === 'whisper') addBuff(pawn, 'whisper', w.tick, Math.round(whisperEffect(p).secs * TICKS_PER_SEC), p);
  else if (key === 'chant') addBuff(pawn, 'chant', w.tick, Math.round(chantEffect(p).secs * TICKS_PER_SEC), p);
  else if (key === 'pray') {
    const e = prayEffect(p);
    pawn.buffs = (pawn.buffs ?? []).filter((b) => b.key !== 'shield' && b.until > w.tick);
    pawn.buffs.push({ key: 'shield', until: w.tick + Math.round(e.secs * TICKS_PER_SEC), power: p, amt: e.shield });
  }
  w.effects.push({ x1: pawn.x, y1: pawn.y, x2: pawn.x, y2: pawn.y, kind: key === 'pray' ? 'shield' : 'spell', until: w.tick + 40, r: 0.8 });
}

/** 爆裂魔導士の狙う魔法（applySpell から）。使えなければ false */
export function applyBlastSpell(mage: Mage, w: World, key: string, p: number, t: { x: number; y: number }): boolean {
  const u = mage as Unit;
  if (key === 'bind') {
    const e = bindEffect(p);
    const ticks = Math.round(e.secs * TICKS_PER_SEC);
    for (const f of foesAll(w, u)) {
      if (!inSquare(f, t.x, t.y, e.radius)) continue;
      addBuff(f, 'bind', w.tick, ticks, p);
      f.path = [];
      f.emote = { text: '🔒', until: w.tick + 60 };
    }
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'bind', until: w.tick + 50, r: e.radius });
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
    return true;
  }
  if (key === 'explosion') return explode(u, w, p, t);
  return false;
}

/** エクスプロージョンの強さの倍率（今のマナと詠唱から。UI とテスト用） */
export function explosionScale(u: Mage): number {
  const m = u.magic!;
  return m.mana / (1 - chantCut(u as unknown as Buffed)) / 100;
}

function explode(u: Unit, w: World, p: number, t: { x: number; y: number }): boolean {
  const e = explosionEffect(p);
  const r = e.radius;
  const scale = explosionScale(u);
  wakeNear(w, t.x, t.y, r * scale);
  const wm = whisperMult(u);
  // 敵へのダメージ（中心ほど強い。端は×0.6）。体の部位に散らすため3回に分ける
  for (const f of foesAll(w, u)) {
    if (!inSquare(f, t.x, t.y, r)) continue;
    const d = Math.max(Math.abs(f.x - t.x), Math.abs(f.y - t.y));
    const dmg = e.dmg * scale * (1 - 0.4 * (d / Math.max(1, r)));
    for (let k = 0; k < 3; k++) {
      if (isAnimal(f)) {
        if (f.gone) break;
        hurtAnimal(w, f, Math.max(1, Math.round((dmg / 3) * wm * (0.8 + w.rng.next() * 0.4))), u, 'burn');
      } else {
        if ((f as { gone?: boolean }).gone || !(isColonist(f) ? w.colonists.includes(f) : w.enemies.includes(f as never))) break;
        spellHit(w, u, f as Unit, dmg / 3, 'burn', true);
      }
    }
  }
  // 地形と建物: 範囲の物（木・作物・壁・家具・床・設計図）はすべて吹き飛び、自然の岩壁は岩の地面になる
  let things = 0, rocks = 0;
  for (const th of [...w.things.values()]) {
    if (!inSquare(th, t.x, t.y, r) || !w.things.has(th.id)) continue;
    w.removeThing(th.id);
    if (!th.bp) {
      w.dropCraftContents(th);
      if (th.buried) w.dropCorpse(th.x, th.y, th.buried.def, th.buried.name, 20);
      if (THING_BY_KEY[th.def].category !== 'plant' && THING_BY_KEY[th.def].category !== 'crop') things++;
    }
  }
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = t.x + dx, y = t.y + dy;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      if (TERRAINS[w.map.tiles[i]].hp && w.damageRock(i, 1e9)) rocks++;
    }
  }
  w.structureVersion++;
  w.decorVersion++;
  w.version++;
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'explosion', until: w.tick + 90, r });
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 20 });
  w.onLog(`💥 エクスプロージョン！${things ? `建物・家具${things}個が吹き飛び、` : ''}${rocks ? `岩壁${rocks}マスが崩れた` : '大地がえぐれた'}`);
  // 使ったあとは疲れる
  addBuff(u, 'exhaust', w.tick, Math.round(e.tiredHours * TICKS_PER_HOUR), p);
  return true;
}

/** 戦闘中の自動使用（tryCombatSpell の最初）: 囁き・詠唱・祈り（かかっていなければ）→ 念じる（動ける敵に）。始めたら true */
export function tryBlastInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  const near = dist(u, foe);
  for (const k of ['pray', 'whisper', 'chant'] as const) {
    const s = m.spells[k];
    if (!s?.auto || cannotCast(u, w, k)) continue;
    const bk = k === 'pray' ? 'shield' : k;
    if (buff(u, bk)) continue;
    if (near > (k === 'pray' ? 10 : 14)) continue;
    if (beginCast(u, w, k)) return true;
  }
  const s = m.spells.bind;
  if (s?.auto && !cannotCast(u, w, 'bind') && !buff(foe, 'bind')) {
    const e = bindEffect(profOf(m, 'bind'));
    if (dist(u, foe) <= e.range && dist(u, foe) > 3 && hasLOS(w, u, foe) && beginCast(u, w, 'bind', { x: foe.x, y: foe.y })) return true;
  }
  return false;
}
/** 自動で使う爆裂魔導士の魔法の射程（念じる） */
export function blastAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m?.spells.bind?.auto) return 0;
  return bindEffect(profOf(m, 'bind')).range;
}
/** エクスプロージョンの最低マナ（詠唱で減る） */
export function explosionMinMana(u: Mage): number {
  return SPELL_BY_KEY.explosion.cost * (1 - chantCut(u as unknown as Buffed));
}
