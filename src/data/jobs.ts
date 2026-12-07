/**
 * ジョブ（魔法の素質）。住人は最大2つまで持てる。レベル1〜999。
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
}

export const JOBS: JobDef[] = [
  { key: 'apprentice', name: '見習い', mark: '見', color: 0x4a9ad8, mana: 30, regen: 0.05, spells: { 1: 'focus', 5: 'boost', 10: 'clean', 15: 'bullet', 20: 'blink', 30: 'hyper' }, desc: '魔法に目覚めたばかりの者。小さな魔法をいくつか覚える' },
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
export const JOB_BY_KEY = Object.fromEntries(JOBS.map((j) => [j.key, j])) as Record<string, JobDef>;

/** 持てるジョブの数 */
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

/** ジョブを授けるアイテム（使うとそのジョブに就く）。魔導士の書は作れず、取引と頼みごとのお礼でだけ手に入る */
export const JOB_SEEDS: Record<string, string> = { awakenseed: 'apprentice', magebook: 'mage', healbook: 'healer', naturebook: 'druid', enchantbook: 'enchanter', summonbook: 'summoner', darkbook: 'necromancer', chronobook: 'chrono', blastbook: 'blaster', starbook: 'astrologer', swordbook: 'swordmage', heavybook: 'heavy', holybook: 'paladin', shadowbook: 'shadow', commandbook: 'commander', redbook: 'redmage', lightbook: 'blade' };
/** ジョブの書（取引・頼みごとのお礼で手に入る） */
export const JOB_BOOKS = ['magebook', 'healbook', 'naturebook', 'enchantbook', 'summonbook', 'darkbook', 'chronobook', 'blastbook', 'starbook', 'swordbook', 'heavybook', 'holybook', 'shadowbook', 'commandbook', 'redbook', 'lightbook'];
/** 襲撃者・訪問者がジョブを持つ確率と、そのレベルの範囲 */
export const OUTSIDER_JOB_CHANCE = 0.02;
export const OUTSIDER_JOB_LEVEL: [number, number] = [1, 15];
/** ジョブを持つ外の人のうち、魔導士・癒術士・自然術士・付与術士の割合（残りは見習い） */
export const OUTSIDER_MAGE_SHARE = 0.25;
export const OUTSIDER_HEALER_SHARE = 0.15;
export const OUTSIDER_DRUID_SHARE = 0.15;
export const OUTSIDER_ENCHANTER_SHARE = 0.12;
