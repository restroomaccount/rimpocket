/** アイテム（資源）定義。データ追加で増やせる */
export type ItemGroup = 'material' | 'ingredient' | 'meal' | 'gear' | 'furniture' | 'corpse';
import { GEAR } from './gear';
import { ANIMALS } from './animals';
import { quality } from './quality';
import { THINGS } from './things';

/** 備蓄設定のカテゴリ。新しいアイテムは store（なければ group から決まる）で自動的にどれかに入る */
export type StoreCat = 'material' | 'mineral' | 'ingredient' | 'meal' | 'medical' | 'weapon' | 'apparel' | 'furniture' | 'silver' | 'corpse';
export const STORE_CATEGORIES: { key: StoreCat; name: string }[] = [
  { key: 'material', name: '資材' },
  { key: 'mineral', name: '鉱石・金属' },
  { key: 'ingredient', name: '食材' },
  { key: 'meal', name: '料理' },
  { key: 'medical', name: '医療' },
  { key: 'weapon', name: '武器' },
  { key: 'apparel', name: '防具・装飾品' },
  { key: 'furniture', name: '家具（梱包）' },
  { key: 'silver', name: '銀貨' },
  { key: 'corpse', name: '死体' },
];

export interface ItemDef {
  key: string;
  name: string;
  group: ItemGroup;
  color: number; // プレースホルダー色
  stackMax: number;
  nutrition?: number; // 食べられるなら1個あたりの満腹度回復
  eatThought?: string; // 生食時の思い
  mealMood?: number; // 料理なら食べたときの気分ボーナス
  store?: StoreCat; // 備蓄設定のカテゴリ（省略時は group から）
  mass: number; // 1個の重さ（kg）。運ぶときの量の上限に効く
  spoilDays?: number; // 常温（5℃より上）で腐るまでの日数。5℃以下（冷蔵）で2倍、0℃以下（冷凍）で腐らない
  /** 料理の分類（簡単な料理・手の込んだ料理・豪華な料理） */
  mealTier?: MealTier;
  /** 生肉（そのまま食べると「生肉を食べた」と食中毒のおそれ。ほかの食べ物を優先） */
  rawMeat?: boolean;
  /** 人肉、または人肉が入った料理（食べると「人肉を食べた」） */
  human?: boolean;
  /** レシピの材料として、このキーの代わりに使える（人肉 → お肉） */
  ingredientOf?: string;
  /** 死体: 解体で取れる肉・解体の工数・人か動物か */
  corpse?: { kind: 'human' | 'animal'; meat: number; item: string; work: number };
}

export type MealTier = 'simple' | 'fine' | 'lavish';
export const MEAL_TIER_NAME: Record<MealTier, string> = { simple: '簡単な料理', fine: '手の込んだ料理', lavish: '豪華な料理' };

/** 死体の状態: 新鮮（解体できる）→ 2日で腐敗 → 15日で白骨化（RimWorld と同じ。0℃以下では進まない） */
export const CORPSE_ROT_DAYS = 2;
export const CORPSE_BONES_DAYS = 15;
export type CorpseStage = 'fresh' | 'rotten' | 'bones';
export function corpseStage(rotDays: number): CorpseStage {
  return rotDays >= CORPSE_BONES_DAYS ? 'bones' : rotDays >= CORPSE_ROT_DAYS ? 'rotten' : 'fresh';
}
/** 解体の工数（重いほど手間） */
const butcherWork = (mass: number) => Math.round(15 + mass * 0.3);
/** 魔物の死体（スライムは残らない） */
const MONSTER_CORPSES = [
  { key: 'wolf', name: '牙狼', color: 0x7a7480, meat: 25, mass: 35 },
  { key: 'ogre', name: '大鬼', color: 0x9a5a4a, meat: 60, mass: 150 },
];

/** 家具の材料の重さ（梱包した家具の重さの計算用。下の定義と同じ値） */
const MATERIAL_MASS: Record<string, number> = { wood: 0.5, stone: 1, manastone: 0.5, wool: 0.05, iron: 1 };

/** 住人が一度に運べる重さ（kg）。腕を痛めていると減る */
export const CARRY_KG = 40;

export const ITEMS: ItemDef[] = [
  { key: 'wood', name: '木材', group: 'material', color: 0xa0703c, stackMax: 750, mass: 0.5 },
  { key: 'stone', name: '石材', group: 'material', store: 'mineral', color: 0xa9a9b0, stackMax: 750, mass: 1 },
  { key: 'manastone', name: '魔石', group: 'material', store: 'mineral', color: 0x9b6cf0, stackMax: 500, mass: 0.5 },
  { key: 'wool', name: 'ふわ毛', group: 'material', color: 0xf4f1ea, stackMax: 750, mass: 0.05 },
  { key: 'iron', name: '鉄', group: 'material', store: 'mineral', color: 0x8a8f9a, stackMax: 750, mass: 1 },
  { key: 'prosthetic', name: '魔導義肢', group: 'material', store: 'medical', color: 0xb48cff, stackMax: 50, mass: 2 },
  { key: 'salve', name: '薬草軟膏', group: 'material', store: 'medical', color: 0x6ac08a, stackMax: 250, mass: 0.1 },
  { key: 'silver', name: '銀貨', group: 'material', store: 'silver', color: 0xd8dde6, stackMax: 5000, mass: 0.01 },
  { key: 'berry', name: 'ベリー', group: 'ingredient', color: 0xc8304a, stackMax: 750, mass: 0.05, nutrition: 0.1, eatThought: 'ateBerry', spoilDays: 15 },
  { key: 'potato', name: 'じゃがいも', group: 'ingredient', color: 0xc9a25a, stackMax: 750, mass: 0.1, nutrition: 0.06, eatThought: 'ateRaw', spoilDays: 15 },
  { key: 'wheat', name: '小麦', group: 'ingredient', color: 0xe6cf6a, stackMax: 750, mass: 0.05, spoilDays: 15 },
  { key: 'herb', name: '香草', group: 'ingredient', color: 0x62b35a, stackMax: 750, mass: 0.03, spoilDays: 15 },
  { key: 'egg', name: 'たまご', group: 'ingredient', color: 0xfff3c4, stackMax: 500, mass: 0.1, spoilDays: 15 },
  { key: 'milk', name: 'ミルク', group: 'ingredient', color: 0xe8f0ff, stackMax: 500, mass: 0.1, spoilDays: 15 },
  { key: 'honey', name: 'はちみつ', group: 'ingredient', color: 0xf0b030, stackMax: 500, mass: 0.05, nutrition: 0.08, eatThought: 'ateHoney', spoilDays: 60 },
  { key: 'soup', name: '野菜スープ', group: 'meal', color: 0xe08a3c, stackMax: 200, mass: 0.4, nutrition: 0.5, mealMood: 0.06, spoilDays: 4, mealTier: 'simple' },
  { key: 'bread', name: 'パン', group: 'meal', color: 0xd9a35e, stackMax: 200, mass: 0.4, nutrition: 0.45, mealMood: 0.06, spoilDays: 4, mealTier: 'simple' },
  { key: 'herbstew', name: '香草シチュー', group: 'meal', color: 0x8fbf5a, stackMax: 200, mass: 0.4, nutrition: 0.6, mealMood: 0.12, spoilDays: 4, mealTier: 'fine' },
  { key: 'pie', name: 'ベリーパイ', group: 'meal', color: 0xb8456a, stackMax: 200, mass: 0.4, nutrition: 0.55, mealMood: 0.14, spoilDays: 4, mealTier: 'fine' },
  { key: 'omelette', name: 'ふわふわオムレツ', group: 'meal', color: 0xf2d35a, stackMax: 200, mass: 0.4, nutrition: 0.5, mealMood: 0.1, spoilDays: 4, mealTier: 'fine' },
  { key: 'porridge', name: 'ミルク粥', group: 'meal', color: 0xf0eadc, stackMax: 200, mass: 0.4, nutrition: 0.5, mealMood: 0.08, spoilDays: 4, mealTier: 'simple' },
  { key: 'honeycake', name: 'はちみつケーキ', group: 'meal', color: 0xe8b050, stackMax: 200, mass: 0.4, nutrition: 0.55, mealMood: 0.14, spoilDays: 4, mealTier: 'fine' },
  { key: 'feast', name: 'ごちそうプレート', group: 'meal', color: 0xe0603c, stackMax: 200, mass: 0.4, nutrition: 0.9, mealMood: 0.22, spoilDays: 4, mealTier: 'lavish' },
  // お肉（狩猟・解体）。生のままでも食べられるが、ほかの食べ物を優先する
  { key: 'meat', name: 'お肉', group: 'ingredient', color: 0xc8564a, stackMax: 750, mass: 0.03, nutrition: 0.05, eatThought: 'ateRawMeat', rawMeat: true, spoilDays: 15 },
  { key: 'humanmeat', name: '人肉', group: 'ingredient', color: 0xb0484a, stackMax: 750, mass: 0.03, nutrition: 0.05, eatThought: 'ateRawMeat', rawMeat: true, human: true, ingredientOf: 'meat', spoilDays: 15 },
  { key: 'meatball', name: '肉団子', group: 'meal', color: 0x9a5a3a, stackMax: 200, mass: 0.4, nutrition: 0.5, mealMood: 0.06, spoilDays: 4, mealTier: 'simple' },
  { key: 'steak', name: 'ステーキ', group: 'meal', color: 0x8a3a2a, stackMax: 200, mass: 0.4, nutrition: 0.6, mealMood: 0.12, spoilDays: 4, mealTier: 'fine' },
  // 人肉で作った料理（材料に人肉が入ると、こちらができる）
  { key: 'meatball_h', name: '肉団子（人肉）', group: 'meal', color: 0x9a5a3a, stackMax: 200, mass: 0.4, nutrition: 0.5, mealMood: 0.06, human: true, spoilDays: 4, mealTier: 'simple' },
  { key: 'steak_h', name: 'ステーキ（人肉）', group: 'meal', color: 0x8a3a2a, stackMax: 200, mass: 0.4, nutrition: 0.6, mealMood: 0.12, human: true, spoilDays: 4, mealTier: 'fine' },
  // 装備（1マス1個）
  ...GEAR.map((g): ItemDef => ({
    key: g.key, name: g.name, group: 'gear', store: g.slot === 'weapon' ? 'weapon' : 'apparel', color: g.color, stackMax: 1,
    mass: g.slot === 'weapon' ? 2 : g.slot === 'armor' ? 6 : 0.3,
  })),
  // 梱包した家具（撤去でアイテムになり、いつでも設置し直せる。1マス1個）
  ...THINGS.filter((t) => t.cost && !t.fixed && (t.category === 'furniture' || t.category === 'defense')).map((t): ItemDef => ({
    key: packKey(t.key), name: `${t.name}（梱包）`, group: 'furniture', store: 'furniture', color: 0xb98b56, stackMax: 1,
    // 材料の重さの6割（最低1kg）
    mass: Math.max(1, Math.round(Object.entries(t.cost!).reduce((a, [k, n]) => a + n * (MATERIAL_MASS[k] ?? 1), 0) * 0.6)),
  })),
  // 死体（1マス1個。新鮮なうちは解体場でお肉に。火葬・埋葬もできる）
  { key: 'corpse_human', name: '人の死体', group: 'corpse', color: 0xd8b8a0, stackMax: 1, mass: 60, corpse: { kind: 'human', meat: 40, item: 'humanmeat', work: butcherWork(60) } },
  ...[...ANIMALS, ...MONSTER_CORPSES].map((a): ItemDef => ({
    key: corpseKey(a.key), name: `${a.name}の死体`, group: 'corpse', color: a.color, stackMax: 1, mass: a.mass,
    corpse: { kind: 'animal', meat: a.meat, item: 'meat', work: butcherWork(a.mass) },
  })),
];

/** 動物・魔物の死体のアイテムキー */
export function corpseKey(animal: string): string {
  return `corpse_${animal}`;
}
/** 人肉入りの料理（ないなら null） */
export function humanVariant(meal: string): string | null {
  return ITEM_BY_KEY[`${meal}_h`]?.human ? `${meal}_h` : null;
}

/** 梱包した家具のアイテムキー */
export function packKey(def: string): string {
  return `pack_${def}`;
}
/** 梱包アイテムなら中身の家具のキー */
export function unpackDef(item: string): string | null {
  return item.startsWith('pack_') ? item.slice(5) : null;
}

export const ITEM_BY_KEY = Object.fromEntries(ITEMS.map((i) => [i.key, i])) as Record<string, ItemDef>;

export const ITEM_GROUPS: { key: ItemGroup; name: string }[] = [
  { key: 'material', name: '資材' },
  { key: 'ingredient', name: '食材' },
  { key: 'meal', name: '料理' },
  { key: 'gear', name: '装備' },
  { key: 'furniture', name: '家具' },
  { key: 'corpse', name: '死体' },
];

/** 品質（-2 粗悪 〜 0 標準 〜 4 幻の一品。src/data/quality.ts）を付けた名前 */
export function itemName(def: string, q = 0): string {
  return `${quality(q).prefix}${ITEM_BY_KEY[def]?.name ?? def}`;
}

/** 品質があるアイテム（装備・梱包した家具）。料理や資材にはない */
export function hasQuality(def: string): boolean {
  const g = ITEM_BY_KEY[def]?.group;
  return g === 'gear' || g === 'furniture';
}

/** アイテムの備蓄カテゴリ */
export function storeCat(def: string): StoreCat {
  const d = ITEM_BY_KEY[def];
  if (d?.store) return d.store;
  return d?.group === 'gear' ? 'apparel' : (d?.group ?? 'material');
}

/** 一度に運べる個数（少なくとも1個） */
export function carryLimit(def: string, kg = CARRY_KG): number {
  return Math.max(1, Math.floor(kg / ITEM_BY_KEY[def].mass + 1e-9));
}

/** 重さの表示（0.05kg → "0.05kg"、1200kg → "1200kg"） */
export function fmtKg(kg: number): string {
  return `${kg >= 10 ? Math.round(kg) : Math.round(kg * 100) / 100}kg`;
}
