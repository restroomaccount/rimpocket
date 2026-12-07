/**
 * 部位ごとの体力（住人のみ）。
 * 頭・胴・左右の腕・左右の脚・目にそれぞれ耐久があり、怪我（切り傷・打撲・やけど）が積み重なる。
 * - 切り傷は手当てされるまで出血する。血が尽きると死亡
 * - 頭か胴の耐久が0になると死亡。腕・脚・目は0になると失われる（義肢で補える）
 * - 痛み（怪我の合計）が大きいか、血が足りないとダウン
 * needs.hp は「100 - 痛み」の要約値として残し、UI や逃げる判断に使う。
 */
import type { Colonist } from './types';
import { WIMP_DOWN_PAIN } from './traits';
import { defOrderEffect } from '../data/spells';
import { TICKS_PER_DAY } from '../core/time';
import { BODY_BY_KEY, type BodyDef, type PartDef, type PartRole } from '../data/bodies';

export type { PartDef } from '../data/bodies';
/** 部位のキー（体によって違う。人型: head/torso/larm/rarm/lleg/rleg/eyes） */
export type PartKey = string;
export type WoundKind = 'cut' | 'bruise' | 'burn' | 'frost';

/** 人型の部位（住人） */
export const PARTS: PartDef[] = BODY_BY_KEY.humanlike.parts;
export const PART_BY_KEY = Object.fromEntries(PARTS.map((p) => [p.key, p])) as Record<PartKey, PartDef>;

export const WOUNDS: Record<WoundKind, { name: string; pain: number; bleed: number }> = {
  cut: { name: '切り傷', pain: 1, bleed: 1 },
  bruise: { name: '打撲', pain: 0.8, bleed: 0 },
  burn: { name: 'やけど', pain: 1.3, bleed: 0 },
  frost: { name: '凍傷', pain: 1.1, bleed: 0 },
};

export interface Injury {
  part: PartKey;
  kind: WoundKind;
  dmg: number;
  /** 手当ての質 0..1（undefined = 未手当て） */
  tq?: number;
}

export interface Health {
  injuries: Injury[];
  blood: number; // 1 = 満タン、0 で死亡
  /** 失った部位（'lost'）と義肢（'prosthetic'） */
  lost: Partial<Record<PartKey, 'lost' | 'prosthetic'>>;
  /** 体の種類（省略 = 人型） */
  body?: string;
  /** 体の大きさ（部位の耐久・痛みの感じ方の倍率。省略 = 1） */
  size?: number;
}

/** 痛みでダウンする閾値（needs.hp ≤ 25 と同じ） */
export const DOWN_PAIN = 75;
/** ダウンする血の量 */
export const DOWN_BLOOD = 0.4;
/** 切り傷のダメージ1あたり、1日に失う血 */
const BLEED_PER_DMG = 0.02;
/** 血の回復（1日） */
const BLOOD_REGEN = 0.6;
/** 義肢の性能 */
export const PROSTHETIC_EFF = 0.85;

export function newHealth(body = 'humanlike', size = 1): Health {
  const h: Health = { injuries: [], blood: 1, lost: {} };
  if (body !== 'humanlike') h.body = body;
  if (size !== 1) h.size = size;
  return h;
}

export function bodyOf(h: Health): BodyDef {
  return BODY_BY_KEY[h.body ?? 'humanlike'] ?? BODY_BY_KEY.humanlike;
}
export function partsOf(h: Health): PartDef[] {
  return bodyOf(h).parts;
}
export function partDef(h: Health, p: PartKey): PartDef {
  return partsOf(h).find((d) => d.key === p) ?? partsOf(h)[0];
}
export function partName(h: Health, p: PartKey): string {
  return partDef(h, p).name;
}
/** 部位の耐久の上限（体の大きさを掛けたもの） */
export function partMax(h: Health, p: PartKey): number {
  return partDef(h, p).max * (h.size ?? 1);
}

export function partDamage(h: Health, p: PartKey): number {
  let s = 0;
  for (const i of h.injuries) if (i.part === p) s += i.dmg;
  return s;
}
export function partHp(h: Health, p: PartKey): number {
  if (h.lost[p] === 'lost') return 0;
  return Math.max(0, partMax(h, p) - partDamage(h, p));
}
/** 痛み（大きい体ほど同じ傷でも痛みは小さい。住人の大きさは1） */
export function pain(h: Health): number {
  let s = 0;
  for (const i of h.injuries) s += i.dmg * WOUNDS[i.kind].pain;
  return s / (h.size ?? 1);
}
/** 体力の要約 0..100（100 - 痛み） */
export function hpPct(h: Health): number {
  return Math.max(0, Math.min(100, 100 - pain(h)));
}
/** 1日あたりの出血量（大きい体ほど血が多いので減りが遅い） */
export function bleedRate(h: Health): number {
  let s = 0;
  for (const i of h.injuries) if (i.tq === undefined) s += i.dmg * WOUNDS[i.kind].bleed * BLEED_PER_DMG;
  return s / (h.size ?? 1);
}
export function untended(h: Health): boolean {
  return h.injuries.some((i) => i.tq === undefined);
}

/** 部位の働き 0..1（失った=0、義肢=0.85、怪我は半分まで下げる） */
export function partEff(h: Health, p: PartKey): number {
  const l = h.lost[p];
  if (l === 'lost') return 0;
  if (l === 'prosthetic') return PROSTHETIC_EFF;
  return 0.5 + 0.5 * (partHp(h, p) / partMax(h, p));
}
/** その働きの部位の平均（その働きの部位がない体は 1） */
function roleEff(h: Health, role: PartRole): number {
  const ps = partsOf(h).filter((p) => p.role === role);
  if (!ps.length) return 1;
  return ps.reduce((s, p) => s + partEff(h, p.key), 0) / ps.length;
}
/** 作業・攻撃の倍率（腕） */
export function armMult(h: Health): number {
  return 0.3 + 0.7 * roleEff(h, 'manip');
}
/** 移動の倍率（脚） */
export function legMult(h: Health): number {
  return 0.3 + 0.7 * roleEff(h, 'move');
}
/** 命中の倍率（目） */
export function eyeMult(h: Health): number {
  return 0.4 + 0.6 * roleEff(h, 'sight');
}

/** 当たる部位を選ぶ（失った部位には当たらない）。r は 0..1 の乱数 */
export function pickPart(h: Health, r: number): PartKey {
  const parts = partsOf(h);
  const alive = parts.filter((p) => h.lost[p.key] !== 'lost');
  const total = alive.reduce((s, p) => s + p.weight, 0);
  let x = r * total;
  for (const p of alive) if ((x -= p.weight) < 0) return p.key;
  return parts.find((p) => p.vital)!.key;
}

export type HitResult = { part: PartKey; lost?: boolean; fatal?: boolean };

/** 怪我を負わせる（住人）。部位が壊れたら lost/fatal を返す（ログや死亡処理は呼び出し側） */
export function injure(c: Colonist, part: PartKey, kind: WoundKind, dmg: number): HitResult {
  const res = injureHealth(c.health, part, kind, dmg);
  c.tended = false;
  syncHp(c);
  return res;
}

/** 怪我を負わせる（どの生き物でも） */
export function injureHealth(h: Health, part: PartKey, kind: WoundKind, dmg: number): HitResult {
  if (h.lost[part] === 'prosthetic') {
    // 義肢は痛まないが壊れる
    if (dmg >= 12) {
      h.lost[part] = 'lost';
      return { part, lost: true };
    }
    return { part };
  }
  const same = h.injuries.find((i) => i.part === part && i.kind === kind && i.tq === undefined);
  if (same) same.dmg += dmg;
  else h.injuries.push({ part, kind, dmg });
  const res: HitResult = { part };
  if (partHp(h, part) <= 0) {
    if (partDef(h, part).vital) res.fatal = true;
    else if (kind === 'bruise') {
      // 打撲では部位はちぎれない（ぼろぼろになるだけ）
      const t = h.injuries.find((i) => i.part === part && i.kind === kind && i.tq === undefined)!;
      t.dmg = Math.max(0.1, t.dmg - (partDamage(h, part) - (partMax(h, part) - 1))); // 残り耐久を1にする
    }
    else {
      // 部位を失う。その部位の怪我は傷口ひとつにまとめる（出血は続く）
      h.injuries = h.injuries.filter((i) => i.part !== part);
      h.injuries.push({ part, kind: 'cut', dmg: Math.min(12, partMax(h, part) * 0.5) });
      h.lost[part] = 'lost';
      res.lost = true;
    }
  }
  return res;
}

/** 全部の怪我を手当てする（質 tq） */
export function tendAll(c: Colonist, tq: number): void {
  tendHealth(c.health, tq);
  c.tended = true;
}
export function tendHealth(h: Health, tq: number): void {
  for (const i of h.injuries) if (i.tq === undefined) i.tq = tq;
}

/**
 * 時間経過（dt tick）: 出血・血の回復・怪我の治り。
 * rate は治りやすさ（ベッド・癒しの魔晶で上がる）。死んだら 'bled' を返す
 */
export function healthTick(c: Colonist, dt: number, rate: number): 'bled' | null {
  const before = c.health.injuries.length;
  if (tickHealth(c.health, dt, rate) === 'bled') return 'bled';
  if (c.health.injuries.length !== before && !untended(c.health)) c.tended = true;
  syncHp(c);
  return null;
}
/** 時間経過（どの生き物でも）。大きい体ほど傷の治りも（量としては）早い */
export function tickHealth(h: Health, dt: number, rate: number): 'bled' | null {
  const day = dt / TICKS_PER_DAY;
  const bleed = bleedRate(h);
  if (bleed > 0) h.blood -= bleed * day;
  else h.blood = Math.min(1, h.blood + BLOOD_REGEN * rate * day);
  if (h.blood <= 0) {
    h.blood = 0;
    return 'bled';
  }
  const size = h.size ?? 1;
  for (const i of h.injuries) {
    // 手当てした傷は早く治る（質が高いほど）。手当てしていない傷もゆっくり治る
    const heal = i.tq === undefined ? 2 : 6 + 10 * i.tq;
    i.dmg -= heal * rate * day * size;
  }
  h.injuries = h.injuries.filter((i) => i.dmg > 0.05);
  return null;
}

/** needs.hp（要約）を更新 */
export function syncHp(c: Colonist): void {
  c.needs.hp = Math.max(0, Math.min(100, 100 - pain(c.health)));
}

/** ダウンするべき状態か */
export function shouldDown(c: Colonist): boolean {
  return healthDown(c.health, downPain(c));
}
/** 住人がダウンする痛み（ひ弱は低い） */
export function downPain(c: Colonist): number {
  return (c.traits?.includes('wimp') ? WIMP_DOWN_PAIN : DOWN_PAIN) + painBonus(c);
}
/** 痛みへの耐性（ダウンする痛みの上乗せ。ディフェンスオーダー） */
export function painBonus(u: { buffs?: { key: string; power: number }[] }): number {
  const p = u.buffs?.find((b) => b.key === 'defOrder')?.power;
  return p === undefined ? 0 : defOrderEffect(p).pain;
}
/** 起き上がれる状態か（ダウンより少し余裕を持たせる） */
export function canGetUp(c: Colonist): boolean {
  return healthCanGetUp(c.health, downPain(c));
}
export function healthDown(h: Health, limit = DOWN_PAIN): boolean {
  return pain(h) >= limit || h.blood < DOWN_BLOOD;
}
export function healthCanGetUp(h: Health, limit = DOWN_PAIN): boolean {
  return pain(h) <= limit - 5 && h.blood >= DOWN_BLOOD + 0.1;
}
/** 痛みが ratio×ダウンの閾値 以下になるまで傷を軽くし、血も戻す（ダウンから自力で起き上がるとき） */
export function easeHealth(h: Health, ratio: number, limit = DOWN_PAIN): void {
  const p = pain(h), lim = limit * ratio;
  if (p > lim) for (const i of h.injuries) i.dmg *= lim / p;
  h.blood = Math.max(h.blood, DOWN_BLOOD + 0.2);
}

export function missingParts(h: Health): PartKey[] {
  return partsOf(h).filter((p) => h.lost[p.key] === 'lost').map((p) => p.key);
}

/** 古いセーブ（体力だけの敵・動物）の変換: 減っていた割合を胴の打撲にする */
export function healthFromFrac(body: string, size: number, frac: number): Health {
  const h = newHealth(body, size);
  const miss = Math.max(0, Math.min(0.7, 1 - frac));
  if (miss > 0.01) {
    const torso = partsOf(h).find((p) => p.vital && p.weight > 20) ?? partsOf(h)[0];
    const d = Math.min(partMax(h, torso.key) - 1, miss * DOWN_PAIN * size);
    h.injuries.push({ part: torso.key, kind: 'bruise', dmg: d / WOUNDS.bruise.pain, tq: 0.5 });
  }
  return h;
}

/** 古いセーブ（体力だけ）の変換: 減っていた分を打撲として胴・脚・腕に振り分ける */
export function healthFromHp(c: Colonist): Health {
  const h = newHealth();
  let rest = Math.max(0, 100 - (c.needs.hp ?? 100));
  for (const p of ['torso', 'lleg', 'rleg', 'larm', 'rarm'] as PartKey[]) {
    if (rest <= 0) break;
    const d = Math.min(rest, PART_BY_KEY[p].max * 0.6);
    h.injuries.push({ part: p, kind: 'bruise', dmg: d / WOUNDS.bruise.pain, tq: c.downed && !c.tended ? undefined : 0.5 });
    rest -= d;
  }
  if (c.downed && !c.tended) h.injuries.push({ part: 'torso', kind: 'cut', dmg: 10 });
  return h;
}
