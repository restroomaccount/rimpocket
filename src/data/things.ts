import { WORK_UNIT } from './work';
import { CROPS, cropThingKey } from './crops';
import { STUFF_BY_KEY, resolveCost, stuffGroupOf, stuffName, stuffRatio } from './stuff';

/**
 * マップ上の物体（植物・建物・家具）の定義。
 * layer: 'main' は1マス1つ（木・壁・ベッド等）, 'floor' は床, 'rug' は床の上・家具の下に敷く絨毯,
 * 'conduit' は魔導線（壁や家具の下にも置ける）。
 * 見た目は view/art.ts で key から引く（後でスプライトに差し替え）。
 */
export type Bench = 'stove' | 'craft' | 'art' | 'butcher' | 'mill' | 'sew' | 'magitech';

export interface ThingDef {
  key: string;
  name: string;
  layer: 'main' | 'floor' | 'rug' | 'conduit';
  category: 'plant' | 'crop' | 'structure' | 'furniture' | 'floor' | 'defense' | 'conduit';
  blocks: boolean; // 通行不可
  /** 向きを変えられる（椅子は向いている先のテーブルに座る） */
  rotatable?: boolean;
  /** 大きさ [横, 縦]（向き0のとき。省略時 1×1）。置いたマスが左上 */
  size?: [number, number];
  passCost: number; // 通行時の移動コスト倍率
  cost?: Record<string, number>; // 建築コスト（素材グループ `@solid` などを1つまで含められる。src/data/stuff.ts）
  /** 既定の材質（cost に素材グループがある物。定義の数値はこの材質のときの値） */
  stuff?: string;
  /** 材質ごとに必要な研究（石の壁は石工） */
  stuffResearch?: Record<string, string>;
  work?: number; // 建築の工数（1 = 作業速度100%で60tick。WORK_UNIT）
  cutTicks?: number; // 木・茂みの伐採/採集にかかる作業量 (tick)
  yields?: Record<string, number>; // 伐採/収穫で得る資源
  regrowDays?: number; // 収穫後に再成長する日数
  matureDays?: number; // 芽吹いてから育ちきるまでの日数（自然に生える植物）
  paint?: 'path' | 'rect' | 'single'; // ドラッグ時の塗り方
  crop?: string; // 作物なら CropDef の key
  workbench?: Bench; // 作業台（どのレシピを作るか）
  /** 建てるのに必要な建設スキルのレベル（足りない住人は建てない。BUILD_SKILL で設定） */
  skill?: number;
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
  /**
   * 効果のある設備（効果と範囲）。fuel があれば燃料（木材など）で動き、max: 最大燃料・perDay: 動いている間の1日あたりの消費。
   * fuel がなければエーテル設備（et: 必要エーテル量。魔力網から供給されている間だけ動く）。
   * light: 明かり（屋外は夜だけ・部屋の中はいつも灯る）。heat: 周りを暖める（部屋なら部屋全体をわずかに、屋外は半径2マスを+heat℃）
   */
  magic?: { effect: 'light' | 'climate' | 'growth' | 'heal' | 'guard' | 'forge' | 'bench'; radius: number; target?: number /* climate: 目標温度 */; fuel?: string; max?: number; perDay?: number; heat?: number };
  /** エーテル設備の必要エーテル量（Et）。魔力網（魔力炉と魔導線）から5マス以内なら接続される */
  et?: number;
  /** 魔力炉: 燃料（液化マナ）がある間 output Et を供給。max: 最大燃料、perDay: 全力で供給したときの1日あたりの消費（負荷に比例） */
  reactor?: { output: number; fuel: string; max: number; perDay: number };
  /** 椅子: テーブルの隣に置くと、着席して食事・くつろぐ場所になる */
  seat?: boolean;
  /** 座り心地（椅子 = 1）。くつろぐ娯楽の速さに掛かり、1より大きければ座って食べると気分が上がる */
  comfort?: number;
  /** テーブル */
  table?: boolean;
  /** 液化マナが湧く（1日あたりの基本量、近くの魔石の鉱脈1マスごとの上乗せ、上乗せの上限、数える半径） */
  spring?: { perDay: number; perVein: number; maxBonus: number; radius: number };
  /** 魔石錬成釜: エーテルが来ている間 interval 日ごとに魔石 amount 個。隣のアンテナ1本ごとに boost 日短縮（最短 minInterval 日） */
  forge?: { interval: number; amount: number; boost: number; minInterval: number };
  /** 魔石作業台: エーテルが来ている間、作業速度がこの倍率 */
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
  /** 屋根の支え（まわり ROOF_SUPPORT_RANGE マスまでの屋根を支える。壁・扉・柱。岩山も支える） */
  holdsRoof?: boolean;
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
export interface SculptureDef { key: string; name: string; amount: number; beauty: number; work: number; size: number; sizeKey: string }
/** 彫刻は材質（硬い素材）で美しさが変わる（木・石・スチール ×1、魔石 ×2.5、ヒスイ ×3、ゴールド ×5 など。src/data/stuff.ts） */
export const SCULPTURES: SculptureDef[] = SCULPT_SIZES.map((z) => ({
  key: `sculpt_${z.key}`, name: z.name, amount: z.base, beauty: z.base, work: z.work, size: z.size, sizeKey: z.key,
}));

/** 絨毯の大きさ [横, 縦] */
export const RUG_SIZES: [number, number][] = [[2, 2], [2, 3], [3, 2], [3, 3], [4, 4], [5, 5]];

export const THINGS: ThingDef[] = [
  { key: 'tree', name: '木', layer: 'main', category: 'plant', blocks: false, passCost: 1.8, cutTicks: 280, yields: { wood: 35 }, matureDays: 10 },
  {
    key: 'bush', name: 'ベリーの茂み', layer: 'main', category: 'plant', blocks: false, passCost: 1.3,
    cutTicks: 90, yields: { berry: 8 }, regrowDays: 3, matureDays: 4,
  },
  { key: 'wall', name: '壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, cost: { '@solid': 5 }, stuff: 'wood', stuffResearch: { stone: 'masonry', jade: 'masonry' }, paint: 'path', hp: 200, holdsRoof: true },
  // 魔法（バンプサンド）で作る土の壁。建てられない・時間で崩れる（Thing.expireAt）
  { key: 'airwall', name: '見えない壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 300 },
  { key: 'earthwall', name: '土の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 200 },
  // 魔法（ステラタレット）で置く星の砲台。建てられない・時間で消える。耐久は熟練度で変わる（Thing.maxHp）
  // 魔法（フォートレス）で立てるマナの壁。建てられない・時間で消える。耐久は熟練度で変わる
  { key: 'manawall', name: 'マナの壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 200 },
  // 魔法（世界樹の苗）で植える聖なる木。建てられない・コロニーに1本。Thing.growth で育つ（src/sim/elf.ts）
  { key: 'worldtree', name: '世界樹', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 400, beauty: 20 }, // 耐久度は育ちの段階で上がる（World.thingMaxHp・WORLDTREE_HP）
  { key: 'starturret', name: 'ステラタレット', layer: 'main', category: 'structure', blocks: true, passCost: 1, hp: 200 },
  { key: 'door', name: '扉', layer: 'main', category: 'structure', blocks: false, passCost: 1.5, cost: { '@solid': 10 }, stuff: 'wood', paint: 'path', onWall: true, hp: 150, holdsRoof: true },
  // 柱: 屋根を支える。壁と違って通れて、視線もさえぎらない（部屋の境界にもならない）
  { key: 'pillar', name: '柱', layer: 'main', category: 'furniture', blocks: false, passCost: 1, cost: { '@solid': 30 }, stuff: 'wood', stuffResearch: { stone: 'masonry', jade: 'masonry' }, work: 15, paint: 'single', hp: 200, holdsRoof: true, fixed: true },
  // ベッドは 1×2。向き = 足の向く方向（0=下なら枕は上のマス）
  { key: 'bed', name: 'ベッド', layer: 'main', category: 'furniture', blocks: false, passCost: 1.6, cost: { '@solid': 25 }, stuff: 'wood', work: 50, paint: 'single', size: [1, 2], rotatable: true, beauty: 1, quality: true },
  {
    key: 'stove', name: '調理台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 30, stone: 10 }, stuff: 'wood', work: 70, paint: 'path', rotatable: true, workSpot: true, workbench: 'stove',
  },
  {
    key: 'craftbench', name: '工作台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 40, stone: 10 }, stuff: 'wood', work: 75, paint: 'path', rotatable: true, workSpot: true, workbench: 'craft',
  },
  {
    key: 'researchbench', name: '研究机', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 40 }, stuff: 'wood', work: 70, paint: 'path', rotatable: true, workSpot: true, researchBench: true,
  },
  {
    key: 'boardgame', name: 'ボードゲーム卓', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 30 }, stuff: 'wood', work: 45, paint: 'path', rotatable: true, beauty: 2, quality: true, joy: { perHour: 0.32, label: 'ボードゲーム', skill: 'social' },
  },
  {
    key: 'table', name: 'テーブル', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20 }, stuff: 'wood', work: 18, paint: 'path', table: true, beauty: 0.5, quality: true,
  },
  {
    key: 'table2x2', name: 'テーブル 2×2', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 50 }, stuff: 'wood', work: 40, paint: 'single', table: true, size: [2, 2], beauty: 1, quality: true,
  },
  {
    key: 'table2x3', name: 'テーブル 2×3', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 70 }, stuff: 'wood', work: 55, paint: 'single', table: true, size: [3, 2], rotatable: true, beauty: 1.5, quality: true,
  },
  {
    key: 'table3x3', name: 'テーブル 3×3', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 100 }, stuff: 'wood', work: 70, paint: 'single', table: true, size: [3, 3], beauty: 2, quality: true,
  },
  {
    key: 'chair', name: '椅子', layer: 'main', category: 'furniture', blocks: false, passCost: 1,
    cost: { '@solid': 10 }, stuff: 'wood', work: 12, paint: 'path', seat: true, rotatable: true, beauty: 1, quality: true,
  },
  // ソファ: 椅子の上位（座り心地1.6・美しさ3）。生地なら何でも（ムーンシルクやエーテルクロスだと美しい）
  {
    key: 'sofa', name: 'ソファ', layer: 'main', category: 'furniture', blocks: false, passCost: 1.2,
    cost: { '@fabric': 40, wood: 10 }, stuff: 'wool', work: 45, paint: 'path', seat: true, comfort: 1.6, rotatable: true, beauty: 3, quality: true, research: 'sewing',
  },
  {
    key: 'bookshelf', name: '本棚', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 40 }, stuff: 'wood', work: 50, paint: 'path', beauty: 2, quality: true, joy: { perHour: 0.28, label: '読書', skill: 'intellect' },
  },
  {
    key: 'swing', name: 'ブランコ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 25, wool: 5 }, stuff: 'wood', work: 35, paint: 'path', beauty: 3, quality: true, joy: { perHour: 0.3, label: 'ブランコ' },
  },
  {
    key: 'hotspring', name: '魔法の温泉', layer: 'main', category: 'furniture', blocks: false, passCost: 2,
    cost: { '@solid': 40, manastone: 6 }, stuff: 'stone', work: 180, paint: 'single', size: [2, 2], research: 'manastone', beauty: 10,
    joy: { perHour: 0.5, label: '温泉', skill: 'magic', thought: 'hotspring' },
  },
  {
    key: 'trough', name: '餌箱', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20 }, stuff: 'wood', work: 15, paint: 'path', research: 'husbandry', trough: true,
  },
  {
    key: 'animalspot', name: '家畜の寝床', layer: 'main', category: 'furniture', blocks: false, passCost: 1,
    cost: {}, work: 1, paint: 'path', animalBed: 'spot',
  },
  {
    key: 'animalbed', name: '家畜のベッド', layer: 'main', category: 'furniture', blocks: false, passCost: 1.3,
    cost: { '@solid': 30 }, stuff: 'wood', work: 30, paint: 'path', research: 'husbandry', animalBed: 'bed', beauty: 0.5,
  },
  // エーテル網: 魔力炉（液化マナで500Et）と魔導線（壁や家具の下にも置ける）
  {
    key: 'manareactor', name: '低出力魔力炉', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { iron: 60, manastone: 10 }, work: 160, paint: 'path', research: 'manastone',
    reactor: { output: 500, fuel: 'liquidmana', max: 200, perDay: 50 },
  },
  // 安定魔力炉（2×2・据え付け式）: 2400Et。燃費は低出力魔力炉の約6割
  {
    key: 'stablereactor', name: '安定魔力炉', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { iron: 200, manastone: 30, magiccircuit: 8 }, work: 400, paint: 'single', size: [2, 2], research: 'effreactor', fixed: true,
    reactor: { output: 2400, fuel: 'liquidmana', max: 600, perDay: 140 },
  },
  {
    key: 'conduit', name: '魔導線', layer: 'conduit', category: 'conduit', blocks: false, passCost: 1,
    cost: { iron: 1 }, work: 4, paint: 'path', research: 'manastone', hp: 60,
  },
  {
    key: 'lamp', name: '魔法灯', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 10, manastone: 2 }, stuff: 'wood', work: 20, paint: 'path', research: 'manastone',
    magic: { effect: 'light', radius: 6 }, et: 30, beauty: 2,
  },
  {
    key: 'torch', name: 'たいまつ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 15 }, work: 10, paint: 'path',
    magic: { effect: 'light', max: 20, perDay: 4, radius: 4, fuel: 'wood', heat: 2 },
  },
  {
    key: 'climate', name: '温調の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20, manastone: 4 }, stuff: 'stone', work: 140, paint: 'path', research: 'climate',
    magic: { effect: 'climate', radius: 0 }, et: 150,
  },
  {
    key: 'fridge', name: '冷蔵の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20, manastone: 4 }, stuff: 'stone', work: 140, paint: 'path', research: 'cooling',
    magic: { effect: 'climate', radius: 0, target: 3 }, et: 120,
  },
  {
    key: 'freezer', name: '冷凍の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20, manastone: 6 }, stuff: 'stone', work: 160, paint: 'path', research: 'cooling',
    magic: { effect: 'climate', radius: 0, target: -8 }, et: 200,
  },
  {
    key: 'growth', name: '豊穣の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20, manastone: 5 }, stuff: 'stone', work: 140, paint: 'path', research: 'growth',
    magic: { effect: 'growth', radius: 4 }, et: 200, beauty: 3,
  },
  {
    key: 'healing', name: '癒しの魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20, manastone: 5 }, stuff: 'stone', work: 140, paint: 'path', research: 'healing',
    magic: { effect: 'heal', radius: 4 }, et: 100,
  },
  {
    key: 'guard', name: '守りの魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 20, iron: 15, manastone: 6 }, stuff: 'stone', work: 170, paint: 'path', research: 'warding',
    magic: { effect: 'guard', radius: 8 }, et: 120,
  },
  {
    key: 'manawell', name: '魔力の泉', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 30, manastone: 8 }, stuff: 'stone', work: 220, paint: 'path', research: 'manawell',
    spring: { perDay: 20, perVein: 3, maxBonus: 30, radius: 4 }, beauty: 5,
  },
  {
    key: 'manaforge', name: '魔石錬成釜', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@metal': 120, manastone: 15 }, stuff: 'iron', work: 300, paint: 'single', size: [2, 2], research: 'massmana',
    magic: { effect: 'forge', radius: 0 }, et: 300,
    forge: { interval: 5, amount: 30, boost: 0.5, minInterval: 1 },
  },
  {
    key: 'manaantenna', name: 'マナ収集アンテナ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@metal': 25, manastone: 5 }, stuff: 'iron', work: 80, paint: 'path', research: 'massmana', antenna: true,
  },
  {
    key: 'spiketrap', name: 'トゲ罠', layer: 'main', category: 'defense', blocks: false, passCost: 1.2,
    cost: { '@solid': 10, iron: 5 }, stuff: 'wood', work: 20, paint: 'path', research: 'defense', trap: { damage: 30, rearm: 1200 },
  },
  { key: 'floor', name: '床', layer: 'floor', category: 'floor', blocks: false, passCost: 0.8, cost: { '@solid': 2 }, stuff: 'wood', stuffResearch: { stone: 'masonry', jade: 'masonry' }, paint: 'rect', beauty: 0, cleanliness: 0 },
  { key: 'carpet', name: 'カーペット', layer: 'floor', category: 'floor', blocks: false, passCost: 0.8, cost: { '@fabric': 4 }, stuff: 'wool', paint: 'rect', beauty: 2, cleanliness: 0 },
  {
    key: 'butcher', name: '解体場', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 40, stone: 20 }, stuff: 'wood', work: 60, paint: 'single', size: [2, 1], rotatable: true, workSpot: true, workbench: 'butcher',
  },
  {
    key: 'crematorium', name: '火葬場', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 60, wood: 30 }, stuff: 'stone', work: 120, paint: 'single', size: [2, 2], fixed: true, crematorium: true,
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
    cost: { '@solid': 40 }, stuff: 'wood', work: 60, paint: 'single', size: [2, 1], rotatable: true, workSpot: true, workbench: 'sew', research: 'sewing',
  },
  // 魔工学台（研究「魔工学」）: 魔法回路・マナウィーブなど高度な魔法の品を作る
  {
    key: 'magitechbench', name: '魔工学台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 30, iron: 60, manastone: 10 }, stuff: 'stone', work: 150, paint: 'path', rotatable: true, workSpot: true, workbench: 'magitech', research: 'magitech',
  },
  {
    key: 'artbench', name: '彫刻台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': 40, stone: 30 }, stuff: 'wood', work: 75, paint: 'path', rotatable: true, workSpot: true, workbench: 'art',
  },
  ...SCULPTURES.map((s): ThingDef => ({
    key: s.key, name: s.name, layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { '@solid': s.amount }, stuff: 'wood', work: s.work, crafted: true, quality: true, beauty: s.beauty,
    ...(s.size > 1 ? { size: [s.size, s.size] as [number, number] } : {}),
  })),
  ...CROPS.map((c): ThingDef => ({
    key: cropThingKey(c.key), name: c.name, layer: 'main', category: 'crop', blocks: false, passCost: 1.2,
    crop: c.key, yields: { [c.item]: c.yield },
  })),
  // 絨毯（2×2〜5×5）: 床の上・家具の下に敷く。生地なら何でも。美しさは広さ×2.5（品質で変わる）
  ...RUG_SIZES.map(([rw, rh]): ThingDef => ({
    key: `rug${rw}x${rh}`, name: `絨毯 ${rw}×${rh}`, layer: 'rug', category: 'furniture', blocks: false, passCost: 1,
    cost: { '@fabric': rw * rh * 5 }, stuff: 'wool', work: 10 + rw * rh * 3, paint: 'single', size: [rw, rh], beauty: Math.round(rw * rh * 2.5), quality: true,
  })),
];

/**
 * 工数の目安（作業速度100%）: 軽い家具 30分以内（〜20）・ベッドなど 45分〜2時間（30〜80）・重い/複雑な物 3時間以上（125〜）。
 * 壁・扉と床は 基準＋材料1個ごとの加算（重い素材ほど手間）
 */
export const WALL_BASE_WORK = 50;
export const FLOOR_BASE_WORK = 20;
export const MATERIAL_WORK: Record<string, number> = { wood: 2, stone: 6, iron: 8, manastone: 5, wool: 1, cotton: 1, jade: 7, mithril: 8, gold: 8, adamant: 14 };
/** 壁・扉・床の工数の倍率（RimWorld より手軽に） */
export const STRUCTURE_WORK_MULT = 0.5;
/** 材料で工数が決まる物（壁・扉・床） */
const workFromCost = (t: ThingDef) => t.work === undefined && !!t.cost && (t.category === 'structure' || t.category === 'floor');
const costWork = (t: ThingDef, stuff: string | undefined) =>
  Math.round(((t.category === 'floor' ? FLOOR_BASE_WORK : WALL_BASE_WORK) + Object.entries(resolveCost(t.cost, stuff)).reduce((a, [k, n]) => a + n * (MATERIAL_WORK[k] ?? 3), 0)) * STRUCTURE_WORK_MULT);
const COST_WORK = new Set(THINGS.filter(workFromCost).map((t) => t.key));
for (const t of THINGS) if (COST_WORK.has(t.key)) t.work = costWork(t, t.stuff);

/** 魔石作業台シリーズ（研究「魔石利用」）: ふつうの作業台の上位互換。エーテルが来ていれば作業が速い */
const MAGIC_BENCHES: { base: string; key: string; name: string; speed: number; et: number; cost: Record<string, number>; stuff: string; work: number }[] = [
  { base: 'stove', key: 'manastove', name: '魔石調理台', speed: 1.5, et: 100, cost: { '@solid': 30, iron: 40, manastone: 10 }, stuff: 'stone', work: 110 },
  { base: 'craftbench', key: 'manacraft', name: '魔石工作台', speed: 1.75, et: 150, cost: { '@solid': 20, iron: 60, manastone: 12 }, stuff: 'stone', work: 120 },
  { base: 'researchbench', key: 'manaresearch', name: '魔石研究机', speed: 2, et: 150, cost: { '@solid': 40, iron: 30, manastone: 15 }, stuff: 'wood', work: 110 },
  { base: 'sewbench', key: 'manasew', name: '魔石裁縫台', speed: 1.75, et: 120, cost: { '@solid': 40, iron: 30, manastone: 10 }, stuff: 'wood', work: 100 },
];
for (const m of MAGIC_BENCHES) {
  const b = THINGS.find((t) => t.key === m.base)!;
  THINGS.splice(THINGS.indexOf(b) + 1, 0, {
    ...b, key: m.key, name: m.name, cost: m.cost, stuff: m.stuff, work: m.work, research: 'manause',
    magic: { effect: 'bench', radius: 0 }, et: m.et, benchSpeed: m.speed, upgradeOf: m.base,
  });
}

/**
 * 建てるのに必要な建設スキル（目安: すぐできる・寝床 0・簡単 2・標準 3〜4・難しい 5〜8・高度 9〜12）。載っていないものは0
 */
export const BUILD_SKILL: Record<string, number> = {
  wall: 2, door: 2, floor: 2, carpet: 2, table: 2, chair: 2, trough: 2, rug2x2: 2, rug2x3: 2, rug3x2: 2, rug3x3: 2, rug4x4: 3, rug5x5: 3,
  stove: 3, craftbench: 3, researchbench: 3, boardgame: 3, table2x2: 3, table2x3: 3, bookshelf: 3, swing: 3, animalbed: 3, butcher: 3, millstone: 3,
  table3x3: 4, sofa: 4, sewbench: 4, artbench: 4, lamp: 4, spiketrap: 4,
  crematorium: 5, manastove: 6, manacraft: 6, manaresearch: 6, manasew: 6, hotspring: 6, climate: 6, fridge: 6, growth: 6, healing: 6,
  freezer: 7, guard: 7, manawell: 9, manaantenna: 9, manaforge: 10, conduit: 2, manareactor: 6, magitechbench: 6, stablereactor: 9,
};
for (const t of THINGS) if (BUILD_SKILL[t.key]) t.skill = BUILD_SKILL[t.key];

export const THING_BY_KEY = Object.fromEntries(THINGS.map((t) => [t.key, t])) as Record<string, ThingDef>;
export const BUILDABLE = THINGS.filter((t) => t.cost && !t.crafted);

/** 材質（省略時は定義の既定の材質。材質のない物は undefined） */
export function stuffOf(th: { def: string; stuff?: string }): string | undefined {
  return th.stuff ?? THING_BY_KEY[th.def]?.stuff;
}
/** 材質を考えた建築の材料 */
export function thingCost(def: string, stuff?: string): Record<string, number> {
  const d = THING_BY_KEY[def];
  return resolveCost(d.cost, stuff ?? d.stuff);
}
/** 材質を考えた工数（壁・扉・床は材料から、ほかは 定義の工数 × 建築工数の係数） */
export function thingWork(def: string, stuff?: string): number {
  const d = THING_BY_KEY[def];
  if (COST_WORK.has(def)) return costWork(d, stuff ?? d.stuff);
  return Math.max(1, Math.round((d.work ?? 1) * stuffRatio('buildWork', stuff, d.stuff)));
}
/** 建設にかかる作業量 (tick)。share: 撤去・取り外しなどは建設の何割か */
export function buildTicks(def: string, share = 1, stuff?: string): number {
  return Math.max(WORK_UNIT, thingWork(def, stuff) * share * WORK_UNIT);
}
/** 材質を考えた美しさ（家具は 定義 × 美しさの係数 ＋ 加算の差、品質の前） */
export function baseBeauty(def: string, stuff?: string): number {
  const d = THING_BY_KEY[def];
  if (d?.beauty === undefined) return 0;
  const s = stuff ?? d.stuff;
  let b = d.beauty * stuffRatio('beauty', s, d.stuff);
  if (s && d.stuff && s !== d.stuff) b += (STUFF_BY_KEY[s]?.beautyAdd ?? 0) - (STUFF_BY_KEY[d.stuff]?.beautyAdd ?? 0);
  return b;
}
/** 扉などの通行コスト（扉は材質の開け閉めの速さで変わる） */
export function thingPassCost(def: string, stuff?: string): number {
  const d = THING_BY_KEY[def];
  if (!d.onWall || d.passCost <= 1) return d.passCost;
  return 1 + (d.passCost - 1) / stuffRatio('door', stuff, d.stuff);
}
/** 材質名の付いた名前（「石の壁」） */
export function thingName(th: { def: string; stuff?: string }): string {
  const d = THING_BY_KEY[th.def];
  return d && stuffGroupOf(d.cost) ? stuffName(d.name, stuffOf(th)) : d?.name ?? th.def;
}
/** 材質の選べる物か */
export function hasStuff(def: string): boolean {
  return !!stuffGroupOf(THING_BY_KEY[def]?.cost);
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
/** 燃料を入れて動く設備（たいまつ・魔力炉）の燃料と最大量。エーテル設備などは undefined */
export function fuelSpec(d: ThingDef | undefined): { fuel: string; max: number } | undefined {
  if (d?.reactor) return { fuel: d.reactor.fuel, max: d.reactor.max };
  if (d?.magic?.fuel) return { fuel: d.magic.fuel, max: d.magic.max ?? 0 };
  return undefined;
}
/** 燃料のアイテム（燃料のない設備は undefined） */
export function fuelOf(d: ThingDef): string | undefined {
  return fuelSpec(d)?.fuel;
}
/** 代わりに使える燃料（先に書いたものを優先）。木材の設備は牧草を先に使う */
const FUEL_SUBSTITUTES: Record<string, string[]> = { wood: ['hay'] };
/** 使える燃料のアイテム（優先順。燃料のない設備は空） */
export function fuelsOf(d: ThingDef): string[] {
  const f = fuelOf(d);
  return f ? [...(FUEL_SUBSTITUTES[f] ?? []), f] : [];
}
/** エーテル設備か（魔力網から供給を受けて動く） */
export function isEtDevice(d: ThingDef | undefined): boolean {
  return !!d?.et;
}
/** 魔力網の一部か（魔力炉・魔導線。つながったものが1つの網になる） */
export function isGridPart(d: ThingDef | undefined): boolean {
  return !!d && (!!d.reactor || d.layer === 'conduit');
}
/** 魔力網から機材へ届く距離（マス） */
export const AETHER_REACH = 5;
export function buildCat(d: ThingDef): BuildCat {
  if (d.magic && !d.benchSpeed) return d.magic.fuel ? 'furniture' : 'magic';
  if (d.antenna || d.reactor || d.spring || d.layer === 'conduit') return 'magic';
  if (d.joy) return 'joy';
  if (d.holdsRoof) return 'structure';
  if (d.workbench || d.researchBench || d.crematorium) return 'production';
  if (d.crafted) return 'joy';
  if (d.category === 'structure' || d.category === 'floor' || d.category === 'defense') return d.category;
  return 'furniture';
}

/** 最大耐久度（0 = 耐久度なし: 植物・作物・床）。壁・扉は定義の値、ほかは工数から 60〜400 */
export function maxHp(def: string, stuff?: string): number {
  const d = THING_BY_KEY[def];
  if (!d || d.layer === 'floor' || d.category === 'plant' || d.category === 'crop') return 0;
  const base = d.hp ?? Math.round(Math.max(60, Math.min(400, 50 + (d.work ?? 10) * 1.2)));
  return Math.round(base * stuffRatio('hp', stuff, d.stuff));
}

/** 椅子でくつろぐ（テーブルの隣の椅子） */
export const SEAT_JOY = { perHour: 0.18, label: 'くつろぐ' };
const SOFT_SEAT_JOY = new Map<number, NonNullable<ThingDef['joy']>>();
/** 家具の娯楽（椅子・ソファはテーブルの隣にあるときだけ。座り心地で速さが変わる） */
export function joyOf(def: string, seatOk: boolean): ThingDef['joy'] {
  const d = THING_BY_KEY[def];
  if (d?.joy || !d?.seat || !seatOk) return d?.joy;
  const k = d.comfort ?? 1;
  if (k === 1) return SEAT_JOY;
  let j = SOFT_SEAT_JOY.get(k);
  if (!j) SOFT_SEAT_JOY.set(k, (j = { perHour: SEAT_JOY.perHour * k, label: 'ゆったりくつろぐ' }));
  return j;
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
