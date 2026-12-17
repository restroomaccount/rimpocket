/** アイテム（資源）定義。データ追加で増やせる */
export type ItemGroup = 'material' | 'ingredient' | 'meal' | 'gear' | 'furniture' | 'corpse';
import { GEAR, GEAR_BY_KEY } from './gear';
import { NATURAL_ANIMALS, butcherYield } from './animals';
import { quality } from './quality';
import { THINGS, THING_BY_KEY } from './things';
import { resolveCost, stuffName } from './stuff';
import { MEALS, TIER_STATS, usesMeat, type FoodCat, type MealTier } from './foods';
export { MEAL_TIER_NAME, type MealTier } from './foods';

/** 備蓄設定のカテゴリ。新しいアイテムは store（なければ group から決まる）で自動的にどれかに入る */
export type StoreCat = 'material' | 'mineral' | 'ingredient' | 'meal' | 'medical' | 'weapon' | 'apparel' | 'furniture' | 'silver' | 'corpse';
export const STORE_CATEGORIES: { key: StoreCat; name: string }[] = [
  { key: 'material', name: '資材' },
  { key: 'mineral', name: '鉱石・金属' },
  { key: 'ingredient', name: '食材' },
  { key: 'meal', name: '料理' },
  { key: 'medical', name: '医療' },
  { key: 'weapon', name: '武器' },
  { key: 'apparel', name: '衣服・防具・装飾品' },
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
  /** 料理の分類（簡単な食事・手の込んだ食事・豪華な食事・デザート） */
  mealTier?: MealTier;
  /** 食材の大分類（肉・野菜・果物・畜産物）。レシピの「野菜×3（何でも）」などに使える */
  foodCat?: FoodCat;
  /** 生肉（そのまま食べると「生肉を食べた」と食中毒のおそれ。ほかの食べ物を優先） */
  rawMeat?: boolean;
  /** 火がつくと爆発する（液化マナ。src/sim/fire.ts の manaBlast） */
  explosive?: boolean;
  /** 人肉、または人肉が入った料理（食べると「人肉を食べた」） */
  human?: boolean;
  /** レシピの材料として、このキーの代わりに使える（人肉 → お肉） */
  ingredientOf?: string;
  /** 死体: 解体で取れる肉・解体の工数・人か動物か */
  corpse?: { kind: 'human' | 'animal'; meat: number; item: string; work: number; leather: string | null; leatherCount: number };
}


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
  { key: 'wolf', name: '牙狼', color: 0x7a7480, mass: 35, ...butcherYield(1, 35) },
  { key: 'ogre', name: '大鬼', color: 0x9a5a4a, mass: 150, ...butcherYield(3, 150) },
];

/** 家具の材料の重さ（梱包した家具の重さの計算用。下の定義と同じ値） */
const MATERIAL_MASS: Record<string, number> = { barkcloth: 0.05, moonsilk: 0.02, aethercloth: 0.02, manaweave: 0.03, magiccircuit: 0.4, lightleather: 0.03, tanned: 0.04, heavyleather: 0.06, humanleather: 0.03, wood: 0.5, stone: 1, manastone: 0.5, wool: 0.05, iron: 1, cotton: 0.03, jade: 0.6, mithril: 0.5, gold: 1.6, adamant: 2 };

/** 住人が一度に運べる重さ（kg）。腕を痛めていると減る */
export const CARRY_KG = 40;

export const ITEMS: ItemDef[] = [
  { key: 'wood', name: '木材', group: 'material', color: 0xa0703c, stackMax: 750, mass: 0.5 },
  { key: 'stone', name: '石材', group: 'material', store: 'mineral', color: 0xa9a9b0, stackMax: 750, mass: 1 },
  { key: 'manastone', name: '魔石', group: 'material', store: 'mineral', color: 0x9b6cf0, stackMax: 500, mass: 0.5 },
  // 液化マナ: 魔力炉の燃料（魔石・マナベリーから精製、魔力の泉から湧く）。火がつくと爆発する
  { key: 'liquidmana', name: '液化マナ', group: 'material', color: 0x6ab8ff, stackMax: 750, mass: 0.02, explosive: true },
  { key: 'wool', name: 'ふわ毛', group: 'material', color: 0xf4f1ea, stackMax: 750, mass: 0.05 },
  { key: 'cotton', name: '綿花', group: 'material', color: 0xfaf8f2, stackMax: 750, mass: 0.03 },
  // 布: 樹皮革（木材から）・ムーンシルクとエーテルクロス（作れない。頼みごとのお礼・贈り物・行商人で手に入る）
  { key: 'barkcloth', name: '樹皮革', group: 'material', color: 0x9a8064, stackMax: 750, mass: 0.05 },
  { key: 'moonsilk', name: 'ムーンシルク', group: 'material', color: 0xe4e8fa, stackMax: 500, mass: 0.02 },
  { key: 'aethercloth', name: 'エーテルクロス', group: 'material', color: 0x8ad8e8, stackMax: 500, mass: 0.02 },
  // マナウィーブ: 液化マナを織り込んだ布（魔工学台）。ふつうの布より丈夫で美しい
  { key: 'manaweave', name: 'マナウィーブ', group: 'material', color: 0x7ab0f0, stackMax: 500, mass: 0.03 },
  // 魔法回路: 高度な魔法設備の部品（魔工学台でスチール10・魔石1から）
  { key: 'magiccircuit', name: '魔法回路', group: 'material', color: 0x4a8a9a, stackMax: 100, mass: 0.4 },
  // 革（解体で取れる。裁縫の生地）。人革は人の死体から（注文の材料には最初は使わない）
  { key: 'lightleather', name: '軽い革', group: 'material', color: 0xd8b088, stackMax: 750, mass: 0.03 },
  { key: 'tanned', name: 'なめし革', group: 'material', color: 0xa8683a, stackMax: 750, mass: 0.04 },
  { key: 'heavyleather', name: '重い革', group: 'material', color: 0x6a4a34, stackMax: 750, mass: 0.06 },
  { key: 'humanleather', name: '人革', group: 'material', color: 0xe0b8a0, stackMax: 750, mass: 0.03, human: true },
  { key: 'iron', name: 'スチール', group: 'material', store: 'mineral', color: 0x8a8f9a, stackMax: 750, mass: 1 },
  // 珍しい鉱石（src/data/stuff.ts の係数・src/data/terrain.ts の鉱脈）
  { key: 'jade', name: 'ヒスイ', group: 'material', store: 'mineral', color: 0x5cb88a, stackMax: 500, mass: 0.6 },
  { key: 'mithril', name: 'ミスリル', group: 'material', store: 'mineral', color: 0xb4d4ee, stackMax: 500, mass: 0.5 },
  { key: 'gold', name: 'ゴールド', group: 'material', store: 'mineral', color: 0xe8c040, stackMax: 500, mass: 1.6 },
  { key: 'adamant', name: 'アダマン', group: 'material', store: 'mineral', color: 0x585a6c, stackMax: 500, mass: 2 },
  { key: 'prosthetic', name: '魔導義肢', group: 'material', store: 'medical', color: 0xb48cff, stackMax: 50, mass: 2 },
  // 目覚めの種: 住人が使うと魔法に目覚め、その種族の種族職に就く（src/data/jobs.ts の RACE_JOBS）
  { key: 'awakenseed', name: '目覚めの種', group: 'material', store: 'medical', color: 0xc8a0ff, stackMax: 50, mass: 0.1 },
  // 魔法の巻物: 目覚めた住人が読むと汎用魔法を1つ覚える（src/data/jobs.ts の SCROLLS）
  { key: 'scroll_focus', name: '集中持続の巻物', group: 'material', store: 'medical', color: 0x6a9ae8, stackMax: 10, mass: 0.2 },
  { key: 'scroll_clean', name: 'クリーニングの巻物', group: 'material', store: 'medical', color: 0x6ac8d8, stackMax: 10, mass: 0.2 },
  { key: 'scroll_boost', name: '身体強化の巻物', group: 'material', store: 'medical', color: 0xe88a4a, stackMax: 10, mass: 0.2 },
  { key: 'scroll_bullet', name: 'マナバレットの巻物', group: 'material', store: 'medical', color: 0x9a6ae8, stackMax: 10, mass: 0.2 },
  { key: 'scroll_blink', name: 'ブリンクの巻物', group: 'material', store: 'medical', color: 0x4ad8b8, stackMax: 10, mass: 0.2 },
  { key: 'scroll_hyper', name: '超集中の巻物', group: 'material', store: 'medical', color: 0xe8c84a, stackMax: 10, mass: 0.2 },
  // 忘却の雫: 使うと天職をレベルごと忘れる。作れない（行商人がまれに売る・頼みごとのお礼）
  { key: 'oblivion', name: '忘却の雫', group: 'material', store: 'medical', color: 0x8ab8e8, stackMax: 10, mass: 0.1 },
  // 魔導士の書: 使うとジョブ「魔導士」に就く。作れない（行商人から買うか、頼みごとのお礼でもらう）
  { key: 'magebook', name: '魔導士の書', group: 'material', store: 'medical', color: 0xc8486a, stackMax: 10, mass: 1 },
  { key: 'healbook', name: '癒術士の書', group: 'material', store: 'medical', color: 0x3aa878, stackMax: 10, mass: 1 },
  { key: 'enchantbook', name: '付与術士の書', group: 'material', store: 'medical', color: 0xd88a2a, stackMax: 10, mass: 1 },
  { key: 'summonbook', name: '召喚士の書', group: 'material', store: 'medical', color: 0x8a5ad8, stackMax: 10, mass: 1 },
  { key: 'swordbook', name: '魔剣士の書', group: 'material', store: 'medical', color: 0x5a7898, stackMax: 10, mass: 1 },
  { key: 'shadowbook', name: '潜影兵の書', group: 'material', store: 'medical', color: 0x5a4a7a, stackMax: 10, mass: 1 },
  { key: 'commandbook', name: '指揮官の書', group: 'material', store: 'medical', color: 0xb8483a, stackMax: 10, mass: 1 },
  { key: 'lightbook', name: '閃刀鬼の書', group: 'material', store: 'medical', color: 0xd8b830, stackMax: 10, mass: 1 },
  { key: 'redbook', name: '赤魔道士の書', group: 'material', store: 'medical', color: 0xd02a2a, stackMax: 10, mass: 1 },
  { key: 'holybook', name: '聖騎士の書', group: 'material', store: 'medical', color: 0xc8a040, stackMax: 10, mass: 1 },
  { key: 'heavybook', name: '魔導重装の書', group: 'material', store: 'medical', color: 0x6a6a7a, stackMax: 10, mass: 1 },
  { key: 'starbook', name: '占星術士の書', group: 'material', store: 'medical', color: 0x4a5ac8, stackMax: 10, mass: 1 },
  { key: 'blastbook', name: '爆裂魔導士の書', group: 'material', store: 'medical', color: 0xd8482a, stackMax: 10, mass: 1 },
  { key: 'chronobook', name: '時空術士の書', group: 'material', store: 'medical', color: 0x2a9ab8, stackMax: 10, mass: 1 },
  { key: 'darkbook', name: '闇魔導士の書', group: 'material', store: 'medical', color: 0x6a4a9a, stackMax: 10, mass: 1 },
  { key: 'naturebook', name: '自然術士の書', group: 'material', store: 'medical', color: 0x7a9a32, stackMax: 10, mass: 1 },
  { key: 'salve', name: '薬草軟膏', group: 'material', store: 'medical', color: 0x6ac08a, stackMax: 250, mass: 0.1 },
  { key: 'silver', name: '銀貨', group: 'material', store: 'silver', color: 0xd8dde6, stackMax: 5000, mass: 0.01 },
  // 食材（素材は常温で15日。小麦粉は傷まない）
  { key: 'potato', name: 'じゃがいも', group: 'ingredient', foodCat: 'veg', color: 0xc9a25a, stackMax: 750, mass: 0.1, nutrition: 0.06, eatThought: 'ateRaw', spoilDays: 15 },
  { key: 'rice', name: '米', group: 'ingredient', foodCat: 'veg', color: 0xf4f0e0, stackMax: 750, mass: 0.05, spoilDays: 15 },
  { key: 'wheat', name: '小麦', group: 'ingredient', foodCat: 'veg', color: 0xe6cf6a, stackMax: 750, mass: 0.05, spoilDays: 15 },
  { key: 'berry', name: 'ベリー', group: 'ingredient', foodCat: 'fruit', color: 0xc8304a, stackMax: 750, mass: 0.05, nutrition: 0.1, eatThought: 'ateBerry', spoilDays: 15 },
  { key: 'egg', name: 'たまご', group: 'ingredient', foodCat: 'animal', color: 0xfff3c4, stackMax: 500, mass: 0.1, spoilDays: 15 },
  { key: 'milk', name: 'ミルク', group: 'ingredient', foodCat: 'animal', color: 0xe8f0ff, stackMax: 500, mass: 0.1, spoilDays: 15 },
  { key: 'honey', name: 'はちみつ', group: 'ingredient', foodCat: 'animal', color: 0xf0b030, stackMax: 500, mass: 0.05, nutrition: 0.08, eatThought: 'ateHoney', spoilDays: 60 },
  { key: 'meat', name: 'お肉', group: 'ingredient', foodCat: 'meat', color: 0xc8564a, stackMax: 750, mass: 0.03, nutrition: 0.05, eatThought: 'ateRawMeat', rawMeat: true, spoilDays: 3 },
  { key: 'humanmeat', name: '人肉', group: 'ingredient', foodCat: 'meat', color: 0xb0484a, stackMax: 750, mass: 0.03, nutrition: 0.05, eatThought: 'ateRawMeat', rawMeat: true, human: true, ingredientOf: 'meat', spoilDays: 3 },
  { key: 'flour', name: '小麦粉', group: 'ingredient', color: 0xf4ecdc, stackMax: 750, mass: 0.05 },
  { key: 'cacao', name: 'カカオ豆', group: 'ingredient', color: 0x8a4a2a, stackMax: 750, mass: 0.05, spoilDays: 15 },
  { key: 'manaberry', name: 'マナベリー', group: 'ingredient', color: 0x8a5ae0, stackMax: 750, mass: 0.05, spoilDays: 15 },
  // 魔物の餌: マナベリーを練り固めた、使役した魔物（天魔の器）の餌。人は食べられない
  { key: 'manafeed', name: '魔物の餌', group: 'material', color: 0x6a3ab0, stackMax: 500, mass: 0.05, spoilDays: 30 },
  // 牧草: 人は食べられない。餌箱の餌（いちばん優先）・たいまつの燃料（木材より優先）
  { key: 'hay', name: '牧草', group: 'material', color: 0xb8c860, stackMax: 750, mass: 0.02, spoilDays: 60 },
  { key: 'herb', name: '薬草', group: 'material', store: 'medical', color: 0x62b35a, stackMax: 750, mass: 0.03, spoilDays: 15 },
  // 料理・デザート（常温で4日。src/data/foods.ts）
  ...MEALS.flatMap((m): ItemDef[] => {
    const base: ItemDef = {
      key: m.key, name: m.name, group: 'meal', color: m.color, stackMax: 200, mass: 0.4,
      nutrition: TIER_STATS[m.tier].nutrition, mealMood: TIER_STATS[m.tier].mood, spoilDays: 4, mealTier: m.tier,
    };
    // 人肉で作った料理（材料に人肉が入ると、こちらができる）
    return usesMeat(m) ? [base, { ...base, key: `${m.key}_h`, name: `${m.name}（人肉）`, human: true }] : [base];
  }),
  // 装備（1マス1個）
  ...GEAR.map((g): ItemDef => ({
    key: g.key, name: g.name, group: 'gear', store: g.slot === 'weapon' ? 'weapon' : 'apparel', color: g.color, stackMax: 1,
    mass: g.slot === 'weapon' ? 2 : g.slot === 'armor' ? 6 : g.slot === 'top' ? 0.8 : 0.3,
  })),
  // 梱包した家具（撤去でアイテムになり、いつでも設置し直せる。1マス1個）
  ...THINGS.filter((t) => t.cost && !t.fixed && (t.category === 'furniture' || t.category === 'defense')).map((t): ItemDef => ({
    key: packKey(t.key), name: `${t.name}（梱包）`, group: 'furniture', store: 'furniture', color: 0xb98b56, stackMax: 1,
    // 材料の重さの6割（最低1kg）
    mass: Math.max(1, Math.round(Object.entries(resolveCost(t.cost, t.stuff)).reduce((a, [k, n]) => a + n * (MATERIAL_MASS[k] ?? 1), 0) * 0.6)),
  })),
  // 死体（1マス1個。新鮮なうちは解体場でお肉に。火葬・埋葬もできる）
  { key: 'corpse_human', name: '人の死体', group: 'corpse', color: 0xd8b8a0, stackMax: 1, mass: 60, corpse: { kind: 'human', item: 'humanmeat', work: butcherWork(60), ...butcherYield(1, 60, undefined, true) } },
  ...[...NATURAL_ANIMALS, ...MONSTER_CORPSES].map((a): ItemDef => ({
    key: corpseKey(a.key), name: `${a.name}の死体`, group: 'corpse', color: a.color, stackMax: 1, mass: a.mass,
    corpse: { kind: 'animal', meat: a.meat, item: 'meat', work: butcherWork(a.mass), leather: a.leather ?? null, leatherCount: a.leatherCount },
  })),
];

/** 動物・魔物の死体のアイテムキー */
export function corpseKey(animal: string): string {
  return `corpse_${animal.startsWith('m_') ? animal.slice(2) : animal}`; // 使役した魔物は元の魔物の死体（スライムは残らない）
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
export function itemName(def: string, q = 0, stuff?: string): string {
  return `${quality(q).prefix}${stuffName(ITEM_BY_KEY[def]?.name ?? def, stuff)}`;
}
/** アイテムの材質（装備・梱包した家具。省略時は既定の材質） */
export function itemStuff(s: { def: string; keep?: { stuff?: string } }): string | undefined {
  const g = GEAR_BY_KEY[s.def];
  if (g) return g.stuff ? s.keep?.stuff ?? g.stuff : undefined;
  const p = unpackDef(s.def);
  return p && THING_BY_KEY[p]?.stuff ? s.keep?.stuff ?? THING_BY_KEY[p].stuff : undefined;
}
/** アイテムの名前（品質・材質つき） */
export function stackName(s: { def: string; q?: number; keep?: { stuff?: string } }): string {
  return itemName(s.def, s.q ?? 0, itemStuff(s));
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
