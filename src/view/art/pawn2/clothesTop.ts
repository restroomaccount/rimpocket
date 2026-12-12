/**
 * 上の服（区切り5-4）: ワイシャツ・チュニック・ブラウス・パーカー・セーター・ダッフルコート。
 * - 胴は体の輪郭より外に出る布（体の線をゆとりの倍率で広げる）。すそは腰〜ひざ。
 * - 袖は腕を描かずに、肩から体の横に垂れる形（ユーザー決定）。ブラウスはふくらんだ短い袖。
 * 形は体の座標（正面: 首の付け根 y29.4・肩 y32・くびれ y37.6・お尻 y42.6・ひざ y48）。
 */
import type { Part } from './index';
import { shades, firstSegs, segsFrom, rawPart, f2, type Ctx, type Out, type Shades, type WearArt } from './clothesKit';

const nums = (d: string) => d.match(/-?[\d.]+/g)!.map(Number);
/** 線の上の y の位置の x（点の並びを直線でつないで求める） */
function xAt(pts: [number, number][], y: number): number {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if ((y - y0) * (y - y1) <= 0 && y0 !== y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  return y < pts[0][1] ? pts[0][0] : pts[pts.length - 1][0];
}
/** C で区切った線の区間の終わりの点 */
const segEnds = (d: string): [number, number][] => d.split(' C').map((s) => nums(s).slice(-2) as [number, number]);

interface TorsoOpt {
  loose: number;
  hem: number;
  /** すそを外へ開く量 */
  flare?: number;
  /** 正面の首まわり: crew 丸首 / v V字 / high 首の付け根まで */
  neck?: 'crew' | 'v' | 'high';
}
/** 胴の布の形（線）。正面・後ろ・横 */
function torsoShape(c: Ctx, o: TorsoOpt): { d: string; hemY: number } {
  const n = f2;
  const { loose, hem } = o;
  const flare = o.flare ?? 0;
  if (c.dir === 'side') {
    const k = (d: string) => c.xform(d, 19.4, 34, loose, 1);
    const be = segEnds(c.sBack()); // 首・背中・くびれ・お尻・太もも
    const fe = segEnds(c.sFront()); // 太もも・太ももの前・おなか・胸の下・胸・首
    const back = k(firstSegs(c.sBack(), 2));
    const bx = 19.4 + (xAt([be[2], be[3], be[4]], hem) - 19.4) * loose - flare;
    const fx = 19.4 + (xAt([fe[2], fe[1], fe[0]], hem) - 19.4) * loose + flare * 0.8;
    const [wx, wy] = nums(back).slice(-2);
    const f39 = nums(k(`M${fe[2][0]} ${fe[2][1]}`));
    const up = k(segsFrom(c.sFront(), 3)).replace(/^M[\d. -]+/, '');
    const [sx, sy] = nums(back).slice(0, 2);
    const d = `${back} C${n(wx - 0.4)} ${n(wy + 1.6)} ${n(bx + 0.2)} ${n(hem - 1.4)} ${n(bx)} ${n(hem)} Q19.4 ${n(hem + 0.7)} ${n(fx)} ${n(hem - 0.2)} C${n(fx)} ${n(hem - 1.2)} ${n(f39[0])} ${n(f39[1] + 1.2)} ${n(f39[0])} ${n(f39[1])} ${up} Q19.6 28.8 ${sx} ${sy} Z`;
    return { d, hemY: hem };
  }
  const k = (d: string) => c.xform(d, 20, 34, loose, 1);
  const e = segEnds(c.bodyL()); // 首・肩・くびれ・お尻・ひざ
  const hx = 20 + (xAt([e[2], e[3], e[4]], hem) - 20) * loose - flare;
  let left: string;
  if (hem <= e[3][1] + 0.4) {
    const upper = k(firstSegs(c.bodyL(), 2));
    const [wx, wy] = nums(upper).slice(-2);
    left = `${upper} C${n(wx - 0.3)} ${n(wy + 1.4)} ${n(hx + 0.3)} ${n(hem - 1.2)} ${n(hx)} ${n(hem)}`;
  } else {
    const upper = k(firstSegs(c.bodyL(), 3));
    const [px, py] = nums(upper).slice(-2);
    left = `${upper} C${n(px - 0.1)} ${n(py + 1.6)} ${n(hx + 0.2)} ${n(hem - 1.6)} ${n(hx)} ${n(hem)}`;
  }
  const right = c.mirrorRev(left).replace(/^M/, 'L');
  const [sx, sy] = nums(left).slice(0, 2);
  const neck = c.dir === 'back' ? ` Q20 ${n(sy + 0.5)} ${sx} ${sy}`
    : o.neck === 'v' ? ` L20 ${n(33.4 + c.bustDrop() * 0.5)} L${sx} ${sy}`
    : o.neck === 'high' ? ` Q20 ${n(sy - 0.2)} ${sx} ${sy}`
    : ` Q20 ${n(sy + 1.4)} ${sx} ${sy}`;
  const d = `${left} Q20 ${n(hem + 0.6)} ${n(40 - hx)} ${n(hem)} ${right.replace(/^L[\d. -]+?(?= C)/, '')}${neck} Z`;
  return { d, hemY: hem };
}

/** 胴の部品（影・すその帯つき） */
function torso(c: Ctx, id: string, s: Shades, o: TorsoOpt, extraLayers: [number, string, string][] = [], extra = ''): Part {
  const { d } = torsoShape(c, o);
  const front = c.dir === 'front';
  const side = c.dir === 'side';
  const layers: [number, string, string][] = side
    ? [[1, 'M8 29 Q18.2 33 17.8 38.4 Q16.6 42 16.6 50 L8 50 Z', s.c1]]
    : [[1, c.xform('M21.4 30 Q24.6 35 23.8 39.4 Q25.0 43 24.6 50 L34 50 L34 29 Z', 20, 40, o.loose, 1), s.c1]];
  if (front) layers.push([2, c.bust('M14.4 34.8 Q17.2 36.4 19.6 35.2 Q17.6 37.2 14.8 36.2 Z', 'M25.6 34.8 Q22.8 36.4 20.4 35.2 Q22.4 37.2 25.2 36.2 Z'), s.c1]);
  if (side) layers.push([2, c.xform('M19.8 35.4 Q21.8 36.6 23.6 34.6 L24 36.6 L19.8 36.6 Z', 22.2, 34, c.bustK(), c.bustK(), 0, c.bustDrop()), s.c1]);
  return { g: 'b', id, d: front ? `${d} ${c.bustD()}` : d, fill: s.c, sil: true, line: s.line, lw: 0.45, stroke: d, layers: [...layers, ...extraLayers], extra };
}

/** 袖を描くか（試しに消している: 胴の形だけで服を表す） */
const SLEEVES = false;

interface SleeveOpt {
  /** 袖口の高さ（puff はふくらんだ短い袖） */
  len: number;
  puff?: boolean;
  /** 太さの倍率 */
  thick?: number;
  /** 袖口の帯（リブ・カフス） */
  cuff?: boolean;
}
/** 袖（腕は描かない。肩から体の横に垂れる形）。正面・後ろは左右、横は手前だけ */
function sleeve(c: Ctx, id: string, s: Shades, o: SleeveOpt): Part {
  const n = f2;
  const t = o.thick ?? 1;
  if (c.dir === 'side') {
    const d = o.puff
      ? 'M17.6 30.0 C19.6 29.2 21.8 30.2 21.8 32.4 C21.8 34.4 20.8 35.8 19.6 36.0 C18.6 35.8 17.6 34.6 17.4 32.8 C17.3 31.4 17.4 30.6 17.6 30.0 Z'
      : c.xform(`M17.8 30.0 C19.8 29.2 21.8 30.2 21.9 32.4 L21.6 ${n(o.len)} Q19.8 ${n(o.len + 0.6)} 18.0 ${n(o.len)} L17.4 32.8 C17.3 31.4 17.4 30.6 17.8 30.0 Z`, 19.6, 34, t, 1);
    return {
      g: 'b', id, d, fill: s.c, sil: true, line: s.line, lw: 0.4,
      layers: [
        [1, `M19.8 30 Q21.4 33 21.0 ${n(o.len + 1)} L23 ${n(o.len + 1)} L23 30 Z`, s.c1],
        ...(o.cuff ? [[2, `M16 ${n(o.len - 1.2)} L24 ${n(o.len - 1.2)} L24 ${n(o.len + 1)} L16 ${n(o.len + 1)} Z`, s.c1] as [number, string, string]] : []),
      ],
      extra: o.cuff ? `<path d="M16 ${n(o.len - 1.2)} L24 ${n(o.len - 1.2)}" stroke="${s.line}" stroke-width="0.3"/>` : '',
    };
  }
  const w = c.bv(0.96, 1, 1.06);
  const d = o.puff
    ? c.xform(c.xform('M16.8 29.6 C14.2 29.2 12.2 30.4 12.0 32.6 C11.8 34.4 12.4 35.8 13.4 36.6 Q14.4 36.0 14.6 34.4 C14.8 32.6 15.6 31.0 17.0 30.4 Z', 16.8, 29.8, 0.86), 20, 32, w, 1)
    : c.xform(c.xform(`M16.4 29.8 C13.8 29.8 12.3 31.2 12.1 33.4 L${n(11.8)} ${n(o.len - 0.2)} Q13.0 ${n(o.len + 0.5)} 14.4 ${n(o.len)} L14.9 34.4 C15.1 32.6 15.7 31.2 16.8 30.5 Z`, 14.4, 34, t, 1), 20, 32, w, 1);
  return {
    g: 'b', id, d, fill: s.c, sil: true, pair: true, line: s.line, lw: 0.4,
    layers: [
      [1, `M14.0 31.4 Q13.4 34 13.8 ${n(o.len + 1)} L16 ${n(o.len + 1)} L16 31.4 Z`, s.c1],
      ...(o.cuff ? [[2, `M10 ${n(o.len - 1.2)} L16 ${n(o.len - 1.2)} L16 ${n(o.len + 1)} L10 ${n(o.len + 1)} Z`, s.c1] as [number, string, string]] : []),
      ...(o.puff ? [[1, 'M11 35.0 Q13 35.8 15 34.8 L15 37 L11 37 Z', s.c1] as [number, string, string]] : []),
    ],
    extra: o.cuff ? `<path d="M10 ${n(o.len - 1.2)} L16 ${n(o.len - 1.2)}" stroke="${s.line}" stroke-width="0.3"/>` : '',
  };
}

/** すその帯（リブ） */
const hemBand = (c: Ctx, hem: number, s: Shades, h = 1.0): [number, string, string] =>
  [2, c.dir === 'side' ? `M4 ${f2(hem - h)} L36 ${f2(hem - h - 0.4)} L36 ${f2(hem + 2)} L4 ${f2(hem + 2)} Z` : `M4 ${f2(hem - h)} Q20 ${f2(hem - h + 0.6)} 36 ${f2(hem - h)} L36 ${f2(hem + 2)} L4 ${f2(hem + 2)} Z`, s.c1];
const hemLine = (c: Ctx, hem: number, s: Shades, h = 1.0) =>
  `<path d="${c.dir === 'side' ? `M4 ${f2(hem - h)} L36 ${f2(hem - h - 0.4)}` : `M4 ${f2(hem - h)} Q20 ${f2(hem - h + 0.6)} 36 ${f2(hem - h)}`}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`;

// ---------------------------------------------------------------------

/** ワイシャツ: 白、とがった襟、前のボタン、長い袖とカフス */
function dressshirt(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 41.8;
  const out: Out = [['body', torso(c, 'shirt', s, { loose: 1.05, hem, neck: 'high' }, [],
    c.dir === 'front' ? `<path d="M20 30.6 L20 ${hem}" stroke="${s.line}" stroke-width="0.3"/>${[32.6, 35.0, 37.4, 39.8].map((y) => `<circle cx="20.6" cy="${y}" r="0.25" fill="${s.line}"/>`).join('')}` : '')]];
  if (SLEEVES) out.push(['body', sleeve(c, 'shirtSleeve', s, { len: 39.6, cuff: true })]);
  // 襟
  if (c.dir === 'front') out.push(['body', { g: 'b', id: 'shirtCollar', d: 'M16.4 29.0 L20 30.8 L23.6 29.0 L24.0 30.4 L21.6 32.0 L20 30.9 L18.4 32.0 L16.0 30.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.35, layers: [[1, 'M20 30.8 L23.6 29 L24 30.4 L21.6 32 Z', s.c1]] }]);
  else if (c.dir === 'side') out.push(['body', { g: 'b', id: 'shirtCollarS', d: 'M17.6 28.8 L21.6 28.8 L22.6 30.8 L20.8 31.2 L19.6 30.0 L17.4 30.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.35 }]);
  else out.push(['body', { g: 'b', id: 'shirtCollarB', d: 'M16.6 28.8 Q20 28.4 23.4 28.8 L23.6 30.4 Q20 30.9 16.4 30.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.35 }]);
  return out;
}

/** チュニック: 腰の下までの丈で少し広がる、V字の首と編み上げ、腰のベルト */
function tunic(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 44.4;
  const belt = (c.dir === 'side'
    ? 'M4 38.0 L36 37.6 L36 39.0 L4 39.4 Z'
    : 'M4 38.0 Q20 38.8 36 38.0 L36 39.4 Q20 40.2 4 39.4 Z');
  const lace = c.dir === 'front' ? `<path d="M19.2 31.4 L20.8 32.2 M20.8 31.4 L19.2 32.2 M19.4 32.6 L20.6 33.2 M20.6 32.6 L19.4 33.2" stroke="${s.line}" stroke-width="0.25"/>` : '';
  const out: Out = [['body', torso(c, 'tunic', s, { loose: 1.07, hem, flare: 0.8, neck: 'v' }, [[3, belt, s.c2]],
    `<path d="${c.dir === 'side' ? 'M4 38.0 L36 37.6 M4 39.4 L36 39.0' : 'M4 38.0 Q20 38.8 36 38.0 M4 39.4 Q20 40.2 36 39.4'}" stroke="${s.line}" stroke-width="0.3" fill="none"/>${lace}${c.dir === 'front' ? `<rect x="19.2" y="38.2" width="1.6" height="1.3" fill="none" stroke="#c8b070" stroke-width="0.3"/>` : ''}`)]];
  if (SLEEVES) out.push(['body', sleeve(c, 'tunicSleeve', s, { len: 39.4, cuff: false })]);
  return out;
}

/** ブラウス: 丸い襟、首のリボン、ふくらんだ短い袖。すそは短め（下に入れる） */
function blouse(c: Ctx, col: number): Out {
  const s = shades(col);
  const out: Out = [['body', torso(c, 'blouse', s, { loose: 1.04, hem: 40.4, neck: 'high' }, [],
    c.dir === 'front' ? `<path d="M20 32 L20 40.4" stroke="${s.c1}" stroke-width="0.3"/>` : '')]];
  if (SLEEVES) out.push(['body', sleeve(c, 'blousePuff', s, { len: 36, puff: true })]);
  if (c.dir === 'front') {
    out.push(['body', { g: 'b', id: 'blouseCollar', d: 'M16.2 29.2 Q18 29.8 20 30.4 Q22 29.8 23.8 29.2 Q24.8 31.8 22.4 32.0 Q20.8 31.8 20 30.8 Q19.2 31.8 17.6 32.0 Q15.2 31.8 16.2 29.2 Z', fill: s.c, sil: true, line: s.line, lw: 0.35 }]);
    const r = shades(0xc84a5a);
    out.push(['body', rawPart('blouseRibbon', `<path d="M20 31.2 L18.4 30.4 L18.5 32.0 Z M20 31.2 L21.6 30.4 L21.5 32.0 Z M19.8 31.4 L19.2 33.2 L19.7 33.0 Z M20.2 31.4 L20.8 33.2 L20.3 33.0 Z" fill="${r.c}" stroke="${r.line}" stroke-width="0.25"/><circle cx="20" cy="31.2" r="0.4" fill="${r.c1}"/>`)]);
  } else if (c.dir === 'back') {
    out.push(['body', { g: 'b', id: 'blouseCollarB', d: 'M16.0 29.0 Q20 28.6 24.0 29.0 Q24.6 31.6 20 31.8 Q15.4 31.6 16.0 29.0 Z', fill: s.c, sil: true, line: s.line, lw: 0.35 }]);
  } else {
    out.push(['body', { g: 'b', id: 'blouseCollarS', d: 'M17.4 28.8 L21.8 28.8 Q23.0 30.8 21.6 31.2 Q19.4 31.4 17.2 30.6 Z', fill: s.c, sil: true, line: s.line, lw: 0.35 }]);
  }
  return out;
}

/** パーカー: フード（首の後ろ）、ひも、おなかのポケット、すそと袖口のリブ */
function hoodie(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 42.4;
  const out: Out = [];
  const pocket = c.dir === 'front' ? 'M16.0 38.8 L24.0 38.8 L25.0 41.4 L15.0 41.4 Z' : '';
  out.push(['body', torso(c, 'hoodie', s, { loose: 1.1, hem, neck: 'crew' }, [hemBand(c, hem, s)],
    hemLine(c, hem, s) + (pocket ? `<path d="${pocket}" fill="${s.c1}" stroke="${s.line}" stroke-width="0.3"/><path d="M16.0 38.8 L15.0 41.4 M24.0 38.8 L25.0 41.4" stroke="${s.line}" stroke-width="0.3"/>` : ''))]);
  if (SLEEVES) out.push(['body', sleeve(c, 'hoodieSleeve', s, { len: 40.2, thick: 1.15, cuff: true })]);
  // フード
  if (c.dir === 'front') {
    out.push(['body', { g: 'b', id: 'hood', d: 'M14.2 28.6 Q15.0 31.6 20 32.0 Q25.0 31.6 25.8 28.6 L24.4 29.0 Q22.4 30.8 20 30.8 Q17.6 30.8 15.6 29.0 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M20 30 L26 28 L26 32 L20 32 Z', s.c1]] }]);
    out.push(['body', rawPart('hoodStrings', `<path d="M18.6 31.0 L18.4 34.6 M21.4 31.0 L21.6 34.6" stroke="${s.line}" stroke-width="0.35"/><circle cx="18.4" cy="34.8" r="0.3" fill="${s.c2}"/><circle cx="21.6" cy="34.8" r="0.3" fill="${s.c2}"/>`)]);
  } else if (c.dir === 'back') {
    out.push(['body', { g: 'b', id: 'hoodB', d: 'M14.4 29.0 Q20 27.8 25.6 29.0 Q26.2 33.4 20 35.0 Q13.8 33.4 14.4 29.0 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M14 31.6 Q20 33.8 26 31.6 L26 36 L14 36 Z', s.c1]], extra: `<path d="M20 29.0 L20 34.6" stroke="${s.line}" stroke-width="0.3"/>` }]);
  } else {
    out.push(['body', { g: 'b', id: 'hoodS', d: 'M18.6 28.4 Q15.0 28.2 14.6 30.6 Q14.6 33.2 17.2 33.6 Q18.6 32.0 19.8 29.6 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M14 31.6 Q16.6 32.4 19 31 L19 34 L14 34 Z', s.c1]] }]);
    out.push(['body', rawPart('hoodStringS', `<path d="M21.4 30.6 L22.0 34.4" stroke="${s.line}" stroke-width="0.35"/><circle cx="22.0" cy="34.6" r="0.3" fill="${s.c2}"/>`)]);
  }
  return out;
}

/** セーター: 厚手でゆったり、首・すそ・袖口のリブ、縦の編み目 */
function sweater(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 42.0;
  const knit = c.dir === 'side'
    ? `<path d="M19.4 31 L19.6 41 M21.6 31 L22.2 41" stroke="${s.c1}" stroke-width="0.4" stroke-dasharray="0.5 0.35" fill="none"/>`
    : `<path d="M17.4 31 L17.0 41 M20 31 L20 41.4 M22.6 31 L23.0 41" stroke="${s.c1}" stroke-width="0.45" stroke-dasharray="0.5 0.35" fill="none"/>`;
  const out: Out = [['body', torso(c, 'sweater', s, { loose: 1.12, hem, neck: 'crew' }, [hemBand(c, hem, s, 1.2)], knit + hemLine(c, hem, s, 1.2))]];
  if (SLEEVES) out.push(['body', sleeve(c, 'sweaterSleeve', s, { len: 40.0, thick: 1.2, cuff: true })]);
  // 首のリブ
  const neck = c.dir === 'front' ? 'M16.4 29.2 Q20 31.6 23.6 29.2 L23.8 30.2 Q20 32.6 16.2 30.2 Z'
    : c.dir === 'back' ? 'M16.4 29.0 Q20 29.6 23.6 29.0 L23.8 30.0 Q20 30.6 16.2 30.0 Z'
    : 'M17.8 28.8 L21.8 28.8 L22.2 30.0 L17.6 30.2 Z';
  out.push(['body', { g: 'b', id: 'sweaterNeck', d: neck, fill: s.c1, sil: true, line: s.line, lw: 0.35 }]);
  return out;
}

/** ダッフルコート: ひざ上までの厚いコート、フード、トグル3つ、大きなポケット */
function duffle(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 47.4;
  const out: Out = [];
  const toggle = '#efe4c8';
  const front = c.dir === 'front';
  const tg = front ? [33.4, 36.4, 39.4].map((y) => `<rect x="${f2(19.0)}" y="${f2(y + c.bustDrop() * 0.3)}" width="2.0" height="0.65" rx="0.3" fill="${toggle}" stroke="${s.line}" stroke-width="0.25"/><path d="M18.2 ${f2(y + 0.32 + c.bustDrop() * 0.3)} L19 ${f2(y + 0.32 + c.bustDrop() * 0.3)} M21 ${f2(y + 0.32 + c.bustDrop() * 0.3)} L21.8 ${f2(y + 0.32 + c.bustDrop() * 0.3)}" stroke="${s.c2}" stroke-width="0.3"/>`).join('') : '';
  const pockets = front ? `<path d="${c.xform('M13.6 40.6 L17.4 40.6 L17.6 44.2 L13.6 44.2 Z M26.4 40.6 L22.6 40.6 L22.4 44.2 L26.4 44.2 Z', 20, 42, c.bv(0.95, 1, 1.1), 1)}" fill="${s.c1}" stroke="${s.line}" stroke-width="0.3"/>` : '';
  const placket = front ? `<path d="M20.4 32.0 L20.6 ${hem}" stroke="${s.line}" stroke-width="0.3"/>` : c.dir === 'back' ? `<path d="M20 36 L20 ${hem}" stroke="${s.line}" stroke-width="0.3"/>` : '';
  out.push(['body', torso(c, 'duffle', s, { loose: 1.14, hem, flare: 0.9, neck: 'high' }, [], placket + pockets + tg)]);
  if (SLEEVES) out.push(['body', sleeve(c, 'duffleSleeve', s, { len: 40.6, thick: 1.25, cuff: true })]);
  if (front) {
    out.push(['body', { g: 'b', id: 'duffleHood', d: 'M14.0 28.4 Q14.6 31.4 20 31.6 Q25.4 31.4 26.0 28.4 L24.6 28.8 Q22.4 30.4 20 30.4 Q17.6 30.4 15.4 28.8 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M20 30 L26 28 L26 32 L20 32 Z', s.c1]] }]);
  } else if (c.dir === 'back') {
    out.push(['body', { g: 'b', id: 'duffleHoodB', d: 'M14.2 29.0 Q20 27.6 25.8 29.0 Q26.6 34.0 20 35.6 Q13.4 34.0 14.2 29.0 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M14 32 Q20 34.4 26 32 L26 37 L14 37 Z', s.c1]], extra: `<path d="M20 29.0 L20 35.2" stroke="${s.line}" stroke-width="0.3"/>` }]);
  } else {
    out.push(['body', { g: 'b', id: 'duffleHoodS', d: 'M18.6 28.2 Q14.6 28.0 14.2 30.8 Q14.2 33.6 17.0 34.0 Q18.6 32.2 19.8 29.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M14 31.8 Q16.6 32.6 19 31.2 L19 34.4 L14 34.4 Z', s.c1]] }]);
    out.push(['body', rawPart('duffleToggleS', [33.6, 36.6, 39.6].map((y) => `<rect x="${f2(22.4 + c.bustDrop() * 0.3)}" y="${f2(y)}" width="0.8" height="0.6" rx="0.25" fill="${toggle}" stroke="${s.line}" stroke-width="0.2"/>`).join(''))]);
  }
  return out;
}

export const TOP_WEAR: Record<string, WearArt> = {
  dressshirt: { layer: 4, draw: dressshirt },
  tunic: { layer: 4, draw: tunic },
  blouse: { layer: 4, draw: blouse },
  hoodie: { layer: 4, draw: hoodie },
  sweater: { layer: 4.2, draw: sweater },
  duffle: { layer: 6, draw: duffle },
};
