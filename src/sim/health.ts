/**
 * 部位ごとの体力（住人のみ）。
 * 頭・胴・左右の腕・左右の脚・目にそれぞれ耐久があり、怪我（切り傷・打撲・やけど）が積み重なる。
 * - 切り傷は手当てされるまで出血する。血が尽きると死亡
 * - 頭か胴の耐久が0になると死亡。腕・脚・目は0になると失われる（義肢で補える）
 * - 痛み（怪我の合計）が大きいか、血が足りないとダウン
 * needs.hp は「100 - 痛み」の要約値として残し、UI や逃げる判断に使う。
 */
import type { Colonist } from './types';
import { TICKS_PER_DAY } from '../core/time';

export type PartKey = 'head' | 'torso' | 'larm' | 'rarm' | 'lleg' | 'rleg' | 'eyes';
export type WoundKind = 'cut' | 'bruise' | 'burn';

export interface PartDef {
  key: PartKey;
  name: string;
  max: number;
  /** 攻撃が当たる確率の重み */
  weight: number;
  /** 0になると死ぬ部位 */
  vital?: boolean;
}

export const PARTS: PartDef[] = [
  { key: 'head', name: '頭', max: 35, weight: 10, vital: true },
  { key: 'torso', name: '胴', max: 60, weight: 34, vital: true },
  { key: 'larm', name: '左腕', max: 32, weight: 13 },
  { key: 'rarm', name: '右腕', max: 32, weight: 13 },
  { key: 'lleg', name: '左脚', max: 36, weight: 13 },
  { key: 'rleg', name: '右脚', max: 36, weight: 13 },
  { key: 'eyes', name: '目', max: 12, weight: 4 },
];
export const PART_BY_KEY = Object.fromEntries(PARTS.map((p) => [p.key, p])) as Record<PartKey, PartDef>;
const TOTAL_WEIGHT = PARTS.reduce((s, p) => s + p.weight, 0);

export const WOUNDS: Record<WoundKind, { name: string; pain: number; bleed: number }> = {
  cut: { name: '切り傷', pain: 1, bleed: 1 },
  bruise: { name: '打撲', pain: 0.8, bleed: 0 },
  burn: { name: 'やけど', pain: 1.3, bleed: 0 },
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

export function newHealth(): Health {
  return { injuries: [], blood: 1, lost: {} };
}

export function partDamage(h: Health, p: PartKey): number {
  let s = 0;
  for (const i of h.injuries) if (i.part === p) s += i.dmg;
  return s;
}
export function partHp(h: Health, p: PartKey): number {
  if (h.lost[p] === 'lost') return 0;
  return Math.max(0, PART_BY_KEY[p].max - partDamage(h, p));
}
export function pain(h: Health): number {
  let s = 0;
  for (const i of h.injuries) s += i.dmg * WOUNDS[i.kind].pain;
  return s;
}
/** 1日あたりの出血量 */
export function bleedRate(h: Health): number {
  let s = 0;
  for (const i of h.injuries) if (i.tq === undefined) s += i.dmg * WOUNDS[i.kind].bleed * BLEED_PER_DMG;
  return s;
}
export function untended(h: Health): boolean {
  return h.injuries.some((i) => i.tq === undefined);
}

/** 部位の働き 0..1（失った=0、義肢=0.85、怪我は半分まで下げる） */
export function partEff(h: Health, p: PartKey): number {
  const l = h.lost[p];
  if (l === 'lost') return 0;
  if (l === 'prosthetic') return PROSTHETIC_EFF;
  return 0.5 + 0.5 * (partHp(h, p) / PART_BY_KEY[p].max);
}
/** 作業・攻撃の倍率（腕） */
export function armMult(h: Health): number {
  return 0.3 + 0.7 * ((partEff(h, 'larm') + partEff(h, 'rarm')) / 2);
}
/** 移動の倍率（脚） */
export function legMult(h: Health): number {
  return 0.3 + 0.7 * ((partEff(h, 'lleg') + partEff(h, 'rleg')) / 2);
}
/** 命中の倍率（目） */
export function eyeMult(h: Health): number {
  return 0.4 + 0.6 * partEff(h, 'eyes');
}

/** 当たる部位を選ぶ（失った部位には当たらない）。r は 0..1 の乱数 */
export function pickPart(h: Health, r: number): PartKey {
  const alive = PARTS.filter((p) => h.lost[p.key] !== 'lost');
  const total = alive.reduce((s, p) => s + p.weight, 0) || TOTAL_WEIGHT;
  let x = r * total;
  for (const p of alive) if ((x -= p.weight) < 0) return p.key;
  return 'torso';
}

export type HitResult = { part: PartKey; lost?: boolean; fatal?: boolean };

/** 怪我を負わせる。部位が壊れたら lost/fatal を返す（ログや死亡処理は呼び出し側） */
export function injure(c: Colonist, part: PartKey, kind: WoundKind, dmg: number): HitResult {
  const h = c.health;
  if (h.lost[part] === 'prosthetic') {
    // 義肢は痛まないが壊れる
    if (dmg >= 12) {
      h.lost[part] = 'lost';
      syncHp(c);
      return { part, lost: true };
    }
    return { part };
  }
  const same = h.injuries.find((i) => i.part === part && i.kind === kind && i.tq === undefined);
  if (same) same.dmg += dmg;
  else h.injuries.push({ part, kind, dmg });
  c.tended = false;
  const res: HitResult = { part };
  if (partHp(h, part) <= 0) {
    if (PART_BY_KEY[part].vital) res.fatal = true;
    else if (kind === 'bruise') {
      // 打撲では部位はちぎれない（ぼろぼろになるだけ）
      const t = h.injuries.find((i) => i.part === part && i.kind === kind && i.tq === undefined)!;
      t.dmg = Math.max(0.1, t.dmg - (partDamage(h, part) - (PART_BY_KEY[part].max - 1))); // 残り耐久を1にする
    }
    else {
      // 部位を失う。その部位の怪我は傷口ひとつにまとめる（出血は続く）
      h.injuries = h.injuries.filter((i) => i.part !== part);
      h.injuries.push({ part, kind: 'cut', dmg: 12 });
      h.lost[part] = 'lost';
      res.lost = true;
    }
  }
  syncHp(c);
  return res;
}

/** 全部の怪我を手当てする（質 tq） */
export function tendAll(c: Colonist, tq: number): void {
  for (const i of c.health.injuries) if (i.tq === undefined) i.tq = tq;
  c.tended = true;
}

/**
 * 時間経過（dt tick）: 出血・血の回復・怪我の治り。
 * rate は治りやすさ（ベッド・癒しの魔晶で上がる）。死んだら 'bled' を返す
 */
export function healthTick(c: Colonist, dt: number, rate: number): 'bled' | null {
  const h = c.health;
  const day = dt / TICKS_PER_DAY;
  const bleed = bleedRate(h);
  if (bleed > 0) h.blood -= bleed * day;
  else h.blood = Math.min(1, h.blood + BLOOD_REGEN * rate * day);
  if (h.blood <= 0) {
    h.blood = 0;
    return 'bled';
  }
  for (const i of h.injuries) {
    // 手当てした傷は早く治る（質が高いほど）。手当てしていない傷もゆっくり治る
    const heal = i.tq === undefined ? 2 : 6 + 10 * i.tq;
    i.dmg -= heal * rate * day;
  }
  const before = h.injuries.length;
  h.injuries = h.injuries.filter((i) => i.dmg > 0.05);
  if (h.injuries.length !== before && !untended(h)) c.tended = true;
  syncHp(c);
  return null;
}

/** needs.hp（要約）を更新 */
export function syncHp(c: Colonist): void {
  c.needs.hp = Math.max(0, Math.min(100, 100 - pain(c.health)));
}

/** ダウンするべき状態か */
export function shouldDown(c: Colonist): boolean {
  return pain(c.health) >= DOWN_PAIN || c.health.blood < DOWN_BLOOD;
}
/** 起き上がれる状態か（ダウンより少し余裕を持たせる） */
export function canGetUp(c: Colonist): boolean {
  return pain(c.health) <= DOWN_PAIN - 5 && c.health.blood >= DOWN_BLOOD + 0.1;
}

export function missingParts(h: Health): PartKey[] {
  return PARTS.filter((p) => h.lost[p.key] === 'lost').map((p) => p.key);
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
