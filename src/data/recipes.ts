import { ITEMS, ITEM_BY_KEY, packKey, unpackDef } from './items';
import { SCULPTURES, THING_BY_KEY, type Bench } from './things';
import { APPAREL, TIER_RESEARCH, TIER_WORK } from './apparel';
import { FLOUR_RECIPE, FOOD_CAT_NAME, MEALS, keyCat } from './foods';
import { STUFF_GROUP_BY_KEY, isStuffGroup, stuffGroupOf } from './stuff';
import type { SkillKey } from './work';

/** 料理レシピ（調理台で作る） */
export interface RecipeDef {
  key: string; // 作られるアイテム（product があればレシピの名前）
  ingredients: Record<string, number>;
  work: number; // 工数（1 = 作業速度100%で60tick。料理5〜20分・製作は数時間）
  research?: string; // 必要な研究
  bench?: Bench; // 作る作業台（省略時は調理台）
  /** できるアイテム（省略時は key）。目標数はこのアイテムの数で数える */
  product?: string;
  /** 解体場: 死体を解体する（材料は死体1つ、工数は死体ごと） */
  butcher?: 'animal' | 'human';
  name?: string;
  /** 1回でできる数（省略時は1） */
  count?: number;
  /** 素材グループの材料の既定の素材（工数はこの素材のときの値。src/data/stuff.ts） */
  stuff?: string;
  /** 素材ごとに必要な研究（スチールの剣は鍛冶） */
  stuffResearch?: Record<string, string>;
  /** できた物に材料の素材を付けない（素材グループの材料から素材そのものを作る: マナウィーブ） */
  plain?: boolean;
  /** 必要なスキルのレベル（スキルは作業台で決まる: benchSkill）。足りない住人は作らない */
  skill?: number;
}

/** 目標数の「無制限」（材料がある限り作り続ける） */
export const TARGET_UNLIMITED = -1;

/** 材料の特別なキー: 新鮮な動物の死体・人の死体 */
export const CORPSE_ANIMAL = '@corpse_animal';
export const CORPSE_HUMAN = '@corpse_human';

/** 金属（スチール・ミスリル・ゴールド・アダマン）で作るには鍛冶の研究が要る */
const SMITH = { iron: 'smithing', mithril: 'smithing', gold: 'smithing', adamant: 'smithing' };

export const RECIPES: RecipeDef[] = [
  // 調理台（料理・デザート。src/data/foods.ts）
  ...MEALS.map((m): RecipeDef => ({ key: m.key, ingredients: m.ingredients, work: m.work, ...(m.research ? { research: m.research } : {}) })),
  // 石臼（料理係）: 小麦を小麦粉に
  { key: 'flour', name: '小麦を挽く', ingredients: FLOUR_RECIPE.ingredients, count: FLOUR_RECIPE.count, work: FLOUR_RECIPE.work, bench: 'mill' },
  // 工作台（装備）
  { key: 'club', ingredients: { '@solid': 10 }, work: 20, bench: 'craft', stuff: 'wood', stuffResearch: SMITH },
  { key: 'knife', ingredients: { '@solid': 6, wood: 2 }, work: 25, bench: 'craft', stuff: 'stone', stuffResearch: SMITH },
  { key: 'spear', ingredients: { wood: 12, '@solid': 4 }, work: 30, bench: 'craft', stuff: 'stone', stuffResearch: SMITH },
  { key: 'smallbow', ingredients: { wood: 14 }, work: 30, bench: 'craft' },
  { key: 'twigstaff', ingredients: { wood: 6, manastone: 2 }, work: 35, bench: 'craft' },
  { key: 'sword', ingredients: { '@solid': 12, wood: 3 }, work: 60, bench: 'craft', stuff: 'iron', stuffResearch: SMITH },
  { key: 'hammer', ingredients: { '@solid': 20, wood: 5 }, work: 60, bench: 'craft', stuff: 'stone', stuffResearch: SMITH },
  { key: 'shortbow', ingredients: { wood: 20, wool: 3 }, work: 50, bench: 'craft' },
  { key: 'longbow', ingredients: { wood: 25, wool: 10 }, work: 70, bench: 'craft' },
  { key: 'staff', ingredients: { '@solid': 10, manastone: 5 }, work: 60, bench: 'craft', research: 'manastone', stuff: 'wood', stuffResearch: SMITH },
  { key: 'coat', ingredients: { '@fabric': 20 }, work: 50, bench: 'craft', stuff: 'wool' },
  { key: 'plate', ingredients: { '@solid': 35 }, work: 100, bench: 'craft', stuff: 'iron', stuffResearch: SMITH },
  // 裁縫台: 樹皮革（木材50 → 10）
  { key: 'barkcloth', name: '樹皮革を作る', ingredients: { wood: 50 }, count: 10, work: 25, bench: 'sew', research: 'sewing' },
  // 裁縫台: レザーアーマー（革なら何でも）
  { key: 'leatherarmor', ingredients: { '@leather': 50 }, work: 70, bench: 'sew', stuff: 'tanned' },
  { key: 'charm', ingredients: { wool: 5, manastone: 2 }, work: 40, bench: 'craft' },
  { key: 'feather', ingredients: { wool: 5, manastone: 3 }, work: 40, bench: 'craft' },
  { key: 'ring', ingredients: { stone: 5, manastone: 6 }, work: 50, bench: 'craft', research: 'manastone' },
  { key: 'crossbow', ingredients: { iron: 8, wood: 15 }, work: 80, bench: 'craft', research: 'smithing' },
  // 液化マナの精製（魔石学）: 魔石1 → 20、マナベリー10 → 2
  { key: 'liquidmana', name: '魔石から液化マナを精製', ingredients: { manastone: 1 }, count: 20, work: 12, bench: 'craft', research: 'manastone' },
  // 魔物の餌（天魔の器の使役した魔物が食べる）: マナベリー10 → 4
  { key: 'manafeed', ingredients: { manaberry: 10 }, count: 4, work: 6, bench: 'craft' },
  { key: 'liquidmana_berry', name: 'マナベリーから液化マナを精製', product: 'liquidmana', ingredients: { manaberry: 10 }, count: 2, work: 8, bench: 'craft', research: 'manastone' },
  // 魔工学台（研究「魔工学」）
  { key: 'magiccircuit', ingredients: { iron: 10, manastone: 1 }, work: 40, bench: 'magitech', research: 'magitech' },
  { key: 'manaweave', name: 'マナウィーブを織る', ingredients: { '@weavecloth': 10, liquidmana: 30 }, count: 10, work: 35, bench: 'magitech', research: 'magitech', stuff: 'cotton', plain: true },
  // マナベリーを凝縮した種（使うと魔法に目覚める）
  { key: 'awakenseed', ingredients: { manaberry: 200 }, work: 80, bench: 'craft', research: 'awakening' },
  // 初級の魔法の巻物（研究「魔導書写」）: 布＋液化マナ
  { key: 'scroll_focus', ingredients: { '@cloth': 10, liquidmana: 30 }, work: 60, bench: 'craft', research: 'scribing', stuff: 'cotton', plain: true },
  { key: 'scroll_clean', ingredients: { '@cloth': 10, liquidmana: 30 }, work: 60, bench: 'craft', research: 'scribing', stuff: 'cotton', plain: true },
  { key: 'salve', ingredients: { herb: 1, wool: 1 }, work: 35, bench: 'craft', research: 'medicine' },
  { key: 'prosthetic', ingredients: { iron: 8, manastone: 3 }, work: 90, bench: 'craft', research: 'prosthetics' },
  // 裁縫台（製作係）: 衣服
  ...APPAREL.map((a): RecipeDef => ({ key: a.key, ingredients: a.cost, work: TIER_WORK[a.tier], bench: 'sew', research: TIER_RESEARCH[a.tier], ...(a.stuff ? { stuff: a.stuff } : {}) })),
  // 解体場（料理係）: 新鮮な死体をお肉に。目標数はお肉の数（人の死体ははじめ0 = しない）
  { key: 'butcher_animal', name: '動物を解体', product: 'meat', butcher: 'animal', ingredients: { [CORPSE_ANIMAL]: 1 }, work: 0, bench: 'butcher' },
  { key: 'butcher_human', name: '人の死体を解体', product: 'humanmeat', butcher: 'human', ingredients: { [CORPSE_HUMAN]: 1 }, work: 0, bench: 'butcher' },
  // 彫刻台（芸術）: 梱包された彫刻ができる
  ...SCULPTURES.map((s): RecipeDef => ({ key: packKey(s.key), ingredients: { '@solid': s.amount }, stuff: 'wood', work: s.work, bench: 'art' })),
];

/**
 * 必要スキル（目安: すぐできる 0・簡単 2・標準 3〜4・難しい 5〜8・高度 9〜12）。
 * 衣服は段階ごと（簡単な服2・手の込んだ服4・特別な服6）。載っていないものは0
 */
export const RECIPE_SKILL: Record<string, number> = {
  // 料理（料理スキル）
  soup: 0, onigiri: 0, porridge: 0, meatball: 2, omelette: 2, bread: 2, nikuman: 2, dango: 2,
  steak: 3, nikujaga: 3, friedrice: 3, takikomi: 3, cookie: 3, pudding: 3,
  meatpie: 4, pizza: 4, pie: 4, honeycake: 4, chocolate: 4,
  chococake: 6, omurice: 6, creamstew: 6, gratin: 6, churrasco: 6, curry: 6, feast: 7, gozen: 7,
  // 製作（製作スキル）
  club: 0, knife: 2, spear: 2, smallbow: 2, twigstaff: 3, coat: 3, charm: 3, feather: 3, shortbow: 4, salve: 4,
  sword: 5, hammer: 5, longbow: 6, staff: 6, plate: 6, ring: 6, crossbow: 7, awakenseed: 8, prosthetic: 10,
  barkcloth: 2, leatherarmor: 4, liquidmana: 2, liquidmana_berry: 2, magiccircuit: 6, manaweave: 5,
  // 彫刻（芸術スキル）
  pack_sculpt_small: 3, pack_sculpt_large: 6, pack_sculpt_grand: 9,
};
const TIER_SKILL: Record<string, number> = { simple: 2, complex: 4, special: 6 };
for (const a of APPAREL) RECIPE_SKILL[a.key] ??= TIER_SKILL[a.tier];
for (const r of RECIPES) if (RECIPE_SKILL[r.key]) r.skill = RECIPE_SKILL[r.key];

export const RECIPE_BY_KEY = Object.fromEntries(RECIPES.map((r) => [r.key, r])) as Record<string, RecipeDef>;

/** 作業台で使うスキル（工作台・裁縫台は製作、彫刻台は芸術、ほかは料理） */
export function benchSkill(bench: Bench | undefined): SkillKey {
  return bench === 'craft' || bench === 'sew' || bench === 'magitech' ? 'crafting' : bench === 'art' ? 'art' : 'cooking';
}
/** レシピの必要スキル */
export function recipeSkill(r: RecipeDef): { skill: SkillKey; level: number } {
  return { skill: benchSkill(r.bench ?? 'stove'), level: r.skill ?? 0 };
}

/** できるアイテム */
export function productOf(r: RecipeDef): string {
  return r.product ?? r.key;
}
/** 材料の名前（特別なキーは「新鮮な動物の死体」など） */
export function ingredientName(k: string): string {
  const cat = keyCat(k);
  if (cat) return `${FOOD_CAT_NAME[cat]}（何でも）`;
  if (isStuffGroup(k)) return `${STUFF_GROUP_BY_KEY[k].name}（1種類）`;
  return k === CORPSE_ANIMAL ? '新鮮な動物の死体' : k === CORPSE_HUMAN ? '新鮮な人の死体' : ITEM_BY_KEY[k]?.name ?? k;
}

/** 材料の枠 k に使えるアイテムの候補（生産管理で選べる。選べない枠は空） */
export function ingredientChoices(k: string): string[] {
  if (isStuffGroup(k)) return STUFF_GROUP_BY_KEY[k].members;
  const cat = keyCat(k);
  if (cat) return ITEMS.filter((it) => it.foodCat === cat).map((it) => it.key);
  const subs = ITEMS.filter((it) => it.ingredientOf === k).map((it) => it.key);
  return subs.length ? [k, ...subs] : [];
}
/** 材質になる素材グループ（なければ undefined） */
export function recipeStuffGroup(r: RecipeDef): string | undefined {
  return stuffGroupOf(r.ingredients);
}

/** レシピの表示名 */
export function recipeLabel(r: RecipeDef): string {
  if (r.name) return r.name;
  const packed = unpackDef(r.key);
  return packed ? THING_BY_KEY[packed].name : ITEM_BY_KEY[r.key].name;
}
