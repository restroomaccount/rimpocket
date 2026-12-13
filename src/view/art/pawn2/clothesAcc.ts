/**
 * 装飾・防具（区切り5-7）: マフラー・日傘・胴着・レザーアーマー・鎧。参考 `docs/ref/apparel-acc.jpg`（首の詰まりは直した）。
 * - 日傘は肩にかつぐ（手は描かない。柄の下の端は体に隠れる）。正面・横は体と頭の後ろ、後ろ姿では手前に描く。
 * - 防具は徴兵中だけ描く。色は材質の色（index.ts が「キー:材質」から決める）。鎧は胸と肩だけ、どの材質も同じ形。
 */
import type { Part } from './index';
import { shades, f2, rawPart, type Ctx, type Out, type WearArt } from './clothesKit';
import { torso } from './clothesTop';
import { puffs } from './clothesDress';

const W = (c: Ctx, d: string, cy = 34) => c.xform(d, c.dir === 'side' ? 19.4 : 20, cy, c.bv(0.95, 1, 1.08), 1);

// ---------------------------------------------------------------------

/** マフラー: 首に巻いた太い帯、前にたれる端と房 */
function muffler(c: Ctx, col: number): Out {
  const s = shades(col);
  const stripe = (x0: number, x1: number, ys: number[]) => ys.map((y) => `M${x0} ${f2(y)} L${x1} ${f2(y + 0.1)}`).join(' ');
  if (c.dir === 'side') {
    const dy = c.bustDrop();
    const end = `M21.0 30.6 L23.0 30.8 Q${f2(24.4 + dy * 0.5)} 33.6 ${f2(24.6 + dy * 0.5)} 38.0 L${f2(22.2 + dy * 0.5)} 38.2 Q${f2(22.2 + dy * 0.3)} 34 21.0 30.6 Z`;
    return [
      ['body', { g: 'b', id: 'mufEndS', d: end, fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M23 30 L26 30 L26 39 L23.4 39 Z', s.c1]],
        extra: `<path d="M${f2(22.3 + dy * 0.4)} 35.6 L${f2(24.5 + dy * 0.5)} 35.4" stroke="${s.c1}" stroke-width="0.5"/>`, raw: `<path d="${[0, 0.7, 1.4, 2.1].map((x) => `M${f2(22.4 + dy * 0.5 + x)} 38.1 l0 0.9`).join(' ')}" stroke="${s.line}" stroke-width="0.4" stroke-linecap="round"/>` }],
      ['body', { g: 'b', id: 'mufBandS', d: 'M16.8 28.8 Q19.8 29.6 22.8 28.8 Q23.8 30.2 23.0 31.6 Q19.8 32.4 16.8 31.8 Q16.0 30.4 16.8 28.8 Z', fill: s.c, sil: true, line: s.line, lw: 0.45,
        layers: [[1, 'M10 30.6 Q19.8 31.6 30 30.4 L30 33 L10 33 Z', s.c1]], extra: `<path d="M16.6 30.3 Q19.8 31.0 23.2 30.2" stroke="${s.line}" stroke-width="0.3" fill="none"/>` }],
    ];
  }
  const band = W(c, 'M15.2 28.9 Q20 30.0 24.8 28.9 Q25.8 30.4 25.0 32.0 Q20 33.2 15.0 32.0 Q14.2 30.4 15.2 28.9 Z');
  const bandPart: Part = { g: 'b', id: 'mufBand', d: band, fill: s.c, sil: true, line: s.line, lw: 0.45,
    layers: [[1, 'M10 30.8 Q20 32.4 30 30.8 L30 34 L10 34 Z', s.c1], [1, 'M22 28 L27 28 L27 34 L22 34 Z', s.c1]],
    extra: `<path d="${W(c, 'M15.0 30.4 Q20 31.6 25.0 30.4')}" stroke="${s.line}" stroke-width="0.3" fill="none"/>` };
  if (c.dir === 'back') return [['body', bandPart]];
  // 前にたれる端（向かって左）。胸に沿って少し外へ
  const dy = c.bustDrop();
  const end = W(c, `M16.0 31.0 L18.8 31.4 L${f2(18.6 - dy * 0.1)} 38.4 L${f2(15.8 - dy * 0.3)} 38.2 Q${f2(15.6 - dy * 0.3)} 34.4 16.0 31.0 Z`);
  return [
    ['body', { g: 'b', id: 'mufEnd', d: end, fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M17.6 30 L20 30 L20 39 L17.4 39 Z', s.c1]],
      extra: `<path d="${W(c, stripe(15, 19, [35.4, 36.4]))}" stroke="${s.c1}" stroke-width="0.45"/>`,
      raw: `<path d="${W(c, [0, 0.7, 1.4, 2.1].map((x) => `M${f2(16.1 - dy * 0.3 + x)} 38.3 l0 0.9`).join(' '))}" stroke="${s.line}" stroke-width="0.4" stroke-linecap="round"/>` }],
    ['body', bandPart],
    // 結び目
    ['body', { g: 'b', id: 'mufKnot', d: W(c, 'M15.8 30.6 Q17.4 30.0 18.8 30.8 Q19.0 32.2 17.6 32.6 Q16.0 32.4 15.8 30.6 Z'), fill: s.c, sil: true, line: s.line, lw: 0.35, layers: [[1, 'M14 31.8 L20 31.8 L20 33 L14 33 Z', s.c1]] }],
  ];
}

/** 日傘: 肩にかつぐ。波のふちのドーム、ふちのレース、骨、先の飾り、細い柄 */
function parasol(c: Ctx, col: number): Out {
  const s = shades(col);
  const lace = '#fbf8f2';
  const wood = shades(0x8a6a4a);
  const front = c.dir === 'front', side = c.dir === 'side';
  const [cx, cy, rot] = front ? [8.4, 11.6, -26] : side ? [7.6, 12.6, -30] : [31.6, 11.6, 26];
  const r = 7.4;
  // 柄: 傘の中心から下へ（傘の傾きに合わせる）。肩の上で体に隠れる
  const L = front || side ? 21 : 15;
  const n = 6;
  const xs = Array.from({ length: n + 1 }, (_, i) => cx - r + (2 * r * i) / n);
  const dome = `M${f2(cx - r)} ${f2(cy)} C${f2(cx - r)} ${f2(cy - r * 0.62)} ${f2(cx - r * 0.55)} ${f2(cy - r * 0.86)} ${f2(cx)} ${f2(cy - r * 0.88)} C${f2(cx + r * 0.55)} ${f2(cy - r * 0.86)} ${f2(cx + r)} ${f2(cy - r * 0.62)} ${f2(cx + r)} ${f2(cy)}`;
  // 下の縁は右から左へ波で戻る
  const back = xs.slice(0, -1).reverse().map((x) => `Q${f2(x + r / n)} ${f2(cy + 1.5)} ${f2(x)} ${f2(cy)}`).join(' ');
  const d = `${dome} ${back} Z`;
  const ribs = xs.slice(1, -1).map((x) => `M${f2(cx)} ${f2(cy - r * 0.88)} Q${f2(cx + (x - cx) * 0.8)} ${f2(cy - r * 0.5)} ${f2(x)} ${f2(cy)}`).join(' ');
  const laceBand = `M${f2(cx - r - 1)} ${f2(cy - 0.4)} L${f2(cx + r + 1)} ${f2(cy - 0.4)} L${f2(cx + r + 1)} ${f2(cy + 3)} L${f2(cx - r - 1)} ${f2(cy + 3)} Z`;
  const tf = `rotate(${rot} ${cx} ${cy})`;
  const parts: Part[] = [
    rawPart('parasolShaft', `<g transform="${tf}"><path d="M${f2(cx)} ${f2(cy)} L${f2(cx)} ${f2(cy + L)}" stroke="${wood.line}" stroke-width="1.1" stroke-linecap="round"/><path d="M${f2(cx)} ${f2(cy)} L${f2(cx)} ${f2(cy + L)}" stroke="${wood.c}" stroke-width="0.55" stroke-linecap="round"/></g>`),
    { g: 'b', id: 'parasol', d, tf, fill: s.c, sil: true, line: s.line, lw: 0.45,
      layers: [[1, `M${f2(cx + r * 0.2)} ${f2(cy - r)} Q${f2(cx + r * 0.7)} ${f2(cy - r * 0.4)} ${f2(cx + r * 0.75)} ${f2(cy + 2)} L${f2(cx + r + 1)} ${f2(cy + 2)} L${f2(cx + r + 1)} ${f2(cy - r)} Z`, s.c1], [3, laceBand, lace]],
      extra: `<path d="${ribs}" stroke="${s.c1}" stroke-width="0.35" fill="none"/><path d="M${f2(cx - r)} ${f2(cy - 0.4)} L${f2(cx + r)} ${f2(cy - 0.4)}" stroke="${s.line}" stroke-width="0.25" stroke-dasharray="0.4 0.4"/>` },
    rawPart('parasolTip', `<g transform="${tf}"><path d="M${f2(cx)} ${f2(cy - r * 0.88)} L${f2(cx)} ${f2(cy - r * 0.88 - 1.4)}" stroke="${wood.line}" stroke-width="0.9" stroke-linecap="round"/><circle cx="${f2(cx)}" cy="${f2(cy - r * 0.88 - 1.5)}" r="0.55" fill="${wood.c}" stroke="${wood.line}" stroke-width="0.25"/></g>`),
  ];
  // 正面・横: 体と頭の後ろ。後ろ姿: いちばん手前（頭の髪の上の場所に置く）
  return parts.map((p) => [front || side ? 'behind' : 'head', p] as [Out[number][0], Part]);
}

// ---------------------------------------------------------------------
// 防具（徴兵中だけ）
// ---------------------------------------------------------------------

/** 胴着: 打ち合わせの袖なしの上着（えりの合わせ・黒い帯）。材質の色 */
function coat(c: Ctx, col: number): Out {
  const s = shades(col);
  const blk = shades(0x2a2228);
  const dy = c.bustDrop();
  const hem = 42.2;
  const belt = c.dir === 'side' ? 'M4 37.6 L36 37.2 L36 38.9 L4 39.3 Z' : 'M4 37.8 Q20 38.6 36 37.8 L36 39.5 Q20 40.3 4 39.5 Z';
  const lapel = c.dir === 'front'
    ? `<path d="M16.2 29.4 L${f2(21.4)} ${f2(37.8)} M23.8 29.4 L${f2(20.6)} ${f2(33.6 + dy * 0.5)}" stroke="${s.line}" stroke-width="0.35" fill="none"/><path d="M16.6 29.4 L21.6 37.6" stroke="${s.c1}" stroke-width="1.1" fill="none" opacity="0.8"/>`
    : c.dir === 'side' ? `<path d="M20.4 29.4 Q${f2(22.6 + dy * 0.4)} 33 ${f2(22.4 + dy * 0.3)} 37.4" stroke="${s.line}" stroke-width="0.35" fill="none"/>` : '';
  const out: Out = [['body', torso(c, 'coatGi', s, { loose: 1.1, hem, neck: c.dir === 'front' ? 'v' : 'high' }, [[3, belt, blk.c]],
    lapel + `<path d="${c.dir === 'side' ? 'M4 37.6 L36 37.2 M4 39.3 L36 38.9' : 'M4 37.8 Q20 38.6 36 37.8 M4 39.5 Q20 40.3 4 39.5'}" stroke="${blk.line}" stroke-width="0.3" fill="none"/>`)]];
  // 帯の結び目とたれ
  if (c.dir === 'front') out.push(['body', rawPart('giKnot', `<path d="M21.0 38.6 L20.2 42.4 L21.2 42.6 L21.8 39.0 Z M22.0 38.6 L23.4 42.2 L24.2 41.8 L22.6 38.6 Z" fill="${blk.c}" stroke="${blk.line}" stroke-width="0.3"/><rect x="20.6" y="37.9" width="2.0" height="1.6" rx="0.4" fill="${blk.c}" stroke="${blk.line}" stroke-width="0.3"/>`)]);
  return out;
}

/** レザーアーマー: 革の胸当て・肩当て・ベルト、縫い目とびょう、後ろはX字のつりひも */
function leatherarmor(c: Ctx, col: number): Out {
  const s = shades(col);
  const dk = shades(0x4a2c1c);
  const metal = '#c8c0b0';
  const dy = c.bustDrop();
  const stitch = (d: string) => `<path d="${d}" stroke="${s.hi}" stroke-width="0.25" stroke-dasharray="0.45 0.35" fill="none"/>`;
  const out: Out = [];
  const chest = torso(c, 'leatherChest', s, { loose: 1.08, hem: 40.4, neck: 'crew' }, [],
    c.dir === 'front'
      ? stitch(`M14.8 ${f2(33.8 + dy)} Q20 ${f2(35.0 + dy)} 25.2 ${f2(33.8 + dy)} M20 ${f2(35.0 + dy)} L20 39.6`) + `<path d="M17.0 30.6 L17.2 ${f2(37.6)} M23.0 30.6 L22.8 37.6" stroke="${dk.c}" stroke-width="0.9"/>${[17.1, 22.9].map((x) => `<circle cx="${x}" cy="${f2(32.4)}" r="0.32" fill="${metal}"/>`).join('')}`
      : c.dir === 'back' ? `<path d="M16.6 30.4 L23.2 39.4 M23.4 30.4 L16.8 39.4" stroke="${dk.c}" stroke-width="1.0"/><circle cx="20" cy="34.9" r="0.5" fill="${metal}"/>`
      : stitch(`M19.6 31 Q${f2(23.6 + dy * 0.4)} 34 ${f2(22.8 + dy * 0.3)} 39.6`) + `<path d="M19.6 30.2 L20.2 38" stroke="${dk.c}" stroke-width="0.9"/>`);
  out.push(['body', chest]);
  out.push(['body', { ...puffs(c, 'leatherPad', s, dk.c, -0.2), lw: 0.45 }]);
  const by = 39.0;
  const belt = c.dir === 'side'
    ? `M15.6 ${by} L23.4 ${by - 0.3} L23.5 ${by + 1.1} L15.7 ${by + 1.4} Z`
    : `M14.0 ${by} Q20 ${by + 0.7} 26.0 ${by} L26.1 ${by + 1.3} Q20 ${by + 2.0} 13.9 ${by + 1.3} Z`;
  out.push(['body', { g: 'b', id: 'leatherBelt', d: W(c, belt, by), fill: dk.c, sil: true, line: dk.line, lw: 0.4,
    extra: c.dir === 'front' ? `<rect x="19.2" y="${by + 0.05}" width="1.6" height="1.5" rx="0.2" fill="none" stroke="${metal}" stroke-width="0.35"/>` : '' }]);
  return out;
}

/** 鎧: 胸の板（中央の稜線・縁の線・びょう）と、重ねた2枚の肩の板、首の守り。材質の色だけ変わる */
function plate(c: Ctx, col: number): Out {
  const s = shades(col);
  const rim = `rgba(255,255,255,0.55)`;
  const dy = c.bustDrop();
  const out: Out = [];
  const rivets = (pts: [number, number][]) => pts.map(([x, y]) => `<circle cx="${f2(x)}" cy="${f2(y)}" r="0.38" fill="${s.c1}" stroke="${s.line}" stroke-width="0.12"/>`).join('');
  const chest = torso(c, 'plateChest', s, { loose: 1.1, hem: 40.2, neck: 'crew' }, [
    [2, c.dir === 'side' ? 'M4 38.4 L36 38.0 L36 41 L4 41 Z' : 'M4 38.6 Q20 39.4 36 38.6 L36 41 L4 41 Z', s.c1],
  ], c.dir === 'front'
    ? `<path d="M20.5 31.4 L20.5 38.6" stroke="${rim}" stroke-width="0.45"/><path d="M20 ${f2(31.2)} L20 ${f2(38.8)}" stroke="${s.line}" stroke-width="0.35"/><path d="M15.2 ${f2(36.4 + dy)} Q20 ${f2(37.4 + dy)} 24.8 ${f2(36.4 + dy)}" stroke="${rim}" stroke-width="0.4" fill="none"/>`
      + `<path d="M4 38.6 Q20 39.4 36 38.6" stroke="${s.line}" stroke-width="0.3" fill="none"/>` + rivets([[15.0, 38.4], [25.0, 38.4], [20, 39.4]])
    : c.dir === 'back' ? `<path d="M20 31 L20 38.6" stroke="${s.line}" stroke-width="0.3"/><path d="M4 38.6 Q20 39.4 36 38.6" stroke="${s.line}" stroke-width="0.3" fill="none"/>`
    : `<path d="M4 38.4 L36 38.0" stroke="${s.line}" stroke-width="0.3"/><path d="M${f2(21.6 + dy * 0.3)} 32 Q${f2(23.4 + dy * 0.5)} 35 ${f2(22.8 + dy * 0.3)} 38" stroke="${rim}" stroke-width="0.4" fill="none"/>`);
  out.push(['body', chest]);
  // 首の守り
  const gorget = c.dir === 'side' ? 'M17.2 28.8 L22.2 28.8 Q23.2 30.2 22.6 31.4 Q19.8 32.0 17.0 31.4 Q16.4 30.0 17.2 28.8 Z' : 'M15.8 29.0 Q20 30.2 24.2 29.0 Q25.0 30.6 24.2 31.8 Q20 33.0 15.8 31.8 Q15.0 30.6 15.8 29.0 Z';
  out.push(['body', { g: 'b', id: 'plateGorget', d: W(c, gorget, 30), fill: s.c, sil: true, line: s.line, lw: 0.4, layers: [[1, 'M10 30.8 Q20 32.2 30 30.8 L30 34 L10 34 Z', s.c1]],
    extra: `<path d="${W(c, c.dir === 'side' ? 'M17.4 29.6 L22.4 29.6' : 'M15.8 29.8 Q20 31.0 24.2 29.8', 30)}" stroke="${rim}" stroke-width="0.35" fill="none"/>` }]);
  // 肩の板（上と下の2枚）
  const pad = (id: string, k: number, ddy: number) => { const p = puffs(c, id, s, undefined, ddy); return { ...p, d: c.dir === 'side' ? c.xform(p.d, 19.6, 30, k, k) : c.xform(p.d, 14, 30, k, k), lw: 0.45,
    extra: `<path d="${c.dir === 'side' ? c.xform('M17.6 31.0 Q19.6 30.2 21.4 31.2', 19.6, 30, k, k, 0, ddy) : c.xform('M12.6 32.6 Q13.6 30.6 16.0 30.2', 14, 30, k, k, 0, ddy)}" stroke="${rim}" stroke-width="0.4" fill="none"/>` }; };
  out.push(['body', pad('platePadL', 1.0, 1.3)], ['body', pad('platePadU', 1.04, -0.2)]);
  return out;
}

export const ACC_WEAR: Record<string, WearArt> = {
  muffler: { layer: 7, draw: muffler },
  parasol: { layer: 7.5, draw: parasol },
  coat: { layer: 8, draw: coat },
  leatherarmor: { layer: 8, draw: leatherarmor },
  plate: { layer: 8, draw: plate },
};
