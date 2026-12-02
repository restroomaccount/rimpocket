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
  category: 'plant' | 'crop' | 'structure' | 'furniture' | 'floor';
  blocks: boolean; // 通行不可
  passCost: number; // 通行時の移動コスト倍率
  cost?: Record<string, number>; // 建築コスト
  work?: number; // 建築・伐採・収穫の作業量 (tick)
  yields?: Record<string, number>; // 伐採/収穫で得る資源
  regrowDays?: number; // 収穫後に再成長する日数
  paint?: 'path' | 'rect'; // ドラッグ時の塗り方
  crop?: string; // 作物なら CropDef の key
  workbench?: boolean; // 料理などの作業台
}

export const THINGS: ThingDef[] = [
  { key: 'tree', name: '木', layer: 'main', category: 'plant', blocks: false, passCost: 1.8, work: 280, yields: { wood: 10 } },
  {
    key: 'bush', name: 'ベリーの茂み', layer: 'main', category: 'plant', blocks: false, passCost: 1.3,
    work: 90, yields: { berry: 8 }, regrowDays: 3,
  },
  { key: 'wall', name: '木の壁', layer: 'main', category: 'structure', blocks: true, passCost: 1, cost: { wood: 5 }, work: 180, paint: 'path' },
  { key: 'door', name: '木の扉', layer: 'main', category: 'structure', blocks: false, passCost: 1.5, cost: { wood: 10 }, work: 240, paint: 'path' },
  { key: 'bed', name: 'ベッド', layer: 'main', category: 'furniture', blocks: false, passCost: 1.6, cost: { wood: 25 }, work: 420, paint: 'path' },
  {
    key: 'stove', name: '調理台', layer: 'main', category: 'furniture', blocks: true, passCost: 1,
    cost: { wood: 30, stone: 10 }, work: 500, paint: 'path', workbench: true,
  },
  { key: 'woodfloor', name: '木の床', layer: 'floor', category: 'floor', blocks: false, passCost: 0.8, cost: { wood: 2 }, work: 60, paint: 'rect' },
  ...CROPS.map((c): ThingDef => ({
    key: cropThingKey(c.key), name: c.name, layer: 'main', category: 'crop', blocks: false, passCost: 1.2,
    crop: c.key, yields: { [c.item]: c.yield },
  })),
];

export const THING_BY_KEY = Object.fromEntries(THINGS.map((t) => [t.key, t])) as Record<string, ThingDef>;
export const BUILDABLE = THINGS.filter((t) => t.cost);
