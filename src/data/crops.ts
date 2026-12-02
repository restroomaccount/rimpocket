/** 作物。季節なし・元手なし（種不要）。データ追加で増やせる */
export interface CropDef {
  key: string; // Thing の key は `crop_${key}`
  name: string;
  item: string;
  yield: number; // 基本収穫量
  growDays: number; // 肥沃度1.0での成長日数
  color: number;
}

export const CROPS: CropDef[] = [
  { key: 'potato', name: 'じゃがいも', item: 'potato', yield: 10, growDays: 2.5, color: 0x6e9e3e },
  { key: 'wheat', name: '小麦', item: 'wheat', yield: 12, growDays: 3, color: 0xd8c35a },
  { key: 'herb', name: '香草', item: 'herb', yield: 5, growDays: 2, color: 0x4fae6a },
];

export const CROP_BY_KEY = Object.fromEntries(CROPS.map((c) => [c.key, c])) as Record<string, CropDef>;
export const cropThingKey = (k: string) => `crop_${k}`;

export const SOW_WORK = 45;
export const CROP_HARVEST_WORK = 70;
