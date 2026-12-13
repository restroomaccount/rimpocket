/**
 * けもみみの人型キャラ（住人・行商人・人型の敵）。デフォルメした約2.2頭身。
 * 頭（髪込み）：胴：脚 ≒ 1.2 : 0.7 : 0.6。体の幅は頭の約0.6倍の華奢な体つき。
 * - 体（素体と衣服）は `body.ts`。素体は何も身につけていない基本の体で、衣服はその上に重ねる部品
 * - 頭（顔・髪・耳）はこのファイル。頭は「頭の座標」（中心 16,16.6）で描き、体の上に拡大して置く
 * キャンバスは 40×56（足の裏 y≈53.5、横の中心 x=20）。
 * 重ね順（正面）: しっぽ → 後ろ髪・ツインテール → 体と衣服 → 顔 → 立ち耳 → 頭の髪（耳の付け根を隠す）→ 横の髪 → 垂れ耳 → 顔のパーツ
 */
import type { PawnLook } from '../../data/looks';
import { EAR_SHAPES } from '../../data/looks';
import { SPECIES_BY_KEY, type TailKind } from '../../data/species';
import { BODY_CX, LINE, LINE_W, baseBody, bodyClips, bodyGeo, dressedBody, headwear, outfitApparel, type Apparel, type BodyGeo } from './body';
import { hex, mix, svg } from './svg';
import { pawn2Svg } from './pawn2';

export const PAWN_W = 40;
export const PAWN_H = 56;
/** 体の座標をキャンバスへ下げる量 */
const OFF_Y = 8;
/** 足の裏の y（キャンバス） */
export const PAWN_FOOT = 45.5 + OFF_Y;
/** 頭のてっぺん（髪）の y（キャンバス。新しい絵 pawn2 の値） */
export const PAWN_HEAD_TOP = 16.0;
/** 体の真ん中の y（キャンバス。横になったときに回す中心） */
export const PAWN_MID = 40.4;
/** マップでの大きさ: 体の座標の 32 がマス何個ぶんか（localStorage のキー） */
export const PAWN_SCALE_KEY = 'rimpocket.pawnScale';
/** 体の座標の 32 を基準の幅とする */
export const PAWN_UNIT_W = 32;

export interface PawnArt {
  look: PawnLook;
  species: string;
  /** 服の主の色（暗め） */
  outfit: string;
  /** 着ている衣服（前の絵の部品。前の絵 oldPawnSvg だけが使う） */
  apparel?: Apparel[];
  /** 着ている服のキー（`src/data/apparel.ts`。防具は「キー:材質」）。省略時は look.outfit のふだん着 */
  wear?: string[];
}

export interface PawnOpt {
  dir?: 'front' | 'back' | 'side';
  sleep?: boolean;
  /** 頭巾の色（耳と髪を覆う） */
  hood?: string;
  /** 覆面の色 */
  mask?: string;
  /** 背負い袋の色 */
  pack?: string;
  /** 温泉につかった姿 */
  bath?: boolean;
  /** 素体（何も身につけていない基本の体。確認用） */
  nude?: boolean;
}

const INK = '#2e1a2c';
/** 頭の座標の左右反転（頭の座標の中心 x=16） */
const MIR = 'matrix(-1 0 0 1 32 0)';
const mir = (s: string) => `<g transform="${MIR}">${s}</g>`;
/** 体の座標の左右反転（中心 x=20） */
const MIRB = `matrix(-1 0 0 1 ${BODY_CX * 2} 0)`;
const HEAD_S = 1.18;
/** 頭の中心の高さ（体の座標。首とつながって見えるよう少し下げた） */
const HEAD_Y = 19.4;
const headT = (up: number) => `translate(${BODY_CX} ${(HEAD_Y - up).toFixed(2)}) scale(${HEAD_S}) translate(-16 -16.6)`;
const inHead = (up: number, s: string) => (s ? `<g transform="${headT(up)}">${s}</g>` : '');
const dark = (c: number, t: number) => mix(c, 0x1a1020, t);
const light = (c: number, t: number) => mix(c, 0xffffff, t);
const lineOf = (c: number) => mix(c, 0x2a1830, 0.6);

interface Pal {
  hair: string;
  hairLine: string;
  hairDark: string;
  hairLight: string;
  skin: string;
  skinLine: string;
  inner: string;
  tip?: string;
  outfit: string;
  accent: string;
}

function palette(a: PawnArt): Pal {
  const l = a.look;
  const sp = SPECIES_BY_KEY[a.species];
  return {
    hair: hex(l.hairColor),
    hairLine: lineOf(l.hairColor),
    hairDark: dark(l.hairColor, 0.22),
    hairLight: light(l.hairColor, 0.45),
    skin: hex(l.skin),
    skinLine: mix(l.skin, 0x4a2838, 0.6),
    inner: hex(sp?.earInner ?? 0xf4b8c8),
    tip: l.earTip !== undefined ? hex(l.earTip) : undefined,
    outfit: a.outfit,
    accent: hex(l.accent),
  };
}

// ---------------------------------------------------------------------
// 耳（頭の座標。左耳の形。右耳は左右反転）。いまの頭に対して大きく、側頭部から外へ開く
// ---------------------------------------------------------------------
interface EarShape {
  outer: string;
  inner?: string;
  /** これより上を耳先の色にする */
  tipY?: number;
  /** 付け根（大きさを変えるときの中心） */
  bx: number;
  by: number;
  extra?: string;
}

const EARS: Record<string, EarShape> = {
  cat: {
    outer: 'M8.6 14 Q8.0 8.4 9.4 4.8 Q12.4 6.6 14.2 10.8 Z',
    inner: 'M9.5 12.4 Q9.3 8.8 10.0 6.8 Q11.9 8.2 12.9 10.9 Z',
    tipY: 7.2, bx: 11, by: 12.6,
  },
  catBig: {
    outer: 'M7.8 14.4 Q6.9 7.6 8.6 3.6 Q13.0 5.6 14.8 10.8 Z',
    inner: 'M8.9 12.6 Q8.6 8.0 9.4 5.8 Q12.2 7.4 13.4 10.9 Z',
    tipY: 6.4, bx: 11, by: 12.6,
  },
  catFold: {
    outer: 'M8.2 13.0 Q8.2 8.4 11.6 7.4 Q14.6 7.6 15.0 11.2 Q13.0 9.8 11.2 11.0 Q9.6 11.8 8.2 13.0 Z',
    tipY: 8.6, bx: 11.4, by: 11.8,
    extra: 'M9.4 11.6 Q11.4 9.0 14.0 10.0',
  },
  fox: {
    outer: 'M8.2 14.6 Q6.6 7.0 7.8 1.8 Q12.8 4.6 15.2 11.0 Z',
    inner: 'M9.2 12.8 Q8.3 7.6 8.8 4.2 Q12.0 6.6 13.7 11.0 Z',
    tipY: 5.0, bx: 11.2, by: 12.8,
  },
  foxWide: {
    outer: 'M7.2 14.8 Q5.4 8.2 6.8 2.8 Q13.2 4.8 15.8 11.2 Z',
    inner: 'M8.4 13.0 Q7.2 8.4 7.9 5.0 Q12.2 6.6 14.2 11.2 Z',
    tipY: 5.8, bx: 11.2, by: 12.8,
  },
  rabbit: {
    outer: 'M9.8 14 Q7.0 8.2 7.8 3.0 Q9.0 0.6 10.8 2.6 Q13.2 7.4 13.0 13.2 Z',
    inner: 'M10.2 12.4 Q8.6 7.8 9.1 4.2 Q9.8 3.0 10.6 4.2 Q12.0 8.0 12.0 11.8 Z',
    tipY: 4.2, bx: 11.2, by: 13,
  },
  rabbitLop: {
    outer: 'M12.4 11.4 Q8.4 10.4 7.0 15.0 Q5.8 20.2 6.6 25.2 Q8.2 26.4 9.6 24.6 Q10.2 18.6 12.8 14.2 Z',
    tipY: 0, bx: 11, by: 12.4,
    extra: 'M8.6 15.6 Q7.6 19.6 8.0 23.4',
  },
  dogDrop: {
    outer: 'M12.6 11.6 Q8.0 10.8 6.6 14.2 Q5.4 18.4 6.4 22.4 Q8.4 23.2 9.6 21.0 Q10.2 17.0 12.8 14.4 Z',
    tipY: 0, bx: 11, by: 12.4,
    extra: 'M8.2 15.4 Q7.4 18.4 7.8 21.0',
  },
  dogPrick: {
    outer: 'M8.6 14.2 Q8.2 8.8 9.8 5.4 Q10.4 5.0 10.8 5.4 Q13.2 7.2 14.6 11.0 Z',
    inner: 'M9.6 12.6 Q9.4 9.2 10.2 7.2 Q12.2 8.6 13.2 11.0 Z',
    tipY: 7.4, bx: 11, by: 12.6,
  },
  dogSemi: {
    outer: 'M8.6 14.2 Q8.4 9.8 9.6 7.2 Q11.6 5.6 13.4 7.0 Q14.4 9.4 14.6 11.0 Z',
    inner: 'M9.6 12.6 Q9.6 10.0 10.4 8.8 Q12.2 9.0 13.2 11.0 Z',
    tipY: 8.6, bx: 11, by: 12.6,
    extra: '<flap>M9.6 7.2 Q11.6 5.6 13.4 7.0 Q12.4 9.6 10.4 10.0 Z',
  },
};


/** 耳の大きさ（形の定義に対する倍率。形ごとに変えたいときはここに足す）と外への開き */
const EAR_K: Record<string, number> = {};
const EAR_OPEN = -17;

/** 片耳（左）。back=後ろ姿（内側は見えない） */
function earSvg(shape: string, p: Pal, size: number, id: string, back = false, rot = 0): string {
  const e = EARS[shape] ?? EARS.cat;
  const droop = !!EAR_SHAPES[shape]?.droop;
  const k = size * (EAR_K[shape] ?? 1);
  const open = droop ? 0 : EAR_OPEN + rot;
  const tr = `translate(${e.bx - (droop ? 0.2 : 0.5)} ${e.by + (droop ? 0 : 0.7)}) rotate(${open}) scale(${k}) translate(${-e.bx} ${-e.by})`;
  const outerFill = back || droop ? p.hairDark : p.hair;
  const sw = (LINE_W / HEAD_S / k).toFixed(2);
  let b = `<path d="${e.outer}" fill="${outerFill}" stroke="${p.hairLine}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  if (p.tip && e.tipY) b += `<rect x="-10" y="-10" width="50" height="${e.tipY + 10}" fill="${p.tip}" clip-path="url(#${id})"/>`;
  if (!back && e.inner) {
    b += `<path d="${e.inner}" fill="${p.inner}"/>`;
    // 耳の中のふわふわ
    b += `<path d="M${e.bx - 1.4} ${e.by - 0.6} q0.6 -2.2 2.0 -3.0 M${e.bx - 0.4} ${e.by - 0.4} q0.6 -1.6 1.8 -2.0 M${e.bx - 0.9} ${e.by - 0.2} q0.2 -1.4 1.0 -2.2" stroke="#ffffff" stroke-width="0.35" fill="none" opacity="0.9" stroke-linecap="round"/>`;
  }
  if (e.extra) {
    if (e.extra.startsWith('<flap>')) b += `<path d="${e.extra.slice(6)}" fill="${p.hairDark}" stroke="${p.hairLine}" stroke-width="${sw}"/>`;
    else b += `<path d="${e.extra}" fill="none" stroke="${droop ? p.inner : p.hairLine}" stroke-width="${droop ? 0.8 : 0.4}" opacity="0.7" stroke-linecap="round"/>`;
  }
  const clip = p.tip && e.tipY ? `<clipPath id="${id}"><path d="${e.outer}"/></clipPath>` : '';
  return `<g transform="${tr}">${clip}${b}</g>`;
}

/** 両耳。垂れ耳は髪の上（over）、立ち耳は髪の下（under） */
function earsSvg(l: PawnLook, p: Pal, back = false): { under: string; over: string } {
  const droop = !!EAR_SHAPES[l.ear]?.droop;
  let s: string;
  if (l.ear === 'rabbitHalf') s = earSvg('rabbit', p, l.earSize, 'eL', back) + mir(earSvg('rabbit', p, l.earSize * 0.95, 'eR', back, -48));
  else s = earSvg(l.ear, p, l.earSize, 'eL', back) + mir(earSvg(l.ear, p, l.earSize, 'eL2', back));
  return droop ? { under: '', over: s } : { under: s, over: '' };
}

// ---------------------------------------------------------------------
// しっぽ（体の座標）
// ---------------------------------------------------------------------
function tailSvg(kind: TailKind, p: Pal, tipColor: string | undefined, g: BodyGeo, pos: 'front' | 'back' | 'side'): string {
  const tr = pos === 'back' ? `translate(-3.6 ${-g.up})` : pos === 'side' ? `${MIRB} translate(-0.4 ${-g.up})` : `translate(0 ${-g.up})`;
  const sw = LINE_W + 0.6;
  let b = '';
  if (kind === 'cat') {
    const d = 'M23.0 35.4 Q30.4 36.2 30.0 29.4 Q29.8 27.2 31.4 26.4';
    b = `<path d="${d}" stroke="${p.hairLine}" stroke-width="${2.2 + sw}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${p.hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    if (p.tip) b += `<path d="M29.9 27.8 Q29.9 26.8 31.4 26.4" stroke="${p.tip}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  } else if (kind === 'fox') {
    b = `<path d="M22.0 36.8 Q33.6 39.2 33.2 28.0 Q32.4 25.0 29.6 23.6 Q28.4 30.6 22.0 33.8 Z" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${LINE_W}"/>`;
    b += `<path d="M33.2 28.0 Q32.4 25.0 29.6 23.6 Q29.4 26.8 30.9 29.6 Q32.4 29.4 33.2 28.0 Z" fill="${tipColor ?? '#ffffff'}"/>`;
    b += `<path d="M24.6 35.2 Q29.6 33.8 30.4 29.6" stroke="${p.hairDark}" stroke-width="0.45" fill="none" opacity="0.6"/>`;
  } else if (kind === 'rabbit') {
    b = `<circle cx="24.4" cy="35.6" r="2.1" fill="${light(parseInt(p.hair.slice(1), 16), 0.35)}" stroke="${p.hairLine}" stroke-width="${LINE_W}"/>`;
  } else {
    const d = 'M23.0 35.2 Q29.8 35.2 29.4 29.4 Q27.6 31.2 25.8 30.2';
    b = `<path d="${d}" stroke="${p.hairLine}" stroke-width="${2.4 + sw}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${p.hair}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  return `<g transform="${tr}">${b}</g>`;
}

// ---------------------------------------------------------------------
// 髪（頭の座標）
// ---------------------------------------------------------------------
const CROWN_SMOOTH = 'M8.6 20.4 Q7.6 9.4 16 9.0 Q24.4 9.4 23.4 20.4';
const CROWN_SPIKY = 'M8.6 20.4 L7.8 15.2 L9.2 14.4 L8.4 11.4 L11.0 11.8 L11.4 8.8 L13.8 10.0 L15.6 7.6 L17.2 9.8 L19.8 8.4 L20.2 11.0 L23.0 10.6 L22.6 13.6 L24.2 14.6 L23.4 20.4';
const CROWN_MESSY = 'M8.6 20.4 Q7.4 15.0 8.8 12.6 L7.8 11.6 Q10.0 9.4 12.6 9.6 L12.4 8.4 Q16 8.2 18.6 9.2 L19.8 8.2 Q22.8 9.8 23.2 12.6 L24.4 13.2 Q23.8 16.4 23.4 20.4';
const HW = (LINE_W / HEAD_S).toFixed(2);

const BANG_EDGES: Record<string, string> = {
  straight: 'L22.2 20.2 L21.8 17.0 L19.8 17.4 L18.8 16.6 L17.0 17.4 L15.8 16.6 L14.0 17.4 L12.8 16.6 L10.6 17.2 L10.0 20.2 Z',
  swept: 'L22.4 20.2 L22.0 17.8 Q18.4 18.2 15.4 15.6 Q14.8 17.2 12.4 17.0 Q13.4 16.0 13.6 14.8 Q11.8 16.6 10.2 17.6 L9.8 20.2 Z',
  split: 'L22.4 20.2 L22.0 18.0 Q18.8 17.0 16.6 13.2 L16 12.8 L15.4 13.2 Q13.2 17.0 10.0 18.0 L9.6 20.2 Z',
  airy: 'L22.2 20.2 L21.6 17.6 L20.4 17.6 L19.6 15.4 L18.6 17.6 L17.4 15.2 L16.2 17.8 L15.0 15.2 L13.8 17.6 L12.8 15.4 L11.8 17.6 L10.4 17.6 L9.8 20.2 Z',
};


const BACK_SHORT = 'M9.0 15.4 Q8.4 21.4 10.4 23.0 L21.6 23.0 Q23.6 21.4 23.0 15.4 Z';

/** 後ろ髪（体の後ろ） */
function backHair(l: PawnLook, p: Pal): string {
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"`;
  const fd = `fill="${p.hairDark}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"`;
  switch (l.hair) {
    case 'long': return `<path d="M8.6 15.4 Q6.4 25 7.4 31.4 L10.2 30.6 L12.6 31.6 L16 30.8 L19.4 31.6 L21.8 30.6 L24.6 31.4 Q25.6 25 23.4 15.4 Z" ${fd}/>`;
    case 'hime': return `<path d="M8.6 15.4 Q6.8 25 7.4 31.2 L24.6 31.2 Q25.2 25 23.4 15.4 Z" ${fd}/>`;
    case 'wave': return `<path d="M8.6 15.4 Q5.8 20 7.0 23 Q5.6 26 7.0 29 Q6.4 31.6 9.0 32 Q12 31 16 31.8 Q20 31 23.0 32 Q25.6 31.6 25.0 29 Q26.4 26 25.0 23 Q26.2 20 23.4 15.4 Z" ${fd}/>`;
    case 'bob': return `<path d="M8.4 15.4 Q6.6 22.4 8.4 25.4 Q12 26.2 16 25.6 Q20 26.2 23.6 25.4 Q25.4 22.4 23.6 15.4 Z" ${fd}/>`;
    case 'pony': return `<path d="M21.6 11.6 Q28.2 14.6 27.0 22.6 Q26.2 27.0 24.0 29.8 Q24.8 24.0 23.2 19.4 Z" ${f}/><path d="${BACK_SHORT}" ${fd}/>`;
    case 'twin': return twinTail(p, f) + mir(twinTail(p, f)) + `<path d="${BACK_SHORT}" ${fd}/>`;
    case 'side': return twinTail(p, f) + `<path d="${BACK_SHORT}" ${fd}/>`;
    case 'braids': return `<path d="${BACK_SHORT}" ${fd}/>`;
    case 'bun': return `<path d="${BACK_SHORT}" ${fd}/><circle cx="16" cy="9.2" r="3.0" ${f}/>`;
    case 'short': return `<path d="M8.8 15.4 Q8.0 21.6 9.8 23.6 L22.2 23.6 Q24.0 21.6 23.2 15.4 Z" ${fd}/>`;
    case 'wolf': return `<path d="M8.6 15.4 Q7.8 22 8.2 25.6 L9.8 24.2 L10.8 26.2 L12.4 24.2 L16 25.4 L19.6 24.2 L21.2 26.2 L22.2 24.2 L23.8 25.6 Q24.2 22 23.4 15.4 Z" ${fd}/>`;
    case 'tied': return `<path d="M20.6 20.4 Q24.6 22.4 24.0 27.0 Q22.4 25.0 20.4 23.8 Z" ${f}/><path d="M9.0 15.4 Q8.6 21 10.2 22.2 L21.8 22.2 Q23.4 21 23.0 15.4 Z" ${fd}/>`;
    default: return `<path d="M9.0 15.4 Q8.6 21 10.2 22.2 L21.8 22.2 Q23.4 21 23.0 15.4 Z" ${fd}/>`; // spiky / messy
  }
}

function twinTail(p: Pal, f: string): string {
  return `<path d="M10.0 12.6 Q3.4 15.0 4.0 22.6 Q4.4 28.6 7.0 32.4 Q6.4 26.2 8.0 20.6 Q8.8 17.4 11.0 15.0 Z" ${f}/><path d="M6.6 18.0 Q5.4 23 6.2 28" stroke="${p.hairLight}" stroke-width="0.5" fill="none" opacity="0.6"/>`;
}

/** 頭の髪（耳の付け根を隠す）と横の髪 */
function crownHair(l: PawnLook, p: Pal): string {
  const outline = l.hair === 'spiky' ? CROWN_SPIKY : l.hair === 'messy' || l.hair === 'wolf' ? CROWN_MESSY : CROWN_SMOOTH;
  const edge = BANG_EDGES[l.bangs] ?? BANG_EDGES.straight;
  let b = `<path d="${outline} ${edge}" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"/>`;
  // 天使の輪（つや）
  b += `<path d="M10.8 12.4 Q16 9.6 21.2 12.4" stroke="${p.hairLight}" stroke-width="0.8" fill="none" opacity="0.7" stroke-linecap="round"/>`;
  // 前髪の毛束の線
  b += `<path d="M13.4 12.4 Q13.0 14.6 12.8 16.4 M18.6 12.4 Q19.0 14.6 19.2 16.4 M16 11.6 Q15.9 13.6 16.0 15.0" stroke="${p.hairDark}" stroke-width="0.35" fill="none" opacity="0.7"/>`;
  const side = sideLock(l, p);
  if (side) b += side + mir(side);
  if (l.hair === 'braids') b += braid(p) + mir(braid(p));
  if (l.hair === 'twin' || l.hair === 'side') {
    const bow = `<path d="M9.4 12.0 L7.2 10.6 Q6.8 12.2 7.4 13.8 Z M9.4 12.0 L11.0 10.2 Q12.0 11.6 11.4 13.0 Z" fill="${p.accent}" stroke="${lineOf(parseInt(p.accent.slice(1), 16))}" stroke-width="0.3"/><circle cx="9.5" cy="12.1" r="0.7" fill="${p.accent}"/>`;
    b += bow + (l.hair === 'twin' ? mir(bow) : '');
  }
  if (l.ahoge) b += `<path d="M16.4 9.4 Q15.0 6.2 17.8 5.4 Q16.4 6.8 17.2 9.0" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.4"/>`;
  return b;
}

function sideLock(l: PawnLook, p: Pal): string {
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"`;
  switch (l.hair) {
    case 'long': case 'wave': case 'pony': case 'twin': case 'side':
      return `<path d="M8.8 15.6 Q7.6 21.6 8.2 26.4 Q9.4 25.4 10.4 26.6 Q10.6 21.8 10.8 18.0 Z" ${f}/>`;
    case 'hime': return `<path d="M8.6 15.6 L8.4 23.2 L11.4 23.2 L11.0 17.4 Z" ${f}/>`;
    case 'bob': return `<path d="M8.6 14.6 Q6.8 21.0 8.6 24.6 Q10.2 23.8 11.0 24.4 Q10.6 20.4 10.8 17.6 Z" ${f}/>`;
    case 'short': case 'braids': case 'bun': return `<path d="M8.8 15.6 Q8.0 20.0 9.0 22.8 Q10.0 22.0 10.8 22.6 Q10.6 19.6 10.8 17.6 Z" ${f}/>`;
    case 'wolf': return `<path d="M8.8 15.6 Q7.8 20.4 8.6 23.4 L9.8 22.0 L10.6 23.0 Q10.6 20 10.8 17.6 Z" ${f}/>`;
    default: return '';
  }
}

function braid(p: Pal): string {
  let b = '';
  for (let i = 0; i < 3; i++) b += `<ellipse cx="${(9.4 + i * 0.25).toFixed(2)}" cy="${(21.4 + i * 2.0).toFixed(1)}" rx="1.4" ry="1.25" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}"/>`;
  b += `<circle cx="10.0" cy="26.6" r="0.75" fill="${p.accent}"/><path d="M10.0 27.0 l-0.8 2.0 l1.6 0 Z" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.3"/>`;
  return b;
}

// ---------------------------------------------------------------------
// 顔（頭の座標）
// ---------------------------------------------------------------------
const FACE = 'M9.4 16.4 A6.6 6.6 0 0 1 22.6 16.4 Q22.7 20.4 20.0 22.1 Q18.0 23.2 16 23.2 Q14.0 23.2 12.0 22.1 Q9.3 20.4 9.4 16.4 Z';
const EX = 12.9, EY = 18.7;

/** 上まぶたの下がり具合（大きいほど眠たげ） */
const LID: Record<string, number> = { round: 0.45, tare: 0.8, tsuri: 0.7, jito: 1.35, sparkle: 0.45, normal: 0.8, hoso: 0 };

/** 目の開き（左目。外側が左） */
function eyeOpening(style: string): string {
  const cx = EX, cy = EY;
  const top = cy - 2.3 + (LID[style] ?? 0.8);
  const outY = cy - 0.5 + (style === 'tare' ? 0.7 : style === 'tsuri' ? -0.8 : 0);
  return `M${cx - 2.1} ${outY.toFixed(2)} Q${cx - 0.3} ${(top - 0.7).toFixed(2)} ${cx + 1.9} ${(cy - 0.5 + (LID[style] ?? 0.8) * 0.5).toFixed(2)} Q${cx + 2.1} ${cy + 1.6} ${cx + 0.6} ${cy + 2.5} Q${cx - 1.6} ${cy + 2.7} ${cx - 2.1} ${outY.toFixed(2)} Z`;
}

/** 左目（右目は反転して使う）。瞳は上下のグラデーション、上まぶたは太め */
function eyeSvg(l: PawnLook, sleep: boolean): string {
  const cx = EX, cy = EY;
  if (sleep) return `<path d="M${cx - 1.9} ${cy + 0.6} q1.9 1.4 3.8 0" stroke="${INK}" stroke-width="0.6" fill="none" stroke-linecap="round"/><path d="M${cx - 1.9} ${cy + 0.6} l-0.6 -0.3" stroke="${INK}" stroke-width="0.4" stroke-linecap="round"/>`;
  if (l.eyes === 'hoso') return `<path d="M${cx - 1.9} ${cy + 0.6} Q${cx} ${cy - 0.9} ${cx + 1.9} ${cy + 0.6}" stroke="${INK}" stroke-width="0.6" fill="none" stroke-linecap="round"/>`;
  const open = eyeOpening(l.eyes);
  const lid = LID[l.eyes] ?? 0.8;
  const top = cy - 2.3 + lid;
  const rx = l.fem ? 1.6 : 1.4, ry = 2.55;
  let b = `<path d="${open}" fill="#fbf6f4"/>`;
  b += `<g clip-path="url(#eo)">`;
  b += `<ellipse cx="${cx + 0.1}" cy="${cy + 0.45}" rx="${rx}" ry="${ry}" fill="url(#ig)"/>`;
  b += `<ellipse cx="${cx + 0.1}" cy="${cy + 0.1}" rx="${rx * 0.5}" ry="${ry * 0.48}" fill="${dark(l.eyeColor, 0.7)}" opacity="0.8"/>`;
  b += `<ellipse cx="${cx + 0.1}" cy="${cy + 0.45}" rx="${rx}" ry="${ry}" fill="none" stroke="${dark(l.eyeColor, 0.55)}" stroke-width="0.25"/>`;
  // まぶたの影
  b += `<path d="M${cx - 2.2} ${(top + 0.4).toFixed(2)} Q${cx - 0.3} ${(top - 0.2).toFixed(2)} ${cx + 2.0} ${(top + 0.8).toFixed(2)}" stroke="${dark(l.eyeColor, 0.6)}" stroke-width="0.9" fill="none" opacity="0.35"/>`;
  b += `</g>`;
  // 上まぶた（太め）と外側のまつげ
  const outY = cy - 0.5 + (l.eyes === 'tare' ? 0.7 : l.eyes === 'tsuri' ? -0.8 : 0);
  b += `<path d="M${cx - 2.3} ${(outY + 0.1).toFixed(2)} Q${cx - 0.3} ${(top - 0.75).toFixed(2)} ${cx + 2.0} ${(cy - 0.5 + lid * 0.5).toFixed(2)}" stroke="${INK}" stroke-width="${l.fem ? 0.75 : 0.6}" fill="none" stroke-linecap="round"/>`;
  if (l.fem) b += `<path d="M${cx - 2.2} ${(outY + 0.1).toFixed(2)} l-0.8 0.35 M${cx - 1.9} ${(outY - 0.25).toFixed(2)} l-0.7 -0.4" stroke="${INK}" stroke-width="0.35" stroke-linecap="round"/>`;
  // 下まつげ（うすく）
  b += `<path d="M${cx - 1.2} ${cy + 2.55} Q${cx} ${cy + 2.95} ${cx + 1.0} ${cy + 2.5}" stroke="${INK}" stroke-width="0.25" fill="none" opacity="0.55"/>`;
  return b;
}

/** 瞳のハイライト（左右とも同じ向き） */
function eyeHighlights(l: PawnLook, sleep: boolean): string {
  if (sleep || l.eyes === 'hoso') return '';
  const lid = LID[l.eyes] ?? 0.8;
  let b = '';
  for (const x of [EX, 32 - EX]) {
    const y = EY - 0.6 + lid * 0.55;
    b += `<ellipse cx="${(x - 0.55).toFixed(2)}" cy="${y.toFixed(2)}" rx="0.55" ry="0.7" fill="#fff"/>`;
    b += `<circle cx="${(x + 0.75).toFixed(2)}" cy="${(EY + 1.5).toFixed(2)}" r="0.32" fill="#fff" opacity="0.9"/>`;
    b += `<ellipse cx="${(x + 0.1).toFixed(2)}" cy="${(EY + 2.15).toFixed(2)}" rx="1.0" ry="0.4" fill="#fff" opacity="0.3"/>`;
    if (l.eyes === 'sparkle') b += `<path d="M${(x - 0.2).toFixed(2)} ${(EY + 0.6).toFixed(2)} l0.22 0.5 l0.5 0.22 l-0.5 0.22 l-0.22 0.5 l-0.22 -0.5 l-0.5 -0.22 l0.5 -0.22 Z" fill="#fff"/>`;
  }
  return b;
}

function eyeDefs(l: PawnLook): string {
  const c = l.eyeColor;
  return `<linearGradient id="ig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark(c, 0.55)}"/><stop offset="0.5" stop-color="${hex(c)}"/><stop offset="1" stop-color="${light(c, 0.55)}"/></linearGradient>` +
    `<clipPath id="eo"><path d="${eyeOpening(l.eyes)}"/></clipPath>`;
}

function mouthSvg(l: PawnLook, p: Pal): string {
  const s = `stroke="${p.skinLine}" stroke-width="0.42" fill="none" stroke-linecap="round"`;
  switch (l.mouth) {
    case 'flat': return `<path d="M15.4 22.0 h1.2" ${s}/>`;
    case 'cat': return `<path d="M15.0 21.8 q0.5 0.55 1.0 0 q0.5 0.55 1.0 0" ${s}/>`;
    case 'o': return `<ellipse cx="16" cy="22.0" rx="0.45" ry="0.38" fill="#c06878" stroke="${p.skinLine}" stroke-width="0.25"/>`;
    default: return `<path d="M15.3 21.8 q0.7 0.55 1.4 0" ${s}/>`;
  }
}

function faceParts(l: PawnLook, p: Pal, sleep: boolean, mask?: string): string {
  const e = eyeSvg(l, sleep);
  let b = e + mir(e) + eyeHighlights(l, sleep);
  b += `<ellipse cx="10.9" cy="20.8" rx="1.4" ry="0.65" fill="#ff8aa0" opacity="${l.fem ? 0.4 : 0.22}"/><ellipse cx="21.1" cy="20.8" rx="1.4" ry="0.65" fill="#ff8aa0" opacity="${l.fem ? 0.4 : 0.22}"/>`;
  if (mask) b += `<path d="M10.4 20.0 h11.2 v2.2 q-5.6 2.6 -11.2 0 Z" fill="${mask}" stroke="#00000044" stroke-width="0.3"/>`;
  else b += `<circle cx="16" cy="20.9" r="0.16" fill="${p.skinLine}" opacity="0.5"/>` + mouthSvg(l, p);
  return b;
}

function brows(l: PawnLook, p: Pal): string {
  const d = l.eyes === 'tsuri' ? `M11.4 15.6 q1.3 -0.2 2.6 0.4` : l.eyes === 'tare' ? `M11.4 15.4 q1.3 -0.5 2.6 -0.2` : `M11.4 15.6 q1.3 -0.5 2.6 0`;
  const s = `<path d="${d}" stroke="${p.hairLine}" stroke-width="${l.fem ? 0.35 : 0.55}" fill="none" stroke-linecap="round"/>`;
  return s + mir(s);
}

function hoodFront(hood: string): string {
  const ear = `<path d="M9.2 13.4 L8.4 5.6 L13.8 9.6 Z" fill="${hood}" stroke="#00000055" stroke-width="${HW}"/>`;
  return ear + mir(ear) + `<path d="M8.2 22.6 Q6.6 9.6 16 8.8 Q25.4 9.6 23.8 22.6 Q22.0 18.6 21.8 15.8 Q16 13.6 10.2 15.8 Q10.0 18.6 8.2 22.6 Z" fill="${hood}" stroke="#00000066" stroke-width="${HW}"/><path d="M8.2 22.6 Q9.6 25.2 12.0 25.0 L20.0 25.0 Q22.4 25.2 23.8 22.6" fill="${hood}"/><path d="M11 12.4 Q16 10.2 21 12.4" stroke="#ffffff" stroke-width="0.6" fill="none" opacity="0.2"/>`;
}

/** 頭巾の下からのぞく前髪 */
function crownHairBangsOnly(l: PawnLook, p: Pal): string {
  const edge = BANG_EDGES[l.bangs] ?? BANG_EDGES.straight;
  return `<path d="${CROWN_SMOOTH} ${edge}" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}"/>`;
}

// ---------------------------------------------------------------------
// 組み立て
// ---------------------------------------------------------------------
/** 前の絵（比べる用に残す） */
export function oldPawnSvg(a: PawnArt, o: PawnOpt = {}): string {
  if (o.bath) return bathSvg(a);
  if (o.dir === 'back') return backSvg(a, o);
  if (o.dir === 'side') return sideSvg(a, o);
  return frontSvg(a, o);
}

const SHADOW = `<ellipse cx="${BODY_CX}" cy="45.6" rx="5.6" ry="1.4" fill="#000" opacity="0.2"/>`;
const wrap = (defs: string, body: string) => svg(PAWN_W, PAWN_H, `<defs>${defs}</defs><g transform="translate(0 ${OFF_Y})">${body}</g>`);

function bodySvg(a: PawnArt, o: PawnOpt, g: BodyGeo, p: Pal): string {
  if (o.nude) return baseBody(g, p.skin);
  return dressedBody(g, p.skin, a.apparel ?? outfitApparel(a.look.outfit, a.outfit, p.accent));
}

function tailOf(a: PawnArt, p: Pal, g: BodyGeo, pos: 'front' | 'back' | 'side'): string {
  const sp = SPECIES_BY_KEY[a.species];
  return sp ? tailSvg(sp.tail, p, sp.tailTip !== undefined ? hex(sp.tailTip) : undefined, g, pos) : '';
}

function frontSvg(a: PawnArt, o: PawnOpt): string {
  const l = a.look, p = palette(a);
  const g = bodyGeo(l, 'front');
  const ears = earsSvg(l, p);
  let b = SHADOW + tailOf(a, p, g, 'front');
  if (o.pack) b += `<rect x="12.4" y="${29 - g.up}" width="5" height="7.4" rx="1.6" fill="${o.pack}" stroke="${LINE}" stroke-width="${LINE_W}"/>`;
  const hw = o.nude ? undefined : a.apparel;
  if (!o.hood) b += inHead(g.up, headwear(hw, 'front', 'behind') + backHair(l, p));
  b += bodySvg(a, o, g, p);
  if (o.pack) b += `<path d="M${g.cx - 2.4} ${g.shY} L${g.cx - 2.0} ${g.waistY + 1} M${g.cx + 2.4} ${g.shY} L${g.cx + 2.0} ${g.waistY + 1}" stroke="#6a4424" stroke-width="0.7"/>`;
  let h = `<path d="${FACE}" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="${HW}"/>` + brows(l, p);
  h += o.hood ? crownHairBangsOnly(l, p) + hoodFront(o.hood) : headwear(hw, 'front', 'back') + ears.under + crownHair(l, p) + headwear(hw, 'front', 'front') + ears.over;
  h += faceParts(l, p, !!o.sleep, o.mask);
  b += inHead(g.up, h);
  return wrap(bodyClips(g) + eyeDefs(l), b);
}

function backSvg(a: PawnArt, o: PawnOpt): string {
  const l = a.look, p = palette(a);
  const g = bodyGeo(l, 'back');
  const ears = earsSvg(l, p, true);
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"`;
  let b = SHADOW;
  const hw = o.nude ? undefined : a.apparel;
  if (!o.hood) b += inHead(g.up, headwear(hw, 'back', 'back') + ears.under);
  b += bodySvg(a, o, g, p);
  let h = '';
  if (o.hood) {
    h += `<circle cx="16" cy="16.2" r="7.4" fill="${o.hood}" stroke="#00000066" stroke-width="${HW}"/><path d="M8.4 20 Q9.6 25.4 12 25.4 L20 25.4 Q22.4 25.4 23.6 20 Z" fill="${o.hood}"/>`;
    const ear = `<path d="M9.2 13.4 L8.4 5.6 L13.8 9.6 Z" fill="${o.hood}" stroke="#00000055" stroke-width="${HW}"/>`;
    h += ear + mir(ear);
  } else {
    if (l.hair === 'pony') h += `<path d="M14.6 12.8 Q12.8 20 14.6 28.8 Q16 30 17.4 28.8 Q19.2 20 17.4 12.8 Z" ${f}/>`;
    else if (l.hair === 'twin' || l.hair === 'side') h += `<path d="M8.8 15.4 Q8.0 21.6 9.8 23.6 L22.2 23.6 Q24.0 21.6 23.2 15.4 Z" ${f}/>`;
    else h += backHair(l, { ...p, hairDark: p.hair });
    h += `<circle cx="16" cy="16.0" r="7.4" ${f}/>`;
    h += `<path d="M10.8 12.0 Q16 9.2 21.2 12.0" stroke="${p.hairLight}" stroke-width="0.8" fill="none" opacity="0.65" stroke-linecap="round"/>`;
    h += `<path d="M16 9.4 Q15.4 15 16 21" stroke="${p.hairDark}" stroke-width="0.4" fill="none" opacity="0.6"/>`;
    if (l.hair === 'twin' || l.hair === 'side') {
      h += twinTail(p, f) + (l.hair === 'twin' ? mir(twinTail(p, f)) : '');
      const bow = `<path d="M9.6 12.2 L7.4 10.8 Q7.0 12.4 7.6 14.0 Z M9.6 12.2 L11.2 10.4 Q12.2 11.8 11.6 13.2 Z" fill="${p.accent}"/>`;
      h += bow + (l.hair === 'twin' ? mir(bow) : '');
    }
    if (l.hair === 'pony' || l.hair === 'tied') h += `<circle cx="16" cy="${l.hair === 'pony' ? 13.2 : 20.6}" r="0.85" fill="${p.accent}"/>`;
    if (l.hair === 'bun') h += `<circle cx="16" cy="11.4" r="3.2" ${f}/><path d="M14 9.6 q2 -1 4 0" stroke="${p.accent}" stroke-width="0.8" fill="none"/>`;
    if (l.ahoge) h += `<path d="M16.4 9.2 Q15.0 6.0 17.8 5.2 Q16.4 6.6 17.2 8.8" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.4"/>`;
    h += headwear(hw, 'back', 'front') + ears.over + headwear(hw, 'back', 'behind');
  }
  if (o.mask) h += `<path d="M13.6 19.6 l-2.6 2.6 M18.4 19.6 l2.6 2.6" stroke="${o.mask}" stroke-width="1.1" stroke-linecap="round"/>`;
  b += inHead(g.up, h);
  if (o.pack) b += `<rect x="${g.cx - 3.6}" y="${29 - g.up}" width="7.2" height="7.4" rx="1.8" fill="${o.pack}" stroke="${LINE}" stroke-width="${LINE_W}"/><path d="M${g.cx - 3.2} ${31.6 - g.up} h6.4" stroke="#4a3018" stroke-width="0.5"/>`;
  b += tailOf(a, p, g, 'back');
  return wrap(bodyClips(g), b);
}

// ---------------------------------------------------------------------
// 横向き（右向き。左向きは描画側で反転）
// ---------------------------------------------------------------------
const SIDE_FACE = 'M9.8 16.4 A6.5 6.5 0 0 1 22.7 15.8 Q23.3 18.6 22.6 20.2 Q21.6 22.2 19.4 22.8 Q15.6 23.2 12.6 21.2 Z';
const SIDE_CROWN = 'M9.0 22.4 Q7.2 15.2 10.2 11.4 Q13.6 8.4 18.0 9.2 Q23.0 10.4 23.8 15.6 L22.8 17.0 Q21.8 15.4 20.8 15.6 L20.0 17.2 Q19.2 15.4 17.8 16.0 Q17.0 18.4 16.0 19.0 Q14.8 20.0 15.0 22.0 Q12.0 23.4 9.0 22.4 Z';

function sideSvg(a: PawnArt, o: PawnOpt): string {
  const l = a.look, p = palette(a);
  const g = bodyGeo(l, 'side');
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"`;
  const fd = `fill="${p.hairDark}" stroke="${p.hairLine}" stroke-width="${HW}" stroke-linejoin="round"`;
  let b = SHADOW + tailOf(a, p, g, 'side');
  if (o.pack) b += `<rect x="13.6" y="${29 - g.up}" width="4.6" height="7.8" rx="1.6" fill="${o.pack}" stroke="${LINE}" stroke-width="${LINE_W}"/>`;
  // 後ろ髪
  let bh = '';
  if (!o.hood) {
    if (['long', 'hime', 'wave'].includes(l.hair)) bh += `<path d="M9.0 15.4 Q6.0 24 7.2 31.2 L13.4 31.2 Q12.8 25 13.6 21.0 Z" ${fd}/>`;
    else if (l.hair === 'bob' || l.hair === 'wolf') bh += `<path d="M9.0 15.4 Q7.2 22 8.4 25.6 L14.4 25.0 Q13.6 22 14.4 19.0 Z" ${fd}/>`;
    else if (l.hair === 'pony') bh += `<path d="M9.6 13.0 Q4.4 16.0 5.2 23.6 Q5.8 27.6 7.8 29.8 Q7.4 23.4 9.8 18.4 Z" ${f}/>`;
    else if (l.hair === 'twin' || l.hair === 'side') bh += `<path d="M11.0 12.6 Q5.6 15.2 6.0 22.6 Q6.4 28.6 8.6 32.2 Q8.2 26.2 9.6 21.0 Q10.2 17.6 12.0 15.0 Z" ${f}/>`;
    else if (l.hair === 'tied') bh += `<path d="M10.0 19.6 Q6.0 21.0 6.4 26.0 Q7.8 24.2 10.2 23.4 Z" ${f}/>`;
    if (l.hair === 'bun') bh += `<circle cx="9.4" cy="12.0" r="3.0" ${f}/>`;
  }
  const hw = o.nude ? undefined : a.apparel;
  if (!o.hood) bh = headwear(hw, 'side', 'behind') + bh;
  b += inHead(g.up, bh);
  b += bodySvg(a, o, g, p);
  // 頭
  const droop = !!EAR_SHAPES[l.ear]?.droop;
  const earAt = (shape: string, x: number, y: number, rot: number, far: boolean, id: string) =>
    `<g transform="translate(${x} ${y}) rotate(${rot}) translate(-11 -12.6)">${earSvg(shape, far ? { ...p, hair: p.hairDark, inner: p.hairDark } : p, l.earSize, id, far, 17)}</g>`;
  const shape = l.ear === 'rabbitHalf' ? 'rabbit' : l.ear;
  let h = o.hood ? '' : headwear(hw, 'side', 'back');
  if (!o.hood && !droop) h += earAt(shape, 13.2, 12.4, l.ear === 'rabbitHalf' ? -60 : -22, true, 'sF') + earAt(shape, 15.8, 11.6, 6, false, 'sN');
  h += `<path d="${SIDE_FACE}" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="${HW}"/>`;
  h += `<path d="${SIDE_CROWN}" ${f}/>`;
  if (o.hood) {
    h += `<path d="M8.2 23.6 Q6.4 12.0 13.6 9.0 Q20.6 7.6 23.6 13.8 Q20.0 13.2 17.8 15.8 Q16.0 20 17.6 23.6 Q12.4 25.6 8.2 23.6 Z" fill="${o.hood}" stroke="#00000066" stroke-width="${HW}"/><path d="M10.4 12.0 L10.6 5.0 L14.6 9.4 Z M15.0 9.6 L18.0 3.6 L20.0 10.0 Z" fill="${o.hood}" stroke="#00000055" stroke-width="${HW}"/>`;
  } else {
    h += `<path d="M11.4 12.2 Q15.6 9.6 20.2 11.6" stroke="${p.hairLight}" stroke-width="0.8" fill="none" opacity="0.7" stroke-linecap="round"/>`;
    if (l.hair === 'braids') h += [0, 1, 2].map((i) => `<ellipse cx="${16.8 + i * 0.3}" cy="${22.2 + i * 2.0}" rx="1.3" ry="1.2" ${f}/>`).join('') + `<circle cx="17.6" cy="27.4" r="0.7" fill="${p.accent}"/>`;
    if (l.hair === 'twin' || l.hair === 'side') h += `<circle cx="11.2" cy="13.0" r="1.1" fill="${p.accent}"/>`;
    if (l.ahoge) h += `<path d="M17.0 9.4 Q15.8 6.2 18.4 5.4 Q17.0 6.8 17.8 9.0" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.4"/>`;
    h += headwear(hw, 'side', 'front');
    if (droop) h += `<g transform="translate(3.6 0)">${earSvg(l.ear, p, l.earSize, 'sD')}</g>`;
  }
  // 目（横顔は細め）と口
  const lid = LID[l.eyes] ?? 0.8;
  if (o.sleep) h += `<path d="M19.6 19.2 q1.2 1.0 2.4 0" stroke="${INK}" stroke-width="0.55" fill="none" stroke-linecap="round"/>`;
  else if (l.eyes === 'hoso') h += `<path d="M19.6 19.2 Q20.8 18.0 22.0 19.2" stroke="${INK}" stroke-width="0.55" fill="none" stroke-linecap="round"/>`;
  else {
    const top = EY - 2.0 + lid;
    h += `<path d="M19.8 ${top.toFixed(2)} L21.9 ${(top + 0.2).toFixed(2)} Q22.2 ${EY + 1.6} 21.2 ${EY + 2.4} Q20.0 ${EY + 2.2} 19.8 ${top.toFixed(2)} Z" fill="url(#ig)"/>`;
    h += `<circle cx="20.6" cy="${(top + 0.8).toFixed(2)}" r="0.42" fill="#fff"/>`;
    h += `<path d="M19.4 ${(top - 0.3).toFixed(2)} Q20.8 ${(top - 0.7).toFixed(2)} 22.1 ${(top + 0.1).toFixed(2)}" stroke="${INK}" stroke-width="${l.fem ? 0.65 : 0.5}" fill="none" stroke-linecap="round"/>`;
  }
  h += `<ellipse cx="20.2" cy="20.8" rx="1.2" ry="0.6" fill="#ff8aa0" opacity="${l.fem ? 0.4 : 0.22}"/>`;
  if (o.mask) h += `<path d="M17.6 19.8 h6.0 q0.4 1.8 -0.6 3.0 q-3.0 1.0 -5.4 -0.4 Z" fill="${o.mask}"/>`;
  else h += `<path d="M21.6 21.8 q0.5 0.35 1.0 0" stroke="${p.skinLine}" stroke-width="0.42" fill="none" stroke-linecap="round"/>`;
  b += inHead(g.up, h);
  return wrap(bodyClips(g) + eyeDefs(l), b);
}

// ---------------------------------------------------------------------
// 温泉（肩までお湯。頭に手ぬぐい）
// ---------------------------------------------------------------------
function bathSvg(a: PawnArt): string {
  const l = a.look, p = palette(a);
  const ears = earsSvg(l, p);
  let h = `<circle cx="16" cy="10.4" r="2.8" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="${HW}"/>`;
  h += `<path d="${FACE}" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="${HW}"/>`;
  h += ears.under + crownHair({ ...l, hair: l.hair === 'spiky' || l.hair === 'messy' ? l.hair : 'short', ahoge: false }, p) + ears.over;
  h += `<path d="M11.6 10.4 q4.4 -2.4 8.8 0 l-0.7 -2.4 q-3.7 -1.6 -7.4 0 Z" fill="#ffffff" stroke="#c8c8d4" stroke-width="0.4"/>`;
  h += `<path d="M11.2 19.4 q1.7 -1.5 3.4 0 M17.4 19.4 q1.7 -1.5 3.4 0" stroke="${INK}" stroke-width="0.6" fill="none" stroke-linecap="round"/>`;
  h += '<ellipse cx="10.9" cy="20.8" rx="1.5" ry="0.75" fill="#ff7088" opacity="0.6"/><ellipse cx="21.1" cy="20.8" rx="1.5" ry="0.75" fill="#ff7088" opacity="0.6"/>';
  h += `<path d="M15.3 21.9 q0.7 0.6 1.4 0" stroke="${p.skinLine}" stroke-width="0.45" fill="none" stroke-linecap="round"/>`;
  let b = `<path d="M15.2 29.4 q4.8 -3.4 9.6 0 v3 h-9.6 Z" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="${LINE_W}"/>`;
  b += inHead(0, h);
  b += '<path d="M8 30.4 q3 -1.4 6 0 t6 0 t6 0 t6 0 q2 2.5 -2 4.2 h-20 q-4 -1.7 -2 -4.2 Z" fill="#7ccbdb" opacity="0.95"/>';
  b += '<path d="M11 31.0 q2.5 -1.1 5 0 M23 31.0 q2.5 -1.1 5 0" stroke="#c8f0f8" stroke-width="0.8" fill="none" opacity="0.9"/>';
  // 立ち姿より下へ（頭がマスの真ん中あたりに来るように）
  return svg(PAWN_W, PAWN_H, `<g transform="translate(0 ${OFF_Y + 14})">${b}</g>`);
}

// ---------------------------------------------------------------------
// 新しい絵（pawn2）への切り替え
// ---------------------------------------------------------------------

/** ふだん着（look.outfit）→ 新しい絵の服のキー。男性用の服の絵はまだないので仮のもの */
const OUTFIT_WEAR: Record<string, string[]> = {
  gothic: ['gothicdress'],
  lolita: ['blouse', 'jumperskirt'],
  witch: ['witchdress'],
  vest: ['dressshirt', 'shorts'],
  coat: ['duffle', 'pants'],
};
export const outfitWear = (style: string): string[] => OUTFIT_WEAR[style] ?? OUTFIT_WEAR.gothic;

/** 人型キャラの絵（新しい絵 pawn2）。温泉は肩から上だけ湯から出す */
export function pawnSvg(a: PawnArt, o: PawnOpt = {}): string {
  const wear = a.wear ?? outfitWear(a.look.outfit);
  if (o.bath) {
    const inner = pawn2Svg({ look: a.look, species: a.species }, { nude: true, sleep: true }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    const water = '<path d="M6 33.8 q3.5 -1.6 7 0 t7 0 t7 0 t7 0 q2.4 2.8 -2.2 4.8 h-23.6 q-4.6 -2 -2.2 -4.8 Z" fill="#7ccbdb" opacity="0.95"/>'
      + '<path d="M10 34.4 q2.8 -1.2 5.6 0 M24 34.4 q2.8 -1.2 5.6 0" stroke="#c8f0f8" stroke-width="0.9" fill="none" opacity="0.9"/>';
    return svg(PAWN_W, PAWN_H, `<g transform="translate(0 16)"><clipPath id="bathClip"><rect x="-10" y="-20" width="60" height="54.6"/></clipPath><g clip-path="url(#bathClip)">${inner}</g>${water}</g>`);
  }
  return pawn2Svg({ look: a.look, species: a.species, wear }, { dir: o.dir, sleep: o.sleep, nude: o.nude });
}
