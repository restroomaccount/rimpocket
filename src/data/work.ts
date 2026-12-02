/** 仕事の種類とスキル */
export const WORK_TYPES = [
  { key: 'cooking', name: '料理', skill: 'cooking' },
  { key: 'animals', name: '飼育', skill: 'animals' },
  { key: 'construct', name: '建設', skill: 'construction' },
  { key: 'growing', name: '栽培', skill: 'plants' },
  { key: 'plants', name: '伐採採集', skill: 'plants' },
  { key: 'mining', name: '採掘', skill: 'mining' },
  { key: 'research', name: '研究', skill: 'intellect' },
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
] as const;
export type SkillKey = (typeof SKILLS)[number]['key'];

/** 優先度: 1(最優先)〜4, 0 = 無効 */
export type Priority = 0 | 1 | 2 | 3 | 4;
export const DEFAULT_PRIORITY: Priority = 3;

export const XP_PER_LEVEL = 1500;
export const MAX_SKILL = 20;

/** スキルLv → 作業速度倍率 (Lv0: 0.6, Lv10: 1.2, Lv20: 1.8) */
export function skillSpeed(level: number): number {
  return 0.6 + level * 0.06;
}
