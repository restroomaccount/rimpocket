/** 動物（家畜にできる生き物・野生の獣・ファンタジー生物）。データ追加で増やせる */
export interface AnimalDef {
  key: string;
  name: string;
  color: number;
  size: number; // 描画サイズ（タイル比）
  moveSpeed: number;
  /** 産物: auto=勝手に落とす（卵・はちみつ）, gather=飼育係が採る（ミルク・毛・魔晶）。手なずけた後だけ */
  produce?: { item: string; count: number; days: number; mode: 'auto' | 'gather'; verb: string };
  /** 体（部位の組み合わせ）と大きさ（部位の耐久の倍率） */
  body: string;
  bodySize: number;
  /** 体格 0.5〜8（持てる重さ = 40×体格 kg。駄載獣の積載量など） */
  build: number;
  /** 食性: 草食（草・野菜）、肉食（肉）、雑食（どちらも） */
  diet: Diet;
  /** 手なずけに必要な動物スキル（これ未満では手なずけられない） */
  tameLevel: number;
  /** 解体で取れるお肉の数（新鮮な死体・料理スキルLv10で）。体格と重さから決まる（butcherYield） */
  meat: number;
  /** 解体で取れる革の種類（null は取れない。省略は体格から）と数 */
  leather?: string | null;
  leatherCount: number;
  /** 死体の重さ（kg） */
  mass: number;
  /** 格闘の攻撃（きば・つの・けりなど）。cooldown は tick */
  attack: { name: string; damage: number; cooldown: number; wound: 'cut' | 'bruise' | 'burn' };
  /** 気性: 攻撃されたときに逃げずに反撃してくる確率 */
  revenge: number;
  /** 捕食者: おなかがすくと自分より小さい野生の動物を襲って食べる */
  predator?: boolean;
  /** すみか: バイオームごとの出やすさ（書いていないバイオームには出ない） */
  habitat: Partial<Record<string, number>>;
  /** 季節ごとの出やすさの倍率（春・夏・秋・冬）。省略時 [1, 1, 1, 0.6] */
  seasons?: number[];
  /** 1回に現れる群れの頭数 [最小, 最大] */
  herd: [number, number];
  /** ファンタジー生物（図鑑の印用） */
  fantasy?: boolean;
  /** 召喚獣（召喚士の魔法でだけ現れる。野生に出ない・死体を残さない） */
  summon?: boolean;
}

/** 定義に書く部分（肉と革の数は計算） */
type AnimalBase = Omit<AnimalDef, 'meat' | 'leatherCount'>;

/**
 * 解体で取れる肉と革。肉 = 35 × 体格（小さく軽い生き物は重さで減らす）。
 * 革の種類は体格で: 1未満 軽い革（肉の5割）・2.5未満 なめし革（4割）・それ以上 重い革（3.5割）。人は人革（3.5割）
 */
export function butcherYield(build: number, mass: number, leather?: string | null, human = false): { meat: number; leather: string | null; leatherCount: number } {
  const meat = Math.max(1, Math.round(35 * build * Math.min(1, Math.sqrt(mass / (20 * build)))));
  const [kind, ratio] = human ? ['humanleather', 0.35] : build < 1 ? ['lightleather', 0.5] : build < 2.5 ? ['tanned', 0.4] : ['heavyleather', 0.35];
  const item = leather === undefined ? kind : leather;
  return { meat, leather: item, leatherCount: item ? Math.max(1, Math.round(meat * ratio)) : 0 };
}

/** 食性。mana は使役した魔物（魔物の餌だけを食べる。天魔の器） */
export type Diet = 'herbivore' | 'carnivore' | 'omnivore' | 'mana';
export const DIET_NAME: Record<Diet, string> = { herbivore: '草食', carnivore: '肉食', omnivore: '雑食', mana: '魔力（魔物の餌）' };

const peck = (damage: number) => ({ name: 'くちばし', damage, cooldown: 90, wound: 'cut' as const });
const bite = (damage: number, cooldown = 80) => ({ name: 'きば', damage, cooldown, wound: 'cut' as const });
const claw = (damage: number, cooldown = 100) => ({ name: 'つめ', damage, cooldown, wound: 'cut' as const });
const butt = (damage: number, cooldown = 110) => ({ name: '頭突き', damage, cooldown, wound: 'bruise' as const });
const kick = (damage: number, cooldown = 100) => ({ name: 'けり', damage, cooldown, wound: 'bruise' as const });

const ANIMAL_LIST: AnimalBase[] = [
  // ---- 家畜向き ----
  { key: 'piyo', name: 'ぴよ鳥', color: 0xffd84a, size: 0.22, moveSpeed: 0.9, body: 'bird', bodySize: 0.4, build: 0.5, diet: 'herbivore', tameLevel: 0, mass: 3,
    attack: peck(2), revenge: 0, habitat: { temperate: 3, meadow: 4, desert: 1 }, herd: [2, 4],
    produce: { item: 'egg', count: 1, days: 1, mode: 'auto', verb: '卵を産んだ' } },
  { key: 'moongoat', name: '月光ヤギ', color: 0xd8dce8, size: 0.3, moveSpeed: 1.0, body: 'quadruped', bodySize: 0.8, build: 1, diet: 'herbivore', tameLevel: 3, mass: 30,
    attack: butt(5), revenge: 0.2, habitat: { temperate: 2, meadow: 1, highland: 4, desert: 2, tundra: 1 }, herd: [1, 3], fantasy: true,
    produce: { item: 'milk', count: 4, days: 2, mode: 'gather', verb: '乳しぼり' } },
  { key: 'cloudsheep', name: 'わたぐも羊', color: 0xfafafa, size: 0.34, moveSpeed: 0.8, body: 'quadruped', bodySize: 0.85, build: 1, diet: 'herbivore', tameLevel: 2, mass: 35,
    attack: butt(4), revenge: 0.1, habitat: { temperate: 2, meadow: 4, highland: 2, tundra: 2 }, herd: [2, 4], fantasy: true,
    produce: { item: 'wool', count: 12, days: 4, mode: 'gather', verb: '毛刈り' } },
  { key: 'cow', name: 'まだら牛', color: 0xf4f0e8, size: 0.44, moveSpeed: 0.8, body: 'quadruped', bodySize: 1.4, build: 2.4, diet: 'herbivore', tameLevel: 3, mass: 200,
    attack: butt(8), revenge: 0.25, habitat: { temperate: 1.2, meadow: 2.5 }, herd: [1, 3],
    produce: { item: 'milk', count: 8, days: 1, mode: 'gather', verb: '乳しぼり' } },
  { key: 'alpaca', name: 'もふアルパカ', color: 0xf0e0c4, size: 0.36, moveSpeed: 0.95, body: 'quadruped', bodySize: 0.8, build: 1.6, diet: 'herbivore', tameLevel: 3, mass: 50,
    attack: kick(4), revenge: 0.15, habitat: { highland: 3, meadow: 1, tundra: 1 }, herd: [2, 4],
    produce: { item: 'wool', count: 20, days: 5, mode: 'gather', verb: '毛刈り' } },
  { key: 'camel', name: 'ひとこぶラクダ', color: 0xd0a868, size: 0.46, moveSpeed: 1.0, body: 'quadruped', bodySize: 1.3, build: 3, diet: 'herbivore', tameLevel: 4, mass: 150,
    attack: kick(8), revenge: 0.2, habitat: { desert: 3, meadow: 0.3 }, seasons: [1, 1, 1, 0.8], herd: [1, 3],
    produce: { item: 'milk', count: 6, days: 2, mode: 'gather', verb: '乳しぼり' } },
  { key: 'ostrich', name: 'だちょう', color: 0x4a4048, size: 0.42, moveSpeed: 1.5, body: 'bird', bodySize: 1, build: 1.6, diet: 'herbivore', tameLevel: 4, mass: 60,
    attack: kick(9), revenge: 0.3, habitat: { desert: 2.5, meadow: 1 }, seasons: [1, 1, 1, 0.8], herd: [1, 3],
    produce: { item: 'egg', count: 3, days: 2, mode: 'auto', verb: '大きな卵を産んだ' } },
  { key: 'dog', name: '野良いぬ', color: 0xc89058, size: 0.28, moveSpeed: 1.2, body: 'quadruped', bodySize: 0.6, build: 0.8, diet: 'omnivore', tameLevel: 1, mass: 20,
    attack: bite(6), revenge: 0.5, habitat: { temperate: 1.5, meadow: 1.5, desert: 0.5, highland: 0.5 }, herd: [1, 3] },
  { key: 'cat', name: '野良ねこ', color: 0xe8a050, size: 0.22, moveSpeed: 1.25, body: 'quadruped', bodySize: 0.35, build: 0.5, diet: 'carnivore', tameLevel: 1, mass: 4,
    attack: claw(3, 70), revenge: 0.3, predator: true, habitat: { temperate: 1.5, meadow: 1.5, desert: 0.8 }, herd: [1, 1] },
  // ---- 野の獣 ----
  { key: 'hare', name: '野うさぎ', color: 0xc8a882, size: 0.2, moveSpeed: 1.3, body: 'quadruped', bodySize: 0.3, build: 0.5, diet: 'herbivore', tameLevel: 1, mass: 3,
    attack: bite(2), revenge: 0, habitat: { temperate: 4, meadow: 4, highland: 2, desert: 1, tundra: 2 }, herd: [1, 3] },
  { key: 'deer', name: '角鹿', color: 0xb0784a, size: 0.36, moveSpeed: 1.2, body: 'quadruped', bodySize: 1, build: 1.4, diet: 'herbivore', tameLevel: 5, mass: 55,
    attack: butt(7), revenge: 0.15, habitat: { temperate: 3, meadow: 2, highland: 2, tundra: 1 }, herd: [1, 3] },
  { key: 'fox', name: '野ぎつね', color: 0xd8803a, size: 0.26, moveSpeed: 1.25, body: 'quadruped', bodySize: 0.45, build: 0.6, diet: 'carnivore', tameLevel: 4, mass: 8,
    attack: bite(5), revenge: 0.4, predator: true, habitat: { temperate: 2, meadow: 1, highland: 2, desert: 1, tundra: 2 }, herd: [1, 1] },
  { key: 'boar', name: '森いのしし', color: 0x6a5040, size: 0.34, moveSpeed: 1.0, body: 'quadruped', bodySize: 0.95, build: 1.2, diet: 'omnivore', tameLevel: 6, mass: 60,
    attack: { name: 'きば', damage: 9, cooldown: 100, wound: 'cut' }, revenge: 0.6, habitat: { temperate: 3, meadow: 1, highland: 1 }, herd: [1, 3] },
  { key: 'graywolf', name: '灰色おおかみ', color: 0x8a8a90, size: 0.32, moveSpeed: 1.3, body: 'quadruped', bodySize: 0.85, build: 1, diet: 'carnivore', tameLevel: 6, mass: 35,
    attack: bite(9), revenge: 0.9, predator: true, habitat: { temperate: 1, highland: 2, tundra: 3 }, seasons: [0.8, 0.6, 1, 1.6], herd: [2, 4] },
  { key: 'bear', name: 'ひぐま', color: 0x6a4a32, size: 0.48, moveSpeed: 0.95, body: 'quadruped', bodySize: 1.6, build: 2.6, diet: 'omnivore', tameLevel: 8, mass: 180,
    attack: claw(15, 110), revenge: 0.9, predator: true, habitat: { temperate: 1, highland: 1.5, tundra: 1.5 }, seasons: [1, 1.2, 1.4, 0.1], herd: [1, 1] },
  { key: 'tiger', name: 'とら', color: 0xe08a30, size: 0.46, moveSpeed: 1.3, body: 'quadruped', bodySize: 1.3, build: 2, diet: 'carnivore', tameLevel: 9, mass: 140,
    attack: claw(16), revenge: 1, predator: true, habitat: { temperate: 0.6, meadow: 0.6, desert: 0.4 }, seasons: [1, 1.2, 1, 0.5], herd: [1, 1] },
  { key: 'elephant', name: 'ぞう', color: 0x9a9aa4, size: 0.66, moveSpeed: 0.85, body: 'quadruped', bodySize: 2.5, build: 6, diet: 'herbivore', tameLevel: 9, mass: 500,
    attack: { name: 'きば', damage: 20, cooldown: 140, wound: 'bruise' }, revenge: 0.6, habitat: { meadow: 1, desert: 1.2 }, seasons: [1, 1.2, 1, 0.3], herd: [1, 3] },
  { key: 'penguin', name: 'ペンギン', color: 0x2a2a34, size: 0.26, moveSpeed: 0.7, body: 'bird', bodySize: 0.5, build: 0.7, diet: 'omnivore', tameLevel: 2, mass: 20,
    attack: peck(3), revenge: 0.1, habitat: { tundra: 3 }, seasons: [1, 0.6, 1, 1.5], herd: [2, 5] },
  // ---- ファンタジー生物 ----
  { key: 'mofubee', name: 'もふ蜂', color: 0xf8c838, size: 0.2, moveSpeed: 1.1, body: 'bird', bodySize: 0.3, build: 0.5, diet: 'herbivore', tameLevel: 2, mass: 2,
    attack: { name: '針', damage: 4, cooldown: 70, wound: 'cut' }, revenge: 0.7, leather: null, habitat: { temperate: 1.5, meadow: 2 }, seasons: [1.6, 1.4, 0.8, 0], herd: [2, 4], fantasy: true,
    produce: { item: 'honey', count: 2, days: 2, mode: 'auto', verb: 'はちみつを作った' } },
  { key: 'unicorn', name: 'ユニコーン', color: 0xf4f0ff, size: 0.46, moveSpeed: 1.4, body: 'quadruped', bodySize: 1.3, build: 2.4, diet: 'herbivore', tameLevel: 12, mass: 140,
    attack: { name: 'つの', damage: 14, cooldown: 100, wound: 'cut' }, revenge: 0.5, habitat: { temperate: 0.4, meadow: 0.4, highland: 0.6 }, seasons: [1.5, 1, 1, 0.5], herd: [1, 1], fantasy: true,
    produce: { item: 'manastone', count: 3, days: 5, mode: 'gather', verb: 'つのの魔晶を集める' } },
  { key: 'griffin', name: 'グリフォン', color: 0xc89a50, size: 0.54, moveSpeed: 1.5, body: 'quadruped', bodySize: 1.6, build: 2.8, diet: 'carnivore', tameLevel: 13, mass: 160,
    attack: claw(17), revenge: 1, predator: true, habitat: { highland: 1, desert: 0.3, tundra: 0.3 }, seasons: [1, 1.2, 1, 0.6], herd: [1, 1], fantasy: true },
  { key: 'salamander', name: '火トカゲ', color: 0xe0502a, size: 0.3, moveSpeed: 0.9, body: 'quadruped', bodySize: 0.7, build: 0.8, diet: 'carnivore', tameLevel: 7, mass: 25,
    attack: { name: '火のきば', damage: 8, cooldown: 90, wound: 'burn' }, revenge: 0.7, predator: true, habitat: { desert: 2.5, highland: 0.5 }, seasons: [1, 1.4, 1, 0.6], herd: [1, 2], fantasy: true },
  { key: 'mammoth', name: 'もこマンモス', color: 0x8a6a4a, size: 0.68, moveSpeed: 0.8, body: 'quadruped', bodySize: 3, build: 8, diet: 'herbivore', tameLevel: 10, mass: 600,
    attack: { name: 'きば', damage: 22, cooldown: 150, wound: 'bruise' }, revenge: 0.7, habitat: { tundra: 2, highland: 0.5 }, seasons: [1, 0.5, 1, 1.8], herd: [1, 3], fantasy: true,
    produce: { item: 'wool', count: 40, days: 6, mode: 'gather', verb: '毛刈り' } },
  // ---- 召喚獣（召喚士の魔法で現れ、時間で消える。src/sim/summon.ts） ----
  { key: 'fairy', name: 'フェアリー', color: 0xf0b8f8, size: 0.24, moveSpeed: 1.4, body: 'bird', bodySize: 0.3, build: 0.5, diet: 'herbivore', tameLevel: 99, mass: 1,
    attack: { name: '妖精の粉', damage: 1, cooldown: 120, wound: 'bruise' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'golem', name: 'ゴーレム', color: 0x9a8a78, size: 0.5, moveSpeed: 0.75, body: 'humanlike', bodySize: 2.4, build: 4, diet: 'herbivore', tameLevel: 99, mass: 300,
    attack: { name: '岩の拳', damage: 3, cooldown: 150, wound: 'bruise' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'devil', name: 'デビル', color: 0x8a3a5a, size: 0.38, moveSpeed: 1.15, body: 'humanlike', bodySize: 1, build: 1.2, diet: 'carnivore', tameLevel: 99, mass: 50,
    attack: { name: '魔の爪', damage: 10, cooldown: 75, wound: 'cut' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'dragon', name: 'ドラゴン', color: 0xd04a3a, size: 0.82, moveSpeed: 1.3, body: 'quadruped', bodySize: 3.5, build: 8, diet: 'carnivore', tameLevel: 99, mass: 800,
    attack: { name: '牙', damage: 28, cooldown: 90, wound: 'cut' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  // ---- 天魔の器（マギウス）: 使い魔（召喚獣のようにずっと連れる。運搬と灯り）と、隷属の刻印で使役した魔物（家畜と同じく眠り、魔物の餌を食べる） ----
  { key: 'familiar', name: '使い魔', color: 0x8a4ac8, size: 0.22, moveSpeed: 1.3, body: 'bird', bodySize: 0.3, build: 0.6, diet: 'herbivore', tameLevel: 99, mass: 1,
    attack: { name: '小さな爪', damage: 1, cooldown: 120, wound: 'cut' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'm_slime', name: 'スライム', color: 0x7ad86a, size: 0.32, moveSpeed: 0.6, body: 'slime', bodySize: 0.5, build: 0.5, diet: 'mana', tameLevel: 99, mass: 20, leather: null,
    attack: { name: '体当たり', damage: 5, cooldown: 80, wound: 'bruise' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true },
  { key: 'm_wolf', name: '牙狼', color: 0x7a7480, size: 0.4, moveSpeed: 1.4, body: 'quadruped', bodySize: 0.9, build: 1, diet: 'mana', tameLevel: 99, mass: 35,
    attack: { name: 'きば', damage: 8, cooldown: 70, wound: 'cut' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true },
  { key: 'm_ogre', name: '大鬼', color: 0x9a5a4a, size: 0.55, moveSpeed: 0.7, body: 'humanlike', bodySize: 2.4, build: 3, diet: 'mana', tameLevel: 99, mass: 150,
    attack: { name: '棍棒', damage: 18, cooldown: 130, wound: 'bruise' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true },
  // ---- アンデッド（闇魔導士のイニシエーションで死体から起きる。src/sim/necro.ts）。死体が動物ならその動物の定義を使う ----
  { key: 'undead', name: 'アンデッド', color: 0x8aa078, size: 0.38, moveSpeed: 0.85, body: 'humanlike', bodySize: 1, build: 1, diet: 'carnivore', tameLevel: 99, mass: 60,
    attack: { name: '腐った爪', damage: 9, cooldown: 80, wound: 'cut' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'skeleton', name: 'スケルトン', color: 0xe8e0cc, size: 0.38, moveSpeed: 1, body: 'humanlike', bodySize: 1, build: 0.8, diet: 'carnivore', tameLevel: 99, mass: 20,
    attack: { name: '骨の拳', damage: 9, cooldown: 80, wound: 'bruise' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'deadwolf', name: '牙狼', color: 0x7a7480, size: 0.4, moveSpeed: 1.3, body: 'quadruped', bodySize: 0.9, build: 1, diet: 'carnivore', tameLevel: 99, mass: 35,
    attack: { name: 'きば', damage: 8, cooldown: 70, wound: 'cut' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
  { key: 'deadogre', name: '大鬼', color: 0x9a5a4a, size: 0.55, moveSpeed: 0.7, body: 'humanlike', bodySize: 2.4, build: 3.5, diet: 'carnivore', tameLevel: 99, mass: 150,
    attack: { name: '棍棒', damage: 18, cooldown: 130, wound: 'bruise' }, revenge: 1, habitat: {}, herd: [1, 1], fantasy: true, summon: true },
];
/** 肉の量と革（解体。体格と重さから決まる。src/data/animals.ts の butcherYield） */
export const ANIMALS: AnimalDef[] = ANIMAL_LIST.map((a) => ({ ...a, ...(a.summon ? { meat: 0, leather: null, leatherCount: 0 } : butcherYield(a.build, a.mass, a.leather)) }));
/** 魔物の死体 → アンデッドにしたときの定義 */
export const MONSTER_UNDEAD: Record<string, string> = { wolf: 'deadwolf', ogre: 'deadogre' };
/** 襲撃の魔物 → 隷属の刻印で使役したときの定義 */
export const MONSTER_BOUND: Record<string, string> = { slime: 'm_slime', wolf: 'm_wolf', ogre: 'm_ogre' };
/** 野生・家畜になる動物（召喚獣をのぞく） */
export const NATURAL_ANIMALS = ANIMALS.filter((a) => !a.summon && a.diet !== 'mana'); // 使役した魔物（食性 mana）も除く

/** 季節ごとの野生の動物の数の目安（春・夏・秋・冬）。バイオームの fauna を掛ける */
export const WILD_POP_BY_SEASON = [16, 20, 13, 5];
/** 野生の動物がマップにいる日数（この間でランダム） */
export const WILD_STAY_DAYS: [number, number] = [2, 5];
/** その季節・バイオームでの出やすさ */
export function habitatWeight(d: AnimalDef, biome: string, season: number): number {
  return (d.habitat[biome] ?? 0) * (d.seasons ?? [1, 1, 1, 0.6])[season];
}

export const ANIMAL_BY_KEY = Object.fromEntries(ANIMALS.map((a) => [a.key, a])) as Record<string, AnimalDef>;

/** 餌箱に入れられる食材と、1個あたりの餌の量（1 = 満腹1回分） */
export const FEED_VALUE: Record<string, number> = { hay: 0.1, wheat: 0.2, potato: 0.2, berry: 0.15, meat: 0.12, humanmeat: 0.12, manafeed: 0.25 };
/** 餌箱に優先して入れる餌（あればほかの野菜より先に使う） */
export const PREFERRED_FEED = 'hay';
/** 肉の餌（肉食・雑食が食べる）。それ以外の餌は草食・雑食が食べる */
export const MEAT_FEED = new Set(['meat', 'humanmeat']);
/** 魔物の餌（使役した魔物だけが食べる。餌箱の manaFeed） */
export const MANA_FEED = new Set(['manafeed']);
/** その食性の動物が食べられる餌か */
export function eatsFeed(diet: Diet, item: string): boolean {
  if (!FEED_VALUE[item]) return false;
  if (diet === 'mana' || MANA_FEED.has(item)) return diet === 'mana' && MANA_FEED.has(item);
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
export const grazes = (diet: Diet) => diet === 'herbivore' || diet === 'omnivore';
export const TROUGH_CAPACITY = 6;
/** 放牧で草を食べたときの回復量（1日あたり・立ち止まっている間）。季節順: 春夏秋冬 */
export const GRAZE_PER_DAY = [1.8, 2.2, 0.9, 0.15];
/** これ未満だと空腹で産物が止まる */
export const HUNGRY = 0.3;

export const ANIMAL_NAMES = ['ころん', 'ぷに', 'もこ', 'わた', 'ぴぴ', 'めぇこ', 'ふわり', 'まる', 'しろ', 'ちゃちゃ'];

// ---- 家畜の世話と調教 ----
/** 調教の項目 */
export type TrainKey = 'obedience' | 'combat' | 'clean' | 'growth';
export const TRAIN_KEYS: TrainKey[] = ['obedience', 'combat', 'clean', 'growth'];
export const TRAINS: Record<TrainKey, { name: string; icon: string; init: number; desc: string }> = {
  obedience: { name: '服従', icon: '🤝', init: 3, desc: '約10日で1下がる。0になると野生に帰る' },
  combat: { name: '共闘', icon: '⚔', init: 0, desc: '1以上で主人の徴兵中にそばで共に戦う。1ごとに与えるダメージ+15%・受けるダメージ−8%' },
  clean: { name: '清潔', icon: '🧼', init: 0, desc: '1ごとに床を汚す確率−20%' },
  growth: { name: '発育', icon: '🌱', init: 0, desc: '1ごとに産物の量+20%・部位の耐久+20%' },
};
export const TRAIN_MAX = 5;
/** 調教のインターバル（項目ごと）: 半日 */
export const TRAIN_INTERVAL_DAYS = 0.5;
/** 服従が1下がるまでの日数 */
export const OBEDIENCE_DECAY_DAYS = 10;
/**
 * 調教の成功率: 動物スキルが調教難易度（手なずけの必要レベルと同じ）ちょうどで15%、
 * 1レベルごとに±5%（3足りなければ0%）
 */
export function trainChance(level: number, need: number): number {
  return Math.max(0, Math.min(1, 0.15 + 0.05 * (level - need)));
}
/** 共闘の倍率 */
export const combatDealt = (lv: number) => 1 + 0.15 * lv;
export const combatTaken = (lv: number) => Math.max(0.2, 1 - 0.08 * lv);
/** 発育の倍率（産物の量・部位の耐久） */
export const growthMult = (lv: number) => 1 + 0.2 * lv;
/** 家畜が床（部屋の中・床の上）を歩いたとき汚す確率（1歩ごと）。清潔1ごとに−20% */
export const ANIMAL_FILTH_CHANCE = 0.02;
/** 家畜の眠り: 起きて18時間で眠気0。寝る時間帯（22時〜6時） */
export const ANIMAL_SLEEP_HOURS: [number, number] = [22, 6];
