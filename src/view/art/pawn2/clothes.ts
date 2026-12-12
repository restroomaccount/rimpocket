/**
 * 新しい人型の絵（pawn2）の衣服（区切り5）。方針は docs/races-plan.md の「服（区切り5）」。
 *
 * - 服は素体の部品のあいだに差し込む部品（Part）の集まり。差し込む場所 `Anchor`:
 *   behind = 脚より後ろ（後ろに長いすそ）/ leg = 脚の上（靴下）/ foot = 足の上（靴）/ body = 胴の上（服の本体）
 *   横向きの leg・foot は奥と手前の脚に1つずつ置く（奥は暗く）。
 * - 色は服の色だけ（ユーザー決定）。服の基本色から 影2段・ハイライト・線 を `shades` で作る。
 * - 腕は描かない。袖は肩のふくらみと体の横の形で表す（ユーザー決定）。
 * - 形は体つき（ほっそり・ふつう・しっかり）で変える。体の線は素体と同じもの（Ctx）から作る。
 * 見本は `npx vite-node scripts/pawn2-apparel.ts <出力.html>`。
 */
import { mix } from '../svg';
import type { Part } from './index';

export type Dir = 'front' | 'side' | 'back';
export type Anchor = 'behind' | 'leg' | 'foot' | 'body';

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
  return { c: mix(c, c, 0), c1: mix(c, 0x140c18, 0.35), c2: mix(c, 0x0a060c, 0.6), hi: mix(c, 0xffffff, 0.2), line: mix(c, 0x140c18, 0.75) };
}

type Out = [Anchor, Part][];
export interface WearArt {
  /** 重ね順（下着0 < 靴下1 < 靴2 < 下3 < 上4 < ワンピース5 < 外套6 < 飾り7 < 防具8） */
  layer: number;
  draw(c: Ctx, color: number): Out;
}

const f2 = (v: number) => +v.toFixed(2);
/** 形を持たず、切り抜かない絵だけの部品（リボンなど、はみ出してよいもの） */
const rawPart = (id: string, raw: string): Part => ({ g: 'b', id, d: 'M0 0', fill: 'none', stroke: '', raw });
/** C で区切った線の、はじめの n 区間（"M.. C.. C.."） */
const firstSegs = (d: string, n: number) => d.split(' C').slice(0, n + 1).join(' C');
/** C で区切った線の、i 番目の区間からあと（始点は i-1 番目の終点。"M.. C.."） */
function segsFrom(d: string, i: number): string {
  const s = d.split(' C');
  const prev = s[i - 1].replace(/^M/, '').trim().split(/\s+/).map(Number);
  const [x, y] = prev.slice(-2);
  return `M${x} ${y} C${s.slice(i).join(' C')}`;
}
/** 点を結ぶ、下にふくらむ波のすそ（フリル）。始点へは L で入る */
function scallop(pts: [number, number][], depth = 0.7): string {
  let s = `L${f2(pts[0][0])} ${f2(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    s += ` Q${f2((x0 + x1) / 2)} ${f2((y0 + y1) / 2 + depth)} ${f2(x1)} ${f2(y1)}`;
  }
  return s;
}
/** 左右対称の点の列（左半分 → 右へ反転して足す。中央の点は1つ） */
function symPts(left: [number, number][], center?: [number, number]): [number, number][] {
  const right = left.map(([x, y]) => [40 - x, y] as [number, number]).reverse();
  return center ? [...left, center, ...right] : [...left, ...right];
}
/** 小さな十字（銀） */
const cross = (x: number, y: number, k = 1) =>
  `M${f2(x - 0.25 * k)} ${f2(y)} h${f2(0.5 * k)} v${f2(0.6 * k)} h${f2(0.5 * k)} v${f2(0.45 * k)} h${f2(-0.5 * k)} v${f2(1.3 * k)} h${f2(-0.5 * k)} v${f2(-1.3 * k)} h${f2(-0.5 * k)} v${f2(-0.45 * k)} h${f2(0.5 * k)} Z`;
const SILVER = '#d8d6e0';
const SILVER1 = '#8a8698';
/** リボン（正面）。中心 (x, y)、羽の幅 w */
function bow(x: number, y: number, w: number, s: Shades): string {
  const h = w * 0.62;
  const wing = (k: number) => `M${f2(x)} ${f2(y)} L${f2(x + k * w)} ${f2(y - h)} Q${f2(x + k * w * 1.15)} ${f2(y)} ${f2(x + k * w)} ${f2(y + h)} Z`;
  const tail = (k: number) => `M${f2(x + k * 0.2)} ${f2(y + 0.2)} L${f2(x + k * w * 0.55)} ${f2(y + h * 2.3)} L${f2(x + k * w * 0.2)} ${f2(y + h * 2.0)} L${f2(x + k * 0.05)} ${f2(y + 0.3)} Z`;
  return `<path d="${tail(-1)} ${tail(1)}" fill="${s.c1}" stroke="${s.line}" stroke-width="0.25" stroke-linejoin="round"/>`
    + `<path d="${wing(-1)} ${wing(1)}" fill="${s.c}" stroke="${s.line}" stroke-width="0.3" stroke-linejoin="round"/>`
    + `<path d="M${f2(x - w * 0.75)} ${f2(y - h * 0.55)} L${f2(x - w * 0.35)} ${f2(y - h * 0.25)}" stroke="${s.hi}" stroke-width="0.3" stroke-linecap="round"/>`
    + `<ellipse cx="${f2(x)}" cy="${f2(y)}" rx="${f2(w * 0.22)}" ry="${f2(h * 0.45)}" fill="${s.c1}" stroke="${s.line}" stroke-width="0.25"/>`;
}

// =====================================================================
// 共通の部品（靴下・靴）
// =====================================================================

/** 素体の肌の線（外にはみ出す半分）を、y より下だけ服の線の色で描き直す（靴下の縁が肌色にならないように） */
const edgeOver = (d: string, y: number, line: string) =>
  `<clipPath id="eo${Math.round(y * 10)}"><rect x="0" y="${y}" width="40" height="20"/></clipPath><path d="${d}" fill="none" stroke="${line}" stroke-width="0.7" clip-path="url(#eo${Math.round(y * 10)})"/>`;
/** 太ももの上の長靴下（ガーター）。胴の形で切り抜いて、y より下を塗る。正面・後ろ */
function thighStocking(c: Ctx, s: Shades, top: number, lace: string, garter: boolean): Part {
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
function thighStockingSide(c: Ctx, s: Shades, top: number, lace: string, garter: boolean): Part {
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
function shinSock(c: Ctx, s: Shades): Part {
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
function boots(c: Ctx, s: Shades): Part {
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
// ゴシックドレス（参考 docs/ref/apparel-gothic.jpg の「ゴシック上下セット」）
// 黒いブラウス（立ち襟・ふくらんだ肩）、ワイン色のコルセット（ベルト3本・編み上げ）、
// 黒い大きなリボンと銀の十字、何段ものフリルのスカート（前が短く、ワイン色とレースがのぞく）、
// ガーターの黒い長靴下、ショートブーツ
// =====================================================================

const WINE = 0x7a1e30;
const LACE = '#3c3444';

function gothicDress(c: Ctx, col: number): Out {
  const s = shades(col);
  const w = shades(WINE);
  const out: Out = [];
  const sock = shades(0x231e28);
  // 長靴下とブーツ
  out.push(['leg', shinSock(c, sock)], ['foot', boots(c, s)]);
  if (c.dir === 'side') return out.concat(gothicSide(c, s, w, sock));
  const back = c.dir === 'back';
  const W = (d: string, cy = 40) => c.xform(d, 20, cy, c.bv(0.94, 1, 1.12), 1);
  out.push(['body', thighStocking(c, sock, 46.2, LACE, !back)]);

  // 後ろの長いすそ（脚の後ろ。正面では太ももの横にのぞく）
  if (!back) {
    out.push(['behind', {
      g: 'b', id: 'skirtBack', fill: s.c1, sil: true, line: s.line, lw: 0.4,
      d: W(`M14.4 40 L25.6 40 ${scallop(symPts([[10.6, 46.2], [12.4, 47.0], [14.6, 47.2]], [20, 47.2]).reverse())} Z`),
      layers: [[2, 'M10 46.0 L30 46.0 L30 48 L10 48 Z', s.c2]],
    }]);
  }

  // ブラウス（立ち襟から腰まで。ふくらんだ肩は別の部品）
  const upper = c.xform(firstSegs(c.bodyL(), 2), 20, 34, 1.05, 1);
  const right = c.mirrorRev(upper).replace(/^M/, 'L');
  const bodice = `${upper} L15.0 39.2 Q20 40.0 25.0 39.2 ${right} Q20 28.6 ${f2(40 - +upper.split(' ')[1])} 29.4 Z`;
  out.push(['body', {
    g: 'b', id: 'blouse', d: `${bodice} ${back ? '' : c.bustD()}`, fill: s.c, sil: true, line: s.line, lw: 0.45, stroke: bodice,
    layers: back ? [
      [1, W('M21.6 30 Q24.2 34.6 23.6 38 L28 39 L28 29 Z'), s.c1],
      [0, 'M14.6 31.0 Q16.0 30.0 17.4 30.2 Q16.0 31.0 15.4 32.2 Z', s.hi],
    ] : [
      [1, W('M21.4 30 Q24.2 34.6 23.6 38 L28 39 L28 29 Z'), s.c1],
      [2, c.bust('M14.4 34.6 Q17.2 36.2 19.6 35.0 Q17.6 37.0 14.8 36.0 Z', 'M25.6 34.6 Q22.8 36.2 20.4 35.0 Q22.4 37.0 25.2 36.0 Z'), s.c2],
      [0, c.bust('M15.6 32.6 Q16.8 32.0 17.8 32.6 Q16.6 32.8 16.0 33.6 Z', 'M24.4 32.6 Q23.2 32.0 22.2 32.6 Q23.4 32.8 24.0 33.6 Z'), s.hi],
      // 胸の前のワイン色の布（リボンが映えるように）と、まん中のフリル
      [3, 'M17.6 29.6 L22.4 29.6 Q21.8 33 21.4 36.4 L18.6 36.4 Q18.2 33 17.6 29.6 Z', w.c],
      [3, 'M20.4 29.6 L22.4 29.6 Q21.8 33 21.4 36.4 L20.4 36.4 Z', w.c1],
      [3, 'M19.4 31.6 L20.6 31.6 L20.5 36.4 L19.5 36.4 Z', s.c1],
    ],
    extra: back ? '' : `<path d="M19.4 32.4 q0.6 0.35 1.2 0 M19.4 33.4 q0.6 0.35 1.2 0 M19.45 34.4 q0.55 0.35 1.1 0 M19.45 35.4 q0.55 0.35 1.1 0" stroke="${s.hi}" stroke-width="0.25" fill="none"/>`,
  }]);

  // スカート: いちばん下にレースのペチコート、ワイン色の段、外側の黒（前が短く開く）
  const hemL: [number, number][] = back
    ? [[10.6, 46.4], [12.8, 47.2], [15.2, 47.4], [17.6, 47.6]]
    : [[11.0, 45.0], [13.2, 45.6], [15.4, 44.8], [17.6, 43.4]];
  const hemC: [number, number] = back ? [20, 47.6] : [20, 42.4];
  const outer = W(`M15.2 38.4 C13.6 39.6 11.8 42.0 ${hemL[0][0]} ${hemL[0][1]} ${scallop(symPts(hemL, hemC)).replace(/^L[\d. ]+/, '')} C28.2 42.0 26.4 39.6 24.8 38.4 Q20 39.4 15.2 38.4 Z`, 42);
  if (!back) {
    out.push(['body', {
      g: 'b', id: 'petti', fill: LACE, sil: true, line: s.line, lw: 0.35,
      d: W(`M16 40 L24 40 ${scallop(symPts([[14.6, 44.6], [16.4, 45.3], [18.2, 44.8]], [20, 45.3]).reverse())} Z`),
      extra: Array.from({ length: 6 }, (_, i) => `<circle cx="${f2(15.6 + i * 1.75)}" cy="44.4" r="0.28" fill="${s.c1}"/>`).join(''),
    }]);
    out.push(['body', {
      g: 'b', id: 'wineSkirt', fill: w.c, sil: true, line: w.line, lw: 0.4,
      d: W(`M16.6 39.4 L23.4 39.4 L24.8 43.8 ${scallop(symPts([[15.2, 43.8], [17.6, 44.4]], [20, 43.9]).reverse())} Z`),
      layers: [[1, 'M20.6 39 Q22.6 41 23 44.6 L26 44.6 L26 39 Z', w.c1], [0, 'M17.2 40.4 Q17.0 42.2 17.6 43.6 L18.2 43.6 Q17.6 42.2 17.8 40.4 Z', w.hi]],
    }]);
  }
  out.push(['body', {
    g: 'b', id: 'skirt', d: outer, fill: s.c, sil: true, line: s.line, lw: 0.45,
    layers: [
      [1, W('M21.4 38.6 Q24.6 41.4 25.6 48 L31 48 L31 38 Z', 42), s.c1],
      // 段のフリル（波の帯）
      [2, W(`M10 41.4 ${scallop(symPts([[12.2, 41.8], [14.4, 42.2], [16.6, 42.4], [18.8, 42.5]], [20, 42.5]), 0.5).replace(/^L/, 'L')} L30 41.4 L30 42.8 ${scallop(symPts([[12.2, 43.0], [14.4, 43.4], [16.6, 43.6], [18.8, 43.7]], [20, 43.7]).reverse(), 0.5).replace(/^L/, 'L')} L10 42.8 Z`, 42), s.c2],
      [0, W('M14.6 39.8 Q13.4 42.0 13.0 44.4 L13.6 44.6 Q14.0 42.2 15.2 40.0 Z', 42), s.hi],
      // すそのレース
      [3, W(back ? 'M8 46.4 L32 46.4 L32 49 L8 49 Z' : 'M8 44.4 Q20 41.6 32 44.4 L32 49 L8 49 Z', 42), LACE],
    ],
  }]);

  // コルセット（ワイン色。胸の下から腰まで、前は下へとがる）
  const dy = back ? 0 : c.bustDrop();
  const corsetL = `M14.6 ${f2(35.6 + dy)} Q15.6 37.0 15.5 38.0 Q15.0 39.4 14.4 40.4`;
  const corset = W(`${corsetL} L20 ${back ? 40.6 : 41.4} L25.6 40.4 Q25.0 39.4 24.5 38.0 Q24.4 37.0 25.4 ${f2(35.6 + dy)} Q22.6 ${f2(36.6 + dy)} 20 ${f2(35.8 + dy)} Q17.4 ${f2(36.6 + dy)} 14.6 ${f2(35.6 + dy)} Z`, 38);
  const strap = (y: number) => W(`M13 ${f2(y)} L27 ${f2(y)} L27 ${f2(y + 0.5)} L13 ${f2(y + 0.5)} Z`, 38);
  const buckle = (y: number) => `<rect x="21.3" y="${f2(y - 0.2)}" width="1.0" height="0.9" fill="none" stroke="${SILVER}" stroke-width="0.25"/>`;
  const lacing = Array.from({ length: 4 }, (_, i) => 36.6 + dy * 0.5 + i * 0.95).map((y) => `M19.3 ${f2(y)} L20.7 ${f2(y + 0.7)} M20.7 ${f2(y)} L19.3 ${f2(y + 0.7)}`).join(' ');
  const ys = [36.7 + dy * 0.6, 37.9 + dy * 0.3, 39.1];
  out.push(['body', {
    g: 'b', id: 'corset', d: corset, fill: w.c, sil: true, line: w.line, lw: 0.4,
    layers: [
      [1, W('M21.2 35 Q22.8 37.6 22.4 41.4 L27 41.4 L27 35 Z', 38), w.c1],
      [0, W('M15.6 36.8 Q16.2 38 15.8 39.6 L16.4 39.6 Q16.8 38 16.2 36.8 Z', 38), w.hi],
      ...(back ? [] : ys.map((y) => [3, strap(y), s.c1] as [number, string, string])),
    ],
    extra: `<path d="${lacing}" stroke="${s.c2}" stroke-width="0.28"/>${back ? '' : ys.map(buckle).join('')}`,
  }]);
  // ふくらんだ肩（袖の代わり。体の横に垂れて、すそにレース）
  const puff = c.xform(c.xform('M16.8 29.6 C14.2 29.2 12.2 30.4 12.0 32.6 C11.8 34.4 12.4 35.8 13.4 36.6 Q14.4 36.0 14.6 34.4 C14.8 32.6 15.6 31.0 17.0 30.4 Z', 16.8, 29.8, 0.88), 20, 32, c.bv(0.96, 1, 1.05), 1);
  out.push(['body', {
    g: 'b', id: 'puff', d: puff, fill: s.c, sil: true, pair: true, line: s.line, lw: 0.4,
    layers: [
      [0, 'M13.2 31.0 Q14.2 30.2 15.6 30.2 Q14.2 31.2 13.6 32.6 Z', s.hi],
      [1, 'M14.6 31.6 Q14.0 34.0 14.4 36.8 L16 36.8 L16 31.6 Z', s.c1],
      [3, 'M11 35.2 Q13 36.0 15 35.0 L15 37 L11 37 Z', LACE],
    ],
  }]);

  // 立ち襟（フリル）と、大きな黒いリボンと銀の十字
  if (back) {
    out.push(['body', { g: 'b', id: 'collar', d: 'M17.0 29.0 Q20 29.6 23.0 29.0 L23.2 30.6 Q20 31.2 16.8 30.6 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[0, 'M17.4 29.4 Q20 29.9 22.6 29.4 L22.6 29.8 Q20 30.2 17.4 29.8 Z', s.hi]] }]);
    out.push(['body', rawPart('backBow', bow(20, 38.9, 2.2, s))]);
  } else {
    out.push(['body', {
      g: 'b', id: 'collar', d: 'M17.0 28.8 Q20 29.4 23.0 28.8 L23.4 30.6 Q20 31.4 16.6 30.6 Z', fill: s.c, sil: true, line: s.line, lw: 0.4,
      layers: [[3, 'M16 30.0 Q20 30.8 24 30.0 L24 31.6 L16 31.6 Z', LACE]],
      extra: `<path d="${cross(20, 32.6, 0.9)}" fill="${SILVER}" stroke="${SILVER1}" stroke-width="0.15"/>`,
    }]);
    out.push(['body', rawPart('neckBow', bow(20, 30.9, 2.4, s))], ['body', rawPart('hipBow', bow(20 + 6 * c.bv(0.94, 1, 1.12), 39.6, 1.3, s))]);
  }
  return out;
}

/** 横向き（右向き）のゴシックドレス */
function gothicSide(c: Ctx, s: Shades, w: Shades, sock: Shades): Out {
  const out: Out = [];
  const W = (d: string, cy = 40) => c.xform(d, 19.4, cy, c.bv(0.94, 1, 1.07), 1);
  out.push(['body', thighStockingSide(c, sock, 46.4, LACE, true)]);
  // 後ろの長いすそ（脚の後ろ）
  out.push(['behind', {
    g: 'b', id: 'skirtBackS', fill: s.c1, sil: true, line: s.line, lw: 0.4,
    d: W(`M16.6 39 L22.6 39 L24.6 45.0 ${scallop([[24.6, 45.0], [22.4, 46.0], [19.6, 46.8], [16.4, 47.4], [13.2, 47.6], [10.6, 46.8]]).replace(/^L[\d. ]+/, '')} Z`),
    layers: [[2, 'M8 46.4 L30 44.6 L30 49 L8 49 Z', s.c2]],
  }]);
  // ブラウス
  const back12 = firstSegs(c.sBack(), 2);
  const front = segsFrom(c.sFront(), 4).replace(/^M/, 'L');
  const bodice = c.xform(`${back12} L16.4 39.4 L22.8 39.0 ${front} Q20 28.8 18.0 29.4 Z`, 19.4, 34, 1.05, 1);
  out.push(['body', {
    g: 'b', id: 'blouseS', d: bodice, fill: s.c, sil: true, line: s.line, lw: 0.45,
    layers: [
      [1, 'M12 29 Q18.4 33 18 38.4 L12 40 Z', s.c1],
      [2, c.xform('M19.8 35.4 Q21.8 36.6 23.6 34.6 L24 36.6 L19.8 36.6 Z', 22.2, 34, c.bustK(), c.bustK(), 0, c.bustDrop()), s.c2],
      [0, c.xform('M21.6 31.0 Q22.8 31.6 23.0 32.8 Q22.2 32.2 21.4 32.0 Z', 22.2, 33, c.bustK(), c.bustK(), 0, c.bustDrop()), s.hi],
    ],
  }]);
  // スカート（後ろが長く前が短い）とワイン色の段
  out.push(['body', {
    g: 'b', id: 'wineSkirtS', fill: w.c, sil: true, line: w.line, lw: 0.4,
    d: W(`M19.6 39.6 L23.0 39.2 L25.6 44.2 ${scallop([[25.6, 44.2], [23.6, 44.9], [21.4, 45.0]]).replace(/^L[\d. ]+/, '')} L19.6 43 Z`),
    layers: [[1, 'M22.6 39 Q24.6 41.6 25 45 L27 45 L27 39 Z', w.c1]],
  }]);
  out.push(['body', {
    g: 'b', id: 'skirtS', fill: s.c, sil: true, line: s.line, lw: 0.45,
    d: W(`M16.6 38.6 C14.2 40.0 12.2 42.4 11.4 45.4 ${scallop([[11.4, 45.4], [13.6, 46.2], [16.0, 46.0], [18.4, 45.2], [20.6, 44.2], [22.6, 43.4], [24.4, 43.0]]).replace(/^L[\d. ]+/, '')} C24.0 41.4 23.4 40.0 22.8 38.4 Q19.6 39.0 16.6 38.6 Z`),
    layers: [
      [1, 'M8 38 Q16.2 40 15.8 47 L8 47 Z', s.c1],
      [2, `M8 41.8 ${scallop([[10.8, 42.4], [13.6, 42.6], [16.4, 42.4], [19.2, 41.8], [22, 41.0], [25, 40.4]], 0.5).replace(/^L/, 'L')} L26 40.4 L26 41.6 ${scallop([[25, 41.6], [22, 42.2], [19.2, 43.0], [16.4, 43.6], [13.6, 43.8], [10.8, 43.6]], 0.5).replace(/^L/, 'L')} L8 43 Z`, s.c2],
      [3, 'M8 45.2 L20 44.6 L26 42.6 L26 49 L8 49 Z', LACE],
    ],
  }]);
  // コルセット
  const dy = c.bustDrop();
  const strap = (y: number) => `M14 ${f2(y)} L26 ${f2(y - 0.2)} L26 ${f2(y + 0.3)} L14 ${f2(y + 0.5)} Z`;
  out.push(['body', {
    g: 'b', id: 'corsetS', fill: w.c, sil: true, line: w.line, lw: 0.4,
    d: W(`M15.8 ${f2(35.4 + dy * 0.5)} Q16.8 37.2 16.6 38.6 Q16.4 39.6 16.2 40.6 L23.4 40.2 Q22.8 39.0 22.8 38.0 Q22.6 37.0 ${f2(22.8 + dy * 0.6)} ${f2(35.8 + dy)} Z`, 38),
    layers: [[1, 'M14 35 Q18.6 37.6 18 41 L14 41 Z', w.c1], [3, strap(36.8 + dy * 0.6), s.c1], [3, strap(38.0 + dy * 0.3), s.c1], [3, strap(39.2), s.c1]],
    extra: [36.8 + dy * 0.6, 38.0 + dy * 0.3, 39.2].map((y) => `<rect x="21.4" y="${f2(y - 0.3)}" width="0.9" height="0.9" fill="none" stroke="${SILVER}" stroke-width="0.25"/>`).join(''),
  }]);
  // ふくらんだ肩（手前の袖）
  out.push(['body', {
    g: 'b', id: 'puffS', fill: s.c, sil: true, line: s.line, lw: 0.4,
    d: 'M17.4 30.0 C19.4 29.0 21.8 30.0 21.8 32.4 C21.8 34.4 20.8 36.0 19.6 36.6 C18.4 36.2 17.4 34.8 17.2 33.0 C17.1 31.6 17.2 30.6 17.4 30.0 Z',
    layers: [[0, 'M18.4 30.6 Q20.0 30.0 21.0 31.0 Q19.6 31.0 18.8 31.8 Z', s.hi], [1, 'M17 33.4 Q19.4 35.0 21.8 33.4 L22 37 L17 37 Z', s.c1], [3, 'M16.8 35.4 Q19.4 36.4 22 35.2 L22 37.4 L16.8 37.4 Z', LACE]],
  }]);
  // 立ち襟とリボン（のどの前）
  out.push(['body', {
    g: 'b', id: 'collarS', fill: s.c, sil: true, line: s.line, lw: 0.4,
    d: 'M18.0 28.8 L22.2 28.8 L22.8 30.6 Q20.4 31.2 17.8 30.6 Z',
    layers: [[3, 'M17 30 L23 30 L23 31.4 L17 31.4 Z', LACE]],
  }]);
  out.push(['body', rawPart('neckBowS', `<g transform="translate(22.6 30.9) scale(0.5 1) translate(-22.6 -30.9)">${bow(22.6, 30.9, 2.2, s)}</g>`)]);
  return out;
}

/** 服のキー（`src/data/apparel.ts`）→ 新しい絵。ここにない服はまだ描かない */
export const PAWN2_WEAR: Record<string, WearArt> = {
  gothicdress: { layer: 5, draw: gothicDress },
};
