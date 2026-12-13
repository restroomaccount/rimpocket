/**
 * 下に履くもの（区切り5-3）: ズボン・半ズボン・スカート・短パンニーソ・厚手のズボン・ジャンパースカート。
 * - ズボン類: 腰から下を胴に塗り（bodyPaint）、すねは少しゆとりのある筒（脚の形を広げた部品）。
 * - スカート: 体からはみ出して広がる部品（外側の輪郭に入る）。
 * - 靴下と靴は服ごとに決まった組み合わせ（色は決まった色。服の色は服の本体だけ）。
 * 形は体の座標（正面: くびれ y37.6・おへそ y38.4〜39.3・お尻 y42.6・股 y43.6・ひざ y48・足首 y51.6）。
 */
import type { Part } from './index';
import { shades, firstSegs, segsFrom, socks, kneeSocks, shoes, boots, rawPart, f2, scallop, symPts, type Ctx, type Out, type Shades, type WearArt } from './clothesKit';

export const SOCK = shades(0x2a2430);
export const WHITE_SOCK = shades(0xf4f0ea);
export const SHOE = shades(0x3a2834);
/** ズボンに合わせる靴（すそと見分けやすい茶色） */
const LOAFER = shades(0x6a4430);
/** 横幅を体つきに合わせる */
export const wide = (c: Ctx, d: string, cy = 42) => c.xform(d, 20, cy, c.bv(0.93, 1, 1.12), 1);
export const wideS = (c: Ctx, d: string, cy = 42) => c.xform(d, 19.4, cy, c.bv(0.93, 1, 1.12), 1);
/** ウエストの高さ */
export const WAIST = 38.8;

/**
 * 腰から下の布（ズボン・半ズボン・短パン）。体の輪郭より外に出る部品にして、布の厚みと肌とのあいだの空気を出す。
 * 体の線（くびれ → お尻 → ひざ）を loose 倍に広げ、ひざから下は脚に沿わせず まっすぐ落とす。
 * hem: すその高さ（undefined で長いズボン＝ひざの下 49.2 まで。その下は trouserLeg）。flare: すそを外へ開く量
 */
export function pantsUpper(c: Ctx, id: string, s: Shades, loose: number, hem?: number, flare = 0.6, legK = 1): Part {
  const n = (v: number) => f2(v);
  if (c.dir === 'side') {
    const back = c.xform(segsFrom(c.sBack(), 3), 19.4, 43, loose, 1);
    const front = c.xform(firstSegs(c.sFront(), 2), 19.4, 43, loose, 1);
    const bp = back.match(/-?[\d.]+/g)!.map(Number);
    const fp = front.match(/-?[\d.]+/g)!.map(Number);
    const [bx, by] = [bp[0], bp[1]];
    const [fx0, fy0] = [fp[0], fp[1]];
    const [fx1, fy1] = fp.slice(-2);
    let d: string; let stroke: string;
    if (hem === undefined) {
      // お尻・太ももの前から すねの筒の外側（y50）へ落とす
      const k = c.bv(0.95, 1, 1.08) * legK;
      const lb = 18.6 + (15.1 - 18.6) * k, lf = 18.6 + (21.6 - 18.6) * k;
      const hipB = c.xform(firstSegs(segsFrom(c.sBack(), 3), 1), 19.4, 43, loose, 1);
      const hb = hipB.match(/-?[\d.]+/g)!.map(Number).slice(-2);
      const thighF = c.xform(segsFrom(firstSegs(c.sFront(), 2), 2), 19.4, 43, loose, 1);
      const tf = thighF.match(/-?[\d.]+/g)!.map(Number);
      d = `${hipB} C${n(hb[0])} 46.0 ${n(lb)} 47.6 ${n(lb)} 50.0 L${n(lf)} 50.0 C${n(lf + 0.2)} 48.0 ${n(tf[0])} 46.6 ${n(tf[0])} ${n(tf[1])} ${thighF.replace(/^M[\d. -]+/, '')} Q19.6 ${n(fy1 - 1.0)} ${bx} ${by} Z`;
      stroke = d.replace(` L${n(lf)} 50.0`, ` M${n(lf)} 50.0`).replace(/ Z$/, '');
      void fx0; void fy0; void back;
    } else {
      // 短い: お尻の線の途中から まっすぐ すそへ（少し開く）
      const hipBack = c.xform(firstSegs(segsFrom(c.sBack(), 3), 1), 19.4, 43, loose, 1);
      const hb = hipBack.match(/-?[\d.]+/g)!.map(Number).slice(-2);
      d = `${hipBack} L${n(hb[0] - flare * 0.6)} ${n(hem + 0.4)} Q19 ${n(hem + 0.9)} ${n(fx1 + 1.4 + flare)} ${n(hem - 0.4)} L${fx1} ${fy1} Q19.6 ${n(fy1 - 1.0)} ${bx} ${by} Z`;
      stroke = d.replace(/ Z$/, '');
    }
    return {
      g: 'b', id, d, fill: s.c, sil: true, line: s.line, lw: 0.45, stroke,
      layers: [
        [1, 'M8 37 Q17.4 39.6 17.0 50 L8 50 Z', s.c1],
        [2, `M8 ${n(fy1 - 0.4)} L32 ${n(fy1 - 1.0)} L32 ${n(fy1 - 0.1)} L8 ${n(fy1 + 0.5)} Z`, s.c1],
      ],
      extra: `<path d="M21.4 ${n(fy1 + 0.8)} Q22.6 40.8 23.2 42.6 M16.2 ${n(fy1 + 1.4)} Q15.6 40.6 15.4 41.6" stroke="${s.c1}" stroke-width="0.35" fill="none"/><path d="M8 ${n(fy1 - 0.1)} L32 ${n(fy1 - 0.8)}" stroke="${s.line}" stroke-width="0.3"/>`,
    };
  }
  const back = c.dir === 'back';
  // 左の外側の線: くびれ → お尻 → ひざ（体の線を広げる）
  const outer = c.xform(segsFrom(c.bodyL(), 3), 20, 42, loose, 1);
  const op = outer.match(/-?[\d.]+/g)!.map(Number);
  const [wx, wy] = [op[0], op[1]];
  let left: string; let bottom: string;
  if (hem === undefined) {
    // お尻から すねの筒の外側（y50）へ まっすぐ落とす
    const hip = c.xform(firstSegs(segsFrom(c.bodyL(), 3), 1), 20, 42, loose, 1);
    const hx = hip.match(/-?[\d.]+/g)!.map(Number).slice(-2)[0];
    const lx = 20 - 6.7 * c.bv(0.95, 1, 1.08) * legK;
    left = `${hip} C${n(hx - 0.1)} 45.0 ${n(lx - 0.1)} 47.4 ${n(lx)} 50.0`;
    bottom = ` L${n(40 - lx)} 50.0`;
  } else {
    const hip = c.xform(firstSegs(segsFrom(c.bodyL(), 3), 1), 20, 42, loose, 1);
    const hx = hip.match(/-?[\d.]+/g)!.map(Number).slice(-2)[0];
    left = `${hip} C${n(hx - flare * 0.3)} ${n(hem - 2.4)} ${n(hx - flare)} ${n(hem - 1.0)} ${n(hx - flare)} ${n(hem)}`;
    bottom = ` Q15.6 ${n(hem + 0.7)} 20 ${n(hem + 0.1)} Q24.4 ${n(hem + 0.7)} ${n(40 - hx + flare)} ${n(hem)}`;
  }
  // 右の線は左の外側の線を反転
  const right = c.mirrorRev(left);
  const waist = ` Q20 ${n(wy + 0.7)} ${wx} ${wy}`;
  const d = `${left}${bottom} ${right.replace(/^M/, 'L')}${waist} Z`;
  const stroke = hem === undefined ? `${left} ${right}${waist}` : `${d.replace(/ Z$/, '')}`;
  // 股は切れ込みにせず線だけ（ユーザー決定）
  const crotch = ` M20 ${hem === undefined ? 45.4 : n(hem - 2.6)} L20 ${hem === undefined ? 50 : n(hem + 0.1)}`;
  const seam = (back ? `M20 ${n(wy + 1.4)} L20 ${hem === undefined ? 45.4 : n(hem - 2.6)}` : `M20.6 ${n(wy + 1.2)} Q20.8 ${n(wy + 2.8)} 20 ${n(wy + 3.6)}`) + crotch;
  const seat = back && (hem === undefined || hem > 45.6) ? ' M15.0 44.0 Q17.4 45.4 19.8 44.6 M25.0 44.0 Q22.6 45.4 20.2 44.6' : '';
  const pockets = back ? ' M15.2 40.4 L17.4 40.6 M24.8 40.4 L22.6 40.6' : ` M${n(wx - 0.2)} ${n(wy + 1.0)} Q15.6 ${n(wy + 2.0)} 15.0 ${n(wy + 3.0)} M${n(40 - wx + 0.2)} ${n(wy + 1.0)} Q24.4 ${n(wy + 2.0)} 25.0 ${n(wy + 3.0)}`;
  return {
    g: 'b', id, d, fill: s.c, sil: true, line: s.line, lw: 0.45, stroke,
    layers: [
      [1, c.xform('M22.0 37.6 Q25.8 40.6 25.4 44.6 Q25.2 47 24.6 50 L34 50 L34 37.6 Z', 20, 42, loose, 1), s.c1],
      [2, `M4 ${n(wy - 0.1)} Q20 ${n(wy + 0.6)} 36 ${n(wy - 0.1)} L36 ${n(wy + 0.8)} Q20 ${n(wy + 1.5)} 4 ${n(wy + 0.8)} Z`, s.c1],
    ],
    extra: `<path d="${seam}${seat}${pockets}" stroke="${s.line}" stroke-width="0.3" fill="none"/><path d="M4 ${n(wy + 0.8)} Q20 ${n(wy + 1.5)} 36 ${n(wy + 0.8)}" stroke="${s.line}" stroke-width="0.3" fill="none"/>${back ? '' : `<circle cx="20" cy="${n(wy + 0.45)}" r="0.3" fill="${s.line}"/>`}`,
  };
}

/** ズボンのすね（ひざから下。脚に沿わせず まっすぐ落とす筒。すそは足首の下まで） */
export function trouserLeg(c: Ctx, id: string, s: Shades, k = 1): Part {
  const side = c.dir === 'side';
  const d = side
    ? c.xform('M14.8 47.0 Q15.0 50 15.5 51.9 L21.3 51.9 Q21.4 50 22.4 47.0 Z', 18.6, 50, c.bv(0.95, 1, 1.08) * k, 1)
    : c.xform('M12.9 47.0 Q13.3 50 13.8 51.9 L19.95 51.9 Q19.9 50 20.0 47.0 Z', 20, 50, c.bv(0.95, 1, 1.08), 1);
  const dd = !side && k !== 1 ? c.xform(d, 20, 50, 1, 1, -(k - 1) * 3, 0) : d;
  return {
    g: 'b', id, d: dd, fill: s.c, sil: true, pair: !side, line: s.line, lw: 0.45,
    layers: [
      [1, side ? 'M12 46 Q17.4 48 16.8 54 L12 54 Z' : 'M17.6 46 Q18.4 49 17.8 53 L22 53 L22 46 Z', s.c1],
      [2, 'M0 51.2 L40 51.2 L40 53 L0 53 Z', s.c1],
    ],
    extra: `<path d="M0 51.2 L40 51.2" stroke="${s.line}" stroke-width="0.3"/>`,
  };
}

// ---------------------------------------------------------------------

function pants(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', socks(c, SOCK)], ['foot', shoes(c, LOAFER)], ['foot', trouserLeg(c, 'pantLeg', s)], ['body', pantsUpper(c, 'pants', s, 1.08)]];
}
function woolpants(c: Ctx, col: number): Out {
  const s = shades(col);
  const leg = trouserLeg(c, 'woolLeg', s, 1.1);
  // 厚手: 太めの筒と、ひざのしわ
  leg.extra = `<path d="${c.dir === 'side' ? 'M16.6 48.4 Q18.6 49.0 20.8 48.2 M16.8 49.6 Q18.6 50.0 20.6 49.4' : 'M14.8 48.6 Q16.8 49.2 19.2 48.4 M15.0 49.8 Q17.0 50.2 19.2 49.6'}" stroke="${s.c1}" stroke-width="0.35" fill="none"/>`;
  return [['leg', leg], ['foot', boots(c, SHOE)], ['body', pantsUpper(c, 'woolpants', s, 1.12, undefined, 0, 1.1)]];
}
function shorts(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', socks(c, WHITE_SOCK)], ['foot', shoes(c, SHOE)], ['body', pantsUpper(c, 'shorts', s, 1.08, 46.4, 0.4)]];
}
/** 短パンニーソ（股下の短い短パンと、黒いニーソ） */
function shortsknee(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', kneeSocks(c, SOCK)], ['foot', shoes(c, SHOE)], ['body', pantsUpper(c, 'hotpants', s, 1.04, 44.6, 0.2)]];
}

// ---------------------------------------------------------------------
// スカート（腰から広がる。ひだの線と、すその濃い帯）
// ---------------------------------------------------------------------

export function skirtPart(c: Ctx, id: string, s: Shades, hem: number, flare: number): Part {
  if (c.dir === 'side') {
    const d = wideS(c, `M16.4 ${WAIST} Q19.6 ${WAIST + 0.6} 22.8 ${WAIST - 0.2} C${f2(24.4 + flare * 0.4)} 40.6 ${f2(25.0 + flare * 0.8)} 43.0 ${f2(25.6 + flare)} ${f2(hem - 0.4)} Q18 ${f2(hem + 0.8)} ${f2(11.2 - flare)} ${f2(hem)} C${f2(12.0 - flare * 0.6)} 43.0 ${f2(14.0 - flare * 0.2)} 40.6 16.4 ${WAIST} Z`);
    return {
      g: 'b', id, d, fill: s.c, sil: true, line: s.line, lw: 0.45,
      layers: [[1, `M8 ${WAIST} Q16.4 41 15.4 ${f2(hem + 1)} L8 ${f2(hem + 1)} Z`, s.c1], [2, `M6 ${f2(hem - 0.9)} Q18 ${f2(hem - 0.1)} 30 ${f2(hem - 1.3)} L30 50 L6 50 Z`, s.c1], [2, `M10 ${WAIST - 0.4} L30 ${WAIST - 0.4} L30 ${WAIST + 0.6} L10 ${WAIST + 0.9} Z`, s.c1]],
      extra: `<path d="${wideS(c, `M18.4 ${WAIST + 1} L16.4 ${f2(hem)} M21.4 ${WAIST + 0.8} L21.6 ${f2(hem)} M23.2 ${WAIST + 1} L25.0 ${f2(hem - 0.5)}`)}" stroke="${s.c1}" stroke-width="0.4"/>`,
    };
  }
  const d = wide(c, `M15.0 ${WAIST} Q20 ${WAIST + 0.7} 25.0 ${WAIST} C${f2(26.8 + flare * 0.5)} 40.6 ${f2(28.2 + flare)} 43.0 ${f2(28.8 + flare)} ${hem} Q20 ${f2(hem + 1.3)} ${f2(11.2 - flare)} ${hem} C${f2(11.8 - flare)} 43.0 ${f2(13.2 - flare * 0.5)} 40.6 15.0 ${WAIST} Z`);
  const pleats = [-6.4, -3.6, -1.2, 1.2, 3.6, 6.4].map((dx) => `M${f2(20 + dx * 0.55)} ${f2(WAIST + 1.2)} L${f2(20 + dx * (1 + flare * 0.06))} ${f2(hem + 1.0 - Math.abs(dx) * 0.08)}`).join(' ');
  return {
    g: 'b', id, d, fill: s.c, sil: true, line: s.line, lw: 0.45,
    layers: [
      [1, wide(c, `M21.6 ${WAIST} Q25.6 41.4 26.4 ${f2(hem + 1)} L34 ${f2(hem + 1)} L34 ${WAIST} Z`), s.c1],
      [2, `M4 ${f2(hem - 0.9)} Q20 ${f2(hem + 0.4)} 36 ${f2(hem - 0.9)} L36 52 L4 52 Z`, s.c1],
      [2, `M4 ${WAIST - 0.4} Q20 ${WAIST + 0.3} 36 ${WAIST - 0.4} L36 ${WAIST + 0.8} Q20 ${WAIST + 1.5} 4 ${WAIST + 0.8} Z`, s.c1],
    ],
    extra: `<path d="${wide(c, pleats)}" stroke="${s.c1}" stroke-width="0.4"/>`,
  };
}

function skirt(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', kneeSocks(c, SOCK)], ['foot', shoes(c, SHOE)], ['body', skirtPart(c, 'skirt', s, 45.4, 0)]];
}

/** ジャンパースカート: ふんわりしたスカートに、胸当てとつりひも。すそに小さなフリル */
function jumperskirt(c: Ctx, col: number): Out {
  const s = shades(col);
  const out: Out = [['leg', kneeSocks(c, WHITE_SOCK)], ['foot', shoes(c, SHOE)]];
  const sk = skirtPart(c, 'jumper', s, 46.0, 1.2);
  // すそのフリル（波）
  if (c.dir !== 'side') {
    const hemPts = symPts([[10.0, 46.0], [12.2, 46.6], [14.6, 47.0], [17.2, 47.2]], [20, 47.3]);
    out.push(['body', { g: 'b', id: 'jumperFrill', d: wide(c, `M10.0 45.0 L30.0 45.0 ${scallop(hemPts.slice().reverse(), 0.5)} Z`), fill: s.c1, sil: true, line: s.line, lw: 0.35 }]);
  } else {
    out.push(['body', { g: 'b', id: 'jumperFrillS', d: wideS(c, `M10.0 45.4 L27.0 44.4 ${scallop([[27.0, 44.4], [24.6, 45.6], [21.6, 46.4], [18.4, 46.8], [15.0, 46.8], [12.0, 46.4], [10.0, 45.4]], 0.5)} Z`), fill: s.c1, sil: true, line: s.line, lw: 0.35 }]);
  }
  out.push(['body', sk]);
  // 胸当てとつりひも
  const dy = c.bustDrop();
  if (c.dir === 'front') {
    const bib = `M16.6 ${f2(36.0 + dy)} Q20 ${f2(35.6 + dy)} 23.4 ${f2(36.0 + dy)} L23.8 ${WAIST + 0.4} L16.2 ${WAIST + 0.4} Z`;
    out.push(['body', { g: 'b', id: 'jumperBib', d: bib, fill: s.c, line: s.line, lw: 0.4, layers: [[1, `M20.6 ${f2(35 + dy)} L24 ${f2(35 + dy)} L24 40 L20.6 40 Z`, s.c1]] }]);
    out.push(['body', rawPart('jumperStraps',
      `<path d="M17.0 29.6 L17.0 ${f2(36.2 + dy)} M23.0 29.6 L23.0 ${f2(36.2 + dy)}" stroke="${s.line}" stroke-width="1.1"/><path d="M17.0 29.7 L17.0 ${f2(36.2 + dy)} M23.0 29.7 L23.0 ${f2(36.2 + dy)}" stroke="${s.c}" stroke-width="0.6"/>`
      + `<circle cx="17.0" cy="${f2(36.6 + dy)}" r="0.42" fill="${s.c1}" stroke="${s.line}" stroke-width="0.2"/><circle cx="23.0" cy="${f2(36.6 + dy)}" r="0.42" fill="${s.c1}" stroke="${s.line}" stroke-width="0.2"/>`)]);
  } else if (c.dir === 'back') {
    out.push(['body', rawPart('jumperStrapsB', `<path d="M17.0 29.6 L22.6 ${WAIST + 0.4} M23.0 29.6 L17.4 ${WAIST + 0.4}" stroke="${s.line}" stroke-width="1.1"/><path d="M17.0 29.7 L22.6 ${WAIST + 0.3} M23.0 29.7 L17.4 ${WAIST + 0.3}" stroke="${s.c}" stroke-width="0.6"/>`)]);
  } else {
    const bib = `M20.6 ${f2(36.0 + dy)} L${f2(22.6 + dy * 0.4)} ${f2(36.0 + dy)} L22.8 ${WAIST + 0.2} L20.6 ${WAIST + 0.2} Z`;
    out.push(['body', { g: 'b', id: 'jumperBibS', d: bib, fill: s.c, line: s.line, lw: 0.4 }]);
    out.push(['body', rawPart('jumperStrapS', `<path d="M19.8 29.4 L21.2 ${f2(36.2 + dy)}" stroke="${s.line}" stroke-width="1.1"/><path d="M19.8 29.5 L21.2 ${f2(36.2 + dy)}" stroke="${s.c}" stroke-width="0.6"/>`)]);
  }
  return out;
}

export const BOTTOM_WEAR: Record<string, WearArt> = {
  pants: { layer: 3, draw: pants },
  shorts: { layer: 3, draw: shorts },
  skirt: { layer: 3, draw: skirt },
  shortsknee: { layer: 3, draw: shortsknee },
  woolpants: { layer: 3, draw: woolpants },
  // 上の服の上に重ねる（つりひもが上着の上に来るように）
  jumperskirt: { layer: 4.5, draw: jumperskirt },
};
