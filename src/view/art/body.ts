/**
 * 人型キャラの体（素体）と衣服。
 * - 素体: 何も身につけていない基本の体（肌だけ。人形のようになめらかで、細部は描かない）
 * - 衣服: 素体の形で切り抜いた塗り（胴・腕・脚）＋はみ出す形（スカート・襟・フリル・リボン）。
 *   部品ごとに重ね順（layer）を持つので、今後は装備した衣服をそのまま積み重ねて描ける。
 * 座標は体の座標（中心 x=20、足の裏 y≈45.6。描画時に全体を下へずらす）。
 */
import type { PawnLook } from '../../data/looks';
import { mix } from './svg';

export type View = 'front' | 'back' | 'side';

/** 主線の色（ダークブラウン〜ダークパープル） */
export const LINE = '#4a2c40';
export const LINE_W = 0.42;
const lineOf = (c: string) => mix(parseInt(c.slice(1), 16), 0x2a1830, 0.6);
const darkOf = (c: string, t = 0.28) => mix(parseInt(c.slice(1), 16), 0x140c18, t);
const lightOf = (c: string, t = 0.35) => mix(parseInt(c.slice(1), 16), 0xffffff, t);
const f2 = (n: number) => +n.toFixed(2);

/** 体の寸法（向き・性別・体つき・背丈で決まる） */
export interface BodyGeo {
  view: View;
  cx: number;
  /** 上半身を持ち上げる量（背が高いほど大きい） */
  up: number;
  neckY: number;
  shY: number;
  waistY: number;
  hipY: number;
  crotchY: number;
  kneeY: number;
  ankleY: number;
  footY: number;
  /** 肩・腰のくびれ・お尻の半分の幅 */
  sh: number;
  wa: number;
  hp: number;
  torso: string;
  arms: string[];
  legs: string[];
  /** 横向きの奥の脚（暗く描く） */
  legFar?: string;
  hands: [number, number][];
  feet: { x: number; y: number; rot: number; rx: number }[];
  fem: boolean;
}

export const BODY_CX = 20;
/** 頭のあご（体の座標） */
export const CHIN_Y = 27.2;

export function bodyGeo(l: PawnLook, view: View): BodyGeo {
  const cx = BODY_CX;
  const k = 1 + l.build * 0.07;
  const up = l.height * 0.7;
  const fem = l.fem;
  const neckY = 27.2 - up, shY = 28.6 - up, waistY = 32.2 - up, hipY = 35.4 - up, crotchY = 36.9 - up;
  const kneeY = 40.7 - up * 0.45, ankleY = 44.3, footY = 45.5;
  const sh = (fem ? 3.9 : 4.4) * k, wa = (fem ? 3.0 : 3.7) * k, hp = (fem ? 4.6 : 4.1) * k;
  const g: BodyGeo = {
    view, cx, up, neckY, shY, waistY, hipY, crotchY, kneeY, ankleY, footY, sh, wa, hp, fem,
    torso: '', arms: [], legs: [], hands: [], feet: [],
  };
  if (view === 'side') {
    const back = fem ? 3.1 : 2.6;
    g.torso = `M${cx - 0.6} ${neckY} Q${cx + 1.4} ${shY - 0.4} ${cx + 2.1} ${shY + 0.9} Q${cx + 2.5} ${shY + 2.4} ${cx + 1.9} ${waistY} Q${cx + 2.8} ${hipY - 1.4} ${cx + 2.5} ${hipY} Q${cx + 1.8} ${crotchY + 0.6} ${cx - 0.4} ${crotchY + 0.4} Q${cx - back} ${crotchY} ${cx - back} ${hipY} Q${cx - back - 0.1} ${hipY - 1.6} ${cx - 2.0} ${waistY} Q${cx - 2.5} ${shY + 1.6} ${cx - 2.0} ${shY + 0.4} Q${cx - 1.4} ${shY - 0.4} ${cx - 0.9} ${neckY} Z`;
    g.arms = [`M${cx - 1.3} ${shY + 0.4} Q${cx + 0.4} ${shY - 0.1} ${cx + 1.0} ${shY + 1.4} L${cx + 1.6} ${waistY + 2.2} Q${cx + 1.0} ${waistY + 2.8} ${cx + 0.4} ${waistY + 2.4} L${cx - 0.5} ${shY + 2.4} Z`];
    g.hands = [[cx + 1.0, waistY + 2.7]];
    const leg = (dx: number) => `M${cx + 2.0 + dx} ${hipY - 0.6} Q${cx + 1.9 + dx} ${kneeY - 1.8} ${cx + 1.4 + dx} ${kneeY} Q${cx + 1.15 + dx} ${ankleY - 1.4} ${cx + 1.1 + dx} ${ankleY} L${cx - 0.1 + dx} ${ankleY} Q${cx - 0.4 + dx} ${kneeY + 1} ${cx - 0.4 + dx} ${kneeY} Q${cx - 1.4 + dx} ${crotchY} ${cx - 2.2 + dx} ${hipY - 0.4} Z`;
    g.legs = [leg(0)];
    g.legFar = leg(-1.1);
    g.feet = [{ x: cx + 0.2, y: footY - 0.45, rot: 0, rx: 1.5 }, { x: cx + 1.3, y: footY - 0.35, rot: 0, rx: 1.5 }];
    return g;
  }
  const x = (s: number, d: number) => f2(cx + s * d);
  const half = (s: number) =>
    `Q${x(s, 1.5)} ${shY - 0.5} ${x(s, sh)} ${shY + 0.4} Q${x(s, sh + 0.2)} ${shY + 2.0} ${x(s, wa)} ${waistY} Q${x(s, hp + 0.1)} ${hipY - 1.6} ${x(s, hp)} ${hipY} Q${x(s, hp - 0.4)} ${crotchY + 0.6}`;
  g.torso = `M${x(-1, 1.1)} ${neckY} ${half(-1)} ${cx} ${crotchY + 0.3} ` +
    `Q${x(1, hp - 0.4)} ${crotchY + 0.6} ${x(1, hp)} ${hipY} Q${x(1, hp + 0.1)} ${hipY - 1.6} ${x(1, wa)} ${waistY} Q${x(1, sh + 0.2)} ${shY + 2.0} ${x(1, sh)} ${shY + 0.4} Q${x(1, 1.5)} ${shY - 0.5} ${x(1, 1.1)} ${neckY} Z`;
  for (const s of [-1, 1]) {
    // なで肩から少し外へ広がり、手首で細くなる腕
    g.arms.push(`M${x(s, sh - 0.7)} ${shY + 0.1} Q${x(s, sh + 0.9)} ${shY + 0.3} ${x(s, sh + 1.3)} ${waistY - 0.2} L${x(s, sh + 1.15)} ${waistY + 2.3} Q${x(s, sh + 0.55)} ${waistY + 2.7} ${x(s, sh + 0.2)} ${waistY + 2.2} L${x(s, sh - 0.1)} ${waistY - 0.4} Q${x(s, sh - 0.25)} ${shY + 1.6} ${x(s, sh - 0.9)} ${shY + 1.4} Z`);
    g.hands.push([x(s, sh + 0.7), waistY + 2.75]);
    // 太ももは丸く、膝から足首へ細く。膝が内側に寄った立ち方
    const kneeOut = fem ? 2.5 : 2.7, kneeIn = fem ? 0.45 : 0.7;
    g.legs.push(`M${x(s, hp - 0.5)} ${hipY - 0.6} Q${x(s, hp + (fem ? 0.15 : -0.2))} ${kneeY - 2.2} ${x(s, kneeOut)} ${kneeY} Q${x(s, kneeOut - 0.35)} ${ankleY - 1.6} ${x(s, kneeOut - 0.65)} ${ankleY} L${x(s, kneeIn + 0.3)} ${ankleY} Q${x(s, kneeIn + 0.3)} ${kneeY + 1.4} ${x(s, kneeIn)} ${kneeY} Q${x(s, 0.2)} ${crotchY + 1.0} ${cx} ${crotchY - 0.6} Z`);
    g.feet.push({ x: x(s, kneeOut - 1.1), y: footY - 0.4, rot: s * -14, rx: 1.2 });
  }
  return g;
}

/** 素体（肌だけ）。outline=false なら塗りだけ（衣服を重ねたあとに主線を引く） */
export function baseBody(g: BodyGeo, skin: string, outline = true, part: 'all' | 'lower' | 'arms' = 'all'): string {
  const sl = outline ? ` stroke="${lineOf(skin)}" stroke-width="${LINE_W}" stroke-linejoin="round"` : '';
  const farSkin = darkOf(skin, 0.12);
  let b = '';
  if (part === 'arms') {
    for (const p of g.arms) b += `<path d="${p}" fill="${skin}"${sl}/>`;
    return b;
  }
  if (g.legFar) b += `<path d="${g.legFar}" fill="${farSkin}"${sl}/>`;
  for (const p of g.legs) b += `<path d="${p}" fill="${skin}"${sl}/>`;
  for (const ft of g.feet) b += `<ellipse cx="${ft.x}" cy="${ft.y}" rx="${ft.rx}" ry="0.72" transform="rotate(${ft.rot} ${ft.x} ${ft.y})" fill="${skin}"${sl}/>`;
  b += `<rect x="${g.cx - (g.view === 'side' ? 0.9 : 1.1)}" y="${CHIN_Y - 1 - g.up}" width="2.2" height="${g.neckY - CHIN_Y + 1.6}" fill="${skin}"/>`;
  b += `<path d="${g.torso}" fill="${skin}"${sl}/>`;
  if (part === 'lower') return b;
  for (const p of g.arms) b += `<path d="${p}" fill="${skin}"${sl}/>`;
  for (const [hx, hy] of g.hands) b += `<circle cx="${hx}" cy="${hy}" r="0.92" fill="${skin}"${sl}/>`;
  return b;
}

/** 体の形の切り抜き（衣服を塗るため）。1枚のSVGの中で一度だけ置く */
export function bodyClips(g: BodyGeo): string {
  return `<clipPath id="cT"><path d="${g.torso}"/></clipPath><clipPath id="cA">${g.arms.map((p) => `<path d="${p}"/>`).join('')}</clipPath>` +
    `<clipPath id="cL">${g.legs.map((p) => `<path d="${p}"/>`).join('')}${g.legFar ? `<path d="${g.legFar}"/>` : ''}</clipPath>`;
}

/** 素体の主線だけ（衣服の塗りの上に引き直す） */
function bodyLines(g: BodyGeo, color = LINE): string {
  const s = `fill="none" stroke="${color}" stroke-width="${LINE_W}" stroke-linejoin="round" opacity="0.85"`;
  let b = '';
  if (g.legFar) b += `<path d="${g.legFar}" ${s}/>`;
  for (const p of g.legs) b += `<path d="${p}" ${s}/>`;
  b += `<path d="${g.torso}" ${s}/>`;
  return b;
}

const band = (clip: string, y1: number, y2: number, fill: string, extra = '') =>
  `<rect x="0" y="${f2(y1)}" width="40" height="${f2(Math.max(0, y2 - y1))}" fill="${fill}" clip-path="url(#${clip})"${extra}/>`;

/** レースのふち（小さな半円を並べる） */
function lace(x1: number, x2: number, y: number, color: string, r = 0.5): string {
  const n = Math.max(2, Math.round(Math.abs(x2 - x1) / (r * 2)));
  const step = (x2 - x1) / n;
  let d = `M${f2(x1)} ${f2(y)}`;
  for (let i = 0; i < n; i++) d += ` a${f2(Math.abs(step) / 2)} ${r} 0 0 ${step > 0 ? 0 : 1} ${f2(step)} 0`;
  return `<path d="${d} Z" fill="${color}" stroke="${lineOf(color)}" stroke-width="0.25"/>`;
}

function bow(x: number, y: number, color: string, s = 1): string {
  const ln = lineOf(color);
  return `<g transform="translate(${f2(x)} ${f2(y)}) scale(${s})"><path d="M0 0 L-2.2 -1.2 Q-2.6 0 -2.2 1.2 Z M0 0 L2.2 -1.2 Q2.6 0 2.2 1.2 Z" fill="${color}" stroke="${ln}" stroke-width="0.3" stroke-linejoin="round"/><path d="M-0.3 0.3 L-1.0 2.2 M0.3 0.3 L1.0 2.2" stroke="${color}" stroke-width="0.7" stroke-linecap="round"/><circle r="0.55" fill="${color}" stroke="${ln}" stroke-width="0.25"/></g>`;
}

/** スカート（向きごとの形）。hem=すその高さ、flare=広がり */
function skirt(g: BodyGeo, hem: number, flare: number): string {
  const { cx, waistY, hipY, wa, hp } = g;
  if (g.view === 'side') return `M${cx + 1.9} ${waistY} Q${cx + 3.0} ${hipY - 0.8} ${f2(cx + 3.3 + flare * 0.45)} ${hem} Q${cx - 0.4} ${hem + 1.0} ${f2(cx - 3.8 - flare * 0.65)} ${hem} Q${cx - 3.5} ${hipY - 1.0} ${cx - 2.1} ${waistY} Z`;
  return `M${f2(cx - wa - 0.1)} ${waistY} Q${f2(cx - hp - flare * 0.7)} ${hipY - 0.6} ${f2(cx - hp - flare)} ${hem} Q${cx} ${hem + 1.1} ${f2(cx + hp + flare)} ${hem} Q${f2(cx + hp + flare * 0.7)} ${hipY - 0.6} ${f2(cx + wa + 0.1)} ${waistY} Z`;
}

function skirtEdges(g: BodyGeo, hem: number, flare: number): [number, number] {
  if (g.view === 'side') return [g.cx - 3.8 - flare * 0.65, g.cx + 3.3 + flare * 0.45];
  return [g.cx - g.hp - flare, g.cx + g.hp + flare];
}

// =====================================================================
// 衣服の部品
// =====================================================================

/** 衣服の部品。layer の小さい順に重ねる（肌着 < 靴下 < 靴 < 下衣 < 上衣 < 外套 < 飾り） */
export interface Apparel {
  key: string;
  layer: number;
  /** 主の色・差し色 */
  color: string;
  accent: string;
}

interface ApparelArt {
  /** 体の形で切り抜いて塗る部分 */
  fill?(g: BodyGeo, a: Apparel): string;
  /** 腕を切り抜いて塗る部分（袖） */
  arm?(g: BodyGeo, a: Apparel): string;
  /** 主線を引いたあとに重ねる、はみ出す部分（スカート・すそ）。腕より下 */
  over?(g: BodyGeo, a: Apparel): string;
  /** 腕より上に重ねる飾り（肩のふくらみ・袖口・襟・ケープ） */
  top?(g: BodyGeo, a: Apparel): string;
}

const WHITE = '#f8f4f0';

const APPAREL_ART: Record<string, ApparelArt> = {
  /** ニーソックス（膝の上まで。上のふちにレースと小さなリボン） */
  kneesocks: {
    fill: (g, a) => band('cL', g.kneeY - 1.5, g.footY + 1, a.color),
    over: (g, a) => {
      if (g.view === 'side') return `<path d="M${g.cx - 0.6} ${g.kneeY - 1.5} h2.6" stroke="${a.accent}" stroke-width="0.5"/>`;
      const [l, r] = [g.cx - 2.9, g.cx + 2.9];
      return `<path d="M${f2(l)} ${f2(g.kneeY - 1.5)} h2.6 M${f2(r - 2.6)} ${f2(g.kneeY - 1.5)} h2.6" stroke="${a.accent}" stroke-width="0.5"/>` + (g.view === 'front' ? bow(l + 0.3, g.kneeY - 1.4, a.accent, 0.35) + bow(r - 0.3, g.kneeY - 1.4, a.accent, 0.35) : '');
    },
  },
  /** 短いソックス */
  socks: { fill: (g, a) => band('cL', g.ankleY - 1.6, g.footY + 1, a.color) },
  /** ストラップのついた靴 */
  shoes: {
    over: (g, a) => g.feet.map((ft, i) => {
      const far = g.view === 'side' && i === 0;
      const c = far ? darkOf(a.color, 0.2) : a.color;
      return `<ellipse cx="${ft.x}" cy="${ft.y + 0.05}" rx="${ft.rx + 0.15}" ry="0.82" transform="rotate(${ft.rot} ${ft.x} ${ft.y})" fill="${c}" stroke="${lineOf(c)}" stroke-width="0.3"/>` +
        `<ellipse cx="${ft.x - 0.3}" cy="${ft.y - 0.25}" rx="0.45" ry="0.2" fill="#ffffff" opacity="0.35"/>` +
        (g.view !== 'back' ? `<path d="M${f2(ft.x - 0.7)} ${f2(ft.y - 0.6)} h1.4" stroke="${a.accent}" stroke-width="0.3"/>` : '');
    }).join(''),
  },
  /** ブーツ */
  boots: {
    fill: (g, a) => band('cL', g.ankleY - 2.4, g.footY + 1, a.color),
    over: (g, a) => APPAREL_ART.shoes.over!(g, { ...a, accent: lightOf(a.color, 0.25) }),
  },
  /** 長ズボン */
  pants: { fill: (g, a) => band('cL', g.hipY - 3, g.ankleY - 0.4, a.color) + band('cT', g.waistY + 0.6, g.crotchY + 2, a.color) },
  /** 半ズボン */
  shorts: { fill: (g, a) => band('cL', g.hipY - 3, g.kneeY - 0.6, a.color) + band('cT', g.waistY + 0.6, g.crotchY + 2, a.color) },
  /** ブラウス（白い上衣。パフスリーブとレースの袖口） */
  blouse: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 1.6, a.color),
    top: (g, a) => sleeves(g, a.color, true, a.color),
  },
  /** シャツ（男性） */
  shirt: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 1.9, a.color),
    top: (g) => g.hands.map(([hx, hy]) => `<path d="M${f2(hx - 0.9)} ${f2(hy - 0.9)} h1.8" stroke="${LINE}" stroke-width="0.25" opacity="0.6"/>`).join(''),
  },
  /** ゴシックドレス: 胴は主の色、編み上げ、ふんわりスカートにレースのペチコート、パフスリーブ */
  gothicDress: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 1.6, a.color),
    top: (g, a) => sleeves(g, a.color, true, a.accent) + collar(g, WHITE, a.accent),
    over: (g, a) => {
      const hem = g.kneeY - 0.6, fl = 1.7;
      const [l, r] = skirtEdges(g, hem, fl);
      let b = lace(l + 0.2, r - 0.2, hem + 0.75, WHITE, 0.45);
      b += `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      b += `<path d="M${f2(l + 0.4)} ${f2(hem - 0.3)} Q${g.cx} ${f2(hem + 0.75)} ${f2(r - 0.4)} ${f2(hem - 0.3)}" stroke="${a.accent}" stroke-width="0.45" fill="none"/>`;
      if (g.view !== 'side') b += `<path d="M${g.cx - 1.6} ${g.waistY + 0.6} Q${g.cx - 1.2} ${g.hipY + 1} ${f2(l + 1.4)} ${hem - 0.2} M${g.cx + 1.6} ${g.waistY + 0.6} Q${g.cx + 1.2} ${g.hipY + 1} ${f2(r - 1.4)} ${hem - 0.2}" stroke="${darkOf(a.color, 0.35)}" stroke-width="0.35" fill="none" opacity="0.8"/>`;
      if (g.view === 'front') {
        // 編み上げのコルセット
        b += `<path d="M${g.cx - 1.4} ${g.shY + 1.6} L${g.cx - 1.1} ${g.waistY + 0.4} L${g.cx + 1.1} ${g.waistY + 0.4} L${g.cx + 1.4} ${g.shY + 1.6} Z" fill="${darkOf(a.color, 0.3)}"/>`;
        for (let i = 0; i < 3; i++) {
          const y = g.shY + 2.2 + i * 1.0;
          b += `<path d="M${g.cx - 0.8} ${f2(y)} L${g.cx + 0.8} ${f2(y + 0.6)} M${g.cx + 0.8} ${f2(y)} L${g.cx - 0.8} ${f2(y + 0.6)}" stroke="${a.accent}" stroke-width="0.25"/>`;
        }
      }
      if (g.view === 'back') b += bow(g.cx, g.waistY + 0.2, a.accent, 0.9);
      return b;
    },
  },
  /** ロリィタ: パステルのブラウスに暗い色のジャンパースカート、白いエプロンふうのレース */
  jumperSkirt: {
    fill: (g, a) => band('cT', g.shY + 2.2, g.hipY + 2, a.color),
    over: (g, a) => {
      const hem = g.kneeY - 0.4, fl = 2.2;
      const [l, r] = skirtEdges(g, hem, fl);
      let b = lace(l + 0.1, r - 0.1, hem + 0.8, WHITE, 0.5) + lace(l + 0.4, r - 0.4, hem + 0.15, a.accent, 0.4);
      b += `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      // 肩ひも
      if (g.view !== 'side') b += `<path d="M${f2(g.cx - g.sh + 1.4)} ${g.shY + 0.2} L${g.cx - 1.6} ${g.shY + 2.4} M${f2(g.cx + g.sh - 1.4)} ${g.shY + 0.2} L${g.cx + 1.6} ${g.shY + 2.4}" stroke="${a.color}" stroke-width="0.7"/>`;
      // すそのライン2本
      b += `<path d="M${f2(l + 0.5)} ${f2(hem - 0.8)} Q${g.cx} ${f2(hem + 0.2)} ${f2(r - 0.5)} ${f2(hem - 0.8)}" stroke="${a.accent}" stroke-width="0.35" fill="none"/>`;
      if (g.view === 'front') b += bow(g.cx, g.waistY - 0.2, a.accent, 0.6);
      if (g.view === 'back') b += bow(g.cx, g.waistY + 0.1, a.accent, 1.0);
      return b;
    },
  },
  /** 魔女風: 暗い色のワンピースと、肩をおおう短いケープ */
  witchDress: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.2, a.color),
    top: (g, a) => cape(g, darkOf(a.color, 0.4), a.accent),
    over: (g, a) => {
      const hem = g.kneeY - 0.2, fl = 1.2;
      const [l, r] = skirtEdges(g, hem, fl);
      let b = lace(l + 0.3, r - 0.3, hem + 0.7, darkOf(a.color, 0.45), 0.45);
      b += `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      b += `<path d="M${f2(l + 0.4)} ${f2(hem - 0.2)} Q${g.cx} ${f2(hem + 0.8)} ${f2(r - 0.4)} ${f2(hem - 0.2)}" stroke="${a.accent}" stroke-width="0.4" fill="none"/>`;
      return b;
    },
  },
  /** ベスト（男性。シャツの上） */
  vest: {
    fill: (g, a) => band('cT', g.shY - 0.2, g.hipY + 0.4, a.color),
    over: (g, a) => {
      let b = '';
      if (g.view === 'front') {
        b += `<path d="M${g.cx - 1.3} ${g.neckY + 0.4} L${g.cx} ${g.shY + 3.0} L${g.cx + 1.3} ${g.neckY + 0.4} Z" fill="${WHITE}"/>`;
        b += `<path d="M${g.cx} ${g.shY + 3.0} V${g.hipY}" stroke="${darkOf(a.color, 0.4)}" stroke-width="0.3"/>`;
        for (let i = 0; i < 3; i++) b += `<circle cx="${g.cx + 0.45}" cy="${f2(g.shY + 3.6 + i * 1.2)}" r="0.28" fill="${a.accent}"/>`;
        b += bow(g.cx, g.neckY + 0.6, a.accent, 0.4);
      }
      return b;
    },
  },
  /** コート（男性。すそが広がる上着） */
  coat: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.2, a.color),
    top: (g, a) => sleeves(g, a.color, false, a.accent),
    over: (g, a) => {
      const hem = g.kneeY - 1.2;
      let b = `<path d="${skirt(g, hem, 0.6)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      if (g.view === 'front') {
        b += `<path d="M${g.cx} ${g.waistY} V${hem + 0.5}" stroke="${darkOf(a.color, 0.4)}" stroke-width="0.35"/>`;
        for (let i = 0; i < 3; i++) b += `<circle cx="${g.cx + 0.6}" cy="${f2(g.shY + 1.8 + i * 1.3)}" r="0.3" fill="${a.accent}"/>`;
        b += `<path d="M${g.cx - 1.6} ${g.neckY + 0.2} L${g.cx} ${g.shY + 1.6} L${g.cx + 1.6} ${g.neckY + 0.2}" fill="none" stroke="${a.accent}" stroke-width="0.55"/>`;
        b += `<path d="M${g.cx - g.wa - 0.2} ${g.waistY + 0.2} H${g.cx + g.wa + 0.2}" stroke="${darkOf(a.color, 0.45)}" stroke-width="0.7"/>`;
      } else if (g.view === 'back') {
        b += `<path d="M${g.cx} ${g.hipY - 0.5} V${hem + 0.5}" stroke="${darkOf(a.color, 0.4)}" stroke-width="0.35"/>`;
      }
      return b;
    },
  },
  /** 襟とリボン（単体の飾り） */
  collarBow: { top: (g, a) => collar(g, WHITE, a.accent) },
};

/** パフスリーブ（肩のふくらみ）と袖口 */
function sleeves(g: BodyGeo, color: string, puff: boolean, cuff?: string): string {
  const ln = lineOf(color);
  let b = '';
  const shoulders: [number, number][] = g.view === 'side' ? [[g.cx + 0.2, g.shY + 1.0]] : [[g.cx - g.sh - 0.2, g.shY + 1.0], [g.cx + g.sh + 0.2, g.shY + 1.0]];
  if (puff) for (const [x, y] of shoulders) b += `<ellipse cx="${f2(x)}" cy="${f2(y)}" rx="1.45" ry="1.25" fill="${color}" stroke="${ln}" stroke-width="0.35"/><path d="M${f2(x - 0.9)} ${f2(y + 0.2)} q0.9 0.5 1.8 0" stroke="${lightOf(color, 0.3)}" stroke-width="0.3" fill="none"/>`;
  if (cuff) for (const [hx, hy] of g.hands) b += lace(hx - 1.1, hx + 1.1, hy - 0.8, WHITE, 0.35);
  return b;
}

function collar(g: BodyGeo, color: string, ribbon: string): string {
  const ln = lineOf(color);
  if (g.view === 'back') return `<path d="M${g.cx - 2.4} ${g.neckY + 0.3} Q${g.cx} ${g.neckY + 1.8} ${g.cx + 2.4} ${g.neckY + 0.3} Q${g.cx} ${g.neckY - 0.6} ${g.cx - 2.4} ${g.neckY + 0.3} Z" fill="${color}" stroke="${ln}" stroke-width="0.3"/>`;
  if (g.view === 'side') return `<path d="M${g.cx - 1.4} ${g.neckY + 0.2} Q${g.cx + 1.2} ${g.neckY + 1.8} ${g.cx + 2.0} ${g.neckY + 0.6} Q${g.cx + 0.4} ${g.neckY - 0.4} ${g.cx - 1.4} ${g.neckY + 0.2} Z" fill="${color}" stroke="${ln}" stroke-width="0.3"/>` + bow(g.cx + 1.6, g.neckY + 1.0, ribbon, 0.45);
  // 丸襟（左右ふたつ）
  const lobe = (s: number) => `<path d="M${g.cx} ${g.neckY + 0.2} Q${g.cx + s * 1.0} ${g.neckY - 0.4} ${g.cx + s * 2.6} ${g.neckY + 0.5} Q${g.cx + s * 2.6} ${g.neckY + 2.0} ${g.cx + s * 0.4} ${g.neckY + 1.6} Z" fill="${color}" stroke="${ln}" stroke-width="0.3"/>`;
  return lobe(-1) + lobe(1) + bow(g.cx, g.neckY + 1.4, ribbon, 0.6);
}

function cape(g: BodyGeo, color: string, trim: string): string {
  const ln = lineOf(color);
  const y2 = g.waistY - 0.4;
  if (g.view === 'side') return `<path d="M${g.cx - 1.2} ${g.neckY} Q${g.cx + 2.6} ${g.neckY} ${g.cx + 2.6} ${y2} Q${g.cx - 0.4} ${y2 + 1.2} ${g.cx - 3.0} ${y2} Q${g.cx - 2.6} ${g.neckY + 0.6} ${g.cx - 1.2} ${g.neckY} Z" fill="${color}" stroke="${ln}" stroke-width="${LINE_W}"/>` + `<path d="M${g.cx - 3.0} ${y2} Q${g.cx - 0.4} ${y2 + 1.2} ${g.cx + 2.6} ${y2}" stroke="${trim}" stroke-width="0.45" fill="none"/>`;
  const w = g.sh + 1.4;
  let b = `<path d="M${g.cx - 1.4} ${g.neckY} Q${f2(g.cx - w)} ${g.neckY + 0.4} ${f2(g.cx - w)} ${y2} Q${g.cx} ${y2 + 1.4} ${f2(g.cx + w)} ${y2} Q${f2(g.cx + w)} ${g.neckY + 0.4} ${g.cx + 1.4} ${g.neckY} Z" fill="${color}" stroke="${ln}" stroke-width="${LINE_W}"/>`;
  b += `<path d="M${f2(g.cx - w)} ${y2} Q${g.cx} ${y2 + 1.4} ${f2(g.cx + w)} ${y2}" stroke="${trim}" stroke-width="0.5" fill="none"/>`;
  if (g.view === 'front') b += `<path d="M${g.cx} ${g.neckY + 0.4} V${y2 + 0.6}" stroke="${ln}" stroke-width="0.3"/>` + bow(g.cx, g.neckY + 0.9, trim, 0.55);
  return b;
}

/** ふだん着の組み合わせ（look.outfit から）。color=主の色（暗め）、accent=差し色（パステル） */
export function outfitApparel(style: string, color: string, accent: string): Apparel[] {
  const A = (key: string, layer: number, c = color, ac = accent): Apparel => ({ key, layer, color: c, accent: ac });
  const sock = '#2a2430', shoe = '#3a2834';
  switch (style) {
    case 'lolita': return [A('kneesocks', 1, WHITE, accent), A('shoes', 2, shoe), A('blouse', 4, accent), A('jumperSkirt', 5), A('collarBow', 7, WHITE, color)];
    case 'witch': return [A('kneesocks', 1, sock), A('shoes', 2, shoe), A('witchDress', 5)];
    case 'vest': return [A('socks', 1, sock), A('shoes', 2, shoe), A('shorts', 3), A('shirt', 4, WHITE), A('vest', 5, darkOf(color, 0.15))];
    case 'coat': return [A('boots', 2, shoe), A('pants', 3, darkOf(color, 0.25)), A('shirt', 4, WHITE), A('coat', 6)];
    default: return [A('kneesocks', 1, sock), A('shoes', 2, shoe), A('gothicDress', 5)];
  }
}

/** 素体の上に衣服を重ねる */
export function dressedBody(g: BodyGeo, skin: string, apparel: Apparel[]): string {
  if (!apparel.length) return baseBody(g, skin);
  const list = [...apparel].sort((a, b) => a.layer - b.layer);
  const art = (a: Apparel) => APPAREL_ART[a.key];
  // 脚・胴 → 衣服の塗り → 主線 → スカート → 腕と袖 → 手 → 肩・襟・ケープ
  let b = baseBody(g, skin, false, 'lower');
  for (const a of list) b += art(a)?.fill?.(g, a) ?? '';
  b += bodyLines(g);
  for (const a of list) b += art(a)?.over?.(g, a) ?? '';
  b += baseBody(g, skin, false, 'arms');
  for (const a of list) b += art(a)?.arm?.(g, a) ?? '';
  const ls = `fill="none" stroke="${LINE}" stroke-width="${LINE_W}" stroke-linejoin="round" opacity="0.85"`;
  for (const p of g.arms) b += `<path d="${p}" ${ls}/>`;
  for (const [hx, hy] of g.hands) b += `<circle cx="${hx}" cy="${hy}" r="0.92" fill="${skin}" stroke="${lineOf(skin)}" stroke-width="${LINE_W}"/>`;
  for (const a of list) b += art(a)?.top?.(g, a) ?? '';
  return b;
}
