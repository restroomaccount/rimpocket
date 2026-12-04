/** ファンタジー家畜。データ追加で増やせる */
export interface AnimalDef {
  key: string;
  name: string;
  color: number;
  size: number; // 描画サイズ（タイル比）
  moveSpeed: number;
  /** 産物: auto=勝手に落とす（卵）, gather=飼育係が採る（ミルク・毛）。野生専用の動物にはない */
  produce?: { item: string; count: number; days: number; mode: 'auto' | 'gather'; verb: string };
  tameDifficulty: number; // 0..1 高いほど難しい
  /** 体力（狩猟で撃たれて0になると死ぬ） */
  hp: number;
  /** 解体で取れるお肉の数（新鮮な死体・料理スキルLv10で） */
  meat: number;
  /** 死体の重さ（kg） */
  mass: number;
  /** 野生専用（手なずけられない。狩猟の獲物としてときどき群れで現れる） */
  wild?: boolean;
}

export const ANIMALS: AnimalDef[] = [
  { key: 'piyo', name: 'ぴよ鳥', color: 0xffd84a, size: 0.22, moveSpeed: 0.9, tameDifficulty: 0.1, hp: 25, meat: 10, mass: 3,
    produce: { item: 'egg', count: 1, days: 1, mode: 'auto', verb: '卵を産んだ' } },
  { key: 'moongoat', name: '月光ヤギ', color: 0xd8dce8, size: 0.3, moveSpeed: 1.0, tameDifficulty: 0.3, hp: 60, meat: 35, mass: 30,
    produce: { item: 'milk', count: 4, days: 2, mode: 'gather', verb: '乳しぼり' } },
  { key: 'cloudsheep', name: 'わたぐも羊', color: 0xfafafa, size: 0.34, moveSpeed: 0.8, tameDifficulty: 0.25, hp: 65, meat: 40, mass: 35,
    produce: { item: 'wool', count: 12, days: 4, mode: 'gather', verb: '毛刈り' } },
  // 野生専用（狩猟の獲物）
  { key: 'hare', name: '野うさぎ', color: 0xc8a882, size: 0.2, moveSpeed: 1.3, tameDifficulty: 1, hp: 20, meat: 12, mass: 3, wild: true },
  { key: 'deer', name: '角鹿', color: 0xb0784a, size: 0.36, moveSpeed: 1.2, tameDifficulty: 1, hp: 80, meat: 50, mass: 55, wild: true },
];
/** 狩猟の獲物として群れで現れる野生の動物 */
export const GAME_ANIMALS = ANIMALS.filter((a) => a.wild).map((a) => a.key);

export const ANIMAL_BY_KEY = Object.fromEntries(ANIMALS.map((a) => [a.key, a])) as Record<string, AnimalDef>;

/** 餌箱に入れられる食材と、1個あたりの餌の量（1 = 満腹1回分） */
export const FEED_VALUE: Record<string, number> = { wheat: 0.2, potato: 0.2, berry: 0.15 };
export const TROUGH_CAPACITY = 6;
/** 放牧で草を食べたときの回復量（1日あたり・立ち止まっている間）。季節順: 春夏秋冬 */
export const GRAZE_PER_DAY = [1.8, 2.2, 0.9, 0.15];
/** これ未満だと空腹で産物が止まる */
export const HUNGRY = 0.3;

export const ANIMAL_NAMES = ['ころん', 'ぷに', 'もこ', 'わた', 'ぴぴ', 'めぇこ', 'ふわり', 'まる', 'しろ', 'ちゃちゃ'];
