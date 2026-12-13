/**
 * 装飾・防具（区切り5-7）: マフラー・日傘・胴着・レザーアーマー・鎧。参考 `docs/ref/apparel-acc.jpg`（首の詰まりは直した）。
 * - 日傘は肩にかつぐ（手は描かない。柄の下の端は体に隠れる）。どの向きでも頭と耳より手前に描く。
 * - 防具は徴兵中だけ描く。色は材質の色（index.ts が「キー:材質」から決める）。鎧は胸と肩だけ、どの材質も同じ形。
 */
import type { Part } from './index';
import { shades, f2, rawPart, type Shades, type Ctx, type Out, type WearArt } from './clothesKit';
import { torso, torsoShape } from './clothesTop';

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
  const [cx, cy, rot] = front ? [9.6, 10.6, -13] : side ? [7.4, 11.4, -27] : [30.4, 10.6, 13];
  const r = 9.2;
  // 柄: 傘の中心から下へ（傘の傾きに合わせる）。肩の上で体に隠れる
  const L = side ? 22.4 : 21.4; // 柄の下の端は肩の上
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
  // どの向きでも頭と耳より手前
  return parts.map((p) => ['head', p] as [Out[number][0], Part]);
}

// ---------------------------------------------------------------------
// 防具（徴兵中だけ）
// ---------------------------------------------------------------------

/** 防具の胴: 体の線に沿わず、肩から腰へまっすぐ落ちる殻。胸のふくらみは描かない（厚みのある板に見せる） */
function shell(c: Ctx, id: string, s: Shades, loose: number, hem: number, extraLayers: [number, string, string][] = [], extra = ''): Part {
  let { d } = torsoShape(c, { loose, hem, boxy: true, neck: 'crew' });
  const side = c.dir === 'side';
  if (side) {
    // 横: 胸のふくらみに沿わず、いちばん前と後ろの間をまっすぐな板でつなぐ
    const pts = (d.match(/-?[\d.]+/g) ?? []).map(Number);
    let fx = 0, bx = 99;
    for (let i = 0; i + 1 < pts.length; i += 2) if (pts[i + 1] > 30.5 && pts[i + 1] < hem) { fx = Math.max(fx, pts[i]); bx = Math.min(bx, pts[i]); }
    fx += 0.3; bx -= 0.2;
    d = `M17.2 29.0 L21.8 29.0 Q${f2(fx)} 29.8 ${f2(fx)} 33.6 L${f2(fx - 0.3)} ${f2(hem)} Q19.4 ${f2(hem + 0.8)} ${f2(bx)} ${f2(hem)} L${f2(bx + 0.2)} 32.4 Q${f2(bx + 0.4)} 29.6 17.2 29.0 Z`;
  }
  const layers: [number, string, string][] = side
    ? [[1, 'M6 29 Q16.6 32 16.4 38 L16.4 50 L6 50 Z', s.c1]]
    : [[1, c.xform('M22.4 30 Q25.4 35 25.0 50 L34 50 L34 29 Z', 20, 40, loose, 1), s.c1]];
  // すその厚み（下の縁の帯）
  layers.push([2, side ? `M4 ${f2(hem - 1.1)} L36 ${f2(hem - 1.4)} L36 ${f2(hem + 2)} L4 ${f2(hem + 2)} Z` : `M4 ${f2(hem - 1.1)} Q20 ${f2(hem - 0.3)} 36 ${f2(hem - 1.1)} L36 ${f2(hem + 2)} L4 ${f2(hem + 2)} Z`, s.c2]);
  return { g: 'b', id, d, fill: s.c, sil: true, line: s.line, lw: 0.5, layers: [...layers, ...extraLayers], extra };
}

/** 草摺り（腰から下がる板・革の帯）。正面・後ろは横に並べる、横は1枚 */
function tassets(c: Ctx, id: string, s: Shades, top: number, h: number, n: number, rim?: string): Part[] {
  const out: Part[] = [];
  if (c.dir === 'side') {
    out.push({ g: 'b', id, d: c.xform(`M14.6 ${top} L25.0 ${top - 0.3} L25.8 ${top + h} Q20 ${top + h + 0.8} 13.8 ${top + h} Z`, 19.4, top, c.bv(0.94, 1, 1.1), 1), fill: s.c, sil: true, line: s.line, lw: 0.45,
      layers: [[1, `M4 ${top + h - 1} L36 ${top + h - 1} L36 ${top + h + 2} L4 ${top + h + 2} Z`, s.c1]], extra: rim ? `<path d="M15 ${top + 0.7} L25 ${top + 0.4}" stroke="${rim}" stroke-width="0.35"/>` : '' });
    return out;
  }
  const x0 = 12.6, x1 = 27.4, w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + w * i, b = a + w;
    const sag = 0.9 - Math.abs(i - (n - 1) / 2) * 0.35;
    const da = (a - 20) * 0.06, db = (b - 20) * 0.06; // 外へ少し広がる
    const d = `M${f2(a + 0.1)} ${f2(top)} L${f2(b - 0.1)} ${f2(top)} L${f2(b + db)} ${f2(top + h + sag)} Q${f2((a + b) / 2)} ${f2(top + h + sag + 0.6)} ${f2(a + da)} ${f2(top + h + sag)} Z`;
    out.push({ g: 'b', id: `${id}${i}`, d: c.xform(d, 20, top, c.bv(0.94, 1, 1.1), 1), fill: s.c, sil: true, line: s.line, lw: 0.45,
      layers: [[1, `M${f2((a + b) / 2 + 0.6)} ${top - 1} L${f2(b + 1)} ${top - 1} L${f2(b + 1)} ${top + h + 2} L${f2((a + b) / 2 + 0.6)} ${top + h + 2} Z`, s.c1]],
      extra: rim ? `<path d="${c.xform(`M${f2(a + 0.5)} ${f2(top + 0.7)} L${f2(b - 0.5)} ${f2(top + 0.7)}`, 20, top, c.bv(0.94, 1, 1.1), 1)}" stroke="${rim}" stroke-width="0.35"/>` : '' });
  }
  return out;
}

/** 肩の板: 肩をおおう丸い殻と、その下に重なる1枚。正面・後ろは左右一対 */
function pauldron(c: Ctx, id: string, s: Shades, trim?: string, rim?: string): Part[] {
  if (c.dir === 'side') {
    const cap = 'M16.0 30.6 C16.6 28.4 22.2 28.2 23.4 30.6 C24.2 32.4 23.8 34.4 23.0 35.2 Q19.6 36.2 16.6 35.2 C15.8 34.0 15.6 32.0 16.0 30.6 Z';
    const lame = 'M16.4 34.4 Q19.6 35.6 23.2 34.4 L23.0 36.8 Q19.6 37.8 16.8 36.8 Z';
    return [
      { g: 'b', id: id + 'L', d: lame, fill: s.c, sil: true, line: s.line, lw: 0.45, layers: [[1, 'M15 36 L25 36 L25 38 L15 38 Z', s.c1]] },
      { g: 'b', id, d: cap, fill: s.c, sil: true, line: s.line, lw: 0.5,
        layers: [[1, 'M15 33.4 Q19.6 35.2 24.4 33.4 L24.4 37 L15 37 Z', s.c1], ...(trim ? [[3, 'M15 34.2 Q19.6 35.8 24.4 34.2 L24.4 37 L15 37 Z', trim] as [number, string, string]] : [])],
        extra: rim ? `<path d="M17.2 30.6 Q19.6 29.2 22.2 30.4" stroke="${rim}" stroke-width="0.45" fill="none"/>` : '' },
    ];
  }
  const sc = (d: string) => c.xform(d, 20, 32, c.bv(0.96, 1, 1.06), 1);
  const cap = sc('M17.6 29.4 C13.2 28.4 9.4 30.2 9.0 33.8 Q11.8 35.4 14.8 34.6 C15.0 32.6 15.8 31.0 17.8 30.6 Z');
  const lame = sc('M9.2 33.2 Q12.0 34.8 15.0 34.0 L14.8 36.4 Q11.8 37.2 9.6 35.8 Z');
  return [
    { g: 'b', id: id + 'L', d: lame, fill: s.c, sil: true, pair: true, line: s.line, lw: 0.45, layers: [[1, 'M8 35.4 L16 35.4 L16 38 L8 38 Z', s.c1]] },
    { g: 'b', id, d: cap, fill: s.c, sil: true, pair: true, line: s.line, lw: 0.5,
      layers: [[1, 'M8 33.0 Q11.8 34.6 16 33.2 L16 37 L8 37 Z', s.c1], ...(trim ? [[3, 'M8 33.8 Q11.8 35.4 16 34.0 L16 37 L8 37 Z', trim] as [number, string, string]] : [])],
      extra: rim ? `<path d="${sc('M10.6 32.6 Q11.6 30.2 15.4 29.8')}" stroke="${rim}" stroke-width="0.45" fill="none"/>` : '' },
  ];
}

/** 胴着: 打ち合わせの袖なしの上着（えりの合わせ・黒い帯）。ゆったりまっすぐ落ちる */
function coat(c: Ctx, col: number): Out {
  const s = shades(col);
  const blk = shades(0x2a2228);
  const hem = 43.2;
  const belt = c.dir === 'side' ? 'M4 38.0 L36 37.6 L36 39.5 L4 39.9 Z' : 'M4 38.2 Q20 39.0 36 38.2 L36 40.1 Q20 40.9 4 40.1 Z';
  const lapel = c.dir === 'front'
    ? `<path d="M16.0 29.4 L21.6 38.2 M24.0 29.4 L20.6 33.8" stroke="${s.line}" stroke-width="0.4" fill="none"/><path d="M16.5 29.5 L21.8 38.0" stroke="${s.c1}" stroke-width="1.2" fill="none" opacity="0.8"/>`
    : c.dir === 'side' ? `<path d="M20.4 29.4 Q23.6 33 23.2 37.8" stroke="${s.line}" stroke-width="0.4" fill="none"/>` : '';
  // ゆるみのしわ（帯の上でたるむ）
  const folds = c.dir === 'back' ? `<path d="M16.4 36.4 Q17.6 37.4 17.4 38.2 M23.6 36.4 Q22.4 37.4 22.6 38.2" stroke="${s.c1}" stroke-width="0.4" fill="none"/>`
    : c.dir === 'front' ? `<path d="M15.0 36.6 Q16.4 37.6 16.2 38.4 M25.0 36.6 Q23.6 37.6 23.8 38.4" stroke="${s.c1}" stroke-width="0.4" fill="none"/>` : '';
  const out: Out = [['body', torso(c, 'coatGi', s, { loose: 1.16, hem, flare: 0.6, boxy: true, neck: c.dir === 'front' ? 'v' : 'high' }, [[3, belt, blk.c]],
    folds + lapel + `<path d="${c.dir === 'side' ? 'M4 38.0 L36 37.6 M4 39.9 L36 39.5' : 'M4 38.2 Q20 39.0 36 38.2 M4 40.1 Q20 40.9 36 40.1'}" stroke="${blk.line}" stroke-width="0.3" fill="none"/>`)]];
  if (c.dir === 'front') out.push(['body', rawPart('giKnot', `<path d="M21.0 39.2 L20.0 43.4 L21.1 43.6 L21.8 39.6 Z M22.0 39.2 L23.6 43.0 L24.4 42.6 L22.6 39.2 Z" fill="${blk.c}" stroke="${blk.line}" stroke-width="0.3"/><rect x="20.5" y="38.4" width="2.2" height="1.8" rx="0.4" fill="${blk.c}" stroke="${blk.line}" stroke-width="0.3"/>`)]);
  return out;
}

/** レザーアーマー: 厚い革の胴・ふちの濃い革・縫い目・肩の革・腰の革の帯、後ろはX字のつりひも */
function leatherarmor(c: Ctx, col: number): Out {
  const s = shades(col);
  const dk = shades(0x4a2c1c);
  const metal = '#c8c0b0';
  const stitch = (d: string) => `<path d="${d}" stroke="${s.hi}" stroke-width="0.25" stroke-dasharray="0.45 0.35" fill="none"/>`;
  const out: Out = [];
  const hem = 41.4;
  const ex = c.dir === 'front'
    ? stitch('M14.2 33.6 Q20 35.2 25.8 33.6 M20 35.2 L20 40.2 M13.6 39.6 Q20 40.8 26.4 39.6') + `<path d="M16.8 30.2 L16.8 38.4 M23.2 30.2 L23.2 38.4" stroke="${dk.c}" stroke-width="1.0"/>${[16.8, 23.2].map((x) => `<circle cx="${x}" cy="32.2" r="0.36" fill="${metal}"/><circle cx="${x}" cy="37.2" r="0.36" fill="${metal}"/>`).join('')}`
    : c.dir === 'back' ? `<path d="M16.4 30.2 L23.4 39.6 M23.6 30.2 L16.6 39.6" stroke="${dk.c}" stroke-width="1.1"/><circle cx="20" cy="34.9" r="0.55" fill="${metal}"/>` + stitch('M13.6 39.6 Q20 40.8 26.4 39.6')
    : stitch('M19.4 30.6 Q24.4 34 23.8 40.2') + `<path d="M19.4 30.0 L19.8 38.8" stroke="${dk.c}" stroke-width="1.0"/>`;
  out.push(['body', shell(c, 'leatherChest', s, 1.16, hem, [], ex)]);
  for (const p of tassets(c, 'leatherTas', dk, 40.6, 3.4, 3)) out.push(['body', p]);
  const by = 39.6;
  const belt = c.dir === 'side'
    ? `M14.2 ${by} L25.4 ${by - 0.3} L25.5 ${by + 1.5} L14.3 ${by + 1.8} Z`
    : `M12.6 ${by} Q20 ${by + 0.8} 27.4 ${by} L27.5 ${by + 1.6} Q20 ${by + 2.4} 12.5 ${by + 1.6} Z`;
  out.push(['body', { g: 'b', id: 'leatherBelt', d: W(c, belt, by), fill: dk.c, sil: true, line: dk.line, lw: 0.45,
    extra: c.dir === 'front' ? `<rect x="19.0" y="${by + 0.1}" width="2.0" height="1.8" rx="0.25" fill="none" stroke="${metal}" stroke-width="0.4"/>` : '' }]);
  for (const p of pauldron(c, 'leatherPad', s, dk.c)) out.push(['body', p]);
  return out;
}

/** 鎧: 厚い胸の板（中央の稜線・縁の光・びょう）、首の守り、肩の殻と重ねた板、腰の草摺り。材質の色だけ変わる */
function plate(c: Ctx, col: number): Out {
  const s = shades(col);
  const rim = `rgba(255,255,255,0.6)`;
  const out: Out = [];
  const hem = 41.2;
  const rivets = (pts: [number, number][]) => pts.map(([x, y]) => `<circle cx="${f2(x)}" cy="${f2(y)}" r="0.4" fill="${s.c1}" stroke="${s.line}" stroke-width="0.12"/>`).join('');
  const ex = c.dir === 'front'
    ? `<path d="M20.5 31.6 L20.5 39.6" stroke="${rim}" stroke-width="0.5"/><path d="M20 31.4 L20 40" stroke="${s.line}" stroke-width="0.35"/>`
      + `<path d="M14.0 34.6 Q16.6 32.6 19.4 33.4 M26.0 34.6 Q23.4 32.6 20.6 33.4" stroke="${rim}" stroke-width="0.45" fill="none"/>`
      + rivets([[13.8, 39.4], [26.2, 39.4], [20, 40.4]])
    : c.dir === 'back' ? `<path d="M20 31.4 L20 40" stroke="${s.line}" stroke-width="0.35"/><path d="M14.6 32.4 Q20 31.6 25.4 32.4" stroke="${rim}" stroke-width="0.4" fill="none"/>` + rivets([[13.8, 39.4], [26.2, 39.4]])
    : `<path d="M22.2 31.4 Q25.2 34.4 24.4 39.4" stroke="${rim}" stroke-width="0.5" fill="none"/>` + rivets([[22.6, 39.6]]);
  out.push(['body', shell(c, 'plateChest', s, 1.2, hem, [], ex)]);
  for (const p of tassets(c, 'plateTas', s, 40.8, 3.0, 3, rim)) out.push(['body', p]);
  // 首の守り（首から離して、すき間を見せる）
  const gorget = c.dir === 'side' ? 'M16.4 29.6 L22.8 29.4 Q24.0 30.6 23.4 31.8 Q19.8 32.6 16.2 31.8 Q15.6 30.6 16.4 29.6 Z' : 'M14.8 29.8 Q20 31.2 25.2 29.8 Q26.2 31.2 25.2 32.4 Q20 33.8 14.8 32.4 Q13.8 31.2 14.8 29.8 Z';
  out.push(['body', { g: 'b', id: 'plateGorget', d: W(c, gorget, 30), fill: s.c, sil: true, line: s.line, lw: 0.45, layers: [[1, 'M10 31.6 Q20 33.0 30 31.6 L30 35 L10 35 Z', s.c1]],
    extra: `<path d="${W(c, c.dir === 'side' ? 'M16.8 30.4 L22.8 30.2' : 'M14.8 30.6 Q20 32.0 25.2 30.6', 30)}" stroke="${rim}" stroke-width="0.4" fill="none"/>` }]);
  for (const p of pauldron(c, 'platePad', s, undefined, rim)) out.push(['body', p]);
  return out;
}

export const ACC_WEAR: Record<string, WearArt> = {
  muffler: { layer: 7, draw: muffler },
  parasol: { layer: 7.5, draw: parasol },
  coat: { layer: 8, draw: coat },
  leatherarmor: { layer: 8, draw: leatherarmor },
  plate: { layer: 8, draw: plate },
};
