/**
 * 一人ひとりの見た目の部品（髪型・前髪・目・耳の形・肌・体つき）。
 * 能力には影響しない（見た目だけ）。組み合わせは `src/sim/looks.ts` の rollLook で決める。
 */

/** 一人ぶんの見た目（住人はセーブに持つ。敵・行商人はIDから毎回同じものを作る） */
export interface PawnLook {
  /** 女性の体つき・髪型・目の候補を使う */
  fem: boolean;
  skin: number;
  hair: string;
  bangs: string;
  /** アホ毛 */
  ahoge: boolean;
  hairColor: number;
  ear: string;
  /** 耳の大きさ（0.85〜1.15） */
  earSize: number;
  /** 耳の先の色（なければ毛色のまま） */
  earTip?: number;
  eyes: string;
  eyeColor: number;
  /** 背丈 -1 低め / 0 ふつう / 1 高め */
  height: number;
  /** 体つき -1 ほっそり / 0 ふつう / 1 しっかり */
  build: number;
  /** 髪飾り・リボン・レースの差し色（パステル） */
  accent: number;
  /** 口の形 */
  mouth: string;
  /** ふだん着のデザイン（装備の衣服を描くまでの仮の服） */
  outfit: string;
  /** 背中の翼の形（翼のある種族だけ。`WINGS` in src/view/art/pawn2/wings.ts） */
  wing?: string;
}

export interface PartDef {
  key: string;
  name: string;
  /** 出る重み [女性, 男性]（0なら出ない） */
  w: [number, number];
}

export const HAIR_STYLES: PartDef[] = [
  { key: 'long', name: 'ロング', w: [5, 0] },
  { key: 'hime', name: '姫カット', w: [3, 0] },
  { key: 'bob', name: 'ボブ', w: [4, 0] },
  { key: 'pony', name: 'ポニーテール', w: [4, 0] },
  { key: 'twin', name: 'ツインテール', w: [3, 0] },
  { key: 'side', name: 'サイドテール', w: [2, 0] },
  { key: 'braids', name: 'おさげ', w: [2, 0] },
  { key: 'bun', name: 'お団子', w: [2, 0] },
  { key: 'wave', name: 'ゆるふわロング', w: [3, 0] },
  { key: 'short', name: 'ショート', w: [3, 4] },
  { key: 'spiky', name: 'ツンツン', w: [0, 3] },
  { key: 'messy', name: '無造作', w: [0, 4] },
  { key: 'tied', name: '後ろで束ねる', w: [0, 2] },
  { key: 'wolf', name: 'ウルフ', w: [0, 2] },
  { key: 'mash', name: 'マッシュ', w: [0, 2] },
  { key: 'curly', name: 'くせ毛', w: [0, 2] },
];

export const BANGS: PartDef[] = [
  { key: 'straight', name: 'ぱっつん', w: [4, 1] },
  { key: 'swept', name: '流し', w: [3, 4] },
  { key: 'split', name: 'センター分け', w: [2, 3] },
  { key: 'airy', name: 'すかし', w: [3, 2] },
];

export const EYE_STYLES: PartDef[] = [
  { key: 'round', name: 'まる目', w: [5, 0] },
  { key: 'tare', name: 'たれ目', w: [4, 3] },
  { key: 'tsuri', name: 'つり目', w: [4, 4] },
  { key: 'jito', name: 'ジト目', w: [2, 1] },
  { key: 'sparkle', name: 'きらきら', w: [2, 0] },
  { key: 'normal', name: 'ふつう', w: [0, 5] },
  { key: 'hoso', name: '細目', w: [0, 2] },
];

/** 耳の形（種族ごとに出るものは `SpeciesDef.ears`） */
export const EAR_SHAPES: Record<string, { name: string; /** 横に垂れる耳（髪の上に描く） */ droop?: boolean }> = {
  cat: { name: '猫耳' },
  catBig: { name: '大きな猫耳' },
  catFold: { name: '折れ耳', droop: true },
  fox: { name: '狐耳' },
  foxWide: { name: '幅広の狐耳' },
  rabbit: { name: '立ち耳' },
  rabbitLop: { name: '垂れ耳', droop: true },
  rabbitHalf: { name: '片折れ耳' },
  dogDrop: { name: '垂れ耳', droop: true },
  dogPrick: { name: '立ち耳' },
  dogSemi: { name: '半垂れ耳' },
  none: { name: 'なし' },
  mouse: { name: '丸耳' },
  elf: { name: 'とがり耳' },
  hornDemon: { name: '曲がった角', droop: true },
  hornRam: { name: '巻き角', droop: true },
  hornLong: { name: '長い角', droop: true },
  hornSmall: { name: '小さな角', droop: true },
  fin: { name: 'ヒレ', droop: true },
};

export const MOUTHS: PartDef[] = [
  { key: 'smile', name: '微笑み', w: [4, 4] },
  { key: 'flat', name: '無表情', w: [3, 3] },
  { key: 'cat', name: '猫口', w: [3, 1] },
  { key: 'o', name: 'ぽかん', w: [1, 1] },
];

/** ふだん着（女性: ゴシック・ロリィタ・魔女風 / 男性: ベスト・コート） */
export const OUTFIT_STYLES: PartDef[] = [
  { key: 'gothic', name: 'ゴシックドレス', w: [4, 0] },
  { key: 'lolita', name: 'ロリィタ', w: [3, 0] },
  { key: 'witch', name: '魔女風ケープ', w: [3, 0] },
  { key: 'vest', name: 'ベスト', w: [0, 4] },
  { key: 'coat', name: 'コート', w: [0, 3] },
];

export const SKIN_TONES = [0xfdeee4, 0xfbe4d6, 0xf6d6c2, 0xeec4a8, 0xd8a888];
export const EYE_COLORS = [0x6a4428, 0xc8862a, 0x3a8a5a, 0x3a6ac8, 0xc8384a, 0x8a4ac8, 0xd8b030, 0x6a7484];
/** 差し色（淡いパステル） */
export const ACCENTS = [0xf4c4d4, 0xc4d4f4, 0xe0d0f4, 0xf6ecd0, 0xc8ecdc, 0xf4d4c0, 0xf0f0f6];

export const BUILD_NAME = ['ほっそり', 'ふつう', 'しっかり'];
export const HEIGHT_NAME = ['低め', 'ふつう', '高め'];

export const HAIR_BY_KEY = Object.fromEntries(HAIR_STYLES.map((p) => [p.key, p])) as Record<string, PartDef>;
export const BANGS_BY_KEY = Object.fromEntries(BANGS.map((p) => [p.key, p])) as Record<string, PartDef>;
export const EYES_BY_KEY = Object.fromEntries(EYE_STYLES.map((p) => [p.key, p])) as Record<string, PartDef>;
export const MOUTH_BY_KEY = Object.fromEntries(MOUTHS.map((p) => [p.key, p])) as Record<string, PartDef>;
export const OUTFIT_BY_KEY = Object.fromEntries(OUTFIT_STYLES.map((p) => [p.key, p])) as Record<string, PartDef>;
