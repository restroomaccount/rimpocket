/**
 * 品質（7段階・RimWorld と同じ）。ItemStack.q / Gear.q / Thing.q に入る値は -2..4 で、0（省略）が標準。
 *   -2 粗悪 / -1 低品質 / 0 標準 / 1 良品 / 2 秀品 / 3 名品 / 4 幻の一品
 * 古いセーブの q（0 普通 / 1 良い / 2 最高）はそのまま 標準 / 良品 / 秀品 になる。
 */
import type { Rng } from '../core/rng';

export const MIN_Q = -2;
export const MAX_Q = 4;

export interface QualityDef {
  q: number;
  name: string;
  /** 名前の前に付ける（標準は付けない） */
  prefix: string;
  /** 美しさの倍率（マイナスの美しさにはかけない） */
  beauty: number;
  /** 値打ちの倍率 */
  value: number;
  /** 武器の威力 */
  weapon: number;
  /** 防具の守り */
  armor: number;
  /** ベッドの睡眠の回復 */
  rest: number;
  /** 娯楽家具の楽しさ */
  joy: number;
  /** 衣服の耐寒・耐暑 */
  insul: number;
}

export const QUALITIES: QualityDef[] = [
  { q: -2, name: '粗悪', prefix: '粗悪な', beauty: -0.1, value: 0.5, weapon: 0.8, armor: 0.6, rest: 0.86, joy: 0.76, insul: 0.8 },
  { q: -1, name: '低品質', prefix: '低品質の', beauty: 0.5, value: 0.75, weapon: 0.9, armor: 0.8, rest: 0.92, joy: 0.88, insul: 0.9 },
  { q: 0, name: '標準', prefix: '', beauty: 1, value: 1, weapon: 1, armor: 1, rest: 1, joy: 1, insul: 1 },
  { q: 1, name: '良品', prefix: '良品の', beauty: 2, value: 1.25, weapon: 1.1, armor: 1.15, rest: 1.08, joy: 1.12, insul: 1.1 },
  { q: 2, name: '秀品', prefix: '秀品の', beauty: 3, value: 1.5, weapon: 1.2, armor: 1.3, rest: 1.14, joy: 1.24, insul: 1.2 },
  { q: 3, name: '名品', prefix: '名品の', beauty: 5, value: 2.5, weapon: 1.45, armor: 1.45, rest: 1.25, joy: 1.4, insul: 1.3 },
  { q: 4, name: '幻の一品', prefix: '幻の', beauty: 8, value: 5, weapon: 1.65, armor: 1.8, rest: 1.6, joy: 1.8, insul: 1.4 },
];

export function quality(q = 0): QualityDef {
  return QUALITIES[Math.max(MIN_Q, Math.min(MAX_Q, Math.round(q))) - MIN_Q];
}

/** 品質による美しさ（マイナスはそのまま） */
export function qualityBeauty(base: number, q = 0): number {
  return base > 0 ? base * quality(q).beauty : base;
}

/** スキルLv → 品質の中心（RimWorld の QualityUtility と同じ） */
const CENTER = [0.7, 1.1, 1.5, 1.8, 2.0, 2.2, 2.4, 2.6, 2.8, 2.95, 3.1, 3.25, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 4.0, 4.1, 4.2];

/** 左右で広がりの違う正規分布 */
function gaussianAsym(rng: Rng, center: number, lower: number, upper: number): number {
  const u = Math.max(1e-9, rng.next()), v = rng.next();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return center + z * (z < 0 ? lower : upper);
}

/**
 * 作った物の品質。本家と同じ分布（Lv10: 低3%・標準40%・良44%・秀12%）。
 * 本家の幻の一品はひらめき（創作意欲）が必要だが、このゲームでは分布の端（Lv20で約1%）で出る。
 */
export function rollQuality(rng: Rng, level: number): number {
  const c = CENTER[Math.max(0, Math.min(20, Math.floor(level)))];
  const x = gaussianAsym(rng, c, 0.6, 0.8);
  return Math.max(0, Math.min(6, Math.floor(x))) + MIN_Q;
}

/** 品質の確率（表示・テスト用。乱数を使わず数値積分） */
export function qualityOdds(level: number): number[] {
  const c = CENTER[Math.max(0, Math.min(20, Math.floor(level)))];
  const cdf = (x: number) => {
    const s = x < c ? 0.6 : 0.8;
    return 0.5 * (1 + erf((x - c) / (s * Math.SQRT2)));
  };
  const out: number[] = [];
  for (let k = 0; k < 7; k++) out.push((k === 6 ? 1 : cdf(k + 1)) - (k === 0 ? 0 : cdf(k)));
  return out;
}

function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
