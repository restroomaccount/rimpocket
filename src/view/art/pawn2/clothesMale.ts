/**
 * 男性専用の服（区切り6-4）: トランクス・海パン・タンクトップ・ロングコート・袴・執事服・紋付袴・タキシード。
 * 参考はユーザーの絵 docs/ref/clothes-male.jpg。方針は区切り5と同じ（色は服の色だけ・光沢なし・袖は描かない）。
 * - 素体に張り付かないように: 布は体の線をゆとりの倍率で広げ、すそは少し開いて体から離す。
 *   厚い布（コート・羽織・袴）はゆとりを大きく、すその内側の影（裏地）と、たるみのしわで厚みと中の空気を出す。
 * 形は男性の素体の座標（正面: 首の付け根 y29.4・肩 (12.6, 32)・くびれ (14.7, 37.8)・お尻 (14.2, 42.6)・ひざ y48・足首 y51.6）。
 */
import type { Part } from './index';
import { shades, socks, shoes, rawPart, f2, type Ctx, type Out, type Shades, type WearArt } from './clothesKit';
import { torso } from './clothesTop';
import { pantsUpper, trouserLeg } from './clothesBottom';

const WHITE = shades(0xf6f4ee);
const INNER = shades(0x2c2a34);
const BLACK_SHOE = shades(0x2a2430);
const n = f2;
/** 閉じた形を左右反転（向きは変えない。M・L・Q・C の絶対座標だけの線） */
const flipX = (d: string) => { let i = 0; return d.replace(/-?[\d.]+/g, (m) => (i++ % 2 === 0 ? String(n(40 - +m)) : m)); };

// ---------------------------------------------------------------------
// 体の線を y でたどる道具（C だけの線を細かい点にして、y の位置の x を求める）
// ---------------------------------------------------------------------

function sample(d: string): [number, number][] {
  const v = d.match(/-?[\d.]+/g)!.map(Number);
  const pts: [number, number][] = [[v[0], v[1]]];
  for (let i = 2; i + 5 < v.length; i += 6) {
    const [x0, y0] = pts[pts.length - 1];
    const [a, b, cc, dd, e, f] = v.slice(i, i + 6);
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, u = 1 - t;
      pts.push([u * u * u * x0 + 3 * u * u * t * a + 3 * u * t * t * cc + t * t * t * e, u * u * u * y0 + 3 * u * u * t * b + 3 * u * t * t * dd + t * t * t * f]);
    }
  }
  return pts;
}
function xAt(pts: [number, number][], y: number): number {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if ((y - y0) * (y - y1) <= 0 && y0 !== y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  return y < pts[0][1] ? pts[0][0] : pts[pts.length - 1][0];
}
const range = (a: number, b: number, step = 0.8) => {
  const out: number[] = [];
  for (let y = a; y < b - 0.01; y += step) out.push(y);
  return [...out, b];
};
/** 体の左の線を loose 倍に広げた x（正面・後ろ） */
const leftX = (c: Ctx, loose: number) => { const p = sample(c.bodyL()); return (y: number) => 20 + (xAt(p, y) - 20) * loose; };
/** 横の背中側・前側の線を広げた x */
const backX = (c: Ctx, loose: number) => { const p = sample(c.sBack()); return (y: number) => 19.4 + (xAt(p, y) - 19.4) * loose; };
const frontX = (c: Ctx, loose: number) => { const p = sample(c.sFront()).reverse(); return (y: number) => 19.4 + (xAt(p, y) - 19.4) * loose; };

// ---------------------------------------------------------------------
// トランクス・海パン（腰から太ももの半ばまで。ゆったりした筒で、すそは脚から離れる）
// ---------------------------------------------------------------------

/** 腰のゴムの帯の y（正面・後ろ・横） */
const waistY = (c: Ctx) => (c.dir === 'side' ? 39.1 : 37.8);

function shortsBase(c: Ctx, id: string, s: Shades, hem: number, loose: number, flare: number, extra: string, layers: [number, string, string][]): Part {
  const p = pantsUpper(c, id, s, loose, hem, flare);
  const wy = waistY(c);
  const band: [number, string, string] = c.dir === 'side'
    ? [3, `M0 ${n(wy - 0.9)} L40 ${n(wy - 1.5)} L40 ${n(wy + 0.3)} L0 ${n(wy + 0.9)} Z`, s.c1]
    : [3, `M0 ${n(wy - 0.4)} Q20 ${n(wy + 0.4)} 40 ${n(wy - 0.4)} L40 ${n(wy + 1.1)} Q20 ${n(wy + 1.9)} 0 ${n(wy + 1.1)} Z`, s.c1];
  const bandLine = c.dir === 'side' ? `M0 ${n(wy + 0.9)} L40 ${n(wy + 0.3)}` : `M0 ${n(wy + 1.1)} Q20 ${n(wy + 1.9)} 40 ${n(wy + 1.1)}`;
  // 股は線だけ（ユーザー決定）。すその内側に影の帯（布の厚み）
  const crotch = c.dir === 'side' ? '' : `M20 ${n(hem - 2.4)} L20 ${n(hem + 0.1)}`;
  const hemShade: [number, string, string] = c.dir === 'side'
    ? [2, `M0 ${n(hem - 0.3)} L40 ${n(hem - 0.9)} L40 50 L0 50 Z`, s.c1]
    : [2, `M0 ${n(hem - 0.5)} Q20 ${n(hem + 0.4)} 40 ${n(hem - 0.5)} L40 50 L0 50 Z`, s.c1];
  // たるみのしわ（太ももの付け根から）
  const folds = c.dir === 'side'
    ? `M17.0 ${n(hem - 2.6)} Q17.6 ${n(hem - 1.2)} 17.4 ${n(hem - 0.2)} M21.2 ${n(hem - 3.0)} Q21.8 ${n(hem - 1.6)} 22.6 ${n(hem - 0.6)}`
    : `M15.4 ${n(hem - 3.0)} Q15.0 ${n(hem - 1.4)} 14.4 ${n(hem - 0.2)} M24.6 ${n(hem - 3.0)} Q25.0 ${n(hem - 1.4)} 25.6 ${n(hem - 0.2)} M18.4 ${n(hem - 1.8)} Q18.8 ${n(hem - 0.8)} 18.6 ${n(hem)}`;
  return {
    ...p,
    layers: [...layers, [1, p.layers![0][1], s.c1], hemShade, band],
    extra: `<path d="${bandLine} ${crotch}" stroke="${s.line}" stroke-width="0.3" fill="none"/><path d="${folds}" stroke="${s.c2}" stroke-width="0.3" fill="none" stroke-linecap="round"/>${extra}`,
  };
}

/** トランクス: ゆったりしたチェック柄、前あきのボタン */
function underM(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 46.2;
  const st = 1.7;
  const vs = Array.from({ length: 14 }, (_, i) => 8.6 + i * st).map((x) => `M${n(x)} 36 L${n(x + 0.55)} 36 L${n(x + 0.55)} 50 L${n(x)} 50 Z`).join(' ');
  const hs = Array.from({ length: 8 }, (_, i) => 38.6 + i * st).map((y) => `M0 ${n(y)} L40 ${n(y)} L40 ${n(y + 0.55)} L0 ${n(y + 0.55)} Z`).join(' ');
  const thin = Array.from({ length: 14 }, (_, i) => 9.6 + i * st).map((x) => `M${n(x)} 36 L${n(x)} 50`).join(' ')
    + Array.from({ length: 8 }, (_, i) => 39.6 + i * st).map((y) => ` M0 ${n(y)} L40 ${n(y)}`).join('');
  const fly = c.dir === 'front' ? `<path d="M20.6 ${n(waistY(c) + 1.4)} Q20.8 41.2 20.2 42.4" stroke="${s.line}" stroke-width="0.3" fill="none"/><circle cx="20.0" cy="${n(waistY(c) + 2.2)}" r="0.28" fill="${WHITE.c}" stroke="${s.line}" stroke-width="0.15"/>` : '';
  return [['body', shortsBase(c, 'boxers', s, hem, 1.1, 0.7,
    `<path d="${thin}" stroke="${WHITE.c1}" stroke-width="0.18" opacity="0.7"/>${fly}`,
    [[1, vs, s.c1], [1, hs, s.c1]])]];
}

/** 海パン: 紺、横の白い線、前のひも */
function trunks(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 45.6;
  const wy = waistY(c);
  let stripe: string;
  if (c.dir === 'side') {
    stripe = `M19.2 ${n(wy - 0.4)} L19.8 ${n(wy - 0.5)} L20.2 ${n(hem + 0.4)} L19.5 ${n(hem + 0.5)} Z`;
  } else {
    const L = leftX(c, 1.08);
    const x0 = L(wy + 1.2) + 0.5, x1 = L(42.6) - 0.6 + 0.45;
    const one = `M${n(x0)} ${n(wy + 1.0)} L${n(x0 + 0.7)} ${n(wy + 1.0)} L${n(x1 + 0.7)} ${n(hem + 0.4)} L${n(x1 - 0.1)} ${n(hem + 0.4)} Z`;
    stripe = `${one} ${flipX(one)}`;
  }
  const cord = c.dir === 'front'
    ? `<path d="M19.3 ${n(wy + 0.5)} Q19.0 ${n(wy + 1.8)} 18.6 ${n(wy + 2.6)} M20.7 ${n(wy + 0.5)} Q21.0 ${n(wy + 1.8)} 21.5 ${n(wy + 2.4)} M19.3 ${n(wy + 0.5)} Q20 ${n(wy + 1.0)} 20.7 ${n(wy + 0.5)}" stroke="${WHITE.c}" stroke-width="0.35" fill="none" stroke-linecap="round"/>`
    : '';
  return [['body', shortsBase(c, 'swimTrunks', s, hem, 1.08, 0.5, cord, [[3, stripe, WHITE.c]])]];
}

// ---------------------------------------------------------------------
// タンクトップ（白。広いえりぐりと袖ぐり、すそは腰で少しゆるむ）
// ---------------------------------------------------------------------

function tankTop(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 41.8;
  const L = 1.05;
  let d: string; let shade: string; let rib: string;
  if (c.dir === 'side') {
    const B = backX(c, L), F = frontX(c, L);
    const back = range(32.2, hem).map((y) => `L${n(B(y))} ${n(y)}`).join(' ');
    const front = range(33.4, hem).reverse().map((y) => `L${n(F(y))} ${n(y)}`).join(' ');
    d = `M17.8 28.9 L16.6 29.2 Q15.9 30.4 ${n(B(32.2))} 32.2 ${back} L${n(B(hem) - 0.3)} ${n(hem)} Q19.4 ${n(hem + 0.7)} ${n(F(hem) + 0.3)} ${n(hem - 0.2)} ${front.replace(/^L/, 'L')} Q21.9 31.6 21.3 28.9 L20.2 28.8 C20.4 32.6 19.8 34.8 19.0 34.8 C18.0 34.8 17.6 32.4 17.8 28.9 Z`;
    shade = 'M8 29 Q17.6 33 17.4 38.4 Q16.8 42 16.6 46 L8 46 Z';
    rib = `M20.2 28.8 C20.4 32.6 19.8 34.8 19.0 34.8 C18.0 34.8 17.6 32.4 17.8 28.9 M21.3 28.9 Q21.9 31.6 ${n(F(33.4))} 33.4`;
  } else {
    const X = leftX(c, L);
    const left = range(34.6, hem).map((y) => `L${n(X(y))} ${n(y)}`).join(' ');
    const hx = X(hem) - 0.3;
    const lpath = `M17.9 28.9 L15.2 29.2 Q15.1 33.2 ${n(X(34.6))} 34.6 ${left} L${n(hx)} ${n(hem)}`;
    // 右側は点を左右反転して逆順にたどる（mirrorRev は Q と L のまじった線を正しく反転できない）
    const rightUp = range(34.6, hem).reverse().map((y) => `L${n(40 - X(y))} ${n(y)}`).join(' ');
    const neckY = c.dir === 'front' ? 33.4 : 31.2;
    d = `${lpath} Q20 ${n(hem + 0.8)} ${n(40 - hx)} ${n(hem)} ${rightUp} Q24.9 33.2 24.8 29.2 L22.1 28.9 Q20 ${neckY} 17.9 28.9 Z`;
    shade = c.xform('M21.6 30 Q24.6 35 23.8 39.4 Q24.4 42 24.2 46 L34 46 L34 29 Z', 20, 40, L, 1);
    rib = `M22.1 28.9 Q20 ${neckY} 17.9 28.9 M15.2 29.2 Q15.1 33.2 ${n(X(34.6))} 34.6 M24.8 29.2 Q24.9 33.2 ${n(40 - X(34.6))} 34.6`;
  }
  // すそのたるみ（腰で布が少し余る）
  const folds = c.dir === 'side' ? `M20.8 ${n(hem - 2.6)} Q21.6 ${n(hem - 1.2)} 21.4 ${n(hem)}` : `M16.6 ${n(hem - 2.8)} Q16.4 ${n(hem - 1.2)} 16.0 ${n(hem)} M23.4 ${n(hem - 2.8)} Q23.6 ${n(hem - 1.2)} 24.0 ${n(hem)}`;
  return [['body', {
    g: 'b', id: 'tankTop', d, fill: s.c, sil: true, line: s.line, lw: 0.45,
    layers: [[1, shade, s.c1], [2, c.dir === 'side' ? `M0 ${n(hem - 0.6)} L40 ${n(hem - 1.0)} L40 50 L0 50 Z` : `M0 ${n(hem - 0.6)} Q20 ${n(hem + 0.2)} 40 ${n(hem - 0.6)} L40 50 L0 50 Z`, s.c1]],
    extra: `<path d="${rib}" stroke="${s.c1}" stroke-width="0.5" fill="none"/><path d="${folds}" stroke="${s.c1}" stroke-width="0.35" fill="none" stroke-linecap="round"/>`,
  }]];
}

// ---------------------------------------------------------------------
// ロングコート（ひざ下までのトレンチコート。大きな襟、ダブルのボタン、ベルト）
// ---------------------------------------------------------------------

function longcoat(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 49.0;
  const out: Out = [];
  const belt = c.dir === 'side' ? `M0 38.0 L40 37.6 L40 39.2 L0 39.6 Z` : `M0 37.8 Q20 38.6 40 37.8 L40 39.4 Q20 40.2 0 39.4 Z`;
  const beltLine = c.dir === 'side' ? 'M0 38.0 L40 37.6 M0 39.6 L40 39.2' : 'M0 37.8 Q20 38.6 40 37.8 M0 39.4 Q20 40.2 40 39.4';
  // すその内側（裏地）と、ベルトから下のたるみのしわ
  const lining: [number, string, string] = c.dir === 'side'
    ? [2, `M0 ${n(hem - 0.7)} L40 ${n(hem - 1.3)} L40 54 L0 54 Z`, s.c2]
    : [2, `M0 ${n(hem - 0.6)} Q20 ${n(hem + 0.4)} 40 ${n(hem - 0.6)} L40 54 L0 54 Z`, s.c1];
  if (c.dir === 'front') {
    // 中のシャツ（えりの V にのぞく）
    out.push(['body', { g: 'b', id: 'coatInner', d: 'M16.6 29.2 L23.4 29.2 L20 35.4 Z', fill: INNER.c, line: INNER.line, lw: 0.3 }]);
    // 前の打ち合わせ: ベルトから下は少し開いて、裏地がのぞく
    const open: [number, string, string] = [2, `M21.0 39.6 L19.2 ${n(hem + 1)} L23.6 ${n(hem + 1)} Z`, s.c2];
    const btn = [34.6, 36.6].flatMap((y) => [[17.4, y], [23.4, y]]).map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="0.42" fill="${s.c2}" stroke="${s.line}" stroke-width="0.18"/>`).join('');
    const folds = `M15.8 40.4 Q15.2 44.4 14.6 ${n(hem - 0.4)} M24.4 40.4 Q25.2 44.6 25.8 ${n(hem - 0.4)} M17.6 41.2 Q17.4 45 17.0 ${n(hem - 1)}`;
    out.push(['body', torso(c, 'coat', s, { loose: 1.2, hem, flare: 2.4, neck: 'v' }, [open, lining, [3, belt, s.c1]],
      `<path d="M21.0 35.6 L21.0 39.6 L19.2 ${n(hem + 0.5)} M21.0 39.6 L23.6 ${n(hem + 0.5)}" stroke="${s.line}" stroke-width="0.3" fill="none"/><path d="${beltLine}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
      + `<path d="${folds}" stroke="${s.c1}" stroke-width="0.4" fill="none" stroke-linecap="round"/>${btn}<rect x="19.6" y="37.7" width="1.8" height="1.9" fill="none" stroke="${s.c2}" stroke-width="0.35"/>`)]);
    // 大きな襟（左右。右が上に重なる）
    const lap = 'M16.8 28.8 Q15.0 29.0 14.0 30.0 L15.6 31.2 L14.8 32.0 Q17.2 34.4 20.0 35.8 L20.4 35.0 Q18.0 32.2 17.4 29.6 Z';
    for (const [id, dd] of [['lapelL', lap], ['lapelR', flipX(lap)]] as const) {
      out.push(['body', { g: 'b', id, d: dd, fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, id === 'lapelL' ? 'M14 31 L20 36 L14 36 Z' : 'M26 31 L20 36 L26 36 Z', s.c1]] }]);
    }
  } else if (c.dir === 'back') {
    // 背中の当て布（肩）・まん中の縫い目と、ベルトから下のスリット
    const yoke: [number, string, string] = [1, 'M10 29 L30 29 L30 31.6 Q20 34.4 10 31.6 Z', s.c1];
    out.push(['body', torso(c, 'coatB', s, { loose: 1.2, hem, flare: 2.4 }, [yoke, lining, [3, belt, s.c1], [2, `M20 44.4 L21.2 ${n(hem + 1)} L20 ${n(hem + 1)} Z`, s.c2]],
      `<path d="M10 31.6 Q20 34.4 30 31.6" stroke="${s.line}" stroke-width="0.3" fill="none"/><path d="${beltLine}" stroke="${s.line}" stroke-width="0.3" fill="none"/><path d="M20 33.4 L20 37.8 M20 39.6 L20 ${n(hem + 0.4)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
      + `<path d="M15.6 40.4 Q15.0 44.4 14.4 ${n(hem - 0.4)} M24.4 40.4 Q25.0 44.4 25.6 ${n(hem - 0.4)}" stroke="${s.c1}" stroke-width="0.4" fill="none" stroke-linecap="round"/>`)]);
    out.push(['body', { g: 'b', id: 'coatCollarB', d: 'M15.4 28.6 Q20 28.0 24.6 28.6 L25.0 30.6 Q20 31.4 15.0 30.6 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M15 30 Q20 30.8 25 30 L25 31 L15 31 Z', s.c1]] }]);
  } else {
    out.push(['body', torso(c, 'coatS', s, { loose: 1.22, hem, flare: 2.8 }, [lining, [3, belt, s.c1]],
      `<path d="${beltLine}" stroke="${s.line}" stroke-width="0.3" fill="none"/><path d="M23.4 35.6 Q23.8 40 24.6 ${n(hem - 0.6)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
      + `<path d="M17.4 40.4 Q16.4 44.4 15.6 ${n(hem - 0.6)} M20.6 40.6 Q20.8 44.6 21.2 ${n(hem - 0.6)}" stroke="${s.c1}" stroke-width="0.4" fill="none" stroke-linecap="round"/>`
      + `<circle cx="22.8" cy="34.8" r="0.38" fill="${s.c2}"/><circle cx="23.0" cy="36.6" r="0.38" fill="${s.c2}"/>`)]);
    out.push(['body', { g: 'b', id: 'coatCollarS', d: 'M17.2 28.4 Q19.6 28.0 21.6 28.6 L23.6 32.4 Q22.6 33.6 21.4 33.0 Q20.6 31.0 18.8 30.6 Q17.6 30.6 16.8 30.8 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M16 30 Q19 30.6 21 31.4 L21 34 L16 34 Z', s.c1]] }]);
  }
  return out;
}

// ---------------------------------------------------------------------
// 袴（腰の高い位置から足首まで大きく広がる。ひだ・前のひも・後ろの腰板）
// ---------------------------------------------------------------------

interface HakamaOpt { stripes?: boolean }
function hakamaParts(c: Ctx, s: Shades, o: HakamaOpt = {}): Part[] {
  const hem = 52.2;
  const W = (d: string) => c.xform(d, c.dir === 'side' ? 19.4 : 20, 44, c.bv(0.94, 1, 1.1), 1);
  const out: Part[] = [];
  const top = 36.8;
  const stripeD = (xs: number[]) => xs.map((x) => `M${n(x)} ${top} L${n(20 + (x - 20) * 1.55)} ${hem + 1}`).join(' ');
  if (c.dir === 'side') {
    const d = W(`M16.2 ${top} L23.0 ${n(top - 0.2)} C24.8 41.0 26.8 46.8 27.8 ${n(hem - 0.2)} Q19 ${n(hem + 0.9)} 10.2 ${n(hem + 0.2)} C11.4 46.8 13.8 41.0 16.2 ${top} Z`);
    out.push({
      g: 'b', id: 'hakamaS', d, fill: s.c, sil: true, line: s.line, lw: 0.45,
      layers: [
        [1, W(`M8 ${top} Q16.8 41 15.4 ${hem + 1} L8 ${hem + 1} Z`), s.c1],
        // 腰の横のあき（中の着物がのぞく）
        [2, W(`M18.4 ${n(top + 0.4)} L19.4 41.6 L20.4 ${n(top + 0.4)} Z`), s.c2],
        [2, `M0 ${n(hem - 0.6)} L40 ${n(hem - 1.0)} L40 56 L0 56 Z`, s.c1],
        [3, W(`M0 ${n(top - 0.2)} L40 ${n(top - 0.4)} L40 ${n(top + 1.0)} L0 ${n(top + 1.2)} Z`), s.c1],
      ],
      extra: `<path d="${W(`M17.2 ${top + 1.4} L14.8 ${hem} M21.6 ${top + 1.2} L23.0 ${hem} M23.0 ${top + 1.0} L25.6 ${hem - 0.4}`)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
        + (o.stripes ? `<path d="${W(`M15.6 ${top + 1.4} L12.4 ${hem} M18.6 ${top + 1.4} L17.8 ${hem} M20.2 ${top + 1.4} L20.6 ${hem} M24.0 ${top + 1.0} L26.6 ${hem - 0.4}`)}" stroke="${s.c2}" stroke-width="0.3" fill="none"/>` : ''),
    });
    // 後ろの腰板
    out.push({ g: 'b', id: 'koshiitaS', d: W(`M14.6 ${n(top - 0.8)} L16.8 ${n(top - 0.8)} L16.6 ${n(top + 2.6)} L14.2 ${n(top + 2.6)} Z`), fill: s.c, sil: true, line: s.line, lw: 0.4 });
    return out;
  }
  const back = c.dir === 'back';
  const d = W(`M14.6 ${top} Q20 ${n(top + 0.5)} 25.4 ${top} C26.8 40.8 28.6 46.6 29.4 ${hem} Q24.8 ${n(hem + 0.8)} 20 ${n(hem + 0.2)} Q15.2 ${n(hem + 0.8)} 10.6 ${hem} C11.4 46.6 13.2 40.8 14.6 ${top} Z`);
  const pleats = [-4.2, -2.4, -0.8, 0.8, 2.4, 4.2].map((dx) => `M${n(20 + dx)} ${n(top + 1.4)} L${n(20 + dx * 1.9)} ${n(hem + 0.2 - Math.abs(dx) * 0.05)}`).join(' ');
  out.push({
    g: 'b', id: back ? 'hakamaB' : 'hakama', d, fill: s.c, sil: true, line: s.line, lw: 0.45,
    layers: [
      [1, W(`M22.0 ${top} Q26.2 42 26.6 ${hem + 1} L34 ${hem + 1} L34 ${top} Z`), s.c1],
      [1, W(`M17.2 ${n(top + 1.4)} L20 ${n(top + 1.4)} L20 ${hem + 1} L15.4 ${hem + 1} Z`), s.c1],
      [2, `M0 ${n(hem - 0.6)} Q20 ${n(hem + 0.2)} 40 ${n(hem - 0.6)} L40 56 L0 56 Z`, s.c1],
      // ひも（腰に何重にも巻く帯）
      [3, W(`M0 ${n(top - 0.3)} Q20 ${n(top + 0.3)} 40 ${n(top - 0.3)} L40 ${n(top + 1.2)} Q20 ${n(top + 1.8)} 0 ${n(top + 1.2)} Z`), s.c1],
    ],
    extra: `<path d="${W(pleats)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
      + (o.stripes ? `<path d="${W(stripeD([16.0, 17.6, 19.2, 20.8, 22.4, 24.0]))}" stroke="${s.c2}" stroke-width="0.28" fill="none"/>` : '')
      + `<path d="${W(`M0 ${n(top + 1.2)} Q20 ${n(top + 1.8)} 40 ${n(top + 1.2)}`)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
      // 股は線だけ
      + `<path d="M20 46.4 L20 ${n(hem + 0.2)}" stroke="${s.line}" stroke-width="0.35" fill="none"/>`,
  });
  if (back) {
    // 腰板（後ろの台形の板）
    out.push({ g: 'b', id: 'koshiita', d: W(`M16.2 ${n(top - 1.0)} L23.8 ${n(top - 1.0)} L24.8 ${n(top + 2.6)} Q20 ${n(top + 3.1)} 15.2 ${n(top + 2.6)} Z`), fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, W(`M21.6 ${top - 2} L26 ${top - 2} L26 ${top + 4} L22.2 ${top + 4} Z`), s.c1]] });
  } else {
    // 前のひもの結び（十文字）
    out.push(rawPart('hakamaKnot', `<path d="M18.8 ${n(top + 0.2)} L21.2 ${n(top + 1.2)} M21.2 ${n(top + 0.2)} L18.8 ${n(top + 1.2)}" stroke="${s.line}" stroke-width="0.9" stroke-linecap="round"/><path d="M18.8 ${n(top + 0.2)} L21.2 ${n(top + 1.2)} M21.2 ${n(top + 0.2)} L18.8 ${n(top + 1.2)}" stroke="${s.c1}" stroke-width="0.5" stroke-linecap="round"/>`));
  }
  return out;
}

const TABI = shades(0xf6f4ee);
const ZORI = shades(0x5a4232);

function hakama(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', socks(c, TABI)], ['foot', shoes(c, ZORI)], ...hakamaParts(c, s).map((p) => ['body', p] as ['body', Part])];
}

// ---------------------------------------------------------------------
// 洋装の上着（執事服・タキシード）: 白いシャツ・中のベスト・前の開いた上着
// ---------------------------------------------------------------------

function suitPants(c: Ctx, s: Shades, satin = false): Out {
  const up = pantsUpper(c, 'suitPants', s, 1.08);
  const leg = trouserLeg(c, 'suitLeg', s);
  if (satin) {
    const st = c.dir === 'side' ? `<path d="M19.6 40 L19.4 52" stroke="${s.c2}" stroke-width="0.5"/>` : '';
    up.extra = (up.extra ?? '') + st;
    if (c.dir === 'side') leg.extra = (leg.extra ?? '') + `<path d="M18.9 46.4 L18.9 52" stroke="${s.c2}" stroke-width="0.5"/>`;
  }
  return [['leg', socks(c, BLACK_SHOE)], ['foot', shoes(c, BLACK_SHOE)], ['foot', leg], ['body', up]];
}

interface SuitOpt {
  hem: number;
  /** 中のベストの色（なしならシャツが広く見える） */
  vest?: Shades;
  /** 首元: tie ネクタイ / bow 蝶ネクタイ */
  neck: 'tie' | 'bow';
  /** 後ろの燕尾 */
  tails?: boolean;
}

function suit(c: Ctx, col: number, o: SuitOpt, idp: string): Out {
  const s = shades(col);
  const out: Out = suitPants(c, s, !o.vest);
  const hem = o.hem;
  const lap = s.c2;
  if (c.dir === 'front') {
    // 前の開き（シャツ・ベストがのぞく）。燕尾服は腰で前が切れる
    const vy = o.vest ? 35.6 : 37.4;
    const openD = o.tails
      ? `M17.4 29.4 L22.6 29.4 L23.0 ${n(vy)} L24.6 ${n(hem + 1)} L15.4 ${n(hem + 1)} L17.0 ${n(vy)} Z`
      : `M17.4 29.4 L22.6 29.4 L20.4 ${n(vy + 1.2)} L19.6 ${n(vy + 1.2)} Z`;
    const innerFill: [number, string, string][] = [[3, openD, o.vest ? o.vest.c : WHITE.c]];
    if (o.vest) innerFill.push([3, 'M17.8 29.4 L22.2 29.4 L20 33.6 Z', WHITE.c], [1, `M20.4 33 L23.2 ${n(vy)} L23.6 ${n(hem + 1)} L20.4 ${n(hem + 1)} Z`, o.vest.c1]);
    const lapels: [number, string, string] = [3, `M17.4 29.4 L16.0 30.2 Q16.6 33.4 19.4 ${n(vy + 0.8)} L19.8 ${n(vy + 0.6)} Q17.8 33.0 17.4 29.4 Z M22.6 29.4 L24.0 30.2 Q23.4 33.4 20.6 ${n(vy + 0.8)} L20.2 ${n(vy + 0.6)} Q22.2 33.0 22.6 29.4 Z`, lap];
    const edges = o.tails
      ? `M17.0 ${n(vy)} L15.4 ${n(hem + 0.4)} M23.0 ${n(vy)} L24.6 ${n(hem + 0.4)}`
      : `M19.6 ${n(vy + 1.2)} L19.4 ${n(hem + 0.4)}`;
    const vestBtn = o.vest ? [34.6, 36.0, 37.4, 38.8].map((y) => `<circle cx="20" cy="${y}" r="0.26" fill="${o.vest!.c2}"/>`).join('') : '';
    const btn = o.tails ? '' : `<circle cx="19.0" cy="${n(vy + 1.6)}" r="0.38" fill="${s.c2}" stroke="${s.line}" stroke-width="0.15"/>`;
    const pocket = o.tails ? '' : `<path d="M14.8 33.4 L16.6 33.2 L16.4 34.0 L14.8 34.2 Z" fill="${WHITE.c}" stroke="${WHITE.line}" stroke-width="0.15"/><path d="M14.4 40.6 L17.2 40.4 M22.8 40.4 L25.6 40.6" stroke="${s.line}" stroke-width="0.3"/>`;
    const vestEdge = o.vest ? `<path d="M17.0 ${n(vy)} L17.4 ${n(hem)} Q20 ${n(hem + 1.6)} 22.6 ${n(hem)} L23.0 ${n(vy)}" stroke="${o.vest.line}" stroke-width="0.3" fill="none"/>` : '';
    out.push(['body', torso(c, `${idp}Jacket`, s, { loose: 1.1, hem, flare: 0.6, neck: 'high' }, [...innerFill, lapels],
      `<path d="${edges} M17.4 29.4 Q16.6 33.4 ${o.tails ? '17.0' : '19.6'} ${n(vy + (o.tails ? 0 : 1.2))} M22.6 29.4 Q23.4 33.4 ${o.tails ? '23.0' : '20.4'} ${n(vy + (o.tails ? 0 : 1.2))}" stroke="${s.line}" stroke-width="0.3" fill="none"/>${vestBtn}${vestEdge}${btn}${pocket}`)]);
    if (o.tails) {
      // 燕尾（前からは脚の外にのぞく）
      out.push(['behind', { g: 'b', id: `${idp}Tails`, d: c.xform('M14.4 38.4 L25.6 38.4 L27.8 49.4 Q25.8 49.9 23.8 49.2 L20 41.4 L16.2 49.2 Q14.2 49.9 12.2 49.4 Z', 20, 42, c.bv(0.94, 1, 1.1), 1), fill: s.c1, sil: true, line: s.line, lw: 0.4, layers: [[2, 'M0 47.6 L40 47.6 L40 52 L0 52 Z', s.c2]] }]);
    }
  } else if (c.dir === 'back') {
    out.push(['body', torso(c, `${idp}JacketB`, s, { loose: 1.1, hem: o.tails ? 39.8 : hem, flare: 0.6 }, [],
      o.tails ? '' : `<path d="M20 30.6 L20 ${n(hem + 0.3)}" stroke="${s.line}" stroke-width="0.3"/><path d="M20 ${n(hem - 3.4)} L20.8 ${n(hem + 0.3)}" stroke="${s.line}" stroke-width="0.3"/>`)]);
    if (o.tails) {
      out.push(['body', {
        g: 'b', id: `${idp}TailsB`, d: c.xform('M15.0 38.8 L25.0 38.8 L26.6 49.4 Q23.4 49.9 20.3 49.2 L20 42.4 L19.7 49.2 Q16.6 49.9 13.4 49.4 Z', 20, 42, c.bv(0.94, 1, 1.1), 1),
        fill: s.c, sil: true, line: s.line, lw: 0.45,
        layers: [[1, 'M21.4 38.8 Q24.4 43 24.6 50 L30 50 L30 38.8 Z', s.c1], [2, 'M0 48.6 Q20 49.4 40 48.6 L40 52 L0 52 Z', s.c1]],
        extra: `<path d="M20 38.8 L20 42.4" stroke="${s.line}" stroke-width="0.3"/><circle cx="18.4" cy="39.6" r="0.34" fill="${s.c2}"/><circle cx="21.6" cy="39.6" r="0.34" fill="${s.c2}"/><path d="M16.6 40.4 Q16.0 44.6 15.2 49.0 M23.4 40.4 Q24.0 44.6 24.8 49.0" stroke="${s.c1}" stroke-width="0.35" fill="none"/>`,
      }]);
    }
    out.push(['body', { g: 'b', id: `${idp}CollarB`, d: 'M16.2 28.8 Q20 28.2 23.8 28.8 L24.0 30.4 Q20 31.0 16.0 30.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M16 30 Q20 30.6 24 30 L24 31 L16 31 Z', s.c1]] }]);
    out.push(['body', { g: 'b', id: `${idp}ShirtB`, d: 'M17.4 28.6 Q20 28.2 22.6 28.6 L22.8 29.2 Q20 28.9 17.2 29.2 Z', fill: WHITE.c, line: WHITE.line, lw: 0.3 }]);
  } else {
    // 横: 前の開きにシャツとベスト、首にえり
    const F = frontX(c, 1.1);
    const vx = F(36);
    const inner: [number, string, string][] = [[3, `M21.0 29.4 L28 29.4 L28 ${o.tails ? 40.6 : 38.6} L${n(vx - 1.6)} ${o.tails ? 40.6 : 38.6} Q${n(vx - 1.6)} 33 21.0 29.4 Z`, o.vest ? o.vest.c : WHITE.c]];
    if (o.vest) inner.push([3, `M21.0 29.4 L28 29.4 L28 33.4 L${n(F(33.4) - 0.8)} 33.4 Q21.6 31.4 21.0 29.4 Z`, WHITE.c]);
    out.push(['body', torso(c, `${idp}JacketS`, s, { loose: 1.1, hem: o.tails ? 39.8 : hem, flare: 0.6 }, [...inner, [3, `M21.0 29.4 L21.8 29.2 Q${n(vx - 0.6)} 33 ${n(vx - 0.8)} 37 L${n(vx - 1.6)} 37 Q${n(vx - 1.8)} 33 21.0 29.4 Z`, lap]],
      `<path d="M${n(vx - 1.6)} ${o.tails ? 40.4 : 38.6} L${n(vx - 1.6)} 37 Q${n(vx - 1.8)} 33 21.0 29.4" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
      + (o.tails ? '' : `<circle cx="${n(vx - 1.2)}" cy="38.4" r="0.34" fill="${s.c2}"/><path d="M${n(vx - 1.6)} 38.6 Q${n(vx - 1.2)} 41 ${n(F(43) - 0.4)} ${n(hem)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`))]);
    if (o.tails) {
      const B = backX(c, 1.1);
      out.push(['body', { g: 'b', id: `${idp}TailsS`, d: `M${n(B(38.6) + 0.2)} 38.6 L${n(B(38.6) + 3.4)} 38.8 L${n(B(38.6) + 2.0)} 49.4 Q${n(B(38.6) - 0.6)} 49.8 ${n(B(38.6) - 2.6)} 49.0 C${n(B(38.6) - 2.0)} 45.0 ${n(B(38.6) - 0.8)} 41.4 ${n(B(38.6) + 0.2)} 38.6 Z`, fill: s.c, sil: true, line: s.line, lw: 0.45, layers: [[1, 'M0 38 L16 38 L16 50 L0 50 Z', s.c1]] }]);
    }
  }
  // 首元（シャツのえりとネクタイ）
  if (c.dir !== 'back') {
    const side = c.dir === 'side';
    if (side) {
      out.push(['body', { g: 'b', id: `${idp}ShirtCollarS`, d: 'M18.2 28.6 L21.6 28.6 L22.2 30.2 L20.8 30.6 L19.6 29.8 L18.0 30.0 Z', fill: WHITE.c, sil: true, line: WHITE.line, lw: 0.3 }]);
    } else {
      out.push(['body', { g: 'b', id: `${idp}ShirtCollar`, d: 'M17.4 28.8 L20 30.2 L22.6 28.8 L22.8 30.0 L21.2 31.0 L20 30.3 L18.8 31.0 L17.2 30.0 Z', fill: WHITE.c, sil: true, line: WHITE.line, lw: 0.3 }]);
    }
    const tie = shades(o.vest ? 0x1a1820 : 0x141218);
    if (o.neck === 'bow') {
      out.push(['body', rawPart(`${idp}Bow`, side
        ? `<g transform="translate(22.0 30.6) scale(0.45 1) translate(-22.0 -30.6)"><path d="M22 30.6 L20.4 29.8 L20.4 31.4 Z M22 30.6 L23.6 29.8 L23.6 31.4 Z" fill="${tie.c}" stroke="${tie.line}" stroke-width="0.25"/></g>`
        : `<path d="M20 30.6 L18.4 29.8 L18.4 31.4 Z M20 30.6 L21.6 29.8 L21.6 31.4 Z" fill="${tie.c}" stroke="#000" stroke-width="0.25" stroke-linejoin="round"/><circle cx="20" cy="30.6" r="0.4" fill="${tie.c1}"/>`)]);
    } else if (!side) {
      out.push(['body', rawPart(`${idp}Tie`, `<path d="M19.6 30.2 L20.4 30.2 L20.6 30.8 L20.4 33.6 L20 34.0 L19.6 33.6 L19.4 30.8 Z" fill="${tie.c}" stroke="#000" stroke-width="0.2"/>`)]);
    }
  }
  return out;
}

const butler = (c: Ctx, col: number) => suit(c, col, { hem: 39.8, vest: shades(0x5c5a66), neck: 'tie', tails: true }, 'butler');
const tuxedo = (c: Ctx, col: number) => suit(c, col, { hem: 43.6, neck: 'bow' }, 'tux');

// ---------------------------------------------------------------------
// 紋付袴: 黒の羽織（白い紋5つのうち見える分・白い羽織ひも）、中の黒い着物と白い半えり、灰色のしま袴
// ---------------------------------------------------------------------

function kamon(x: number, y: number, r: number): string {
  const petals = Array.from({ length: 3 }, (_, i) => {
    const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
    return `<circle cx="${n(x + Math.cos(a) * r * 0.42)}" cy="${n(y + Math.sin(a) * r * 0.42)}" r="${n(r * 0.36)}" fill="none" stroke="#1e1a22" stroke-width="0.15"/>`;
  }).join('');
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#f6f4ee"/>${petals}`;
}

function montsuki(c: Ctx, col: number): Out {
  const s = shades(col);
  const hk = shades(0x7a7a86);
  const out: Out = [['leg', socks(c, TABI)], ['foot', shoes(c, shades(0x3a3036))]];
  for (const p of hakamaParts(c, hk, { stripes: true })) out.push(['body', p]);
  const hem = 44.6;
  if (c.dir === 'front') {
    // 中の着物（羽織の前のあきにのぞく）と白い半えり
    out.push(['body', { g: 'b', id: 'montsukiKimono', d: 'M16.6 29.2 L23.4 29.2 L22.4 37.2 L17.6 37.2 Z', fill: s.c1, line: s.line, lw: 0.3 }]);
    out.push(['body', rawPart('montsukiEri', `<path d="M17.2 29.2 L20 33.4 L22.8 29.2" fill="none" stroke="${WHITE.line}" stroke-width="1.1" stroke-linejoin="round"/><path d="M17.2 29.2 L20 33.4 L22.8 29.2" fill="none" stroke="${WHITE.c}" stroke-width="0.65" stroke-linejoin="round"/>`)]);
    const haoriL = `M17.0 29.2 L18.4 35.6 L18.2 ${n(hem + 0.2)}`;
    out.push(['body', torso(c, 'haori', s, { loose: 1.16, hem, flare: 0.8, neck: 'v', boxy: true },
      [
        // 前のあき: 上は中の着物、下は袴
        [3, `M18.4 33.2 L21.6 33.2 L21.6 37.0 L18.4 37.0 Z`, s.c1],
        [3, `M18.4 37.0 L21.6 37.0 L21.8 ${n(hem + 1)} L18.2 ${n(hem + 1)} Z`, hk.c],
        [3, `M18.4 36.8 L21.6 36.8 L21.6 38.0 L18.4 38.0 Z`, hk.c1],
        [2, `M0 ${n(hem - 0.6)} Q20 ${n(hem + 0.2)} 40 ${n(hem - 0.6)} L40 50 L0 50 Z`, s.c1],
      ],
      `<path d="${haoriL} M23.0 29.2 L21.6 35.6 L21.8 ${n(hem + 0.2)}" stroke="${s.line}" stroke-width="0.35" fill="none"/><path d="M19.2 38.4 L19.0 ${n(hem + 1)} M20.8 38.4 L21.0 ${n(hem + 1)}" stroke="${hk.c2}" stroke-width="0.28"/>`
      + kamon(15.6, 32.6, 0.85) + kamon(24.4, 32.6, 0.85)
      // 羽織のえり（黒い太い帯）
      + `<path d="M16.6 29.2 L18.4 35.6 L18.2 ${n(hem)} M23.4 29.2 L21.6 35.6 L21.8 ${n(hem)}" stroke="${s.c2}" stroke-width="0.9" fill="none"/>`)]);
    // 白い羽織ひも（ふさ）
    out.push(['body', rawPart('haoriHimo', `<path d="M18.6 35.2 Q20 36.0 21.4 35.2" stroke="#d8d4cc" stroke-width="0.6" fill="none" stroke-linecap="round"/><path d="M18.6 35.2 Q20 36.0 21.4 35.2" stroke="${WHITE.c}" stroke-width="0.35" fill="none"/><circle cx="20" cy="35.8" r="0.65" fill="${WHITE.c}" stroke="#bcb6ac" stroke-width="0.2"/><path d="M19.6 36.2 L19.4 37.8 L20.6 37.8 L20.4 36.2 Z" fill="${WHITE.c}" stroke="#bcb6ac" stroke-width="0.2"/>`)]);
  } else if (c.dir === 'back') {
    out.push(['body', torso(c, 'haoriB', s, { loose: 1.16, hem, flare: 0.8, boxy: true }, [[2, `M0 ${n(hem - 0.6)} Q20 ${n(hem + 0.2)} 40 ${n(hem - 0.6)} L40 50 L0 50 Z`, s.c1]],
      `<path d="M20 33 L20 ${n(hem + 0.3)}" stroke="${s.line}" stroke-width="0.3"/>${kamon(20, 31.6, 0.9)}`)]);
    out.push(['body', { g: 'b', id: 'haoriEriB', d: 'M16.6 28.8 Q20 29.6 23.4 28.8 L23.2 30.2 Q20 31.0 16.8 30.2 Z', fill: s.c1, sil: true, line: s.line, lw: 0.3 }]);
  } else {
    out.push(['body', torso(c, 'haoriS', s, { loose: 1.18, hem, flare: 1.0, boxy: true }, [[2, `M0 ${n(hem - 0.7)} L40 ${n(hem - 1.1)} L40 50 L0 50 Z`, s.c1]],
      `${kamon(18.2, 32.4, 0.8)}<path d="M22.6 33.4 Q23.0 38 23.4 ${n(hem)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>`)]);
    out.push(['body', rawPart('haoriEriS', `<path d="M18.6 28.9 Q21.2 30.6 22.4 33.6" fill="none" stroke="${WHITE.line}" stroke-width="1.2"/><path d="M18.6 28.9 Q21.2 30.6 22.4 33.6" fill="none" stroke="${WHITE.c}" stroke-width="0.7"/><path d="M19.4 28.8 Q22.0 30.8 22.8 34.0" fill="none" stroke="${s.c2}" stroke-width="0.8"/><circle cx="23.2" cy="35.2" r="0.5" fill="${WHITE.c}" stroke="#bcb6ac" stroke-width="0.2"/>`)]);
  }
  return out;
}

export const MALE_WEAR: Record<string, WearArt> = {
  underM: { layer: 0, draw: underM },
  trunks: { layer: 0, draw: trunks },
  vestshirt: { layer: 4, draw: tankTop },
  // 上の服を中に入れる（上の服の上に重ねる）
  hakama: { layer: 4.6, draw: hakama },
  butler: { layer: 5, draw: butler },
  montsuki: { layer: 5, draw: montsuki },
  tuxedo: { layer: 5, draw: tuxedo },
  longcoat: { layer: 6, draw: longcoat },
};
