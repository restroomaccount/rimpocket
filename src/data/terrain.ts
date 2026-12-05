/**
 * 地形定義。見た目(color)はプレースホルダー。
 * 後でスプライトに差し替えるときは view 側で id → テクスチャ を引く。
 */
export interface TerrainDef {
  id: number;
  key: string;
  name: string;
  color: number;
  passable: boolean;
  moveCost: number; // 1 = 通常
  minable?: Record<string, number>;
  fertility?: number; // 畑にできるなら成長速度倍率 // 採掘で得る資源（採掘後は rockfloor になる）
  /** 部屋の中での美しさ（屋外は 0）。RimWorld: 土 −3・岩の地面 −1 */
  beauty?: number;
  /** 清潔さ（床を敷けば床の値）。RimWorld: 土など −1・岩 0 */
  cleanliness?: number;
  /** 自然の壁（岩山・鉱脈）の耐久度。0になると壊れて素材の1割を落とす */
  hp?: number;
}

/** 土・草・砂・雪など: 部屋の中だと美しさ −3・清潔さ −1 */
const NATURAL = { beauty: -3, cleanliness: -1 };

export const TERRAINS: TerrainDef[] = [
  { id: 0, key: 'water', name: '水', color: 0x3b6fa8, passable: false, moveCost: 0 },
  { id: 1, key: 'shallow', name: '浅瀬', color: 0x5a8fc0, passable: true, moveCost: 3, beauty: -1, cleanliness: -2 },
  { id: 2, key: 'sand', name: '砂地', color: 0xd8c690, passable: true, moveCost: 1.2, fertility: 0.5, ...NATURAL },
  { id: 3, key: 'grass', name: '草地', color: 0x6fa255, passable: true, moveCost: 1, fertility: 1, ...NATURAL },
  { id: 4, key: 'soil', name: '肥沃な土', color: 0x7f6a45, passable: true, moveCost: 1, fertility: 1.4, ...NATURAL },
  { id: 5, key: 'forest', name: '森', color: 0x3f7a3c, passable: true, moveCost: 1.5, fertility: 1, ...NATURAL },
  { id: 6, key: 'rock', name: '岩山', color: 0x7b7b80, passable: false, moveCost: 0, minable: { stone: 16 }, hp: 600 },
  { id: 7, key: 'rockfloor', name: '岩の地面', color: 0x8f8a80, passable: true, moveCost: 1, beauty: -1, cleanliness: 0 },
  { id: 8, key: 'manavein', name: '魔石の鉱脈', color: 0x6f5a9a, passable: false, moveCost: 0, minable: { manastone: 3, stone: 5 }, hp: 700 },
  { id: 9, key: 'snow', name: '雪原', color: 0xe6edf2, passable: true, moveCost: 1.3, fertility: 0.4, ...NATURAL },
  { id: 10, key: 'ironvein', name: '鉄の鉱脈', color: 0x8a6a58, passable: false, moveCost: 0, minable: { iron: 4, stone: 5 }, hp: 800 },
];

export const TERRAIN_BY_KEY = Object.fromEntries(TERRAINS.map((t) => [t.key, t])) as Record<string, TerrainDef>;
