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
  /** 採掘の手間の倍率（硬い鉱脈ほど時間がかかる。省略は1） */
  mineMult?: number;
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
  { id: 10, key: 'ironvein', name: 'スチールの鉱脈', color: 0x8a6a58, passable: false, moveCost: 0, minable: { iron: 28, stone: 5 }, hp: 800 },
  // 珍しい鉱脈（src/sim/map.ts で岩山の中に生まれる）。銀の鉱脈は掘ると銀貨が出る
  { id: 11, key: 'jadevein', name: 'ヒスイの鉱脈', color: 0x4f9a74, passable: false, moveCost: 0, minable: { jade: 4, stone: 5 }, hp: 700, mineMult: 1.2 },
  { id: 12, key: 'mithrilvein', name: 'ミスリルの鉱脈', color: 0x7a98b8, passable: false, moveCost: 0, minable: { mithril: 3, stone: 5 }, hp: 1100, mineMult: 1.4 },
  { id: 13, key: 'goldvein', name: 'ゴールドの鉱脈', color: 0xb89a3a, passable: false, moveCost: 0, minable: { gold: 3, stone: 5 }, hp: 700, mineMult: 1.1 },
  { id: 14, key: 'silvervein', name: '銀の鉱脈', color: 0xa8aab4, passable: false, moveCost: 0, minable: { silver: 40, stone: 5 }, hp: 700, mineMult: 1.1 },
  { id: 15, key: 'adamantvein', name: 'アダマンの鉱脈', color: 0x4a4a5a, passable: false, moveCost: 0, minable: { adamant: 2, stone: 5 }, hp: 2000, mineMult: 2.5 },
];

/** 鉱脈（岩山以外の掘れる壁） */
export const VEIN_KEYS = TERRAINS.filter((t) => t.minable && !t.passable && t.key !== 'rock').map((t) => t.key);
/** 地形 id → 岩山か鉱脈か（部屋の境界・岩の影） */
export const ROCKY: boolean[] = TERRAINS.map((t) => !!t.minable && !t.passable);

export const TERRAIN_BY_KEY = Object.fromEntries(TERRAINS.map((t) => [t.key, t])) as Record<string, TerrainDef>;

/** 隕石・星落としで降る鉱脈の割合（スチール6割・魔石3割弱、残りが珍しい鉱脈） */
const FALLEN_ORES: [string, number][] = [['ironvein', 0.6], ['manavein', 0.27], ['mithrilvein', 0.05], ['jadevein', 0.04], ['goldvein', 0.02], ['silvervein', 0.015], ['adamantvein', 0.005]];
/** 0〜1 の値 u（乱数1回ぶん）から降る鉱脈の地形 id */
export function fallenOre(u: number): number {
  for (const [k, p] of FALLEN_ORES) {
    if (u < p) return TERRAIN_BY_KEY[k].id;
    u -= p;
  }
  return TERRAIN_BY_KEY.ironvein.id;
}
