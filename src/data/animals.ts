/** ファンタジー家畜。データ追加で増やせる */
export interface AnimalDef {
  key: string;
  name: string;
  color: number;
  size: number; // 描画サイズ（タイル比）
  moveSpeed: number;
  /** 産物: auto=勝手に落とす（卵）, gather=飼育係が採る（ミルク・毛） */
  produce: { item: string; count: number; days: number; mode: 'auto' | 'gather'; verb: string };
  tameDifficulty: number; // 0..1 高いほど難しい
}

export const ANIMALS: AnimalDef[] = [
  { key: 'piyo', name: 'ぴよ鳥', color: 0xffd84a, size: 0.22, moveSpeed: 0.9, tameDifficulty: 0.1,
    produce: { item: 'egg', count: 1, days: 1, mode: 'auto', verb: '卵を産んだ' } },
  { key: 'moongoat', name: '月光ヤギ', color: 0xd8dce8, size: 0.3, moveSpeed: 1.0, tameDifficulty: 0.3,
    produce: { item: 'milk', count: 4, days: 2, mode: 'gather', verb: '乳しぼり' } },
  { key: 'cloudsheep', name: 'わたぐも羊', color: 0xfafafa, size: 0.34, moveSpeed: 0.8, tameDifficulty: 0.25,
    produce: { item: 'wool', count: 12, days: 4, mode: 'gather', verb: '毛刈り' } },
];

export const ANIMAL_BY_KEY = Object.fromEntries(ANIMALS.map((a) => [a.key, a])) as Record<string, AnimalDef>;

export const ANIMAL_NAMES = ['ころん', 'ぷに', 'もこ', 'わた', 'ぴぴ', 'めぇこ', 'ふわり', 'まる', 'しろ', 'ちゃちゃ'];
