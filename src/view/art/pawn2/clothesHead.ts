/**
 * 頭にかぶる物（区切り5-6）: 麦わら帽子・ニット帽・ベレー帽・花かんむり・とんがり帽子・ウェディングヴェール・ヘッドドレス。
 * 参考 `docs/ref/apparel-head.jpg`。
 * - 部品は頭の座標（g: 'h'。頭のてっぺん y6.2・前髪のすそ y20・あご y28.6。横向きは頭の中心 x18.6）。
 * - 帽子の分だけ頭のてっぺんの髪を隠す（上に重ねて隠す）。耳は帽子の穴から出す（index.ts の dressUp が耳を帽子の上に描き直す）。
 * - 花かんむり・ヴェール・ヘッドドレスは髪を隠さない。
 */
import type { Part } from './index';
import { shades, f2, type Ctx, type Out, type WearArt } from './clothesKit';

const H = (p: Omit<Part, 'g'>): Part => ({ g: 'h', ...p });
const rawH = (id: string, raw: string): Part => ({ g: 'h', id, d: 'M0 0', fill: 'none', stroke: '', raw });
const GOLD = shades(0xe0b850);

/** 小さな5枚の花びらの花（形） */
function flower(x: number, y: number, r: number): string {
  return Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * r * 0.6, py = y + Math.sin(a) * r * 0.6;
    const q = r * 0.45;
    return `M${f2(px - q)} ${f2(py)} a${f2(q)} ${f2(q)} 0 1 0 ${f2(q * 2)} 0 a${f2(q)} ${f2(q)} 0 1 0 ${f2(-q * 2)} 0 Z`;
  }).join(' ');
}
/** 楕円の形 */
const ell = (cx: number, cy: number, rx: number, ry: number) => `M${f2(cx - rx)} ${f2(cy)} A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(cx + rx)} ${f2(cy)} A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(cx - rx)} ${f2(cy)} Z`;

// ---------------------------------------------------------------------

/** ニット帽: 頭にかぶさる丸み、折り返しの帯、ぽんぽん、編み目の縦線 */
function knitcap(c: Ctx, col: number): Out {
  const s = shades(col);
  const side = c.dir === 'side';
  const cx = side ? 18.4 : 20;
  const dome = side
    ? 'M6.4 14.6 C5.4 7.4 11.0 3.2 18.4 3.2 C25.2 3.2 29.8 7.2 29.6 13.4 Z'
    : 'M7.4 14.4 C6.6 6.8 12.6 3.0 20 3.0 C27.4 3.0 33.4 6.8 32.6 14.4 Z';
  const band = side
    ? 'M6.0 11.6 Q17 11.0 29.8 10.4 L30.0 14.0 Q17 14.6 6.2 15.4 Z'
    : 'M7.0 11.6 Q20 10.2 33.0 11.6 L33.2 15.0 Q20 13.6 6.8 15.0 Z';
  const ribs = side
    ? [10.4, 13.6, 16.8, 20.0, 23.2, 26.4].map((x) => `M${x} ${f2(11.0 + (x - 10) * -0.03)} L${x} ${f2(14.6 - (x - 6) * 0.05)}`).join(' ')
    : [9.6, 12.6, 15.6, 18.6, 21.4, 24.4, 27.4, 30.4].map((x) => `M${x} ${f2(11.0 + Math.abs(x - 20) * 0.04)} L${x} ${f2(14.2 + Math.abs(x - 20) * 0.06)}`).join(' ');
  const knit = side
    ? 'M10 10.6 Q11 6.6 14.4 4.4 M14.6 10.8 Q15 6.4 17.6 3.6 M19.6 10.6 Q20.4 6.6 22.2 4.0 M24.4 10.4 Q25.6 7.6 26.6 5.6'
    : 'M11.2 11.0 Q11.4 7.0 14.6 4.4 M15.8 10.6 Q16.0 6.4 17.8 3.6 M20 10.4 L20 3.2 M24.2 10.6 Q24.0 6.4 22.2 3.6 M28.8 11.0 Q28.6 7.0 25.4 4.4';
  return [
    ['head', H({ id: 'knitDome', d: dome, fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, side ? 'M20 2 C27 4 31 8 30 15 L24 15 Q25 8 20 2 Z' : 'M24 2 C30 4 34 8 33 15 L28 15 Q29 8 24 2 Z', s.c1]],
      extra: `<path d="${knit}" stroke="${s.c1}" stroke-width="0.55" fill="none" stroke-linecap="round"/>` })],
    ['head', H({ id: 'knitBand', d: band, fill: s.c, sil: true, line: s.line, lw: 0.5, layers: [[1, side ? 'M22 9 L31 9 L31 16 L22 16 Z' : 'M27 9 L34 9 L34 16 L27 16 Z', s.c1]],
      extra: `<path d="${ribs}" stroke="${s.c1}" stroke-width="0.5" stroke-linecap="round"/>` })],
    ['head', H({ id: 'knitPom', d: ell(cx, 2.4, 2.6, 2.4), fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, ell(cx + 1.2, 3.2, 2.0, 1.8), s.c1]] })],
  ];
}

/** 麦わら帽子: つば広、丸い山、赤いリボンの帯 */
function strawhat(c: Ctx, col: number): Out {
  const s = shades(col);
  const r = shades(0xc83a3a);
  const weave = (x0: number, x1: number, y0: number) => Array.from({ length: Math.floor((x1 - x0) / 2.2) }, (_, i) => `M${f2(x0 + i * 2.2)} ${f2(y0)} l1.0 0.4`).join(' ');
  if (c.dir === 'side') {
    return [
      ['head', H({ id: 'strawBrim', d: 'M1.0 13.4 C1.0 10.4 9.0 8.6 18.6 8.6 C28.2 8.6 36.4 9.4 36.4 11.4 C36.4 13.4 28.4 14.6 18.6 14.6 C9.0 14.6 1.0 15.8 1.0 13.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.5,
        layers: [[1, 'M0 13 Q18 14.6 38 11.6 L38 16 L0 16 Z', s.c1]], extra: `<path d="${weave(4, 34, 11.2)}" stroke="${s.c1}" stroke-width="0.35"/>` })],
      ['head', H({ id: 'strawCrown', d: 'M9.0 11.4 C8.6 5.0 12.0 2.4 18.0 2.4 C24.0 2.4 27.6 5.0 27.4 10.6 Q18 12.4 9.0 11.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.5,
        layers: [[1, 'M21 1 C27 3 29 6 28 12 L24 12 Q25 6 21 1 Z', s.c1], [3, 'M7 8.4 Q18 9.4 29 7.8 L29 11 Q18 12.6 7 11.6 Z', r.c], [2, 'M7 10.4 Q18 11.6 29 10.0 L29 11 Q18 12.6 7 11.6 Z', r.c1]],
        extra: `<path d="M8.6 8.4 Q18 9.4 27.6 7.9" stroke="${r.line}" stroke-width="0.35" fill="none"/>` })],
      ['head', H({ id: 'strawBow', d: 'M8.8 9.6 L5.4 7.8 L5.0 11.4 Z M8.8 9.8 L6.0 13.4 L7.6 13.6 Z', fill: r.c, sil: true, line: r.line, lw: 0.4 })],
    ];
  }
  const back = c.dir === 'back';
  return [
    ['head', H({ id: 'strawBrim', d: ell(20, 11.6, 17.4, 4.2), fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, 'M0 12.4 Q20 17.6 40 12.4 L40 17 L0 17 Z', s.c1]],
      extra: `<path d="${weave(5, 35, 13.6)} ${weave(6, 34, 9.4)}" stroke="${s.c1}" stroke-width="0.35"/>` })],
    ['head', H({ id: 'strawCrown', d: 'M10.6 12.0 C10.0 5.0 13.8 2.0 20 2.0 C26.2 2.0 30.0 5.0 29.4 12.0 Q20 14.2 10.6 12.0 Z', fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, 'M24 1 C30 3 31 7 30 13 L26 13 Q27 6 24 1 Z', s.c1], [3, 'M8 8.6 Q20 10.6 32 8.6 L32 12.2 Q20 14.6 8 12.2 Z', r.c], [2, 'M8 11.0 Q20 13.2 32 11.0 L32 12.2 Q20 14.6 8 12.2 Z', r.c1]],
      extra: `<path d="M9 8.7 Q20 10.7 31 8.7" stroke="${r.line}" stroke-width="0.35" fill="none"/>` })],
    ...(back ? [] : [['head', H({ id: 'strawBow', d: 'M27.4 10.6 L30.6 8.6 L31.0 12.6 Z M27.4 10.8 L29.6 14.6 L28.2 14.8 Z', fill: r.c, sil: true, line: r.line, lw: 0.4 })]] as Out),
  ];
}

/** ベレー帽: 平たい丸を斜めにのせる、てっぺんの小さなつまみ */
function beret(c: Ctx, col: number): Out {
  const s = shades(col);
  const side = c.dir === 'side';
  const d = side
    ? 'M5.8 12.4 C4.6 8.2 9.0 3.8 17.0 3.6 C25.0 3.4 30.8 5.8 30.2 9.8 C29.8 11.8 25.6 11.4 18.6 11.8 C12.6 12.2 6.8 14.4 5.8 12.4 Z'
    : c.dir === 'back'
      ? 'M7.0 11.2 C5.6 6.6 11.4 3.2 20.4 3.2 C29.2 3.2 34.6 6.2 33.4 10.4 C32.6 12.8 27.4 12.0 20.0 12.2 C13.0 12.4 7.8 13.4 7.0 11.2 Z'
      : 'M6.6 10.4 C5.4 6.2 11.2 2.8 20.2 2.8 C29.0 2.8 34.8 5.6 33.8 10.0 C33.2 12.4 27.8 11.8 20.0 12.2 C12.8 12.6 7.4 12.8 6.6 10.4 Z';
  const rim = side ? 'M0 10.8 Q16 10.4 32 8.6 L32 14 L0 14 Z' : 'M0 10.0 Q20 10.6 40 9.6 L40 14 L0 14 Z';
  const nub = side ? 'M16.4 3.8 L16.8 2.2 L17.8 2.2 L17.8 3.7 Z' : 'M19.4 3.0 L19.6 1.4 L20.6 1.4 L20.8 3.0 Z';
  return [
    ['head', H({ id: 'beretNub', d: nub, fill: s.c1, sil: true, line: s.line, lw: 0.4 })],
    ['head', H({ id: 'beret', d, fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, side ? 'M20 2 C28 4 31 7 31 12 L22 12 Q26 7 20 2 Z' : 'M25 2 C32 4 35 7 34 12 L27 12 Q30 7 25 2 Z', s.c1], [2, rim, s.c1]],
      extra: `<path d="${side ? 'M6.4 11.0 Q16 10.6 29.8 8.8' : 'M7.0 9.8 Q20 10.6 33.6 9.4'}" stroke="${s.line}" stroke-width="0.35" fill="none"/>` })],
  ];
}

/** とんがり帽子: 大きなつば、先が折れたとんがり、帯と金のバックル */
function witchhat(c: Ctx, col: number): Out {
  const s = shades(col);
  const band = shades(0x8a5a3a);
  if (c.dir === 'side') {
    return [
      ['head', H({ id: 'witchBrim', d: 'M-1.4 14.4 C-1.4 11.2 8.0 8.8 18.6 8.8 C29.2 8.8 38.6 10.0 38.6 12.2 C38.6 14.4 29.6 15.4 18.6 15.4 C8.0 15.4 -1.4 17.2 -1.4 14.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.5,
        layers: [[1, 'M-2 14 Q18 15.6 40 12.2 L40 18 L-2 18 Z', s.c1]] })],
      ['head', H({ id: 'witchCone', d: 'M9.4 11.4 C10.6 7.2 12.4 2.2 14.0 -2.4 C14.8 -4.8 13.6 -6.8 10.8 -7.6 L8.4 -8.0 C12.0 -9.2 16.6 -8.4 17.8 -4.6 C19.4 0.4 23.6 6.0 26.8 10.6 Q18 12.6 9.4 11.4 Z', fill: s.c, sil: true, line: s.line, lw: 0.5,
        layers: [[1, 'M17 -6 C20 0 25 6 28 12 L22 12 Q19 4 15 -2 Z', s.c1], [3, 'M7 7.6 Q18 8.8 29 7.0 L29 10.6 Q18 12.4 7 11.4 Z', band.c]],
        extra: `<path d="M8 7.6 Q18 8.8 28.4 7.1" stroke="${band.line}" stroke-width="0.35" fill="none"/><rect x="21.2" y="7.6" width="2.4" height="2.6" rx="0.3" fill="none" stroke="${GOLD.c}" stroke-width="0.55"/>` })],
    ];
  }
  const back = c.dir === 'back';
  // 先は向かって右へ折れる（後ろからは左）
  const cone = back
    ? 'M12.4 11.4 C13.8 7.0 15.6 2.0 17.4 -3.0 C17.8 -4.8 16.6 -6.4 14.4 -7.0 L12.0 -7.4 C15.4 -9.0 19.6 -8.4 20.8 -5.2 C22.6 0.4 25.6 6.4 27.6 11.4 Q20 13.0 12.4 11.4 Z'
    : 'M27.6 11.4 C26.2 7.0 24.4 2.0 22.6 -3.0 C22.2 -4.8 23.4 -6.4 25.6 -7.0 L28.0 -7.4 C24.6 -9.0 20.4 -8.4 19.2 -5.2 C17.4 0.4 14.4 6.4 12.4 11.4 Q20 13.0 27.6 11.4 Z';
  return [
    ['head', H({ id: 'witchBrim', d: ell(20, 11.8, 19.4, 4.4), fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, 'M-2 12.6 Q20 18.0 42 12.6 L42 18 L-2 18 Z', s.c1]] })],
    ['head', H({ id: 'witchCone', d: cone, fill: s.c, sil: true, line: s.line, lw: 0.5,
      layers: [[1, back ? 'M21 -6 C23 0 26 6 28 12 L24 12 Q22 4 19 -2 Z' : 'M22 -4 C23 0 26 6 28 12 L24 12 Q22 4 20 -2 Z', s.c1], [3, 'M8 7.4 Q20 9.0 32 7.4 L32 11.2 Q20 13.2 8 11.2 Z', band.c]],
      extra: `<path d="M8 7.5 Q20 9.1 32 7.5" stroke="${band.line}" stroke-width="0.35" fill="none"/>${back ? '' : `<rect x="18.6" y="7.8" width="2.8" height="2.8" rx="0.3" fill="none" stroke="${GOLD.c}" stroke-width="0.6"/>`}` })],
  ];
}

/** 花かんむり: 頭の上の葉の輪に、白・桃・黄の花 */
function flowercrown(c: Ctx, col: number): Out {
  const s = shades(col);
  const leaf = shades(0x6a9a4a);
  const cols = ['#faf6f0', s.c, '#f4d060'];
  const pts: [number, number][] = c.dir === 'side'
    ? [[6.8, 12.4], [10.6, 10.4], [14.6, 9.0], [18.8, 8.4], [23.0, 8.6], [27.0, 9.6]]
    : c.dir === 'back'
      ? [[8.2, 11.0], [11.8, 9.2], [15.8, 8.2], [20.0, 7.9], [24.2, 8.2], [28.2, 9.2], [31.8, 11.0]]
      : [[8.4, 11.6], [12.0, 12.6], [15.9, 13.2], [20.0, 13.4], [24.1, 13.2], [28.0, 12.6], [31.6, 11.6]];
  const vine = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  const leaves = pts.slice(0, -1).map(([x, y], i) => { const [x2, y2] = pts[i + 1]; const mx = (x + x2) / 2, my = (y + y2) / 2; return `M${f2(mx - 1.2)} ${f2(my + 0.3)} Q${f2(mx)} ${f2(my - 1.4)} ${f2(mx + 1.2)} ${f2(my - 0.3)} Q${f2(mx)} ${f2(my + 1.0)} ${f2(mx - 1.2)} ${f2(my + 0.3)} Z`; }).join(' ');
  const fl = pts.map(([x, y], i) => `<path d="${flower(x, y, 2.0)}" fill="${cols[i % 3]}" stroke="${s.line}" stroke-width="0.3"/><circle cx="${x}" cy="${y}" r="0.6" fill="${i % 3 === 2 ? '#c88a30' : '#f4c040'}"/>`).join('');
  return [['head', rawH('flowerCrown', `<path d="${vine}" stroke="${leaf.line}" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${vine}" stroke="${leaf.c1}" stroke-width="0.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${leaves}" fill="${leaf.c}" stroke="${leaf.line}" stroke-width="0.3"/>${fl}`)]];
}

/** ウェディングヴェール: 頭の上の銀のティアラから、透ける白い布が背中へ垂れる */
function veil(c: Ctx, col: number): Out {
  const s = shades(col);
  const silver = '#dcdce6', silver1 = '#8a8a9c';
  const tulle = (id: string, d: string, folds: string): Part => rawH(id,
    `<path d="${d}" fill="${s.c}" fill-opacity="0.45" stroke="${s.line}" stroke-opacity="0.55" stroke-width="0.4" stroke-linejoin="round"/><path d="${folds}" stroke="${s.c}" stroke-opacity="0.7" stroke-width="0.5" fill="none"/>`);
  const tiara = (x0: number, x1: number, y: number, k = 1) => {
    const n = 5;
    const pts = Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * (i + 0.5)) / n);
    const d = `M${x0} ${f2(y)} ${pts.map((x, i) => `L${f2(x - 0.8 * k)} ${f2(y)} L${f2(x)} ${f2(y - (i === 2 ? 2.4 : 1.4) * k)} L${f2(x + 0.8 * k)} ${f2(y)}`).join(' ')} L${x1} ${f2(y)} L${x1} ${f2(y + 0.8)} L${x0} ${f2(y + 0.8)} Z`;
    return `<path d="${d}" fill="${silver}" stroke="${silver1}" stroke-width="0.3" stroke-linejoin="round"/>${pts.map((x, i) => `<circle cx="${f2(x)}" cy="${f2(y - (i === 2 ? 1.2 : 0.6) * k)}" r="${i === 2 ? 0.45 : 0.3}" fill="#bfe4f8"/>`).join('')}`;
  };
  if (c.dir === 'back') {
    return [['head', tulle('veilB', 'M13.6 7.4 Q20 5.6 26.4 7.4 C31.6 14 35.6 30 36.4 46.0 Q28 48.4 20 47.6 Q12 48.4 3.6 46.0 C4.4 30 8.4 14 13.6 7.4 Z', 'M16 10 Q13 28 10 46 M20 9 L20 47 M24 10 Q27 28 30 46')],
      ['head', rawH('tiaraB', `<path d="M12.6 7.6 Q20 5.4 27.4 7.6 L27.4 8.6 Q20 6.4 12.6 8.6 Z" fill="${silver}" stroke="${silver1}" stroke-width="0.3"/>`)]];
  }
  if (c.dir === 'side') {
    return [['head', tulle('veilS', 'M15.6 5.2 Q18 4.6 20.4 5.6 C17.6 12 14.0 22 12.6 44.0 Q6 45.4 -1.0 43.0 C1.4 28 6.8 13 15.6 5.2 Z', 'M14 9 Q8 24 5 43 M17 8 Q12 26 9.6 44')],
      ['head', rawH('tiaraS', tiara(14.4, 22.4, 6.4, 0.9))]];
  }
  // 正面: 布は頭と体の後ろ（頭の横から肩へ垂れるのが見える）
  return [
    ['behind', tulle('veilF', 'M12.0 7.0 Q20 5.2 28.0 7.0 C34.6 13 38.0 28 37.6 44.0 Q30 46.0 20 45.4 Q10 46.0 2.4 44.0 C2.0 28 5.4 13 12.0 7.0 Z', 'M6 18 Q4 30 4.4 43 M34 18 Q36 30 35.6 43')],
    ['head', rawH('tiara', tiara(14.0, 26.0, 7.2))],
  ];
}

/** ヘッドドレス: メイドのフリルのカチューシャ（白いフリルと黒い帯） */
function headdress(c: Ctx, col: number): Out {
  const s = shades(col);
  const blk = shades(0x2a2430);
  if (c.dir === 'side') {
    const fr = [[9.4, 10.6], [12.0, 8.6], [15.0, 7.2], [18.2, 6.6], [21.4, 6.8], [24.2, 7.8]] as [number, number][];
    const frill = fr.map(([x, y]) => ell(x, y - 0.8, 1.9, 1.9)).join(' ');
    return [['head', H({ id: 'hdFrill', d: frill, fill: s.c, sil: true, line: s.line, lw: 0.45, layers: [[1, 'M0 7.2 L40 6.0 L40 14 L0 14 Z', s.c1]] })],
      ['head', H({ id: 'hdBand', d: 'M8.6 11.8 Q16 7.4 25.0 8.0 L25.2 9.0 Q16 8.6 9.2 12.8 Z', fill: blk.c, sil: true, line: blk.line, lw: 0.4 })]];
  }
  const back = c.dir === 'back';
  const xs = [9.6, 12.4, 15.4, 18.6, 21.4, 24.6, 27.6, 30.4];
  const yOf = (x: number) => 8.4 - Math.sin(((x - 8) / 24) * Math.PI) * 3.4;
  const frill = xs.map((x) => ell(x, yOf(x) - 0.6, 2.0, 2.0)).join(' ');
  const band = `M8.0 ${f2(yOf(8) + 0.6)} ${xs.map((x) => `L${x} ${f2(yOf(x) + 0.6)}`).join(' ')} L32.0 ${f2(yOf(32) + 0.6)} L32.0 ${f2(yOf(32) + 1.6)} ${xs.slice().reverse().map((x) => `L${x} ${f2(yOf(x) + 1.6)}`).join(' ')} L8.0 ${f2(yOf(8) + 1.6)} Z`;
  return [['head', H({ id: 'hdFrill', d: frill, fill: s.c, sil: true, line: s.line, lw: 0.45, layers: [[1, 'M0 7.6 Q20 6.0 40 7.6 L40 14 L0 14 Z', s.c1]] })],
    ...(back ? [] : [['head', H({ id: 'hdBand', d: band, fill: blk.c, sil: true, line: blk.line, lw: 0.4 })]] as Out)];
}

export const HEAD_WEAR: Record<string, WearArt> = {
  strawhat: { layer: 9, draw: strawhat, hat: { ears: true, ahoge: false, earDx: 0.6, earY: 8.4 } },
  knitcap: { layer: 9, draw: knitcap, hat: { ears: true, ahoge: false, earDx: 1.4, earY: 10.4 } },
  beret: { layer: 9, draw: beret, hat: { ears: true, ahoge: false, earDx: 1.2, earY: 8.6 } },
  witchhat: { layer: 9, draw: witchhat, hat: { ears: true, ahoge: false, earDx: 1.6, earY: 7.4 } },
  flowercrown: { layer: 9, draw: flowercrown },
  veil: { layer: 9, draw: veil },
  headdress: { layer: 9, draw: headdress },
};
