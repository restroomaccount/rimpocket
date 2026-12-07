/**
 * 指揮官の魔法（アタックオーダー・ディフェンスオーダー・ワークオーダー・エグゾーション・レスキューオーダー）。
 * - オーダー: オン/オフのオーラ（土台I）。同時にオンにできるのは1つだけ（ユーザー決定。magic.ts の toggleSpell で切り替え）。
 *   代償は最大マナの減少（ユーザー決定。magic.ts の maxMana）。オンの間、1秒ごとに半径 orderEffect.radius の味方へ
 *   短い状態効果（'atkOrder'/'defOrder'/'workOrder'。power = 熟練度）をかけ直す。離れたりオフにすると少しで切れる。
 *   味方 = 住人・家畜（召喚獣・アンデッドも）・捕虜（ユーザー決定）。襲撃者の指揮官なら戦っている襲撃者。
 *   効果は enchant.ts（与ダメ・攻撃の間隔・被ダメ・移動）、colonist.ts の workSpeed（作業）、health.ts の painBonus（痛みへの耐性）から読む
 * - エグゾーション: まわりの敵と野生動物を気絶（状態効果 'stun'。土台C。ヒドゥンハンドと同じ）。味方・家畜には効かない
 * - レスキューオーダー: 範囲の味方（住人・家畜・捕虜）のけがを最高の質（tq=1）で手当て（土台D の範囲版）
 */
import {
  ORDER_SPELLS, TICKS_PER_SEC, atkOrderEffect, defOrderEffect, exhaustionEffect, orderEffect, rescueEffect, workOrderEffect,
} from '../data/spells';
import type { Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { gainXp } from './colonist';
import { isRaider, type Enemy } from './enemies';
import { untended, type Health } from './health';
import { beginCast, cancelCast, cannotCast, profOf, type Mage, type MagicState } from './magic';
import { foesAll } from './necro';
import type { SpellTarget } from './spellcast';
import type { World } from './world';

/** オーダーの状態効果の key（魔法の key → 状態効果） */
export const ORDER_BUFF: Record<string, string> = { atkorder: 'atkOrder', deforder: 'defOrder', workorder: 'workOrder' };
/** オーダーの状態効果の長さ（1秒ごとにかけ直すので少し長め） */
const ORDER_TICKS = 150;

type Pawn = Buffed & { id: number; x: number; y: number; health: Health; gone?: boolean };

/** オンになっているオーダー（なければ undefined） */
export function orderOn(m: MagicState | undefined): string | undefined {
  return m ? ORDER_SPELLS.find((k) => m.spells[k]?.on) : undefined;
}

/** 効いているオーダーの熟練度（切れたものは毎秒掃除されるので tick を見ない） */
function orderP(u: Buffed, key: string): number | undefined {
  return u.buffs?.find((b) => b.key === key)?.power;
}
/** アタックオーダー: 与ダメージの倍率 */
export function orderDmg(u: Buffed): number {
  const p = orderP(u, 'atkOrder');
  return p === undefined ? 1 : 1 + atkOrderEffect(p).dmg;
}
/** アタックオーダー: 攻撃の間隔の倍率 */
export function orderCooldown(u: Buffed): number {
  const p = orderP(u, 'atkOrder');
  return p === undefined ? 1 : 1 - atkOrderEffect(p).atk;
}
/** ディフェンスオーダー: 受けるダメージの倍率 */
export function orderTaken(u: Buffed): number {
  const p = orderP(u, 'defOrder');
  return p === undefined ? 1 : 1 - defOrderEffect(p).cut;
}
/** ワークオーダー: 作業速度の倍率 */
export function orderWork(u: Buffed): number {
  const p = orderP(u, 'workOrder');
  return p === undefined ? 1 : 1 + workOrderEffect(p).work;
}
/** ワークオーダー: 移動速度の倍率 */
export function orderMove(u: Buffed): number {
  const p = orderP(u, 'workOrder');
  return p === undefined ? 1 : 1 + workOrderEffect(p).move;
}

/** 指揮官の味方（オーダー・レスキューオーダーの相手）。住人側: 住人・家畜・捕虜 / 襲撃者側: 戦っている襲撃者 */
export function commandAllies(w: World, u: Mage): Pawn[] {
  if ('needs' in u) {
    return [
      ...w.colonists,
      ...w.animals.filter((a: Animal) => a.tame && !a.gone),
      ...w.enemies.filter((e: Enemy) => !e.gone && e.state === 'prisoner'),
    ] as Pawn[];
  }
  return w.enemies.filter((e) => !e.gone && e.state === 'raid' && isRaider(e)) as Pawn[];
}

/** 指揮をとれる状態か（動けて、住人なら起きている） */
function canCommand(u: Mage): boolean {
  return !(u as { asleep?: boolean }).asleep;
}

/**
 * オーダーのオーラ（tickMagic から1秒ごと）: オンのオーダーがあれば、半径の中の味方（自分も）に状態効果をかけ直す
 */
export function tickOrders(u: Mage, w: World): void {
  const key = orderOn(u.magic);
  if (!key || !canCommand(u)) return;
  const p = profOf(u.magic, key);
  const r = orderEffect(p).radius;
  const buff = ORDER_BUFF[key];
  for (const f of commandAllies(w, u)) {
    if (Math.abs(f.x - u.x) > r || Math.abs(f.y - u.y) > r) continue;
    addBuff(f, buff, w.tick, ORDER_TICKS, p);
  }
}

/** エグゾーションの相手: 敵（住人側なら襲撃者と怒った動物、襲撃者側なら住人と家畜）と野生動物 */
function exhaustTargets(w: World, u: Unit): (Unit | Animal)[] {
  const out = new Set<Unit | Animal>(foesAll(w, u));
  if (!isColonist(u)) for (const a of w.animals) if (a.tame) out.add(a);
  for (const a of w.animals) if (!a.tame) out.add(a);
  return [...out].filter((f) => !(f as { gone?: boolean }).gone && f !== (u as unknown));
}

/** 自分にかける指揮官の魔法（castSpell から）: エグゾーション */
export function castCommanderSelf(mage: Mage, w: World, key: string, p: number): void {
  if (key !== 'exhaustion') return;
  const u = mage as Unit;
  const e = exhaustionEffect(p);
  const ticks = Math.round(e.stunSec * TICKS_PER_SEC);
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'shout', until: w.tick + 40, r: e.radius });
  let n = 0;
  for (const f of exhaustTargets(w, u)) {
    if (Math.abs(f.x - u.x) > e.radius || Math.abs(f.y - u.y) > e.radius) continue;
    addBuff(f, 'stun', w.tick, ticks, p);
    f.path = [];
    if ('magic' in f && f.magic) cancelCast(f as Mage);
    f.emote = { text: '💫', until: w.tick + ticks };
    n++;
  }
  if (n && isColonist(u)) gainXp(u, w, 'social', 60);
}

/** 手当てが要るか（手当てされていない傷がある） */
const needsTend = (f: Pawn): boolean => untended(f.health);

/** レスキューオーダー（applySpell から）: 範囲の味方のけがを最高の質で手当てする */
export function applyCommanderSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  if (key !== 'rescue') return false;
  const u = mage as Unit;
  const e = rescueEffect(p);
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'rescue', until: w.tick + 50, r: e.radius });
  let n = 0;
  for (const f of commandAllies(w, mage)) {
    if (Math.abs(f.x - t.x) > e.radius || Math.abs(f.y - t.y) > e.radius || !f.health.injuries.length) continue;
    for (const i of f.health.injuries) i.tq = Math.max(i.tq ?? 0, 1);
    if ('tended' in f) (f as { tended: boolean }).tended = true;
    (f as { emote?: unknown }).emote = { text: '🚑手当て', until: w.tick + 90 };
    n++;
  }
  if (n && isColonist(u)) {
    gainXp(u, w, 'medicine', 40 * n);
    w.onLog(`🚑 ${u.name}のレスキューオーダーで${n}人のけがが手当てされた`);
  }
  return true;
}

/**
 * レスキューオーダーの自動使用（戦闘でないとき）: 射程内で見えている、手当てされていない傷のある味方がいれば、
 * いちばん多く入る場所（その味方の位置のどれか）へ。始めたら true
 */
export function tryAutoCommand(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m?.spells.rescue?.auto || cannotCast(u, w, 'rescue')) return false;
  const e = rescueEffect(profOf(m, 'rescue'));
  const hurt = commandAllies(w, u).filter((f) => needsTend(f) && !(f as { carriedBy?: number }).carriedBy);
  let best: Pawn | undefined, bn = 0;
  for (const c of hurt) {
    if (dist(u, c) > e.range || (c !== (u as unknown) && !hasLOS(w, u, c))) continue;
    const n = hurt.filter((f) => Math.abs(f.x - c.x) <= e.radius && Math.abs(f.y - c.y) <= e.radius).length;
    if (n > bn) (bn = n), (best = c);
  }
  return !!best && beginCast(u, w, 'rescue', { x: best.x, y: best.y });
}

/** 戦闘中の自動使用（tryCombatSpell から）: エグゾーション（まわりに敵が2人以上か、すぐそばに敵）。始めたら true */
export function tryCommandInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!m.spells.exhaustion?.auto || cannotCast(u, w, 'exhaustion')) return false;
  const r = exhaustionEffect(profOf(m, 'exhaustion')).radius;
  const near = foesAll(w, u).filter((f) => {
    if ((f as { gone?: boolean; downed?: boolean }).gone || (f as { downed?: boolean }).downed) return false;
    if ('state' in f && (f as Enemy).state !== 'raid') return false;
    if (f.buffs?.some((b) => b.key === 'stun' && b.until > w.tick)) return false;
    return Math.abs(f.x - u.x) <= r && Math.abs(f.y - u.y) <= r;
  });
  if (near.length >= 2 || (near.length && dist(u, foe) <= 1.5)) return beginCast(u, w, 'exhaustion');
  return false;
}
