/** バイオーム（開拓地の環境）。地形の出方・植物・気温・出てくる動物が変わる */
export interface BiomeDef {
  key: string;
  name: string;
  desc: string;
  difficulty: 1 | 2 | 3;
  icon: string;
  /** 気温: 年平均・季節の振れ幅 */
  tempMean: number;
  tempAmp: number;
  /** 地形のしきい値（標高 0..1, 湿度 0..1） */
  water: number; // これ未満は水
  rock: number; // これより上は岩山
  mana: number; // 岩山のうち魔石鉱脈になる割合のしきい値（低いほど多い）
  forestMoist: number; // これより湿っていれば森
  soilMoist: number; // これより乾いていれば肥沃な土
  ground: 'grass' | 'snow' | 'sand';
  /** 植物の密度倍率 */
  trees: number;
  bushes: number;
  animals: string[]; // 迷い込む動物
  /** 厳しい土地での追加の初期物資 */
  extra?: Record<string, number>;
}

export const BIOMES: BiomeDef[] = [
  {
    key: 'temperate', name: '花咲く森', icon: '🌳', difficulty: 1,
    desc: '四季のはっきりした温帯の森。木材も食べ物も豊富で、はじめての開拓におすすめ',
    tempMean: 11.5, tempAmp: 14.5, water: 0.3, rock: 0.72, mana: 0.66, forestMoist: 0.62, soilMoist: 0.36, ground: 'grass',
    trees: 1, bushes: 1, animals: ['piyo', 'moongoat', 'cloudsheep'],
  },
  {
    key: 'meadow', name: 'そよ風の草原', icon: '🌾', difficulty: 1,
    desc: '見わたすかぎりの草原。冬もおだやかで畑向きの土が多いが、木は少なめ',
    tempMean: 14, tempAmp: 11, water: 0.28, rock: 0.76, mana: 0.7, forestMoist: 0.72, soilMoist: 0.42, ground: 'grass',
    trees: 0.35, bushes: 1.6, animals: ['piyo', 'cloudsheep', 'cloudsheep', 'moongoat'],
  },
  {
    key: 'highland', name: '魔晶の高地', icon: '💎', difficulty: 2,
    desc: '岩山の多い涼しい高原。魔石の鉱脈がたくさんあるが、畑にできる土地は狭い',
    tempMean: 7, tempAmp: 13, water: 0.26, rock: 0.62, mana: 0.56, forestMoist: 0.64, soilMoist: 0.3, ground: 'grass',
    trees: 0.8, bushes: 0.7, animals: ['moongoat', 'moongoat', 'cloudsheep'],
  },
  {
    key: 'desert', name: '砂の海', icon: '🏜', difficulty: 3,
    desc: '一年中暑い砂漠。水辺のまわりにだけ緑がある。食べ物と木材の確保がたいへん',
    tempMean: 26, tempAmp: 9, water: 0.24, rock: 0.74, mana: 0.64, forestMoist: 0.74, soilMoist: 0.2, ground: 'sand',
    trees: 0.25, bushes: 0.4, animals: ['piyo', 'moongoat'], extra: { berry: 30, wood: 60 },
  },
  {
    key: 'tundra', name: '白銀の雪原', icon: '❄', difficulty: 3,
    desc: '長い冬に閉ざされた雪の大地。夏は短く、暖房と食料の備蓄が生き残りのかぎ',
    tempMean: -3, tempAmp: 15, water: 0.28, rock: 0.7, mana: 0.64, forestMoist: 0.62, soilMoist: 0.28, ground: 'snow',
    trees: 0.6, bushes: 0.35, animals: ['cloudsheep', 'cloudsheep', 'moongoat'], extra: { berry: 40, wood: 60, manastone: 15, woolcoat: 3 },
  },
];

export const BIOME_BY_KEY = Object.fromEntries(BIOMES.map((b) => [b.key, b])) as Record<string, BiomeDef>;
export const DEFAULT_BIOME = 'temperate';
