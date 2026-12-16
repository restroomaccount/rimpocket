/**
 * 種族職「群狼」（ガルフ）: 群れで駆け、近くで噛みつく。仲間 = 住人と家畜（ユーザー決定。召喚獣は入らない）。
 * - 常に効く力: 移動+（レベルで段階的に）・格闘のダメージ+・群れ（近くの仲間の数で与ダメ+）・夜の牙（暗い所で格闘+・移動+）
 * - 疾走: 状態効果 'sprint'（移動。ユーザー決定: 場所を選ばない移動速度のバフ）
 * - 飛びかかり: 敵のとなりへ跳んで噛みつき（格闘の一撃×）、ひるませる（'stun'）
 * - 遠吠え: 範囲の仲間に 'howl'（移動と攻撃の間隔）。短く強い一回きり（ユーザー決定: 指揮官のオーダーとの違い。夜の上乗せはなし）
 * - 群れ狩り: 範囲の仲間に 'packhunt'。囲んでいる敵へのダメージが、となりにいるほかの仲間の数で上がる
 * - 狼化: 'wolfform'（格闘・攻撃の速さ・移動）。絵は簡易な演出（ユーザー決定）
 * 移動・攻撃の間隔は enchant.ts の quickMove・quickCooldown、格闘のダメージは statsOf、
 * 場所で変わる上乗せ（群れ・夜の牙・群れ狩り）は攻撃のとき（wolfStrike in combat.ts・animals.ts）に読む。
 */
import { NIGHT_FANG_MOVE, PACK_MAX, PACK_RANGE, PERK, wolfMoveAt } from '../data/jobs';
import { TICKS_PER_SEC, howlEffect, packhuntEffect, pounceEffect, sprintEffect, wolfformEffect } from '../data/spells';
import type { Animal } from './animals';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, statsOf, type Unit } from './combat';
import { beginCast, cannotCast, hasPerk, profOf, type Mage, type MagicState } from './magic';
import { foesOf, type SpellTarget } from './spellcast';
import { meleeBase, physHit } from './sword';
import { DARK_LIGHT, type World } from './world';
import { isRaider } from './enemies';

export const INU_SPELLS = ['sprint', 'pounce', 'howl', 'packhunt', 'wolfform'];
type U = Buffed & { magic?: MagicState };
type Pos = { x: number; y: number };
const bp = (u: Buffed, key: string) => u.buffs?.find((b) => b.key === key)?.power; // 切れたものは毎秒の掃除に任せる（加速などと同じ）

// ---------- 移動・攻撃の間隔・格闘（時刻のいらないもの） ----------
/** 移動の倍率（移動+・疾走・遠吠え・狼化） */
export function wolfMove(u: U): number {
  const m = u.magic;
  const perk = hasPerk(m, 'wolfMove') ? 1 + wolfMoveAt(m!.levels.r_inu?.level ?? 1) : 1;
  if (!u.buffs?.length) return perk;
  const s = bp(u, 'sprint'), h = bp(u, 'howl'), f = bp(u, 'wolfform');
  return perk * (s === undefined ? 1 : 1 + sprintEffect(s).move) * (h === undefined ? 1 : 1 + howlEffect(h).move) * (f === undefined ? 1 : 1 + wolfformEffect(f).move);
}
/** 攻撃の間隔の倍率（遠吠え・狼化） */
export function wolfCd(u: Buffed): number {
  if (!u.buffs?.length) return 1;
  const h = bp(u, 'howl'), f = bp(u, 'wolfform');
  return (h === undefined ? 1 : howlEffect(h).cd) * (f === undefined ? 1 : wolfformEffect(f).cd);
}
/** 格闘のダメージの倍率（常に効く力・狼化） */
export function wolfMelee(u: U): number {
  const f = bp(u, 'wolfform');
  return (hasPerk(u.magic, 'wolfMelee') ? PERK.wolfMelee : 1) * (f === undefined ? 1 : 1 + wolfformEffect(f).melee);
}
/** 夜の牙: 暗い所での移動の倍率（住人の歩き） */
export function nightFangMove(w: World, u: U & Pos): number {
  return hasPerk(u.magic, 'nightFang') && w.lightAt(w.idx(u.x, u.y)) < DARK_LIGHT ? NIGHT_FANG_MOVE : 1;
}

// ---------- 仲間 ----------
const tameAlive = (a: Animal) => a.tame && !a.gone && !a.downed && !a.summon;
/** u の仲間（住人なら住人と家畜、襲撃者なら襲撃者）。自分も入る */
export function packOf(w: World, u: Unit | Animal): (Unit | Animal)[] {
  const col = 'tame' in u ? (u as Animal).tame : isColonist(u as Unit);
  if (col) return [...w.colonists.filter((c) => !c.downed && !c.carriedBy), ...w.animals.filter(tameAlive)];
  return w.enemies.filter((e) => !e.gone && !e.carriedBy && isRaider(e));
}
/** 近くの仲間の数（自分は数えない） */
function packNear(w: World, u: Unit | Animal, r: number, at: Pos = u): number {
  let n = 0;
  for (const o of packOf(w, u)) if (o !== u && Math.hypot(o.x - at.x, o.y - at.y) <= r) n++;
  return n;
}

/**
 * 攻撃のときの、場所で変わる与ダメの倍率（attack・attackAnimal・animalAttack から）。
 * 群れ（5マス以内の仲間の数）・夜の牙（暗い所の格闘）・群れ狩り（相手のとなりにいるほかの仲間の数）
 */
export function wolfStrike(w: World, a: U & Pos & { id: number }, t: Pos, melee: boolean): number {
  let k = 1;
  const hunt = bp(a, 'packhunt');
  if (!a.magic && hunt === undefined) return 1;
  const self = a as unknown as Unit;
  if (hasPerk(a.magic, 'pack')) k *= 1 + PERK.pack * Math.min(PACK_MAX, packNear(w, self, PACK_RANGE));
  if (melee && hasPerk(a.magic, 'nightFang') && w.lightAt(w.idx(a.x, a.y)) < DARK_LIGHT) k *= PERK.nightFang;
  if (hunt !== undefined) {
    const e = packhuntEffect(hunt);
    k *= 1 + e.per * Math.min(e.maxAllies, packNear(w, self, 1.5, t)); // 相手のとなりにいる、自分以外の仲間
  }
  return k;
}

// ---------- 魔法 ----------
/** 飛びかかりの着地点: 敵のとなりの、自分にいちばん近い空いているマス */
export function pounceSpot(w: World, u: Unit, foe: Pos): Pos | null {
  let best: Pos | null = null, bd = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = foe.x + dx, y = foe.y + dy;
      if ((!dx && !dy) || !w.inBounds(x, y) || !w.walkable(w.idx(x, y))) continue;
      if (foesOf(w, u).some((f) => f.x === x && f.y === y)) continue;
      const d = Math.hypot(x - u.x, y - u.y);
      if (d < bd) (bd = d), (best = { x, y });
    }
  }
  return best;
}

/** 狙う魔法（applySpell から）: 飛びかかり */
export function applyInuSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  if (key !== 'pounce') return false;
  const u = mage as Unit;
  const f = foesOf(w, u).find((o) => o.id === t.id);
  if (!f) return false;
  const e = pounceEffect(p);
  const spot = Math.max(Math.abs(f.x - u.x), Math.abs(f.y - u.y)) <= 1 ? { x: u.x, y: u.y } : pounceSpot(w, u, f);
  if (!spot) return false;
  w.effects.push({ x1: u.x, y1: u.y, x2: spot.x, y2: spot.y, kind: 'pounce', until: w.tick + 20 });
  u.x = u.fromX = spot.x;
  u.y = u.fromY = spot.y;
  u.moveProgress = 1;
  u.path = [];
  const { dmg, wound } = meleeBase(u);
  physHit(w, u, f, dmg * e.mult * wolfStrike(w, u as never, f, true), wound);
  if (isColonist(f) ? !f.downed && w.colonists.includes(f) : !f.gone && f.state === 'raid') addBuff(f as Buffed, 'stun', w.tick, Math.round(e.stunSec * TICKS_PER_SEC), p);
  return true;
}

/** 自分にかける魔法（castSpell から）: 疾走・遠吠え・群れ狩り・狼化 */
export function castInuSelf(u: Mage, w: World, key: string, p: number): void {
  if (key === 'sprint') {
    addBuff(u as Buffed, 'sprint', w.tick, Math.round(sprintEffect(p).secs * TICKS_PER_SEC), p);
  } else if (key === 'howl' || key === 'packhunt') {
    const e = key === 'howl' ? howlEffect(p) : packhuntEffect(p);
    const ticks = Math.round(e.secs * TICKS_PER_SEC);
    for (const o of packOf(w, u as Unit)) if (Math.hypot(o.x - u.x, o.y - u.y) <= e.radius) addBuff(o as Buffed, key, w.tick, ticks, p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: key === 'howl' ? 'howl' : 'spell', until: w.tick + 60, r: e.radius });
  } else if (key === 'wolfform') {
    addBuff(u as Buffed, 'wolfform', w.tick, Math.round(wolfformEffect(p).secs * TICKS_PER_SEC), p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'howl', until: w.tick + 60, r: 1.5 });
  }
}

/** 戦闘中に使う近さ */
const NEAR = 10;
/** 群狼の自動の魔法の、いちばん長い射程 */
export function inuAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m || !INU_SPELLS.some((k) => m.spells[k]?.auto)) return 0;
  return Math.max(NEAR, m.spells.pounce?.auto ? pounceEffect(profOf(m, 'pounce')).range : 0);
}

/** 戦闘中の自動使用（tryCombatSpell から）。始めたら true */
export function tryInuInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!INU_SPELLS.some((k) => m.spells[k])) return false;
  const d = dist(u, foe);
  const ready = (k: string) => !!m.spells[k]?.auto && !cannotCast(u, w, k);
  const melee = statsOf(u).role === 'melee';
  const has = (k: string) => !!buffOf(u, k, w.tick);
  if (d <= NEAR && melee && ready('wolfform') && !has('wolfform') && beginCast(u, w, 'wolfform')) return true;
  if (d <= NEAR && ready('howl') && !has('howl') && beginCast(u, w, 'howl')) return true;
  if (d <= NEAR && ready('packhunt') && !has('packhunt') && packNear(w, u, packhuntEffect(profOf(m, 'packhunt')).radius) >= 1 && beginCast(u, w, 'packhunt')) return true;
  if (melee && d > 1.5 && ready('pounce') && d <= pounceEffect(profOf(m, 'pounce')).range && hasLOS(w, u, foe) && pounceSpot(w, u, foe) && beginCast(u, w, 'pounce', { id: foe.id, x: foe.x, y: foe.y })) return true;
  if (melee && d > 3 && d <= NEAR * 1.5 && ready('sprint') && !has('sprint') && beginCast(u, w, 'sprint')) return true;
  return false;
}
