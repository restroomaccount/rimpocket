import type { TerrainDef } from './terrain';

/** 作物。季節なし・元手なし（種不要）。データ追加で増やせる */
export interface CropDef {
  key: string; // Thing の key は `crop_${key}`
  name: string;
  item: string;
  yield: number; // 基本収穫量（肥沃度1.0・植物スキルLv8）
  growDays: number; // 肥沃度1.0での成長日数
  color: number;
  /** 肥沃度の効き方（成長の速さ）。1 = ふつう（肥沃度に比例）、0 = 土地を選ばない */
  fertSens: number;
  /** 肥沃度が収穫量にも効く割合（0 = 効かない） */
  yieldSens?: number;
  /** 浅瀬でも育つ（浅瀬は肥沃度 PADDY_FERTILITY 扱い） */
  paddy?: boolean;
  /** 必要な研究 */
  research?: string;
  /** 収穫の作業量（tick。省略時は CROP_HARVEST_WORK） */
  harvestWork?: number;
  /** 木: 収穫は伐採（木材の量は伐採と同じスキル倍率） */
  wood?: boolean;
}

export const CROPS: CropDef[] = [
  { key: 'potato', name: 'じゃがいも', item: 'potato', yield: 20, growDays: 10, color: 0x6e9e3e, fertSens: 0.3 },
  { key: 'rice', name: '米', item: 'rice', yield: 8, growDays: 4, color: 0x9ac85a, fertSens: 1.3, yieldSens: 0.8, paddy: true },
  { key: 'wheat', name: '小麦', item: 'wheat', yield: 50, growDays: 20, color: 0xd8c35a, fertSens: 1 },
  { key: 'berry', name: 'ベリー', item: 'berry', yield: 10, growDays: 5, color: 0x3f7f3a, fertSens: 1 },
  { key: 'herb', name: '薬草', item: 'herb', yield: 1, growDays: 15, color: 0x4fae6a, fertSens: 1, research: 'medicine' },
  { key: 'cacao', name: 'カカオ', item: 'cacao', yield: 10, growDays: 15, color: 0x8a4a2a, fertSens: 1, research: 'cacao' },
  { key: 'manaberry', name: 'マナベリー', item: 'manaberry', yield: 20, growDays: 10, color: 0x8a5ae0, fertSens: 1, research: 'manacrop' },
  { key: 'cotton', name: '綿花', item: 'cotton', yield: 25, growDays: 15, color: 0xe8e4d8, fertSens: 1, research: 'cotton' },
  { key: 'hay', name: '牧草', item: 'hay', yield: 20, growDays: 3, color: 0x7cb84a, fertSens: 0.25 },
  { key: 'tree', name: '木', item: 'wood', yield: 35, growDays: 20, color: 0x2f6b2e, fertSens: 1, research: 'forestry', harvestWork: 280, wood: true },
];

export const CROP_BY_KEY = Object.fromEntries(CROPS.map((c) => [c.key, c])) as Record<string, CropDef>;
export const cropThingKey = (k: string) => `crop_${k}`;

/** 浅瀬（水田）の肥沃度。肥沃な土（1.4）より少しよい */
export const PADDY_FERTILITY = 1.6;

/** 作物から見たマスの肥沃度（0 なら育たない） */
export function cropFertility(crop: CropDef, t: TerrainDef): number {
  if (t.key === 'shallow') return crop.paddy ? PADDY_FERTILITY : 0;
  return t.fertility ?? 0;
}
/** 成長の速さの倍率（肥沃度1.0で1。感応度が低いと土地を選ばない） */
export function cropGrowthMult(crop: CropDef, fert: number): number {
  return fert <= 0 ? 0 : Math.max(0.05, 1 + (fert - 1) * crop.fertSens);
}
/** 収穫量の倍率（肥沃度による） */
export function cropYieldMult(crop: CropDef, fert: number): number {
  return Math.max(0.2, 1 + (fert - 1) * (crop.yieldSens ?? 0));
}

/** 種まき・収穫の作業量（tick。作業速度100%＝植物Lv4 のとき。スキルが高いほど早い） */
export const SOW_WORK = 170;
export const CROP_HARVEST_WORK = 200;
/** 植物スキルによる収穫量の倍率（Lv0: 0.6倍, Lv8: 1.0倍, Lv20: 1.6倍） */
/** 研究「雑草の目利き」: 作物の収穫で、収穫量の半分の牧草も取れる（木・牧草そのものは除く） */
export const WEED_EYE_SHARE = 0.5;
export const weedEyeApplies = (c: CropDef) => !c.wood && c.item !== 'hay';
export const harvestYieldMult = (level: number) => 0.6 + level * 0.05;
