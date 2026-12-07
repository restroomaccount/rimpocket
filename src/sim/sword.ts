/**
 * 魔剣士の魔法（エンチャント・チャージアタック・エンハンス・マナスラッシュ・超強化）。土台G（近接の魔法）の基本。
 * - エンチャント: オン/オフ。近接攻撃（素手も）が当たったとき、確率で魔法の追加ダメージ（combat.ts の attack・attackAnimal から imbueStrike）。
 *   代償はマナ回復の減少（magic.ts の manaRegen）
 * - チャージアタック: 見えている敵へまっすぐ一瞬で駆け寄って強い一撃。通り道の敵も斬る（ユーザー決定）。壁・物の手前で止まる
 * - エンハンス: 状態効果 'enhance'（近接攻撃の間隔↓。statsOf で読む）
 * - マナスラッシュ: 直線上の敵すべてに斬撃（防具は効く）。壁で止まり、味方は素通り
 * - 超強化: オン/オフ。身体強化と同じ種類の強化を足す（magic.ts の boostOf）。代償は最大マナと回復速度の両方
 */
import { CHARGE_BASE_DAMAGE, TICKS_PER_SEC, chargeEffect, enhanceEffect, imbueEffect, slashEffect } from '../data/spells';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, statsOf, type CombatStats, type Unit } from './combat';
import { gainXp } from './colonist';
import { partName, PART_BY_KEY, type WoundKind } from './health';
import { beginCast, cannotCast, profOf, type Mage, type MagicState } from './magic';
import { foesAll } from './necro';
import { lineTiles, spellHit, type SpellTarget } from './spellcast';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o;
const gone = (o: Unit | Animal) => !!(o as { gone?: boolean }).gone;

/** エンハンス: 近接攻撃の間隔の倍率 */
export function enhanceCd(u: Buffed): number {
  const b = u.buffs?.find((x) => x.key === 'enhance');
  return b ? enhanceEffect(b.power).cd : 1;
}

/** エンチャントがオンか */
export function imbueOn(m: MagicState | undefined): boolean {
  return !!m?.spells.imbue?.on;
}

/**
 * エンチャントの追加ダメージ（近接攻撃が当たったあとに呼ぶ）。dealt = その攻撃の与ダメ（防具の前）。
 * 発動したら true。魔法なので防具は半分だけ効く（spellHit）
 */
export function imbueStrike(w: World, a: Unit, t: Unit | Animal, sa: CombatStats): boolean {
  if (sa.role !== 'melee' || !imbueOn(a.magic)) return false;
  const e = imbueEffect(profOf(a.magic, 'imbue'));
  if (w.rng.next() >= e.chance) return false;
  if (gone(t)) return false;
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'imbue', until: w.tick + 24 });
  const base = sa.damage * e.ratio;
  if (isAnimal(t)) {
    if (!t.downed) hurtAnimal(w, t, Math.max(1, Math.round(base * (0.8 + w.rng.next() * 0.4))), a, 'burn');
    return true;
  }
  if (isColonist(t) ? t.downed : t.state !== 'raid') return true; // もう倒れた
  spellHit(w, a, t, base, 'burn'); // 魔法なので魔法の威力（魔法スキル・装備）も掛かる
  return true;
}

/** 物理の一撃（かならず当たる。防具は効く） */
export function physHit(w: World, a: Unit, t: Unit | Animal, base: number, wound: WoundKind): void {
  if (gone(t)) return;
  if (isAnimal(t)) {
    if (!t.downed) hurtAnimal(w, t, Math.max(1, Math.round(base * (0.8 + w.rng.next() * 0.4))), a, wound);
    return;
  }
  const armor = statsOf(t).armor;
  const dmg = Math.max(1, Math.round(base * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
  t.emote = { text: `-${dmg}`, until: w.tick + 40 };
  if (isColonist(t)) {
    const r = w.hurtColonist(t, dmg, wound);
    if (r.lost) t.emote = { text: `-${dmg} ${PART_BY_KEY[r.part].name}を失った`, until: w.tick + 120 };
  } else {
    const r = w.hurtEnemy(t, dmg, wound);
    if (r.lost && !r.fatal) t.emote = { text: `-${dmg} ${partName(t.health, r.part)}`, until: w.tick + 120 };
  }
}

/** チャージアタックの与ダメの元（近接武器・素手ならその与ダメ。射撃・魔法の武器なら固定） */
export function meleeBase(u: Unit): { dmg: number; wound: WoundKind; s: CombatStats } {
  const s = statsOf(u);
  return s.role === 'melee' ? { dmg: s.damage, wound: s.wound, s } : { dmg: CHARGE_BASE_DAMAGE, wound: 'bruise', s };
}

/** 自分にかける魔剣士の魔法（castSpell から） */
export function castSwordSelf(u: Mage, w: World, key: string, p: number): void {
  const pawn = u as unknown as Buffed & { x: number; y: number };
  if (key === 'enhance') addBuff(pawn, 'enhance', w.tick, Math.round(enhanceEffect(p).secs * TICKS_PER_SEC), p);
  w.effects.push({ x1: pawn.x, y1: pawn.y, x2: pawn.x, y2: pawn.y, kind: 'spell', until: w.tick + 40, r: 0.8 });
}

/** 魔剣士の狙う魔法（applySpell から）。使えなければ false */
export function applySwordSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'charge') return charge(u, w, p, t);
  if (key === 'manaslash') {
    const e = slashEffect(p);
    const tiles = lineTiles(w, u, t.x, t.y, e.length);
    if (!tiles.length) return false;
    const [ex, ey] = tiles[tiles.length - 1];
    w.effects.push({ x1: u.x, y1: u.y, x2: ex, y2: ey, kind: 'slash', until: w.tick + 24 });
    const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
    for (const f of foesAll(w, u)) {
      if (!on.has(w.idx(f.x, f.y)) || gone(f)) continue;
      if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'cut');
      else spellHit(w, u, f, e.dmg, 'cut');
    }
    if (isColonist(u)) gainXp(u, w, 'magic', 100);
    return true;
  }
  return false;
}

/** チャージアタック: まっすぐ駆け寄る（歩けないマス・さえぎる物の手前まで）。通り道の敵を斬り、となりに着けば強い一撃 */
function charge(u: Unit, w: World, p: number, t: SpellTarget): boolean {
  const e = chargeEffect(p);
  const foe = foesAll(w, u).find((f) => f.id === t.id && !gone(f));
  if (!foe) return false;
  const tiles = lineTiles(w, u, foe.x, foe.y, Math.ceil(dist(u, foe)) + 1);
  const others = [...w.colonists, ...w.enemies, ...w.animals].filter((o) => o !== u && o !== foe && !gone(o as Unit));
  let stop: [number, number] | null = null;
  const passed: (Unit | Animal)[] = [];
  const foes = foesAll(w, u);
  const free = (x: number, y: number) => w.inBounds(x, y) && w.walkable(w.idx(x, y)) && !others.some((o) => o.x === x && o.y === y) && !(x === foe.x && y === foe.y);
  let reached = false;
  for (const [x, y] of tiles) {
    if (x === foe.x && y === foe.y) {
      reached = true;
      break;
    }
    const i = w.idx(x, y);
    if (!w.walkable(i)) break;
    for (const f of foes) if (f !== foe && f.x === x && f.y === y && !passed.includes(f)) passed.push(f);
    if (free(x, y)) stop = [x, y]; // 人のいるマスには止まらない（通り抜けはする）
  }
  // 相手まで届いたのに、となりのマスがふさがっていた: 相手のまわりの空いたマスに降りる（近い順）
  if (reached && (!stop || dist({ x: stop[0], y: stop[1] }, foe) > 1.5)) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = foe.x + dx, y = foe.y + dy;
        if (!free(x, y)) continue;
        const d = dist({ x, y }, u);
        if (d < bd) (bd = d), (best = [x, y]);
      }
    }
    if (best) stop = best;
  }
  const { dmg, wound } = meleeBase(u);
  const [fx, fy] = [u.x, u.y];
  if (stop) {
    u.x = u.fromX = stop[0];
    u.y = u.fromY = stop[1];
    u.moveProgress = 1;
    u.path = [];
  }
  w.effects.push({ x1: fx, y1: fy, x2: u.x, y2: u.y, kind: 'charge', until: w.tick + 24 });
  for (const f of passed) physHit(w, u, f, dmg * e.pass, wound);
  if (dist(u, foe) <= 1.5 && !gone(foe)) {
    w.effects.push({ x1: u.x, y1: u.y, x2: foe.x, y2: foe.y, kind: 'melee', until: w.tick + 14 });
    physHit(w, u, foe, dmg * e.mult, wound);
  }
  u.cooldown = Math.max(u.cooldown, statsOf(u).cooldown);
  if (isColonist(u)) gainXp(u, w, 'melee', 100);
  return true;
}

/** 戦闘中の自動使用（tryCombatSpell から）: エンハンス（かかっていなければ）→ チャージアタック（少し離れた敵へ）。近接で戦う者だけ。始めたら true */
export function tryBladeInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (statsOf(u).role !== 'melee') return false;
  const d = dist(u, foe);
  if (m.spells.enhance?.auto && d <= 8 && !u.buffs?.some((b) => b.key === 'enhance') && !cannotCast(u, w, 'enhance') && beginCast(u, w, 'enhance')) return true;
  if (m.spells.charge?.auto && !cannotCast(u, w, 'charge')) {
    const e = chargeEffect(profOf(m, 'charge'));
    if (d > 2.5 && d <= e.range && hasLOS(w, u, foe) && beginCast(u, w, 'charge', { id: foe.id, x: foe.x, y: foe.y })) return true;
  }
  return false;
}
/** 自動で使う魔剣士の魔法の射程（チャージアタック。近接で戦う者だけ） */
export function swordAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m?.spells.charge?.auto || statsOf(u).role !== 'melee') return 0;
  return chargeEffect(profOf(m, 'charge')).range;
}
