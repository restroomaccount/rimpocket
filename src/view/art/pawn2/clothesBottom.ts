/**
 * 下に履くもの（区切り5-3）: ズボン・半ズボン・スカート・短パンニーソ・厚手のズボン・ジャンパースカート。
 * - ズボン類: 腰から下を胴に塗り（bodyPaint）、すねは少しゆとりのある筒（脚の形を広げた部品）。
 * - スカート: 体からはみ出して広がる部品（外側の輪郭に入る）。
 * - 靴下と靴は服ごとに決まった組み合わせ（色は決まった色。服の色は服の本体だけ）。
 * 形は体の座標（正面: くびれ y37.6・おへそ y38.4〜39.3・お尻 y42.6・股 y43.6・ひざ y48・足首 y51.6）。
 */
import type { Part } from './index';
import { shades, bodyPaint, socks, kneeSocks, shoes, boots, rawPart, f2, scallop, symPts, type Ctx, type Out, type Shades, type WearArt } from './clothesKit';

const SOCK = shades(0x2a2430);
const WHITE_SOCK = shades(0xf4f0ea);
const SHOE = shades(0x3a2834);
/** 横幅を体つきに合わせる */
const wide = (c: Ctx, d: string, cy = 42) => c.xform(d, 20, cy, c.bv(0.93, 1, 1.12), 1);
const wideS = (c: Ctx, d: string, cy = 42) => c.xform(d, 19.4, cy, c.bv(0.93, 1, 1.12), 1);
/** ウエストの高さ */
const WAIST = 38.8;

/** 腰から下の布（ズボン・半ズボン）。hem: すその高さ（undefined で脚まで＝長いズボン） */
function hipCloth(c: Ctx, id: string, s: Shades, hem?: number): Part {
  if (c.dir === 'side') {
    const h = hem ?? 56;
    const shape = `M0 ${WAIST + 0.4} L40 ${WAIST - 0.3} L40 ${f2(h - 0.6)} L0 ${f2(h + 0.4)} Z`;
    return bodyPaint(c, id, s, [[3, shape, s.c], [1, 'M0 39 Q16.4 40.4 16.6 56 L0 56 Z', s.c1], [2, `M0 ${WAIST + 0.4} L40 ${WAIST - 0.3} L40 ${WAIST + 0.5} L0 ${WAIST + 1.2} Z`, s.c1]],
      `M12 ${WAIST + 0.35} L26 ${WAIST - 0.2} M12.4 ${WAIST + 1.15} L26 ${WAIST + 0.5}${hem ? ` M10 ${f2(h + 0.3)} L28 ${f2(h - 0.5)}` : ''} M21.4 ${WAIST + 1.4} Q22.4 41 22.8 42.4`,
      [[WAIST - 0.4, hem ?? 48.4]]);
  }
  const back = c.dir === 'back';
  const h = hem ?? 56;
  const shape = hem
    ? wide(c, `M0 ${WAIST} Q20 ${WAIST + 0.6} 40 ${WAIST} L40 ${h} Q30 ${f2(h + 0.4)} 20.6 ${f2(h - 0.2)} L20 ${f2(h - 1.0)} L19.4 ${f2(h - 0.2)} Q10 ${f2(h + 0.4)} 0 ${h} Z`)
    : `M0 ${WAIST} Q20 ${WAIST + 0.6} 40 ${WAIST} L40 56 L0 56 Z`;
  const hemLine = hem ? wide(c, ` M8 ${f2(h + 0.1)} Q14 ${f2(h + 0.4)} 19.4 ${f2(h - 0.2)} L20 ${f2(h - 1.0)} L20.6 ${f2(h - 0.2)} Q26 ${f2(h + 0.4)} 32 ${f2(h + 0.1)}`) : '';
  const seam = back ? `M20 ${WAIST + 1.0} L20 ${hem ? f2(h - 1.0) : 48}` : `M20 41.2 L20 ${hem ? f2(h - 1.0) : 48} M20.6 ${WAIST + 0.9} Q20.8 40.6 20 41.6`;
  const seat = back && (!hem || hem > 45.6) ? wide(c, ' M15.4 44.2 Q17.6 45.4 19.8 44.6 M24.6 44.2 Q22.4 45.4 20.2 44.6') : '';
  return bodyPaint(c, id, s, [
    [3, shape, s.c],
    [1, wide(c, 'M21.8 38 Q25.4 40.6 25.0 44.6 Q24.6 46.6 23.6 48.6 L40 48.6 L40 38 Z'), s.c1],
    [1, 'M19.2 42 Q19.7 45 19.4 48.6 L20.6 48.6 Q20.3 45 20.8 42 L20 41.4 Z', s.c1],
    [2, wide(c, `M0 ${WAIST} Q20 ${WAIST + 0.6} 40 ${WAIST} L40 ${WAIST + 0.8} Q20 ${WAIST + 1.4} 0 ${WAIST + 0.8} Z`), s.c1],
  ], `${wide(c, `M8 ${WAIST} Q20 ${WAIST + 0.6} 32 ${WAIST} M8 ${WAIST + 0.8} Q20 ${WAIST + 1.4} 32 ${WAIST + 0.8}`)}${hemLine} ${seam}${seat}`,
  [[WAIST, hem ? h + 0.4 : 48.4]],
  back ? '' : `<circle cx="20" cy="${WAIST + 0.65}" r="0.3" fill="${s.line}"/>`);
}

/** ズボンのすね（脚の形を少し広げた筒。すそは足首の下まで） */
function trouserLeg(c: Ctx, id: string, s: Shades, k = 1.14): Part {
  const side = c.dir === 'side';
  const base = (side ? c.sLeg() : c.legNude()).replace(/52\.4/g, '52.8');
  const d = c.xform(base, side ? 18.4 : 17.4, 48, k, 1);
  return {
    g: 'b', id, d, fill: s.c, sil: true, pair: !side, line: s.line, lw: 0.45,
    layers: [
      [1, side ? 'M12 46 Q17 48 16.4 54 L12 54 Z' : 'M17.8 44 Q18.6 48 17.8 53 L22 53 L22 44 Z', s.c1],
      [2, 'M0 52.0 L40 52.0 L40 53 L0 53 Z', s.c1],
    ],
  };
}

// ---------------------------------------------------------------------

function pants(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', socks(c, SOCK)], ['leg', trouserLeg(c, 'pantLeg', s)], ['foot', shoes(c, SHOE)], ['body', hipCloth(c, 'pants', s)]];
}
function woolpants(c: Ctx, col: number): Out {
  const s = shades(col);
  const leg = trouserLeg(c, 'woolLeg', s, 1.24);
  // 厚手: 太めの筒と、ひざのしわ
  leg.extra = `<path d="${c.dir === 'side' ? 'M16.6 48.4 Q18.6 49.0 20.8 48.2 M16.8 49.6 Q18.6 50.0 20.6 49.4' : 'M14.8 48.6 Q16.8 49.2 19.2 48.4 M15.0 49.8 Q17.0 50.2 19.2 49.6'}" stroke="${s.c1}" stroke-width="0.35" fill="none"/>`;
  return [['leg', leg], ['foot', boots(c, SHOE)], ['body', hipCloth(c, 'woolpants', s)]];
}
function shorts(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', socks(c, WHITE_SOCK)], ['foot', shoes(c, SHOE)], ['body', hipCloth(c, 'shorts', s, 46.0)]];
}
/** 短パンニーソ（股下の短い短パンと、黒いニーソ） */
function shortsknee(c: Ctx, col: number): Out {
  const s = shades(col);
  return [['leg', kneeSocks(c, SOCK)], ['foot', shoes(c, SHOE)], ['body', hipCloth(c, 'hotpants', s, 44.2)]];
}

// ---------------------------------------------------------------------
// スカート（腰から広がる。ひだの線と、すその濃い帯）
// ---------------------------------------------------------------------

function skirtPart(c: Ctx, id: string, s: Shades, hem: number, flare: number): Part {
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
