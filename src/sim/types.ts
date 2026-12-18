import type { PawnLook } from '../data/looks';
import type { Inspiration } from './inspiration';
import type { Slot } from '../data/gear';
import type { Health } from './health';
import type { MagicState } from './magic';
import type { Buff } from './buffs';
import type { Priority, ScheduleKind, SkillKey, WorkType } from '../data/work';

export interface ItemStack {
  def: string;
  count: number;
  q?: number; // 品質 -2..4（0/省略 = 標準。装備など。src/data/quality.ts）
  age?: number; // 傷み具合 0..1（1で腐ってなくなる。傷む物だけ）
  keep?: ThingKeep; // 梱包した家具の中身（燃料の残り・餌箱の中身）
  /** 禁止（住人は持てない・運べない・使えない） */
  forbid?: boolean;
  /** インベントリの中だけ: 手で拾わせた物（備蓄所へ下ろさない。手動で下ろす） */
  pinned?: boolean;
  /** インベントリの中だけ: 敵が奪った物 */
  stolen?: boolean;
}

/** 家具を梱包しても残す状態（死体の情報もここに持たせる。運んでも置き直しても付いて回る） */
export interface ThingKeep {
  fuel?: number;
  feed?: number;
  /** 品質（設置の設計図が預かっている梱包品の品質） */
  q?: number;
  corpse?: CorpseInfo;
  /** 材質（梱包した家具・彫刻。src/data/stuff.ts） */
  stuff?: string;
}

/** 死体の情報 */
export interface CorpseInfo {
  /** 名前（住人・敵。動物は省略） */
  name?: string;
  /** 死んでからの日数（0℃以下では進まない）。2日で腐敗、15日で白骨 */
  rot: number;
  /** 人の死体の見た目と種族（アンデッドにしたとき使う。SAVE_VERSION 40〜。ないときは名前から決める） */
  look?: PawnLook;
  species?: string;
  /** 住人の死体（アンデッドにすると気分が下がる） */
  colonist?: boolean;
  /** 住人のデータ（生き返らせるとき使う。土台L、SAVE_VERSION 41〜。装備は死んだ場所に落ちるので持たない） */
  pawn?: Colonist;
  /** 指示: 火葬 / 埋葬 */
  order?: 'cremate' | 'bury';
  /** 埋葬先のお墓（省略時は近くの空いたお墓） */
  grave?: number;
}

/** マップ上の物体。bp があれば未完成の設計図 */
export interface Thing {
  id: number;
  def: string;
  x: number;
  y: number;
  growth?: number; // 植物の成長 0..1（茂みは実のつき具合）
  mature?: number; // 自然に芽吹いた木・茂みの育ち具合 0..1（undefined = 育ちきっている）
  /** 魔法の構造物が消える tick（土の壁） */
  expireAt?: number;
  /** 魔法の構造物を作ったときの熟練度（ステラタレットの強さ） */
  p?: number;
  /** ドライアディケーションで植物が肩代わりできる残り（undefined = 満タン） */
  vigor?: number;
  ownerId?: number; // ベッドの持ち主
  /** 禁止（作業台・ドア。住人は使えない・通れない） */
  forbid?: boolean;
  /**
   * 設計図。from があれば家具の再設置（行き先の設計図）: from = 元の家具のID、
   * held = 取り外して運んでいる家具（取り外す前は undefined）
   */
  bp?: { delivered: Record<string, number>; progress: number; from?: number; held?: Thing; /** 梱包アイテムから設置 */ pack?: boolean; keep?: ThingKeep; /** 壁の上に置いたドア: 下の壁の id（完成時に壁を解体。それまでマスは壁のもの） */ onWall?: number };
  /** 作業台で作っているもの（材料を運び込んでから調理） */
  craft?: { recipe: string; delivered: Record<string, number>; progress: number; /** 素材グループに使う素材（決めたら変えない） */ stuff?: string; /** 生産管理の注文のID */ bill?: number; /** 解体する死体（運び込んだもの） */ corpse?: ItemStack };
  fuel?: number; // 燃料の残り（たいまつの木材・魔力炉の液化マナ）
  feed?: number; // 餌箱の中身（満腹何回分か）
  meatFeed?: number; // 餌箱の肉の餌（肉食・雑食が食べる）
  manaFeed?: number; // 餌箱の魔物の餌（使役した魔物が食べる）
  prisoner?: boolean; // 捕虜用ベッド
  cool?: number; // 罠・守りの魔晶が次に動ける tick・魔力の泉が次に液化マナを出す tick
  acc?: number; // 魔力の泉にたまった液化マナ（1日ごとにまとめて地面に出す）・魔石錬成釜の進み
  q?: number; // 品質 -2..4（家具・彫刻。省略 = 標準。src/data/quality.ts）
  rot?: number; // 向き 0=下 1=左 2=上 3=右（DIRS）。大きい物は (x,y) が左上
  /** 耐久度（省略 = 満タン。src/data/things.ts の maxHp） */
  hp?: number;
  /** 材質（素材グループのある物。省略 = 定義の既定の材質。src/data/stuff.ts） */
  stuff?: string;
  /** お墓に埋葬した死体（at: 埋葬した tick。1年で土に還る） */
  buried?: { name: string; def: string; at: number };
}

/** 指定。deconduit: 魔導線だけ解体、unfloor: 床を剥がす（ふつうの解体では床は剥がさない） */
export type Designation = 'cut' | 'mine' | 'deconstruct' | 'uninstall' | 'deconduit' | 'unfloor';
/** 物を壊す指定（解体の仕事になる） */
export const DECON_DESIGNATIONS: Designation[] = ['deconstruct', 'deconduit', 'unfloor'];

export type JobKind =
  | 'wander' | 'idle' | 'eat' | 'sleep' | 'clean'
  | 'cut' | 'harvest' | 'mine' | 'build' | 'deliver' | 'deconstruct' | 'haul'
  | 'sow' | 'cook' | 'research' | 'refuel' | 'tame' | 'gather' | 'pet' | 'fillTrough'
  | 'fight' | 'flee' | 'rescue' | 'tend' | 'capture' | 'equip'
  | 'feedPrisoner' | 'recruit' | 'trade' | 'relax' | 'prosthetic' | 'reinstall' | 'uninstall'
  | 'hunt' | 'bury' | 'cremate' | 'finish' | 'train' | 'repair' | 'extinguish' | 'awaken' | 'claimBed' | 'pickup' | 'unload' | 'bedrest' | 'roof' | 'unroof';

/** 実行中の仕事（セーブ可能なプレーンデータ） */
export interface Job {
  kind: JobKind;
  stage: number;
  target: number; // 対象タイル番号
  targetId?: number; // 対象 Thing
  dest?: number; // 運搬先タイル
  def?: string; // 運ぶアイテム
  count?: number;
  /** 調教の項目（TrainKey） */
  train?: string;
  work: number;
  /** 作業の必要量（work がここに達したら終わり。マス上の進捗ゲージ用） */
  workTotal?: number;
  reserve: string[];
  fails: number;
  /** 作業・就寝前の軽い掃除: 今落としている汚れのマス（-1 = 済み） */
  tidy?: number;
  tidyWork?: number;
  /** 軽い掃除で落とせる残りの厚み */
  tidyLeft?: number;
  /** 食事: 持ち歩いている食料を食べる */
  fromInv?: boolean;
  /** 運搬: 拾ったマスの数（まとめ拾いの上限）と、まとめ拾いの中心 */
  picks?: number;
  origin?: number;
  /** 拾う: 手で拾わせた（備蓄所へ下ろさない） */
  pinned?: boolean;
}

export interface Needs {
  food: number; // 満腹度 0..1
  rest: number; // 睡眠 0..1
  mood: number; // 気分 0..1
  joy: number; // 娯楽 0..1（遊ぶと増え、起きていると減る）
  hp: number; // 体力の要約 0..100（100 - 痛み。部位ごとの怪我は Colonist.health）
  /** 美しさの欲求 0..1（まわりの美しさで上下。起きている間だけ） */
  beauty?: number;
  /** 広さの欲求 0..1（歩ける広さで上下。屋外は満たされる） */
  space?: number;
}

export type Gender = 'male' | 'female' | 'none';

/** 照準（攻撃の前に狙っている間）。id: 相手（壁などは物の id）・until: 撃てる tick・seen: 最後に狙い続けた tick・x,y: 相手の位置（絵の線） */
export interface Aim {
  id: number;
  until: number;
  seen: number;
  x: number;
  y: number;
}

/** 命令モード以外で敵を見つけたときの対応。無関心: 攻撃されるまで無視・逃走: 離れて屋内に隠れる・戦闘: 積極的に攻撃 */
export type HostileResponse = 'ignore' | 'flee' | 'fight';

export interface Colonist {
  /** コロニーに加わった tick（v59〜。古いセーブは読み込んだあとの最初の tick。src/sim/majin.ts） */
  joinedAt?: number;
  /** マナの親和の段階（マギウス。joinedAt から tickAffinity が決める） */
  affinity?: number;
  /** 攻撃の照準（src/sim/combat.ts の aimed） */
  aim?: Aim;
  /** 敵を見つけたときの対応（省略 = 逃走） */
  hostile?: HostileResponse;
  /** 最後に攻撃してきた相手と tick（無関心の反撃） */
  hitBy?: number;
  hitAt?: number;
  id: number;
  name: string;
  species: string;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  moveProgress: number;
  stepTicks: number; // 今の1歩にかかるtick
  path: number[];
  needs: Needs;
  /** 部位ごとの怪我・出血・失った部位 */
  health: Health;
  /** passion: 情熱 0 なし / 1 / 2（経験値 ×1 / ×1.35 / ×2） */
  skills: Record<SkillKey, { level: number; xp: number; passion?: 0 | 1 | 2; day?: number; today?: number }>;
  gender: Gender;
  /** 見た目（髪型・顔・耳・体つき。能力には影響しない） */
  look: PawnLook;
  /** 年齢（歳） */
  age: number;
  /** 誕生日: 1年のうちの何日目か（0始まり） */
  birthday: number;
  priorities: Record<WorkType, Priority>;
  /** 生活リズム（0時〜23時の24枠） */
  schedule: ScheduleKind[];
  thoughts: ThoughtEntry[];
  job: Job | null;
  carry: ItemStack | null;
  /** インベントリ（運搬中の荷物・持ち歩く食料・拾わせた物。src/sim/inventory.ts） */
  inv?: ItemStack[];
  thinkCooldown: number;
  asleep: boolean;
  emote: { text: string; until: number } | null;
  /** 食中毒が治る tick（生肉を食べると確率でかかる。作業・移動が遅く、気分が下がる） */
  poisonUntil?: number;
  /** 足についた泥（土の上を歩くとつき、床に落ちて汚れになる） */
  feet?: number;
  /** 環境（60tickごとに更新）: 体感温度・屋内か・明かりがあるか */
  env?: { temp: number; indoor: boolean; dark: boolean };
  // ---- 戦闘（M4a） ----
  /** 装備（武器・防具・衣服の各枠。ワンピースなど上下の服は top に入り、bottom は空） */
  gear: Record<Slot, Gear | null>;
  drafted: boolean; // 命令モード
  order:
    | { kind: 'move'; target: number }
    | { kind: 'attack'; id: number }
    /** 魔法を使う（相手 id か場所 x,y。射程の外なら近づく） */
    | { kind: 'cast'; key: string; id?: number; x: number; y: number; x2?: number; y2?: number }
    | null;
  /** 鈍足（フリーズ）が切れる tick */
  slowUntil?: number;
  /** 時間つきの状態効果（リジェネレートなど。src/sim/buffs.ts） */
  buffs?: Buff[];
  /** ひらめき（同時に1つ。src/sim/inspiration.ts。v55〜） */
  insp?: Inspiration;
  cooldown: number; // 次の攻撃までのtick
  downed: boolean;
  tended: boolean;
  carriedBy: number; // 運ばれている（住人ID）
  bedId: number; // ダウン中に寝かされているベッド
  // ---- 人間関係（M4b） ----
  /** 相手の住人ID → 好感度 -100..100 */
  rel: Record<number, number>;
  partner: number; // 恋人の住人ID（0 = いない）
  /** 特性（才能・性格。src/data/traits.ts のキー） */
  traits: string[];
  /** 魔法・ジョブ（目覚めの種で得る。省略 = なし。src/sim/magic.ts） */
  magic?: MagicState;
}

export interface Gear {
  def: string;
  q: number;
  /** 材質（省略は既定の材質） */
  stuff?: string;
}

/** 思い。label/mood があれば定義より優先（料理の品質など動的なもの） */
export interface ThoughtEntry {
  key: string;
  until: number;
  label?: string;
  mood?: number;
  count?: number; // 重なる思い（死体を見た×n）の数
}
