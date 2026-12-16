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

// ---------- 月の満ち欠け（8日で一巡り。望月〔月の叡智〕の効果時間に効く） ----------
export const MOON_DAYS = 8;
const MOON_ICONS = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
const MOON_NAMES = ['新月', '三日月', '上弦の月', '十三夜', '満月', '十六夜', '下弦の月', '有明の月'];
/** 月齢 0..1（0 = 新月、0.5 = 満月）。1日目の夜が満月から始まらないよう、少しずらしてある */
export function moonPhase(tick: number): number {
  return ((tick / TICKS_PER_DAY + 1.5) % MOON_DAYS) / MOON_DAYS;
}
/** 月の明るさ 0（新月）〜1（満月） */
export function moonFullness(tick: number): number {
  return (1 - Math.cos(moonPhase(tick) * Math.PI * 2)) / 2;
}
/** 月の絵文字と名前（8段階） */
export function moonLabel(tick: number): { icon: string; name: string } {
  const k = Math.round(moonPhase(tick) * 8) % 8;
  return { icon: MOON_ICONS[k], name: MOON_NAMES[k] };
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

/** 昼の長さの季節の振れ（1=夏至 0=春分・秋分 −1=冬至）。yearFraction: 1年のうちの位置 0..1（春1日の0時が0） */
export function dayLengthSwing(yearFraction: number): number {
  return Math.cos(2 * Math.PI * (yearFraction - 0.375)); // 夏の真ん中（1年の 3/8）がいちばん長い
}
/** 日の出・日の入りの時刻（明るさがちょうど半分になる時刻）。夏 4:30/19:30・春秋 6:00/18:00・冬 7:30/16:30 */
export function sunTimes(yearFraction: number): [number, number] {
  const s = dayLengthSwing(yearFraction);
  return [6 - 1.5 * s, 18 + 1.5 * s];
}
/** 夜明け・日暮れにかかる時間（時間） */
export const TWILIGHT_HOURS = 3;
/**
 * 夜の暗さ 0(明)..1(暗)。日の出/日の入りの前後 TWILIGHT_HOURS かけてなめらかに変わる。
 * yearFraction を省くと春分・秋分（6時/18時）
 */
export function darkness(dayFraction: number, yearFraction = 0): number {
  const h = dayFraction * 24;
  const [rise, set] = sunTimes(yearFraction);
  const half = TWILIGHT_HOURS / 2;
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  if (h < 12) return 1 - smooth(rise - half, rise + half, h); // 夜明け
  return smooth(set - half, set + half, h); // 日暮れ
}
/** その tick の暗さ（季節の日の長さを含む） */
export function darknessAt(tick: number): number {
  const day = tick / TICKS_PER_DAY;
  return darkness(day - Math.floor(day), (day % DAYS_PER_YEAR) / DAYS_PER_YEAR);
}
