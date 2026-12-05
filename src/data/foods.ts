/**
 * 料理とデザートの定義（アイテムとレシピの両方をここから作る）。
 * 材料のキーは食材のキーか、分類の「@veg」「@fruit」「@animal」「@meat」（その分類なら何でも）。
 * 肉（meat / @meat）を使う料理には人肉版（`<key>_h`）が自動でできる。
 */

/** 食材の大分類 */
export type FoodCat = 'meat' | 'veg' | 'fruit' | 'animal';
export const FOOD_CAT_NAME: Record<FoodCat, string> = { meat: '肉', veg: '野菜', fruit: '果物', animal: '畜産物' };
/** 分類で指定する材料のキー（「野菜なら何でも」など） */
export const catKey = (c: FoodCat) => `@${c}`;
export function keyCat(k: string): FoodCat | null {
  return k.startsWith('@') && k.slice(1) in FOOD_CAT_NAME ? (k.slice(1) as FoodCat) : null;
}

export type MealTier = 'simple' | 'fine' | 'lavish' | 'dessert';
export const MEAL_TIER_NAME: Record<MealTier, string> = { simple: '簡単な食事', fine: '手の込んだ食事', lavish: '豪華な食事', dessert: 'デザート' };
export const MEAL_TIERS: MealTier[] = ['simple', 'fine', 'lavish', 'dessert'];

/** 段階ごとの満腹度と気分（デザートの気分は「おやつ」の思いで付く） */
export const TIER_STATS: Record<MealTier, { nutrition: number; mood: number }> = {
  simple: { nutrition: 0.5, mood: 0.06 },
  fine: { nutrition: 0.6, mood: 0.12 },
  lavish: { nutrition: 0.9, mood: 0.22 },
  dessert: { nutrition: 0.2, mood: 0.1 },
};

export interface MealDef {
  key: string;
  name: string;
  tier: MealTier;
  color: number;
  ingredients: Record<string, number>;
  work: number; // 工数
  target: number; // 目標数の初期値
  research?: string;
}

const V = '@veg', F = '@fruit', A = '@animal';

export const MEALS: MealDef[] = [
  // 簡単な食事
  { key: 'soup', name: '野菜スープ', tier: 'simple', color: 0xe08a3c, ingredients: { [V]: 3 }, work: 4, target: 8 },
  { key: 'meatball', name: '肉団子', tier: 'simple', color: 0x9a5a3a, ingredients: { meat: 10 }, work: 5, target: 4 },
  { key: 'onigiri', name: 'おにぎり', tier: 'simple', color: 0xf4f0e6, ingredients: { rice: 3 }, work: 3, target: 4 },
  { key: 'bread', name: 'パン', tier: 'simple', color: 0xd9a35e, ingredients: { flour: 2 }, work: 6, target: 4 },
  { key: 'porridge', name: 'ミルク粥', tier: 'simple', color: 0xf0eadc, ingredients: { rice: 2, milk: 1 }, work: 5, target: 2 },
  { key: 'nikuman', name: '肉まん', tier: 'simple', color: 0xf4ece0, ingredients: { flour: 1, meat: 5 }, work: 6, target: 2 },
  // 手の込んだ食事
  { key: 'steak', name: 'ステーキ', tier: 'fine', color: 0x8a3a2a, ingredients: { meat: 8, potato: 2 }, work: 9, target: 2 },
  { key: 'omelette', name: 'ふわふわオムレツ', tier: 'fine', color: 0xf2d35a, ingredients: { egg: 2, [V]: 1 }, work: 5, target: 2 },
  { key: 'nikujaga', name: '肉じゃが', tier: 'fine', color: 0xb8864a, ingredients: { meat: 5, potato: 3 }, work: 8, target: 2 },
  { key: 'friedrice', name: 'チャーハン', tier: 'fine', color: 0xe8c860, ingredients: { rice: 3, egg: 1, meat: 3 }, work: 7, target: 2 },
  { key: 'takikomi', name: '炊き込みご飯', tier: 'fine', color: 0xc8a06a, ingredients: { rice: 3, [V]: 1, meat: 3 }, work: 8, target: 2 },
  { key: 'meatpie', name: 'ミートパイ', tier: 'fine', color: 0xc8843a, ingredients: { flour: 2, meat: 5, potato: 1 }, work: 10, target: 2 },
  { key: 'pizza', name: 'ピザ', tier: 'fine', color: 0xe0a040, ingredients: { flour: 2, milk: 1, [V]: 1, meat: 3 }, work: 10, target: 2 },
  // 豪華な食事（研究「高度な料理」）
  { key: 'feast', name: 'ごちそうプレート', tier: 'lavish', color: 0xe0603c, ingredients: { meat: 5, [V]: 2, [A]: 2, [F]: 2 }, work: 14, target: 2, research: 'gourmet' },
  { key: 'gozen', name: '森の恵みご膳', tier: 'lavish', color: 0xb05a3a, ingredients: { rice: 3, egg: 1, meat: 4, berry: 2 }, work: 14, target: 0, research: 'gourmet' },
  { key: 'creamstew', name: 'クリームシチュー', tier: 'lavish', color: 0xf4ecd8, ingredients: { meat: 5, potato: 2, [V]: 1, milk: 2 }, work: 13, target: 0, research: 'gourmet' },
  { key: 'gratin', name: 'グラタン', tier: 'lavish', color: 0xe8c070, ingredients: { flour: 1, milk: 2, potato: 3, egg: 1, meat: 3 }, work: 13, target: 0, research: 'gourmet' },
  { key: 'omurice', name: 'オムライス', tier: 'lavish', color: 0xf2d35a, ingredients: { rice: 3, egg: 3, meat: 4, milk: 1 }, work: 12, target: 0, research: 'gourmet' },
  { key: 'churrasco', name: 'シュラスコ', tier: 'lavish', color: 0x8a3a2a, ingredients: { meat: 16, [V]: 2 }, work: 14, target: 0, research: 'gourmet' },
  { key: 'curry', name: 'カレーライス', tier: 'lavish', color: 0xc8842a, ingredients: { rice: 3, meat: 5, potato: 2, [V]: 1 }, work: 14, target: 0, research: 'gourmet' },
  // デザート（食事とは別に、おやつとして食べる）
  { key: 'pie', name: 'ベリーパイ', tier: 'dessert', color: 0xb8456a, ingredients: { flour: 2, berry: 4 }, work: 10, target: 2 },
  { key: 'cookie', name: 'クッキー', tier: 'dessert', color: 0xd8a860, ingredients: { flour: 2, egg: 1, honey: 1 }, work: 8, target: 2 },
  { key: 'honeycake', name: 'はちみつケーキ', tier: 'dessert', color: 0xe8b050, ingredients: { flour: 2, honey: 2, egg: 1 }, work: 10, target: 0 },
  { key: 'pudding', name: 'プリン', tier: 'dessert', color: 0xf0d070, ingredients: { egg: 2, milk: 1, honey: 1 }, work: 8, target: 0 },
  { key: 'dango', name: 'みたらし団子', tier: 'dessert', color: 0xe8d8b0, ingredients: { rice: 2, honey: 1 }, work: 6, target: 0 },
  { key: 'chocolate', name: 'チョコレート', tier: 'dessert', color: 0x5a3220, ingredients: { cacao: 2, milk: 1, honey: 1 }, work: 8, target: 0, research: 'cacao' },
  { key: 'chococake', name: 'チョコケーキ', tier: 'dessert', color: 0x6a3a24, ingredients: { cacao: 2, flour: 2, egg: 1, milk: 1 }, work: 12, target: 0, research: 'cacao' },
];

export const MEAL_BY_KEY = Object.fromEntries(MEALS.map((m) => [m.key, m])) as Record<string, MealDef>;
/** 肉を使う料理（人肉版ができる） */
export const usesMeat = (m: MealDef) => 'meat' in m.ingredients || '@meat' in m.ingredients;

/** 石臼: 小麦5 → 小麦粉4 */
export const FLOUR_RECIPE = { ingredients: { wheat: 5 }, count: 4, work: 6 };
