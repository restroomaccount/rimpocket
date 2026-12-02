/** 料理レシピ（調理台で作る） */
export interface RecipeDef {
  key: string; // 作られるアイテム
  ingredients: Record<string, number>;
  work: number;
  defaultTarget: number; // 「常に◯個用意」の初期値
  research?: string; // 必要な研究
}

export const RECIPES: RecipeDef[] = [
  { key: 'soup', ingredients: { potato: 3 }, work: 300, defaultTarget: 8 },
  { key: 'bread', ingredients: { wheat: 4 }, work: 360, defaultTarget: 4 },
  { key: 'herbstew', ingredients: { potato: 2, herb: 1 }, work: 450, defaultTarget: 4 },
  { key: 'pie', ingredients: { wheat: 2, berry: 4 }, work: 480, defaultTarget: 4 },
  { key: 'omelette', ingredients: { egg: 2, herb: 1 }, work: 300, defaultTarget: 4 },
  { key: 'porridge', ingredients: { milk: 1, wheat: 2 }, work: 300, defaultTarget: 4 },
  { key: 'feast', ingredients: { egg: 1, milk: 1, potato: 2, wheat: 2, berry: 2 }, work: 700, defaultTarget: 2, research: 'gourmet' },
];

export const RECIPE_BY_KEY = Object.fromEntries(RECIPES.map((r) => [r.key, r])) as Record<string, RecipeDef>;

/** 料理スキル → 品質の確率 [良い, 最高] */
export function qualityChance(level: number): [number, number] {
  return [Math.min(0.6, 0.08 + level * 0.03), Math.min(0.3, level * 0.015)];
}
