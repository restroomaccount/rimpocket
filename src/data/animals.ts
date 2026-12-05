/** ファンタジー家畜。データ追加で増やせる */
export interface AnimalDef {
  key: string;
  name: string;
  color: number;
  size: number; // 描画サイズ（タイル比）
  moveSpeed: number;
  /** 産物: auto=勝手に落とす（卵）, gather=飼育係が採る（ミルク・毛）。野生専用の動物にはない */
  produce?: { item: string; count: number; days: number; mode: 'auto' | 'gather'; verb: string };
  /** 体（部位の組み合わせ）と大きさ（部位の耐久の倍率） */
  body: string;
  bodySize: number;
  /** 食性: 草食（草・野菜）、肉食（肉）、雑食（どちらも） */
  diet: Diet;
  /** 手なずけに必要な動物スキル（これ未満では手なずけられない） */
  tameLevel: number;
  /** 解体で取れるお肉の数（新鮮な死体・料理スキルLv10で） */
  meat: number;
  /** 死体の重さ（kg） */
  mass: number;
  /** 野生の獲物（狩猟の獲物としてときどき群れで現れる。産物はない） */
  wild?: boolean;
}

export type Diet = 'herbivore' | 'carnivore' | 'omnivore';
export const DIET_NAME: Record<Diet, string> = { herbivore: '草食', carnivore: '肉食', omnivore: '雑食' };

export const ANIMALS: AnimalDef[] = [
  { key: 'piyo', name: 'ぴよ鳥', color: 0xffd84a, size: 0.22, moveSpeed: 0.9, body: 'bird', bodySize: 0.4, diet: 'herbivore', tameLevel: 0, meat: 10, mass: 3,
    produce: { item: 'egg', count: 1, days: 1, mode: 'auto', verb: '卵を産んだ' } },
  { key: 'moongoat', name: '月光ヤギ', color: 0xd8dce8, size: 0.3, moveSpeed: 1.0, body: 'quadruped', bodySize: 0.8, diet: 'herbivore', tameLevel: 3, meat: 35, mass: 30,
    produce: { item: 'milk', count: 4, days: 2, mode: 'gather', verb: '乳しぼり' } },
  { key: 'cloudsheep', name: 'わたぐも羊', color: 0xfafafa, size: 0.34, moveSpeed: 0.8, body: 'quadruped', bodySize: 0.85, diet: 'herbivore', tameLevel: 2, meat: 40, mass: 35,
    produce: { item: 'wool', count: 12, days: 4, mode: 'gather', verb: '毛刈り' } },
  // 野生の獲物（手なずけることもできる）
  { key: 'hare', name: '野うさぎ', color: 0xc8a882, size: 0.2, moveSpeed: 1.3, body: 'quadruped', bodySize: 0.3, diet: 'herbivore', tameLevel: 1, meat: 12, mass: 3, wild: true },
  { key: 'deer', name: '角鹿', color: 0xb0784a, size: 0.36, moveSpeed: 1.2, body: 'quadruped', bodySize: 1, diet: 'herbivore', tameLevel: 5, meat: 50, mass: 55, wild: true },
  { key: 'fox', name: '野ぎつね', color: 0xd8803a, size: 0.26, moveSpeed: 1.25, body: 'quadruped', bodySize: 0.45, diet: 'carnivore', tameLevel: 4, meat: 15, mass: 8, wild: true },
  { key: 'boar', name: '森いのしし', color: 0x6a5040, size: 0.34, moveSpeed: 1.0, body: 'quadruped', bodySize: 0.95, diet: 'omnivore', tameLevel: 6, meat: 45, mass: 60, wild: true },
];
/** 狩猟の獲物として群れで現れる野生の動物 */
export const GAME_ANIMALS = ANIMALS.filter((a) => a.wild).map((a) => a.key);

export const ANIMAL_BY_KEY = Object.fromEntries(ANIMALS.map((a) => [a.key, a])) as Record<string, AnimalDef>;

/** 餌箱に入れられる食材と、1個あたりの餌の量（1 = 満腹1回分） */
export const FEED_VALUE: Record<string, number> = { wheat: 0.2, potato: 0.2, berry: 0.15, meat: 0.12, humanmeat: 0.12 };
/** 肉の餌（肉食・雑食が食べる）。それ以外の餌は草食・雑食が食べる */
export const MEAT_FEED = new Set(['meat', 'humanmeat']);
/** その食性の動物が食べられる餌か */
export function eatsFeed(diet: Diet, item: string): boolean {
  if (!FEED_VALUE[item]) return false;
  return diet === 'omnivore' || (diet === 'carnivore') === MEAT_FEED.has(item);
}
/** 手なずけ1回に使う餌の量（FEED_VALUE で数える。ベリーなら2個、お肉なら3個） */
export const TAME_FEED = 0.3;
/** 手なずけに失敗したら、その動物にまた試せるまでの時間（ゲーム内2時間） */
export const TAME_INTERVAL_HOURS = 2;
/** 手なずけの成功率: 必要レベルちょうどで25%、1上がるごとに+15%（+5で100%）。足りなければ0 */
export function tameChance(level: number, need: number): number {
  if (level < need) return 0;
  return Math.min(1, 0.25 + 0.15 * (level - need));
}
/** 草を食べるか（肉食は食べない） */
export const grazes = (diet: Diet) => diet !== 'carnivore';
export const TROUGH_CAPACITY = 6;
/** 放牧で草を食べたときの回復量（1日あたり・立ち止まっている間）。季節順: 春夏秋冬 */
export const GRAZE_PER_DAY = [1.8, 2.2, 0.9, 0.15];
/** これ未満だと空腹で産物が止まる */
export const HUNGRY = 0.3;

export const ANIMAL_NAMES = ['ころん', 'ぷに', 'もこ', 'わた', 'ぴぴ', 'めぇこ', 'ふわり', 'まる', 'しろ', 'ちゃちゃ'];
