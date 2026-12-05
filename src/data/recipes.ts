import { ITEM_BY_KEY, packKey, unpackDef } from './items';
import { SCULPTURES, THING_BY_KEY, type Bench } from './things';

/** 料理レシピ（調理台で作る） */
export interface RecipeDef {
  key: string; // 作られるアイテム（product があればレシピの名前）
  ingredients: Record<string, number>;
  work: number; // 工数（1 = 作業速度100%で60tick。料理5〜20分・製作は数時間）
  defaultTarget: number; // 「常に◯個用意」の初期値
  research?: string; // 必要な研究
  bench?: Bench; // 作る作業台（省略時は調理台）
  /** できるアイテム（省略時は key）。目標数はこのアイテムの数で数える */
  product?: string;
  /** 解体場: 死体を解体する（材料は死体1つ、工数は死体ごと） */
  butcher?: 'animal' | 'human';
  name?: string;
}

/** 目標数の「無制限」（材料がある限り作り続ける） */
export const TARGET_UNLIMITED = -1;

/** 材料の特別なキー: 新鮮な動物の死体・人の死体 */
export const CORPSE_ANIMAL = '@corpse_animal';
export const CORPSE_HUMAN = '@corpse_human';

export const RECIPES: RecipeDef[] = [
  { key: 'soup', ingredients: { potato: 3 }, work: 4, defaultTarget: 8 },
  { key: 'bread', ingredients: { wheat: 4 }, work: 6, defaultTarget: 4 },
  { key: 'herbstew', ingredients: { potato: 2, herb: 1 }, work: 8, defaultTarget: 4 },
  { key: 'pie', ingredients: { wheat: 2, berry: 4 }, work: 10, defaultTarget: 4 },
  { key: 'omelette', ingredients: { egg: 2, herb: 1 }, work: 5, defaultTarget: 4 },
  { key: 'porridge', ingredients: { milk: 1, wheat: 2 }, work: 5, defaultTarget: 4 },
  { key: 'honeycake', ingredients: { honey: 2, wheat: 2 }, work: 8, defaultTarget: 4 },
  // 工作台（装備）
  { key: 'woodsword', ingredients: { wood: 15 }, work: 40, defaultTarget: 0, bench: 'craft' },
  { key: 'stonehammer', ingredients: { stone: 20, wood: 5 }, work: 60, defaultTarget: 0, bench: 'craft' },
  { key: 'shortbow', ingredients: { wood: 20, wool: 3 }, work: 50, defaultTarget: 0, bench: 'craft' },
  { key: 'longbow', ingredients: { wood: 25, wool: 10 }, work: 70, defaultTarget: 0, bench: 'craft' },
  { key: 'staff', ingredients: { wood: 10, manastone: 5 }, work: 60, defaultTarget: 0, bench: 'craft', research: 'manastone' },
  { key: 'woolcoat', ingredients: { wool: 20 }, work: 50, defaultTarget: 0, bench: 'craft' },
  { key: 'woodarmor', ingredients: { wood: 35 }, work: 70, defaultTarget: 0, bench: 'craft' },
  { key: 'charm', ingredients: { wool: 5, manastone: 2 }, work: 40, defaultTarget: 0, bench: 'craft' },
  { key: 'feather', ingredients: { wool: 5, manastone: 3 }, work: 40, defaultTarget: 0, bench: 'craft' },
  { key: 'ring', ingredients: { stone: 5, manastone: 6 }, work: 50, defaultTarget: 0, bench: 'craft', research: 'manastone' },
  { key: 'ironsword', ingredients: { iron: 12, wood: 3 }, work: 70, defaultTarget: 0, bench: 'craft', research: 'smithing' },
  { key: 'crossbow', ingredients: { iron: 8, wood: 15 }, work: 80, defaultTarget: 0, bench: 'craft', research: 'smithing' },
  { key: 'ironarmor', ingredients: { iron: 30 }, work: 100, defaultTarget: 0, bench: 'craft', research: 'smithing' },
  { key: 'salve', ingredients: { herb: 3, wool: 1 }, work: 35, defaultTarget: 3, bench: 'craft', research: 'medicine' },
  { key: 'prosthetic', ingredients: { iron: 8, manastone: 3 }, work: 90, defaultTarget: 0, bench: 'craft', research: 'prosthetics' },
  { key: 'meatball', ingredients: { meat: 10 }, work: 5, defaultTarget: 4 },
  { key: 'steak', ingredients: { meat: 8, herb: 2 }, work: 9, defaultTarget: 2 },
  { key: 'feast', ingredients: { egg: 1, milk: 1, potato: 2, wheat: 2, berry: 2 }, work: 14, defaultTarget: 2, research: 'gourmet' },
  // 解体場（料理係）: 新鮮な死体をお肉に。目標数はお肉の数（人の死体ははじめ0 = しない）
  { key: 'butcher_animal', name: '動物を解体', product: 'meat', butcher: 'animal', ingredients: { [CORPSE_ANIMAL]: 1 }, work: 0, defaultTarget: 150, bench: 'butcher' },
  { key: 'butcher_human', name: '人の死体を解体', product: 'humanmeat', butcher: 'human', ingredients: { [CORPSE_HUMAN]: 1 }, work: 0, defaultTarget: 0, bench: 'butcher' },
  // 彫刻台（芸術）: 梱包された彫刻ができる
  ...SCULPTURES.map((s): RecipeDef => ({ key: packKey(s.key), ingredients: { [s.material]: s.amount }, work: s.work, defaultTarget: 0, bench: 'art' })),
];

export const RECIPE_BY_KEY = Object.fromEntries(RECIPES.map((r) => [r.key, r])) as Record<string, RecipeDef>;

/** できるアイテム */
export function productOf(r: RecipeDef): string {
  return r.product ?? r.key;
}
/** 材料の名前（特別なキーは「新鮮な動物の死体」など） */
export function ingredientName(k: string): string {
  return k === CORPSE_ANIMAL ? '新鮮な動物の死体' : k === CORPSE_HUMAN ? '新鮮な人の死体' : ITEM_BY_KEY[k]?.name ?? k;
}

/** レシピの表示名 */
export function recipeLabel(r: RecipeDef): string {
  if (r.name) return r.name;
  const packed = unpackDef(r.key);
  return packed ? THING_BY_KEY[packed].name : ITEM_BY_KEY[r.key].name;
}
