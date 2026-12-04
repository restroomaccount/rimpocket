/** 工数1あたりの作業tick（RimWorld と同じ: 作業速度100%で工数1＝60tick≒1.4分、工数50≒72分） */
export const WORK_UNIT = 60;
/** 工数の表示（「工数50（約1.2時間）」）。作業速度100%・1時間＝2500tick */
export function workLabel(work: number): string {
  const min = (work * WORK_UNIT * 60) / 2500;
  return `工数${work}（約${min < 60 ? `${Math.max(1, Math.round(min))}分` : `${Math.round(min / 6) / 10}時間`}）`;
}

/** 仕事の種類とスキル */
export const WORK_TYPES = [
  { key: 'doctor', name: '医療', skill: 'medicine' },
  { key: 'warden', name: '看守', skill: 'social' },
  { key: 'cooking', name: '料理', skill: 'cooking' },
  { key: 'animals', name: '飼育', skill: 'animals' },
  { key: 'hunting', name: '狩猟', skill: 'shooting' },
  { key: 'construct', name: '建設', skill: 'construction' },
  { key: 'growing', name: '栽培', skill: 'plants' },
  { key: 'plants', name: '伐採採集', skill: 'plants' },
  { key: 'mining', name: '採掘', skill: 'mining' },
  { key: 'crafting', name: '製作', skill: 'crafting' },
  { key: 'art', name: '芸術', skill: 'art' },
  { key: 'research', name: '研究', skill: 'intellect' },
  { key: 'cleaning', name: '掃除', skill: null },
  { key: 'hauling', name: '運搬', skill: null },
] as const;
export type WorkType = (typeof WORK_TYPES)[number]['key'];

export const SKILLS = [
  { key: 'construction', name: '建設' },
  { key: 'plants', name: '植物' },
  { key: 'mining', name: '採掘' },
  { key: 'cooking', name: '料理' },
  { key: 'animals', name: '飼育' },
  { key: 'intellect', name: '知識' },
  { key: 'crafting', name: '製作' },
  { key: 'art', name: '芸術' },
  { key: 'medicine', name: '医術' },
  { key: 'social', name: '社交' },
  { key: 'melee', name: '格闘' },
  { key: 'shooting', name: '射撃' },
  { key: 'magic', name: '魔法' },
] as const;
export type SkillKey = (typeof SKILLS)[number]['key'];

/** 優先度: 1(最優先)〜4, 0 = 無効 */
export type Priority = 0 | 1 | 2 | 3 | 4;
export const DEFAULT_PRIORITY: Priority = 3;

/** 生活リズム（1時間ごとの予定）。any: 自由時間（欲求しだい） */
export type ScheduleKind = 'any' | 'work' | 'sleep' | 'joy';
export const SCHEDULE_KINDS: { key: ScheduleKind; name: string; color: string }[] = [
  { key: 'any', name: '自由', color: '#cfc6b8' },
  { key: 'work', name: '仕事', color: '#d9822b' },
  { key: 'sleep', name: '睡眠', color: '#5a7ad0' },
  { key: 'joy', name: '娯楽', color: '#d070b0' },
];
/** はじめの生活リズム: 22時〜6時は睡眠、ほかは自由 */
export function defaultSchedule(): ScheduleKind[] {
  return Array.from({ length: 24 }, (_, h): ScheduleKind => (h >= 22 || h < 6 ? 'sleep' : 'any'));
}

export const XP_PER_LEVEL = 1500;
export const MAX_SKILL = 20;

/** レベルがそのまま作業速度に効くスキル（1Lvごとに+15%） */
export const DIRECT_SPEED_SKILLS: readonly string[] = ['construction', 'mining', 'plants', 'crafting', 'medicine', 'intellect'];

/**
 * スキルLv → 作業速度倍率。
 * 建設・採掘・植物・製作・医術・知識は Lv0: 40% から1Lvごとに+15%（Lv4: 100%・Lv10: 190%・Lv20: 340%）。
 * それ以外（料理など）は Lv0: 0.6, Lv10: 1.2, Lv20: 1.8
 */
export function skillSpeed(level: number, skill?: string): number {
  if (skill && DIRECT_SPEED_SKILLS.includes(skill)) return 0.4 + level * 0.15;
  return 0.6 + level * 0.06;
}
