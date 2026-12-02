/** 時間定数。RimWorld準拠: 1日 = 60,000tick, 1x = 60tick/秒 → 1日 1000秒(16分40秒) */
export const TICKS_PER_SECOND = 60;
export const TICKS_PER_DAY = 60_000;
export const TICKS_PER_HOUR = TICKS_PER_DAY / 24; // 2500
export const DAYS_PER_SEASON = 15;
export const SEASONS = ['春', '夏', '秋', '冬'] as const;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS.length;

/** ゲーム速度倍率。通常は SPEEDS、デバッグ用に DEBUG_SPEEDS も選べる */
export type Speed = number;
export const SPEEDS: Speed[] = [0, 1, 2, 4];
export const DEBUG_SPEEDS: Speed[] = [10, 30, 60];

export interface Calendar {
  year: number; // 1始まり
  season: number; // 0..3
  day: number; // 季節内 1始まり
  hour: number; // 0..23
  minute: number; // 0..59
  dayFraction: number; // 0..1
}

export function toCalendar(tick: number): Calendar {
  const dayIndex = Math.floor(tick / TICKS_PER_DAY);
  const tod = tick - dayIndex * TICKS_PER_DAY;
  const minuteOfDay = Math.floor((tod * 1440) / TICKS_PER_DAY);
  return {
    year: Math.floor(dayIndex / DAYS_PER_YEAR) + 1,
    season: Math.floor(dayIndex / DAYS_PER_SEASON) % SEASONS.length,
    day: (dayIndex % DAYS_PER_SEASON) + 1,
    hour: Math.floor(minuteOfDay / 60),
    minute: minuteOfDay % 60,
    dayFraction: tod / TICKS_PER_DAY,
  };
}

/** 分単位の通し番号（UI更新の間引きに使う） */
export function minuteStamp(tick: number): number {
  return Math.floor((tick * 1440) / TICKS_PER_DAY);
}

export function formatDate(c: Calendar): string {
  return `${c.year}年目 ${SEASONS[c.season]} ${c.day}日`;
}

export function formatClock(c: Calendar): string {
  return `${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`;
}

export type TimeOfDay = '朝' | '昼' | '夕' | '夜';
export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 10) return '朝';
  if (hour >= 10 && hour < 17) return '昼';
  if (hour >= 17 && hour < 20) return '夕';
  return '夜';
}

/** 夜の暗さ 0(明)..1(暗)。日の出/日没で滑らかに遷移 */
export function darkness(dayFraction: number): number {
  const h = dayFraction * 24;
  const ramp = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  if (h < 12) return 1 - ramp(4.5, 7, h); // 夜明け
  return ramp(18, 20.5, h); // 日没
}
