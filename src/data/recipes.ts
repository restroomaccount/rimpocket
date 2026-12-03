/** 料理レシピ（調理台で作る） */
export interface RecipeDef {
  key: string; // 作られるアイテム
  ingredients: Record<string, number>;
  work: number;
  defaultTarget: number; // 「常に◯個用意」の初期値
  research?: string; // 必要な研究
  bench?: 'stove' | 'craft'; // 作る作業台（省略時は調理台）
}

export const RECIPES: RecipeDef[] = [
  { key: 'soup', ingredients: { potato: 3 }, work: 750, defaultTarget: 8 },
  { key: 'bread', ingredients: { wheat: 4 }, work: 900, defaultTarget: 4 },
  { key: 'herbstew', ingredients: { potato: 2, herb: 1 }, work: 1120, defaultTarget: 4 },
  { key: 'pie', ingredients: { wheat: 2, berry: 4 }, work: 1200, defaultTarget: 4 },
  { key: 'omelette', ingredients: { egg: 2, herb: 1 }, work: 750, defaultTarget: 4 },
  { key: 'porridge', ingredients: { milk: 1, wheat: 2 }, work: 750, defaultTarget: 4 },
  // 工作台（装備）
  { key: 'woodsword', ingredients: { wood: 15 }, work: 2400, defaultTarget: 0, bench: 'craft' },
  { key: 'stonehammer', ingredients: { stone: 20, wood: 5 }, work: 3600, defaultTarget: 0, bench: 'craft' },
  { key: 'shortbow', ingredients: { wood: 20, wool: 3 }, work: 3000, defaultTarget: 0, bench: 'craft' },
  { key: 'longbow', ingredients: { wood: 25, wool: 10 }, work: 4200, defaultTarget: 0, bench: 'craft' },
  { key: 'staff', ingredients: { wood: 10, manastone: 5 }, work: 3600, defaultTarget: 0, bench: 'craft', research: 'manastone' },
  { key: 'woolcoat', ingredients: { wool: 20 }, work: 3000, defaultTarget: 0, bench: 'craft' },
  { key: 'woodarmor', ingredients: { wood: 35 }, work: 4200, defaultTarget: 0, bench: 'craft' },
  { key: 'charm', ingredients: { wool: 5, manastone: 2 }, work: 2400, defaultTarget: 0, bench: 'craft' },
  { key: 'feather', ingredients: { wool: 5, manastone: 3 }, work: 2400, defaultTarget: 0, bench: 'craft' },
  { key: 'ring', ingredients: { stone: 5, manastone: 6 }, work: 3000, defaultTarget: 0, bench: 'craft', research: 'manastone' },
  { key: 'ironsword', ingredients: { iron: 12, wood: 3 }, work: 4200, defaultTarget: 0, bench: 'craft', research: 'smithing' },
  { key: 'crossbow', ingredients: { iron: 8, wood: 15 }, work: 4800, defaultTarget: 0, bench: 'craft', research: 'smithing' },
  { key: 'ironarmor', ingredients: { iron: 30 }, work: 6000, defaultTarget: 0, bench: 'craft', research: 'smithing' },
  { key: 'salve', ingredients: { herb: 3, wool: 1 }, work: 2100, defaultTarget: 3, bench: 'craft', research: 'medicine' },
  { key: 'prosthetic', ingredients: { iron: 8, manastone: 3 }, work: 5400, defaultTarget: 0, bench: 'craft', research: 'prosthetics' },
  { key: 'feast', ingredients: { egg: 1, milk: 1, potato: 2, wheat: 2, berry: 2 }, work: 1750, defaultTarget: 2, research: 'gourmet' },
];

export const RECIPE_BY_KEY = Object.fromEntries(RECIPES.map((r) => [r.key, r])) as Record<string, RecipeDef>;

/** 料理スキル → 品質の確率 [良い, 最高] */
export function qualityChance(level: number): [number, number] {
  return [Math.min(0.6, 0.08 + level * 0.03), Math.min(0.3, level * 0.015)];
}
