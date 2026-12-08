/**
 * 特性（才能・性格）。RimWorld の特性を参考に、このゲームの仕組みに合わせたもの。
 * - group が同じ特性（段階のある特性）は1つしか持てない
 * - conflicts にある特性とは同時に持てない
 * - weight は自然に生まれるときの出やすさ（1 = ふつう）
 * 効果の数値はここに置き、使い方は src/sim/traits.ts にまとめる
 */
export interface TraitDef {
  key: string;
  name: string;
  /** 段階のある特性の系統（同じ系統からは1つだけ） */
  group?: string;
  desc: string;
  weight: number;
  conflicts?: string[];
  /** 作業速度の倍率 */
  work?: number;
  /** 移動速度の倍率 */
  move?: number;
  /** 気分への常時の加算（1 = 100%） */
  mood?: number;
  /** 悪い思い（死体・けが・仲間の死・悪口など）の倍率 */
  badThoughts?: number;
  /** 他の住人からの好感度への加算 */
  opinion?: number;
  /** スキルの経験値の倍率 */
  learn?: number;
  /** 魔法の威力・魔法の作業・魔法で受けるダメージの倍率 */
  magic?: number;
  /** 体格の倍率（持てる重さ = 40×体格 kg） */
  build?: number;
}

export const TRAIT_GROUPS: Record<string, string> = {
  industry: '勤勉さ',
  speed: '足の速さ',
  natural: '気質',
  nerves: '神経',
  neurotic: '心配性',
  beauty: '容姿',
  psychic: '魔力感受性',
  learning: '学習',
  build: '体格',
  sexuality: '恋愛対象',
};

export const TRAITS: TraitDef[] = [
  // ---- 勤勉さ ----
  { key: 'slothful', name: '怠惰', group: 'industry', weight: 0.5, work: 0.65, desc: '作業速度 −35%' },
  { key: 'lazy', name: '怠け者', group: 'industry', weight: 1, work: 0.8, desc: '作業速度 −20%' },
  { key: 'hardWorker', name: '勤勉', group: 'industry', weight: 1, work: 1.2, desc: '作業速度 +20%' },
  { key: 'industrious', name: '働き者', group: 'industry', weight: 0.5, work: 1.35, desc: '作業速度 +35%' },
  // ---- 足の速さ ----
  { key: 'slowpoke', name: '鈍足', group: 'speed', weight: 1, move: 0.8, desc: '移動速度 −20%' },
  { key: 'fastWalker', name: '俊足', group: 'speed', weight: 1, move: 1.2, desc: '移動速度 +20%' },
  { key: 'jogger', name: '韋駄天', group: 'speed', weight: 0.5, move: 1.4, desc: '移動速度 +40%' },
  // ---- 気質 ----
  { key: 'depressive', name: '鬱気質', group: 'natural', weight: 0.4, mood: -0.12, desc: '気分 −12（常時）' },
  { key: 'pessimist', name: '悲観的', group: 'natural', weight: 1, mood: -0.06, desc: '気分 −6（常時）' },
  { key: 'optimist', name: '楽観的', group: 'natural', weight: 1, mood: 0.06, desc: '気分 +6（常時）' },
  { key: 'sanguine', name: '楽天家', group: 'natural', weight: 0.5, mood: 0.12, desc: '気分 +12（常時）' },
  // ---- 神経（精神崩壊がまだないので、悪い思いの強さで表す） ----
  { key: 'volatile', name: '情緒不安定', group: 'nerves', weight: 0.6, badThoughts: 1.5, desc: '悪い思い（死体・けが・仲間の死・悪口など）×1.5' },
  { key: 'nervous', name: '神経質', group: 'nerves', weight: 1, badThoughts: 1.25, desc: '悪い思い ×1.25' },
  { key: 'steadfast', name: '図太い', group: 'nerves', weight: 1, badThoughts: 0.75, desc: '悪い思い ×0.75' },
  { key: 'ironWilled', name: '鋼の意志', group: 'nerves', weight: 0.6, badThoughts: 0.5, desc: '悪い思い ×0.5' },
  // ---- 心配性 ----
  { key: 'neurotic', name: '心配性', group: 'neurotic', weight: 0.8, work: 1.2, badThoughts: 1.15, desc: '作業速度 +20%、悪い思い ×1.15' },
  { key: 'veryNeurotic', name: '極度の心配性', group: 'neurotic', weight: 0.4, work: 1.4, badThoughts: 1.3, desc: '作業速度 +40%、悪い思い ×1.3' },
  // ---- 容姿 ----
  { key: 'staggeringlyUgly', name: '醜い', group: 'beauty', weight: 0.3, opinion: -20, desc: '他の住人からの好感度 −20' },
  { key: 'ugly', name: '地味', group: 'beauty', weight: 0.6, opinion: -10, desc: '他の住人からの好感度 −10' },
  { key: 'pretty', name: '美形', group: 'beauty', weight: 0.6, opinion: 10, desc: '他の住人からの好感度 +10' },
  { key: 'beautiful', name: '麗しい', group: 'beauty', weight: 0.3, opinion: 20, desc: '他の住人からの好感度 +20' },
  // ---- 魔力感受性（RimWorld のサイキック感受性） ----
  { key: 'psychicDeaf', name: '魔力不感', group: 'psychic', weight: 0.3, magic: 0.5, desc: '魔法の威力・魔法で受けるダメージ ×0.5' },
  { key: 'psychicDull', name: '魔力鈍感', group: 'psychic', weight: 0.7, magic: 0.8, desc: '魔法の威力・魔法で受けるダメージ ×0.8' },
  { key: 'psychicSensitive', name: '魔力敏感', group: 'psychic', weight: 0.7, magic: 1.3, desc: '魔法の威力・魔法で受けるダメージ ×1.3' },
  { key: 'psychicHyper', name: '魔力過敏', group: 'psychic', weight: 0.3, magic: 1.6, desc: '魔法の威力・魔法で受けるダメージ ×1.6' },
  // ---- 学習 ----
  { key: 'slowLearner', name: '物覚えが悪い', group: 'learning', weight: 0.5, learn: 0.5, desc: 'スキルの経験値 ×0.5' },
  { key: 'tooSmart', name: '天才肌', group: 'learning', weight: 0.5, learn: 2, desc: 'スキルの経験値 ×2' },
  { key: 'petite', name: '小柄', group: 'build', weight: 0.6, build: 0.8, desc: '体格 ×0.8（持てる重さ 32kg）' },
  { key: 'burly', name: '大柄', group: 'build', weight: 0.6, build: 1.2, desc: '体格 ×1.2（持てる重さ 48kg）' },
  // ---- 恋愛対象（特性がなければ異性） ----
  { key: 'gay', name: '同性愛', group: 'sexuality', weight: 0.5, desc: '同性と恋人になる' },
  { key: 'bisexual', name: '両性愛', group: 'sexuality', weight: 0.5, desc: '性別を問わず恋人になる' },
  { key: 'asexual', name: '無性愛', group: 'sexuality', weight: 0.3, desc: '恋人をつくらない' },

  // ---- 単独の特性 ----
  { key: 'tough', name: '頑丈', weight: 0.8, conflicts: ['wimp'], desc: '受けるダメージ ×0.5' },
  { key: 'wimp', name: 'ひ弱', weight: 0.8, conflicts: ['tough', 'masochist'], desc: '痛みでダウンしやすい（ダウンする痛み 75 → 40）' },
  { key: 'masochist', name: 'マゾヒスト', weight: 0.5, conflicts: ['wimp'], desc: '痛みが良い思いになる' },
  { key: 'nimble', name: '身軽', weight: 0.8, desc: '近接攻撃を 15% 避ける' },
  { key: 'brawler', name: '格闘家', weight: 0.8, conflicts: ['carefulShooter', 'triggerHappy'], desc: '近接の命中 +15%。近接武器以外を持つと気分 −10' },
  { key: 'carefulShooter', name: '慎重な射手', weight: 0.8, conflicts: ['triggerHappy', 'brawler'], desc: '射撃の攻撃間隔 +25%、命中 +15%' },
  { key: 'triggerHappy', name: '早撃ち', weight: 0.8, conflicts: ['carefulShooter', 'brawler'], desc: '射撃の攻撃間隔 −25%、命中 −15%' },
  { key: 'bloodlust', name: '血に飢えた', weight: 0.5, conflicts: ['kind'], desc: '死体を見ても平気。襲撃を撃退したうれしさ ×1.5' },
  { key: 'psychopath', name: 'サイコパス', weight: 0.3, conflicts: ['kind'], desc: '仲間の死・恋人の死・死体・人肉・人革で気分が下がらない' },
  { key: 'cannibal', name: '人食い', weight: 0.25, desc: '人肉を食べると気分 +15。しばらく食べないと気分 −3。人革を身につけても平気' },
  { key: 'kind', name: '親切', weight: 1, conflicts: ['abrasive', 'psychopath', 'bloodlust'], desc: '悪口を言わない。ときどき相手を励ます（相手の気分 +5）' },
  { key: 'abrasive', name: '辛辣', weight: 0.8, conflicts: ['kind'], desc: '悪口を言いやすい（2倍）' },
  { key: 'annoyingVoice', name: '不快な声', weight: 0.5, opinion: -15, desc: '他の住人からの好感度 −15' },
  { key: 'creepyBreathing', name: '気味の悪い吐息', weight: 0.5, opinion: -15, desc: '他の住人からの好感度 −15' },
  { key: 'misandrist', name: '男嫌い', weight: 0.3, conflicts: ['misogynist'], desc: '男性への好感度 −25' },
  { key: 'misogynist', name: '女嫌い', weight: 0.3, conflicts: ['misandrist'], desc: '女性への好感度 −25' },
  { key: 'ascetic', name: '禁欲的', weight: 0.6, conflicts: ['gourmand'], desc: '部屋の豪華さ・地べたで寝る/食べる・おいしい料理で気分が変わらない' },
  { key: 'gourmand', name: '食いしん坊', weight: 0.8, conflicts: ['ascetic'], desc: 'お腹が減る早さ +25%、料理の良い思い ×1.5' },
  { key: 'nightOwl', name: '夜型', weight: 0.8, desc: '夜（23〜5時）に起きていると気分 +6、昼（10〜17時）に起きていると気分 −6' },
  { key: 'undergrounder', name: '地底人', weight: 0.6, desc: '「暗い」「窮屈な室内」の悪い思いを受けない' },
  { key: 'quickSleeper', name: '短眠', weight: 0.8, desc: '睡眠の回復 +50%' },
  { key: 'superImmune', name: '免疫が強い', weight: 0.6, conflicts: ['sickly'], desc: '食中毒にかからない' },
  { key: 'sickly', name: '病弱', weight: 0.4, conflicts: ['superImmune'], desc: '食中毒になりやすい（2倍）。ときどき体調を崩す' },
  { key: 'bodyModder', name: '改造好き', weight: 0.5, conflicts: ['bodyPurist'], desc: '魔導義肢1つにつき気分 +4（最大3つ）、1つもないと −3' },
  { key: 'bodyPurist', name: '自然体主義', weight: 0.6, conflicts: ['bodyModder'], desc: '魔導義肢1つにつき気分 −6' },
  { key: 'torturedArtist', name: '苦悩する芸術家', weight: 0.4, desc: '気分 −8（常時）。芸術作品の品質が上がりやすい（スキル +3 相当）' },
  { key: 'loner', name: '一匹狼', weight: 0.6, desc: '住人が少ないほど気分 +（1人 +12 / 2〜3人 +6）、多いと −（7〜9人 −4 / 10人以上 −8）' },
  { key: 'animalLover', name: '動物好き', weight: 0.8, desc: '「もふもふした」の良い思い ×2' },
];

export const TRAIT_BY_KEY = Object.fromEntries(TRAITS.map((t) => [t.key, t])) as Record<string, TraitDef>;

/** 自然に生まれるときの特性の数の確率（2〜6個。3か4が多い） */
export const TRAIT_COUNT_ODDS: [number, number][] = [
  [2, 0.1],
  [3, 0.35],
  [4, 0.35],
  [5, 0.15],
  [6, 0.05],
];

/** 神経・心配性の特性で強さが変わる「悪い思い」 */
export const BAD_THOUGHT_KEYS = new Set([
  'sawCorpse', 'sawRottenCorpse', 'sawBones', 'injured', 'lostPart', 'lostFriend', 'colonistDied', 'lostPartner', 'insulted', 'brokeUp', 'ateHumanMeat', 'rival',
]);
