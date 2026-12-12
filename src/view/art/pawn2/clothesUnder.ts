/**
 * 下着（区切り5-2）: 綿の下着・ビキニ・ランジェリー。どれも胴に塗る服（bodyPaint）で、体の形で切り抜く。
 * ランジェリーは参考 docs/ref/apparel-gothic.jpg の「ゴシック下着」（黒いレースと十字・編み上げのビスチェ・ガーター）。
 * 形は体の座標（正面: 首の付け根 y29.4・胸の中心 (17.2, 34)・くびれ y37.6・お尻 y42.6・ひざ y48）。
 */
import { mix } from '../svg';
import { shades, bodyPaint, rawPart, bow, cross, f2, scallop, symPts, SILVER, SILVER1, type Ctx, type Out, type WearArt } from './clothesKit';

/** 横幅を体つきに合わせる（体からはみ出してよい形なので大まかで足りる） */
const wide = (c: Ctx, d: string, cy = 40) => c.xform(d, 20, cy, c.bv(0.93, 1, 1.12), 1);
/** 胸の高さに合わせて下げる */
const down = (c: Ctx, d: string, k = 1) => c.xform(d, 20, 0, 1, 1, 0, c.bustDrop() * k);

// ---------------------------------------------------------------------
// ショーツ（3種で形を共有）。front: 前、back: お尻、side: 横
// ---------------------------------------------------------------------

interface Brief { shape: string; edges: string; ys: [number, number][] }
/** low: 浅い（ビキニ）。high: 前の上の縁の高さ */
function brief(c: Ctx, low = false): Brief {
  const t = low ? 41.0 : 40.3;
  if (c.dir === 'side') {
    return {
      shape: `M0 ${f2(t + 0.6)} L40 ${f2(t - 0.4)} L40 ${f2(t + 1.0)} C26 ${f2(t + 1.4)} 23.2 42.8 22.0 44.6 L16.6 45.6 C14 45.2 6 44.8 0 44.6 Z`,
      edges: `M12 ${f2(t + 0.5)} L26 ${f2(t - 0.2)} M24.6 ${f2(t + 1.2)} C23.2 42.4 22.4 43.4 21.6 44.6 Q19 45.6 16.6 45.6 C15.4 45.4 14.6 45.0 13.8 44.4`,
      ys: [[t - 0.6, 45.6]],
    };
  }
  if (c.dir === 'back') {
    return {
      shape: wide(c, `M0 ${t} Q20 ${f2(t + 0.8)} 40 ${t} L40 43.4 L26.6 43.6 Q24 45.4 20.4 44.8 L19.6 44.8 Q16 45.4 13.4 43.6 L0 43.4 Z`),
      edges: wide(c, `M8 ${t} Q20 ${f2(t + 0.8)} 32 ${t} M13.4 43.6 Q16 45.4 19.6 44.8 M26.6 43.6 Q24 45.4 20.4 44.8`),
      ys: [[t, 44.0]],
    };
  }
  return {
    shape: wide(c, `M0 ${t} Q20 ${f2(t + 1.0)} 40 ${t} L40 ${f2(t + 0.8)} C26 ${f2(t + 1.0)} 22.4 42.6 21.0 44.4 L19.0 44.4 C17.6 42.6 14 ${f2(t + 1.0)} 0 ${f2(t + 0.8)} Z`),
    edges: wide(c, `M8 ${t} Q20 ${f2(t + 1.0)} 32 ${t} M8 ${f2(t + 0.8)} C14 ${f2(t + 1.0)} 17.6 42.6 19.0 44.4 L21.0 44.4 C22.4 42.6 26 ${f2(t + 1.0)} 32 ${f2(t + 0.8)}`),
    ys: [[t, t + 1.0]],
  };
}
/** ショーツの影（右側） */
const briefShade = (c: Ctx) => (c.dir === 'side' ? 'M0 42 Q12 43.4 16 46 L0 46 Z' : wide(c, 'M23.4 39 Q25.6 41 24.4 44.6 L40 44.6 L40 39 Z'));

// ---------------------------------------------------------------------
// 綿の下着（キャミソール＋ショーツ）
// ---------------------------------------------------------------------

function underF(c: Ctx, col: number): Out {
  const s = shades(col);
  const out: Out = [];
  const b = brief(c);
  out.push(['body', bodyPaint(c, 'panties', s, [[3, b.shape, s.c], [1, briefShade(c), s.c1]], b.edges, b.ys,
    c.dir === 'front' ? `<path d="M19.3 40.9 L20.7 41.5 M20.7 40.9 L19.3 41.5" stroke="${s.line}" stroke-width="0.3"/>` : '')]);
  // キャミソール（細い肩ひも、胸の上から おへその上まで）
  if (c.dir === 'side') {
    const cami = 'M0 33.2 L19.2 33.0 Q21.4 31.6 24.6 32.0 L40 32.0 L40 39.0 L0 39.4 Z';
    out.push(['body', bodyPaint(c, 'cami', s, [[3, down(c, cami, 0.6), s.c], [1, 'M0 32 Q16.8 34 16.6 39.6 L0 39.6 Z', s.c1], [3, 'M19.6 29.4 L20.4 29.4 L21.8 33.0 L21.0 33.2 Z', s.c]],
      `${down(c, 'M15.6 33.2 L19.2 33.0 Q21.4 31.6 24.6 32.0', 0.6)} M15.8 39.3 L23.4 39.0 M19.6 29.4 L21.0 33.2 M20.4 29.4 L21.8 33.0`, [[32.2, 39.4]])]);
    return out;
  }
  if (c.dir === 'back') {
    out.push(['body', bodyPaint(c, 'cami', s, [[3, 'M0 32.6 Q20 33.6 40 32.6 L40 39.0 L0 39.0 Z', s.c], [1, wide(c, 'M22 30 Q24.6 34.6 23.6 39 L40 39 L40 30 Z'), s.c1],
      [3, 'M16.4 29.4 L17.2 29.4 L17.4 32.9 L16.6 32.9 Z M23.6 29.4 L22.8 29.4 L22.6 32.9 L23.4 32.9 Z', s.c]],
      'M8 32.6 Q20 33.6 32 32.6 M8 39.0 L32 39.0 M16.4 29.4 L16.6 32.9 M17.2 29.4 L17.4 32.9 M23.6 29.4 L23.4 32.9 M22.8 29.4 L22.6 32.9', [[32.6, 39.0]])]);
    return out;
  }
  const neck = down(c, 'M0 33.8 Q12 32.4 14.6 32.6 Q17.2 31.8 20 33.6 Q22.8 31.8 25.4 32.6 Q28 32.4 40 33.8', 0.6);
  const hem = scallop(symPts([[8, 39.0], [10.6, 39.4], [13.2, 39.0], [15.8, 39.4], [18.4, 39.0]], [20, 39.4]).reverse(), 0.4);
  out.push(['body', bodyPaint(c, 'cami', s, [
    [3, `${neck} L40 39 ${hem} Z`, s.c],
    [1, wide(c, 'M21.6 31 Q24.4 34.6 23.6 39.6 L40 39.6 L40 31 Z'), s.c1],
    [2, c.bust('M14.4 34.6 Q17.2 36.2 19.6 35.0 Q17.6 37.0 14.8 36.0 Z', 'M25.6 34.6 Q22.8 36.2 20.4 35.0 Q22.4 37.0 25.2 36.0 Z'), s.c1],
    // 肩ひも
    [3, down(c, 'M16.4 29.4 L17.2 29.4 L16.9 32.8 L16.1 32.8 Z M23.6 29.4 L22.8 29.4 L23.1 32.8 L23.9 32.8 Z', 0.4), s.c],
  ], `${neck.replace(/^M0 [\d.]+ Q12/, 'M8 33.6 Q12')} M8 39.2 ${hem.replace(/^L[\d. ]+/, '')} ${down(c, 'M16.4 29.4 L16.1 32.8 M17.2 29.4 L16.9 32.8 M23.6 29.4 L23.9 32.8 M22.8 29.4 L23.1 32.8', 0.4)}`, [[33.0, 39.4]],
  `<path d="${down(c, 'M19.2 33.4 L20.8 34.0 M20.8 33.4 L19.2 34.0', 0.6)}" stroke="${s.line}" stroke-width="0.3"/>`)]);
  return out;
}

// ---------------------------------------------------------------------
// ビキニ（三角のトップ・横を結ぶボトム）
// ---------------------------------------------------------------------

function bikini(c: Ctx, col: number): Out {
  const s = shades(col);
  const out: Out = [];
  const b = brief(c, true);
  const tie = (x: number, y: number) => `<path d="M${f2(x)} ${f2(y)} l-0.9 -0.6 l0 1.2 Z M${f2(x)} ${f2(y)} l0.9 -0.6 l0 1.2 Z M${f2(x)} ${f2(y)} l-0.3 1.6 M${f2(x)} ${f2(y)} l0.3 1.6" fill="${s.c}" stroke="${s.line}" stroke-width="0.25"/>`;
  out.push(['body', bodyPaint(c, 'bikiniB', s, [[3, b.shape, s.c], [1, briefShade(c), s.c1]], b.edges, b.ys)]);
  if (c.dir === 'front') {
    const x = 20 + 7.3 * c.bv(0.93, 1, 1.12);
    out.push(['body', rawPart('bikiniTies', tie(40 - x, 41.4) + tie(x, 41.4))]);
    const tri = c.bust('M14.6 35.4 Q15.2 33.0 17.4 31.6 Q19.4 33.2 19.8 35.2 Q17.2 35.9 14.6 35.4 Z', 'M25.4 35.4 Q24.8 33.0 22.6 31.6 Q20.6 33.2 20.2 35.2 Q22.8 35.9 25.4 35.4 Z');
    const tops = tri.match(/M[\d.]+ [\d.]+ Q[\d.]+ [\d.]+ ([\d.]+) ([\d.]+)/g)!.map((m) => m.split(' ').slice(-2).map(Number));
    out.push(['body', bodyPaint(c, 'bikiniT', s, [[3, tri, s.c], [1, c.bust('M17.4 31.6 Q19.4 33.2 19.8 35.2 L17.8 35.6 Z', 'M25.4 35.4 Q24.8 33.0 22.6 31.6 L23.4 35.6 Z'), s.c1]],
      `${tri} M14.6 ${f2(tops[0][1] + 3.6)} L8 ${f2(tops[0][1] + 3.2)} M25.4 ${f2(tops[0][1] + 3.6)} L32 ${f2(tops[0][1] + 3.2)}`, [],
      // 首の後ろへのひも
      `<path d="M${f2(tops[0][0])} ${f2(tops[0][1])} L17.6 29.4 M${f2(tops[1][0])} ${f2(tops[1][1])} L22.4 29.4" stroke="${s.c1}" stroke-width="0.45"/>`)]);
  } else if (c.dir === 'back') {
    out.push(['body', bodyPaint(c, 'bikiniT', s, [[3, 'M0 34.6 L40 34.6 L40 35.4 L0 35.4 Z', s.c]], 'M8 34.6 L32 34.6 M8 35.4 L32 35.4', [[34.6, 35.4]],
      `<path d="M17.4 29.4 L17.0 34.6 M22.6 29.4 L23.0 34.6" stroke="${s.c1}" stroke-width="0.45"/>`)]);
    out.push(['body', rawPart('bikiniBow', tie(20, 35.0))]);
  } else {
    const tri = down(c, 'M19.6 35.8 Q20.6 33.2 22.0 32.0 Q24.6 32.8 25.4 34.8 Q22.6 35.8 19.6 35.8 Z', 0.8);
    out.push(['body', bodyPaint(c, 'bikiniT', s, [[3, tri, s.c], [3, 'M0 35.4 L20 35.6 L20 36.2 L0 36.0 Z', s.c]], `${tri} M14 35.4 L19.6 35.6 M14 36.0 L19.6 36.2`, [[35.2, 36.2]],
      `<path d="M22.0 ${f2(32.0 + c.bustDrop() * 0.8)} L20.2 29.4" stroke="${s.c1}" stroke-width="0.45"/>`)]);
  }
  return out;
}

// ---------------------------------------------------------------------
// ランジェリー（ゴシック下着）: チョーカーと十字、黒いレースのブラ、ワイン色の編み上げのビスチェ、
// 黒いレースのショーツ、ガーターベルトとひも、太ももの黒いレースの輪（十字つき）
// ---------------------------------------------------------------------

const WINE = 0x7a1e30;

function lingerie(c: Ctx, col: number): Out {
  const s = shades(col);
  const w = shades(WINE);
  const lace = mix(col, c.skin, 0.45);
  const out: Out = [];
  const b = brief(c);
  const dir = c.dir;
  // ショーツ（上の縁はうすいレース）
  out.push(['body', bodyPaint(c, 'lgPanties', s, [[3, b.shape, s.c], [1, briefShade(c), s.c1], [3, dir === 'side' ? 'M0 41.0 L40 40.0 L40 41.0 L0 42.0 Z' : wide(c, 'M0 40.3 Q20 41.3 40 40.3 L40 41.1 Q20 42.1 0 41.1 Z'), lace]], b.edges, b.ys,
    dir === 'front' ? `<path d="${cross(20, 41.6, 0.7)}" fill="${SILVER}" stroke="${SILVER1}" stroke-width="0.12"/>` : '')]);
  // 太ももの黒いレースの輪
  const ring = dir === 'side'
    ? 'M0 46.0 L40 45.4 L40 46.6 L0 47.2 Z'
    : 'M0 45.6 Q17 46.2 40 45.6 L40 46.8 Q17 47.4 0 46.8 Z';
  const ringScal = dir === 'side' ? '' : Array.from({ length: 12 }, (_, i) => 11.6 + i * 1.5).map((x) => `<path d="M${f2(x)} 46.85 q0.75 0.5 1.5 0" stroke="${s.c}" stroke-width="0.3" fill="none"/>`).join('');
  // ガーターのひも（ベルト → 輪）
  const straps = dir === 'side'
    ? 'M21.4 39.6 L22.0 45.6'
    : wide(c, 'M15.2 39.6 L15.4 45.8 M24.8 39.6 L24.6 45.8 M17.6 41.6 L17.6 45.9 M22.4 41.6 L22.4 45.9', 42);
  out.push(['body', bodyPaint(c, 'lgGarter', s, [[3, ring, s.c], [3, dir === 'side' ? 'M0 46.3 L40 45.7 L40 46.2 L0 46.8 Z' : 'M0 46.0 Q17 46.6 40 46.0 L40 46.4 Q17 47.0 0 46.4 Z', lace]],
    dir === 'side' ? 'M12 46.0 L26 45.5 M12 47.2 L26 46.7' : 'M8 45.6 Q17 46.2 32 45.6 M8 46.8 Q17 47.4 32 46.8', [[45.4, 47.2]],
    `<path d="${straps}" stroke="${s.c}" stroke-width="0.45"/>${ringScal}${dir === 'front' ? `<path d="${cross(20 - 4.6 * c.bv(0.93, 1, 1.12), 45.9, 0.55)} ${cross(20 + 4.6 * c.bv(0.93, 1, 1.12), 45.9, 0.55)}" fill="${SILVER}"/>` : ''}`)]);
  // ビスチェ（胸の下から腰まで。ワイン色、前は編み上げ、下の縁は黒いレース）とガーターベルト
  if (dir === 'side') {
    const dy = c.bustDrop();
    out.push(['body', bodyPaint(c, 'lgBustier', w, [
      [3, `M0 ${f2(35.4 + dy * 0.5)} L40 ${f2(35.4 + dy)} L40 39.2 L0 39.6 Z`, w.c], [1, 'M0 34 Q16.8 36 16.4 40 L0 40 Z', w.c1],
      [3, 'M0 39.4 L40 39.0 L40 39.8 L0 40.2 Z', s.c],
      // ブラ（横）
      [3, down(c, 'M19.4 35.8 Q20.2 33.2 21.8 32.0 Q24.8 32.4 25.6 34.8 Q23.0 36.0 19.4 35.8 Z', 0.8), s.c],
      [3, down(c, 'M21.8 32.0 Q24.8 32.4 25.6 34.8 L24.6 34.4 Q24.0 33.2 21.8 32.8 Z', 0.8), lace],
    ], `M15.8 ${f2(35.4 + dy * 0.5)} L23 ${f2(35.4 + dy)} M15.8 39.6 L23.4 39.2 ${down(c, 'M19.4 35.8 Q20.2 33.2 21.8 32.0 Q24.8 32.4 25.6 34.8 Q23.0 36.0 19.4 35.8', 0.8)}`, [[35.4, 40.2]],
      `<path d="M20.0 29.4 L21.4 ${f2(32.6 + dy * 0.8)}" stroke="${s.c}" stroke-width="0.45"/>`)]);
  } else if (dir === 'back') {
    out.push(['body', bodyPaint(c, 'lgBustier', w, [
      [3, 'M0 34.4 L40 34.4 L40 39.0 L0 39.0 Z', w.c], [1, wide(c, 'M22 33 Q24.6 35 23.6 39 L40 39 L40 33 Z'), w.c1],
      [3, 'M0 38.8 L40 38.8 L40 39.6 L0 39.6 Z', s.c],
      [3, 'M0 34.0 L40 34.0 L40 34.8 L0 34.8 Z', s.c],
    ], 'M8 34.0 L32 34.0 M8 39.6 L32 39.6', [[34.0, 39.6]],
      `<path d="${Array.from({ length: 4 }, (_, i) => 35.2 + i * 0.9).map((y) => `M19.3 ${f2(y)} L20.7 ${f2(y + 0.6)} M20.7 ${f2(y)} L19.3 ${f2(y + 0.6)}`).join(' ')}" stroke="${s.c}" stroke-width="0.28"/><path d="M16.4 29.4 L16.6 34.0 M23.6 29.4 L23.4 34.0" stroke="${s.c}" stroke-width="0.45"/>`)]);
  } else {
    const dy = c.bustDrop();
    const top = `M0 ${f2(35.0 + dy)} Q14 ${f2(35.8 + dy)} 17.2 ${f2(35.6 + dy)} Q20 ${f2(36.6 + dy)} 22.8 ${f2(35.6 + dy)} Q26 ${f2(35.8 + dy)} 40 ${f2(35.0 + dy)}`;
    const cups = c.bust('M14.2 35.4 Q14.4 32.6 17.2 31.8 Q19.6 32.4 19.9 35.0 Q17.2 36.0 14.2 35.4 Z', 'M25.8 35.4 Q25.6 32.6 22.8 31.8 Q20.4 32.4 20.1 35.0 Q22.8 36.0 25.8 35.4 Z');
    const cupLace = c.bust('M14.4 34.0 Q14.4 32.6 17.2 31.8 Q19.6 32.4 19.8 33.8 Q17.2 33.2 14.4 34.0 Z', 'M25.6 34.0 Q25.6 32.6 22.8 31.8 Q20.4 32.4 20.2 33.8 Q22.8 33.2 25.6 34.0 Z');
    const lacing = Array.from({ length: 3 }, (_, i) => 36.6 + dy * 0.6 + i * 0.85).map((y) => `M19.3 ${f2(y)} L20.7 ${f2(y + 0.6)} M20.7 ${f2(y)} L19.3 ${f2(y + 0.6)}`).join(' ');
    out.push(['body', bodyPaint(c, 'lgBustier', w, [
      [3, `${top} L40 39.0 L0 39.0 Z`, w.c], [1, wide(c, 'M21.6 34 Q24.4 36 23.6 39.6 L40 39.6 L40 34 Z'), w.c1],
      // ガーターベルト（黒いレースの帯）
      [3, 'M0 38.8 Q20 39.4 40 38.8 L40 39.8 Q20 40.4 0 39.8 Z', s.c],
      [3, cups, s.c], [3, cupLace, lace],
      [3, c.bust('M17.2 31.8 Q19.6 32.4 19.9 35.0 L18.4 35.6 Q18.8 33.4 17.2 31.8 Z', 'M25.8 35.4 Q25.6 32.6 22.8 31.8 Q24.2 33.6 24.2 35.8 Z'), s.c1],
    ], `${top.replace(/^M0 [\d.]+ Q14/, `M8 ${f2(35.2 + dy)} Q14`)} M8 39.8 Q20 40.4 32 39.8 ${cups}`, [[35.0 + dy, 39.8]],
      `<path d="${lacing}" stroke="${s.c}" stroke-width="0.28"/><path d="${c.bust('M15.0 33.4 L16.4 29.6', 'M25.0 33.4 L23.6 29.6')}" stroke="${s.c}" stroke-width="0.45"/>${scallop(symPts([[12, 40.0], [14, 40.2], [16, 40.3], [18, 40.4]], [20, 40.4]), 0.35).replace(/^L/, '<path d="M') + `" stroke="${s.c}" stroke-width="0.3" fill="none"/>`}`)]);
  }
  // チョーカーと十字（首）
  const choker = dir === 'side'
    ? `<path d="M18.4 29.2 L21.6 29.2 L21.7 30.1 L18.3 30.1 Z" fill="${s.c}" stroke="${s.line}" stroke-width="0.25"/><path d="${cross(21.4, 30.1, 0.6)}" fill="${SILVER}" stroke="${SILVER1}" stroke-width="0.1"/>`
    : `<path d="M17.8 29.2 Q20 29.6 22.2 29.2 L22.2 30.2 Q20 30.6 17.8 30.2 Z" fill="${s.c}" stroke="${s.line}" stroke-width="0.25"/>${dir === 'front' ? `<path d="${cross(20, 30.4, 0.8)}" fill="${SILVER}" stroke="${SILVER1}" stroke-width="0.12"/>` : ''}`;
  out.push(['body', rawPart('choker', choker)]);
  if (dir === 'front') {
    const x = 20 + 7.0 * c.bv(0.93, 1, 1.12);
    out.push(['body', rawPart('lgTies', bow(40 - x, 41.2, 0.7, s) + bow(x, 41.2, 0.7, s))]);
  }
  return out;
}

export const UNDER_WEAR: Record<string, WearArt> = {
  underF: { layer: 0, draw: underF },
  bikini: { layer: 0, draw: bikini },
  lingerie: { layer: 0, draw: lingerie },
};
