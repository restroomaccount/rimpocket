/**
 * 種族定義（データ追加で種族を増やせる）
 * 見た目: 耳・しっぽの形と毛色の候補。耳の外側としっぽは髪と同じ毛色（耳と髪がなじむように）。
 * 一人ひとりの見た目（髪型・顔・耳の形や大きさ・体つき）は `src/data/looks.ts` と `src/sim/looks.ts`。
 */
export type TailKind = 'cat' | 'fox' | 'rabbit' | 'dog' | 'mouse' | 'devil' | 'dragon' | 'none';

/** 種族ごとの絵の違い（見た目の作り直し 手順5）。体格・顔の小物・毛の描き込み */
export interface SpeciesArt {
  /** 体の背の高さ（1 = 基準。頭の大きさは変えないので、高いほど頭身が上がる） */
  height?: number;
  /** 体の横幅（1 = 基準） */
  width?: number;
  /** 頭の大きさ（1 = 基準） */
  head?: number;
  /** まゆの太さ（1 = 基準） */
  brow?: number;
  /** 口の端の小さな牙 */
  fang?: boolean;
  /** 首まわりのたてがみ（毛色のふさふさの襟） */
  mane?: boolean;
  /** 毛皮（肌を毛色の毛に。胸とおなかは白い毛） */
  fur?: boolean;
  /** 縞（毛皮の上に濃い毛色の縞。尻尾も） */
  tabby?: boolean;
  /** 動物の鼻（猫: 桃色の小さな鼻と ω の口 / 兎: 小さな鼻と 人 の口 / 狐・犬: 黒い鼻と ω の口） */
  nose?: 'cat' | 'rabbit' | 'fox' | 'dog';
  /** 毛皮の色を薄くする量（0 = 毛色そのまま寄り。基準 0.14） */
  furLight?: number;
  /** 手足の先が濃い（狐の黒い足先） */
  socks?: boolean;
  /** 黒目の大きさ（1 = 基準） */
  irisK?: number;
  /** 肌の影の色みの元（省略で赤み。ネレイドは青） */
  skinTint?: number;
  /** 頭の上の触覚（ネレイド。ウミウシの触角） */
  antennae?: boolean;
  /** 縦長の細い瞳孔（猫の目） */
  slit?: boolean;
  /** ほおのひげ（猫） */
  whiskers?: boolean;
  /** 足の大きさ（兎の大きな足。1 = 基準） */
  feet?: number;
  /** 鱗（ドラリア。肌を毛色から作った鱗の色に。鱗の模様・明るい腹の板） */
  scales?: boolean;
  /** 背中の翼の形と重み（マギウス。形は `WINGS` in src/view/art/pawn2/wings.ts） */
  wings?: [string, number][];
}

/** 種族の体質（生まれつき。目覚める前から効く。docs/races-plan.md「体質」）。省略は 1 / なし */
export interface SpeciesBody {
  /** 空腹の進み（小食 0.7） */
  hunger?: number;
  /** 受けるダメージ（体の耐久−20% → 1.25） */
  damageTaken?: number;
  /** 運べる量 */
  carry?: number;
  /** 格闘のダメージ */
  melee?: number;
  /** スキルごとの経験値 */
  xp?: Partial<Record<string, number>>;
  /** 全スキルの経験値（スキルごとの xp と掛け合わせる） */
  xpAll?: number;
  /** 作業速度（全能力が高い種族） */
  work?: number;
  /** 夜目（夜に明かりがなくても作業が遅くならない） */
  nightVision?: boolean;
  /** 射撃の命中 */
  rangedAcc?: number;
  /** やけどのダメージ（火に強い） */
  burnTaken?: number;
  /** 狭い部屋を気にしない（窮屈・閉じ込められたの思いが出ない） */
  noCramped?: boolean;
  /** 体質の説明（住人の画面に出す） */
  text: string;
}

export interface SpeciesDef {
  key: string;
  name: string;
  moveSpeed: number; // 1 = 基準
  /** 体質（まだ一部の種族だけ） */
  body?: SpeciesBody;
  /** 出る耳の形と重み（形は `EAR_SHAPES`） */
  ears: [string, number][];
  tail: TailKind;
  /** 髪＝耳＝しっぽの毛色の候補 */
  hairColors: number[];
  /** 耳の内側の色 */
  earInner: number;
  /** 耳の先の色（[色, 出る確率]）。なければ毛色のまま */
  earTips?: [number, number][];
  /** しっぽの先の色（狐の白い先など） */
  tailTip?: number;
  /** 何も着ていないときの快適温度 [下限, 上限]（℃） */
  comfort: [number, number];
  art?: SpeciesArt;
  /** 目の色の候補（省略で EYE_COLORS） */
  eyeColors?: number[];
  /** 肌の色の候補（省略で SKIN_TONES） */
  skinTones?: number[];
  /** 女性だけの種族 */
  femaleOnly?: boolean;
}

export const SPECIES: SpeciesDef[] = [
  {
    key: 'neko', name: 'ミャオ', moveSpeed: 1.05, tail: 'cat', comfort: [10, 30],
    body: { nightVision: true, damageTaken: 1.18, text: '夜目（暗くても作業が遅くならず、遠距離の命中も下がらない）・移動+5%／体の耐久−15%' },
    ears: [['cat', 5], ['catBig', 3], ['catFold', 1]],
    hairColors: [0x2e2a30, 0xf4efe8, 0x8a8a94, 0xe08a3a, 0x7a5236, 0xe8cfa0, 0x4a4a58],
    earInner: 0xf4a8b8,
    earTips: [[0x2e2a30, 0.12]],
    // やや小柄
    art: { height: 0.96, width: 0.97, fur: true, tabby: true, nose: 'cat', slit: true, whiskers: true },
  },
  {
    key: 'kitsune', name: 'フォクシー', moveSpeed: 1.0, tail: 'fox', comfort: [5, 28],
    body: { xp: { social: 1.15 }, carry: 0.9, text: '寒さに強い（快適 5〜28℃）・社交の経験値+15%／運べる量−10%' },
    ears: [['fox', 5], ['foxWide', 3]],
    hairColors: [0xe0822b, 0xf0b24a, 0xc85a28, 0xf2ead8, 0xc8c8d4, 0x5a3a2a],
    earInner: 0xfff4e0,
    earTips: [[0x3a2a26, 0.55]],
    tailTip: 0xffffff,
    // 毛皮・胸の白い毛・黒い鼻・足先が黒い
    art: { fur: true, nose: 'fox', socks: true, furLight: 0.3 },
  },
  {
    key: 'usagi', name: 'ウサリア', moveSpeed: 1.0, tail: 'rabbit', comfort: [10, 30],
    body: { xp: { intellect: 1.2 }, rangedAcc: 1.1, melee: 0.85, carry: 0.85, text: '知識の経験値+20%・射撃の命中+10%／格闘のダメージ−15%・運べる量−15%' },
    ears: [['rabbit', 5], ['rabbitLop', 2], ['rabbitHalf', 2]],
    hairColors: [0xf6f2ec, 0xe8d8c0, 0xa07a5a, 0x9a9aa6, 0x3a3236, 0xf2c8d4],
    earInner: 0xf4b8c8,
    // 一番小柄で頭が大きい
    art: { height: 0.93, width: 0.96, head: 1.02, fur: true, nose: 'rabbit', feet: 1.4, irisK: 1.08 },
  },
  {
    key: 'inu', name: 'ガルフ', moveSpeed: 1.0, tail: 'dog', comfort: [10, 26],
    body: { damageTaken: 0.91, text: '体の耐久+10%／暑さに弱い（快適 10〜26℃）' },
    ears: [['dogDrop', 4], ['dogPrick', 3], ['dogSemi', 2]],
    hairColors: [0x6a4a30, 0x2e2a2c, 0xe8d0a8, 0xf2ede4, 0xc8743a, 0x8a8a90, 0xa0703e],
    earInner: 0xf0c8b0,
    earTips: [[0x3a2a22, 0.15]],
    // 一番大柄で頭身が高い。太いまゆ・首まわりのたてがみ・牙
    art: { height: 1.14, width: 1.08, head: 0.95, brow: 1.6, fang: true, mane: true, fur: true, nose: 'dog' },
  },
];

/**
 * 新しい種族（races-plan）。ゲームの抽選（開始の住人・旅人・行商人・敵）にはまだ出ない（SPECIES に入れない。ユーザー決定: 出し方はあとで決める）。
 * デバッグタブの「新しい種族」で住人として加えられる。
 * 見本は `npx vite-node scripts/pawn2-species.ts <出力.html> human`
 */
export const DRAFT_SPECIES: SpeciesDef[] = [
  {
    // 獣の耳と尻尾がない（人の耳も描かない）
    key: 'human', name: 'ヒューマン', moveSpeed: 1.0, tail: 'none', comfort: [10, 30],
    body: { xpAll: 1.05, text: '全スキルの経験値+5%' },
    ears: [['none', 1]],
    hairColors: [0x2a2228, 0x4a3226, 0x6e4a32, 0x9a6a3e, 0xe0c080, 0xa8442a, 0x3a3440],
    earInner: 0xf0b8a8,
  },
  {
    // 一番小さい。頭の横の大きな丸い耳・紐のような尻尾・大きな黒目。肌はふつう（毛皮なし）・前歯は描かない（ユーザー決定）
    key: 'nezumi', name: 'ラットル', moveSpeed: 1.15, tail: 'mouse', comfort: [10, 30],
    body: {
      hunger: 0.7, damageTaken: 1.25, carry: 0.75, melee: 0.75, xp: { crafting: 1.15 }, noCramped: true,
      text: '移動+15%・小食（空腹の進み−30%）・製作の経験値+15%・狭い部屋を気にしない／体の耐久−20%・運べる量−25%・格闘のダメージ−25%',
    },
    ears: [['mouse', 1]],
    hairColors: [0x8a8a94, 0x6a5a50, 0xa89a8a, 0x3a3436, 0xd8d0c8, 0x5a4a44],
    earInner: 0xf4b4bc,
    eyeColors: [0x2a1e24, 0x3a2a2a, 0x4a2a3a, 0x2a2a3a],
    art: { height: 0.8, width: 0.9, head: 1.0, irisK: 1.18 },
  },
  {
    // 長身で細身。長くとがった耳、淡く白っぽい髪と肌。尻尾なし。女性のみ
    key: 'elf', name: 'エルフ', moveSpeed: 1.0, tail: 'none', comfort: [10, 30], femaleOnly: true,
    body: { damageTaken: 0.8, work: 1.1, xp: { plants: 1.2, art: 1.2 }, text: '体の耐久+25%・作業速度+10%・植物と芸術の経験値+20%' },
    ears: [['elf', 1]],
    hairColors: [0xf6f2e4, 0xe4e8f0, 0xf2e4b0, 0xdcecdc, 0xece2f2, 0xf4ece0],
    earInner: 0xf0c8c0,
    skinTones: [0xfff6f0, 0xfdf0ea, 0xfaeee6],
    eyeColors: [0x3a8a5a, 0x4a9a8a, 0x3a6ac8, 0x6a8ac8, 0x8a6ac8],
    art: { height: 1.08, width: 0.93, head: 0.97 },
  },
  {
    // 長身でスタイルが良い。曲がった黒い角・先が矢じりの細い悪魔の尻尾・小さなこうもりの翼。女性のみ
    key: 'majin', name: 'マギウス', moveSpeed: 1.0, tail: 'devil', comfort: [10, 30], femaleOnly: true,
    body: { work: 1.05, melee: 1.05, rangedAcc: 1.05, damageTaken: 0.95, text: '全能力が少し高い（作業速度・格闘のダメージ・射撃の命中+5%、体の耐久+5%）' },
    ears: [['hornDemon', 3], ['hornRam', 2], ['hornLong', 2], ['hornSmall', 1]],
    hairColors: [0x2a2230, 0x4a2a5a, 0x8a1a2e, 0xd8d4e0, 0x5a1a2a, 0x2a2a4a],
    earInner: 0xf0b8a8,
    eyeColors: [0xc8384a, 0xd8b030, 0x8a4ac8, 0xe06a2a],
    art: { height: 1.1, width: 1.0, head: 0.96, wings: [['bat', 3], ['feather', 2], ['hook', 2], ['fairy', 1], ['flame', 1], ['filigree', 1]] },
  },
  {
    // 海の底に住む。深海のウミウシのイメージ。耳はヒレ、頭の上に触覚、青みがかった肌。尻尾なし（ユーザー決定）
    key: 'moyo', name: 'ネレイド', moveSpeed: 0.95, tail: 'none', comfort: [10, 30],
    body: { text: '陸では移動−5%・浅瀬で遅くならない（少し速い）・濡れると気分が上がる' },
    ears: [['fin', 1]],
    hairColors: [0x2a4a8a, 0x2a8a8a, 0x6ac8d8, 0x6a4aa8, 0x3a9a7a, 0xd8e8f0],
    // 触覚の先の色
    earInner: 0xf0a050,
    skinTones: [0xc9daed, 0xbbcfe7, 0xb0c5e2, 0xc2ccec],
    eyeColors: [0x2aa8c8, 0x2a8a8a, 0xd8b030, 0x6a6ae0],
    art: { antennae: true, skinTint: 0x3a5aa0 },
  },
  {
    // 竜の血をひく。一番大柄。毛のかわりに鱗（ユーザー決定）、後ろへ流れる角、太い鱗の尻尾、大きな竜の翼
    key: 'ryujin', name: 'ドラリア', moveSpeed: 1.0, tail: 'dragon', comfort: [16, 36],
    body: { damageTaken: 0.67, melee: 1.3, carry: 1.5, burnTaken: 0.5, hunger: 2, text: '体の耐久+50%・格闘のダメージ+30%・運べる量+50%・火に強い（やけど半分）／食事量×2・寒さに弱い（快適 16〜36℃）' },
    ears: [['hornDragon', 1]],
    // 深紅・翠・金・黒曜・蒼・銀
    hairColors: [0xb02a34, 0x2a8a5a, 0xd8a838, 0x2e2a36, 0x2a5ab0, 0xc8ccd6],
    earInner: 0xe8d8b8,
    eyeColors: [0xe0a020, 0xd86a1a, 0xc83030, 0x3ab070],
    art: { height: 1.3, width: 1.18, head: 0.92, brow: 1.2, fang: true, scales: true, wings: [['dragon', 1]] },
  },
];

/** 住人の種族の体質（なければ空） */
export const speciesBody = (c: { species: string }): Partial<SpeciesBody> => SPECIES_BY_KEY[c.species]?.body ?? {};

export const SPECIES_BY_KEY = Object.fromEntries([...SPECIES, ...DRAFT_SPECIES].map((s) => [s.key, s])) as Record<string, SpeciesDef>;

export const GIVEN_NAMES = ['ミケ', 'コン', 'ユキ', 'ポチ', 'リン', 'ハル', 'モモ', 'ソラ', 'ナギ', 'クル', 'フウ', 'ルナ'];
