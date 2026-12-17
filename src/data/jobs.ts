/**
 * ジョブ（魔法の素質）。枠は2つ: 種族職（目覚めの種で、その住人の種族で決まる）と天職（ジョブの書。目覚めた後に1つだけ）。レベル1〜999。
 * - 最大マナ・回復速度はジョブごとの初期値 ×（1 + 0.02×(Lv−1)）。2つ持てば合計
 * - spells: そのレベルに達すると覚える魔法（ジョブを外しても忘れない）
 * - 回復速度の単位は「ゲーム内の1分あたり」（1日 = 1440分）
 */
export interface JobDef {
  key: string;
  name: string;
  /** 識別用の1文字（マップ・住人のチップに装飾付きで出す） */
  mark: string;
  /** マークの色 */
  color: number;
  /** 最大マナ（Lv1） */
  mana: number;
  /** マナ回復（Lv1、1分あたり） */
  regen: number;
  /** Lv → 覚える魔法 */
  spells: Record<number, string>;
  desc: string;
  /** 種族職: その種族（SpeciesDef.key）の住人だけが目覚めの種で就く */
  race?: string;
  /** 常に効く力（そのレベルに達すると効く。効き目の中身は key ごとに sim 側で読む: hasPerk） */
  perks?: JobPerk[];
}

export interface JobPerk {
  lv: number;
  key: PerkKey;
  text: string;
}
/**
 * 常に効く力の種類。genericCost 汎用魔法の消費マナ−20%・xpAll 全スキルの経験値+5%・scrollSpeed 巻物を読む速さ×2・
 * work 作業速度+5%・quality 作る物と建てる物の品質（スキル+1相当）・genericProf 汎用魔法の熟練度の伸び×1.5・callingXp 天職の経験値+25%
 */
export type PerkKey = 'genericCost' | 'xpAll' | 'scrollSpeed' | 'work' | 'quality' | 'genericProf' | 'callingXp'
  // 招き猫人: tradePrice 交渉役のとき値段が良い（社交の補正に+）・traderCome 行商人が来やすい（コロニーに1人いれば出来事の重み×）・
  // shortSleep 眠りの回復×・inspire ひらめきの確率×（招福のひらめきも起きる）・nineLives 九つの命（致命傷を一度防ぐ。間隔の日数）
  | 'tradePrice' | 'traderCome' | 'shortSleep' | 'inspire' | 'nineLives'
  // 狐火: foxMana 最大マナ×・tails 尻尾（Lv10ごとに1本、九尾まで。1本ごとに最大マナと回復が上がる。量は TAIL_*）・foxBurn 狐火の燃える時間×
  | 'foxMana' | 'tails' | 'foxBurn'
  // 月の叡智: rangeUp 遠距離武器の射程+・aimFast 狙う時間×・studyMed 知識と医術の作業速度×・nightShot 暗い所での射撃の命中×
  | 'rangeUp' | 'aimFast' | 'studyMed' | 'nightShot'
  // 群狼: wolfMove 移動+（レベルで段階的に。量は wolfMoveAt）・wolfMelee 格闘のダメージ×・pack 群れ（近くの仲間1人ごとに与ダメ+。PACK_*）・nightFang 夜（暗い所）は格闘のダメージ×と移動×
  | 'wolfMove' | 'wolfMelee' | 'pack' | 'nightFang'
  // 齧歯奉公: haulFast 物を持って歩く速さ×・craftFast 製作の作業速度×・gnaw 採掘と伐採の作業速度×・gothic 芸術品と飾りの家具の品質（スキル+相当）・tidy 掃除の速さ×
  | 'haulFast' | 'craftFast' | 'gnaw' | 'gothic' | 'tidy'
  // 暗海の闘士: tideHeal 水辺で傷の治り×・shoreFight 水辺で与ダメ×と命中×（SHORE_ACC）・wetGuard 濡れている間は受けるダメージ×
  | 'tideHeal' | 'shoreFight' | 'wetGuard'
  // 天魔の器: demonMana 最大マナ×・spellUp 攻撃魔法の威力×・moreBound 使役できる魔物の数+（BOUND_BASE に足す）
  | 'demonMana' | 'spellUp' | 'moreBound'
  // 大地の智慧: greenHand 植物の作業速度×・bounty 作物の収穫量×・herbalist 手当ての質+（薬の品質）・forestHeal 森の中で傷の治り×
  | 'greenHand' | 'bounty' | 'herbalist' | 'forestHeal'
  // 竜の血: dragonBody 体質（耐久・格闘・運べる量）がLv10ごとに+（DRAGON_BODY_STEP）・scaleArmor 鱗の天然の防具（防具の値）・fireResist やけど×・fireImmune 炎を無効
  | 'dragonBody' | 'scaleArmor' | 'fireResist' | 'fireImmune';
/** 常に効く力の量 */
export const PERK = {
  genericCost: 0.8, xpAll: 1.05, scrollSpeed: 2, work: 1.05, quality: 1, genericProf: 1.5, callingXp: 1.25,
  tradePrice: 0.06, traderCome: 1.5, shortSleep: 1.3, inspire: 2, nineLives: 60,
  foxMana: 1.15, tails: 1, foxBurn: 1.5,
  rangeUp: 1, aimFast: 0.7, studyMed: 1.15, nightShot: 1,
  wolfMove: 1, wolfMelee: 1.15, pack: 0.05, nightFang: 1.15,
  haulFast: 1.15, craftFast: 1.15, gnaw: 1.2, gothic: 2, tidy: 1.5,
  tideHeal: 1.5, shoreFight: 1.15, wetGuard: 0.85,
  demonMana: 1.3, spellUp: 1.2, moreBound: 2,
  greenHand: 1.2, bounty: 1.2, herbalist: 0.15, forestHeal: 1.5,
  dragonBody: 1, scaleArmor: 0.15, fireResist: 0.5, fireImmune: 0,
} as const;
/** 竜の血の体質の強化: Lv10ごとの耐久・格闘・運べる量の上がり（Lv60で+30%） */
export const DRAGON_BODY_STEP = 0.05;
export function dragonBodyAt(level: number): number {
  return DRAGON_BODY_STEP * Math.min(6, Math.floor(level / 10));
}
/** 群狼の移動の上がり（Lv1で+5%、Lv10ごとに+2.5%、Lv60で+20%まで） */
export function wolfMoveAt(level: number): number {
  return Math.min(0.2, 0.05 + 0.025 * Math.floor(level / 10));
}
/** 使役できる魔物の数（天魔の器。moreBound で増える） */
export const BOUND_BASE = 2;
/** 水辺で戦うときの命中の倍率（shoreFight） */
export const SHORE_ACC = 1.1;
/** 群れ: 数える距離（マス）・1人あたりの与ダメの上がり（PERK.pack）・上限の人数 */
export const PACK_RANGE = 5;
export const PACK_MAX = 5;
/** 夜の牙: 夜（暗い所）の移動の上がり */
export const NIGHT_FANG_MOVE = 1.1;
/** 尻尾（狐火）: 本数の上限・増えるレベルの間隔・2本目から1本ごとの最大マナと回復（1分あたり） */
export const TAIL_MAX = 9;
export const TAIL_EVERY = 10;
export const TAIL_MANA = 5;
export const TAIL_REGEN = 0.005;
/** 尻尾の本数（狐火のレベルから。Lv1〜9は1本、Lv80で九尾） */
export function tailsAt(level: number): number {
  return Math.min(TAIL_MAX, 1 + Math.floor(level / TAIL_EVERY));
}

/**
 * 種族職（目覚めの種で、種族ごとに決まる）。魔法と常に効くバフはまだ（1種族ずつ足す。docs/races-plan.md「種族職」）。
 * マナは方向性に合わせて差をつける（魔法寄りは多め、体を使う種族は少なめ）
 */
export const RACE_JOBS: JobDef[] = [
  {
    key: 'r_human', race: 'human', name: '霊長者', mark: '霊', color: 0x8a7a5a, mana: 30, regen: 0.05, spells: { 25: 'firstaid', 35: 'ingenuity', 50: 'indomitable' },
    desc: 'ヒューマンの種族職。戦うより、常に効く力と汎用魔法・天職の伸びで支える',
    perks: [
      { lv: 1, key: 'genericCost', text: '汎用魔法の消費マナ−20%' },
      { lv: 5, key: 'xpAll', text: '全スキルの経験値+5%' },
      { lv: 10, key: 'scrollSpeed', text: '巻物を読む速さ×2' },
      { lv: 15, key: 'work', text: '作業速度+5%' },
      { lv: 20, key: 'quality', text: '作る物と建てる物の品質が少し上がる（スキル+1相当）' },
      { lv: 30, key: 'genericProf', text: '汎用魔法の熟練度の伸び×1.5' },
      { lv: 40, key: 'callingXp', text: '天職の経験値+25%' },
    ],
  },
  {
    key: 'r_neko', race: 'neko', name: '招き猫人', mark: '招', color: 0xe8a040, mana: 25, regen: 0.05, spells: { 15: 'catpaw', 25: 'beckon', 35: 'fukumaneki', 50: 'senkyaku' },
    desc: 'ミャオの種族職。戦わず、取引と幸運でコロニーを豊かにする',
    perks: [
      { lv: 1, key: 'tradePrice', text: '交渉役のとき取引の値段が良い（社交+4相当）' },
      { lv: 10, key: 'traderCome', text: '行商人が来やすい（×1.5。コロニーに1人いれば）' },
      { lv: 20, key: 'shortSleep', text: '短い睡眠でも休める（眠りの回復×1.3）' },
      { lv: 30, key: 'inspire', text: 'ひらめきが起きやすい（×2）・招福のひらめきが起きる' },
      { lv: 40, key: 'nineLives', text: '九つの命（死ぬはずの一撃を一度だけ防ぐ。ダウンはする。60日で戻る）' },
    ],
  },
  {
    key: 'r_kitsune', race: 'kitsune', name: '狐火', mark: '狐', color: 0x4a8ae8, mana: 45, regen: 0.07,
    spells: { 1: 'foxlamp', 10: 'foxfire', 20: 'onibi', 30: 'foxrain', 45: 'bewitch', 60: 'kyubi' },
    desc: 'フォクシーの種族職。燃え移らない青い狐火で、範囲を焼く。尻尾が増えるほどマナが増す',
    perks: [
      { lv: 1, key: 'foxMana', text: '最大マナ+15%' },
      { lv: 10, key: 'tails', text: `尻尾がLv${TAIL_EVERY}ごとに1本増える（九尾まで）。1本ごとに最大マナ+${TAIL_MANA}・回復+${TAIL_REGEN}/分` },
      { lv: 35, key: 'foxBurn', text: '狐火で燃える時間×1.5' },
    ],
  },
  {
    key: 'r_usagi', race: 'usagi', name: '月の叡智', mark: '月', color: 0xb8b0e0, mana: 35, regen: 0.06,
    spells: { 15: 'moonEye', 25: 'hop', 35: 'thinkAccel', 45: 'moonArrow', 60: 'mochizuki' },
    desc: 'ウサリアの種族職。月の力で自分を高め、遠くから射抜く',
    perks: [
      { lv: 1, key: 'rangeUp', text: '遠距離武器の射程+1' },
      { lv: 10, key: 'aimFast', text: '狙う時間−30%' },
      { lv: 20, key: 'studyMed', text: '知識と医術の作業速度+15%' },
      { lv: 30, key: 'nightShot', text: '暗くても遠距離の命中が下がらない' },
    ],
  },
  {
    key: 'r_inu', race: 'inu', name: '群狼', mark: '狼', color: 0x8a6a4a, mana: 20, regen: 0.04,
    spells: { 10: 'sprint', 20: 'pounce', 30: 'howl', 45: 'packhunt', 60: 'wolfform' },
    desc: 'ガルフの種族職。群れで駆け、近くで噛みつく',
    perks: [
      { lv: 1, key: 'wolfMove', text: '移動+5%（Lv10ごとに+2.5%、+20%まで）' },
      { lv: 10, key: 'wolfMelee', text: '格闘のダメージ+15%' },
      { lv: 20, key: 'pack', text: '群れ: 5マス以内の仲間（住人・家畜）1人ごとに与ダメ+5%（5人まで）' },
      { lv: 35, key: 'nightFang', text: '夜（暗い所）は格闘のダメージ+15%・移動+10%' },
    ],
  },
  {
    key: 'r_nezumi', race: 'nezumi', name: '齧歯奉公', mark: '齧', color: 0x9a8a9a, mana: 20, regen: 0.04,
    spells: { 15: 'hoard', 25: 'allhands', 35: 'nest', 50: 'thousand' },
    desc: 'ラットルの種族職。運び、作り、蓄える。生産の力',
    perks: [
      { lv: 1, key: 'haulFast', text: '物を持って歩く速さ+15%' },
      { lv: 10, key: 'craftFast', text: '製作の作業速度+15%' },
      { lv: 20, key: 'gnaw', text: '採掘と伐採の作業速度+20%（かじって削る）' },
      { lv: 30, key: 'gothic', text: '芸術品と飾りの家具の品質が上がる（スキル+2相当）' },
      { lv: 40, key: 'tidy', text: '掃除の速さ+50%' },
    ],
  },
  {
    key: 'r_moyo', race: 'moyo', name: '暗海の闘士', mark: '海', color: 0x2a6a9a, mana: 35, regen: 0.06,
    spells: { 10: 'tidal', 20: 'tidezone', 30: 'whirlpool', 40: 'jiu', 55: 'tsunami' },
    desc: 'ネレイドの種族職。水辺で強くなり、癒し、波で押し流す',
    perks: [
      { lv: 1, key: 'tideHeal', text: '水辺（水・浅瀬の2マス以内か水域の中）で傷の治り×1.5' },
      { lv: 15, key: 'shoreFight', text: '水辺で与えるダメージ+15%・命中+10%' },
      { lv: 25, key: 'wetGuard', text: '濡れている間は受けるダメージ−15%' },
    ],
  },
  {
    key: 'r_majin', race: 'majin', name: '天魔の器', mark: '天', color: 0x9a2a6a, mana: 50, regen: 0.08,
    spells: { 1: 'familiar', 15: 'demonbolt', 25: 'enslave', 40: 'demonfire', 60: 'overlord' },
    desc: 'マギウスの種族職。大きなマナで魔物を従え、攻撃の魔法を放つ',
    perks: [
      { lv: 1, key: 'demonMana', text: '最大マナ+30%' },
      { lv: 20, key: 'spellUp', text: '攻撃の魔法の威力+20%' },
      { lv: 35, key: 'moreBound', text: '使役できる魔物+2体（2体→4体）' },
    ],
  },
  {
    key: 'r_elf', race: 'elf', name: '大地の智慧', mark: '地', color: 0x4a9a4a, mana: 35, regen: 0.06,
    spells: { 10: 'sprout', 20: 'forestheal', 30: 'earthshape', 40: 'blessing', 60: 'worldtree' },
    desc: 'エルフの種族職。森と大地の力で、作物と生産を高め、仲間を癒す',
    perks: [
      { lv: 1, key: 'greenHand', text: '植物の作業速度+20%' },
      { lv: 15, key: 'bounty', text: '作物の収穫量+20%' },
      { lv: 25, key: 'herbalist', text: '手当ての質+15%（薬草の知恵）' },
      { lv: 35, key: 'forestHeal', text: '森の中（まわりに木が多い所）で傷の治り×1.5' },
    ],
  },
  {
    key: 'r_ryujin', race: 'ryujin', name: '竜の血', mark: '竜', color: 0xc84a2a, mana: 20, regen: 0.04,
    spells: { 10: 'tailattack', 20: 'flight', 30: 'dragonbreath', 45: 'dragonscale', 60: 'skyfall' },
    desc: 'ドラリアの種族職。竜の体をさらに強め、炎の息と尾で薙ぎ払う',
    perks: [
      { lv: 1, key: 'dragonBody', text: '竜の体質（耐久・格闘のダメージ・運べる量）がLv10ごとに+5%（Lv60で+30%）' },
      { lv: 15, key: 'scaleArmor', text: '鱗の天然の防具（防具の値+15%。鎧と重なる）' },
      { lv: 30, key: 'fireResist', text: '火にさらに強い（やけど×0.5。体質と合わせて×0.25）' },
      { lv: 50, key: 'fireImmune', text: '炎を無効（やけどを負わない）' },
    ],
  },
];
/** 種族 → 種族職 */
export const RACE_JOB_OF: Record<string, string> = Object.fromEntries(RACE_JOBS.map((j) => [j.race!, j.key]));
/** その種族の種族職（定義のない種族はヒューマンの霊長者） */
export function raceJobFor(species: string | undefined): string {
  return RACE_JOB_OF[species ?? ''] ?? 'r_human';
}
export function isRaceJob(job: string): boolean {
  return !!JOB_BY_KEY[job]?.race;
}

/**
 * 汎用魔法（もとの見習いの魔法）。目覚めた後なら誰でも、魔法の巻物を読んで覚える。
 * 初級（集中持続・クリーニング）は研究「魔導書写」で工作台で作れる。中級は行商人と頼みごとのお礼、上級はまれなお礼だけ
 */
export const SCROLLS: Record<string, string> = {
  scroll_focus: 'focus', scroll_clean: 'clean', scroll_boost: 'boost', scroll_bullet: 'bullet', scroll_blink: 'blink', scroll_hyper: 'hyper',
};
export const GENERIC_SPELLS = Object.values(SCROLLS);
/** 巻物を読む時間（tick。知識Lv0 で1時間、知識（intellect）のレベルで短くなる: ÷(1 + Lv/10)） */
export const SCROLL_READ_TICKS = 2500;
/** 忘却の雫: 使うと天職をレベルごと忘れる（その天職で覚えた魔法も） */
export const OBLIVION = 'oblivion';

export const JOBS: JobDef[] = [
  { key: 'healer', name: '癒術士', mark: '癒', color: 0x3aa878, mana: 50, regen: 0.07, spells: { 1: 'heal', 12: 'medify', 18: 'healcircle', 28: 'regen', 40: 'resurrect' }, desc: '傷や病を癒す回復の使い手。味方を治し、支える魔法を覚える' },
  { key: 'druid', name: '自然術士', mark: '自', color: 0x7a9a32, mana: 55, regen: 0.07, spells: { 1: 'bumpsand', 5: 'growup', 15: 'improve', 22: 'gravity', 28: 'dryad' }, desc: '大地と植物の力を借りる者。土の壁・作物の成長・地面の改良・重力の場を操る' },
  { key: 'enchanter', name: '付与術士', mark: '付', color: 0xd88a2a, mana: 60, regen: 0.08, spells: { 1: 'power', 5: 'guard', 8: 'quick', 22: 'restless', 30: 'invincible' }, desc: '味方に力を授ける補助の使い手。攻撃・守り・素早さを高め、疲れ知らずや無敵を与える' },
  { key: 'summoner', name: '召喚士', mark: '召', color: 0x8a5ad8, mana: 60, regen: 0.08, spells: { 1: 'summon', 10: 'summonFairy', 20: 'summonGolem', 40: 'summonDevil', 60: 'summonDragon' }, desc: '異界のものを呼び出す者。引き寄せの魔法と、時間で消える召喚獣（フェアリー・ゴーレム・デビル・ドラゴン）を呼ぶ魔法を覚える' },
  { key: 'necromancer', name: '闇魔導士', mark: '闇', color: 0x6a4a9a, mana: 60, regen: 0.08, spells: { 1: 'initiation', 5: 'curse', 15: 'necroburst', 22: 'spellseal', 35: 'deathless' }, desc: '死と呪いを操る者。死体をアンデッドとして使役し、呪い・死体の爆発・魔法封じ・不死身の守りの魔法を覚える' },
  { key: 'chrono', name: '時空術士', mark: '時', color: 0x2a9ab8, mana: 60, regen: 0.08, spells: { 1: 'airwall', 16: 'warp', 33: 'stop', 40: 'accel', 55: 'timeleap' }, desc: '時間と空間を操る者。見えない壁・転送・時間停止・時を進める/戻す魔法を覚える。熟練した時戻しは死さえ巻き戻す' },
  { key: 'blaster', name: '爆裂魔導士', mark: '爆', color: 0xd8482a, mana: 70, regen: 0.08, spells: { 1: 'whisper', 20: 'pray', 33: 'chant', 50: 'bind', 75: 'explosion' }, desc: '爆発の魔法をきわめる者。魔法を強める囁き・身を守る祈り・マナを節約する詠唱・敵を縛る念じるで支え、最強の一撃エクスプロージョンを放つ' },
  { key: 'swordmage', name: '魔剣士', mark: '剣', color: 0x5a7898, mana: 50, regen: 0.07, spells: { 1: 'imbue', 5: 'charge', 12: 'enhance', 20: 'manaslash', 30: 'overdrive' }, desc: '剣と魔法を合わせて戦う者。近接攻撃に魔法をのせ、敵へ突進し、斬撃を飛ばし、体を極限まで強める' },
  { key: 'heavy', name: '魔導重装', mark: '重', color: 0x6a6a7a, mana: 55, regen: 0.06, spells: { 1: 'shell', 10: 'armored', 18: 'fortress', 31: 'cannon', 40: 'autorepair' }, desc: '魔力の鎧をまとう重装の戦士。殻と装甲で身を守り、壁を立てて立てこもり、太い砲撃で壁ごと敵を撃ち抜く' },
  { key: 'paladin', name: '聖騎士', mark: '聖', color: 0xc8a040, mana: 55, regen: 0.07, spells: { 1: 'selfheal', 5: 'saintguard', 15: 'knockaway', 23: 'parry', 30: 'holycharge' }, desc: '聖なる力で戦う騎士。自分を癒し、仲間を守り、敵を弾き飛ばし、攻撃をはじき、聖なる突撃で敵の中へ飛び込む' },
  { key: 'shadow', name: '潜影兵', mark: '影', color: 0x5a4a7a, mana: 50, regen: 0.07, spells: { 1: 'shadowwarp', 10: 'shadowslash', 15: 'shadeswamp', 22: 'hiddenhand', 35: 'assassin' }, desc: '影にひそむ戦士。影を渡って背後へ回り、闇の斬撃と影の沼で翻弄し、武器を奪って急所を突く' },
  { key: 'commander', name: '指揮官', mark: '指', color: 0xb8483a, mana: 55, regen: 0.07, spells: { 1: 'atkorder', 5: 'deforder', 10: 'workorder', 18: 'exhaustion', 25: 'rescue' }, desc: '仲間を率いる者。号令（オーダー）でまわりの味方の攻め・守り・働きを高め、一喝で敵をすくませ、けが人をまとめて手当てする' },
  { key: 'redmage', name: '赤魔道士', mark: '赤', color: 0xd02a2a, mana: 60, regen: 0.08, spells: { 1: 'return', 5: 'iceflare', 10: 'drain', 20: 'chaos', 100: 'memorize' }, desc: '剣も魔法もこなす器用な者。仲間のもとへ駆けつけ、氷と炎を合わせ、敵の命を吸い、謎の門から資材を呼び、いずれはあらゆる魔法を覚える' },
  { key: 'blade', name: '閃刀鬼', mark: '閃', color: 0xd8b830, mana: 50, regen: 0.07, spells: { 1: 'lightskip', 5: 'flashedge', 10: 'luminous', 22: 'raythrust', 35: 'possess' }, desc: '光の速さで斬る剣鬼。光となって空を翔け、連撃と光の斬撃で切り刻み、まばゆい光で敵をひるませる' },
  { key: 'astrologer', name: '占星術士', mark: '星', color: 0x4a5ac8, mana: 65, regen: 0.08, spells: { 1: 'fortune', 8: 'distortion', 15: 'starray', 30: 'stellar', 60: 'meteor' }, desc: '星を読み、星の力を借りる者。運勢を占い、出来事の巡りをゆがめ、空から光線と砲台と隕石を落とす' },
  { key: 'mage', name: '魔導士', mark: '導', color: 0xc8486a, mana: 60, regen: 0.08, spells: { 1: 'ignite', 8: 'freeze', 16: 'lightning', 24: 'chain', 32: 'prism' }, desc: '火・氷・雷を操る属性魔法の使い手。攻撃の魔法を覚える' },
];
/** マークの色（CSS） */
export const jobCss = (key: string): string => `#${(JOB_BY_KEY[key]?.color ?? 0x888888).toString(16).padStart(6, '0')}`;
export const JOB_BY_KEY = Object.fromEntries([...RACE_JOBS, ...JOBS].map((j) => [j.key, j])) as Record<string, JobDef>;

/** 持てるジョブの数（種族職＋天職） */
export const MAX_JOBS = 2;
export const MAX_JOB_LEVEL = 999;
/** 1レベルごとの最大マナ・回復速度の伸び（初期値に対して） */
export const JOB_LEVEL_GROWTH = 0.02;
/** 次のレベルまでの経験値 */
export function jobXpToNext(level: number): number {
  return 800 + 200 * level;
}
/** スキル経験値のうちジョブに入る割合 */
export const SKILL_TO_JOB_XP = 0.1;
/** 魔法を使ったときのジョブ経験値: 固定 + 消費マナ×係数 */
export const CAST_XP_BASE = 50;
export const CAST_XP_PER_MANA = 50;
/**
 * 効果が続く魔法は、続く時間で経験値に倍率（この時間で×1）。
 * 集中持続: 使ったとき ×(持続時間÷24時間)。身体強化: オンにしたとき×1（6時間に1回まで）、オンのまま6時間ごとに ×(6÷24)
 */
export const SUSTAIN_XP_HOURS = 24;

/** 目覚めの種: 使うとその住人の種族職に就く（JOB_SEEDS には入れない） */
export const AWAKEN_SEED = 'awakenseed';
/** 天職の書（使うとそのジョブに就く。目覚めた後でないと読めない）。作れず、取引と頼みごとのお礼でだけ手に入る */
export const JOB_SEEDS: Record<string, string> = { magebook: 'mage', healbook: 'healer', naturebook: 'druid', enchantbook: 'enchanter', summonbook: 'summoner', darkbook: 'necromancer', chronobook: 'chrono', blastbook: 'blaster', starbook: 'astrologer', swordbook: 'swordmage', heavybook: 'heavy', holybook: 'paladin', shadowbook: 'shadow', commandbook: 'commander', redbook: 'redmage', lightbook: 'blade' };
/** ジョブの書（取引・頼みごとのお礼で手に入る） */
export const JOB_BOOKS = ['magebook', 'healbook', 'naturebook', 'enchantbook', 'summonbook', 'darkbook', 'chronobook', 'blastbook', 'starbook', 'swordbook', 'heavybook', 'holybook', 'shadowbook', 'commandbook', 'redbook', 'lightbook'];
/** 襲撃者・訪問者・旅人: 種族職だけに目覚めている確率・種族職＋天職を持つ確率（合わせて5%）と、レベルの範囲 */
export const OUTSIDER_RACE_CHANCE = 0.03;
export const OUTSIDER_CALLING_CHANCE = 0.02;
export const OUTSIDER_JOB_LEVEL: [number, number] = [1, 15];
/** 天職を持つ外の人の天職の重み */
export const OUTSIDER_CALLINGS: [string, number][] = [['mage', 25], ['healer', 15], ['druid', 15], ['enchanter', 12]];

/** 魔法のアイテムの絵文字（使うときの吹き出し・ボタン） */
const BOOK_ICON: Record<string, string> = {
  magebook: '📕', healbook: '📗', naturebook: '📒', enchantbook: '📙', summonbook: '📓', darkbook: '📔', chronobook: '📘', blastbook: '💥', starbook: '🔭',
  swordbook: '🗡', heavybook: '🛡', holybook: '⚜', shadowbook: '🌑', commandbook: '🚩', redbook: '🎴', lightbook: '🌠',
};
export function magicItemIcon(def: string): string {
  return BOOK_ICON[def] ?? (SCROLLS[def] ? '📜' : def === OBLIVION ? '💧' : '🌱');
}
