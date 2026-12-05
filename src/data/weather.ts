/**
 * 天気の定義。晴れ > 雨/霧雨/雪 > 雷雨 > 暴風雨 の順に起こりやすい。
 * 雪は屋外気温5℃以下でだけ降る（雨・霧雨のかわりに雪になる）。雷雨・暴風雨は短め。
 */
export type SkyKind = 'clear' | 'rain' | 'drizzle' | 'rainstorm' | 'thunder' | 'snow';

export interface SkyDef {
  key: SkyKind;
  name: string;
  icon: string;
  /** 起こりやすさ（暖かいとき。雪は寒いときに雨・霧雨の分を引き継ぐ） */
  weight: number;
  /** 続く時間（時間）[最短, 最長] */
  hours: [number, number];
  /** 遠距離攻撃の命中の倍率 */
  accuracy: number;
  /** 雨: 火を弱める（30tickごとの勢いの減り） */
  douse: number;
  /** 雷が落ちる（1時間あたりの平均回数） */
  lightning: number;
}

export const SKIES: SkyDef[] = [
  { key: 'clear', name: '晴れ', icon: '☀', weight: 50, hours: [6, 16], accuracy: 1, douse: 0, lightning: 0 },
  { key: 'rain', name: '雨', icon: '☂', weight: 14, hours: [3, 9], accuracy: 0.8, douse: 0.016, lightning: 0 },
  { key: 'drizzle', name: '霧雨', icon: '🌫', weight: 14, hours: [3, 9], accuracy: 0.5, douse: 0.008, lightning: 0 },
  { key: 'snow', name: '雪', icon: '❄', weight: 0, hours: [3, 10], accuracy: 0.8, douse: 0, lightning: 0 },
  { key: 'thunder', name: '雷雨', icon: '⛈', weight: 7, hours: [1.5, 4], accuracy: 0.8, douse: 0.014, lightning: 3 },
  { key: 'rainstorm', name: '暴風雨', icon: '🌀', weight: 3, hours: [1.5, 3.5], accuracy: 0.5, douse: 0.024, lightning: 1.5 },
];
export const SKY_BY_KEY = Object.fromEntries(SKIES.map((s) => [s.key, s])) as Record<SkyKind, SkyDef>;

/** 雪が降る気温（これ以下）。雪から雨に戻るのは少し暖かくなってから */
export const SNOW_TEMP = 5;
export const SNOW_BACK_TEMP = 7;

/** 雨が降る（雨・霧雨・暴風雨・雷雨） */
export function isRainy(k: SkyKind): boolean {
  return k === 'rain' || k === 'drizzle' || k === 'rainstorm' || k === 'thunder';
}

/** 積雪（0..100）。薄雪・深雪のしきい値と移動の速さ */
export const SNOW_THIN = 20;
export const SNOW_DEEP = 60;
export const SNOW_MAX = 100;
export const SNOW_SPEED = { thin: 0.75, deep: 0.5 };
export function snowLevel(v: number): 0 | 1 | 2 {
  return v >= SNOW_DEEP ? 2 : v >= SNOW_THIN ? 1 : 0;
}
export const SNOW_LEVEL_NAME = ['', '薄雪', '深雪'];

/** 落雷の威力（物・自然の壁の耐久度を削る）・人や動物へのやけど */
export const LIGHTNING_DAMAGE = 140;
export const LIGHTNING_BURN: [number, number] = [14, 26];
