import { DAYS_PER_YEAR } from '../core/time';
/**
 * 魔法。熟練度（Lv0〜10）は累計の使用回数 profUses で上がり、1段ごとに効果がはっきり伸びる。
 * 時間はゲーム内の時間（1時間 = 2500 tick）。戦闘の魔法の待ち時間と詠唱は「秒」（1倍速の実時間 = 60 tick）。
 */
export interface SpellDef {
  key: string;
  name: string;
  icon: string;
  /** 消費マナ */
  cost: number;
  /** cast = 使うと効果、toggle = オン/オフ */
  kind: 'cast' | 'toggle';
  /**
   * 対象: self = 自分・pawn = 敵1人・ally = 1人（味方でも敵でも動物でも。回復・補助）・
   * tile = 場所（範囲の中心・移動先）・line = 方向（直線）・warp = 送る範囲の中心と送り先の2か所
   */
  target: 'self' | 'pawn' | 'ally' | 'tile' | 'line' | 'warp';
  /** 詠唱（秒）。熟練度1ごとに3%短くなる。詠唱中は動けない */
  castSec: number;
  /** 攻撃魔法（戦闘中の自動使用・敵だけに当たる） */
  combat?: boolean;
  /** 自動使用を選べるか / 覚えたときの初期値 */
  autoAllowed: boolean;
  autoDefault: boolean;
  /** 熟練度 Lv1..10 に必要な累計の使用回数 */
  profUses: number[];
  desc: string;
}

export const MAX_PROF = 10;
/** 1秒（1倍速）の tick */
export const TICKS_PER_SEC = 60;

const PROF_FEW = [8, 20, 36, 56, 80, 110, 145, 185, 230, 280];
const PROF_MID = [12, 30, 55, 85, 120, 160, 205, 255, 310, 370];
const PROF_MANY = [20, 50, 90, 140, 200, 270, 350, 440, 540, 650];

export const SPELLS: SpellDef[] = [
  // ---- 汎用魔法（魔法の巻物で覚える。もとの見習い） ----
  {
    key: 'focus', name: '集中持続', icon: '🧘', cost: 5, kind: 'cast', target: 'self', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: 'しばらくのあいだマナの回復が速くなる',
  },
  {
    key: 'boost', name: '身体強化', icon: '💪', cost: 0, kind: 'toggle', target: 'self', castSec: 1, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに体が強くなる（受けるダメージ減・近接ダメージ増・運べる量・移動速度）。オンにした回数（6時間に1回まで）と、オンのまま6時間ごとに1回と数える',
  },
  {
    key: 'clean', name: 'クリーニング', icon: '🫧', cost: 10, kind: 'cast', target: 'self', castSec: 2, autoAllowed: true, autoDefault: false,
    profUses: [60, 150, 280, 450, 660, 920, 1230, 1600, 2030, 2500],
    desc: 'まわりの汚れを一度に落とす。自動ではコロニーゾーンの中で汚れが3マス以上あるときに使う',
  },
  {
    key: 'bullet', name: 'マナバレット', icon: '🔹', cost: 2, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '魔力の弾を撃つ弱い遠距離攻撃（打撲）。かならず当たる',
  },
  {
    key: 'blink', name: 'ブリンク', icon: '💨', cost: 5, kind: 'cast', target: 'tile', castSec: 1, autoAllowed: false, autoDefault: false,
    profUses: [10, 25, 45, 70, 100, 135, 175, 220, 270, 325],
    desc: '見えている近くの場所へ一瞬で移る（命令モードで場所をタップ）',
  },
  {
    key: 'hyper', name: '超集中', icon: '🌀', cost: 10, kind: 'cast', target: 'self', castSec: 3, autoAllowed: true, autoDefault: false,
    profUses: [5, 12, 22, 35, 50, 68, 88, 110, 135, 165],
    desc: 'しばらくのあいだ、ほかの魔法の待ち時間が大きく減る（集中持続をのぞく）。自動では戦闘中に使う',
  },
  // ---- 魔導士 ----
  {
    key: 'ignite', name: 'イグナイト', icon: '🔥', cost: 8, kind: 'cast', target: 'tile', castSec: 2, combat: true, autoAllowed: true, autoDefault: false,
    profUses: PROF_MID,
    desc: '範囲に火をつけ、敵にやけどを負わせる。火は燃え広がるので注意（味方のいるマスには火をつけない）',
  },
  {
    key: 'freeze', name: 'フリーズ', icon: '❄', cost: 8, kind: 'cast', target: 'tile', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲に雪を積もらせ（火も消える）、敵に凍傷を負わせて足を鈍らせる',
  },
  {
    key: 'lightning', name: 'ライトニング', icon: '⚡', cost: 15, kind: 'cast', target: 'pawn', castSec: 4, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '1人に雷を落として大きなやけどを負わせる',
  },
  {
    key: 'chain', name: 'チェインボルト', icon: '🌩', cost: 12, kind: 'cast', target: 'pawn', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '1人に小さな雷を撃ち、近くの敵へ次々に飛び移る',
  },
  {
    key: 'prism', name: 'プリズムランス', icon: '🌈', cost: 25, kind: 'cast', target: 'line', castSec: 6, combat: true, autoAllowed: true, autoDefault: false,
    profUses: PROF_FEW,
    desc: 'まっすぐな光の槍で、直線上の敵すべてに防具を無視する大ダメージ。壁で止まる',
  },
  // ---- 癒術士 ----
  {
    key: 'heal', name: 'ヒール', icon: '💚', cost: 8, kind: 'cast', target: 'ally', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '1人の傷を重いものから治し、傷口をふさいで出血を止める（失った部位は戻らない）。誰にでもかけられる。自動では、ダウン・出血中・重いけがの味方（住人と家畜）に使う',
  },
  {
    key: 'medify', name: 'メディファイ', icon: '💊', cost: 6, kind: 'cast', target: 'ally', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '1人の病気（食中毒）を軽くする。熟練度が上がるほど早く治り、熟練度10ですぐ治る',
  },
  {
    key: 'healcircle', name: 'ヒーリングサークル', icon: '⭕', cost: 20, kind: 'cast', target: 'tile', castSec: 5, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '癒しの輪を置く。しばらくのあいだ、輪の中の味方（住人・家畜・捕虜）の傷を毎秒少しずつ治す。敵は治さない',
  },
  {
    key: 'regen', name: 'リジェネレート', icon: '🌿', cost: 12, kind: 'cast', target: 'ally', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '1人に、しばらくのあいだ傷が自然に治る速さを大きく上げる効果をかける。誰にでもかけられる',
  },
  // ---- 自然術士 ----
  {
    key: 'bumpsand', name: 'バンプサンド', icon: '🧱', cost: 3, kind: 'cast', target: 'tile', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '狙った場所に、自分から見て横向きの土の壁を作る（消費マナは1マスごと。マナが足りるぶんだけ作る）。土の壁は壊せて、時間で崩れる',
  },
  {
    key: 'growup', name: 'グロウアップ', icon: '🌱', cost: 10, kind: 'cast', target: 'tile', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '範囲の植物（作物・茂み・若木）の成長を一気に進める',
  },
  {
    key: 'improve', name: 'インプローブ', icon: '🟫', cost: 15, kind: 'cast', target: 'tile', castSec: 6, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '範囲の地面を肥やす（草地・森・雪原 → 肥沃な土、砂地 → 草地）。岩や水には効かない',
  },
  {
    key: 'gravity', name: 'グラビティ', icon: '🌑', cost: 18, kind: 'cast', target: 'tile', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、範囲の中の全員（味方も）の足が大きく遅くなる重力の場を置く',
  },
  {
    key: 'dryad', name: 'ドライアディケーション', icon: '🌳', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに、受けるダメージをまわりの木・植物が肩代わりする（植物は力が尽きると枯れる。野生の木・茂みから先に使い、作物は最後）',
  },
  // ---- 付与術士 ----
  {
    key: 'power', name: 'パワー', icon: '⚔', cost: 12, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の味方（住人・家畜）に、しばらく与えるダメージ増加と運搬量アップをかける。自動では、かかっていない味方がいればいつでも使う',
  },
  {
    key: 'guard', name: 'ガード', icon: '🛡', cost: 12, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の味方に、しばらく受けるダメージ減少をかける（身体強化と重ねて効く）',
  },
  {
    key: 'quick', name: 'クイック', icon: '💨', cost: 14, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の味方に、しばらく移動速度と攻撃速度の上昇をかける',
  },
  {
    key: 'restless', name: 'レストレス', icon: '☕', cost: 15, kind: 'cast', target: 'ally', castSec: 4, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '1人に、しばらく睡眠・娯楽・食事が減らなくなる効果をかける（誰にでも）',
  },
  {
    key: 'invincible', name: 'インビンシブル', icon: '🌟', cost: 25, kind: 'cast', target: 'ally', castSec: 2, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '1人を短いあいだ無敵にする（ダメージを受けない。誰にでも）。自動では、近くに敵がいる味方に使う',
  },
  // ---- 召喚士 ----
  {
    key: 'summon', name: 'サモン', icon: '🧲', cost: 10, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '範囲の中にいる者（住人・家畜・捕虜・敵・野生の動物の誰でも）を、自分のそばへ引き寄せる',
  },
  {
    key: 'summonFairy', name: 'サモンフェアリー', icon: '🧚', cost: 10, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: true, autoDefault: false,
    profUses: PROF_MID,
    desc: '小さな妖精を呼ぶ。コロニーゾーンの掃除と運搬をしてくれるが、戦いはからきし。時間で消える。自動では、自分のフェアリーがいないとき、手が空いていれば呼ぶ',
  },
  {
    key: 'summonGolem', name: 'サモンゴーレム', icon: '🗿', cost: 20, kind: 'cast', target: 'tile', castSec: 5, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '岩の巨人を呼ぶ。とても硬く、敵の注意を引きつける囮になる（攻撃はほとんど効かない）。ふだんは採掘と運搬をする。時間で消える。自動では、戦闘中に自分のゴーレムがいなければ呼ぶ',
  },
  {
    key: 'summonDevil', name: 'サモンデビル', icon: '😈', cost: 30, kind: 'cast', target: 'tile', castSec: 6, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '戦うための悪魔を呼ぶ（兵士ひとりぶんの強さ）。召喚士に付き従って近くの敵と戦う。時間で消える。自動では、戦闘中に自分のデビルがいなければ呼ぶ',
  },
  {
    key: 'summonDragon', name: 'サモンドラゴン', icon: '🐉', cost: 80, kind: 'cast', target: 'tile', castSec: 10, autoAllowed: true, autoDefault: false,
    profUses: PROF_FEW,
    desc: '竜を呼ぶ。とても強く硬い体と牙に加え、炎の息で敵の群れを焼き払う。召喚士に付き従って戦う。時間で消える。自動では、戦闘中に自分のドラゴンがいなければ呼ぶ',
  },
  {
    key: 'resurrect', name: 'リザレクション', icon: '👼', cost: 50, kind: 'cast', target: 'tile', castSec: 10, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '住人の死体（新鮮か腐ったもの）を生き返らせる。傷は消えるが、失った部位はそのまま。白骨・埋葬・火葬したものは戻らない',
  },
  // ---- 時空術士 ----
  {
    key: 'airwall', name: 'エアウォール', icon: '🫥', cost: 3, kind: 'cast', target: 'tile', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '狙った場所に、自分から見て横向きの見えない壁を作る（通れず、射線もさえぎる。消費マナは1マスごと）。壊せて、時間で消える',
  },
  {
    key: 'warp', name: 'ワープ', icon: '🌀', cost: 20, kind: 'cast', target: 'warp', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '範囲の中の者と物（住人・家畜・敵・動物・落ちている物）を、別の場所へ送る（送る範囲と送り先を順にタップ）。マップの外へは送れない。時間が止まった者は動かない',
  },
  {
    key: 'stop', name: 'ストップ', icon: '⏸', cost: 30, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '範囲の中の全員（味方も）の時間を止める。止まった者は動けず、魔法も使えないが、ダメージも受けない',
  },
  {
    key: 'accel', name: 'アクセラレーション', icon: '⏩', cost: 40, kind: 'cast', target: 'tile', castSec: 6, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '範囲の時間を進める。人は年をとり、植物は育ち、落ちている食べ物は傷む',
  },
  {
    key: 'timeleap', name: 'タイムリープ', icon: '⏪', cost: 60, kind: 'cast', target: 'tile', castSec: 8, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '範囲の時間を戻す。人は若返り、植物は若くなり、食べ物は新しくなる。熟練度5からは範囲の全員のけがと失った部位も戻り、熟練度10では住人の死体（白骨をのぞく）も生き返る',
  },
  // ---- 闇魔導士 ----
  {
    key: 'initiation', name: 'イニシエーション', icon: '💀', cost: 15, kind: 'cast', target: 'tile', castSec: 5, autoAllowed: true, autoDefault: false,
    profUses: PROF_FEW,
    desc: '死体（人・動物・魔物）をアンデッドにして使役する。アンデッドは時間では消えず、ダウンすると崩れて消える。腐った死体は少し弱く、白骨はスケルトンになってもっと弱い。同時に動かせる数には上限があり、超えると古いものから崩れる。住人の死体を使うと、みんなの気分が下がる。自動では、戦闘中に近くの（住人以外の）死体を起こす',
  },
  {
    key: 'curse', name: 'カース', icon: '🕸', cost: 12, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の敵（襲撃者と、怒っている動物）を呪い、しばらく移動・攻撃・命中を下げる',
  },
  {
    key: 'necroburst', name: 'ネクロバースト', icon: '💥', cost: 10, kind: 'cast', target: 'tile', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '死体か自分のアンデッドを爆発させ、まわりの敵にダメージ（死体は消える。アンデッドなら威力1.5倍）。自動では、敵のそばにある（住人以外の）死体だけを使う',
  },
  {
    key: 'spellseal', name: 'スペルシール', icon: '🔇', cost: 10, kind: 'cast', target: 'pawn', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '敵1人の魔法をしばらく封じる（詠唱中なら止まる）。自動では、魔法を使える敵に使う',
  },
  {
    key: 'deathless', name: 'デスレスナイト', icon: '🦴', cost: 30, kind: 'cast', target: 'self', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '短いあいだ、受けるダメージが大きく減り、傷がみるみる治る。自動では、近くに敵がいて傷を負っているときに使う',
  },
  // ---- 爆裂魔導士 ----
  {
    key: 'whisper', name: '囁き', icon: '🗣', cost: 8, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、自分の攻撃魔法のダメージが上がる（どの魔法にも効く）。自動では、戦闘中にかかっていなければ使う',
  },
  {
    key: 'pray', name: '祈り', icon: '🙏', cost: 15, kind: 'cast', target: 'self', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '短いあいだ、自分にダメージを先に吸収するシールドを張る。自動では、近くに敵がいてシールドがなければ使う',
  },
  {
    key: 'chant', name: '詠唱', icon: '📿', cost: 10, kind: 'cast', target: 'self', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、自分の魔法の消費マナが減る（エクスプロージョンでは、同じマナでより強くなる）。自動では、戦闘中にかかっていなければ使う',
  },
  {
    key: 'bind', name: '念じる', icon: '🔒', cost: 25, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '遠くの範囲の敵を、短いあいだその場から動けなくする（攻撃や魔法はできる）。射程がとても長い',
  },
  {
    key: 'explosion', name: 'エクスプロージョン', icon: '💥', cost: 80, kind: 'cast', target: 'tile', castSec: 10, combat: true, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '残りのマナをすべて使い、超長射程・超広範囲に極大の爆発を起こす（使ったマナが多いほど強い）。ダメージは敵だけだが、範囲の木・岩壁・建物・家具・床はすべて吹き飛ぶ。使ったあとはしばらくひどく疲れて、動きと作業が遅くなる',
  },
  // ---- 魔剣士 ----
  {
    key: 'imbue', name: 'エンチャント', icon: '🗡', cost: 0, kind: 'toggle', target: 'self', castSec: 1, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、マナの回復が遅くなるかわりに、近接攻撃（素手も）が当たったとき、ときどき魔法の追加ダメージ（防具は半分だけ効く）が出る。オンにした回数（6時間に1回まで）と、オンのまま6時間ごとに1回と数える',
  },
  {
    key: 'charge', name: 'チャージアタック', icon: '🏃', cost: 10, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '見えている敵へまっすぐ一瞬で駆け寄り、強い一撃（かならず当たる）。通り道にいた敵も斬る。壁や物があると手前で止まる。自動では、少し離れた敵に近接武器（素手も）で使う',
  },
  {
    key: 'enhance', name: 'エンハンス', icon: '⚡', cost: 12, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、近接攻撃の間隔が短くなる。自動では、戦闘中にかかっていなければ使う',
  },
  {
    key: 'manaslash', name: 'マナスラッシュ', icon: '🌙', cost: 8, kind: 'cast', target: 'line', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '魔力の斬撃を飛ばし、直線上の敵すべてを切る（防具は効く）。壁で止まり、味方は素通りする',
  },
  {
    key: 'overdrive', name: '超強化', icon: '🔥', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナとマナの回復が減るかわりに、身体強化よりさらに体が強くなる（受けるダメージ減・近接ダメージ増・運べる量・移動速度）。身体強化と重ねて効く',
  },
  // ---- 魔導重装 ----
  {
    key: 'shell', name: 'シェル', icon: '🐚', cost: 10, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '自分を魔力の殻で包み、しばらくのあいだ受けるダメージを先に吸い取る（祈りのシールドと同じもの。かけ直すと張り替える）。自動では、戦闘中にかかっていなければ使う',
  },
  {
    key: 'armored', name: 'アームド', icon: '🛡', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに、魔力の装甲で受けるダメージが減る。ほかの守り（ガード・身体強化など）と重ねて効く',
  },
  {
    key: 'fortress', name: 'フォートレス', icon: '🏯', cost: 20, kind: 'cast', target: 'line', castSec: 2, combat: true, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '自分のまわり8マスにマナの壁を立てて立てこもる。タップした方向の1マスだけ空けておく（そこから出入りし、近接で戦える）。壁は射線もさえぎり、時間か耐久が0で消える。人や物のあるマスには立たない',
  },
  {
    key: 'cannon', name: 'ヘビーキャノン', icon: '💣', cost: 35, kind: 'cast', target: 'line', castSec: 4, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '幅3マスの直線に魔力の砲撃を撃ち、敵に大きなダメージ（防具は半分だけ効く）。壁や物も止まらずに貫いて壊す（味方の建物も）。味方は無傷。待ち時間がとても長い。自動では、壁を壊さないときだけ使う',
  },
  {
    key: 'autorepair', name: 'オートリペア', icon: '🔧', cost: 15, kind: 'cast', target: 'self', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、自分の傷が治る速さが上がる。自動では、けがをしていてかかっていなければ使う',
  },
  // ---- 聖騎士 ----
  {
    key: 'selfheal', name: 'セルフヒール', icon: '💛', cost: 8, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '自分の傷を治し、血を少し戻す（ヒールの自分用。射程はないが少し強い）。自動では、けがをしていれば使う',
  },
  {
    key: 'saintguard', name: 'セイントガード', icon: '🔰', cost: 12, kind: 'cast', target: 'ally', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '1人に短いあいだ、ダメージを吸い取る聖なる守りをかける（祈り・シェルと同じシールド）。誰にでもかけられる。自動では、戦闘中に敵のいちばん近くにいる味方（住人・家畜）にかける',
  },
  {
    key: 'knockaway', name: 'ノックアウェイ', icon: '💨', cost: 15, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'まわりのポーンを自分から遠ざける向きに弾き飛ばす（味方も飛ぶ）。ダメージは敵だけで、壁や物・人にぶつかると追加ダメージとよろめき（遅くなる）。自動では、まわりに敵が2人以上いて住人がいないとき',
  },
  {
    key: 'parry', name: 'パリィ', icon: '⚔', cost: 0, kind: 'toggle', target: 'self', castSec: 1, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、マナの回復が遅くなるかわりに、当たるはずの攻撃をときどきはじく（近接と動物の攻撃。射撃は半分の確率。魔法ははじけない）。オンにした回数（6時間に1回まで）と、オンのまま6時間ごとに1回と数える',
  },
  {
    key: 'holycharge', name: 'ホーリーチャージ', icon: '✨', cost: 20, kind: 'cast', target: 'tile', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '見えている空いた場所へ跳んで飛び込み、着地点のまわりの敵に聖なる爆発（建物は壊さない）。途中の壁や敵は飛び越える。自動では、少し離れた敵のとなりへ近接武器（素手も）で使う',
  },
  // ---- 潜影兵 ----
  {
    key: 'shadowwarp', name: 'シャドウワープ', icon: '🌑', cost: 6, kind: 'cast', target: 'ally', castSec: 1, combat: true, autoAllowed: false, autoDefault: false,
    profUses: PROF_MANY,
    desc: '範囲の中の誰か（敵・味方・動物）の背後（自分から見て向こう側）へ影を渡って移る。見えていなくても届く。移るだけで攻撃はしない',
  },
  {
    key: 'shadowslash', name: 'シャドウスラッシュ', icon: '🗡', cost: 9, kind: 'cast', target: 'line', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '闇の斬撃を飛ばし、直線上の敵すべてを切る（防具は効く）。壁で止まり、味方は素通りする',
  },
  {
    key: 'shadeswamp', name: 'シェイドスワンプ', icon: '🕳', cost: 18, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、範囲を光の届かない影の沼にする。中にいる者は誰でも（味方も）動きが遅くなり、中から撃つ・中へ撃つ射撃と魔法の武器は当たりにくい。真っ暗なので作業も遅くなる',
  },
  {
    key: 'hiddenhand', name: 'ヒドゥンハンド', icon: '🖐', cost: 16, kind: 'cast', target: 'tile', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '影の手で範囲の敵の武器をはたき落とし（足もとに落ちる）、少しのあいだ気絶させる（動けず、攻撃も魔法もできない）。気絶が解けた敵は、落ちた武器を拾いに行く。自動では、武器を持った敵に使う',
  },
  {
    key: 'assassin', name: 'アサシンスラスト', icon: '🩸', cost: 14, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'となりの敵の急所を突く強い一撃（かならず当たる。防具は効く）。ときどき一撃で息の根を止める。自動では、となりの敵に使う',
  },
  // ---- 指揮官 ----
  {
    key: 'atkorder', name: 'アタックオーダー', icon: '🚩', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに、まわりの味方（住人・家畜・捕虜）の与えるダメージと攻撃の速さが上がる。オーダーは1つだけオンにできる（ほかのオーダーはオフになる）',
  },
  {
    key: 'deforder', name: 'ディフェンスオーダー', icon: '🏰', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに、まわりの味方（住人・家畜・捕虜）の受けるダメージが減り、痛みに強くなる（ダウンしにくい）。オーダーは1つだけオンにできる',
  },
  {
    key: 'workorder', name: 'ワークオーダー', icon: '📣', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに、まわりの味方（住人・家畜・捕虜）の作業と移動が速くなる。オーダーは1つだけオンにできる',
  },
  {
    key: 'exhaustion', name: 'エグゾーション', icon: '💢', cost: 20, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '一喝して、まわりの敵と野生動物をしばらく気絶させる（動けず、攻撃も魔法もできない）。味方と家畜には効かない。自動では、まわりに敵が2人以上いるか、すぐそばに敵がいるとき',
  },
  {
    key: 'rescue', name: 'レスキューオーダー', icon: '🚑', cost: 25, kind: 'cast', target: 'tile', castSec: 5, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '範囲の味方（住人・家畜・捕虜）全員のけがを、最高の質で手当てする（出血が止まり、早く治る）。自動では、手当てのされていないけがの味方がいるとき',
  },
  // ---- 赤魔道士 ----
  {
    key: 'return', name: 'リターン', icon: '🔁', cost: 12, kind: 'cast', target: 'ally', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '住人か家畜を1人選び、そのそばへ一瞬で移る。見えていなくても、どれだけ遠くても届く（命令モードで相手をタップ。遠ければズームアウトして）',
  },
  {
    key: 'iceflare', name: 'アイスフレア', icon: '🧊', cost: 14, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '氷と炎を合わせた魔法。広い範囲の敵に小さな凍傷を負わせて火をつけ（しばらく燃えてやけどを負い続ける）、範囲に雪を残す（地面の火は消える）',
  },
  {
    key: 'drain', name: 'ドレインスラスト', icon: '🧛', cost: 10, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: 'となりの敵を突き（かならず当たる。防具は効く）、与えた傷のぶん自分の傷を治す。自動では、となりの敵に使う',
  },
  {
    key: 'chaos', name: 'カオスポータル', icon: '🚪', cost: 30, kind: 'cast', target: 'tile', castSec: 6, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '謎の門を開き、どこかから資材（木材・石材・スチール・魔石・羊毛・綿・銀・薬草のどれか）を落とさせる。何がどれだけ出るかは運しだい。熟練度が上がるほど多く出る',
  },
  {
    key: 'memorize', name: 'メモライズ', icon: '🧠', cost: 50, kind: 'cast', target: 'self', castSec: 10, autoAllowed: false, autoDefault: false,
    profUses: [2, 4, 6, 9, 12, 15, 19, 23, 27, 32],
    desc: 'まだ覚えていない魔法を、すべての魔法の中からランダムに1つ覚える（熟練度0から）。待ち時間がとても長い',
  },
  // ---- 閃刀鬼 ----
  {
    key: 'lightskip', name: 'ライトスキップ', icon: '🌠', cost: 8, kind: 'cast', target: 'tile', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '光になって空を飛び、遠くの場所へ一瞬で移る。壁も越えられ、見えていなくてよい。ただし屋根のない場所から屋根のない場所へだけ。自動では、少し離れた敵のとなりへ近接武器（素手も）で使う',
  },
  {
    key: 'flashedge', name: 'フラッシュエッジ', icon: '✨', cost: 12, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: 'となりの敵に、目にも止まらぬ連撃を浴びせる（1撃ずつかならず当たる。防具は効く）。自動では、となりの敵に使う',
  },
  {
    key: 'luminous', name: 'ルミナスブレイク', icon: '💡', cost: 18, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'まばゆい光を放ち、まわりの敵にやけどを負わせる。まわりの者は誰でも（味方も）光にひるんで少しのあいだ動けなくなる。自動では、まわりに敵が2人以上いて味方がいないとき',
  },
  {
    key: 'raythrust', name: 'レイスラスト', icon: '🔆', cost: 16, kind: 'cast', target: 'line', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '扇の形に光の斬撃を何本も飛ばし、当たった敵を切る（同じ敵には1回だけ。防具は効く）。壁で止まり、味方は素通りする',
  },
  {
    key: 'possess', name: 'ライトポゼッション', icon: '⚡', cost: 20, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '光をその身に宿し、しばらくのあいだ移動と攻撃が大きく速くなる。自動では、戦闘中に効いていなければ使う',
  },
  // ---- 占星術士 ----
  {
    key: 'fortune', name: '占い', icon: '🔮', cost: 8, kind: 'cast', target: 'ally', castSec: 4, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '1人の運勢を占い、しばらく続く効果をかける（大吉・吉・恋愛運・金運・勝負運・健康運のどれか。ときどき凶・大凶）。熟練度が上がるほど悪い結果が出にくく、効果も強い。誰にでもかけられる。自動では、占いのかかっていない住人に使う',
  },
  {
    key: 'distortion', name: 'ディストーション', icon: '🌌', cost: 30, kind: 'cast', target: 'self', castSec: 8, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '星の巡りをゆがめ、しばらくのあいだコロニーに良い出来事（行商人・荷車・流れ星・贈り物・旅人など）が起きやすく、悪い出来事（枯れ病・寒波・熱波）が起きにくくなる。使うと次の脅威も少し先に延びる。自動では、効いていなければ使う',
  },
  {
    key: 'starray', name: 'スターレイ', icon: '✴', cost: 10, kind: 'cast', target: 'tile', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '空から光線を落とし、狙ったごく狭い場所の敵にやけどを負わせる。見えていない場所（壁の向こう）にも届く',
  },
  {
    key: 'stellar', name: 'ステラタレット', icon: '🛰', cost: 25, kind: 'cast', target: 'tile', castSec: 5, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '星の砲台を置く。近くの敵をレーザーで自動で撃つ（かならず当たる）。時間がたつか、敵に壊されると消える。自動では、戦闘中に自分のそばに置く',
  },
  {
    key: 'meteor', name: 'メテオ', icon: '☄', cost: 70, kind: 'cast', target: 'tile', castSec: 10, combat: true, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '遠くの範囲に隕石を降らせる。範囲の敵に大きなダメージ（味方は無傷）。範囲の建物・家具・床・木は押しつぶされ、あとに岩山と鉱脈（鉄・魔石）が残る。見えていない場所にも届く。射程がとても長い',
  },
  // ---- 種族職: 霊長者（ヒューマン） ----
  {
    key: 'firstaid', name: '応急手当', icon: '🩹', cost: 6, kind: 'cast', target: 'ally', castSec: 2, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '1人の傷口をすべてふさいで出血を止め、少しだけ治す。誰にでもかけられる（住人・家畜・捕虜・敵）。自動では、出血しているかダウンしている味方（住人・家畜）に使う',
  },
  {
    key: 'ingenuity', name: '工夫', icon: '💡', cost: 0, kind: 'toggle', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに、自分が作る物と建てる物の品質が上がる（スキルのレベルが上がったのと同じ）',
  },
  {
    key: 'indomitable', name: '不屈', icon: '🦁', cost: 30, kind: 'cast', target: 'self', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '切り札。かけてからしばらくのあいだ、倒れる（ダウン・死ぬ）はずの一撃を一度だけ耐える（その一撃はなかったことになる）。耐えた瞬間から少しのあいだ、与えるダメージ・移動・作業の速さが大きく上がり、受けるダメージが減る。自動では、戦闘中に敵が近いとき',
  },
  // ---- 種族職: 招き猫人（ミャオ） ----
  {
    key: 'catpaw', name: '猫の手', icon: '🐾', cost: 10, kind: 'cast', target: 'ally', castSec: 3, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '住人1人（自分も）に、しばらく作業速度が上がるおまじないをかける。自動では、手が空いているときに、射程内で仕事をしている住人にかける',
  },
  {
    key: 'beckon', name: '手招き', icon: '👋', cost: 25, kind: 'cast', target: 'self', castSec: 5, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '行商人を呼ぶ（取引できる勢力のどれか）。行商人がいるときは使えない。間隔は長い',
  },
  {
    key: 'fukumaneki', name: '福招き', icon: '🎐', cost: 40, kind: 'cast', target: 'self', castSec: 6, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: 'しばらくのあいだ、コロニー全体で良い出来事が起きやすく（悪い出来事は少し起きにくく）、住人が作る物と建てる物の品質が上がる',
  },
  {
    key: 'senkyaku', name: '千客万来', icon: '🏮', cost: 80, kind: 'cast', target: 'self', castSec: 8, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '切り札。大きな商隊（ふつうの倍の品ぞろえと銀貨、人も多い）を呼ぶ。行商人がいるときは使えない',
  },
  // ---- 種族職: 狐火（フォクシー）。狐火は燃え移らない青い火（建物・作物・地面を焼かない） ----
  {
    key: 'foxlamp', name: '狐火灯', icon: '🏮', cost: 5, kind: 'cast', target: 'tile', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: PROF_MANY,
    desc: '選んだマスに、燃料のいらない青い明かりを灯す。数日で消える。1人が灯せる数には上限があり、超えると古いものから消える',
  },
  {
    key: 'foxfire', name: '狐火', icon: '🔵', cost: 8, kind: 'cast', target: 'tile', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '小さな範囲の敵を青い狐火で焼く。しばらく燃え続けてやけどを負う。燃え移らない',
  },
  {
    key: 'onibi', name: '鬼火の輪', icon: '🌀', cost: 15, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、自分のまわりを鬼火が回り、近くの敵を毎秒焼く。自動では、戦闘中に敵が近いとき',
  },
  {
    key: 'foxrain', name: '狐火の雨', icon: '☄', cost: 25, kind: 'cast', target: 'tile', castSec: 4, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '指定した範囲に狐火の玉を降らせ、敵を焼いて燃やす。燃え移らない。自動では、範囲に敵が2人以上いるとき',
  },
  {
    key: 'bewitch', name: '化かし', icon: '🍃', cost: 30, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の敵を化かして惑わせる。しばらくのあいだ攻撃せず、その場をうろうろする。自動では、範囲に敵が2人以上いるとき',
  },
  {
    key: 'kyubi', name: '九尾の業火', icon: '🦊', cost: 70, kind: 'cast', target: 'tile', castSec: 6, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '切り札。広い範囲を青い業火で焼き尽くし、長く燃やす。燃え移らない。自動では、範囲に敵が3人以上いるとき',
  },
  // ---- 種族職: 群狼（ガルフ）。仲間 = 住人と家畜 ----
  {
    key: 'sprint', name: '疾走', icon: '💨', cost: 8, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: 'しばらくのあいだ、移動がとても速くなる。自動では、戦闘中に近接武器（素手も）で敵が離れているとき',
  },
  {
    key: 'pounce', name: '飛びかかり', icon: '🐺', cost: 12, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '敵のとなりへ跳びかかって噛みつき（格闘の一撃より強い）、少しのあいだひるませる',
  },
  {
    key: 'howl', name: '遠吠え', icon: '🗯', cost: 20, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'まわりの仲間（住人・家畜。自分も）の移動と攻撃を、短いあいだ大きく速くする。自動では、戦闘中に敵が近いとき',
  },
  {
    key: 'packhunt', name: '群れ狩り', icon: '🐾', cost: 30, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、まわりの仲間（住人・家畜。自分も）が、ほかの仲間と囲んでいる敵に与えるダメージが大きく上がる（囲む仲間が多いほど）。自動では、戦闘中に仲間が近くにいるとき',
  },
  {
    key: 'wolfform', name: '狼化', icon: '🐺', cost: 60, kind: 'cast', target: 'self', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '切り札。しばらく獣の力を宿し、格闘のダメージ・攻撃の速さ・移動が大きく上がる。自動では、戦闘中に敵が近いとき',
  },
  // ---- 種族職: 齧歯奉公（ラットル）。生産の魔法 ----
  {
    key: 'hoard', name: '蓄え', icon: '🧀', cost: 15, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MANY,
    desc: '選んだ場所のまわりの床に、数日のあいだ食べ物が腐りにくくなる「蓄え」をかける。1人がかけられる数には上限があり、超えると古いものから消える',
  },
  {
    key: 'allhands', name: '総出', icon: '📣', cost: 20, kind: 'cast', target: 'self', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: 'まわりの住人（自分も）の作業速度をしばらく上げる。ラットルは大きく、ほかの種族は少し上がる',
  },
  {
    key: 'nest', name: '巣作り', icon: '🪺', cost: 25, kind: 'cast', target: 'self', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: 'まわりの住人（自分も）の建設の速さを、しばらく大きく上げる。かかった人はどこで建てても速い',
  },
  {
    key: 'thousand', name: '千の手', icon: '🐭', cost: 60, kind: 'cast', target: 'self', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '切り札。1日のあいだ、コロニーの住人全員の作業速度と運べる量が大きく上がる',
  },
  // ---- 種族職: 暗海の闘士（ネレイド）。水辺 = 水・浅瀬の近くと水域の中 ----
  {
    key: 'tidal', name: '潮の癒し', icon: '🌊', cost: 12, kind: 'cast', target: 'ally', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: PROF_MANY,
    desc: '仲間（住人・家畜・捕虜）1人の傷を治す。かける側か相手が水辺にいると効果が大きい',
  },
  {
    key: 'tidezone', name: '水域化', icon: '💧', cost: 20, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '選んだ範囲を、しばらく浅い水域にする（地形は変わらない）。中にいる者はだれでも濡れて動きが鈍り、ネレイドは水辺の力を得る（動きも鈍らない）。自動では、戦闘中に自分の足もとに',
  },
  {
    key: 'whirlpool', name: '渦潮', icon: '🌀', cost: 25, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の敵を渦のまん中へ引き寄せ、少し傷つけて、しばらく動きを鈍らせる。自動では、範囲に敵が2人以上いるとき',
  },
  {
    key: 'jiu', name: '慈雨', icon: '🌦', cost: 30, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '狭い範囲に雨を降らせる。火を消し、中の仲間（住人・家畜・捕虜）を濡らして、しばらく癒し続ける',
  },
  {
    key: 'tsunami', name: '大海嘯', icon: '🌊', cost: 65, kind: 'cast', target: 'tile', castSec: 5, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '切り札。広い範囲を大波で押し流す。敵は大きく傷つき、自分から遠ざかる向きに流されて、少しのあいだひるむ。火も消える。自動では、範囲に敵が3人以上いるとき',
  },
  // ---- 種族職: 天魔の器（マギウス）。使い魔・使役した魔物（src/sim/majin.ts） ----
  {
    key: 'familiar', name: '使い魔', icon: '🦇', cost: 20, kind: 'cast', target: 'self', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MANY,
    desc: '小さな使い魔を呼び、ずっと連れる（1人1体）。まわりを照らし、手が空いたら運搬を手伝う。倒されると、しばらく呼び直せない',
  },
  {
    key: 'demonbolt', name: '魔弾', icon: '🟣', cost: 8, kind: 'cast', target: 'pawn', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '敵1体に魔力の弾を撃ち込む',
  },
  {
    key: 'enslave', name: '隷属の刻印', icon: '⛓', cost: 30, kind: 'cast', target: 'pawn', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '体力が半分を切った襲撃の魔物（スライム・牙狼・大鬼）に刻印を刻み、ずっと仕える仲間にする。家畜と同じく眠り、魔物の餌（マナベリーから作る）を食べる。主がいなくなると野生に戻って去る。使役できる数には上限がある',
  },
  {
    key: 'demonfire', name: '魔炎', icon: '🔥', cost: 25, kind: 'cast', target: 'tile', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '範囲の敵を黒紫の魔炎で焼く。地面には燃え移らない。自動では、範囲に敵が2人以上いるとき',
  },
  {
    key: 'overlord', name: '魔王の威光', icon: '👑', cost: 70, kind: 'cast', target: 'self', castSec: 4, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '切り札。しばらくのあいだ、自分と使い魔・使役している魔物すべての与えるダメージと移動が大きく上がり、受けるダメージが減る。自動では、戦闘中に敵が近いとき',
  },
  // ---- 種族職: 大地の智慧（エルフ）。森と生産で、効果がずっと残る（src/sim/elf.ts） ----
  {
    key: 'sprout', name: '芽吹き', icon: '🌱', cost: 15, kind: 'cast', target: 'tile', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MANY,
    desc: '選んだ範囲に数日のあいだ「芽吹きの地」をつくり、中の作物と木の育つ速さを大きく上げる。一度に育てるグロウアップと違い、時間をかけて合計でより多く育つ。1人がかけられる数には上限があり、超えると古いものから消える',
  },
  {
    key: 'forestheal', name: '森の癒し', icon: '🍃', cost: 20, kind: 'cast', target: 'tile', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '選んだ範囲を長いあいだ森の気で満たし、中の仲間（住人・家畜・捕虜）の傷を少しずつ治し続ける。森の中なら効果が大きい',
  },
  {
    key: 'earthshape', name: '大地の形', icon: '⛰', cost: 25, kind: 'cast', target: 'tile', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '範囲の岩の地面と砂地を、草の生える地面（草地）に変える',
  },
  {
    key: 'blessing', name: '恵みの祝福', icon: '✨', cost: 30, kind: 'cast', target: 'self', castSec: 3, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: 'まわりの住人（自分も）に祝福をかける。しばらくのあいだ、作業台で作る物の品質が上がる',
  },
  {
    key: 'worldtree', name: '世界樹の苗', icon: '🌳', cost: 80, kind: 'cast', target: 'tile', castSec: 6, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '切り札。聖なる木の苗を1本植える（コロニーに1本まで）。苗は数年かけて若木・大樹へと育ち、育つほど広い範囲の植物の育ち・住人の傷の治り・気分をずっと上げる。壊されたら植え直せる',
  },
  // ---- 種族職: 竜の血（ドラリア）。尾・翼・炎（src/sim/ryujin.ts） ----
  {
    key: 'tailattack', name: 'テイルアタック', icon: '🦎', cost: 10, kind: 'cast', target: 'self', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '太い尾でまわりの敵をなぎ払い、外へ吹き飛ばして少しのあいだひるませる。自動では、戦闘中にとなりに敵がいるとき',
  },
  {
    key: 'flight', name: '飛翔', icon: '🪽', cost: 15, kind: 'cast', target: 'tile', castSec: 2, autoAllowed: false, autoDefault: false,
    profUses: PROF_MID,
    desc: '翼で飛び、壁や水を越えて選んだ場所へ一気に移る。見えていない場所へも飛べる',
  },
  {
    key: 'dragonbreath', name: '竜の息吹', icon: '🔥', cost: 25, kind: 'cast', target: 'line', castSec: 2, combat: true, autoAllowed: true, autoDefault: false,
    profUses: PROF_MID,
    desc: '前方の扇形に炎の息を吐く。敵はやけどを負ってしばらく燃え、地面の草木にも燃え移ることがある。自動（はじめはオフ）では、扇の中に敵が2人以上いるとき',
  },
  {
    key: 'dragonscale', name: '竜鱗', icon: '🛡', cost: 30, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ鱗を硬くし、受けるダメージを大きく減らす。自動では、戦闘中に敵が近いとき',
  },
  {
    key: 'skyfall', name: '天墜', icon: '☄', cost: 65, kind: 'cast', target: 'tile', castSec: 4, autoAllowed: false, autoDefault: false,
    profUses: PROF_FEW,
    desc: '切り札。空高く舞い上がり、選んだ場所へ落ちる。広い範囲の敵に大きなダメージを与えてひるませ、範囲の建物・家具・木・岩山や鉱脈はすべて壊れる（自分のコロニーの物も。素材の一部が落ちる）。見えていない場所へも落ちられる',
  },
  // ---- 種族職: 月の叡智（ウサリア） ----
  {
    key: 'moonEye', name: '月光の眼', icon: '👁', cost: 0, kind: 'toggle', target: 'self', castSec: 1, autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンのあいだ、遠距離武器（弓・銃）の命中と射程が上がる。代わりに最大マナが減る',
  },
  {
    key: 'hop', name: '跳躍', icon: '🐇', cost: 8, kind: 'cast', target: 'tile', castSec: 1, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MANY,
    desc: '見えている近くの場所へ跳んで移る。自動では、戦闘中に遠距離武器を持っていて敵がすぐそばに来たとき、敵から離れる方へ跳ぶ',
  },
  {
    key: 'thinkAccel', name: '思考加速', icon: '💭', cost: 25, kind: 'cast', target: 'self', castSec: 2, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: 'しばらくのあいだ、作業と遠距離武器の攻撃が速くなる。自動では、戦闘中に敵が近いとき',
  },
  {
    key: 'moonArrow', name: '月影の矢', icon: '🌙', cost: 20, kind: 'cast', target: 'line', castSec: 3, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_MID,
    desc: '長い射程の、まっすぐ飛ぶ月の光の矢。直線上の敵をすべて貫き、防具を無視する。壁で止まる',
  },
  {
    key: 'mochizuki', name: '望月', icon: '🌕', cost: 60, kind: 'cast', target: 'self', castSec: 4, combat: true, autoAllowed: true, autoDefault: true,
    profUses: PROF_FEW,
    desc: '切り札。しばらく満月の力を宿し、遠距離武器の攻撃がほぼ必中・攻撃の速さ×2になる。使ったときの月が満ちているほど長く続く（満月で2倍）。自動では、戦闘中に敵が2人以上近いとき',
  },
];
export const SPELL_BY_KEY = Object.fromEntries(SPELLS.map((s) => [s.key, s])) as Record<string, SpellDef>;

/** 熟練度ごとの効果 */
export function focusEffect(p: number) {
  return { bonus: 0.05 + 0.015 * p, hours: 24 + 3 * p, interval: 72 - 4 * p };
}
export function boostEffect(p: number) {
  return { manaPenalty: 30 - 2.5 * p, guard: 0.2 + 0.025 * p, melee: 0.2 + 0.04 * p, carry: 10 + 3 * p, move: 0.1 + 0.025 * p };
}
export function cleanEffect(p: number) {
  return { radius: p >= 9 ? 4 : p >= 6 ? 3 : p >= 3 ? 2 : 1, interval: 3 - 0.25 * p };
}
/** マナバレット: ダメージ・射程（マス）・待ち（秒） */
export function bulletEffect(p: number) {
  return { dmg: 7 + 0.7 * p, range: 6 + 0.3 * p, cdSec: 3 - 0.1 * p };
}
/** ブリンク: 距離（マス）・間隔（時間） */
export function blinkEffect(p: number) {
  return { range: 4 + 0.4 * p, interval: 1 - 0.075 * p };
}
/** 超集中: 続く時間・待ち時間の減り・間隔（時間） */
export function hyperEffect(p: number) {
  return { hours: 1 + 0.2 * p, cut: 0.6 + 0.02 * p, interval: 48 - 2 * p };
}
/** イグナイト / フリーズ: 範囲（半径）・ダメージ・射程・待ち（秒）。フリーズは鈍足の秒数も */
export function igniteEffect(p: number) {
  return { radius: p >= 6 ? 2 : 1, dmg: 6 + 0.6 * p, range: 6 + 0.3 * p, cdSec: 10 - 0.5 * p };
}
export function freezeEffect(p: number) {
  return { radius: p >= 6 ? 2 : 1, dmg: 6 + 0.6 * p, range: 6 + 0.3 * p, cdSec: 10 - 0.5 * p, slowSec: 8 + 0.7 * p };
}
/** ライトニング */
export function lightningEffect(p: number) {
  return { dmg: 25 + 2.5 * p, range: 8 + 0.3 * p, cdSec: 20 - p };
}
/** チェインボルト: jumps = 飛び移る回数・hop = 飛び移れる距離 */
export function chainEffect(p: number) {
  return { dmg: 10 + 0.8 * p, range: 7 + 0.3 * p, jumps: 2 + Math.floor(p / 3), hop: 3, cdSec: 12 - 0.6 * p };
}
/** プリズムランス: length = 直線の長さ（マス） */
export function prismEffect(p: number) {
  return { dmg: 35 + 3.5 * p, length: 8 + 0.4 * p, cdSec: 30 - 1.5 * p };
}
/** ヒール: 治す量（傷のダメージ）・血の回復・射程・待ち（秒） */
export function healEffect(p: number) {
  return { amount: 15 + 2.5 * p, blood: 0.1 + 0.02 * p, range: 6 + 0.3 * p, cdSec: 20 - p };
}
/** メディファイ: 食中毒の残り時間を減らす割合（熟練度10で1 = すぐ治る）・射程・間隔（時間） */
export function medifyEffect(p: number) {
  return { cure: 0.5 + 0.05 * p, range: 5 + 0.3 * p, interval: 6 - 0.4 * p };
}
/** ヒーリングサークル: 範囲（半径）・続く秒数・1秒に治す量・射程・待ち（秒） */
export function circleEffect(p: number) {
  return { radius: p >= 6 ? 3 : 2, secs: 20 + 2 * p, perSec: 0.8 + 0.08 * p, range: 7 + 0.3 * p, cdSec: 60 - 3 * p };
}
/** リジェネレート: 傷の治る速さの倍率・続く時間・射程・間隔（時間） */
export function regenEffect(p: number) {
  return { mult: 3 + 0.3 * p, hours: 6 + 0.6 * p, range: 5 + 0.3 * p, interval: 8 - 0.4 * p };
}
/** バンプサンド: 壁の長さ（マス）・崩れるまでの時間・射程・待ち（秒） */
export function bumpEffect(p: number) {
  return { length: 3 + Math.floor(p / 2), hours: 6 + 1.8 * p, range: 6 + 0.3 * p, cdSec: 15 - 0.7 * p };
}
/** グロウアップ: 範囲（半径）・成長の上乗せ（0..1）・射程・間隔（時間） */
export function growEffect(p: number) {
  return { radius: p >= 6 ? 3 : p >= 3 ? 2 : 1, amount: 0.15 + 0.025 * p, range: 6 + 0.3 * p, interval: 4 - 0.2 * p };
}
/** インプローブ: 範囲（半径）・射程・間隔（時間） */
export function improveEffect(p: number) {
  return { radius: p >= 5 ? 2 : 1, range: 5 + 0.3 * p, interval: 12 - 0.6 * p };
}
/** グラビティ: 範囲（半径）・続く秒数・移動の倍率・射程・待ち（秒） */
export function gravityEffect(p: number) {
  return { radius: p >= 6 ? 3 : 2, secs: 15 + 1.5 * p, mult: 0.4 - 0.02 * p, range: 7 + 0.3 * p, cdSec: 45 - 2 * p };
}
/** ドライアディケーション: 最大マナの減少・肩代わりする植物の範囲（半径）・肩代わりの割合 */
export function dryadEffect(p: number) {
  return { manaPenalty: 25 - 1.5 * p, radius: 4 + Math.floor(p / 5), absorb: 0.6 + 0.04 * p };
}
/** 付与術士の範囲の魔法（パワー・ガード・クイック）に共通: 範囲（半径）・続く時間・射程・間隔（時間） */
export function auraEffect(p: number) {
  return { radius: p >= 8 ? 4 : p >= 4 ? 3 : 2, hours: 2 + 0.2 * p, range: 6 + 0.3 * p, interval: 3 - 0.15 * p };
}
/** パワー: 与ダメージ・運搬（kg） / ガード: 受けるダメージの減り / クイック: 移動・攻撃の間隔の減り */
export function powerEffect(p: number) {
  return { dmg: 0.15 + 0.02 * p, carry: 10 + 2 * p };
}
export function guardEffect(p: number) {
  return { cut: 0.15 + 0.02 * p };
}
export function quickEffect(p: number) {
  return { move: 0.15 + 0.02 * p, atk: 0.15 + 0.015 * p };
}
/** レストレス: 続く時間・射程・間隔（時間） */
export function restlessEffect(p: number) {
  return { hours: 4 + 0.4 * p, range: 5 + 0.3 * p, interval: 12 - 0.6 * p };
}
/** インビンシブル: 続く秒数・射程・間隔（時間） */
export function invincibleEffect(p: number) {
  return { secs: 5 + 0.5 * p, range: 6 + 0.3 * p, interval: 6 - 0.3 * p };
}
export const AURA_SPELLS = ['power', 'guard', 'quick'];
/** サモン: 引き寄せる範囲（半径）・射程・待ち（秒） */
export function pullEffect(p: number) {
  return { radius: p >= 8 ? 3 : p >= 4 ? 2 : 1, range: 6 + 0.4 * p, cdSec: 60 - 3 * p };
}
/** 召喚の魔法 → 呼ぶ召喚獣（src/data/animals.ts の key） */
export const SUMMON_SPELLS: Record<string, string> = { summonFairy: 'fairy', summonGolem: 'golem', summonDevil: 'devil', summonDragon: 'dragon' };
/**
 * 召喚獣の強さ（熟練度0→10）: count = 1回で呼ぶ数・hours = 消えるまで・range = 射程・
 * dmg = 攻撃の倍率・size = 体の丈夫さの倍率・taken = 受けるダメージの倍率・carry = 運べる重さ（kg）・
 * work = 作業の速さ・cd = 待ち（tick）・breath = 炎の息のダメージ（ドラゴン）
 */
export function summonEffect(key: string, p: number) {
  const H = 2500, S = TICKS_PER_SEC;
  const base = { range: 5 + 0.3 * p, dmg: 1 + 0.06 * p, size: 1 + 0.05 * p, carry: 0, work: 1, breath: 0 };
  switch (key) {
    case 'fairy':
      return { ...base, count: 1 + Math.floor(p / 5), hours: 6 + 0.6 * p, taken: 1, carry: 15 + 2 * p, work: 1 + 0.1 * p, cd: (1 - 0.05 * p) * H };
    case 'golem':
      return { ...base, count: 1 + Math.floor(p / 5), hours: 4 + 0.4 * p, taken: 0.5 - 0.02 * p, carry: 50 + 7 * p, work: 0.8 + 0.12 * p, cd: (90 - 4.5 * p) * S };
    case 'familiar': // 天魔の器の使い魔（ずっと連れる。運搬と灯り）
      return { ...base, count: 1, hours: 0, taken: 0.8 - 0.02 * p, carry: 10 + 2 * p, work: 1, cd: 0 };
    case 'devil':
      return { ...base, count: p >= 10 ? 2 : 1, hours: 3 + 0.3 * p, taken: 0.9 - 0.02 * p, cd: (120 - 6 * p) * S };
    default: // dragon
      return { ...base, count: 1, hours: 2 + 0.2 * p, taken: 0.6 - 0.02 * p, breath: 12 + 1.2 * p, cd: (300 - 12 * p) * S };
  }
}
/** リザレクション: 射程・間隔（時間）・生き返ったときの血 */
export function resurrectEffect(p: number) {
  return { range: 3 + 0.2 * p, interval: 72 - 3.6 * p, blood: 0.5 + 0.05 * p };
}
/** エアウォール: 壁の長さ（マス）・消えるまでの秒数・射程・待ち（秒） */
export function airwallEffect(p: number) {
  return { length: 3 + Math.floor(p / 2), secs: 60 + 12 * p, range: 6 + 0.3 * p, cdSec: 15 - 0.7 * p };
}
/** ワープ: 送る範囲（半径。熟練度0は1マス）・射程（送る範囲と送り先の両方）・待ち（秒） */
export function warpEffect(p: number) {
  return { radius: p >= 8 ? 2 : p >= 4 ? 1 : 0, range: 8 + 0.4 * p, cdSec: 60 - 3 * p };
}
/** ストップ: 範囲（半径）・止まる秒数・射程・待ち（秒） */
export function stopEffect(p: number) {
  return { radius: p >= 6 ? 2 : 1, secs: 5 + 0.5 * p, range: 7 + 0.3 * p, cdSec: 60 - 3 * p };
}
/** アクセラレーション / タイムリープ: 範囲（半径）・進める/戻す年数・射程・間隔（時間）。タイムリープは熟練度5でけが、10で死を戻す */
export function accelEffect(p: number) {
  return { radius: p >= 5 ? 2 : 1, years: 1 + Math.floor(p / 5), range: 6 + 0.3 * p, interval: 24 - 1.2 * p };
}
export function leapEffect(p: number) {
  return { ...accelEffect(p), interval: 48 - 2.4 * p, wounds: p >= 5, death: p >= 10 };
}
/** 1年ぶんの時間で進む/戻る植物の成長・食べ物の傷み（0..1） */
export const YEAR_GROWTH = 0.5;
export const YEAR_SPOIL = 0.5;

/** 囁き: 続く秒数・魔法のダメージの上がり・待ち（秒） */
export function whisperEffect(p: number) {
  return { secs: 90 + 9 * p, dmg: 0.15 + 0.02 * p, cdSec: 60 - 3 * p };
}
/** 祈り: シールドの量・続く秒数・待ち（秒） */
export function prayEffect(p: number) {
  return { shield: 20 + 3 * p, secs: 30 + 3 * p, cdSec: 90 - 4 * p };
}
/** 詠唱: 続く秒数・消費マナの減り・待ち（秒） */
export function chantEffect(p: number) {
  return { secs: 90 + 9 * p, cut: 0.2 + 0.02 * p, cdSec: 120 - 6 * p };
}
/** 念じる: 範囲（半径）・動けない秒数・射程・待ち（秒） */
export function bindEffect(p: number) {
  return { radius: p >= 6 ? 2 : 1, secs: 6 + 0.6 * p, range: 15 + p, cdSec: 45 - 2 * p };
}
/**
 * エクスプロージョン: 範囲（半径）・マナ100あたりのダメージ（中心。端は×0.6）・射程・待ち（秒）・疲れる時間（時間）。
 * ダメージは「使ったマナ ÷（1−詠唱の減り）÷ 100」倍
 */
export function explosionEffect(p: number) {
  return { radius: 4 + Math.floor(p / 4), dmg: 60 + 6 * p, range: 20 + p, cdSec: 600 - 30 * p, tiredHours: 6 - 0.3 * p };
}
/** 疲れ（エクスプロージョンのあと）: 移動・作業の倍率 */
export const EXHAUST_MOVE = 0.5;
export const EXHAUST_WORK = 0.5;
/** 爆裂魔導士の魔法 */
export const BLAST_SPELLS = ['whisper', 'pray', 'chant', 'bind', 'explosion'];

/**
 * 占いの結果。good = 良い結果。value(p) = 効果の量（大吉・大凶: 作業速度の上下・吉: 移動・恋愛運/凶: 気分・金運: 運べる量 kg・勝負運: 与ダメ・健康運: 傷の治りの倍率）
 */
export interface FortuneDef { key: string; name: string; icon: string; good: boolean; value: (p: number) => number; text: (v: number) => string }
const pct = (v: number) => `${Math.round(v * 100)}%`;
export const FORTUNES: FortuneDef[] = [
  { key: 'daikichi', name: '大吉', icon: '🌟', good: true, value: (p) => 0.15 + 0.015 * p, text: (v) => `作業速度+${pct(v)}` },
  { key: 'kichi', name: '吉', icon: '🍀', good: true, value: (p) => 0.1 + 0.01 * p, text: (v) => `移動速度+${pct(v)}` },
  { key: 'love', name: '恋愛運', icon: '💗', good: true, value: (p) => 0.06 + 0.006 * p, text: (v) => `気分+${Math.round(v * 100)}` },
  { key: 'money', name: '金運', icon: '💰', good: true, value: (p) => 10 + p, text: (v) => `運べる量+${Math.round(v)}kg` },
  { key: 'fight', name: '勝負運', icon: '⚔', good: true, value: (p) => 0.1 + 0.01 * p, text: (v) => `与えるダメージ+${pct(v)}` },
  { key: 'health', name: '健康運', icon: '💚', good: true, value: (p) => 1.5 + 0.1 * p, text: (v) => `傷の治り×${Math.round(v * 10) / 10}` },
  { key: 'kyo', name: '凶', icon: '🌧', good: false, value: () => -0.06, text: (v) => `気分${Math.round(v * 100)}` },
  { key: 'daikyo', name: '大凶', icon: '🌩', good: false, value: () => -0.2, text: (v) => `作業速度−${pct(-v)}` },
];
export const FORTUNE_BY_KEY = Object.fromEntries(FORTUNES.map((f) => [f.key, f])) as Record<string, FortuneDef>;
/** 悪い結果のうち大凶の割合 */
export const DAIKYO_SHARE = 0.3;
/** 占い: 続く時間・悪い結果の出る確率・射程・待ち（時間） */
export function fortuneEffect(p: number) {
  return { hours: 6 + 0.6 * p, bad: Math.max(0.02, 0.25 - 0.023 * p), range: 6 + 0.3 * p, interval: 2 - 0.1 * p };
}
/** ディストーション: 続く日数・良い出来事の重みの倍率・悪い出来事の重みの倍率・次の脅威を延ばす時間・待ち（日） */
export function distortionEffect(p: number) {
  return { days: 1 + 0.2 * p, good: 2 + 0.2 * p, bad: Math.max(0, 0.3 - 0.03 * p), delayHours: 12 + 2.4 * p, cdDays: 3 - 0.1 * p };
}
/** スターレイ: 範囲（半径）・ダメージ・射程・待ち（秒） */
export function starrayEffect(p: number) {
  return { radius: p >= 7 ? 1 : 0, dmg: 12 + 1.2 * p, range: 10 + 0.5 * p, cdSec: 8 - 0.3 * p };
}
/** ステラタレット: 続く秒数・耐久・1発のダメージ・撃てる距離・撃つ間隔（秒）・置ける距離・待ち（秒） */
export function stellarEffect(p: number) {
  return { secs: 90 + 12 * p, hp: 80 + 12 * p, dmg: 12 + p, reach: 7 + 0.3 * p, shotSec: 1.5 - 0.05 * p, range: 6 + 0.3 * p, cdSec: 90 - 4 * p };
}
/** メテオ: 範囲（半径）・ダメージ（中心。端は×0.6）・岩山になる割合・そのうち鉱脈の割合・射程・待ち（秒） */
export function meteorEffect(p: number) {
  return { radius: 2 + Math.floor(p / 4), dmg: 70 + 7 * p, rock: 0.45 + 0.02 * p, ore: 0.15 + 0.01 * p, range: 18 + p, cdSec: 720 - 36 * p };
}
/** エンチャント: マナ回復の減り（割合）・発動する確率・追加ダメージ（与ダメに対する割合） */
export function imbueEffect(p: number) {
  return { regenCut: 0.3 - 0.02 * p, chance: 0.25 + 0.025 * p, ratio: 0.4 + 0.04 * p };
}
/** チャージアタック: 射程・一撃の倍率（近接の与ダメに対して）・通り道の敵への倍率・待ち（秒） */
export function chargeEffect(p: number) {
  return { range: 4 + 0.4 * p, mult: 1.5 + 0.1 * p, pass: 0.5 + 0.03 * p, cdSec: 15 - 0.7 * p };
}
/** チャージアタックで素手でも近接武器でもないときの与ダメ（射撃武器を持っているとき） */
export const CHARGE_BASE_DAMAGE = 10;
/** エンハンス: 続く秒数・近接攻撃の間隔の倍率・待ち（秒） */
export function enhanceEffect(p: number) {
  return { secs: 60 + 6 * p, cd: 0.75 - 0.02 * p, cdSec: 90 - 4 * p };
}
/** マナスラッシュ: ダメージ・直線の長さ・待ち（秒） */
export function slashEffect(p: number) {
  return { dmg: 15 + 1.5 * p, length: 5 + 0.3 * p, cdSec: 6 - 0.25 * p };
}
/** 超強化: 最大マナの減り・マナ回復の減り・受けるダメージ減・近接ダメージ増・運べる量・移動速度（身体強化に足す） */
export function overdriveEffect(p: number) {
  return { manaPenalty: 40 - 2.5 * p, regenCut: 0.3, guard: 0.15 + 0.015 * p, melee: 0.3 + 0.04 * p, carry: 15 + 3 * p, move: 0.1 + 0.02 * p };
}
/** シェル: シールドの量・続く秒数・待ち（秒） */
export function shellEffect(p: number) {
  return { shield: 25 + 5 * p, secs: 40 + 4 * p, cdSec: 60 - 3 * p };
}
/** アームド: 最大マナの減り・受けるダメージの減り（割合） */
export function armoredEffect(p: number) {
  return { manaPenalty: 35 - 2.5 * p, cut: 0.2 + 0.025 * p };
}
/** フォートレス: 壁の続く秒数・1マスの耐久・待ち（秒）。range は空ける向きを示す線の長さ */
export function fortressEffect(p: number) {
  return { secs: 30 + 4 * p, hp: 150 + 25 * p, range: 2, cdSec: 60 - 3 * p };
}
/** ヘビーキャノン: ダメージ・直線の長さ（幅3）・建物へのダメージ・待ち（秒） */
export function cannonEffect(p: number) {
  return { dmg: 45 + 5 * p, length: 10 + 0.6 * p, thingDmg: 120 + 15 * p, cdSec: 240 - 12 * p };
}
/** オートリペア: 続く時間（時間）・傷の治る速さの倍率・待ち（時間） */
export function autorepairEffect(p: number) {
  return { hours: 4 + 0.4 * p, heal: 3 + 0.4 * p, cdHours: 8 - 0.4 * p };
}
/** セルフヒール: 治す量・血・待ち（秒） */
export function selfhealEffect(p: number) {
  return { amount: 20 + 3 * p, blood: 0.1 + 0.02 * p, cdSec: 30 - 1.5 * p };
}
/** セイントガード: シールドの量・続く秒数・射程・待ち（秒） */
export function saintguardEffect(p: number) {
  return { shield: 30 + 6 * p, secs: 15 + 1.5 * p, range: 6 + 0.4 * p, cdSec: 25 - 1.2 * p };
}
/** ノックアウェイ: 範囲（半径）・飛ばす距離・ダメージ・ぶつかったときの追加・よろめく秒数・待ち（秒） */
export function knockEffect(p: number) {
  return { radius: p >= 8 ? 3 : 2, push: 2 + Math.floor(p / 4), dmg: 8 + p, wallDmg: 12 + 1.5 * p, staggerSec: 2 + 0.2 * p, cdSec: 20 - p };
}
/** パリィ: マナ回復の減り・近接（動物も）をはじく確率（射撃はその半分） */
export function parryEffect(p: number) {
  return { regenCut: 0.25, chance: 0.2 + 0.025 * p };
}
/** ホーリーチャージ: 射程・爆発の範囲（半径）・ダメージ・待ち（秒） */
export function holyEffect(p: number) {
  return { range: 6 + 0.4 * p, radius: p >= 6 ? 2 : 1, dmg: 30 + 4 * p, cdSec: 40 - 2 * p };
}
/** シャドウワープ: 射程・待ち（秒） */
export function shadowwarpEffect(p: number) {
  return { range: 6 + 0.5 * p, cdSec: 20 - p };
}
/** シャドウスラッシュ: ダメージ・直線の長さ・待ち（秒） */
export function shadowslashEffect(p: number) {
  return { dmg: 18 + 1.8 * p, length: 5 + 0.3 * p, cdSec: 6 - 0.25 * p };
}
/** シェイドスワンプ: 範囲（半径）・続く秒数・移動の倍率・射撃の命中の倍率・射程・待ち（秒） */
export function swampEffect(p: number) {
  return { radius: 1 + Math.floor(p / 4), secs: 30 + 3 * p, mult: 0.55 - 0.025 * p, acc: 0.5, range: 8 + 0.4 * p, cdSec: 90 - 4 * p };
}
/** ヒドゥンハンド: 範囲（半径）・気絶の秒数・射程・待ち（秒） */
export function handEffect(p: number) {
  return { radius: p >= 5 ? 2 : 1, stunSec: 3 + 0.3 * p, range: 6 + 0.3 * p, cdSec: 45 - 2 * p };
}
/** アサシンスラスト: 射程・一撃の倍率（近接の与ダメに対して）・即死の確率・待ち（秒） */
export function assassinEffect(p: number) {
  return { range: 1.5, mult: 2 + 0.15 * p, kill: 0.05 + 0.01 * p, cdSec: 30 - 1.5 * p };
}
/** ライトスキップ: 射程・待ち（秒） */
export function skipEffect(p: number) {
  return { range: 10 + 0.8 * p, cdSec: 20 - p };
}
/** フラッシュエッジ: 射程・連撃の数・1撃の倍率（近接の与ダメに対して）・待ち（秒） */
export function flashEffect(p: number) {
  return { range: 1.5, hits: 3 + Math.floor(p / 3), mult: 0.6 + 0.03 * p, cdSec: 20 - p };
}
/** ルミナスブレイク: 範囲（半径）・ダメージ・ひるむ秒数・待ち（秒） */
export function luminousEffect(p: number) {
  return { radius: p >= 6 ? 3 : 2, dmg: 12 + 1.5 * p, stunSec: 1.5 + 0.15 * p, cdSec: 40 - 2 * p };
}
/** レイスラスト: 本数・扇の間隔（ラジアン）・長さ・ダメージ・待ち（秒） */
export function rayEffect(p: number) {
  return { rays: 3 + Math.floor(p / 4), spread: 0.35, length: 5 + 0.4 * p, dmg: 14 + 1.4 * p, cdSec: 12 - 0.5 * p };
}
/** ライトポゼッション: 続く秒数・移動の増え・攻撃の間隔の倍率・待ち（秒） */
export function possessEffect(p: number) {
  return { secs: 30 + 3 * p, move: 0.4 + 0.03 * p, cd: 0.7 - 0.02 * p, cdSec: 120 - 6 * p };
}
/** 閃刀鬼の魔法 */
export const BLADE_SPELLS = ['lightskip', 'flashedge', 'luminous', 'raythrust', 'possess'];
/** リターン: 待ち（秒） */
export function returnEffect(p: number) {
  return { cdSec: 120 - 6 * p };
}
/** リターンの射程（距離無制限） */
export const RETURN_RANGE = 9999;
/** アイスフレア: 範囲（半径）・凍傷・燃える秒数・燃えている間の毎秒のやけど・射程・待ち（秒） */
export function iceflareEffect(p: number) {
  return { radius: p >= 6 ? 3 : 2, dmg: 4 + 0.5 * p, burnSec: 4 + 0.4 * p, burnDps: 1.5 + 0.15 * p, range: 7 + 0.3 * p, cdSec: 15 - 0.7 * p };
}
/** ドレインスラスト: 射程・一撃の倍率（近接の与ダメに対して）・治す割合・待ち（秒） */
export function drainEffect(p: number) {
  return { range: 1.5, mult: 1.5 + 0.1 * p, absorb: 0.5 + 0.03 * p, cdSec: 15 - 0.7 * p };
}
/** カオスポータル: 出る資材の山の数・量の倍率・射程・間隔（時間） */
export function chaosEffect(p: number) {
  return { stacks: 2 + Math.floor(p / 3), mult: 1 + 0.1 * p, range: 6 + 0.3 * p, interval: 24 - 1.2 * p };
}
/** カオスポータルから出る資材と、熟練度0のときの量の目安 */
export const CHAOS_TABLE: [string, number][] = [['wood', 40], ['stone', 40], ['iron', 15], ['manastone', 6], ['wool', 20], ['cotton', 25], ['silver', 25], ['herb', 8]];
/** メモライズ: 待ち（日） */
export function memorizeEffect(p: number) {
  return { cdDays: 10 - 0.5 * p };
}
/** 赤魔道士の魔法 */
export const RED_SPELLS = ['return', 'iceflare', 'drain', 'chaos', 'memorize'];
/** 指揮官のオーダー（アタック・ディフェンス・ワーク）に共通: 範囲（半径）・最大マナの減り */
export function orderEffect(p: number) {
  return { radius: 6 + Math.floor(p * 0.4), manaPenalty: 30 - 2 * p };
}
/** アタックオーダー: 与ダメージの増え・攻撃の間隔の減り */
export function atkOrderEffect(p: number) {
  return { dmg: 0.1 + 0.015 * p, atk: 0.1 + 0.01 * p };
}
/** ディフェンスオーダー: 受けるダメージの減り・ダウンする痛みの上乗せ */
export function defOrderEffect(p: number) {
  return { cut: 0.1 + 0.015 * p, pain: 10 + 1.5 * p };
}
/** ワークオーダー: 作業速度・移動速度の増え */
export function workOrderEffect(p: number) {
  return { work: 0.1 + 0.015 * p, move: 0.08 + 0.012 * p };
}
/** エグゾーション: 範囲（半径）・気絶の秒数・待ち（秒） */
export function exhaustionEffect(p: number) {
  return { radius: 4 + Math.floor(p * 0.4), stunSec: 3 + 0.4 * p, cdSec: 60 - 3 * p };
}
/** レスキューオーダー: 範囲（半径）・射程・間隔（時間） */
export function rescueEffect(p: number) {
  return { radius: 2 + Math.floor(p / 4), range: 6 + 0.4 * p, interval: 6 - 0.3 * p };
}
/** 指揮官のオーダー（オン/オフ。同時には1つだけ） */
export const ORDER_SPELLS = ['atkorder', 'deforder', 'workorder'];
/** 指揮官の魔法 */
export const COMMANDER_SPELLS = ['atkorder', 'deforder', 'workorder', 'exhaustion', 'rescue'];
/** 潜影兵の魔法 */
export const SHADOW_SPELLS = ['shadowwarp', 'shadowslash', 'shadeswamp', 'hiddenhand', 'assassin'];
/** 聖騎士の魔法 */
export const PALADIN_SPELLS = ['selfheal', 'saintguard', 'knockaway', 'parry', 'holycharge'];
/** 魔導重装の魔法 */
export const HEAVY_SPELLS = ['shell', 'armored', 'fortress', 'cannon', 'autorepair'];
/** 魔剣士の魔法 */
export const SWORD_SPELLS = ['imbue', 'charge', 'enhance', 'manaslash', 'overdrive'];

/** 占星術士の魔法 */
export const ASTRO_SPELLS = ['fortune', 'distortion', 'starray', 'stellar', 'meteor'];

/** 闇魔導士の魔法 */
export const NECRO_SPELLS = ['initiation', 'curse', 'necroburst', 'spellseal', 'deathless'];
/** 死体の状態ごとのアンデッドの強さ */
export const UNDEAD_STAGE_MULT = { fresh: 1, rotten: 0.8, bones: 0.6 } as const;
/**
 * イニシエーション（熟練度0→10）: max = 同時に動かせる数・range = 射程・cdSec = 待ち（秒）・
 * dmg / size = 攻撃と体の丈夫さの倍率（死体の状態の倍率をかける前）・taken = 受けるダメージの倍率・heal = 傷の治る速さの倍率
 */
export function initiationEffect(p: number) {
  return { max: 1 + Math.floor(p * 0.4), range: 5 + 0.3 * p, cdSec: 30 - 1.5 * p, dmg: 1 + 0.05 * p, size: 1 + 0.05 * p, taken: 0.9 - 0.02 * p, heal: 3 + 0.3 * p };
}
/** カース: 範囲（半径）・続く秒数・移動/攻撃/命中の下がり・射程・待ち（秒） */
export function curseEffect(p: number) {
  return { radius: p >= 6 ? 2 : 1, secs: 20 + 2 * p, move: 0.25 + 0.02 * p, dmg: 0.25 + 0.02 * p, acc: 0.15 + 0.015 * p, range: 7 + 0.3 * p, cdSec: 25 - 1.2 * p };
}
/** ネクロバースト: 範囲（半径）・ダメージ・アンデッドを使ったときの倍率・射程・待ち（秒） */
export function burstEffect(p: number) {
  return { radius: p >= 5 ? 2 : 1, dmg: 18 + 2 * p, undead: 1.5, range: 7 + 0.3 * p, cdSec: 12 - 0.6 * p };
}
/** 応急手当: 治す量・残った傷の手当ての質・射程・待ち（秒） */
export function firstaidEffect(p: number) {
  return { amount: 5 + p, tq: 0.4 + 0.03 * p, range: 3 + 0.2 * p, cdSec: 30 - 1.5 * p };
}
/** 工夫: 最大マナの減り・品質のスキル上乗せ（レベル） */
export function ingenuityEffect(p: number) {
  return { manaPenalty: 20 - p, quality: 3 + Math.floor(p / 5) };
}
/** 不屈: 構えの続く時間・耐えたあとの奮起の秒数・与ダメ/移動/作業の上がり・受けるダメージの減り・間隔（日） */
export function indomitableEffect(p: number) {
  return { hours: 3 + 0.3 * p, rallySec: 60 + 6 * p, up: 0.3 + 0.02 * p, cut: 0.2 + 0.01 * p, cdDays: 3 - 0.15 * p };
}
/** 猫の手: 作業速度の上がり・続く時間・射程・間隔（時間） */
export function catpawEffect(p: number) {
  return { work: 0.25 + 0.025 * p, hours: 6 + 0.6 * p, range: 5 + 0.3 * p, interval: 6 - 0.3 * p };
}
/** 手招き: 間隔（日） */
export function beckonEffect(p: number) {
  return { cdDays: 10 - 0.5 * p };
}
/** 福招き: 続く日数・良い出来事の重み・悪い出来事の重み・品質のスキル上乗せ・間隔（日） */
export function fukuEffect(p: number) {
  return { days: 2 + 0.2 * p, good: 1.5 + 0.1 * p, bad: 0.8 - 0.03 * p, quality: p >= 5 ? 2 : 1, cdDays: 8 - 0.3 * p };
}
/** 千客万来: 品ぞろえと銀貨の倍率・間隔（日） */
export function senkyakuEffect(p: number) {
  return { mult: 2 + 0.1 * p, cdDays: 30 - 1.5 * p };
}
/** 狐火灯: 射程・続く日数・明かりの半径・1人が灯せる数・待ち（秒） */
export function foxlampEffect(p: number) {
  return { range: 6 + 0.4 * p, days: 3 + 0.3 * p, radius: 5 + Math.floor(p / 5), max: 3 + Math.floor(p * 0.3), cdSec: 10 };
}
/** 狐火: 範囲・ダメージ・燃える秒数・毎秒のやけど・射程・待ち（秒） */
export function foxfireEffect(p: number) {
  return { radius: 1, dmg: 5 + 0.5 * p, burnSec: 4 + 0.4 * p, burnDps: 1.5 + 0.15 * p, range: 7 + 0.3 * p, cdSec: 10 - 0.5 * p };
}
/** 鬼火の輪: 続く秒数・毎秒のやけど・届く距離（マス）・待ち（秒） */
export function onibiEffect(p: number) {
  return { secs: 60 + 6 * p, dps: 3 + 0.3 * p, reach: 1.5, cdSec: 180 - 9 * p };
}
/** 狐火の雨: 範囲・ダメージ・燃える秒数・毎秒のやけど・射程・待ち（秒） */
export function foxrainEffect(p: number) {
  return { radius: p >= 6 ? 3 : 2, dmg: 10 + p, burnSec: 6 + 0.4 * p, burnDps: 2 + 0.2 * p, range: 10 + 0.4 * p, cdSec: 40 - 2 * p };
}
/** 化かし: 範囲・惑う秒数・射程・待ち（秒） */
export function bewitchEffect(p: number) {
  return { radius: p >= 6 ? 3 : 2, secs: 8 + 0.8 * p, range: 8 + 0.4 * p, cdSec: 60 - 3 * p };
}
/** 九尾の業火: 範囲・ダメージ・燃える秒数・毎秒のやけど・射程・待ち（秒） */
export function kyubiEffect(p: number) {
  return { radius: 4 + Math.floor(p / 5), dmg: 30 + 3 * p, burnSec: 8 + 0.6 * p, burnDps: 4 + 0.4 * p, range: 14 + 0.6 * p, cdSec: 600 - 30 * p };
}
/** 疾走: 続く秒数・移動の上がり・待ち（秒） */
export function sprintEffect(p: number) {
  return { secs: 20 + 2 * p, move: 0.6 + 0.04 * p, cdSec: 60 - 3 * p };
}
/** 飛びかかり: 射程・格闘の一撃に対する倍率・ひるむ秒数・待ち（秒） */
export function pounceEffect(p: number) {
  return { range: 4 + 0.2 * p, mult: 1.2 + 0.05 * p, stunSec: 2 + 0.2 * p, cdSec: 20 - p };
}
/** 遠吠え: 範囲（半径マス）・続く秒数・移動の上がり・攻撃の間隔の倍率・待ち（秒） */
export function howlEffect(p: number) {
  return { radius: 6 + 0.3 * p, secs: 30 + 3 * p, move: 0.25 + 0.015 * p, cd: 0.8 - 0.015 * p, cdSec: 180 - 9 * p };
}
/** 群れ狩り: 範囲（半径マス）・続く秒数・囲む仲間1人あたりの与ダメの上がり（3人まで）・待ち（秒） */
export function packhuntEffect(p: number) {
  return { radius: 8, secs: 45 + 4 * p, per: 0.15 + 0.01 * p, maxAllies: 3, cdSec: 240 - 12 * p };
}
/** 狼化: 続く秒数・格闘のダメージの上がり・移動の上がり・攻撃の間隔の倍率・待ち（時間） */
export function wolfformEffect(p: number) {
  return { secs: 60 + 6 * p, melee: 0.6 + 0.04 * p, move: 0.4 + 0.02 * p, cd: 0.75, cdHours: 12 - 0.6 * p };
}
/** 蓄え: 射程・範囲（半径マス）・続く日数・腐る速さの倍率・1人がかけられる数・待ち（時間） */
export function hoardEffect(p: number) {
  return { range: 6 + 0.4 * p, radius: 3 + Math.floor(p / 4), days: 3 + 0.3 * p, spoil: 0.35 - 0.015 * p, max: 2 + Math.floor(p / 4), cdHours: 6 - 0.3 * p };
}
/** 総出: 範囲（半径マス）・続く時間・ラットルの作業速度の上がり・ほかの種族の上がり・待ち（時間） */
export function allhandsEffect(p: number) {
  return { radius: 7 + 0.3 * p, hours: 3 + 0.3 * p, rat: 0.4 + 0.03 * p, other: 0.1 + 0.01 * p, cdHours: 12 - 0.6 * p };
}
/** 巣作り: 範囲（半径マス）・続く時間・建設の速さの上がり・待ち（時間） */
export function nestEffect(p: number) {
  return { radius: 7 + 0.3 * p, hours: 4 + 0.4 * p, build: 0.5 + 0.05 * p, cdHours: 12 - 0.6 * p };
}
/** 千の手: 続く日数・作業速度の上がり・運べる量の倍率・間隔（日） */
export function thousandEffect(p: number) {
  return { days: 1, work: 0.3 + 0.02 * p, carry: 1.5 + 0.05 * p, cdDays: 7 };
}
/** 潮の癒し: 治す量・血・射程・水辺の倍率・待ち（秒） */
export function tidalEffect(p: number) {
  return { amount: 8 + 0.8 * p, blood: 0.1 + 0.01 * p, range: 7 + 0.3 * p, water: 1.5, cdSec: 20 - p };
}
/** 水域化: 射程・範囲（半径マス）・続く秒数・待ち（秒） */
export function tidezoneEffect(p: number) {
  return { range: 8 + 0.4 * p, radius: 2 + Math.floor(p / 4), secs: 90 + 9 * p, cdSec: 120 - 6 * p };
}
/** 渦潮: 射程・範囲・ダメージ・鈍る秒数・待ち（秒） */
export function whirlpoolEffect(p: number) {
  return { range: 9 + 0.4 * p, radius: 2 + Math.floor(p / 5), dmg: 4 + 0.4 * p, slowSec: 6 + 0.6 * p, cdSec: 45 - 2 * p };
}
/** 慈雨: 射程・範囲・続く秒数・毎秒の回復・待ち（秒） */
export function jiuEffect(p: number) {
  return { range: 8 + 0.4 * p, radius: 2 + Math.floor(p / 4), secs: 30 + 3 * p, perSec: 0.4 + 0.04 * p, cdSec: 180 - 9 * p };
}
/** 大海嘯: 射程・範囲・ダメージ・流す距離・ひるむ秒数・待ち（時間） */
export function tsunamiEffect(p: number) {
  return { range: 12 + 0.5 * p, radius: 3 + Math.floor(p / 4), dmg: 20 + 2 * p, push: 3, stunSec: 2 + 0.2 * p, cdHours: 8 - 0.4 * p };
}
/** 使い魔: 明かりの半径・呼び直せない時間（倒されたとき）・間隔（時間） */
export function familiarEffect(p: number) {
  return { light: 3 + Math.floor(p / 4), recallHours: 12 - 0.6 * p, cdHours: 1 };
}
/** 魔弾: ダメージ・射程・待ち（秒） */
export function demonboltEffect(p: number) {
  return { dmg: 12 + 1.2 * p, range: 10 + 0.4 * p, cdSec: 6 - 0.3 * p };
}
/** 隷属の刻印: 射程・かけられる体力（以下）・待ち（時間） */
export function enslaveEffect(p: number) {
  return { range: 5 + 0.3 * p, hp: 50 + 2 * p, cdHours: 4 - 0.2 * p };
}
/** 魔炎: 射程・範囲・ダメージ・待ち（秒） */
export function demonfireEffect(p: number) {
  return { range: 10 + 0.4 * p, radius: p >= 6 ? 2 : 1, dmg: 15 + 1.5 * p, cdSec: 30 - 1.5 * p };
}
/** 魔王の威光: 続く秒数・与ダメの倍率・受けるダメージの倍率・移動の倍率・間隔（時間） */
export function overlordEffect(p: number) {
  return { secs: 60 + 6 * p, dmg: 1.5 + 0.05 * p, taken: 0.7 - 0.02 * p, move: 1.2, cdHours: 12 - 0.6 * p };
}
/** 芽吹き: 射程・範囲（半径マス）・続く日数・育つ速さの倍率・1人がかけられる数・待ち（時間） */
export function sproutEffect(p: number) {
  return { range: 7 + 0.4 * p, radius: 2 + Math.floor(p / 4), days: 3 + 0.2 * p, mult: 2 + 0.1 * p, max: 2 + Math.floor(p / 4), cdHours: 12 - 0.6 * p };
}
/** 森の癒し: 射程・範囲・続く時間・毎秒の回復・森の中の倍率・待ち（時間） */
export function foresthealEffect(p: number) {
  return { range: 8 + 0.4 * p, radius: 2 + Math.floor(p / 4), hours: 3 + 0.3 * p, perSec: 0.2 + 0.02 * p, forest: 1.5, cdHours: 4 - 0.2 * p };
}
/** 大地の形: 射程・範囲・待ち（時間） */
export function earthshapeEffect(p: number) {
  return { range: 6 + 0.3 * p, radius: 2 + Math.floor(p / 3), cdHours: 6 - 0.3 * p };
}
/** 恵みの祝福: 範囲・続く時間・品質（製作スキル+相当）・待ち（時間） */
export function blessingEffect(p: number) {
  return { radius: 6 + 0.3 * p, hours: 6 + 0.6 * p, quality: 3 + Math.floor(p / 3), cdHours: 24 - 1.2 * p };
}
/** 世界樹の苗: 射程・大樹まで育つ日数（ユーザー決定: 数年。3年→2年）・範囲（苗→大樹）・植物の育ちの倍率・傷の治りの倍率（大樹のとき）・植え直せるまで（日） */
export function worldtreeEffect(p: number) {
  return { range: 5 + 0.3 * p, growDays: (3 - 0.1 * p) * DAYS_PER_YEAR, radius: [4, 12] as [number, number], grow: 1.6 + 0.04 * p, heal: 1.4 + 0.03 * p, cdDays: 10 - 0.5 * p };
}
/** テイルアタック: 範囲（半径マス）・ダメージ・吹き飛ばす距離・ひるむ秒数・待ち（秒） */
export function tailattackEffect(p: number) {
  return { radius: p >= 6 ? 2 : 1, dmg: 10 + p, push: 2, stunSec: 1 + 0.1 * p, cdSec: 20 - p };
}
/** 飛翔: 飛べる距離・待ち（秒） */
export function flightEffect(p: number) {
  return { range: 8 + 0.5 * p, cdSec: 60 - 3 * p };
}
/** 竜の息吹: 長さ（マス）・扇の半分の角度（度）・ダメージ・燃える秒数と毎秒のやけど・地面に燃え移る確率・待ち（秒） */
export function breathEffect(p: number) {
  return { length: 5 + Math.floor(0.3 * p), angle: 35, dmg: 14 + 1.4 * p, burnSec: 4 + 0.4 * p, burnDps: 1 + 0.1 * p, ignite: 0.35, cdSec: 40 - 2 * p };
}
/** 竜鱗: 続く秒数・受けるダメージの倍率・待ち（秒） */
export function dragonscaleEffect(p: number) {
  return { secs: 60 + 6 * p, taken: 0.5 - 0.02 * p, cdSec: 300 - 15 * p };
}
/** 天墜: 射程・範囲（半径マス）・ダメージ・ひるむ秒数・間隔（時間） */
export function skyfallEffect(p: number) {
  return { range: 10 + 0.5 * p, radius: 2 + Math.floor(p / 4), dmg: 40 + 4 * p, stunSec: 2 + 0.2 * p, cdHours: 24 - 1.2 * p };
}
/** 月光の眼: 遠距離武器の命中の倍率・射程の上乗せ（マス）・最大マナの減り */
export function moonEyeEffect(p: number) {
  return { acc: 1.15 + 0.015 * p, range: 1 + Math.floor(p / 4), manaPenalty: 15 - 0.7 * p };
}
/** 跳躍: 跳べる距離・待ち（秒） */
export function hopEffect(p: number) {
  return { range: 5 + 0.3 * p, cdSec: 30 - 1.5 * p };
}
/** 思考加速: 続く秒数・作業速度の上がり・遠距離攻撃の間隔の倍率・待ち（秒） */
export function thinkEffect(p: number) {
  return { secs: 120 + 12 * p, work: 0.2 + 0.02 * p, cd: 0.8 - 0.01 * p, cdSec: 300 - 15 * p };
}
/** 月影の矢: 長さ（マス）・ダメージ・待ち（秒） */
export function moonArrowEffect(p: number) {
  return { length: 15 + p, dmg: 20 + 2 * p, cdSec: 20 - p };
}
/** 望月: 新月のときの続く秒数（満月で×2）・命中の下限・攻撃の間隔の倍率・待ち（時間） */
export function mochizukiEffect(p: number) {
  return { secs: 60 + 6 * p, acc: 0.95, cd: 0.5, cdHours: 24 - 1.2 * p };
}
/** スペルシール: 続く秒数・射程・待ち（秒） */
export function sealEffect(p: number) {
  return { secs: 15 + 2 * p, range: 7 + 0.3 * p, cdSec: 40 - 2 * p };
}
/** デスレスナイト: 続く秒数・受けるダメージの減り・傷の治る速さの倍率・待ち（秒） */
export function deathlessEffect(p: number) {
  return { secs: 20 + 2 * p, cut: 0.4 + 0.03 * p, heal: 30 + 5 * p, cdSec: 180 - 9 * p };
}
/** ドラゴンの炎の息: 届く距離・間隔（tick）・範囲（半径） */
export const BREATH_RANGE = 5;
export const BREATH_RADIUS = 1;
export const breathCooldown = (p: number) => Math.round((5 - 0.2 * p) * TICKS_PER_SEC);
/** 鈍足のあいだの移動速度 */
export const SLOW_MULT = 0.6;

/** 射程（マス。自分にかける魔法は 0） */
export function spellRange(key: string, p: number): number {
  switch (key) {
    case 'bullet': return bulletEffect(p).range;
    case 'blink': return blinkEffect(p).range;
    case 'ignite': return igniteEffect(p).range;
    case 'freeze': return freezeEffect(p).range;
    case 'lightning': return lightningEffect(p).range;
    case 'chain': return chainEffect(p).range;
    case 'prism': return prismEffect(p).length;
    case 'heal': return healEffect(p).range;
    case 'firstaid': return firstaidEffect(p).range;
    case 'catpaw': return catpawEffect(p).range;
    case 'medify': return medifyEffect(p).range;
    case 'healcircle': return circleEffect(p).range;
    case 'regen': return regenEffect(p).range;
    case 'bumpsand': return bumpEffect(p).range;
    case 'growup': return growEffect(p).range;
    case 'improve': return improveEffect(p).range;
    case 'gravity': return gravityEffect(p).range;
    case 'power': case 'guard': case 'quick': return auraEffect(p).range;
    case 'restless': return restlessEffect(p).range;
    case 'invincible': return invincibleEffect(p).range;
    case 'summon': return pullEffect(p).range;
    case 'initiation': return initiationEffect(p).range;
    case 'resurrect': return resurrectEffect(p).range;
    case 'airwall': return airwallEffect(p).range;
    case 'warp': return warpEffect(p).range;
    case 'stop': return stopEffect(p).range;
    case 'accel': return accelEffect(p).range;
    case 'timeleap': return leapEffect(p).range;
    case 'curse': return curseEffect(p).range;
    case 'necroburst': return burstEffect(p).range;
    case 'spellseal': return sealEffect(p).range;
    case 'bind': return bindEffect(p).range;
    case 'explosion': return explosionEffect(p).range;
    case 'fortune': return fortuneEffect(p).range;
    case 'charge': return chargeEffect(p).range;
    case 'manaslash': return slashEffect(p).length;
    case 'fortress': return fortressEffect(p).range;
    case 'cannon': return cannonEffect(p).length;
    case 'saintguard': return saintguardEffect(p).range;
    case 'holycharge': return holyEffect(p).range;
    case 'shadowwarp': return shadowwarpEffect(p).range;
    case 'shadowslash': return shadowslashEffect(p).length;
    case 'shadeswamp': return swampEffect(p).range;
    case 'hiddenhand': return handEffect(p).range;
    case 'assassin': return assassinEffect(p).range;
    case 'rescue': return rescueEffect(p).range;
    case 'return': return RETURN_RANGE;
    case 'lightskip': return skipEffect(p).range;
    case 'flashedge': return flashEffect(p).range;
    case 'raythrust': return rayEffect(p).length;
    case 'iceflare': return iceflareEffect(p).range;
    case 'foxlamp': return foxlampEffect(p).range;
    case 'hoard': return hoardEffect(p).range;
    case 'tidal': return tidalEffect(p).range;
    case 'sprout': return sproutEffect(p).range;
    case 'flight': return flightEffect(p).range;
    case 'dragonbreath': return breathEffect(p).length;
    case 'skyfall': return skyfallEffect(p).range;
    case 'forestheal': return foresthealEffect(p).range;
    case 'earthshape': return earthshapeEffect(p).range;
    case 'worldtree': return worldtreeEffect(p).range;
    case 'demonbolt': return demonboltEffect(p).range;
    case 'enslave': return enslaveEffect(p).range;
    case 'demonfire': return demonfireEffect(p).range;
    case 'tidezone': return tidezoneEffect(p).range;
    case 'whirlpool': return whirlpoolEffect(p).range;
    case 'jiu': return jiuEffect(p).range;
    case 'tsunami': return tsunamiEffect(p).range;
    case 'hop': return hopEffect(p).range;
    case 'pounce': return pounceEffect(p).range;
    case 'moonArrow': return moonArrowEffect(p).length;
    case 'foxfire': return foxfireEffect(p).range;
    case 'foxrain': return foxrainEffect(p).range;
    case 'bewitch': return bewitchEffect(p).range;
    case 'kyubi': return kyubiEffect(p).range;
    case 'drain': return drainEffect(p).range;
    case 'chaos': return chaosEffect(p).range;
    case 'starray': return starrayEffect(p).range;
    case 'stellar': return stellarEffect(p).range;
    case 'meteor': return meteorEffect(p).range;
  }
  if (SUMMON_SPELLS[key]) return summonEffect(SUMMON_SPELLS[key], p).range;
  return 0;
}
/** 範囲の半径（場所を指定する魔法。ないなら 0） */
export function spellRadius(key: string, p: number): number {
  switch (key) {
    case 'ignite': return igniteEffect(p).radius;
    case 'freeze': return freezeEffect(p).radius;
    case 'healcircle': return circleEffect(p).radius;
    case 'growup': return growEffect(p).radius;
    case 'hoard': return hoardEffect(p).radius;
    case 'tidezone': return tidezoneEffect(p).radius;
    case 'sprout': return sproutEffect(p).radius;
    case 'skyfall': return skyfallEffect(p).radius;
    case 'forestheal': return foresthealEffect(p).radius;
    case 'earthshape': return earthshapeEffect(p).radius;
    case 'demonfire': return demonfireEffect(p).radius;
    case 'whirlpool': return whirlpoolEffect(p).radius;
    case 'jiu': return jiuEffect(p).radius;
    case 'tsunami': return tsunamiEffect(p).radius;
    case 'improve': return improveEffect(p).radius;
    case 'gravity': return gravityEffect(p).radius;
    case 'power': case 'guard': case 'quick': return auraEffect(p).radius;
    case 'summon': return pullEffect(p).radius;
    case 'curse': return curseEffect(p).radius;
    case 'holycharge': return holyEffect(p).radius;
    case 'shadeswamp': return swampEffect(p).radius;
    case 'hiddenhand': return handEffect(p).radius;
    case 'rescue': return rescueEffect(p).radius;
    case 'iceflare': return iceflareEffect(p).radius;
    case 'foxfire': return foxfireEffect(p).radius;
    case 'foxrain': return foxrainEffect(p).radius;
    case 'bewitch': return bewitchEffect(p).radius;
    case 'kyubi': return kyubiEffect(p).radius;
    case 'warp': return warpEffect(p).radius;
    case 'stop': return stopEffect(p).radius;
    case 'accel': return accelEffect(p).radius;
    case 'timeleap': return leapEffect(p).radius;
    case 'necroburst': return burstEffect(p).radius;
    case 'bind': return bindEffect(p).radius;
    case 'explosion': return explosionEffect(p).radius;
    case 'starray': return starrayEffect(p).radius;
    case 'meteor': return meteorEffect(p).radius;
  }
  return 0;
}

/** 使ったあとの待ち時間（tick）。超集中の短縮は含まない。toggle は 0 */
export function spellCooldownTicks(key: string, p: number): number {
  const H = 2500, S = TICKS_PER_SEC;
  switch (key) {
    case 'focus': return focusEffect(p).interval * H;
    case 'clean': return cleanEffect(p).interval * H;
    case 'blink': return blinkEffect(p).interval * H;
    case 'hyper': return hyperEffect(p).interval * H;
    case 'bullet': return bulletEffect(p).cdSec * S;
    case 'ignite': return igniteEffect(p).cdSec * S;
    case 'freeze': return freezeEffect(p).cdSec * S;
    case 'lightning': return lightningEffect(p).cdSec * S;
    case 'chain': return chainEffect(p).cdSec * S;
    case 'prism': return prismEffect(p).cdSec * S;
    case 'heal': return healEffect(p).cdSec * S;
    case 'firstaid': return firstaidEffect(p).cdSec * S;
    case 'indomitable': return indomitableEffect(p).cdDays * H * 24;
    case 'catpaw': return catpawEffect(p).interval * H;
    case 'beckon': return beckonEffect(p).cdDays * H * 24;
    case 'fukumaneki': return fukuEffect(p).cdDays * H * 24;
    case 'senkyaku': return senkyakuEffect(p).cdDays * H * 24;
    case 'hoard': return hoardEffect(p).cdHours * H;
    case 'tidal': return tidalEffect(p).cdSec * S;
    case 'sprout': return sproutEffect(p).cdHours * H;
    case 'tailattack': return tailattackEffect(p).cdSec * S;
    case 'flight': return flightEffect(p).cdSec * S;
    case 'dragonbreath': return breathEffect(p).cdSec * S;
    case 'dragonscale': return dragonscaleEffect(p).cdSec * S;
    case 'skyfall': return skyfallEffect(p).cdHours * H;
    case 'forestheal': return foresthealEffect(p).cdHours * H;
    case 'earthshape': return earthshapeEffect(p).cdHours * H;
    case 'blessing': return blessingEffect(p).cdHours * H;
    case 'worldtree': return worldtreeEffect(p).cdDays * H * 24;
    case 'familiar': return familiarEffect(p).cdHours * H;
    case 'demonbolt': return demonboltEffect(p).cdSec * S;
    case 'enslave': return enslaveEffect(p).cdHours * H;
    case 'demonfire': return demonfireEffect(p).cdSec * S;
    case 'overlord': return overlordEffect(p).cdHours * H;
    case 'tidezone': return tidezoneEffect(p).cdSec * S;
    case 'whirlpool': return whirlpoolEffect(p).cdSec * S;
    case 'jiu': return jiuEffect(p).cdSec * S;
    case 'tsunami': return tsunamiEffect(p).cdHours * H;
    case 'allhands': return allhandsEffect(p).cdHours * H;
    case 'nest': return nestEffect(p).cdHours * H;
    case 'thousand': return thousandEffect(p).cdDays * H * 24;
    case 'medify': return medifyEffect(p).interval * H;
    case 'healcircle': return circleEffect(p).cdSec * S;
    case 'regen': return regenEffect(p).interval * H;
    case 'bumpsand': return bumpEffect(p).cdSec * S;
    case 'growup': return growEffect(p).interval * H;
    case 'improve': return improveEffect(p).interval * H;
    case 'gravity': return gravityEffect(p).cdSec * S;
    case 'power': case 'guard': case 'quick': return auraEffect(p).interval * H;
    case 'restless': return restlessEffect(p).interval * H;
    case 'invincible': return invincibleEffect(p).interval * H;
    case 'summon': return pullEffect(p).cdSec * S;
    case 'initiation': return initiationEffect(p).cdSec * S;
    case 'resurrect': return resurrectEffect(p).interval * H;
    case 'airwall': return airwallEffect(p).cdSec * S;
    case 'warp': return warpEffect(p).cdSec * S;
    case 'stop': return stopEffect(p).cdSec * S;
    case 'accel': return accelEffect(p).interval * H;
    case 'timeleap': return leapEffect(p).interval * H;
    case 'curse': return curseEffect(p).cdSec * S;
    case 'necroburst': return burstEffect(p).cdSec * S;
    case 'spellseal': return sealEffect(p).cdSec * S;
    case 'deathless': return deathlessEffect(p).cdSec * S;
    case 'whisper': return whisperEffect(p).cdSec * S;
    case 'pray': return prayEffect(p).cdSec * S;
    case 'chant': return chantEffect(p).cdSec * S;
    case 'bind': return bindEffect(p).cdSec * S;
    case 'explosion': return explosionEffect(p).cdSec * S;
    case 'fortune': return fortuneEffect(p).interval * H;
    case 'charge': return chargeEffect(p).cdSec * S;
    case 'enhance': return enhanceEffect(p).cdSec * S;
    case 'manaslash': return slashEffect(p).cdSec * S;
    case 'shell': return shellEffect(p).cdSec * S;
    case 'fortress': return fortressEffect(p).cdSec * S;
    case 'cannon': return cannonEffect(p).cdSec * S;
    case 'autorepair': return autorepairEffect(p).cdHours * H;
    case 'selfheal': return selfhealEffect(p).cdSec * S;
    case 'saintguard': return saintguardEffect(p).cdSec * S;
    case 'knockaway': return knockEffect(p).cdSec * S;
    case 'holycharge': return holyEffect(p).cdSec * S;
    case 'shadowwarp': return shadowwarpEffect(p).cdSec * S;
    case 'shadowslash': return shadowslashEffect(p).cdSec * S;
    case 'shadeswamp': return swampEffect(p).cdSec * S;
    case 'hiddenhand': return handEffect(p).cdSec * S;
    case 'assassin': return assassinEffect(p).cdSec * S;
    case 'exhaustion': return exhaustionEffect(p).cdSec * S;
    case 'rescue': return rescueEffect(p).interval * H;
    case 'return': return returnEffect(p).cdSec * S;
    case 'lightskip': return skipEffect(p).cdSec * S;
    case 'flashedge': return flashEffect(p).cdSec * S;
    case 'luminous': return luminousEffect(p).cdSec * S;
    case 'raythrust': return rayEffect(p).cdSec * S;
    case 'possess': return possessEffect(p).cdSec * S;
    case 'iceflare': return iceflareEffect(p).cdSec * S;
    case 'foxlamp': return foxlampEffect(p).cdSec * S;
    case 'hop': return hopEffect(p).cdSec * S;
    case 'sprint': return sprintEffect(p).cdSec * S;
    case 'pounce': return pounceEffect(p).cdSec * S;
    case 'howl': return howlEffect(p).cdSec * S;
    case 'packhunt': return packhuntEffect(p).cdSec * S;
    case 'wolfform': return wolfformEffect(p).cdHours * H;
    case 'thinkAccel': return thinkEffect(p).cdSec * S;
    case 'moonArrow': return moonArrowEffect(p).cdSec * S;
    case 'mochizuki': return mochizukiEffect(p).cdHours * H;
    case 'foxfire': return foxfireEffect(p).cdSec * S;
    case 'onibi': return onibiEffect(p).cdSec * S;
    case 'foxrain': return foxrainEffect(p).cdSec * S;
    case 'bewitch': return bewitchEffect(p).cdSec * S;
    case 'kyubi': return kyubiEffect(p).cdSec * S;
    case 'drain': return drainEffect(p).cdSec * S;
    case 'chaos': return chaosEffect(p).interval * H;
    case 'memorize': return memorizeEffect(p).cdDays * 24 * H;
    case 'distortion': return distortionEffect(p).cdDays * 24 * H;
    case 'starray': return starrayEffect(p).cdSec * S;
    case 'stellar': return stellarEffect(p).cdSec * S;
    case 'meteor': return meteorEffect(p).cdSec * S;
  }
  if (SUMMON_SPELLS[key]) return summonEffect(SUMMON_SPELLS[key], p).cd;
  return 0;
}
/** 詠唱の tick */
export function castTicks(key: string, p: number): number {
  return Math.round(SPELL_BY_KEY[key].castSec * TICKS_PER_SEC * (1 - 0.03 * p));
}

const H_TICKS = 2500;
const fmtH = (h: number) => {
  const hh = Math.floor(h), m = Math.round((h - hh) * 60);
  return hh ? `${hh}時間${m ? `${m}分` : ''}` : `${m}分`;
};
const r1 = (v: number) => (Math.round(v * 10) / 10).toString();
const area = (r: number) => `${r * 2 + 1}×${r * 2 + 1}`;

/** 熟練度の説明（UI用） */
export function spellEffectText(key: string, p: number): string {
  const cast = `詠唱${r1(castTicks(key, p) / TICKS_PER_SEC)}秒`;
  switch (key) {
    case 'focus': {
      const e = focusEffect(p);
      return `${e.hours}時間、マナ回復+${e.bonus.toFixed(3).replace(/0$/, '')}/分（間隔${e.interval}時間・${cast}）`;
    }
    case 'boost': {
      const e = boostEffect(p);
      return `最大マナ−${e.manaPenalty}・受けるダメージ−${Math.round(e.guard * 100)}%・近接+${Math.round(e.melee * 100)}%・運搬+${e.carry}kg・移動+${Math.round(e.move * 100)}%（${cast}）`;
    }
    case 'clean': {
      const e = cleanEffect(p);
      return `${area(e.radius)}マスの汚れを落とす（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'bullet': {
      const e = bulletEffect(p);
      return `ダメージ${r1(e.dmg)}・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'blink': {
      const e = blinkEffect(p);
      return `${r1(e.range)}マスまで（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'hyper': {
      const e = hyperEffect(p);
      return `${fmtH(e.hours)}、ほかの魔法の待ち時間−${Math.round(e.cut * 100)}%（間隔${e.interval}時間・${cast}）`;
    }
    case 'ignite': {
      const e = igniteEffect(p);
      return `${area(e.radius)}に着火・やけど${r1(e.dmg)}・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'freeze': {
      const e = freezeEffect(p);
      return `${area(e.radius)}に積雪・凍傷${r1(e.dmg)}・鈍足${r1(e.slowSec)}秒・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'lightning': {
      const e = lightningEffect(p);
      return `やけど${r1(e.dmg)}・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'chain': {
      const e = chainEffect(p);
      return `やけど${r1(e.dmg)}・${e.jumps}回まで飛び移る（${e.hop}マス）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'prism': {
      const e = prismEffect(p);
      return `直線${r1(e.length)}マスに${r1(e.dmg)}（防具無視・待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'heal': {
      const e = healEffect(p);
      return `傷を${r1(e.amount)}治す・血+${Math.round(e.blood * 100)}%・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'medify': {
      const e = medifyEffect(p);
      return `${e.cure >= 1 ? '食中毒をすぐ治す' : `食中毒の残りを−${Math.round(e.cure * 100)}%`}・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'healcircle': {
      const e = circleEffect(p);
      return `${area(e.radius)}に${e.secs}秒、毎秒${r1(e.perSec)}治す・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'regen': {
      const e = regenEffect(p);
      return `${fmtH(e.hours)}、傷の治り×${r1(e.mult)}・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'bumpsand': {
      const e = bumpEffect(p);
      return `長さ${e.length}マスの土の壁（1マスにマナ${SPELL_BY_KEY.bumpsand.cost}）・${fmtH(e.hours)}で崩れる・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'growup': {
      const e = growEffect(p);
      return `${area(e.radius)}の植物の成長+${Math.round(e.amount * 100)}%・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'improve': {
      const e = improveEffect(p);
      return `${area(e.radius)}の地面を肥やす・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'gravity': {
      const e = gravityEffect(p);
      return `${area(e.radius)}に${r1(e.secs)}秒、移動×${r1(e.mult)}（全員）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'power': case 'guard': case 'quick': {
      const a = auraEffect(p);
      const what = key === 'power' ? `与ダメージ+${Math.round(powerEffect(p).dmg * 100)}%・運搬+${powerEffect(p).carry}kg`
        : key === 'guard' ? `受けるダメージ−${Math.round(guardEffect(p).cut * 100)}%`
        : `移動+${Math.round(quickEffect(p).move * 100)}%・攻撃速度+${Math.round(quickEffect(p).atk * 100)}%`;
      return `${area(a.radius)}の味方に${fmtH(a.hours)}、${what}・射程${r1(a.range)}（間隔${fmtH(a.interval)}・${cast}）`;
    }
    case 'restless': {
      const e = restlessEffect(p);
      return `${fmtH(e.hours)}、睡眠・娯楽・食事が減らない・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'invincible': {
      const e = invincibleEffect(p);
      return `${r1(e.secs)}秒間、無敵・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'summon': {
      const e = pullEffect(p);
      return `${area(e.radius)}の中の者を引き寄せる・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'summonFairy': case 'summonGolem': case 'summonDevil': case 'summonDragon': {
      const k = SUMMON_SPELLS[key];
      const e = summonEffect(k, p);
      const wait = key === 'summonFairy' ? `間隔${fmtH(e.cd / H_TICKS)}` : `待ち${r1(e.cd / TICKS_PER_SEC)}秒`;
      const extra = k === 'fairy' ? `・運搬${e.carry}kg・作業×${r1(e.work)}`
        : k === 'golem' ? `・受けるダメージ×${r1(e.taken)}・運搬${e.carry}kg・採掘×${r1(e.work)}`
        : k === 'devil' ? `・攻撃×${r1(e.dmg)}・受けるダメージ×${r1(e.taken)}`
        : `・攻撃×${r1(e.dmg)}・炎の息${r1(e.breath)}・受けるダメージ×${r1(e.taken)}`;
      return `${e.count}体・${fmtH(e.hours)}で消える${extra}・射程${r1(e.range)}（${wait}・${cast}）`;
    }
    case 'resurrect': {
      const e = resurrectEffect(p);
      return `住人の死体を生き返らせる（血${Math.round(e.blood * 100)}%）・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'airwall': {
      const e = airwallEffect(p);
      return `長さ${e.length}マスの見えない壁（1マスにマナ${SPELL_BY_KEY.airwall.cost}）・${r1(e.secs)}秒で消える・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'warp': {
      const e = warpEffect(p);
      return `${area(e.radius)}の者と物を送る・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'stop': {
      const e = stopEffect(p);
      return `${area(e.radius)}の全員を${r1(e.secs)}秒止める・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'accel': case 'timeleap': {
      const e = key === 'accel' ? accelEffect(p) : leapEffect(p);
      const extra = key === 'accel' ? '' : p >= 10 ? '・けがと死も戻す' : p >= 5 ? '・けがも戻す' : '';
      return `${area(e.radius)}の時間を${e.years}年${key === 'accel' ? '進める' : '戻す'}${extra}・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'initiation': {
      const e = initiationEffect(p);
      return `死体をアンデッドに（同時に${e.max}体まで）・攻撃×${r1(e.dmg)}・体×${r1(e.size)}・受けるダメージ×${r1(e.taken)}・傷の治り×${r1(e.heal)}・射程${r1(e.range)}（腐乱×${UNDEAD_STAGE_MULT.rotten}・白骨×${UNDEAD_STAGE_MULT.bones}。待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'curse': {
      const e = curseEffect(p);
      return `${area(e.radius)}の敵に${r1(e.secs)}秒、移動−${Math.round(e.move * 100)}%・攻撃−${Math.round(e.dmg * 100)}%・命中−${Math.round(e.acc * 100)}%・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'necroburst': {
      const e = burstEffect(p);
      return `死体かアンデッドを爆発させ${area(e.radius)}の敵に${r1(e.dmg)}（アンデッドなら×${e.undead}）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'spellseal': {
      const e = sealEffect(p);
      return `敵1人の魔法を${r1(e.secs)}秒封じる・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'deathless': {
      const e = deathlessEffect(p);
      return `${r1(e.secs)}秒間、受けるダメージ−${Math.round(e.cut * 100)}%・傷の治り×${r1(e.heal)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'whisper': {
      const e = whisperEffect(p);
      return `${r1(e.secs)}秒間、攻撃魔法のダメージ+${Math.round(e.dmg * 100)}%（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'pray': {
      const e = prayEffect(p);
      return `${r1(e.secs)}秒間、ダメージ${e.shield}ぶんを吸収するシールド（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'chant': {
      const e = chantEffect(p);
      return `${r1(e.secs)}秒間、消費マナ−${Math.round(e.cut * 100)}%（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'bind': {
      const e = bindEffect(p);
      return `${area(e.radius)}の敵を${r1(e.secs)}秒動けなくする・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'explosion': {
      const e = explosionEffect(p);
      return `マナをすべて使い${area(e.radius)}に爆発（マナ100あたり${r1(e.dmg)}）・地形も建物も吹き飛ぶ・射程${r1(e.range)}・使ったあと${r1(e.tiredHours)}時間疲れる（待ち${r1(e.cdSec / 60)}分・${cast}）`;
    }
    case 'imbue': {
      const e = imbueEffect(p);
      return `マナ回復−${Math.round(e.regenCut * 100)}%・近接攻撃の${Math.round(e.chance * 100)}%で与ダメの${Math.round(e.ratio * 100)}%の魔法の追加ダメージ（${cast}）`;
    }
    case 'charge': {
      const e = chargeEffect(p);
      return `${r1(e.range)}マス先の敵へ突進して与ダメ×${r1(e.mult)}・通り道の敵に×${r1(e.pass)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'enhance': {
      const e = enhanceEffect(p);
      return `${r1(e.secs)}秒間、近接攻撃の間隔×${r1(e.cd)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'manaslash': {
      const e = slashEffect(p);
      return `長さ${r1(e.length)}の直線の敵にダメージ${r1(e.dmg)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'overdrive': {
      const e = overdriveEffect(p);
      return `最大マナ−${r1(e.manaPenalty)}・マナ回復−${Math.round(e.regenCut * 100)}%・受けるダメージ−${Math.round(e.guard * 100)}%・近接+${Math.round(e.melee * 100)}%・運搬+${e.carry}kg・移動+${Math.round(e.move * 100)}%（身体強化に足す。${cast}）`;
    }
    case 'shell': {
      const e = shellEffect(p);
      return `${r1(e.secs)}秒間、ダメージを${e.shield}まで吸い取る殻（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'armored': {
      const e = armoredEffect(p);
      return `最大マナ−${r1(e.manaPenalty)}・受けるダメージ−${Math.round(e.cut * 100)}%（${cast}）`;
    }
    case 'fortress': {
      const e = fortressEffect(p);
      return `まわり7マスに耐久${e.hp}のマナの壁・${r1(e.secs)}秒で消える（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'cannon': {
      const e = cannonEffect(p);
      return `幅3・長さ${r1(e.length)}の直線の敵にダメージ${r1(e.dmg)}・壁や物に${e.thingDmg}（待ち${r1(e.cdSec / 60)}分・${cast}）`;
    }
    case 'autorepair': {
      const e = autorepairEffect(p);
      return `${fmtH(e.hours)}、傷の治る速さ×${r1(e.heal)}（間隔${fmtH(e.cdHours)}・${cast}）`;
    }
    case 'shadowwarp': {
      const e = shadowwarpEffect(p);
      return `射程${r1(e.range)}の誰かの背後へ移る（見えなくてよい。待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'shadowslash': {
      const e = shadowslashEffect(p);
      return `長さ${r1(e.length)}の直線の敵にダメージ${r1(e.dmg)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'shadeswamp': {
      const e = swampEffect(p);
      return `${area(e.radius)}を${r1(e.secs)}秒間影の沼に（全員の移動×${r1(e.mult)}・射撃の命中×${r1(e.acc)}・真っ暗）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'hiddenhand': {
      const e = handEffect(p);
      return `${area(e.radius)}の敵の武器を落とし、${r1(e.stunSec)}秒気絶・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'assassin': {
      const e = assassinEffect(p);
      return `となりの敵に与ダメ×${r1(e.mult)}・${Math.round(e.kill * 100)}%で即死（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'selfheal': {
      const e = selfhealEffect(p);
      return `自分の傷を${r1(e.amount)}治す・血+${Math.round(e.blood * 100)}%（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'saintguard': {
      const e = saintguardEffect(p);
      return `${r1(e.secs)}秒間、ダメージを${e.shield}まで吸い取る・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'knockaway': {
      const e = knockEffect(p);
      return `まわり${area(e.radius)}を${e.push}マス弾く・敵にダメージ${r1(e.dmg)}・ぶつかると+${r1(e.wallDmg)}と${r1(e.staggerSec)}秒よろめく（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'parry': {
      const e = parryEffect(p);
      return `マナ回復−${Math.round(e.regenCut * 100)}%・近接攻撃の${Math.round(e.chance * 100)}%・射撃の${Math.round(e.chance * 50)}%をはじく（${cast}）`;
    }
    case 'holycharge': {
      const e = holyEffect(p);
      return `${r1(e.range)}マス先へ跳び、${area(e.radius)}の敵にダメージ${r1(e.dmg)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'fortune': {
      const e = fortuneEffect(p);
      return `${fmtH(e.hours)}続く運勢（悪い結果${Math.round(e.bad * 100)}%）・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'distortion': {
      const e = distortionEffect(p);
      return `${r1(e.days)}日間、良い出来事×${r1(e.good)}・悪い出来事×${r1(e.bad)}・次の脅威を${r1(e.delayHours)}時間延ばす（間隔${r1(e.cdDays)}日・${cast}）`;
    }
    case 'starray': {
      const e = starrayEffect(p);
      return `${area(e.radius)}の敵にダメージ${r1(e.dmg)}・見えない所にも届く・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'stellar': {
      const e = stellarEffect(p);
      return `${r1(e.secs)}秒間・耐久${e.hp}の砲台（${r1(e.shotSec)}秒ごとにダメージ${r1(e.dmg)}・距離${r1(e.reach)}）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'meteor': {
      const e = meteorEffect(p);
      return `${area(e.radius)}に隕石（ダメージ${r1(e.dmg)}）・建物も押しつぶし岩山${Math.round(e.rock * 100)}%が残る・射程${r1(e.range)}（待ち${r1(e.cdSec / 60)}分・${cast}）`;
    }
    case 'atkorder': case 'deforder': case 'workorder': {
      const o = orderEffect(p);
      const what = key === 'atkorder' ? `与ダメージ+${Math.round(atkOrderEffect(p).dmg * 100)}%・攻撃速度+${Math.round(atkOrderEffect(p).atk * 100)}%`
        : key === 'deforder' ? `受けるダメージ−${Math.round(defOrderEffect(p).cut * 100)}%・ダウンする痛み+${r1(defOrderEffect(p).pain)}`
        : `作業速度+${Math.round(workOrderEffect(p).work * 100)}%・移動+${Math.round(workOrderEffect(p).move * 100)}%`;
      return `最大マナ−${r1(o.manaPenalty)}・半径${o.radius}マスの味方に${what}（${cast}）`;
    }
    case 'lightskip': {
      const e = skipEffect(p);
      return `屋根のない場所へ${r1(e.range)}マスまで飛ぶ（壁も越える。待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'flashedge': {
      const e = flashEffect(p);
      return `となりの敵に${e.hits}連撃（1撃 与ダメ×${r1(e.mult)}。待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'luminous': {
      const e = luminousEffect(p);
      return `まわり${area(e.radius)}の敵にやけど${r1(e.dmg)}・全員${r1(e.stunSec)}秒ひるむ（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'raythrust': {
      const e = rayEffect(p);
      return `${e.rays}本の光の斬撃（長さ${r1(e.length)}・ダメージ${r1(e.dmg)}。待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'possess': {
      const e = possessEffect(p);
      return `${r1(e.secs)}秒間、移動+${Math.round(e.move * 100)}%・攻撃の間隔×${r1(e.cd)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'return': {
      const e = returnEffect(p);
      return `住人か家畜のそばへ移る・距離無制限（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'iceflare': {
      const e = iceflareEffect(p);
      return `${area(e.radius)}の敵に凍傷${r1(e.dmg)}＋${r1(e.burnSec)}秒燃える（毎秒やけど${r1(e.burnDps)}）・雪が残る・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'drain': {
      const e = drainEffect(p);
      return `となりの敵に与ダメ×${r1(e.mult)}・その${Math.round(e.absorb * 100)}%ぶん自分の傷を治す（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'chaos': {
      const e = chaosEffect(p);
      return `資材が${e.stacks}山（量×${r1(e.mult)}）落ちてくる・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'memorize': {
      const e = memorizeEffect(p);
      return `覚えていない魔法をランダムに1つ覚える（間隔${r1(e.cdDays)}日・${cast}）`;
    }
    case 'exhaustion': {
      const e = exhaustionEffect(p);
      return `まわり${area(e.radius)}の敵と野生動物を${r1(e.stunSec)}秒気絶させる（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'rescue': {
      const e = rescueEffect(p);
      return `${area(e.radius)}の味方のけがを最高の質で手当て・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'firstaid': {
      const e = firstaidEffect(p);
      return `傷口をふさいで出血を止める（手当ての質${Math.round(e.tq * 100)}%）・傷を${r1(e.amount)}治す・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'ingenuity': {
      const e = ingenuityEffect(p);
      return `最大マナ−${r1(e.manaPenalty)}・作る物と建てる物の品質がスキル+${e.quality}相当（${cast}）`;
    }
    case 'indomitable': {
      const e = indomitableEffect(p);
      return `${fmtH(e.hours)}、倒れるはずの一撃を一度だけ耐える。耐えたら${r1(e.rallySec)}秒間、与ダメ・移動・作業+${Math.round(e.up * 100)}%・受けるダメージ−${Math.round(e.cut * 100)}%（間隔${r1(e.cdDays)}日・${cast}）`;
    }
    case 'catpaw': {
      const e = catpawEffect(p);
      return `住人1人の作業速度+${Math.round(e.work * 100)}%を${fmtH(e.hours)}・射程${r1(e.range)}（間隔${fmtH(e.interval)}・${cast}）`;
    }
    case 'beckon': {
      const e = beckonEffect(p);
      return `行商人を呼ぶ（間隔${r1(e.cdDays)}日・${cast}）`;
    }
    case 'fukumaneki': {
      const e = fukuEffect(p);
      return `${r1(e.days)}日間、良い出来事×${r1(e.good)}・悪い出来事×${r1(e.bad)}・作る物と建てる物の品質がスキル+${e.quality}相当（間隔${r1(e.cdDays)}日・${cast}）`;
    }
    case 'moonEye': {
      const e = moonEyeEffect(p);
      return `オンのあいだ遠距離武器の命中+${Math.round((e.acc - 1) * 100)}%・射程+${e.range}、最大マナ−${r1(e.manaPenalty)}`;
    }
    case 'sprint': {
      const e = sprintEffect(p);
      return `${r1(e.secs)}秒のあいだ移動+${Math.round(e.move * 100)}%（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'pounce': {
      const e = pounceEffect(p);
      return `${r1(e.range)}マス以内の敵のとなりへ跳びかかり、格闘の一撃×${r1(e.mult)}・${r1(e.stunSec)}秒ひるませる（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'howl': {
      const e = howlEffect(p);
      return `半径${r1(e.radius)}の仲間に${r1(e.secs)}秒、移動+${Math.round(e.move * 100)}%・攻撃の間隔×${r1(e.cd)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'packhunt': {
      const e = packhuntEffect(p);
      return `半径${e.radius}の仲間に${r1(e.secs)}秒、敵を囲むほかの仲間1人ごとに与ダメ+${Math.round(e.per * 100)}%（${e.maxAllies}人まで）（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'wolfform': {
      const e = wolfformEffect(p);
      return `${r1(e.secs)}秒のあいだ格闘のダメージ+${Math.round(e.melee * 100)}%・移動+${Math.round(e.move * 100)}%・攻撃の間隔×${e.cd}（間隔${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'hop': {
      const e = hopEffect(p);
      return `見えている${r1(e.range)}マス以内の場所へ跳ぶ（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'thinkAccel': {
      const e = thinkEffect(p);
      return `${r1(e.secs)}秒のあいだ作業+${Math.round(e.work * 100)}%・遠距離攻撃の間隔×${r1(e.cd)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'moonArrow': {
      const e = moonArrowEffect(p);
      return `${e.length}マスの直線上の敵すべてに防具を無視する${r1(e.dmg)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'mochizuki': {
      const e = mochizukiEffect(p);
      return `${r1(e.secs)}〜${r1(e.secs * 2)}秒（月が満ちているほど長い）、遠距離武器の命中${Math.round(e.acc * 100)}%以上・攻撃の間隔×${e.cd}（間隔${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'foxlamp': {
      const e = foxlampEffect(p);
      return `半径${e.radius}の青い明かりを${r1(e.days)}日灯す・${e.max}個まで・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'foxfire': {
      const e = foxfireEffect(p);
      return `${area(e.radius)}の敵にやけど${r1(e.dmg)}＋${r1(e.burnSec)}秒燃える（毎秒${r1(e.burnDps)}）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'onibi': {
      const e = onibiEffect(p);
      return `${r1(e.secs)}秒のあいだ、となりの敵に毎秒やけど${r1(e.dps)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'foxrain': {
      const e = foxrainEffect(p);
      return `${area(e.radius)}の敵にやけど${r1(e.dmg)}＋${r1(e.burnSec)}秒燃える（毎秒${r1(e.burnDps)}）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'bewitch': {
      const e = bewitchEffect(p);
      return `${area(e.radius)}の敵が${r1(e.secs)}秒のあいだ攻撃せずうろうろする・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'kyubi': {
      const e = kyubiEffect(p);
      return `${area(e.radius)}の敵にやけど${r1(e.dmg)}＋${r1(e.burnSec)}秒燃える（毎秒${r1(e.burnDps)}）・射程${r1(e.range)}（待ち${r1(e.cdSec / 60)}分・${cast}）`;
    }
    case 'familiar': {
      const e = familiarEffect(p);
      return `使い魔を呼ぶ（半径${e.light}を照らし、運搬を手伝う）。倒されたら${r1(e.recallHours)}時間は呼び直せない（${cast}）`;
    }
    case 'demonbolt': {
      const e = demonboltEffect(p);
      return `敵1体に${r1(e.dmg)}・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'enslave': {
      const e = enslaveEffect(p);
      return `体力${Math.round(e.hp)}%以下の襲撃の魔物を使役する・射程${r1(e.range)}（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'demonfire': {
      const e = demonfireEffect(p);
      return `${area(e.radius)}の敵にやけど${r1(e.dmg)}・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'overlord': {
      const e = overlordEffect(p);
      return `${r1(e.secs)}秒のあいだ自分と使い魔・使役した魔物の与ダメ×${r1(e.dmg)}・受けるダメージ×${r1(e.taken)}・移動×${e.move}（間隔${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'tailattack': {
      const e = tailattackEffect(p);
      return `まわり${area(e.radius)}の敵に${r1(e.dmg)}、${e.push}マス吹き飛ばして${r1(e.stunSec)}秒ひるませる（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'flight': {
      const e = flightEffect(p);
      return `${r1(e.range)}マス先まで、壁や水を越えて飛ぶ（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'dragonbreath': {
      const e = breathEffect(p);
      return `前方${e.length}マスの扇形の敵にやけど${r1(e.dmg)}＋${r1(e.burnSec)}秒燃える（毎秒${r1(e.burnDps)}）。草木に燃え移ることがある（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'dragonscale': {
      const e = dragonscaleEffect(p);
      return `${r1(e.secs)}秒のあいだ受けるダメージ×${r1(e.taken)}（待ち${r1(e.cdSec / 60)}分・${cast}）`;
    }
    case 'skyfall': {
      const e = skyfallEffect(p);
      return `${area(e.radius)}の敵に${r1(e.dmg)}・${r1(e.stunSec)}秒ひるませ、範囲の建物・木・岩山を壊す・射程${r1(e.range)}（間隔${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'sprout': {
      const e = sproutEffect(p);
      return `${area(e.radius)}の作物と木が${r1(e.days)}日、育つ速さ×${r1(e.mult)}・${e.max}か所まで・射程${r1(e.range)}（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'forestheal': {
      const e = foresthealEffect(p);
      return `${area(e.radius)}の仲間を${r1(e.hours)}時間、毎秒${r1(e.perSec)}癒す（森の中なら×${e.forest}）・射程${r1(e.range)}（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'earthshape': {
      const e = earthshapeEffect(p);
      return `${area(e.radius)}の岩の地面と砂地を草地にする・射程${r1(e.range)}（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'blessing': {
      const e = blessingEffect(p);
      return `半径${r1(e.radius)}の住人が${r1(e.hours)}時間、作業台で作る物の品質+（スキル+${e.quality}相当）（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'worldtree': {
      const e = worldtreeEffect(p);
      return `世界樹の苗を植える（${r1(e.growDays / DAYS_PER_YEAR)}年で大樹。範囲 半径${e.radius[0]}→${e.radius[1]}・植物の育ち最大×${r1(e.grow)}・傷の治り最大×${r1(e.heal)}・気分+）・射程${r1(e.range)}（植え直しは${r1(e.cdDays)}日後・${cast}）`;
    }
    case 'tidal': {
      const e = tidalEffect(p);
      return `仲間1人の傷を${r1(e.amount)}治す（水辺なら×${e.water}）・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'tidezone': {
      const e = tidezoneEffect(p);
      return `${area(e.radius)}を${r1(e.secs)}秒、浅い水域にする・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'whirlpool': {
      const e = whirlpoolEffect(p);
      return `${area(e.radius)}の敵を引き寄せて${r1(e.dmg)}・${r1(e.slowSec)}秒鈍らせる・射程${r1(e.range)}（待ち${r1(e.cdSec)}秒・${cast}）`;
    }
    case 'jiu': {
      const e = jiuEffect(p);
      return `${area(e.radius)}に雨。火を消し、仲間を濡らして${r1(e.secs)}秒 毎秒${r1(e.perSec)}癒す・射程${r1(e.range)}（待ち${r1(e.cdSec / 60)}分・${cast}）`;
    }
    case 'tsunami': {
      const e = tsunamiEffect(p);
      return `${area(e.radius)}の敵に${r1(e.dmg)}、${e.push}マス押し流して${r1(e.stunSec)}秒ひるませる・射程${r1(e.range)}（間隔${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'hoard': {
      const e = hoardEffect(p);
      return `${area(e.radius)}の床の食べ物が${r1(e.days)}日、腐る速さ×${r1(e.spoil)}・${e.max}か所まで・射程${r1(e.range)}（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'allhands': {
      const e = allhandsEffect(p);
      return `半径${r1(e.radius)}の住人に${r1(e.hours)}時間、作業速度+（ラットル+${Math.round(e.rat * 100)}%・ほかの種族+${Math.round(e.other * 100)}%）（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'nest': {
      const e = nestEffect(p);
      return `半径${r1(e.radius)}の住人に${r1(e.hours)}時間、建設の速さ+${Math.round(e.build * 100)}%（待ち${r1(e.cdHours)}時間・${cast}）`;
    }
    case 'thousand': {
      const e = thousandEffect(p);
      return `${e.days}日のあいだ住人全員の作業速度+${Math.round(e.work * 100)}%・運べる量×${r1(e.carry)}（間隔${e.cdDays}日・${cast}）`;
    }
    case 'senkyaku': {
      const e = senkyakuEffect(p);
      return `品ぞろえと銀貨が×${r1(e.mult)}の大きな商隊を呼ぶ（間隔${r1(e.cdDays)}日・${cast}）`;
    }
    case 'dryad': {
      const e = dryadEffect(p);
      return `最大マナ−${r1(e.manaPenalty)}・受けるダメージの${Math.round(e.absorb * 100)}%を半径${e.radius}マスの植物が肩代わり（${cast}）`;
    }
  }
  return '';
}
