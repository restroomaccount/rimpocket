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
  /** 髪飾り（リボン・ヘアゴム）の色 */
  accent: number;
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
};

export const SKIN_TONES = [0xfde6d4, 0xf8d8c0, 0xf2c8a8, 0xe6b48e, 0xcf9a74];
export const EYE_COLORS = [0x6a4428, 0xc8862a, 0x3a8a5a, 0x3a6ac8, 0xc8384a, 0x8a4ac8, 0xd8b030, 0x6a7484];
export const ACCENTS = [0xe8485a, 0x4a7ad8, 0xf0c040, 0x7ac86a, 0xf2f2f2, 0x9a5ad0, 0x2a2a34];

export const BUILD_NAME = ['ほっそり', 'ふつう', 'しっかり'];
export const HEIGHT_NAME = ['低め', 'ふつう', '高め'];

export const HAIR_BY_KEY = Object.fromEntries(HAIR_STYLES.map((p) => [p.key, p])) as Record<string, PartDef>;
export const BANGS_BY_KEY = Object.fromEntries(BANGS.map((p) => [p.key, p])) as Record<string, PartDef>;
export const EYES_BY_KEY = Object.fromEntries(EYE_STYLES.map((p) => [p.key, p])) as Record<string, PartDef>;
