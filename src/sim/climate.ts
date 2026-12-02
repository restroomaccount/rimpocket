import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../core/time';
import { BIOME_BY_KEY, DEFAULT_BIOME } from '../data/biomes';

/** 屋外気温(℃)。季節（年周期）＋1日の寒暖差。夏中盤が最も暑く、冬中盤が最も寒い */
export function outdoorTemp(tick: number, biome = DEFAULT_BIOME): number {
  const B = BIOME_BY_KEY[biome] ?? BIOME_BY_KEY[DEFAULT_BIOME];
  const day = tick / TICKS_PER_DAY;
  const yearPhase = (day % DAYS_PER_YEAR) / DAYS_PER_YEAR;
  const dayFrac = day % 1;
  const seasonal = B.tempMean + B.tempAmp * Math.cos(2 * Math.PI * (yearPhase - 0.3125));
  const daily = 5 * Math.cos(2 * Math.PI * (dayFrac - 14 / 24));
  return seasonal + daily;
}

export const COMFORT_MIN = 5;
export const COMFORT_MAX = 30;
export const FREEZING = -5;
export const CLIMATE_TARGET = 21;
