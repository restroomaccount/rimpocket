/**
 * 種族職「霊長者」（ヒューマン）の魔法: 応急手当・工夫・不屈。常に効く力は hasPerk（magic.ts）で読む。
 * - 応急手当は誰にでも（住人・家畜・捕虜・敵。ユーザー決定）。自動は出血中かダウン中の味方（住人側: 住人・家畜 / 襲撃者側: 襲撃者）
 * - 工夫はオンの間、作る物と建てる物の品質を上げる（代償は最大マナ。ユーザー決定）
 * - 不屈は先にかけておく（ユーザー決定）: 構え indomitable の間に倒れるはずの一撃を受けると、その一撃をなかったことにして奮起 rally
 */
import { TICKS_PER_HOUR } from '../core/time';
import { TICKS_PER_SEC, firstaidEffect, indomitableEffect, ingenuityEffect } from '../data/spells';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS } from './combat';
import { isRaider, type Enemy } from './enemies';
import { anyPawn, healPawn, hurt, type HealPawn } from './healing';
import { bleedRate, type Health } from './health';
import { beginCast, cannotCast, hasPerk, profOf, type Mage, type MagicState } from './magic';
import type { World } from './world';

const isEnemyP = (u: HealPawn): u is Enemy => 'state' in u && 'group' in u;
const downed = (u: HealPawn) => !!(u as { downed?: boolean }).downed || (isEnemyP(u) && u.state === 'downed');

/** 応急手当の効果（applySpell から）。かけられなければ false */
export function applyFirstaid(u: Mage, w: World, p: number, t: { id?: number }): boolean {
  const f = anyPawn(w, t.id);
  if (!f || !hurt(f.health)) return false;
  const e = firstaidEffect(p);
  healPawn(f, e.amount, 0, e.tq);
  if (f !== (u as unknown)) w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'magic', until: w.tick + 12 });
  w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'heal', until: w.tick + 40, r: 0.5 });
  f.emote = { text: '🩹手当て', until: w.tick + 60 };
  return true;
}

/** 応急手当の自動使用: 射程内で見えている、出血中かダウン中の味方に。始めたら true */
export function tryAutoFirstaid(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m?.spells.firstaid?.auto || cannotCast(u, w, 'firstaid')) return false;
  const range = firstaidEffect(profOf(m, 'firstaid')).range;
  const cands: HealPawn[] = 'needs' in u
    ? [...w.colonists, ...w.animals.filter((a) => a.tame && !a.gone)]
    : w.enemies.filter((e) => !e.gone && e.state === 'raid' && isRaider(e));
  let best: HealPawn | undefined, bu = 0;
  for (const c of cands) {
    const bleed = bleedRate(c.health);
    if (!(bleed > 0 || (downed(c) && hurt(c.health)))) continue;
    if (dist(u, c) > range || (c !== (u as unknown) && !hasLOS(w, u, c))) continue;
    const g = (downed(c) ? 1000 : 0) + bleed * 100 + 1;
    if (g > bu) (bu = g), (best = c);
  }
  if (!best) return false;
  return beginCast(u, w, 'firstaid', { id: best.id, x: best.x, y: best.y });
}

/** 作る物・建てる物の品質の上乗せ（スキルのレベル）: 霊長者の常に効く力＋工夫 */
export function qualityBonus(m: MagicState | undefined): number {
  if (!m) return 0;
  return (hasPerk(m, 'quality') ? 1 : 0) + (m.spells.ingenuity?.on ? ingenuityEffect(profOf(m, 'ingenuity')).quality : 0);
}

/** 不屈をかける（castSpell から）: 構えの状態効果 */
export function castIndomitable(u: Mage, w: World, p: number): void {
  addBuff(u as Buffed, 'indomitable', w.tick, Math.round(indomitableEffect(p).hours * TICKS_PER_HOUR), p);
  u.emote = { text: '🦁不屈', until: w.tick + 120 };
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 50, r: 1 });
}

/**
 * 倒れるはずの一撃のあと（hurtColonist / hurtEnemy から）: 不屈の構えがあれば、傷を一撃の前に戻して奮起する。戻したら true。
 * before は一撃の前の health の写し
 */
export function indomitableSave(u: Mage & Buffed & { health: Health }, w: World, before: Health): boolean {
  const b = buffOf(u, 'indomitable', w.tick);
  if (!b) return false;
  u.health = before;
  u.buffs = u.buffs!.filter((x) => x !== b);
  addBuff(u, 'rally', w.tick, Math.round(indomitableEffect(b.power).rallySec * TICKS_PER_SEC), b.power);
  u.emote = { text: '🦁まだ倒れない！', until: w.tick + 150 };
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 60, r: 1.4 });
  w.onLog(`🦁 ${u.name}は不屈の心で倒れずに踏みとどまった！`);
  return true;
}
/** 不屈の構えがあるか（一撃の前に health を写すかどうか） */
export function indomitableReady(u: Buffed, tick: number): boolean {
  return !!buffOf(u, 'indomitable', tick);
}

const rallyP = (u: Buffed): number | undefined => u.buffs?.find((b) => b.key === 'rally')?.power;
/** 奮起: 与ダメ・移動・作業の倍率 */
export function rallyUp(u: Buffed): number {
  const p = rallyP(u);
  return p === undefined ? 1 : 1 + indomitableEffect(p).up;
}
/** 奮起: 受けるダメージの倍率 */
export function rallyTaken(u: Buffed): number {
  const p = rallyP(u);
  return p === undefined ? 1 : 1 - indomitableEffect(p).cut;
}

/** 戦闘中の自動使用: 不屈（敵が10マス以内で、構えも奮起もないとき）。始めたら true */
export function tryHumanInCombat(u: Mage & Buffed & { x: number; y: number }, w: World, foe: { x: number; y: number }): boolean {
  const s = u.magic?.spells.indomitable;
  if (!s?.auto || cannotCast(u, w, 'indomitable') || dist(u, foe) > 10) return false;
  if (buffOf(u, 'indomitable', w.tick) || buffOf(u, 'rally', w.tick)) return false;
  return beginCast(u, w, 'indomitable');
}
