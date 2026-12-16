/**
 * 赤魔道士の魔法（リターン・アイスフレア・ドレインスラスト・カオスポータル・メモライズ）。
 * - リターン: 住人か家畜（ユーザー決定）のそばへ移る。見えていなくてよい・距離無制限（土台H）
 * - アイスフレア: 範囲の敵に小さな凍傷＋「燃えている」状態効果（'ablaze'。毎秒やけど。tickAblaze）、範囲に雪（火は消える）
 * - ドレインスラスト: となりの敵へ物理の一撃、与えた傷の一部ぶん自分の傷を治す（土台G の吸収）
 * - カオスポータル: 資材だけ（ユーザー決定）がランダムに落ちてくる（CHAOS_TABLE）
 * - メモライズ: 覚えていない魔法を、すべての魔法から（ユーザー決定）ランダムに1つ、熟練度0で覚える。何度でも（待ち10→5日）
 */
import { CHAOS_TABLE, SPELLS, SPELL_BY_KEY, TICKS_PER_SEC, chaosEffect, drainEffect, iceflareEffect } from '../data/spells';
import { ITEM_BY_KEY } from '../data/items';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { dist, isColonist, type Unit } from './combat';
import { gainXp } from './colonist';
import type { Enemy } from './enemies';
import { anyPawn, healPawn, type HealPawn } from './healing';
import { beginCast, cannotCast, type Mage, type MagicState } from './magic';
import { foesAll } from './necro';
import { behindTile } from './shadow';
import { spellHit, type SpellTarget } from './spellcast';
import { meleeBase, physHit } from './sword';
import { snowable } from './weather';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o && !('state' in o && 'group' in o);
const gone = (o: object) => !!(o as { gone?: boolean }).gone;
/** アイスフレアで積もる雪（フリーズと同じ） */
const FLARE_SNOW = 60;

/** リターンの相手か（住人・家畜。自分は不可） */
function returnable(w: World, u: unknown, f: HealPawn): string | null {
  if (f === u) return '自分には使えません';
  const ok = w.colonists.includes(f as never) || (isAnimal(f) && f.tame && !f.gone);
  if (!ok) return '住人か家畜を選んでください';
  return behindTile(w, u as { x: number; y: number }, f) ? null : 'そばに空きがありません';
}

/** 赤魔道士の狙う魔法の、相手・場所の問題（なければ null） */
export function redProblem(w: World, u: Unit, key: string, t: SpellTarget): string | null {
  if (key === 'return') {
    const f = anyPawn(w, t.id);
    return f ? returnable(w, u, f) : '相手がいません';
  }
  if (key === 'chaos' && !w.walkable(w.idx(t.x, t.y))) return '開けない場所です';
  return null;
}

/** 覚えていない魔法（メモライズの候補） */
export function unknownSpells(m: MagicState | undefined): string[] {
  return SPELLS.map((s) => s.key).filter((k) => !m?.spells[k]);
}

/** 自分にかける赤魔道士の魔法（castSpell から）: メモライズ */
export function castRedSelf(u: Mage, w: World, key: string): void {
  if (key !== 'memorize') return;
  const m = u.magic!;
  const pool = unknownSpells(m);
  if (!pool.length) return;
  const k = pool[w.rng.int(pool.length)];
  const d = SPELL_BY_KEY[k];
  m.spells[k] = { uses: 0, ready: 0, auto: d.autoDefault, memo: true };
  w.onLog(`🧠 ${u.name}はメモライズで魔法「${d.name}」を覚えた！`);
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 60, r: 1 });
}

/** 赤魔道士の狙う魔法（applySpell から）。使えなければ false */
export function applyRedSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  switch (key) {
    case 'return': {
      const f = anyPawn(w, t.id);
      if (!f || returnable(w, u, f)) return false;
      const to = behindTile(w, u, f)!;
      w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'warp', until: w.tick + 30, r: 0.6 });
      u.x = u.fromX = to[0];
      u.y = u.fromY = to[1];
      u.moveProgress = 1;
      u.path = [];
      w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'warp', until: w.tick + 30, r: 0.6 });
      return true;
    }
    case 'iceflare': {
      const e = iceflareEffect(p);
      for (let dy = -e.radius; dy <= e.radius; dy++) {
        for (let dx = -e.radius; dx <= e.radius; dx++) {
          const x = t.x + dx, y = t.y + dy;
          if (!w.inBounds(x, y)) continue;
          const i = w.idx(x, y);
          if (w.fires.map.delete(i)) w.fires.version++;
          if (snowable(w, i)) w.setSnow(i, Math.max(w.snow[i], FLARE_SNOW));
        }
      }
      w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'frost', until: w.tick + 40, r: e.radius });
      w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'fire', until: w.tick + 30, r: e.radius * 0.6 });
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      const ticks = Math.round(e.burnSec * TICKS_PER_SEC);
      for (const f of foesAll(w, u)) {
        if (gone(f) || Math.abs(f.x - t.x) > e.radius || Math.abs(f.y - t.y) > e.radius) continue;
        if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'frost');
        else spellHit(w, u, f, e.dmg, 'frost');
        if (gone(f)) continue;
        addBuff(f as Buffed, 'ablaze', w.tick, ticks, e.burnDps);
      }
      if (isColonist(u)) gainXp(u, w, 'magic', 100);
      return true;
    }
    case 'drain': {
      const e = drainEffect(p);
      const f = foesAll(w, u).find((o) => o.id === t.id && !gone(o));
      if (!f || dist(u, f) > e.range + 0.01) return false;
      const before = woundSum(f);
      const { dmg, wound } = meleeBase(u);
      physHit(w, u, f, dmg * e.mult, wound);
      const dealt = Math.max(0, woundSum(f) - before) || dmg * e.mult * 0.5; // 倒した・致命傷のときは目安で
      const heal = dealt * e.absorb;
      if (heal > 0 && u.health.injuries.length) healPawn(u, heal, 0.02 + heal * 0.002, 0.5);
      u.emote = { text: `🧛+${Math.round(heal)}`, until: w.tick + 60 };
      w.effects.push({ x1: f.x, y1: f.y, x2: u.x, y2: u.y, kind: 'drain', until: w.tick + 30 });
      if (isColonist(u)) gainXp(u, w, 'melee', 100);
      return true;
    }
    case 'chaos': {
      const e = chaosEffect(p);
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'portal', until: w.tick + 90, r: 1 });
      const got: string[] = [];
      for (let k = 0; k < e.stacks; k++) {
        const [def, base] = CHAOS_TABLE[w.rng.int(CHAOS_TABLE.length)];
        const n = Math.max(1, Math.round(base * e.mult * (0.6 + w.rng.next() * 0.8)));
        w.dropItem(t.x, t.y, def, n);
        got.push(`${ITEM_BY_KEY[def].name}×${n}`);
      }
      w.onLog(`🚪 ${u.name}のカオスポータルから${got.join('・')}が落ちてきた`);
      return true;
    }
  }
  return false;
}

/** 傷の合計 */
const woundSum = (f: { health: { injuries: { dmg: number }[] } }) => f.health.injuries.reduce((s, i) => s + i.dmg, 0);

/** 燃えている者（アイスフレア）へ毎秒やけど（tickHealing の前に。時間が止まっている者は燃えない） */
export function tickAblaze(w: World): void {
  const burn = (u: Buffed & { gone?: boolean }) => {
    if (gone(u)) return undefined;
    // アイスフレアの火と狐火（'foxburn'）は重ねて燃える
    let dps = 0;
    for (const x of u.buffs ?? []) if ((x.key === 'ablaze' || x.key === 'foxburn') && x.until > w.tick) dps += x.power;
    if (!dps || u.buffs!.some((x) => x.key === 'stop' && x.until > w.tick)) return undefined;
    return Math.max(1, Math.round(dps * (0.8 + w.rng.next() * 0.4)));
  };
  for (const c of [...w.colonists]) {
    const d = burn(c);
    if (d) w.hurtColonist(c, d, 'burn');
  }
  for (const e of [...w.enemies] as Enemy[]) {
    const d = burn(e);
    if (d && e.state !== 'prisoner') w.hurtEnemy(e, d, 'burn');
  }
  for (const a of [...w.animals]) {
    const d = burn(a);
    if (d && !a.downed) hurtAnimal(w, a, d, undefined, 'burn');
  }
}

/** 戦闘中の自動使用（tryCombatSpell から）: ドレインスラスト（となりの敵）。始めたら true */
export function tryRedInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (m.spells.drain?.auto && dist(u, foe) <= drainEffect(0).range && !cannotCast(u, w, 'drain')) {
    return beginCast(u, w, 'drain', { id: foe.id, x: foe.x, y: foe.y });
  }
  return false;
}
/** メモライズできない理由（覚えていない魔法がない） */
export function memorizeProblem(m: MagicState | undefined): string | null {
  return unknownSpells(m).length ? null : '覚えていない魔法がありません';
}
