/**
 * けもみみの人型キャラ（住人・行商人・人型の敵）。約3.2頭身。
 * 座標は 32×52 の viewBox（足元 y=50、頭のてっぺん y≈10、耳はその上）。
 * 重ね順（正面）: しっぽ → 後ろ髪・ツインテール → 脚・体・腕 → 顔 → 立ち耳 → 頭の髪（耳の付け根を隠す）→ 横の髪 → 垂れ耳 → 顔のパーツ
 */
import type { PawnLook } from '../../data/looks';
import { EAR_SHAPES } from '../../data/looks';
import { SPECIES_BY_KEY, type TailKind } from '../../data/species';
import { hex, mix, svg } from './svg';

export const PAWN_W = 32;
export const PAWN_H = 52;
/** キャラの大きさの設定（localStorage のキー） */
export const PAWN_SCALE_KEY = 'rimpocket.pawnScale';
/** 足元の y */
export const PAWN_FOOT = 50;

export interface PawnArt {
  look: PawnLook;
  species: string;
  outfit: string;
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
}

const INK = '#3a2628';
const MIR = 'matrix(-1 0 0 1 32 0)';
const mir = (s: string) => `<g transform="${MIR}">${s}</g>`;
const dark = (c: number, t: number) => mix(c, 0x1a1018, t);
const light = (c: number, t: number) => mix(c, 0xffffff, t);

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
  outfitDark: string;
  accent: string;
}

function palette(a: PawnArt): Pal {
  const l = a.look;
  const sp = SPECIES_BY_KEY[a.species];
  const o = parseInt(a.outfit.slice(1), 16);
  return {
    hair: hex(l.hairColor),
    hairLine: dark(l.hairColor, 0.55),
    hairDark: dark(l.hairColor, 0.22),
    hairLight: light(l.hairColor, 0.45),
    skin: hex(l.skin),
    skinLine: dark(l.skin, 0.55),
    inner: hex(sp?.earInner ?? 0xf4b8c8),
    tip: l.earTip !== undefined ? hex(l.earTip) : undefined,
    outfit: a.outfit,
    outfitDark: dark(o, 0.3),
    accent: hex(l.accent),
  };
}

// ---------------------------------------------------------------------
// 耳（左耳の形。右耳は左右反転）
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

/** 片耳（左）。back=後ろ姿（内側は見えない） */
function earSvg(shape: string, p: Pal, size: number, id: string, back = false, rot = 0): string {
  const e = EARS[shape] ?? EARS.cat;
  const tr = `translate(${e.bx} ${e.by}) rotate(${rot}) scale(${size}) translate(${-e.bx} ${-e.by})`;
  const droop = !!EAR_SHAPES[shape]?.droop;
  const outerFill = back || droop ? p.hairDark : p.hair;
  let b = `<path d="${e.outer}" fill="${outerFill}" stroke="${p.hairLine}" stroke-width="0.55" stroke-linejoin="round"/>`;
  if (p.tip && e.tipY) b += `<rect x="0" y="-4" width="32" height="${e.tipY + 4}" fill="${p.tip}" clip-path="url(#${id})"/>`;
  if (!back && e.inner) {
    b += `<path d="${e.inner}" fill="${p.inner}"/>`;
    // 耳の中のふわふわ
    b += `<path d="M${e.bx - 1.4} ${e.by - 0.6} q0.6 -2.2 2.0 -3.0 M${e.bx - 0.4} ${e.by - 0.4} q0.6 -1.6 1.8 -2.0" stroke="#ffffff" stroke-width="0.5" fill="none" opacity="0.85" stroke-linecap="round"/>`;
  }
  if (e.extra) {
    if (e.extra.startsWith('<flap>')) b += `<path d="${e.extra.slice(6)}" fill="${p.hairDark}" stroke="${p.hairLine}" stroke-width="0.5"/>`;
    else b += `<path d="${e.extra}" fill="none" stroke="${droop ? p.inner : p.hairLine}" stroke-width="${droop ? 0.9 : 0.45}" opacity="0.7" stroke-linecap="round"/>`;
  }
  const clip = p.tip && e.tipY ? `<clipPath id="${id}"><path d="${e.outer}"/></clipPath>` : '';
  return `${clip}<g transform="${tr}">${b}</g>`;
}

/** 両耳。垂れ耳は髪の上（droop）、立ち耳は髪の下 */
function earsSvg(l: PawnLook, p: Pal, back = false): { under: string; over: string } {
  const droop = !!EAR_SHAPES[l.ear]?.droop;
  let s: string;
  if (l.ear === 'rabbitHalf') s = earSvg('rabbit', p, l.earSize, 'eL', back) + mir(earSvg('rabbit', p, l.earSize * 0.95, 'eR', back, -62));
  else s = earSvg(l.ear, p, l.earSize, 'eL', back) + mir(earSvg(l.ear, p, l.earSize, 'eL2', back));
  return droop ? { under: '', over: s } : { under: s, over: '' };
}

// ---------------------------------------------------------------------
// しっぽ
// ---------------------------------------------------------------------
function tailSvg(kind: TailKind, p: Pal, tipColor: string | undefined, pos: 'side' | 'center' | 'left'): string {
  const tr = pos === 'center' ? 'translate(-4.2 -1)' : pos === 'left' ? MIR : '';
  let b = '';
  if (kind === 'cat') {
    const d = 'M19.6 37 Q27 37.6 26.6 30.4 Q26.4 28 28.2 27.2';
    b = `<path d="${d}" stroke="${p.hairLine}" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${p.hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    if (p.tip) b += `<path d="M26.5 28.6 Q26.6 27.6 28.2 27.2" stroke="${p.tip}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  } else if (kind === 'fox') {
    b = `<path d="M18.4 38.4 Q29.4 40.4 29.2 29.0 Q28.4 25.8 25.8 24.4 Q24.6 31.4 18.4 35.4 Z" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6"/>`;
    b += `<path d="M29.2 29.0 Q28.4 25.8 25.8 24.4 Q25.6 27.6 27.0 30.4 Q28.4 30.2 29.2 29.0 Z" fill="${tipColor ?? '#ffffff'}"/>`;
    b += `<path d="M21 36.4 Q25.6 35 26.4 30.6" stroke="${p.hairDark}" stroke-width="0.5" fill="none" opacity="0.6"/>`;
  } else if (kind === 'rabbit') {
    b = `<circle cx="21.2" cy="37" r="2.3" fill="${light(parseInt(p.hair.slice(1), 16), 0.35)}" stroke="${p.hairLine}" stroke-width="0.5"/>`;
  } else {
    const d = 'M19.6 36.6 Q26.4 36.6 26.0 30.6 Q24.2 32.4 22.4 31.4';
    b = `<path d="${d}" stroke="${p.hairLine}" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${p.hair}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  return tr ? `<g transform="${tr}">${b}</g>` : b;
}

// ---------------------------------------------------------------------
// 髪（正面）
// ---------------------------------------------------------------------
const CROWN_SMOOTH = 'M8.6 20.4 Q7.8 9.6 16 9.2 Q24.2 9.6 23.4 20.4';
const CROWN_SPIKY = 'M8.6 20.4 L7.8 15.2 L9.2 14.4 L8.4 11.4 L11.0 11.8 L11.4 8.8 L13.8 10.0 L15.6 7.6 L17.2 9.8 L19.8 8.4 L20.2 11.0 L23.0 10.6 L22.6 13.6 L24.2 14.6 L23.4 20.4';
const CROWN_MESSY = 'M8.6 20.4 Q7.4 15.0 8.8 12.6 L7.8 11.6 Q10.0 9.4 12.6 9.6 L12.4 8.4 Q16 8.2 18.6 9.2 L19.8 8.2 Q22.8 9.8 23.2 12.6 L24.4 13.2 Q23.8 16.4 23.4 20.4';

const BANG_EDGES: Record<string, string> = {
  straight: 'L22.2 20.2 L21.8 17.0 L19.8 17.4 L18.8 16.6 L17.0 17.4 L15.8 16.6 L14.0 17.4 L12.8 16.6 L10.6 17.2 L10.0 20.2 Z',
  swept: 'L22.4 20.2 L22.0 17.8 Q18.4 18.2 15.4 15.6 Q14.8 17.2 12.4 17.0 Q13.4 16.0 13.6 14.8 Q11.8 16.6 10.2 17.6 L9.8 20.2 Z',
  split: 'L22.4 20.2 L22.0 18.0 Q18.8 17.0 16.6 13.2 L16 12.8 L15.4 13.2 Q13.2 17.0 10.0 18.0 L9.6 20.2 Z',
  airy: 'L22.2 20.2 L21.6 17.6 L20.4 17.6 L19.6 15.4 L18.6 17.6 L17.4 15.2 L16.2 17.8 L15.0 15.2 L13.8 17.6 L12.8 15.4 L11.8 17.6 L10.4 17.6 L9.8 20.2 Z',
};

/** 後ろ髪（体の後ろ）。front=正面から見たとき */
function backHair(l: PawnLook, p: Pal): string {
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6" stroke-linejoin="round"`;
  const fd = `fill="${p.hairDark}" stroke="${p.hairLine}" stroke-width="0.6" stroke-linejoin="round"`;
  switch (l.hair) {
    case 'long': return `<path d="M8.6 15.4 Q6.6 30 8.0 39.6 L10.6 38.6 L12.6 39.8 L16 38.8 L19.4 39.8 L21.4 38.6 L24.0 39.6 Q25.4 30 23.4 15.4 Z" ${fd}/>`;
    case 'hime': return `<path d="M8.6 15.4 Q7.0 30 7.8 39.4 L24.2 39.4 Q25.0 30 23.4 15.4 Z" ${fd}/>`;
    case 'wave': return `<path d="M8.6 15.4 Q6.0 22 7.4 26 Q5.8 30 7.4 34 Q6.4 37.6 9.0 39.8 Q12 38.4 16 39.6 Q20 38.4 23.0 39.8 Q25.6 37.6 24.6 34 Q26.2 30 24.6 26 Q26.0 22 23.4 15.4 Z" ${fd}/>`;
    case 'bob': return `<path d="M8.6 15.4 Q6.8 22.4 8.6 25.4 Q12 26.2 16 25.6 Q20 26.2 23.4 25.4 Q25.2 22.4 23.4 15.4 Z" ${fd}/>`;
    case 'pony': return `<path d="M21.6 11.6 Q28.4 15.6 27.0 26.4 Q26.0 31.6 23.6 34.4 Q24.8 27.6 23.2 20.4 Z" ${f}/><path d="M9.0 15.4 Q8.4 21.4 10.4 23.0 L21.6 23.0 Q23.6 21.4 23.0 15.4 Z" ${fd}/>`;
    case 'twin': return twinTail(p, f) + mir(twinTail(p, f)) + `<path d="M9.0 15.4 Q8.4 21.4 10.4 23.0 L21.6 23.0 Q23.6 21.4 23.0 15.4 Z" ${fd}/>`;
    case 'side': return twinTail(p, f) + `<path d="M9.0 15.4 Q8.4 21.4 10.4 23.0 L21.6 23.0 Q23.6 21.4 23.0 15.4 Z" ${fd}/>`;
    case 'braids': case 'bun': return `<path d="M9.0 15.4 Q8.4 21.4 10.4 23.0 L21.6 23.0 Q23.6 21.4 23.0 15.4 Z" ${fd}/>` + (l.hair === 'bun' ? `<circle cx="16" cy="9.4" r="3.2" ${f}/>` : '');
    case 'short': return `<path d="M8.8 15.4 Q8.0 21.6 9.8 23.6 L22.2 23.6 Q24.0 21.6 23.2 15.4 Z" ${fd}/>`;
    case 'wolf': return `<path d="M8.6 15.4 Q7.8 22 8.2 25.6 L9.8 24.2 L10.8 26.2 L12.4 24.2 L16 25.4 L19.6 24.2 L21.2 26.2 L22.2 24.2 L23.8 25.6 Q24.2 22 23.4 15.4 Z" ${fd}/>`;
    case 'tied': return `<path d="M20.6 20.4 Q24.6 22.4 24.0 27.6 Q22.4 25.4 20.4 24.0 Z" ${f}/><path d="M9.0 15.4 Q8.6 21 10.2 22.2 L21.8 22.2 Q23.4 21 23.0 15.4 Z" ${fd}/>`;
    default: return `<path d="M9.0 15.4 Q8.6 21 10.2 22.2 L21.8 22.2 Q23.4 21 23.0 15.4 Z" ${fd}/>`; // spiky / messy
  }
}

function twinTail(p: Pal, f: string): string {
  return `<path d="M10.0 12.6 Q3.4 15.4 4.2 25.0 Q4.6 32.6 7.4 37.6 Q6.6 29.2 8.4 22.0 Q9.0 17.8 11.0 15.0 Z" ${f}/><path d="M7.0 18.4 Q5.6 25 6.6 31" stroke="${p.hairLight}" stroke-width="0.6" fill="none" opacity="0.6"/>`;
}

/** 頭の髪（耳の付け根を隠す）と横の髪 */
function crownHair(l: PawnLook, p: Pal): string {
  const outline = l.hair === 'spiky' ? CROWN_SPIKY : l.hair === 'messy' || l.hair === 'wolf' ? CROWN_MESSY : CROWN_SMOOTH;
  const edge = BANG_EDGES[l.bangs] ?? BANG_EDGES.straight;
  let b = `<path d="${outline} ${edge}" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6" stroke-linejoin="round"/>`;
  // 天使の輪（つや）
  b += `<path d="M11.0 12.6 Q16 10.0 21.0 12.6" stroke="${p.hairLight}" stroke-width="0.9" fill="none" opacity="0.75" stroke-linecap="round"/>`;
  // 前髪の毛束の線
  b += `<path d="M13.4 12.4 Q13.0 14.6 12.8 16.4 M18.6 12.4 Q19.0 14.6 19.2 16.4" stroke="${p.hairDark}" stroke-width="0.4" fill="none" opacity="0.7"/>`;
  // 横の髪（顔の両わき）
  const side = sideLock(l, p);
  if (side) b += side + mir(side);
  if (l.hair === 'braids') b += braid(p) + mir(braid(p));
  if (l.hair === 'twin' || l.hair === 'side') {
    const bow = `<path d="M9.4 12.0 L7.4 10.8 L7.6 13.6 Z M9.4 12.0 L11.0 10.4 L11.4 13.0 Z" fill="${p.accent}" stroke="#00000044" stroke-width="0.4"/><circle cx="9.5" cy="12.1" r="0.8" fill="${p.accent}"/>`;
    b += bow + (l.hair === 'twin' ? mir(bow) : '');
  }
  if (l.ahoge) b += `<path d="M16.4 9.6 Q15.0 6.4 17.8 5.6 Q16.4 7.0 17.2 9.2" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.5"/>`;
  return b;
}

function sideLock(l: PawnLook, p: Pal): string {
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.55" stroke-linejoin="round"`;
  switch (l.hair) {
    case 'long': case 'wave': case 'pony': case 'twin': case 'side':
      return `<path d="M8.8 15.6 Q7.8 21.6 8.4 27.0 Q9.4 26.0 10.4 27.2 Q10.6 22.0 10.8 18.0 Z" ${f}/>`;
    case 'hime': return `<path d="M8.6 15.6 L8.6 23.6 L11.4 23.6 L11.0 17.4 Z" ${f}/>`;
    case 'bob': return `<path d="M8.6 14.6 Q7.0 21.0 8.8 24.6 Q10.2 23.8 11.0 24.4 Q10.6 20.4 10.8 17.6 Z" ${f}/>`;
    case 'short': case 'braids': case 'bun': return `<path d="M8.8 15.6 Q8.2 20.0 9.2 22.8 Q10.0 22.0 10.8 22.6 Q10.6 19.6 10.8 17.6 Z" ${f}/>`;
    case 'wolf': return `<path d="M8.8 15.6 Q8.0 20.4 8.8 23.4 L9.8 22.0 L10.6 23.0 Q10.6 20 10.8 17.6 Z" ${f}/>`;
    default: return '';
  }
}

function braid(p: Pal): string {
  let b = '';
  for (let i = 0; i < 4; i++) b += `<ellipse cx="${(9.6 + i * 0.25).toFixed(2)}" cy="${(21.6 + i * 2.4).toFixed(1)}" rx="1.5" ry="1.4" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.5"/>`;
  b += `<circle cx="10.5" cy="30.6" r="0.8" fill="${p.accent}"/><path d="M10.5 31.2 l-0.8 2.2 l1.6 0 Z" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.4"/>`;
  return b;
}

// ---------------------------------------------------------------------
// 顔
// ---------------------------------------------------------------------
const FACE = 'M9.6 16.6 A6.4 6.4 0 0 1 22.4 16.6 Q22.4 20.6 19.6 22.0 Q17.8 23.0 16 23.0 Q14.2 23.0 12.4 22.0 Q9.6 20.6 9.6 16.6 Z';
const EY = 18.6;

/** 左目（外側が左）。右目は反転して使う */
function eyeSvg(style: string, eyeColor: number, sleep: boolean, fem: boolean): string {
  const cx = 13.2, cy = EY;
  const c = hex(eyeColor), cd = dark(eyeColor, 0.55);
  const lw = fem ? 0.8 : 0.65;
  if (sleep) return `<path d="M${cx - 1.6} ${cy} q1.6 1.3 3.2 0" stroke="${INK}" stroke-width="0.7" fill="none" stroke-linecap="round"/>`;
  if (style === 'hoso') return `<path d="M${cx - 1.6} ${cy + 0.3} Q${cx} ${cy - 1.0} ${cx + 1.6} ${cy + 0.3}" stroke="${INK}" stroke-width="0.7" fill="none" stroke-linecap="round"/>`;
  let rx = fem ? 1.5 : 1.2, ry = fem ? 2.05 : 1.6, iy = cy + 0.25;
  let lash = `M${cx - 1.85} ${cy - 1.3} Q${cx} ${cy - 2.6} ${cx + 1.85} ${cy - 1.3}`;
  if (style === 'tare') lash = `M${cx - 1.9} ${cy - 0.4} Q${cx - 0.6} ${cy - 2.2} ${cx + 1.6} ${cy - 1.6}`;
  else if (style === 'tsuri') { lash = `M${cx - 1.9} ${cy - 2.0} Q${cx - 0.4} ${cy - 2.0} ${cx + 1.6} ${cy - 0.9}`; ry -= 0.15; }
  else if (style === 'jito') { lash = `M${cx - 1.7} ${cy - 0.3} L${cx + 1.7} ${cy - 0.3}`; ry = 1.15; iy = cy + 0.85; }
  else if (style === 'normal') lash = `M${cx - 1.5} ${cy - 1.1} Q${cx} ${cy - 1.8} ${cx + 1.5} ${cy - 1.1}`;
  let b = `<ellipse cx="${cx}" cy="${iy}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  b += `<ellipse cx="${cx}" cy="${iy + ry * 0.3}" rx="${rx * 0.55}" ry="${ry * 0.55}" fill="${cd}"/>`;
  b += `<path d="${lash}" stroke="${INK}" stroke-width="${lw}" fill="none" stroke-linecap="round"/>`;
  if (fem && style !== 'jito') b += `<path d="M${cx - 1.6} ${style === 'tare' ? cy - 0.5 : cy - 1.3} l-0.7 -0.5" stroke="${INK}" stroke-width="0.5" stroke-linecap="round"/>`;
  return b;
}

function eyeHighlights(style: string, sleep: boolean, xs: number[]): string {
  if (sleep || style === 'hoso') return '';
  const y = style === 'jito' ? EY + 0.4 : EY - 0.4;
  let b = '';
  for (const x of xs) {
    b += `<circle cx="${x - 0.45}" cy="${y}" r="0.5" fill="#fff"/><circle cx="${x + 0.45}" cy="${y + 1.2}" r="0.25" fill="#fff" opacity="0.85"/>`;
    if (style === 'sparkle') b += `<path d="M${x + 0.4} ${y + 0.4} l0.25 0.55 l0.55 0.25 l-0.55 0.25 l-0.25 0.55 l-0.25 -0.55 l-0.55 -0.25 l0.55 -0.25 Z" fill="#fff"/>`;
  }
  return b;
}

function faceParts(l: PawnLook, p: Pal, sleep: boolean, mask?: string): string {
  const e = eyeSvg(l.eyes, l.eyeColor, sleep, l.fem);
  let b = e + mir(e) + eyeHighlights(l.eyes, sleep, [13.2, 18.8]);
  // 眉（前髪に隠れることが多い）
  b += `<ellipse cx="11.0" cy="20.4" rx="1.3" ry="0.7" fill="#ff8a9a" opacity="${l.fem ? 0.45 : 0.25}"/><ellipse cx="21.0" cy="20.4" rx="1.3" ry="0.7" fill="#ff8a9a" opacity="${l.fem ? 0.45 : 0.25}"/>`;
  if (mask) b += `<path d="M10.6 19.8 h10.8 v2.2 q-5.4 2.6 -10.8 0 Z" fill="${mask}" stroke="#00000044" stroke-width="0.4"/>`;
  else b += `<path d="M15.3 21.4 q0.7 0.5 1.4 0" stroke="${p.skinLine}" stroke-width="0.55" fill="none" stroke-linecap="round"/>`;
  return b;
}

function brows(l: PawnLook, p: Pal): string {
  const w = l.fem ? 0.45 : 0.7;
  const d = l.eyes === 'tsuri' ? `M11.8 15.8 q1.3 -0.2 2.6 0.5` : l.eyes === 'tare' ? `M11.8 15.6 q1.3 -0.5 2.6 -0.2` : `M11.8 15.8 q1.3 -0.6 2.6 0`;
  const s = `<path d="${d}" stroke="${p.hairLine}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  return s + mir(s);
}

// ---------------------------------------------------------------------
// 体（正面・背面）
// ---------------------------------------------------------------------
/** legs は持ち上げない（legTop は画面上の腰の高さ）、torso は上半身と一緒に持ち上げる */
function bodyFront(l: PawnLook, p: Pal, legTop: number, back: boolean): { legs: string; torso: string } {
  const bw = l.build * 0.55;
  let b = '';
  // 脚
  if (l.fem) {
    const lw = 2.0 + l.build * 0.3;
    for (const x of [14.4, 17.6]) {
      b += `<rect x="${x - lw / 2}" y="${legTop}" width="${lw}" height="${49.2 - legTop}" rx="0.9" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.4"/>`;
      b += `<rect x="${x - lw / 2}" y="44" width="${lw}" height="5.2" fill="${p.outfitDark}"/>`;
      b += `<ellipse cx="${x}" cy="49.4" rx="1.6" ry="0.9" fill="#4a3428"/>`;
    }
  } else {
    const lw = 2.7 + l.build * 0.35;
    for (const x of [14.2, 17.8]) {
      b += `<rect x="${x - lw / 2}" y="${legTop}" width="${lw}" height="${49.0 - legTop}" rx="0.8" fill="#5a4a46" stroke="#2a2022" stroke-width="0.4"/>`;
      b += `<ellipse cx="${x}" cy="49.3" rx="1.8" ry="1.0" fill="#3a2a22"/>`;
    }
  }
  const legs = b;
  b = '';
  // 腕（服の袖＋手）
  const sw = (l.fem ? 4.3 : 5.0) + bw;
  const arm = `<path d="M${16 - sw + 0.4} 24.6 Q${16 - sw - 0.9} 27.0 ${16 - sw - 0.6} 29.6" stroke="#00000055" stroke-width="${l.fem ? 2.7 : 3.2}" fill="none" stroke-linecap="round"/><path d="M${16 - sw + 0.4} 24.6 Q${16 - sw - 0.9} 27.0 ${16 - sw - 0.6} 29.6" stroke="${p.outfit}" stroke-width="${l.fem ? 2.0 : 2.5}" fill="none" stroke-linecap="round"/><circle cx="${16 - sw - 0.5}" cy="31.0" r="1.15" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.4"/>`;
  b += arm + mir(arm);
  // 胴
  if (l.fem) {
    const ww = 3.0 + bw, sk = 5.8 + bw;
    b += `<path d="M${16 - sw} 24.2 Q16 22.8 ${16 + sw} 24.2 L${16 + ww} 30.2 L${16 + sk} 37.6 Q16 38.8 ${16 - sk} 37.6 L${16 - ww} 30.2 Z" fill="${p.outfit}" stroke="#00000055" stroke-width="0.5" stroke-linejoin="round"/>`;
    b += `<path d="M${16 - ww - 0.2} 30.2 H${16 + ww + 0.2}" stroke="${p.outfitDark}" stroke-width="1"/>`;
    b += `<path d="M${16 - sk + 0.6} 36.6 Q16 37.8 ${16 + sk - 0.6} 36.6" stroke="#ffffff" stroke-width="0.6" fill="none" opacity="0.55"/>`;
    if (!back) b += `<path d="M14.0 23.4 L16 25.6 L18.0 23.4" fill="#ffffff" opacity="0.9"/><path d="M15.2 25.0 L16 26.4 L16.8 25.0 Z" fill="${p.accent}"/>`;
  } else {
    const hw = 4.8 + bw;
    b += `<path d="M${16 - sw} 24.2 Q16 22.8 ${16 + sw} 24.2 L${16 + hw} 36.4 Q16 37.2 ${16 - hw} 36.4 Z" fill="${p.outfit}" stroke="#00000055" stroke-width="0.5" stroke-linejoin="round"/>`;
    b += `<path d="M${16 - hw + 0.4} 32.6 H${16 + hw - 0.4}" stroke="#4a3428" stroke-width="1.1"/>`;
    if (!back) b += `<path d="M14.2 23.4 L16 26.0 L17.8 23.4" stroke="#ffffff" stroke-width="0.8" fill="none" opacity="0.7"/><rect x="15.4" y="32.0" width="1.2" height="1.2" fill="#d8b040"/>`;
  }
  // 首
  b += `<rect x="14.9" y="21.8" width="2.2" height="2.2" fill="${p.skin}"/>`;
  return { legs, torso: b };
}

// ---------------------------------------------------------------------
// 組み立て
// ---------------------------------------------------------------------
export function pawnSvg(a: PawnArt, o: PawnOpt = {}): string {
  if (o.bath) return bathSvg(a);
  if (o.dir === 'back') return backSvg(a, o);
  if (o.dir === 'side') return sideSvg(a, o);
  return frontSvg(a, o);
}

const SHADOW = `<ellipse cx="16" cy="50" rx="6.5" ry="1.6" fill="#000" opacity="0.2"/>`;

/** 背の高さで上半身をずらす */
function lift(l: PawnLook): { up: number; legTop: number } {
  const up = l.height * 1.3;
  return { up, legTop: (l.fem ? 36.6 : 35.6) - up };
}

function hoodFront(hood: string): string {
  const ear = `<path d="M9.2 13.4 L9.6 6.6 L13.8 10.2 Z" fill="${hood}" stroke="#00000055" stroke-width="0.5"/>`;
  return ear + mir(ear) + `<path d="M8.4 22.6 Q6.8 9.8 16 9.0 Q25.2 9.8 23.6 22.6 Q22.0 18.6 21.8 15.8 Q16 13.6 10.2 15.8 Q10.0 18.6 8.4 22.6 Z" fill="${hood}" stroke="#00000066" stroke-width="0.6"/><path d="M8.4 22.6 Q9.6 25.2 12.0 25.0 L20.0 25.0 Q22.4 25.2 23.6 22.6" fill="${hood}"/><path d="M11 12.4 Q16 10.2 21 12.4" stroke="#ffffff" stroke-width="0.7" fill="none" opacity="0.2"/>`;
}

function frontSvg(a: PawnArt, o: PawnOpt): string {
  const l = a.look, p = palette(a);
  const sp = SPECIES_BY_KEY[a.species];
  const { up, legTop } = lift(l);
  const ears = earsSvg(l, p);
  let upper = '';
  if (sp) upper += tailSvg(sp.tail, p, sp.tailTip !== undefined ? hex(sp.tailTip) : undefined, 'side');
  if (o.pack) upper += `<rect x="7.4" y="25.0" width="6.2" height="9.6" rx="2" fill="${o.pack}" stroke="#4a3018" stroke-width="0.6"/>`;
  if (!o.hood) upper += backHair(l, p);
  const body = bodyFront(l, p, legTop, false);
  let head = body.torso + `<path d="${FACE}" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.6"/>`;
  head += brows(l, p);
  if (o.hood) {
    head += crownHairBangsOnly(l, p) + hoodFront(o.hood);
  } else {
    head += ears.under + crownHair(l, p) + ears.over;
  }
  head += faceParts(l, p, !!o.sleep, o.mask);
  if (o.pack) head += `<path d="M12.2 24.2 L12.6 31 M19.8 24.2 L19.4 31" stroke="#6a4424" stroke-width="0.9"/>`;
  // 脚は持ち上げず、上半身だけ上にずらす
  return svg(PAWN_W, PAWN_H, SHADOW + `<g transform="translate(0 ${-up})">${upper}</g>` + body.legs + `<g transform="translate(0 ${-up})">${head}</g>`);
}

/** 頭巾の下からのぞく前髪 */
function crownHairBangsOnly(l: PawnLook, p: Pal): string {
  const edge = BANG_EDGES[l.bangs] ?? BANG_EDGES.straight;
  return `<path d="${CROWN_SMOOTH} ${edge}" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6"/>`;
}

function backSvg(a: PawnArt, o: PawnOpt): string {
  const l = a.look, p = palette(a);
  const sp = SPECIES_BY_KEY[a.species];
  const { up, legTop } = lift(l);
  const ears = earsSvg(l, p, true);
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6" stroke-linejoin="round"`;
  const body = bodyFront(l, p, legTop, true);
  let b = '';
  if (!o.hood) b += ears.under;
  b += body.torso;
  if (o.hood) {
    b += `<circle cx="16" cy="16.4" r="7.2" fill="${o.hood}" stroke="#00000066" stroke-width="0.6"/><path d="M8.6 20 Q9.6 25.4 12 25.4 L20 25.4 Q22.4 25.4 23.4 20 Z" fill="${o.hood}"/>`;
    const ear = `<path d="M9.2 13.4 L9.6 6.6 L13.8 10.2 Z" fill="${o.hood}" stroke="#00000055" stroke-width="0.5"/>`;
    b += ear + mir(ear);
  } else {
    // 後ろ髪（正面用を背中側に重ねる）
    if (l.hair === 'pony') b += `<path d="M14.6 12.8 Q12.6 22 14.6 33.6 Q16 35 17.4 33.6 Q19.4 22 17.4 12.8 Z" ${f}/>`;
    else if (l.hair !== 'twin' && l.hair !== 'side') b += backHair(l, { ...p, hairDark: p.hair });
    else b += backHair({ ...l, hair: 'short' }, { ...p, hairDark: p.hair });
    b += `<circle cx="16" cy="16.2" r="7.2" ${f}/>`;
    b += `<path d="M11 12.0 Q16 9.4 21 12.0" stroke="${p.hairLight}" stroke-width="0.9" fill="none" opacity="0.7" stroke-linecap="round"/>`;
    b += `<path d="M16 9.6 Q15.4 15 16 21" stroke="${p.hairDark}" stroke-width="0.5" fill="none" opacity="0.6"/>`;
    if (l.hair === 'twin' || l.hair === 'side') {
      b += twinTail(p, f) + (l.hair === 'twin' ? mir(twinTail(p, f)) : '');
      const bow = `<path d="M9.6 12.2 L7.6 11.0 L7.8 13.8 Z M9.6 12.2 L11.2 10.6 L11.6 13.2 Z" fill="${p.accent}"/>`;
      b += bow + (l.hair === 'twin' ? mir(bow) : '');
    }
    if (l.hair === 'pony' || l.hair === 'tied') b += `<circle cx="16" cy="${l.hair === 'pony' ? 13.2 : 20.6}" r="0.9" fill="${p.accent}"/>`;
    if (l.hair === 'bun') b += `<circle cx="16" cy="11.6" r="3.4" ${f}/><path d="M14 9.8 q2 -1 4 0" stroke="${p.accent}" stroke-width="0.9" fill="none"/>`;
    if (l.ahoge) b += `<path d="M16.4 9.4 Q15.0 6.2 17.8 5.4 Q16.4 6.8 17.2 9.0" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.5"/>`;
    b += ears.over;
  }
  if (o.mask) b += `<path d="M13.6 19.6 l-2.6 2.6 M18.4 19.6 l2.6 2.6" stroke="${o.mask}" stroke-width="1.2" stroke-linecap="round"/>`;
  if (o.pack) b += `<rect x="11.0" y="25.0" width="10" height="9.6" rx="2.2" fill="${o.pack}" stroke="#4a3018" stroke-width="0.7"/><path d="M11.4 28.4 h9.2" stroke="#4a3018" stroke-width="0.6"/>`;
  if (sp) b += tailSvg(sp.tail, p, sp.tailTip !== undefined ? hex(sp.tailTip) : undefined, 'center');
  // 脚以外を持ち上げる
  return svg(PAWN_W, PAWN_H, SHADOW + body.legs + `<g transform="translate(0 ${-up})">${b}</g>`);
}

// ---------------------------------------------------------------------
// 横向き（右向き。左向きは描画側で反転）
// ---------------------------------------------------------------------
const SIDE_FACE = 'M9.8 16.6 A6.4 6.4 0 0 1 22.6 16.0 Q23.2 18.6 22.6 20.0 Q21.6 22.0 19.4 22.6 Q15.8 23.0 12.8 21.2 Z';
const SIDE_CROWN = 'M9.0 22.4 Q7.4 15.2 10.2 11.6 Q13.6 8.6 18.0 9.4 Q22.8 10.6 23.6 15.6 L22.6 17.0 Q21.6 15.4 20.6 15.6 L19.8 17.2 Q19.0 15.4 17.6 16.0 Q16.8 18.4 15.8 19.0 Q14.6 20.0 14.8 22.0 Q12.0 23.4 9.0 22.4 Z';

function sideSvg(a: PawnArt, o: PawnOpt): string {
  const l = a.look, p = palette(a);
  const sp = SPECIES_BY_KEY[a.species];
  const { up, legTop } = lift(l);
  const f = `fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6" stroke-linejoin="round"`;
  const fd = `fill="${p.hairDark}" stroke="${p.hairLine}" stroke-width="0.6" stroke-linejoin="round"`;
  const lt = legTop;
  let legs = '';
  // 脚（奥は暗く）
  const legCol = l.fem ? p.skin : '#5a4a46';
  for (const [x, c] of [[15.0, true], [17.4, false]] as const) {
    const col = c ? mix(parseInt(legCol.slice(1), 16), 0x000000, 0.2) : legCol;
    legs += `<rect x="${x - 1.1}" y="${lt}" width="${l.fem ? 2.1 : 2.6}" height="${49.2 - lt}" rx="0.9" fill="${col}" stroke="#00000044" stroke-width="0.4"/>`;
    if (l.fem) legs += `<rect x="${x - 1.1}" y="44" width="2.1" height="5.2" fill="${p.outfitDark}"/>`;
    legs += `<ellipse cx="${x + 0.6}" cy="49.4" rx="1.8" ry="0.9" fill="#3a2a22"/>`;
  }
  let b = '';
  if (sp) b += `<g transform="${MIR}">${tailSvg(sp.tail, p, sp.tailTip !== undefined ? hex(sp.tailTip) : undefined, 'side')}</g>`;
  if (o.pack) b += `<rect x="7.0" y="24.6" width="5.6" height="10.4" rx="2" fill="${o.pack}" stroke="#4a3018" stroke-width="0.6"/>`;
  // 後ろ髪
  if (!o.hood) {
    if (['long', 'hime', 'wave'].includes(l.hair)) b += `<path d="M9.0 15.4 Q6.2 27 7.6 38.8 L13.6 38.8 Q12.8 28 13.6 21.0 Z" ${fd}/>`;
    else if (l.hair === 'bob' || l.hair === 'wolf') b += `<path d="M9.0 15.4 Q7.2 22 8.4 25.6 L14.4 25.0 Q13.6 22 14.4 19.0 Z" ${fd}/>`;
    else if (l.hair === 'pony') b += `<path d="M9.6 13.0 Q4.4 16.6 5.4 26.4 Q6.0 31.6 8.0 34.4 Q7.6 26.0 9.8 18.4 Z" ${f}/>`;
    else if (l.hair === 'twin' || l.hair === 'side') b += `<path d="M11.0 12.6 Q5.6 15.6 6.2 25.0 Q6.6 32.6 9.0 37.4 Q8.4 29.2 9.8 22.0 Q10.4 17.8 12.0 15.0 Z" ${f}/>`;
    else if (l.hair === 'tied') b += `<path d="M10.0 19.6 Q6.0 21.0 6.4 26.6 Q7.8 24.6 10.2 23.6 Z" ${f}/>`;
    if (l.hair === 'bun') b += `<circle cx="9.6" cy="12.2" r="3.2" ${f}/>`;
  }
  // 体（横向き）
  if (l.fem) {
    b += `<path d="M12.6 24.2 Q16 22.8 19.8 24.2 L20.0 30.2 L22.0 37.6 Q16.4 38.8 11.0 37.6 L12.6 30.2 Z" fill="${p.outfit}" stroke="#00000055" stroke-width="0.5"/>`;
    b += `<path d="M12.4 30.2 H20.2" stroke="${p.outfitDark}" stroke-width="1"/>`;
  } else {
    b += `<path d="M12.0 24.2 Q16 22.8 20.4 24.2 L20.8 36.4 Q16.4 37.2 11.6 36.4 Z" fill="${p.outfit}" stroke="#00000055" stroke-width="0.5"/>`;
    b += `<path d="M11.8 32.6 H20.8" stroke="#4a3428" stroke-width="1.1"/>`;
  }
  b += `<path d="M16.4 24.8 Q18.6 27.2 18.4 30.0" stroke="#00000055" stroke-width="${l.fem ? 2.7 : 3.2}" fill="none" stroke-linecap="round"/><path d="M16.4 24.8 Q18.6 27.2 18.4 30.0" stroke="${p.outfit}" stroke-width="${l.fem ? 2.0 : 2.5}" fill="none" stroke-linecap="round"/>`;
  b += `<circle cx="18.6" cy="31.2" r="1.15" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.4"/>`;
  b += `<rect x="15.0" y="21.8" width="2.4" height="2.4" fill="${p.skin}"/>`;
  // 頭
  const droop = !!EAR_SHAPES[l.ear]?.droop;
  const earAt = (shape: string, x: number, y: number, rot: number, far: boolean) =>
    `<g transform="translate(${x} ${y}) rotate(${rot}) translate(-11 -12.6)">${earSvg(shape, far ? { ...p, hair: p.hairDark, inner: p.hairDark } : p, l.earSize, far ? 'sF' : 'sN', far)}</g>`;
  const shape = l.ear === 'rabbitHalf' ? 'rabbit' : l.ear;
  if (!o.hood && !droop) b += earAt(shape, 13.4, 12.2, l.ear === 'rabbitHalf' ? -70 : -18, true) + earAt(shape, 15.8, 11.6, 4, false);
  b += `<path d="${SIDE_FACE}" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.6"/>`;
  if (o.hood) {
    b += `<path d="${SIDE_CROWN}" ${f}/>`;
    b += `<path d="M8.4 23.6 Q6.6 12.0 13.6 9.2 Q20.4 7.8 23.4 13.8 Q19.8 13.2 17.6 15.8 Q15.8 20 17.4 23.6 Q12.4 25.6 8.4 23.6 Z" fill="${o.hood}" stroke="#00000066" stroke-width="0.6"/><path d="M10.4 12.0 L11.2 6.0 L14.6 9.4 Z M15.0 9.6 L17.8 4.8 L20.0 10.0 Z" fill="${o.hood}" stroke="#00000055" stroke-width="0.5"/>`;
  } else {
    b += `<path d="${SIDE_CROWN}" ${f}/>`;
    b += `<path d="M11.6 12.4 Q15.6 10.0 20.0 11.8" stroke="${p.hairLight}" stroke-width="0.9" fill="none" opacity="0.75" stroke-linecap="round"/>`;
    if (l.hair === 'braids') b += [0, 1, 2, 3].map((i) => `<ellipse cx="${16.6 + i * 0.3}" cy="${22.4 + i * 2.4}" rx="1.4" ry="1.3" ${f}/>`).join('') + `<circle cx="17.6" cy="31.2" r="0.8" fill="${p.accent}"/>`;
    if (l.hair === 'twin' || l.hair === 'side') b += `<circle cx="11.2" cy="13.0" r="1.2" fill="${p.accent}"/>`;
    if (l.ahoge) b += `<path d="M17.0 9.6 Q15.8 6.4 18.4 5.6 Q17.0 7.0 17.8 9.2" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.5"/>`;
    if (droop) b += `<g transform="translate(3.2 0)">${earSvg(l.ear, p, l.earSize, 'sD')}</g>`;
  }
  // 目と口
  if (o.sleep) b += `<path d="M19.4 18.8 q1.2 1.0 2.4 0" stroke="${INK}" stroke-width="0.7" fill="none" stroke-linecap="round"/>`;
  else if (l.eyes === 'hoso') b += `<path d="M19.4 19.0 Q20.6 17.8 21.8 19.0" stroke="${INK}" stroke-width="0.7" fill="none" stroke-linecap="round"/>`;
  else {
    const ry = l.fem ? 1.7 : 1.4;
    b += `<ellipse cx="20.8" cy="${EY + 0.3}" rx="0.95" ry="${l.eyes === 'jito' ? 1.1 : ry}" fill="${hex(l.eyeColor)}"/><path d="M19.6 ${EY - 1.2} Q20.8 ${EY - 2.0} 22.0 ${EY - 1.0}" stroke="${INK}" stroke-width="${l.fem ? 0.75 : 0.6}" fill="none" stroke-linecap="round"/><circle cx="20.5" cy="${EY - 0.3}" r="0.45" fill="#fff"/>`;
  }
  b += `<ellipse cx="20.2" cy="20.6" rx="1.2" ry="0.65" fill="#ff8a9a" opacity="${l.fem ? 0.45 : 0.25}"/>`;
  if (o.mask) b += `<path d="M17.6 19.8 h5.8 q0.4 1.8 -0.6 3.0 q-3.0 1.0 -5.2 -0.4 Z" fill="${o.mask}"/>`;
  else b += `<path d="M21.4 21.6 q0.6 0.4 1.2 0" stroke="${p.skinLine}" stroke-width="0.55" fill="none" stroke-linecap="round"/>`;
  return svg(PAWN_W, PAWN_H, SHADOW + legs + `<g transform="translate(0 ${-up})">${b}</g>`);
}

// ---------------------------------------------------------------------
// 温泉（肩までお湯。頭に手ぬぐい）
// ---------------------------------------------------------------------
function bathSvg(a: PawnArt): string {
  const l = a.look, p = palette(a);
  const ears = earsSvg(l, p);
  let b = '';
  // 長い髪はまとめている（お団子）
  b += `<circle cx="16" cy="10.6" r="3.0" fill="${p.hair}" stroke="${p.hairLine}" stroke-width="0.6"/>`;
  b += `<path d="M9.4 24 q6.6 -4.6 13.2 0 v4 h-13.2 Z" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.6"/>`;
  b += `<path d="${FACE}" fill="${p.skin}" stroke="${p.skinLine}" stroke-width="0.6"/>`;
  b += ears.under + crownHair({ ...l, hair: l.hair === 'spiky' || l.hair === 'messy' ? l.hair : 'short', ahoge: false }, p) + ears.over;
  b += `<path d="M11.6 10.6 q4.4 -2.4 8.8 0 l-0.7 -2.4 q-3.7 -1.6 -7.4 0 Z" fill="#ffffff" stroke="#c8c8d4" stroke-width="0.5"/>`;
  b += `<path d="M11.6 18.8 q1.6 -1.5 3.2 0 M17.2 18.8 q1.6 -1.5 3.2 0" stroke="${INK}" stroke-width="0.75" fill="none" stroke-linecap="round"/>`;
  b += '<ellipse cx="11.0" cy="20.6" rx="1.5" ry="0.8" fill="#ff7088" opacity="0.65"/><ellipse cx="21.0" cy="20.6" rx="1.5" ry="0.8" fill="#ff7088" opacity="0.65"/>';
  b += `<path d="M15.3 21.6 q0.7 0.6 1.4 0" stroke="${p.skinLine}" stroke-width="0.6" fill="none" stroke-linecap="round"/>`;
  // 湯面
  b += '<path d="M4 25.6 q3 -1.4 6 0 t6 0 t6 0 t6 0 q2 2.5 -2 4.2 h-20 q-4 -1.7 -2 -4.2 Z" fill="#7ccbdb" opacity="0.95"/>';
  b += '<path d="M7 26.2 q2.5 -1.1 5 0 M19 26.2 q2.5 -1.1 5 0" stroke="#c8f0f8" stroke-width="0.9" fill="none" opacity="0.9"/>';
  // 立ち姿と同じ位置に頭が来るよう、全体を下げる（足元基準の描画位置は同じ）
  return svg(PAWN_W, PAWN_H, `<g transform="translate(0 18)">${b}</g>`);
}
