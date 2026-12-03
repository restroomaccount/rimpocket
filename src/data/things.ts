import { CROPS, cropThingKey } from './crops';

/**
 * マップ上の物体（植物・建物・家具）の定義。
 * layer: 'main' は1マス1つ（木・壁・ベッド等）, 'floor' は床。
 * 見た目は view/art.ts で key から引く（後でスプライトに差し替え）。
 */
export interface ThingDef {
  key: string;
  name: string;
  layer: 'main' | 'floor';
  category: 'plant' | 'crop' | 'structure' | 'furniture' | 'floor' | 'defense';
  blocks: boolean; // 通行不可
  passCost: number; // 通行時の移動コスト倍率
  cost?: Record<string, number>; // 建築コスト
  work?: number; // 建築・伐採・収穫の作業量 (tick)
  yields?: Record<string, number>; // 伐採/収穫で得る資源
  regrowDays?: number; // 収穫後に再成長する日数
  matureDays?: number; // 芽吹いてから育ちきるまでの日数（自然に生える植物）
  paint?: 'path' | 'rect'; // ドラッグ時の塗り方
  crop?: string; // 作物なら CropDef の key
  workbench?: 'stove' | 'craft'; // 作業台（どのレシピを作るか）
  researchBench?: boolean;
  trough?: boolean; // 家畜の餌箱
  research?: string; // 建てるのに必要な研究
  /** 魔石で動く設備: 最大燃料と1日あたり消費量、効果と範囲 */
  magic?: { effect: 'light' | 'climate' | 'growth' | 'heal' | 'guard'; max: number; perDay: number; radius: number; target?: number /* climate: 目標温度 */ };
  /** 椅子: テーブルの隣に置くと、着席して食事・くつろぐ場所になる */
  seat?: boolean;
  /** テーブル */
  table?: boolean;
  /** 魔石を生む（1日あたりの基本量、近くの魔石の鉱脈1マスごとの上乗せ、上乗せの上限、数える半径） */
  spring?: { perDay: number; perVein: number; maxBonus: number; radius: number };
  /** 娯楽家具: 1時間あたりの娯楽の回復量、遊び方、伸びるスキル、使ったときの思い */
  joy?: { perHour: number; label: string; skill?: 'social' | 'intellect' | 'magic'; thought?: string };
  /** 敵が踏むとダメージ（再装填まで cool tick） */
  trap?: { damage: number; rearm: number };
}

export const THINGS: ThingDef[] = [
  { key: 'tree', name: '木', layer: 'main', category: 'plant', blocks: false, passCost: 1.8, work: 280, yields: { wood: 10 }, matureDays: 10 },
  {
    key: 'bush', name: 'ベリーの茂み', layer: 'main', category: 'plant', blocks: false, passCost: 1.3,
    work: 90, yields: { berry: 8 }, regrowDays: 3, matureDays: 4,
  },
  { key: 'wall', name: '木の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, cost: { wood: 5 }, work: 180, paint: 'path' },
  { key: 'door', name: '木の扉', layer: 'main', category: 'structure', blocks: false, passCost: 1.5, cost: { wood: 10 }, work: 240, paint: 'path' },
  { key: 'bed', name: 'ベッド', layer: 'main', category: 'furniture', blocks: false, passCost: 1.6, cost: { wood: 25 }, work: 420, paint: 'path' },
  {
    key: 'stove', name: '調理台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 30, stone: 10 }, work: 500, paint: 'path', workbench: 'stove',
  },
  {
    key: 'craftbench', name: '工作台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40, stone: 10 }, work: 500, paint: 'path', workbench: 'craft',
  },
  {
    key: 'researchbench', name: '研究机', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40 }, work: 600, paint: 'path', researchBench: true,
  },
  {
    key: 'boardgame', name: 'ボードゲーム卓', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 30 }, work: 400, paint: 'path', joy: { perHour: 0.32, label: 'ボードゲーム', skill: 'social' },
  },
  {
    key: 'table', name: 'テーブル', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 20 }, work: 300, paint: 'path', table: true,
  },
  {
    key: 'chair', name: '椅子', layer: 'main', category: 'furniture', blocks: false, passCost: 1,
    cost: { wood: 10 }, work: 200, paint: 'path', seat: true,
  },
  {
    key: 'bookshelf', name: '本棚', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 40 }, work: 500, paint: 'path', joy: { perHour: 0.28, label: '読書', skill: 'intellect' },
  },
  {
    key: 'swing', name: 'ブランコ', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 25, wool: 5 }, work: 350, paint: 'path', joy: { perHour: 0.3, label: 'ブランコ' },
  },
  {
    key: 'hotspring', name: '魔法の温泉', layer: 'main', category: 'furniture', blocks: false, passCost: 2,
    cost: { stone: 40, manastone: 6 }, work: 900, paint: 'path', research: 'manastone',
    joy: { perHour: 0.5, label: '温泉', skill: 'magic', thought: 'hotspring' },
  },
  {
    key: 'trough', name: '餌箱', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 20 }, work: 200, paint: 'path', research: 'husbandry', trough: true,
  },
  {
    key: 'lamp', name: '魔法灯', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 10, manastone: 2 }, work: 250, paint: 'path', research: 'manastone',
    magic: { effect: 'light', max: 10, perDay: 0.6, radius: 6 },
  },
  {
    key: 'climate', name: '温調の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 4 }, work: 500, paint: 'path', research: 'climate',
    magic: { effect: 'climate', max: 12, perDay: 1.5, radius: 0 },
  },
  {
    key: 'fridge', name: '冷蔵の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 4 }, work: 500, paint: 'path', research: 'cooling',
    magic: { effect: 'climate', max: 12, perDay: 1.2, radius: 0, target: 3 },
  },
  {
    key: 'freezer', name: '冷凍の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 6 }, work: 600, paint: 'path', research: 'cooling',
    magic: { effect: 'climate', max: 12, perDay: 1.8, radius: 0, target: -8 },
  },
  {
    key: 'growth', name: '豊穣の魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 5 }, work: 500, paint: 'path', research: 'growth',
    magic: { effect: 'growth', max: 12, perDay: 1, radius: 4 },
  },
  {
    key: 'healing', name: '癒しの魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, manastone: 5 }, work: 500, paint: 'path', research: 'healing',
    magic: { effect: 'heal', max: 12, perDay: 1, radius: 4 },
  },
  {
    key: 'guard', name: '守りの魔晶', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 20, iron: 15, manastone: 6 }, work: 700, paint: 'path', research: 'warding',
    magic: { effect: 'guard', max: 12, perDay: 0.3, radius: 8 },
  },
  {
    key: 'manawell', name: '魔力の泉', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { stone: 30, manastone: 8 }, work: 900, paint: 'path', research: 'manawell',
    spring: { perDay: 1, perVein: 0.15, maxBonus: 1.5, radius: 4 },
  },
  {
    key: 'spiketrap', name: 'トゲ罠', layer: 'main', category: 'defense', blocks: false, passCost: 1.2,
    cost: { wood: 10, iron: 5 }, work: 300, paint: 'path', research: 'defense', trap: { damage: 30, rearm: 1200 },
  },
  {
    key: 'stonewall', name: '石の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1,
    cost: { stone: 5 }, work: 300, paint: 'path', research: 'masonry',
  },
  { key: 'stonefloor', name: '石畳', layer: 'floor', category: 'floor', blocks: false, passCost: 0.75, cost: { stone: 2 }, work: 90, paint: 'rect', research: 'masonry' },
  { key: 'woodfloor', name: '木の床', layer: 'floor', category: 'floor', blocks: false, passCost: 0.8, cost: { wood: 2 }, work: 60, paint: 'rect' },
  ...CROPS.map((c): ThingDef => ({
    key: cropThingKey(c.key), name: c.name, layer: 'main', category: 'crop', blocks: false, passCost: 1.2,
    crop: c.key, yields: { [c.item]: c.yield },
  })),
];

export const THING_BY_KEY = Object.fromEntries(THINGS.map((t) => [t.key, t])) as Record<string, ThingDef>;
export const BUILDABLE = THINGS.filter((t) => t.cost);

/** 椅子でくつろぐ（テーブルの隣の椅子） */
export const SEAT_JOY = { perHour: 0.18, label: 'くつろぐ' };
/** 家具の娯楽（椅子はテーブルの隣にあるときだけ） */
export function joyOf(def: string, seatOk: boolean): ThingDef['joy'] {
  const d = THING_BY_KEY[def];
  return d?.joy ?? (d?.seat && seatOk ? SEAT_JOY : undefined);
}
