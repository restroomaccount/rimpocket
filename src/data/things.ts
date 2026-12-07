import { WORK_UNIT } from './work';
import { CROPS, cropThingKey } from './crops';

/**
 * マップ上の物体（植物・建物・家具）の定義。
 * layer: 'main' は1マス1つ（木・壁・ベッド等）, 'floor' は床。
 * 見た目は view/art.ts で key から引く（後でスプライトに差し替え）。
 */
export type Bench = 'stove' | 'craft' | 'art' | 'butcher' | 'mill' | 'sew';

export interface ThingDef {
  key: string;
  name: string;
  layer: 'main' | 'floor';
  category: 'plant' | 'crop' | 'structure' | 'furniture' | 'floor' | 'defense';
  blocks: boolean; // 通行不可
  /** 向きを変えられる（椅子は向いている先のテーブルに座る） */
  rotatable?: boolean;
  /** 大きさ [横, 縦]（向き0のとき。省略時 1×1）。置いたマスが左上 */
  size?: [number, number];
  passCost: number; // 通行時の移動コスト倍率
  cost?: Record<string, number>; // 建築コスト
  work?: number; // 建築の工数（1 = 作業速度100%で60tick。WORK_UNIT）
  cutTicks?: number; // 木・茂みの伐採/採集にかかる作業量 (tick)
  yields?: Record<string, number>; // 伐採/収穫で得る資源
  regrowDays?: number; // 収穫後に再成長する日数
  matureDays?: number; // 芽吹いてから育ちきるまでの日数（自然に生える植物）
  paint?: 'path' | 'rect' | 'single'; // ドラッグ時の塗り方
  crop?: string; // 作物なら CropDef の key
  workbench?: Bench; // 作業台（どのレシピを作るか）
  /** 美しさ（RimWorld と同じ単位。品質で倍率。1つの物は1回だけ数える） */
  beauty?: number;
  /** 床の清潔さ（床だけ。0 が基準） */
  cleanliness?: number;
  /** 建てたとき建設スキルで品質が付く（家具）。彫刻は芸術スキル */
  quality?: boolean;
  /** 作業台で作る物（建築メニューには出さない。梱包品として作られ、設置する） */
  crafted?: boolean;
  researchBench?: boolean;
  /** 作業員の立ち位置がある（向いている方向の隣のマス。壁や家具を置けない） */
  workSpot?: boolean;
  /** 壁の上に建てられる（完成時に壁を解体する。ドア） */
  onWall?: boolean;
  trough?: boolean; // 家畜の餌箱
  /** 家畜の寝る場所: spot=寝床（場所の指定だけ）, bed=ベッド（眠りと傷の治りが早い） */
  animalBed?: 'spot' | 'bed';
  research?: string; // 建てるのに必要な研究
  /** 魔石で動く設備: 最大燃料と1日あたり消費量、効果と範囲 */
  /**
   * 燃料で動く設備。fuel: 燃料のアイテム（省略時は魔石）。perDay: 動いている間の1日あたりの消費。
   * light: 明かり（屋外は夜だけ・部屋の中はいつも灯る）。heat: 周りを暖める（部屋なら部屋全体をわずかに、屋外は半径2マスを+heat℃）
   */
  magic?: { effect: 'light' | 'climate' | 'growth' | 'heal' | 'guard' | 'forge' | 'bench'; max: number; perDay: number; radius: number; target?: number /* climate: 目標温度 */; fuel?: string; heat?: number };
  /** 椅子: テーブルの隣に置くと、着席して食事・くつろぐ場所になる */
  seat?: boolean;
  /** テーブル */
  table?: boolean;
  /** 魔石を生む（1日あたりの基本量、近くの魔石の鉱脈1マスごとの上乗せ、上乗せの上限、数える半径） */
  spring?: { perDay: number; perVein: number; maxBonus: number; radius: number };
  /** 魔石錬成釜: 燃料がある間 interval 日ごとに魔石 amount 個。隣のアンテナ1本ごとに boost 日短縮（最短 minInterval 日） */
  forge?: { interval: number; amount: number; boost: number; minInterval: number };
  /** 魔石作業台: 魔石の燃料がある間、作業速度がこの倍率（燃料は作業している間だけ減る） */
  benchSpeed?: number;
  /** 魔石作業台のもとになった作業台（ふつうの作業台の代わりになる） */
  upgradeOf?: string;
  /** マナ収集アンテナ（隣の魔石錬成釜を早める） */
  antenna?: boolean;
  /** 娯楽家具: 1時間あたりの娯楽の回復量、遊び方、伸びるスキル、使ったときの思い */
  joy?: { perHour: number; label: string; skill?: 'social' | 'intellect' | 'magic'; thought?: string };
  /** 敵が踏むとダメージ（再装填まで cool tick） */
  trap?: { damage: number; rearm: number };
  /** 再設置・梱包ができない（据え付けたら動かせない。解体はできる） */
  fixed?: boolean;
  /** お墓: 死体を1つ埋葬できる（掘れる地面にだけ作れる） */
  grave?: boolean;
  /** 火葬場: 指示した死体を燃やして消す */
  crematorium?: boolean;
  /** 最大耐久度（省略時は工数から決める。植物・作物・床は耐久度なし） */
  hp?: number;
}

/** 埋葬した死体が土に還るまでの日数（1年） */
export const GRAVE_DAYS = 60;
/** 埋葬・火葬の工数 */
export const BURY_WORK = 10;
export const CREMATE_WORK = 30;

/**
 * 彫刻（彫刻台で芸術スキルの住人が作る。梱包品として出来上がり、好きな場所に設置する）。
 * 美しさ = 大きさの基本値 × 素材 × 品質（RimWorld と同じ: 小50・大100・巨大400、材料の数も同じ）
 */
export const SCULPT_SIZES = [
  { key: 'small', name: '小さな彫刻', base: 50, work: 300, size: 1 },
  { key: 'large', name: '大きな彫刻', base: 100, work: 500, size: 1 },
  { key: 'grand', name: '巨大な彫刻', base: 400, work: 1750, size: 2 },
] as const;
export const SCULPT_MATERIALS = [
  { key: 'wood', name: '木', beauty: 1 },
  { key: 'stone', name: '石', beauty: 1 },
  { key: 'manastone', name: '魔石', beauty: 2.5 },
] as const;
export interface SculptureDef { key: string; name: string; material: string; amount: number; beauty: number; work: number; size: number; sizeKey: string }
export const SCULPTURES: SculptureDef[] = SCULPT_SIZES.flatMap((z) => SCULPT_MATERIALS.map((m) => ({
  key: `sculpt_${z.key}_${m.key}`, name: `${m.name}の${z.name}`, material: m.key, amount: z.base, beauty: z.base * m.beauty, work: z.work, size: z.size, sizeKey: z.key,
})));

export const THINGS: ThingDef[] = [
  { key: 'tree', name: '木', layer: 'main', category: 'plant', blocks: false, passCost: 1.8, cutTicks: 280, yields: { wood: 35 }, matureDays: 10 },
  {
    key: 'bush', name: 'ベリーの茂み', layer: 'main', category: 'plant', blocks: false, passCost: 1.3,
    cutTicks: 90, yields: { berry: 8 }, regrowDays: 3, matureDays: 4,
  },
  { key: 'wall', name: '木の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, cost: { wood: 5 }, paint: 'path', hp: 200 },
  // 魔法（バンプサンド）で作る土の壁。建てられない・時間で崩れる（Thing.expireAt）
  { key: 'airwall', name: '見えない壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 300 },
  { key: 'earthwall', name: '土の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 200 },
  // 魔法（ステラタレット）で置く星の砲台。建てられない・時間で消える。耐久は熟練度で変わる（Thing.maxHp）
  // 魔法（フォートレス）で立てるマナの壁。建てられない・時間で消える。耐久は熟練度で変わる
  { key: 'manawall', name: 'マナの壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 200 },
  { key: 'starturret', name: 'ステラタレット', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 200 },
  { key: 'door', name: '木の扉', layer: 'main', category: 'structure', blocks: false, passCost: 1.5, cost: { wood: 10 }, paint: 'path', onWall: true, hp: 150 },
  // ベッドは 1×2。向き = 足の向く方向（0=下なら枕は上のマス）
  { key: 'bed', name: 'ベッド', layer: 'main', category: 'furniture', blocks: false, passCost: 1.6, cost: { wood: 25 }, work: 50, paint: 'single', size: [1, 2], rotatable: true, beauty: 1, quality: true },
  {
    key: 'stove', name: '調理台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 30, stone: 10 }, work: 70, paint: 'path', rotatable: true, workSpot: true, workbench: 'stove',
  },
  {
    key: 'craftbench', name: '工作台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40, stone: 10 }, work: 75, paint: 'path', rotatable: true, workSpot: true, workbench: 'craft',
  },
  {
    key: 'researchbench', name: '研究机', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40 }, work: 70, paint: 'path', rotatable: true, workSpot: true, researchBench: true,
  },
  {
    key: 'boardgame', name: 'ボードゲーム卓', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 30 }, work: 45, paint: 'path', rotatable: true, beauty: 2, quality: true, joy: { perHour: 0.32, label: 'ボードゲーム', skill: 'social' },
  },
  {
    key: 'table', name: 'テーブル', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 20 }, work: 18, paint: 'path', table: true, beauty: 0.5, quality: true,
  },
  {
    key: 'table2x2', name: 'テーブル 2×2', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 50 }, work: 40, paint: 'single', table: true, size: [2, 2], beauty: 1, quality: true,
  },
  {
    key: 'table2x3', name: 'テーブル 2×3', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 70 }, work: 55, paint: 'single', table: true, size: [3, 2], rotatable: true, beauty: 1.5, quality: true,
  },
  {
    key: 'table3x3', name: 'テーブル 3×3', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 100 }, work: 70, paint: 'single', table: true, size: [3, 3], beauty: 2, quality: true,
  },
  {
    key: 'chair', name: '椅子', layer: 'main', category: 'furniture', blocks: false, passCost: 1,
    cost: { wood: 10 }, work: 12, paint: 'path', seat: true, rotatable: true, beauty: 1, quality: true,
  },
  {
    key: 'bookshelf', name: '本棚', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40 }, work: 50, paint: 'path', beauty: 2, quality: true, joy: { perHour: 0.28, label: '読書', skill: 'intellect' },
  },
  {
    key: 'swing', name: 'ブランコ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 25, wool: 5 }, work: 35, paint: 'path', beauty: 3, quality: true, joy: { perHour: 0.3, label: 'ブランコ' },
  },
  {
    key: 'hotspring', name: '魔法の温泉', layer: 'main', category: 'furniture', blocks: false, passCost: 2,
    cost: { stone: 40, manastone: 6 }, work: 180, paint: 'single', size: [2, 2], research: 'manastone', beauty: 10,
    joy: { perHour: 0.5, label: '温泉', skill: 'magic', thought: 'hotspring' },
  },
  {
    key: 'trough', name: '餌箱', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 20 }, work: 15, paint: 'path', research: 'husbandry', trough: true,
  },
  {
    key: 'animalspot', name: '家畜の寝床', layer: 'main', category: 'furniture', blocks: false, passCost: 1,
    cost: {}, work: 1, paint: 'path', animalBed: 'spot',
  },
  {
    key: 'animalbed', name: '家畜のベッド', layer: 'main', category: 'furniture', blocks: false, passCost: 1.3,
    cost: { wood: 30 }, work: 30, paint: 'path', research: 'husbandry', animalBed: 'bed', beauty: 0.5,
  },
  {
    key: 'lamp', name: '魔法灯', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 10, manastone: 2 }, work: 20, paint: 'path', research: 'manastone',
    magic: { effect: 'light', max: 10, perDay: 0.6, radius: 6 }, beauty: 2,
  },
  {
    key: 'torch', name: 'たいまつ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 15 }, work: 10, paint: 'path',
    magic: { effect: 'light', max: 20, perDay: 4, radius: 4, fuel: 'wood', heat: 2 },
  },
  {
    key: 'climate', name: '温調の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 4 }, work: 140, paint: 'path', research: 'climate',
    magic: { effect: 'climate', max: 12, perDay: 1.5, radius: 0 },
  },
  {
    key: 'fridge', name: '冷蔵の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 4 }, work: 140, paint: 'path', research: 'cooling',
    magic: { effect: 'climate', max: 12, perDay: 1.2, radius: 0, target: 3 },
  },
  {
    key: 'freezer', name: '冷凍の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 6 }, work: 160, paint: 'path', research: 'cooling',
    magic: { effect: 'climate', max: 12, perDay: 1.8, radius: 0, target: -8 },
  },
  {
    key: 'growth', name: '豊穣の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 5 }, work: 140, paint: 'path', research: 'growth',
    magic: { effect: 'growth', max: 12, perDay: 1, radius: 4 }, beauty: 3,
  },
  {
    key: 'healing', name: '癒しの魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 5 }, work: 140, paint: 'path', research: 'healing',
    magic: { effect: 'heal', max: 12, perDay: 1, radius: 4 },
  },
  {
    key: 'guard', name: '守りの魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, iron: 15, manastone: 6 }, work: 170, paint: 'path', research: 'warding',
    magic: { effect: 'guard', max: 12, perDay: 0.3, radius: 8 },
  },
  {
    key: 'manawell', name: '魔力の泉', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 30, manastone: 8 }, work: 220, paint: 'path', research: 'manawell',
    spring: { perDay: 1, perVein: 0.15, maxBonus: 1.5, radius: 4 }, beauty: 5,
  },
  {
    key: 'manaforge', name: '魔石錬成釜', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { iron: 120, manastone: 15 }, work: 300, paint: 'single', size: [2, 2], research: 'massmana',
    magic: { effect: 'forge', max: 12, perDay: 1, radius: 0 },
    forge: { interval: 5, amount: 30, boost: 0.5, minInterval: 1 },
  },
  {
    key: 'manaantenna', name: 'マナ収集アンテナ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { iron: 25, manastone: 5 }, work: 80, paint: 'path', research: 'massmana', antenna: true,
  },
  {
    key: 'spiketrap', name: 'トゲ罠', layer: 'main', category: 'defense', blocks: false, passCost: 1.2,
    cost: { wood: 10, iron: 5 }, work: 20, paint: 'path', research: 'defense', trap: { damage: 30, rearm: 1200 },
  },
  {
    key: 'stonewall', name: '石の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1,
    cost: { stone: 5 }, paint: 'path', research: 'masonry', hp: 450,
  },
  { key: 'stonefloor', name: '石畳', layer: 'floor', category: 'floor', blocks: false, passCost: 0.75, cost: { stone: 2 }, paint: 'rect', research: 'masonry', beauty: 0, cleanliness: 0 },
  { key: 'woodfloor', name: '木の床', layer: 'floor', category: 'floor', blocks: false, passCost: 0.8, cost: { wood: 2 }, paint: 'rect', beauty: 0, cleanliness: 0 },
  { key: 'carpet', name: 'ふわ毛の絨毯', layer: 'floor', category: 'floor', blocks: false, passCost: 0.8, cost: { wool: 4 }, paint: 'rect', beauty: 2, cleanliness: 0 },
  {
    key: 'butcher', name: '解体場', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40, stone: 20 }, work: 60, paint: 'single', size: [2, 1], rotatable: true, workSpot: true, workbench: 'butcher',
  },
  {
    key: 'crematorium', name: '火葬場', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 60, wood: 30 }, work: 120, paint: 'single', size: [2, 2], fixed: true, crematorium: true,
  },
  {
    key: 'grave', name: 'お墓', layer: 'main', category: 'furniture', blocks: false, passCost: 1.4,
    cost: {}, work: 30, paint: 'path', fixed: true, grave: true,
  },
  {
    key: 'millstone', name: '石臼', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 40, wood: 10 }, work: 60, paint: 'path', rotatable: true, workSpot: true, workbench: 'mill',
  },
  {
    key: 'sewbench', name: '裁縫台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40 }, work: 60, paint: 'single', size: [2, 1], rotatable: true, workSpot: true, workbench: 'sew', research: 'sewing',
  },
  {
    key: 'artbench', name: '彫刻台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40, stone: 30 }, work: 75, paint: 'path', rotatable: true, workSpot: true, workbench: 'art',
  },
  ...SCULPTURES.map((s): ThingDef => ({
    key: s.key, name: s.name, layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { [s.material]: s.amount }, work: s.work, crafted: true, quality: true, beauty: s.beauty,
    ...(s.size > 1 ? { size: [s.size, s.size] as [number, number] } : {}),
  })),
  ...CROPS.map((c): ThingDef => ({
    key: cropThingKey(c.key), name: c.name, layer: 'main', category: 'crop', blocks: false, passCost: 1.2,
    crop: c.key, yields: { [c.item]: c.yield },
  })),
];

/**
 * 工数の目安（作業速度100%）: 軽い家具 30分以内（〜20）・ベッドなど 45分〜2時間（30〜80）・重い/複雑な物 3時間以上（125〜）。
 * 壁・扉と床は 基準＋材料1個ごとの加算（重い素材ほど手間）
 */
export const WALL_BASE_WORK = 50;
export const FLOOR_BASE_WORK = 20;
export const MATERIAL_WORK: Record<string, number> = { wood: 2, stone: 6, iron: 8, manastone: 5, wool: 1 };
/** 壁・扉・床の工数の倍率（RimWorld より手軽に） */
export const STRUCTURE_WORK_MULT = 0.5;
for (const t of THINGS) {
  if (t.work !== undefined || !t.cost || (t.category !== 'structure' && t.category !== 'floor')) continue;
  const base = t.category === 'floor' ? FLOOR_BASE_WORK : WALL_BASE_WORK;
  t.work = Math.round((base + Object.entries(t.cost).reduce((a, [k, n]) => a + n * (MATERIAL_WORK[k] ?? 3), 0)) * STRUCTURE_WORK_MULT);
}

/** 魔石作業台の燃料: 作業1時間あたりの魔石 */
export const BENCH_ENERGY_PER_HOUR = 0.25;
/** 魔石作業台シリーズ（研究「魔石利用」）: ふつうの作業台の上位互換。魔石があれば作業が速い */
const MAGIC_BENCHES: { base: string; key: string; name: string; speed: number; cost: Record<string, number>; work: number }[] = [
  { base: 'stove', key: 'manastove', name: '魔石調理台', speed: 1.5, cost: { stone: 30, iron: 40, manastone: 10 }, work: 110 },
  { base: 'craftbench', key: 'manacraft', name: '魔石工作台', speed: 1.75, cost: { stone: 20, iron: 60, manastone: 12 }, work: 120 },
  { base: 'researchbench', key: 'manaresearch', name: '魔石研究机', speed: 2, cost: { wood: 40, iron: 30, manastone: 15 }, work: 110 },
  { base: 'sewbench', key: 'manasew', name: '魔石裁縫台', speed: 1.75, cost: { wood: 40, iron: 30, manastone: 10 }, work: 100 },
];
for (const m of MAGIC_BENCHES) {
  const b = THINGS.find((t) => t.key === m.base)!;
  THINGS.splice(THINGS.indexOf(b) + 1, 0, {
    ...b, key: m.key, name: m.name, cost: m.cost, work: m.work, research: 'manause',
    magic: { effect: 'bench', max: 10, perDay: 0, radius: 0 }, benchSpeed: m.speed, upgradeOf: m.base,
  });
}

export const THING_BY_KEY = Object.fromEntries(THINGS.map((t) => [t.key, t])) as Record<string, ThingDef>;
export const BUILDABLE = THINGS.filter((t) => t.cost && !t.crafted);

/** 建設にかかる作業量 (tick)。share: 撤去・取り外しなどは建設の何割か */
export function buildTicks(def: string, share = 1): number {
  return Math.max(WORK_UNIT, (THING_BY_KEY[def].work ?? 1) * share * WORK_UNIT);
}

/** 建築タブのカテゴリ。設置物は定義から自動でどれかに入る */
export type BuildCat = 'structure' | 'floor' | 'furniture' | 'production' | 'joy' | 'magic' | 'defense';
export const BUILD_CATS: { key: BuildCat; name: string }[] = [
  { key: 'structure', name: '壁・扉' },
  { key: 'floor', name: '床' },
  { key: 'furniture', name: '家具' },
  { key: 'production', name: '作業台' },
  { key: 'joy', name: '娯楽' },
  { key: 'magic', name: '魔法設備' },
  { key: 'defense', name: '防衛' },
];
/** 燃料のアイテム（魔石の設備なら manastone） */
export function fuelOf(d: ThingDef): string {
  return d.magic?.fuel ?? 'manastone';
}
/** 代わりに使える燃料（先に書いたものを優先）。木材の設備は牧草を先に使う */
const FUEL_SUBSTITUTES: Record<string, string[]> = { wood: ['hay'] };
/** 使える燃料のアイテム（優先順） */
export function fuelsOf(d: ThingDef): string[] {
  const f = fuelOf(d);
  return [...(FUEL_SUBSTITUTES[f] ?? []), f];
}
export function buildCat(d: ThingDef): BuildCat {
  if (d.magic && !d.benchSpeed) return fuelOf(d) === 'manastone' ? 'magic' : 'furniture';
  if (d.antenna) return 'magic';
  if (d.joy) return 'joy';
  if (d.workbench || d.researchBench || d.crematorium) return 'production';
  if (d.crafted) return 'joy';
  if (d.category === 'structure' || d.category === 'floor' || d.category === 'defense') return d.category;
  return 'furniture';
}

/** 最大耐久度（0 = 耐久度なし: 植物・作物・床）。壁・扉は定義の値、ほかは工数から 60〜400 */
export function maxHp(def: string): number {
  const d = THING_BY_KEY[def];
  if (!d || d.layer === 'floor' || d.category === 'plant' || d.category === 'crop') return 0;
  if (d.hp) return d.hp;
  return Math.round(Math.max(60, Math.min(400, 50 + (d.work ?? 10) * 1.2)));
}

/** 椅子でくつろぐ（テーブルの隣の椅子） */
export const SEAT_JOY = { perHour: 0.18, label: 'くつろぐ' };
/** 家具の娯楽（椅子はテーブルの隣にあるときだけ） */
export function joyOf(def: string, seatOk: boolean): ThingDef['joy'] {
  const d = THING_BY_KEY[def];
  return d?.joy ?? (d?.seat && seatOk ? SEAT_JOY : undefined);
}

/** 向き: 0=下 1=左 2=上 3=右（椅子なら座ったときに向く方向） */
export const DIRS: [number, number][] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
export const DIR_NAME = ['下', '左', '上', '右'];
/** ベッドの枕側のマス（寝る位置。向き = 足の向く方向） */
export function bedHead(th: { x: number; y: number; rot?: number }): [number, number] {
  const r = th.rot ?? 0;
  return r === 1 ? [th.x + 1, th.y] : r === 2 ? [th.x, th.y + 1] : [th.x, th.y];
}
/** 向きを考えた大きさ [横, 縦] */
export function footprint(def: string, rot = 0): [number, number] {
  const [w, h] = THING_BY_KEY[def].size ?? [1, 1];
  return rot % 2 ? [h, w] : [w, h];
}
