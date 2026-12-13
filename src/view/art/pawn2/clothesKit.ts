/**
 * 服の絵の共通の道具（素体の形 Ctx・色・すそのフリル・リボン・靴下・靴）。服は clothes.ts ほか。
 */
import { mix } from '../svg';
import type { Part } from './index';

export type Dir = 'front' | 'side' | 'back';
/** behind=脚の後ろ / leg=靴下 / foot=靴 / body=胴の上 / head=頭の髪の上（帽子。部品は頭の座標 g:'h'） */
export type Anchor = 'behind' | 'leg' | 'foot' | 'body' | 'head';

/** 服を描くための素体の形と道具（index.ts が渡す） */
export interface Ctx {
  dir: Dir;
  /** 体つきごとの値（ほっそり・ふつう・しっかり） */
  bv(slim: number, norm: number, full: number): number;
  xform(d: string, cx: number, cy: number, sx: number, sy?: number, dx?: number, dy?: number): string;
  mirrorRev(d: string): string;
  /** 正面の体の左の線（首の付け根 → 肩 → くびれ → お尻 → ひざ。C が4つ） */
  bodyL(): string;
  /** 正面の胴の形 */
  body(): string;
  /** 正面の脚（左） */
  legNude(): string;
  /** 横の背中側の線（首 → 背中 → くびれ → お尻 → 太ももの裏。C が4つ） */
  sBack(): string;
  /** 横の前側の線（太ももの前 → おなか → 胸 → 首。C が5つ） */
  sFront(): string;
  sBody(): string;
  sLeg(): string;
  /** しっかりの胸の形（正面。ほかは ''） */
  bustD(): string;
  /** 胸の左右の形を体つきの大きさにする（正面） */
  bust(dl: string, dr: string): string;
  /** 胸を下げる量（体つき） */
  bustDrop(): number;
  /** 胸の大きさ（体つき） */
  bustK(): number;
  skin: number;
}

export interface Shades { c: string; c1: string; c2: string; hi: string; line: string }
/** 服の基本色から 影2段・ハイライト・内側の線の色 を作る */
export function shades(c: number): Shades {
  return { c: mix(c, c, 0), c1: mix(c, 0x2a1428, 0.25), c2: mix(c, 0x140a14, 0.45), hi: mix(c, 0xffffff, 0.2), line: mix(c, 0x140c18, 0.75) };
}

export type Out = [Anchor, Part][];
export interface WearArt {
  /** 重ね順（下着0 < 靴下1 < 靴2 < 下3 < 上4 < ワンピース5 < 外套6 < 飾り7 < 防具8） */
  layer: number;
  draw(c: Ctx, color: number): Out;
  /** 頭にかぶる物: ears = 耳を帽子の上に描き直す（穴から出す。earY より上だけ見せる＝帽子の穴の高さ。earDx だけ外へずらす）、ahoge = アホ毛を残す */
  hat?: { ears: boolean; ahoge: boolean; earY?: number; earDx?: number };
}

export const f2 = (v: number) => +v.toFixed(2);
/** 形を持たず、切り抜かない絵だけの部品（リボンなど、はみ出してよいもの） */
export const rawPart = (id: string, raw: string): Part => ({ g: 'b', id, d: 'M0 0', fill: 'none', stroke: '', raw });
/** C で区切った線の、はじめの n 区間（"M.. C.. C.."） */
export const firstSegs = (d: string, n: number) => d.split(' C').slice(0, n + 1).join(' C');
/** C で区切った線の、i 番目の区間からあと（始点は i-1 番目の終点。"M.. C.."） */
export function segsFrom(d: string, i: number): string {
  const s = d.split(' C');
  const prev = s[i - 1].replace(/^M/, '').trim().split(/\s+/).map(Number);
  const [x, y] = prev.slice(-2);
  return `M${x} ${y} C${s.slice(i).join(' C')}`;
}
/** 点を結ぶ、下にふくらむ波のすそ（フリル）。始点へは L で入る */
export function scallop(pts: [number, number][], depth = 0.7): string {
  let s = `L${f2(pts[0][0])} ${f2(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    s += ` Q${f2((x0 + x1) / 2)} ${f2((y0 + y1) / 2 + depth)} ${f2(x1)} ${f2(y1)}`;
  }
  return s;
}
/** 左右対称の点の列（左半分 → 右へ反転して足す。中央の点は1つ） */
export function symPts(left: [number, number][], center?: [number, number]): [number, number][] {
  const right = left.map(([x, y]) => [40 - x, y] as [number, number]).reverse();
  return center ? [...left, center, ...right] : [...left, ...right];
}
/** 小さな十字（銀） */
export const cross = (x: number, y: number, k = 1) =>
  `M${f2(x - 0.25 * k)} ${f2(y)} h${f2(0.5 * k)} v${f2(0.6 * k)} h${f2(0.5 * k)} v${f2(0.45 * k)} h${f2(-0.5 * k)} v${f2(1.3 * k)} h${f2(-0.5 * k)} v${f2(-1.3 * k)} h${f2(-0.5 * k)} v${f2(-0.45 * k)} h${f2(0.5 * k)} Z`;
export const SILVER = '#d8d6e0';
export const SILVER1 = '#8a8698';
/** リボン（正面）。中心 (x, y)、羽の幅 w */
export function bow(x: number, y: number, w: number, s: Shades): string {
  const h = w * 0.62;
  const wing = (k: number) => `M${f2(x)} ${f2(y)} L${f2(x + k * w)} ${f2(y - h)} Q${f2(x + k * w * 1.15)} ${f2(y)} ${f2(x + k * w)} ${f2(y + h)} Z`;
  const tail = (k: number) => `M${f2(x + k * 0.2)} ${f2(y + 0.2)} L${f2(x + k * w * 0.55)} ${f2(y + h * 2.3)} L${f2(x + k * w * 0.2)} ${f2(y + h * 2.0)} L${f2(x + k * 0.05)} ${f2(y + 0.3)} Z`;
  return `<path d="${tail(-1)} ${tail(1)}" fill="${s.c1}" stroke="${s.line}" stroke-width="0.25" stroke-linejoin="round"/>`
    + `<path d="${wing(-1)} ${wing(1)}" fill="${s.c}" stroke="${s.line}" stroke-width="0.3" stroke-linejoin="round"/>`
    + `<ellipse cx="${f2(x)}" cy="${f2(y)}" rx="${f2(w * 0.22)}" ry="${f2(h * 0.45)}" fill="${s.c1}" stroke="${s.line}" stroke-width="0.25"/>`;
}

// =====================================================================
// 共通の部品（靴下・靴）
// =====================================================================

/** 素体の肌の線（外にはみ出す半分）を、y より下だけ服の線の色で描き直す（靴下の縁が肌色にならないように） */
export const edgeOver = (d: string, y: number, line: string) =>
  `<clipPath id="eo${Math.round(y * 10)}"><rect x="0" y="${y}" width="40" height="20"/></clipPath><path d="${d}" fill="none" stroke="${line}" stroke-width="0.7" clip-path="url(#eo${Math.round(y * 10)})"/>`;
/** 太ももの上の長靴下（ガーター）。胴の形で切り抜いて、y より下を塗る。正面・後ろ */
export function thighStocking(c: Ctx, s: Shades, top: number, lace: string, garter: boolean): Part {
  const sheer = mix(parseInt(s.c.slice(1), 16), c.skin, 0.2);
  const band = `M0 ${top} L40 ${top} L40 56 L0 56 Z`;
  const wide = (d: string) => c.xform(d, 20, 44, c.bv(0.92, 1, 1.1), 1);
  const layers: [number, string, string][] = [
    [3, band, sheer],
    // 太ももの内側と右側は濃く（透けが少ない）
    [1, wide(`M18.4 ${top} Q19.2 ${top + 1.6} 19.0 ${top + 3.4} L21.0 ${top + 3.4} Q20.8 ${top + 1.6} 21.6 ${top} Z`), s.c],
    [1, wide(`M23.0 ${top} Q25.6 ${top + 1} 25.0 ${top + 3.6} L28 ${top + 3.6} L28 ${top} Z`), s.c1],
    [0, wide(`M14.6 ${top + 1.0} Q14.8 ${top + 2.0} 15.4 ${top + 2.8} L15.8 ${top + 2.6} Q15.2 ${top + 1.8} 15.1 ${top + 1.0} Z`), s.hi],
    // レースの口ゴム
    [3, `M0 ${top - 0.1} L40 ${top - 0.1} L40 ${top + 0.8} L0 ${top + 0.8} Z`, lace],
  ];
  const holes = Array.from({ length: 9 }, (_, i) => 12.4 + i * 1.9).map((x) => `<circle cx="${f2(x)}" cy="${f2(top + 0.42)}" r="0.22" fill="${s.c2}"/>`).join('');
  const scal = Array.from({ length: 12 }, (_, i) => 11.6 + i * 1.5).map((x) => `<path d="M${f2(x)} ${f2(top + 0.85)} q0.75 0.6 1.5 0" stroke="${lace}" stroke-width="0.35" fill="none"/>`).join('');
  const straps = garter ? `<path d="${wide(`M15.6 ${top - 3} L15.7 ${top} M17.9 ${top - 3} L17.9 ${top} M24.4 ${top - 3} L24.3 ${top} M22.1 ${top - 3} L22.1 ${top}`)}" stroke="${s.c2}" stroke-width="0.5"/>` : '';
  return {
    g: 'b', id: 'thighSock', d: c.body(), fill: 'none', stroke: `M20 ${top} Q20.1 ${top + 1.6} 20 47.0 L19.4 48.0 Q20 46.0 20.6 48.0`, line: s.line, lw: 0.35,
    layers, extra: holes + scal + straps, raw: edgeOver(c.body(), top, s.line),
  };
}
/** 横向きの太ももの長靴下 */
export function thighStockingSide(c: Ctx, s: Shades, top: number, lace: string, garter: boolean): Part {
  const sheer = mix(parseInt(s.c.slice(1), 16), c.skin, 0.2);
  return {
    g: 'b', id: 'thighSockS', d: c.sBody(), fill: 'none', stroke: '', raw: edgeOver(c.sBody(), top - 0.6, s.line),
    layers: [
      [3, `M0 ${top + 0.6} L40 ${top - 0.6} L40 56 L0 56 Z`, s.c],
      [3, `M0 ${top + 0.6} L40 ${top - 0.6} L40 56 L0 56 Z`, sheer],
      [1, `M12 ${top} Q16.4 ${top + 1.4} 17.6 ${top + 3.6} L12 ${top + 3.6} Z`, s.c],
      [3, `M0 ${top + 0.5} L40 ${top - 0.7} L40 ${top + 0.3} L0 ${top + 1.5} Z`, lace],
    ],
    extra: garter ? `<path d="M21.6 ${top - 3} L21.8 ${top - 0.5}" stroke="${s.c2}" stroke-width="0.4"/>` : '',
  };
}
/** すねの靴下（脚の形を塗る）。正面・後ろは左右2つ、横は奥と手前 */
export function shinSock(c: Ctx, s: Shades): Part {
  const sheer = mix(parseInt(s.c.slice(1), 16), c.skin, 0.2);
  if (c.dir === 'side') {
    return { g: 'b', id: 'shinSock', d: c.sLeg(), fill: sheer, line: s.line, lw: 0.65, layers: [[1, 'M14 46 Q17.4 48 16.8 54 L14 54 Z', s.c], [0, 'M20.4 48.4 Q20.2 50 19.9 51.6 L20.3 51.6 Q20.6 50 20.8 48.4 Z', s.hi]] };
  }
  return {
    g: 'b', id: 'shinSock', d: c.legNude(), fill: sheer, line: s.line, lw: 0.65, pair: true,
    layers: [[1, 'M17.8 40 Q18.4 46 17.4 52 L21 52 L21 40 Z', s.c], [0, 'M15.5 48.4 Q16.2 50 16.5 51.6 L16.9 51.6 Q16.6 50 15.9 48.4 Z', s.hi]],
  };
}
/** ショートブーツ（足首の上まで） */
export function boots(c: Ctx, s: Shades): Part {
  if (c.dir === 'side') {
    return {
      g: 'b', id: 'boot', d: 'M17.1 50.9 Q17.1 51.8 16.8 52.6 Q16.5 53.9 17.6 54.1 L21.4 54.1 Q22.4 53.6 21.6 52.6 L20.2 51.8 L20.0 50.9 Z', fill: s.c, sil: true, line: s.line, lw: 0.4,
      layers: [[3, 'M16 50.7 L22 50.7 L22 51.4 L16 51.4 Z', s.c1], [0, 'M18.2 52.4 Q19.6 52.0 20.8 52.8 L20.4 53.2 L18.2 53.0 Z', s.hi], [2, 'M16 53.4 L23 53.4 L23 55 L16 55 Z', s.c2]],
    };
  }
  return {
    g: 'b', id: 'boot', d: 'M15.6 50.8 Q15.6 51.8 15.3 52.6 Q15.0 53.6 15.7 54.0 Q16.5 54.3 17.8 54.2 L19.1 54.0 Q19.5 52.8 19.2 51.6 L19.2 50.8 Z', fill: s.c, sil: true, pair: true, line: s.line, lw: 0.4,
    layers: [[3, 'M14 50.6 L20 50.6 L20 51.3 L14 51.3 Z', s.c1], [0, 'M16.0 52.4 Q16.6 52.0 17.2 52.4 L17.0 53.0 L16.0 53.2 Z', s.hi], [1, 'M18.0 51.3 Q18.4 52.6 18.0 54.3 L20 54.3 L20 51.3 Z', s.c1]],
  };
}


// =====================================================================
// 体に塗る服（下着・靴下など）。体の形で切り抜くので、体つきが変わってもはみ出さない
// =====================================================================

let EO = 0;
/** 素体の肌の線（外にはみ出す半分）を、y0〜y1 だけ服の線の色で描き直す */
export function edgeOverRange(d: string, y0: number, y1: number, line: string): string {
  const id = `eor${EO++}`;
  return `<clipPath id="${id}"><rect x="0" y="${y0}" width="40" height="${f2(y1 - y0)}"/></clipPath><path d="${d}" fill="none" stroke="${line}" stroke-width="0.7" clip-path="url(#${id})"/>`;
}
/** 体の形（正面・後ろは胴＋しっかりの胸、横は横の胴） */
export const bodyShape = (c: Ctx) => (c.dir === 'side' ? c.sBody() : `${c.body()} ${c.dir === 'front' ? c.bustD() : ''}`);
/**
 * 胴に塗る服。shapes は [段, 形, 色]（形は体からはみ出してよい）。段3は服の布（体の形で切り抜く）、
 * 段1・2は影で、布（段3の形を合わせたもの）の中だけに塗る。edges は服の縁の線（体の中だけ見える）。
 * ys は素体の外側の肌の線を服の線の色にする y の範囲（服が体の縁まで届くところ）
 */
export function bodyPaint(c: Ctx, id: string, s: Shades, shapes: [number, string, string][], edges: string, ys: [number, number][] = [], extra = ''): Part {
  const d = bodyShape(c);
  const cloth = shapes.filter(([lv]) => lv === 3);
  const shade = shapes.filter(([lv]) => lv === 1 || lv === 2);
  const sh = shade.length
    ? `<clipPath id="gp-${id}">${cloth.map(([, p]) => `<path d="${p}"/>`).join('')}</clipPath><g clip-path="url(#gp-${id})">${shade.map(([, p, col]) => `<path d="${p}" fill="${col}"/>`).join('')}</g>`
    : '';
  return {
    g: 'b', id, d, fill: 'none', stroke: '', layers: cloth,
    extra: sh + (edges ? `<path d="${edges}" fill="none" stroke="${s.line}" stroke-width="0.35" stroke-linejoin="round" stroke-linecap="round"/>` : '') + extra,
    raw: ys.map(([a, b]) => edgeOverRange(d, a, b, s.line)).join(''),
  };
}
/** 脚に塗る服（靴下）。y より下を塗る。正面・後ろは左右2つ、横は奥と手前（index.ts が置く） */
export function legPaint(c: Ctx, id: string, s: Shades, top: number, extraLayers: [number, string, string][] = [], extra = ''): Part {
  const d = c.dir === 'side' ? c.sLeg() : c.legNude();
  const band = c.dir === 'side' ? `M0 ${top + 0.3} L40 ${top - 0.3} L40 56 L0 56 Z` : `M0 ${top} Q17 ${top + 0.6} 22 ${top} L40 ${top} L40 56 L0 56 Z`;
  const shade = c.dir === 'side' ? 'M14 46 Q17.4 48 16.8 54 L14 54 Z' : 'M17.8 40 Q18.4 46 17.4 52 L21 52 L21 40 Z';
  return {
    g: 'b', id, d, fill: 'none', stroke: '', pair: c.dir !== 'side',
    layers: [[3, band, s.c], [1, shade, s.c1], ...extraLayers],
    extra: `<path d="${band.split(' L40 56')[0]}" fill="none" stroke="${s.line}" stroke-width="0.35"/>${extra}`,
    raw: edgeOverRange(d, top, 56, s.line),
  };
}
/** 足首の靴下（くるぶしの上まで） */
export const socks = (c: Ctx, s: Shades) => legPaint(c, 'socks', s, 49.6);
/** ニーソックス（ひざの下まで。口ゴムは影の色の帯） */
export const kneeSocks = (c: Ctx, s: Shades) => legPaint(c, 'kneeSocks', s, 48.4, [[2, c.dir === 'side' ? 'M0 48.7 L40 48.1 L40 48.9 L0 49.5 Z' : 'M0 48.4 Q17 49.0 22 48.4 L22 49.2 Q17 49.8 0 49.2 Z', s.c1]]);
/** 靴（ストラップの付いた低い靴） */
export function shoes(c: Ctx, s: Shades): Part {
  if (c.dir === 'side') {
    return {
      g: 'b', id: 'shoe', d: 'M17.0 52.0 Q16.5 53.9 17.6 54.1 L21.4 54.1 Q22.4 53.6 21.6 52.8 L20.0 52.0 Q18.5 52.5 17.0 52.0 Z', fill: s.c, sil: true, line: s.line, lw: 0.4,
      layers: [[3, 'M18.6 52.3 L19.4 52.2 L19.6 53.2 L18.8 53.3 Z', s.c1], [2, 'M16 53.5 L23 53.5 L23 55 L16 55 Z', s.c2]],
    };
  }
  return {
    g: 'b', id: 'shoe', d: 'M15.5 52.0 Q15.0 53.5 15.7 54.0 Q16.5 54.3 17.8 54.2 L19.1 54.0 Q19.5 53.0 19.2 52.0 Q17.3 52.6 15.5 52.0 Z', fill: s.c, sil: true, pair: true, line: s.line, lw: 0.4,
    layers: [[3, 'M15 52.6 Q17.3 53.1 20 52.6 L20 53.2 Q17.3 53.7 15 53.2 Z', s.c1], [1, 'M18.0 52.2 Q18.4 53.2 18.0 54.3 L20 54.3 L20 52.2 Z', s.c1]],
  };
}
