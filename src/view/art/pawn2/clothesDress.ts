/**
 * 上下ひと続きの服（区切り5-5）: ワンピース・だぼだぼTシャツ・魔女のワンピース・メイド服・浴衣・振袖・ウェディングドレス・聖夜の服。
 * 参考 `docs/ref/apparel-onepiece.jpg`。ゴシックドレスは clothes.ts。
 * - 胴（clothesTop の torso）とスカート（clothesBottom の skirtPart）を組み合わせる。和服は胴からすそまで1枚。
 * - 袖は描かない。肩のふくらみ（puffs）はよい（ユーザー決定）。
 */
import type { Part } from './index';
import { shades, f2, rawPart, scallop, symPts, bow, boots, shoes, kneeSocks, socks, bodyPaint, type Ctx, type Out, type Shades, type WearArt } from './clothesKit';
import { torso, roundCollar, hemBand, hemLine } from './clothesTop';
import { skirtPart, wide, wideS, WAIST, SHOE, WHITE_SOCK } from './clothesBottom';

const WHITE = shades(0xf8f6f2);
const GOLD = '#e0b850';
const GOLD1 = '#a07c2c';

/** 肩のふくらみ（袖の代わり。腕には見えない短いふくらみ）。trim はすその縁取りの色 */
function puffs(c: Ctx, id: string, s: Shades, trim?: string, dy = 0): Part {
  if (c.dir === 'side') {
    return {
      g: 'b', id, fill: s.c, sil: true, line: s.line, lw: 0.4,
      d: c.xform('M17.4 30.0 C19.4 29.0 21.8 30.0 21.8 32.4 C21.8 34.0 20.8 35.2 19.6 35.6 C18.4 35.2 17.4 34.2 17.2 32.8 C17.1 31.6 17.2 30.6 17.4 30.0 Z', 19.6, 30, 1, 1, 0, dy),
      layers: [[1, 'M17 33.0 Q19.4 34.4 21.8 33.0 L22 37 L17 37 Z', s.c1], ...(trim ? [[3, `M16.8 ${f2(34.6 + dy)} Q19.4 ${f2(35.6 + dy)} 22 ${f2(34.4 + dy)} L22 37.4 L16.8 37.4 Z`, trim] as [number, string, string]] : [])],
    };
  }
  const d = c.xform(c.xform('M16.8 29.6 C14.2 29.2 12.2 30.4 12.0 32.6 C11.8 34.0 12.3 35.0 13.2 35.6 Q14.4 35.4 14.6 34.0 C14.8 32.4 15.6 31.0 17.0 30.4 Z', 16.8, 29.8, 0.88, 0.88, 0, dy), 20, 32, c.bv(0.96, 1, 1.05), 1);
  return {
    g: 'b', id, d, fill: s.c, sil: true, pair: true, line: s.line, lw: 0.4,
    layers: [[1, 'M14.6 31.6 Q14.0 34.0 14.4 36.8 L16 36.8 L16 31.6 Z', s.c1], ...(trim ? [[3, `M11 ${f2(34.4 + dy)} Q13 ${f2(35.2 + dy)} 15 ${f2(34.2 + dy)} L15 37 L11 37 Z`, trim] as [number, string, string]] : [])],
  };
}

/** 腰の帯（ベルト）。胴の上に重ねる絵 */
function beltPart(c: Ctx, id: string, col: string, line: string, y: number, h: number, buckle?: string): Part {
  const n = f2;
  const d = c.dir === 'side'
    ? wideS(c, `M15.8 ${n(y)} L23.2 ${n(y - 0.3)} L23.4 ${n(y + h - 0.3)} L15.9 ${n(y + h)} Z`, y)
    : wide(c, `M14.6 ${n(y)} Q20 ${n(y + 0.7)} 25.4 ${n(y)} L25.5 ${n(y + h)} Q20 ${n(y + h + 0.7)} 14.5 ${n(y + h)} Z`, y);
  const bk = buckle && c.dir === 'front' ? `<rect x="19.1" y="${n(y + 0.05)}" width="1.8" height="${n(h + 0.6)}" rx="0.2" fill="none" stroke="${buckle}" stroke-width="0.35"/>` : '';
  return { g: 'b', id, d, fill: col, sil: true, line, lw: 0.45, extra: bk };
}

/** すそのふさふさ（スカートのすその形に沿う帯） */
function hemTrim(c: Ctx, id: string, s: Shades, hem: number, flare: number, h = 1.5): Part {
  const n = f2;
  if (c.dir === 'side') {
    const top = `M${n(25.8 + flare)} ${n(hem - 0.4 - h)} Q18 ${n(hem + 0.8 - h)} ${n(11.0 - flare)} ${n(hem - h)}`;
    const bot = scallop([[n(10.8 - flare), hem + 0.3], [n(14.4 - flare * 0.5), hem + 0.75], [18.2, hem + 0.85], [n(22.0 + flare * 0.5), hem + 0.5], [n(26.0 + flare), hem]].map(([x, y]) => [x, n(y)] as [number, number]), 0.45);
    return { g: 'b', id, d: wideS(c, `${top} L${n(10.8 - flare)} ${n(hem + 0.3)} ${bot.replace(/^L[\d. ]+/, '')} Z`), fill: s.c, sil: true, line: s.line, lw: 0.5, layers: [[1, `M4 ${n(hem - 0.2)} L36 ${n(hem - 0.6)} L36 ${n(hem + 3)} L4 ${n(hem + 3)} Z`, s.c1]] };
  }
  const x0 = 11.0 - flare, x1 = 29.0 + flare;
  const pts = symPts([[x0, hem + 0.3], [n(13.6 - flare * 0.6), hem + 0.9], [n(16.4 - flare * 0.25), hem + 1.25]].map(([x, y]) => [n(x), n(y)] as [number, number]), [20, n(hem + 1.4)]);
  const d = `M${n(x0 + 0.1)} ${n(hem - h)} Q20 ${n(hem + 1.3 - h)} ${n(x1 - 0.1)} ${n(hem - h)} L${n(x1)} ${n(hem + 0.3)} ${scallop(pts.slice().reverse(), 0.45).replace(/^L[\d. ]+/, '')} Z`;
  return { g: 'b', id, d: wide(c, d), fill: s.c, sil: true, line: s.line, lw: 0.5, layers: [[1, `M4 ${n(hem)} Q20 ${n(hem + 1.3)} 36 ${n(hem)} L36 ${n(hem + 3)} L4 ${n(hem + 3)} Z`, s.c1]] };
}

/** すその下にのぞく白いフリル（ペチコート）。スカートより先に置く */
function petticoat(c: Ctx, id: string, s: Shades, hem: number, flare: number): Part {
  const n = f2;
  if (c.dir === 'side') {
    const pts: [number, number][] = [[n(26.0 + flare), n(hem + 0.6)], [n(22.4 + flare * 0.5), n(hem + 1.4)], [18.6, n(hem + 1.7)], [n(14.6 - flare * 0.5), n(hem + 1.6)], [n(11.0 - flare), n(hem + 1.0)]];
    return { g: 'b', id, d: wideS(c, `M${n(11.0 - flare)} ${n(hem - 1.4)} L${n(26.0 + flare)} ${n(hem - 1.6)} ${scallop(pts, 0.5)} Z`), fill: s.c, sil: true, line: s.line, lw: 0.5, layers: [[1, `M4 ${n(hem + 0.2)} L36 ${n(hem - 0.2)} L36 ${n(hem + 3)} L4 ${n(hem + 3)} Z`, s.c1]] };
  }
  const pts = symPts([[n(11.0 - flare), n(hem + 0.9)], [n(13.4 - flare * 0.6), n(hem + 1.6)], [n(16.2 - flare * 0.25), n(hem + 2.0)]], [20, n(hem + 2.2)]);
  return { g: 'b', id, d: wide(c, `M${n(11.0 - flare)} ${n(hem - 1.4)} L${n(29.0 + flare)} ${n(hem - 1.4)} ${scallop(pts.slice().reverse(), 0.5)} Z`), fill: s.c, sil: true, line: s.line, lw: 0.5, layers: [[1, `M4 ${n(hem + 0.6)} Q20 ${n(hem + 1.8)} 36 ${n(hem + 0.6)} L36 ${n(hem + 3)} L4 ${n(hem + 3)} Z`, s.c1]] };
}

// ---------------------------------------------------------------------

/** ワンピース: 水色、白い丸襟と首のリボン、腰の細いリボン、ひざ上のふんわりしたスカート */
function onepiece(c: Ctx, col: number): Out {
  const s = shades(col);
  const r = shades(0x3a5a9a);
  const out: Out = [['leg', socks(c, WHITE_SOCK)], ['foot', shoes(c, SHOE)]];
  out.push(['body', torso(c, 'opTop', s, { loose: 1.04, hem: 40.0, neck: 'high' })]);
  out.push(['body', skirtPart(c, 'opSkirt', s, 46.4, 1.0)]);
  out.push(['body', beltPart(c, 'opSash', r.c, r.line, WAIST - 0.6, 0.9)]);
  out.push(['body', roundCollar(c, WHITE, 'opCollar')]);
  if (c.dir === 'front') out.push(['body', rawPart('opBow', bow(20, 31.2, 1.6, r))]);
  else if (c.dir === 'back') out.push(['body', rawPart('opBackBow', bow(20, WAIST - 0.1, 1.8, r))]);
  return out;
}

/** だぼだぼTシャツ: 太ももまでの大きなTシャツ（下は履かない）。胸に動物の顔の絵 */
function bigtee(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 46.2;
  const out: Out = [['leg', socks(c, WHITE_SOCK)], ['foot', shoes(c, shades(0xe8a0a8))]];
  const dy = c.bustDrop() * 0.6;
  const bear = shades(0xc89060);
  const print = c.dir === 'front'
    ? `<g transform="translate(20 ${f2(39.4 + dy)})"><circle cx="-1.7" cy="-1.6" r="0.75" fill="${bear.c}" stroke="${bear.line}" stroke-width="0.25"/><circle cx="1.7" cy="-1.6" r="0.75" fill="${bear.c}" stroke="${bear.line}" stroke-width="0.25"/><ellipse cx="0" cy="0" rx="2.3" ry="1.9" fill="${bear.c}" stroke="${bear.line}" stroke-width="0.25"/><ellipse cx="0" cy="0.6" rx="0.9" ry="0.65" fill="#f4e4cc"/><circle cx="-0.85" cy="-0.4" r="0.24" fill="${bear.line}"/><circle cx="0.85" cy="-0.4" r="0.24" fill="${bear.line}"/><circle cx="0" cy="0.4" r="0.2" fill="${bear.line}"/></g>`
    : '';
  out.push(['body', torso(c, 'bigtee', s, { loose: 1.14, hem, flare: -0.6, neck: 'crew', boxy: true }, [hemBand(c, hem, s, 1.3)], print + hemLine(c, hem, s, 1.3))]);
  // 肩から落ちる短い袖口（腕は描かない。肩のふくらみの扱い）
  const cuff = (y: number, x0: number, x1: number): [number, string, string] => [2, `M${x0} ${f2(y)} L${x1} ${f2(y - 0.2)} L${x1} 38 L${x0} 38 Z`, s.c1];
  if (c.dir === 'side') {
    out.push(['body', { g: 'b', id: 'teeSleeve', fill: s.c, sil: true, line: s.line, lw: 0.45,
      d: 'M17.4 30.0 C19.6 29.0 22.2 30.0 22.4 32.4 L22.8 35.4 Q19.8 36.0 16.8 35.4 L17.0 32.6 C17.0 31.4 17.1 30.6 17.4 30.0 Z',
      layers: [[1, 'M16 33 Q19.6 34 23 32.8 L23 37 L16 37 Z', s.c1], cuff(34.4, 16, 23.4)],
      extra: `<path d="M16.9 34.4 Q19.8 34.9 22.7 34.2" stroke="${s.line}" stroke-width="0.3" fill="none"/>` }]);
  } else {
    const W = (d: string) => c.xform(d, 20, 32, c.bv(0.97, 1, 1.06), 1);
    out.push(['body', { g: 'b', id: 'teeSleeve', fill: s.c, sil: true, pair: true, line: s.line, lw: 0.45,
      d: W('M16.6 29.5 C14.0 29.5 12.0 30.8 11.4 33.2 L10.8 35.8 Q12.6 36.4 14.4 36.0 L14.8 33.8 C15.0 32.2 15.8 31.0 17.0 30.3 Z'),
      layers: [[1, 'M13.8 31.4 Q13.2 34 13.6 37 L16 37 L16 31.4 Z', s.c1], cuff(35.0, 10, 15)],
      extra: `<path d="${W('M10.95 35.0 Q12.7 35.6 14.55 35.2')}" stroke="${s.line}" stroke-width="0.3" fill="none"/>` }]);
  }
  const neck = c.dir === 'front' ? 'M16.4 29.2 Q20 31.4 23.6 29.2 L23.8 30.0 Q20 32.2 16.2 30.0 Z'
    : c.dir === 'back' ? 'M16.4 29.0 Q20 29.6 23.6 29.0 L23.8 29.8 Q20 30.4 16.2 29.8 Z'
    : 'M17.8 28.8 L21.8 28.8 L22.1 29.8 L17.6 30.0 Z';
  out.push(['body', { g: 'b', id: 'teeNeck', d: neck, fill: s.c1, sil: true, line: s.line, lw: 0.3 }]);
  return out;
}

/** 魔女のワンピース: 紫、足首までのスカート、肩をおおうケープ、金のボタンとベルト */
function witchdress(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 50.6;
  const out: Out = [['foot', boots(c, shades(0x2a2030))]];
  const dy = c.bustDrop();
  const buttons = c.dir === 'front' ? [34.6 + dy * 0.6, 36.6 + dy * 0.3].map((y) => `<circle cx="20" cy="${f2(y)}" r="0.35" fill="${GOLD}" stroke="${GOLD1}" stroke-width="0.15"/>`).join('') : '';
  out.push(['body', torso(c, 'witchTop', s, { loose: 1.05, hem: 40.0, neck: 'high' }, [], buttons)]);
  const sk = skirtPart(c, 'witchSkirt', s, hem, 2.0);
  if (c.dir === 'front') sk.extra += `<path d="M20 ${WAIST + 1} L20 ${hem + 1}" stroke="${s.line}" stroke-width="0.3"/>`;
  out.push(['body', sk]);
  out.push(['body', beltPart(c, 'witchBelt', s.c2, s.line, WAIST - 0.7, 1.1, GOLD)]);
  // ケープ（肩をおおう。後ろはフードが背中に垂れる）
  const W = (d: string) => c.xform(d, 20, 31, c.bv(0.95, 1, 1.07), 1);
  if (c.dir === 'front') {
    out.push(['body', { g: 'b', id: 'witchCape', d: W('M15.4 28.8 Q20 29.8 24.6 28.8 Q27.6 30.6 27.6 34.6 Q24.4 33.6 21.0 34.2 L20 33.0 L19.0 34.2 Q15.6 33.6 12.4 34.6 Q12.4 30.6 15.4 28.8 Z'), fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M20 29 L28 29 L28 35 L20 35 Z', s.c1]], extra: `<circle cx="20" cy="30.4" r="0.45" fill="${GOLD}" stroke="${GOLD1}" stroke-width="0.15"/>` }]);
  } else if (c.dir === 'back') {
    out.push(['body', { g: 'b', id: 'witchCapeB', d: W('M15.4 28.8 Q20 28.2 24.6 28.8 Q27.6 30.6 27.6 34.6 Q20 36.4 12.4 34.6 Q12.4 30.6 15.4 28.8 Z'), fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M12 33 Q20 35.4 28 33 L28 37 L12 37 Z', s.c1]] }]);
    out.push(['body', { g: 'b', id: 'witchHoodB', d: 'M16.0 29.0 Q20 28.2 24.0 29.0 Q24.6 32.6 20 34.0 Q15.4 32.6 16.0 29.0 Z', fill: s.c1, sil: true, line: s.line, lw: 0.4, extra: `<path d="M20 29 L20 33.6" stroke="${s.line}" stroke-width="0.3"/>` }]);
  } else {
    out.push(['body', { g: 'b', id: 'witchCapeS', d: 'M17.4 28.6 Q21.6 28.4 23.0 29.8 Q24.6 32.0 24.4 34.4 Q20 35.2 14.6 34.6 Q14.4 31.0 17.4 28.6 Z', fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M14 32.6 Q19 34 24.6 32.6 L25 36 L14 36 Z', s.c1]] }]);
    out.push(['body', { g: 'b', id: 'witchHoodS', d: 'M18.2 28.4 Q15.2 28.4 14.8 30.6 Q14.8 32.8 16.8 33.4 Q18.2 31.8 19.2 29.4 Z', fill: s.c1, sil: true, line: s.line, lw: 0.4 }]);
  }
  return out;
}

/** メイド服: 黒いワンピース、白いエプロン（胸当てとフリル）、白い丸襟とリボン、ふくらんだ肩、白いペチコート */
function maid(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 47.2, flare = 1.8;
  const out: Out = [['leg', kneeSocks(c, WHITE_SOCK)], ['foot', shoes(c, shades(0x1e1a22))]];
  out.push(['body', torso(c, 'maidTop', s, { loose: 1.04, hem: 40.0, neck: 'high' })]);
  out.push(['body', petticoat(c, 'maidPetti', WHITE, hem, flare)]);
  out.push(['body', { ...skirtPart(c, 'maidSkirt', s, hem, flare), extra: '' }]);
  out.push(['body', puffs(c, 'maidPuff', s, WHITE.c)]);
  const dy = c.bustDrop();
  const n = f2;
  if (c.dir === 'front') {
    // エプロンのスカート（フリルのすそ）と胸当て
    const apron = wide(c, `M15.6 ${WAIST - 0.4} L24.4 ${WAIST - 0.4} L25.8 45.2 ${scallop(symPts([[14.2, 45.2], [16.2, 45.8], [18.2, 46.1]], [20, 46.2]).reverse(), 0.45).replace(/^L[\d. ]+/, '')} Z`);
    out.push(['body', { g: 'b', id: 'apron', d: apron, fill: WHITE.c, sil: true, line: WHITE.line, lw: 0.5, layers: [[1, 'M21.4 38 Q23.6 41.4 24.0 47 L27 47 L27 38 Z', WHITE.c1]] }]);
    const bib = `M16.4 ${n(34.4 + dy)} Q20 ${n(33.8 + dy)} 23.6 ${n(34.4 + dy)} L23.2 ${WAIST} L16.8 ${WAIST} Z`;
    out.push(['body', { g: 'b', id: 'apronBib', d: bib, fill: WHITE.c, sil: true, line: WHITE.line, lw: 0.5 }]);
    out.push(['body', beltPart(c, 'apronBand', WHITE.c, WHITE.line, WAIST - 0.7, 0.9)]);
  } else if (c.dir === 'back') {
    out.push(['body', rawPart('apronStraps', `<path d="M17.0 29.8 L22.6 ${WAIST - 0.4} M23.0 29.8 L17.4 ${WAIST - 0.4}" stroke="${WHITE.line}" stroke-width="1.3"/><path d="M17.0 29.9 L22.6 ${WAIST - 0.5} M23.0 29.9 L17.4 ${WAIST - 0.5}" stroke="${WHITE.c}" stroke-width="0.8"/>`)]);
    out.push(['body', beltPart(c, 'apronBandB', WHITE.c, WHITE.line, WAIST - 0.7, 0.9)]);
    out.push(['body', rawPart('apronBow', bow(20, WAIST - 0.2, 2.8, WHITE) + `<path d="M19.4 ${WAIST + 0.2} L18.2 ${WAIST + 4.2} L19.2 ${WAIST + 3.8} Z M20.6 ${WAIST + 0.2} L21.8 ${WAIST + 4.2} L20.8 ${WAIST + 3.8} Z" fill="${WHITE.c}" stroke="${WHITE.line}" stroke-width="0.3"/>`)]);
  } else {
    const apron = wideS(c, `M20.6 ${WAIST - 0.6} L23.4 ${WAIST - 0.9} L25.6 45.2 ${scallop([[25.6, 45.2], [24.0, 45.9], [22.2, 46.2], [20.6, 46.2]], 0.45).replace(/^L[\d. ]+/, '')} Z`);
    out.push(['body', { g: 'b', id: 'apronS', d: apron, fill: WHITE.c, sil: true, line: WHITE.line, lw: 0.5 }]);
    out.push(['body', beltPart(c, 'apronBandS', WHITE.c, WHITE.line, WAIST - 0.7, 0.9)]);
    out.push(['body', rawPart('apronBowS', `<g transform="translate(15.6 ${WAIST - 0.2}) scale(0.5 1) translate(-15.6 ${-(WAIST - 0.2)})">${bow(15.6, WAIST - 0.2, 2.4, WHITE)}</g>`)]);
  }
  out.push(['body', roundCollar(c, WHITE, 'maidCollar')]);
  if (c.dir === 'front') out.push(['body', rawPart('maidBow', bow(20, 31.2, 1.5, shades(0x8a2030)))]);
  return out;
}

// ---------------------------------------------------------------------
// 和服（浴衣・振袖）: 胴からすそまで1枚のまっすぐな形、えりの合わせ、帯、後ろの結び
// ---------------------------------------------------------------------

/** 小さな5枚の花びらの花（形） */
function flower(x: number, y: number, r: number): string {
  const n = f2;
  return Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * r * 0.62, py = y + Math.sin(a) * r * 0.62;
    const q = r * 0.42;
    return `M${n(px - q)} ${n(py)} a${n(q)} ${n(q)} 0 1 0 ${n(q * 2)} 0 a${n(q)} ${n(q)} 0 1 0 ${n(-q * 2)} 0 Z`;
  }).join(' ');
}

interface KimonoOpt {
  /** 柄の花の色（2色） */
  pat: [string, string];
  /** 花の大きさ */
  patR: number;
  obi: Shades;
  cord: string;
  /** 後ろの結びの大きさ */
  bowW: number;
  /** はき物 */
  zori: Shades;
}
const KIMONO_FLOWERS: [number, number, number][] = [
  [15.6, 31.6, 0], [24.6, 33.0, 1], [17.4, 35.4, 1], [23.0, 42.6, 0], [15.4, 44.2, 1], [19.6, 46.8, 0], [25.2, 48.2, 1], [16.6, 49.6, 0], [21.6, 50.6, 1], [13.2, 40.6, 0], [26.8, 44.6, 0],
];
const KIMONO_FLOWERS_S: [number, number, number][] = [
  [18.4, 31.8, 0], [21.4, 34.0, 1], [17.0, 42.4, 1], [21.8, 44.4, 0], [15.0, 47.2, 0], [19.2, 49.2, 1], [23.4, 49.6, 0],
];

function kimono(c: Ctx, col: number, o: KimonoOpt, idp: string): Out {
  const s = shades(col);
  const hem = 51.2;
  const out: Out = [['foot', shoes(c, o.zori)]];
  const dy = c.bustDrop();
  const n = f2;
  const fl = (c.dir === 'side' ? KIMONO_FLOWERS_S : KIMONO_FLOWERS).map(([x, y, k]) => [x, y + (y < 36 ? dy * 0.5 : 0), k] as [number, number, number]);
  const pat: [number, string, string][] = [0, 1].map((k) => [3, fl.filter((f) => f[2] === k).map(([x, y]) => flower(c.dir === 'side' ? x : 20 + (x - 20) * c.bv(0.95, 1, 1.1), y, o.patR)).join(' '), o.pat[k]] as [number, string, string]);
  // 帯（胸の下から腰まで）
  const obiT = 35.8 + dy * 0.6, obiB = 40.0;
  const obiBand: [number, string, string] = c.dir === 'side'
    ? [3, `M4 ${n(obiT)} L36 ${n(obiT - 0.4)} L36 ${n(obiB - 0.4)} L4 ${n(obiB)} Z`, o.obi.c]
    : [3, `M4 ${n(obiT)} Q20 ${n(obiT + 0.6)} 36 ${n(obiT)} L36 ${n(obiB)} Q20 ${n(obiB + 0.6)} 4 ${n(obiB)} Z`, o.obi.c];
  const obiShade: [number, string, string] = [2, c.dir === 'side' ? `M4 ${n(obiB - 0.7)} L36 ${n(obiB - 1.1)} L36 ${n(obiB - 0.4)} L4 ${n(obiB)} Z` : `M4 ${n(obiB - 0.7)} Q20 ${n(obiB - 0.1)} 36 ${n(obiB - 0.7)} L36 ${n(obiB)} Q20 ${n(obiB + 0.6)} 4 ${n(obiB)} Z`, o.obi.c1];
  const cordY = (obiT + obiB) / 2;
  const obiLines = c.dir === 'side'
    ? `<path d="M4 ${n(obiT)} L36 ${n(obiT - 0.4)} M4 ${n(obiB)} L36 ${n(obiB - 0.4)}" stroke="${o.obi.line}" stroke-width="0.3" fill="none"/><path d="M4 ${n(cordY)} L36 ${n(cordY - 0.4)}" stroke="${o.cord}" stroke-width="0.5" fill="none"/>`
    : `<path d="M4 ${n(obiT)} Q20 ${n(obiT + 0.6)} 36 ${n(obiT)} M4 ${n(obiB)} Q20 ${n(obiB + 0.6)} 36 ${n(obiB)}" stroke="${o.obi.line}" stroke-width="0.3" fill="none"/><path d="M4 ${n(cordY)} Q20 ${n(cordY + 0.6)} 36 ${n(cordY)}" stroke="${o.cord}" stroke-width="0.5" fill="none"/>`;
  // えりの合わせ（正面: 左右から胸の前で重なり、まえみごろの端がすそへ下りる）
  const vy = 33.4 + dy * 0.5;
  const front = c.dir === 'front'
    ? `<path d="M20 ${n(vy)} Q18.6 ${n(obiT + 2)} 18.4 ${n(obiT)} M18.4 ${n(obiB + 0.4)} Q17.8 46 17.4 ${hem + 0.4}" stroke="${s.line}" stroke-width="0.35" fill="none"/>`
    : c.dir === 'side' ? `<path d="M${n(21.6 + dy * 0.3)} ${n(obiB)} Q22.4 46 23.2 ${hem}" stroke="${s.line}" stroke-width="0.3" fill="none"/>` : '';
  const body = torso(c, `${idp}Body`, s, { loose: 1.06, hem, flare: 0.4, neck: c.dir === 'front' ? 'v' : 'high', boxy: true }, [...pat, obiBand, obiShade], obiLines + front);
  out.push(['body', body]);
  // えり（白い半えり ＋ 着物のえりの帯）
  if (c.dir === 'front') {
    out.push(['body', { g: 'b', id: `${idp}Haneri`, d: `M17.2 29.5 L20 ${n(vy - 0.4)} L22.8 29.5 Q20 30.0 17.2 29.5 Z`, fill: WHITE.c, line: WHITE.line, lw: 0.3 }]);
    out.push(['body', rawPart(`${idp}Eri`, `<path d="M16.6 29.3 L20 ${n(vy)} L23.4 29.3" fill="none" stroke="${s.line}" stroke-width="1.3" stroke-linejoin="round"/><path d="M16.6 29.3 L20 ${n(vy)} L23.4 29.3" fill="none" stroke="${s.c1}" stroke-width="0.75" stroke-linejoin="round"/>`)]);
  } else if (c.dir === 'side') {
    out.push(['body', rawPart(`${idp}EriS`, `<path d="M18.6 28.9 Q21.2 30.6 ${n(22.0 + dy * 0.3)} ${n(vy)}" fill="none" stroke="${s.line}" stroke-width="1.2"/><path d="M18.6 28.9 Q21.2 30.6 ${n(22.0 + dy * 0.3)} ${n(vy)}" fill="none" stroke="${s.c1}" stroke-width="0.65"/>`)]);
  } else {
    out.push(['body', { g: 'b', id: `${idp}EriB`, d: 'M16.8 29.0 Q20 29.8 23.2 29.0 L23.0 30.2 Q20 31.0 17.0 30.2 Z', fill: s.c1, sil: true, line: s.line, lw: 0.3 }]);
  }
  // 帯の結び（後ろは大きなリボン、横は背中に張り出す）
  if (c.dir === 'back') {
    out.push(['body', rawPart(`${idp}Musubi`, bow(20, n(cordY), o.bowW, o.obi) + `<path d="M19.2 ${n(cordY + 0.6)} L18.4 ${n(cordY + 4.4)} L21.6 ${n(cordY + 4.4)} L20.8 ${n(cordY + 0.6)} Z" fill="${o.obi.c1}" stroke="${o.obi.line}" stroke-width="0.3"/>`)]);
  } else if (c.dir === 'side') {
    out.push(['body', rawPart(`${idp}MusubiS`, `<g transform="translate(15.2 ${n(cordY)}) scale(0.55 1) translate(-15.2 ${n(-cordY)})">${bow(15.2, n(cordY), o.bowW, o.obi)}</g>`)]);
  }
  return out;
}

/** 浴衣: 紺に白と桃色の花、赤い帯、後ろに大きなリボンの結び、げた */
const yukata = (c: Ctx, col: number) => kimono(c, col, { pat: ['#f4f0f4', '#f0a8c0'], patR: 1.1, obi: shades(0xd03a4a), cord: '#f0c8d0', bowW: 3.4, zori: shades(0xb08458) }, 'yukata');
/** 振袖: 赤に金と白の花、金の帯と赤いひも、後ろに大きな飾りの結び、ぞうり */
const furisode = (c: Ctx, col: number) => kimono(c, col, { pat: [GOLD, '#f8f0e8'], patR: 1.3, obi: shades(0xe0b44c), cord: '#e8604a', bowW: 4.2, zori: shades(0xe0b44c) }, 'furisode');

/** ウェディングドレス: 白、肩を出した胴、肩のふくらみ、何段ものフリルの長いスカート、後ろの大きなリボン */
function wedding(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 51.4, flare = 3.0;
  const out: Out = [['foot', shoes(c, s)]];
  const dy = c.bustDrop();
  const n = f2;
  // 胴（体に沿う。胸の上から）
  const topY = 32.6 + dy * 0.5;
  const neck = c.dir === 'side'
    ? `M0 ${n(topY + 0.6)} L40 ${n(topY - 0.4)} L40 41 L0 41 Z`
    : `M0 ${n(topY)} Q8 ${n(topY - 1.2)} 14 ${n(topY - 0.6)} Q17 ${n(topY + 0.2)} 20 ${n(topY + 0.6)} Q23 ${n(topY + 0.2)} 26 ${n(topY - 0.6)} Q32 ${n(topY - 1.2)} 40 ${n(topY)} L40 41 L0 41 Z`;
  const edge = c.dir === 'side' ? `M0 ${n(topY + 0.6)} L40 ${n(topY - 0.4)}` : neck.split(' L40 41')[0].replace(/L40 41.*$/, '');
  out.push(['body', bodyPaint(c, 'weddingBodice', s, [[3, neck, s.c], [1, c.dir === 'side' ? 'M8 29 Q18.2 33 17.8 38.4 L8 41 Z' : 'M23 30 Q25.6 35 24.2 41 L34 41 L34 29 Z', s.c1]], edge, [[topY - 1.4, 41]])]);
  // スカート（下からフリルの段を重ねる）
  out.push(['body', { ...skirtPart(c, 'weddingSkirt', s, hem - 0.6, flare), extra: '' }]);
  out.push(['body', hemTrim(c, 'weddingTier', s, 44.8, flare * 0.5, 1.6)]);
  if (c.dir !== 'side') out.push(['body', puffs(c, 'weddingPuff', s, undefined, 2.2)]);
  out.push(['body', beltPart(c, 'weddingSash', s.c1, s.line, WAIST - 0.8, 0.9)]);
  if (c.dir === 'back') out.push(['body', rawPart('weddingBow', bow(20, WAIST - 0.4, 3.4, s) + `<path d="M19.2 ${WAIST} L17.6 ${WAIST + 6} L19.0 ${WAIST + 5.4} Z M20.8 ${WAIST} L22.4 ${WAIST + 6} L21.0 ${WAIST + 5.4} Z" fill="${s.c}" stroke="${s.line}" stroke-width="0.3"/>`)]);
  else if (c.dir === 'side') out.push(['body', rawPart('weddingBowS', `<g transform="translate(15.4 ${WAIST - 0.4}) scale(0.5 1) translate(-15.4 ${-(WAIST - 0.4)})">${bow(15.4, WAIST - 0.4, 3.0, s)}</g>`)]);
  else out.push(['body', rawPart('weddingFlower', `<path d="${flower(20, WAIST - 0.35, 1.1)}" fill="${s.c}" stroke="${s.line}" stroke-width="0.25"/><circle cx="20" cy="${WAIST - 0.35}" r="0.3" fill="${GOLD}"/>`)]);
  return out;
}

/** 聖夜の服: 赤いワンピース、白いふさふさの襟とすそ、黒いベルト、白い玉のボタン、白いふちの赤いブーツ */
function santa(c: Ctx, col: number): Out {
  const s = shades(col);
  const hem = 46.0, flare = 1.4;
  const fur = shades(0xfaf8f4);
  const out: Out = [['foot', boots(c, s)]];
  // ブーツの白いふち
  out.push(['foot', c.dir === 'side'
    ? { g: 'b', id: 'bootFur', d: 'M16.8 49.9 Q18.8 49.5 20.6 49.9 L20.7 51.2 Q18.7 51.6 16.7 51.2 Z', fill: fur.c, sil: true, line: fur.line, lw: 0.5 }
    : { g: 'b', id: 'bootFur', d: 'M15.0 49.9 Q17.3 49.5 19.8 49.9 L19.9 51.2 Q17.3 51.6 14.9 51.2 Z', fill: fur.c, sil: true, pair: true, line: fur.line, lw: 0.5 }]);
  const dy = c.bustDrop();
  const balls = c.dir === 'front' ? [33.8 + dy * 0.6, 36.2 + dy * 0.3].map((y) => `<circle cx="20" cy="${f2(y)}" r="0.65" fill="${fur.c}" stroke="${fur.line}" stroke-width="0.25"/>`).join('') : '';
  out.push(['body', torso(c, 'santaTop', s, { loose: 1.06, hem: 40.0, neck: 'high' }, [], balls)]);
  out.push(['body', { ...skirtPart(c, 'santaSkirt', s, hem, flare), extra: '' }]);
  out.push(['body', hemTrim(c, 'santaHemFur', fur, hem, flare, 2.0)]);
  out.push(['body', beltPart(c, 'santaBelt', '#2a2228', '#140c10', WAIST - 0.8, 1.2, GOLD)]);
  // ふさふさの襟
  const collar = c.dir === 'front' ? `M15.6 29.0 Q20 30.0 24.4 29.0 Q25.6 30.6 24.8 31.6 ${scallop([[24.8, 31.6], [22.4, 32.2], [20, 32.4], [17.6, 32.2], [15.2, 31.6]], 0.4).replace(/^L[\d. ]+/, '')} Q14.4 30.6 15.6 29.0 Z`
    : c.dir === 'back' ? `M15.6 28.8 Q20 28.4 24.4 28.8 Q25.6 30.4 24.8 31.4 ${scallop([[24.8, 31.4], [22.4, 31.8], [20, 32.0], [17.6, 31.8], [15.2, 31.4]], 0.4).replace(/^L[\d. ]+/, '')} Q14.4 30.4 15.6 28.8 Z`
    : `M17.2 28.6 L22.2 28.6 Q23.6 30.2 23.0 31.2 ${scallop([[23.0, 31.2], [20.8, 31.6], [18.6, 31.4], [16.8, 30.8]], 0.4).replace(/^L[\d. ]+/, '')} Q16.6 29.6 17.2 28.6 Z`;
  out.push(['body', { g: 'b', id: 'santaCollar', d: collar, fill: fur.c, sil: true, line: fur.line, lw: 0.5, layers: [[1, 'M10 31.2 Q20 32.6 30 31.2 L30 33 L10 33 Z', fur.c1]] }]);
  return out;
}

export const DRESS_WEAR: Record<string, WearArt> = {
  onepiece: { layer: 5, draw: onepiece },
  bigtee: { layer: 5, draw: bigtee },
  witchdress: { layer: 5, draw: witchdress },
  maid: { layer: 5, draw: maid },
  yukata: { layer: 5, draw: yukata },
  furisode: { layer: 5, draw: furisode },
  wedding: { layer: 5, draw: wedding },
  santa: { layer: 5, draw: santa },
};
