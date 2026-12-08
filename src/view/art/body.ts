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
  /** 主の色・差し色（accent2 は柄など3つめの色） */
  color: string;
  accent: string;
  accent2?: string;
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

  // ---------------- 下着 ----------------
  /** トランクス */
  briefs: { fill: (g, a) => band('cT', g.hipY - 1.0, g.crotchY + 2, a.color) + band('cL', g.hipY - 1, g.hipY + 1.6, a.color) },
  /** ショーツ */
  panties: {
    fill: (g, a) => band('cT', g.hipY - 0.3, g.crotchY + 2, a.color),
    over: (g, a) => (g.view === 'front' ? bow(g.cx, g.hipY - 0.1, a.accent, 0.3) : ''),
  },
  /** キャミソール */
  cami: {
    fill: (g, a) => band('cT', g.shY + 0.9, g.waistY + 0.8, a.color),
    over: (g, a) => straps(g, a.color) + (g.view === 'front' ? lace(g.cx - g.wa - 0.2, g.cx + g.wa + 0.2, g.waistY + 0.9, a.color, 0.3) : ''),
  },
  /** ビキニ（上） */
  bikiniTop: {
    fill: (g, a) => band('cT', g.shY + 1.5, g.shY + 3.4, a.color),
    over: (g, a) => straps(g, a.color) + (g.view === 'front' ? bow(g.cx, g.shY + 2.4, a.accent, 0.32) : g.view === 'back' ? bow(g.cx, g.shY + 2.4, a.color, 0.4) : ''),
  },
  /** ビキニ（下）: 腰の横にひものリボン */
  bikiniBottom: {
    fill: (g, a) => band('cT', g.hipY, g.crotchY + 2, a.color),
    over: (g, a) => (g.view === 'side' ? bow(g.cx + 1.6, g.hipY + 0.3, a.color, 0.35) : bow(g.cx - g.hp + 0.2, g.hipY + 0.3, a.color, 0.3) + bow(g.cx + g.hp - 0.2, g.hipY + 0.3, a.color, 0.3)),
  },
  /** 海パン（ひざ上丈、横にライン） */
  swimTrunks: {
    fill: (g, a) => band('cT', g.hipY - 1, g.crotchY + 2, a.color) + band('cL', g.hipY - 1, g.kneeY - 2.4, a.color),
    over: (g, a) => (g.view === 'front' ? [-1, 1].map((s) => `<path d="M${f2(g.cx + s * (g.hp - 0.1))} ${f2(g.hipY - 0.6)} L${f2(g.cx + s * (g.hp - 0.6))} ${f2(g.kneeY - 2.5)}" stroke="${a.accent}" stroke-width="0.5"/>`).join('') : ''),
  },
  /** ランジェリー: 暗い色にレースのふち */
  lingerieTop: {
    fill: (g, a) => band('cT', g.shY + 1.2, g.waistY - 0.2, a.color),
    over: (g, a) => straps(g, a.color) + (g.view !== 'side' ? lace(g.cx - g.wa - 0.6, g.cx + g.wa + 0.6, g.waistY - 0.1, a.accent, 0.3) + lace(g.cx - g.sh + 0.8, g.cx + g.sh - 0.8, g.shY + 1.0, a.accent, 0.25) : ''),
  },
  lingerieBottom: {
    fill: (g, a) => band('cT', g.hipY - 0.2, g.crotchY + 2, a.color),
    over: (g, a) => (g.view !== 'side' ? lace(g.cx - g.hp + 0.2, g.cx + g.hp - 0.2, g.hipY - 0.1, a.accent, 0.25) : ''),
  },

  // ---------------- 上 ----------------
  /** ワイシャツ: シャツに尖った襟とネクタイ */
  wshirt: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 1.9, a.color),
    over: (g, a) => (g.view === 'front' ? `<path d="M${g.cx - 0.5} ${g.neckY + 0.8} L${g.cx + 0.5} ${g.neckY + 0.8} L${g.cx + 0.8} ${g.waistY + 0.6} L${g.cx} ${g.waistY + 1.4} L${g.cx - 0.8} ${g.waistY + 0.6} Z" fill="${a.accent}" stroke="${lineOf(a.accent)}" stroke-width="0.25"/>` : ''),
    top: (g, a) => pointCollar(g, a.color) + cuffLines(g),
  },
  /** チュニック: 七分袖、腰にベルト、すそが少し広がる */
  tunic: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2.4, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 0.8, a.color),
    over: (g, a) => {
      let b = `<path d="${skirt(g, g.hipY + 2.8, 0.5)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      b += band('cT', g.waistY - 0.3, g.waistY + 0.7, '#6a4a2a');
      if (g.view === 'front') b += `<rect x="${g.cx - 0.6}" y="${g.waistY - 0.4}" width="1.2" height="1.2" fill="none" stroke="#d8b860" stroke-width="0.3"/><path d="M${g.cx - 1.2} ${g.neckY + 0.2} L${g.cx} ${g.shY + 1.4} L${g.cx + 1.2} ${g.neckY + 0.2}" fill="none" stroke="${lineOf(a.color)}" stroke-width="0.35"/>`;
      return b;
    },
  },
  /** パーカー: 長袖、前ポケット、ひも、背中のフード */
  hoodie: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 0.6, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.4, a.color),
    over: (g, a) => {
      let b = band('cT', g.hipY - 0.3, g.hipY + 0.6, darkOf(a.color, 0.15));
      if (g.view === 'front') {
        b += `<path d="M${g.cx - 2.4} ${g.waistY + 2.6} L${g.cx - 1.6} ${g.waistY + 0.8} H${g.cx + 1.6} L${g.cx + 2.4} ${g.waistY + 2.6} Z" fill="${darkOf(a.color, 0.08)}" stroke="${lineOf(a.color)}" stroke-width="0.3"/>`;
        b += `<path d="M${g.cx - 0.7} ${g.neckY + 0.8} V${g.shY + 2.6} M${g.cx + 0.7} ${g.neckY + 0.8} V${g.shY + 2.4}" stroke="${WHITE}" stroke-width="0.3"/>`;
      }
      return b;
    },
    top: (g, a) => hood(g, a.color) + g.hands.map(([hx, hy]) => `<path d="M${f2(hx - 1.0)} ${f2(hy - 1.0)} h2.0" stroke="${darkOf(a.color, 0.25)}" stroke-width="0.55"/>`).join(''),
  },
  /** セーター: 長袖のニット。縄編みの模様とリブ */
  sweater: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 0.8, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.3, a.color),
    over: (g, a) => {
      const d = darkOf(a.color, 0.2);
      let b = band('cT', g.hipY - 0.4, g.hipY + 0.8, d);
      if (g.view !== 'side') for (const dx of [-1.6, 0, 1.6]) b += `<path d="M${f2(g.cx + dx)} ${f2(g.shY + 1)} q0.6 0.6 0 1.2 q-0.6 0.6 0 1.2 q0.6 0.6 0 1.2 q-0.6 0.6 0 1.2" stroke="${d}" stroke-width="0.4" fill="none"/>`;
      return b;
    },
    top: (g, a) => {
      const d = darkOf(a.color, 0.2);
      let b = g.view === 'side' ? `<path d="M${g.cx - 1.4} ${g.neckY - 0.2} h2.6" stroke="${d}" stroke-width="1.2" stroke-linecap="round"/>` : `<path d="M${g.cx - 1.8} ${g.neckY - 0.1} Q${g.cx} ${g.neckY + 1.0} ${g.cx + 1.8} ${g.neckY - 0.1}" stroke="${d}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
      b += g.hands.map(([hx, hy]) => `<path d="M${f2(hx - 1.0)} ${f2(hy - 1.0)} h2.0" stroke="${d}" stroke-width="0.6"/>`).join('');
      return b;
    },
  },
  /** ダッフルコート: ひざ丈、トグル、フード */
  duffle: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.4, a.color),
    top: (g, a) => hood(g, a.color) + g.hands.map(([hx, hy]) => `<path d="M${f2(hx - 1.0)} ${f2(hy - 1.0)} h2.0" stroke="${darkOf(a.color, 0.3)}" stroke-width="0.7"/>`).join(''),
    over: (g, a) => {
      const hem = g.kneeY - 0.3;
      let b = `<path d="${skirt(g, hem, 0.9)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      if (g.view === 'front') {
        b += `<path d="M${g.cx} ${g.neckY + 0.6} V${hem + 0.5}" stroke="${darkOf(a.color, 0.35)}" stroke-width="0.35"/>`;
        for (let i = 0; i < 3; i++) b += `<rect x="${g.cx - 0.9}" y="${f2(g.shY + 1.4 + i * 1.6)}" width="1.8" height="0.55" rx="0.27" fill="#f4ecd8" stroke="${darkOf(a.color, 0.4)}" stroke-width="0.2"/>`;
      }
      return b;
    },
  },

  // ---------------- 下 ----------------
  /** スカート（ひざ丈のフレア） */
  skirt: {
    fill: (g, a) => band('cT', g.waistY + 0.4, g.hipY + 1, a.color),
    over: (g, a) => {
      const hem = g.kneeY - 0.6;
      const [l, r] = skirtEdges(g, hem, 1.4);
      return `<path d="${skirt(g, hem, 1.4)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/><path d="M${f2(l + 0.4)} ${f2(hem - 0.5)} Q${g.cx} ${f2(hem + 0.5)} ${f2(r - 0.4)} ${f2(hem - 0.5)}" stroke="${a.accent}" stroke-width="0.4" fill="none"/>` +
        (g.view === 'front' ? `<path d="M${g.cx - 1.4} ${g.hipY} L${g.cx - 2.0} ${hem - 0.3} M${g.cx + 1.4} ${g.hipY} L${g.cx + 2.0} ${hem - 0.3}" stroke="${darkOf(a.color, 0.3)}" stroke-width="0.3"/>` : '');
    },
  },
  /** 短パン（太もも丈） */
  hotpants: { fill: (g, a) => band('cL', g.hipY - 3, g.hipY + 1.9, a.color) + band('cT', g.waistY + 0.6, g.crotchY + 2, a.color) },
  /** 袴: すその広いひだのあるズボン */
  hakama: {
    fill: (g, a) => band('cT', g.waistY - 0.2, g.crotchY + 2, a.color),
    over: (g, a) => {
      const hem = g.ankleY - 0.2;
      let b = `<path d="${skirt(g, hem, 1.6)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      const d = darkOf(a.color, 0.3);
      if (g.view !== 'side') {
        for (const dx of [-2.6, -1.2, 1.2, 2.6]) b += `<path d="M${f2(g.cx + dx * 0.6)} ${f2(g.waistY + 0.4)} L${f2(g.cx + dx * 1.3)} ${f2(hem - 0.2)}" stroke="${d}" stroke-width="0.3"/>`;
        b += `<path d="M${g.cx} ${g.crotchY} V${hem + 0.5}" stroke="${d}" stroke-width="0.4"/>`;
      }
      b += band('cT', g.waistY - 0.3, g.waistY + 0.5, lightOf(a.color, 0.4));
      return b;
    },
  },

  // ---------------- 上下 ----------------
  /** ワンピース: 半袖、ひざ丈のスカート、腰のリボン */
  onepiece: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.shY + 2.4, a.color),
    top: (g, a) => sleeves(g, a.color, true) + (g.view === 'front' ? `<path d="M${g.cx - 1.6} ${g.neckY + 0.1} Q${g.cx} ${g.neckY + 1.6} ${g.cx + 1.6} ${g.neckY + 0.1}" stroke="${WHITE}" stroke-width="0.5" fill="none"/>` : ''),
    over: (g, a) => {
      const hem = g.kneeY - 0.2, fl = 1.8;
      const [l, r] = skirtEdges(g, hem, fl);
      let b = lace(l + 0.2, r - 0.2, hem + 0.7, WHITE, 0.4);
      b += `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      b += band('cT', g.waistY - 0.4, g.waistY + 0.6, a.accent);
      if (g.view === 'front') b += bow(g.cx + 1.6, g.waistY + 0.1, a.accent, 0.5);
      if (g.view === 'back') b += bow(g.cx, g.waistY + 0.1, a.accent, 0.9);
      return b;
    },
  },
  /** だぼだぼTシャツ（ワンピースのように着る。太ももまで） */
  bigtee: {
    fill: (g, a) => band('cT', g.neckY - 1, g.crotchY + 3, a.color) + band('cL', g.hipY - 3, g.hipY + 3.2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY - 0.4, a.color),
    over: (g, a) => {
      const hem = g.hipY + 3.4;
      let b = g.view === 'side'
        ? `<path d="M${g.cx - 2.4} ${g.waistY} L${g.cx - 3.0} ${f2(hem)} Q${g.cx} ${f2(hem + 0.6)} ${g.cx + 3.0} ${f2(hem)} L${g.cx + 2.4} ${g.waistY} Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`
        : `<path d="M${f2(g.cx - g.wa - 0.6)} ${g.waistY} L${f2(g.cx - g.hp - 0.9)} ${f2(hem)} Q${g.cx} ${f2(hem + 0.6)} ${f2(g.cx + g.hp + 0.9)} ${f2(hem)} L${f2(g.cx + g.wa + 0.6)} ${g.waistY} Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      if (g.view === 'front') b += `<circle cx="${g.cx}" cy="${g.shY + 2.4}" r="1.3" fill="${a.accent}" opacity="0.85"/><path d="M${g.cx - 0.7} ${g.shY + 2.0} q0.7 1.2 1.4 0" stroke="${WHITE}" stroke-width="0.35" fill="none"/>`;
      return b;
    },
    top: (g) => (g.view === 'side' ? '' : `<path d="M${g.cx - 1.8} ${g.neckY - 0.2} Q${g.cx} ${g.neckY + 1.2} ${g.cx + 1.8} ${g.neckY - 0.2}" stroke="${LINE}" stroke-width="0.3" fill="none" opacity="0.6"/>`),
  },
  /** 燕尾服の上着（執事・黒い上着、白い前身ごろ、背中にしっぽ） */
  tailcoat: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 0.4, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.2, a.color),
    over: (g, a) => {
      let b = '';
      if (g.view === 'front') {
        b += `<path d="M${g.cx - 1.6} ${g.neckY + 0.2} L${g.cx - 1.2} ${g.waistY + 0.6} L${g.cx + 1.2} ${g.waistY + 0.6} L${g.cx + 1.6} ${g.neckY + 0.2} Z" fill="${WHITE}"/>`;
        b += `<path d="M${g.cx - 1.6} ${g.neckY + 0.2} L${g.cx - 0.4} ${g.shY + 2.6} M${g.cx + 1.6} ${g.neckY + 0.2} L${g.cx + 0.4} ${g.shY + 2.6}" stroke="${lightOf(a.color, 0.25)}" stroke-width="0.4"/>`;
        b += bow(g.cx, g.neckY + 0.7, a.accent, 0.38);
        for (let i = 0; i < 2; i++) b += `<circle cx="${g.cx}" cy="${f2(g.shY + 3.4 + i * 1.2)}" r="0.22" fill="${LINE}"/>`;
      } else if (g.view === 'back') {
        b += `<path d="M${g.cx - 2.4} ${g.waistY} L${g.cx - 2.2} ${g.kneeY - 0.8} L${g.cx - 0.2} ${g.kneeY - 1.6} L${g.cx - 0.3} ${g.waistY} Z M${g.cx + 2.4} ${g.waistY} L${g.cx + 2.2} ${g.kneeY - 0.8} L${g.cx + 0.2} ${g.kneeY - 1.6} L${g.cx + 0.3} ${g.waistY} Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      } else {
        b += `<path d="M${g.cx - 1.6} ${g.waistY} L${g.cx - 3.6} ${g.kneeY - 0.8} L${g.cx - 2.0} ${g.kneeY - 1.4} L${g.cx + 0.2} ${g.waistY + 0.6} Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      }
      return b;
    },
    top: (g) => cuffLines(g),
  },
  /** タキシードの上着（すそは腰まで、襟は光沢） */
  tuxJacket: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 1.4, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.2, a.color),
    over: (g, a) => {
      if (g.view !== 'front') return '';
      let b = `<path d="M${g.cx - 1.6} ${g.neckY + 0.2} L${g.cx} ${g.waistY + 0.2} L${g.cx + 1.6} ${g.neckY + 0.2} Z" fill="${WHITE}"/>`;
      b += `<path d="M${g.cx - 1.6} ${g.neckY + 0.2} L${g.cx - 0.1} ${g.waistY + 0.2} L${g.cx - 1.4} ${g.shY + 2.4} Z M${g.cx + 1.6} ${g.neckY + 0.2} L${g.cx + 0.1} ${g.waistY + 0.2} L${g.cx + 1.4} ${g.shY + 2.4} Z" fill="${lightOf(a.color, 0.18)}"/>`;
      b += bow(g.cx, g.neckY + 0.7, LINE, 0.38);
      b += `<circle cx="${g.cx}" cy="${g.waistY + 0.8}" r="0.25" fill="${lightOf(a.color, 0.3)}"/>`;
      return b;
    },
    top: (g) => cuffLines(g),
  },
  /** 白い手袋 */
  gloves: { top: (g, a) => g.hands.map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="1.0" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="0.3"/>`).join('') },
  /** メイド服: 黒いワンピース、白い襟と袖口 */
  maidDress: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 1.8, a.color),
    top: (g, a) => sleeves(g, a.color, true, WHITE) + collar(g, WHITE, a.accent),
    over: (g, a) => {
      const hem = g.kneeY - 0.3, fl = 2.0;
      const [l, r] = skirtEdges(g, hem, fl);
      return lace(l + 0.2, r - 0.2, hem + 0.8, WHITE, 0.45) + `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
    },
  },
  /** エプロン（白。胸当てと、背中の大きなリボン） */
  apron: {
    over: (g, a) => {
      if (g.view === 'back') return `<path d="M${f2(g.cx - g.wa - 0.2)} ${g.waistY + 0.2} H${f2(g.cx + g.wa + 0.2)}" stroke="${a.color}" stroke-width="0.8"/>` + bow(g.cx, g.waistY + 0.2, a.color, 1.2);
      const hem = g.kneeY - 1.2;
      const ln = lineOf('#d8d4dc');
      if (g.view === 'side') return `<path d="M${g.cx + 1.6} ${g.waistY} Q${g.cx + 3.4} ${g.hipY} ${g.cx + 3.4} ${hem} L${g.cx + 0.8} ${hem} L${g.cx + 0.4} ${g.waistY} Z" fill="${a.color}" stroke="${ln}" stroke-width="0.3"/>`;
      let b = `<path d="M${g.cx - 2.6} ${g.waistY} Q${g.cx - 3.6} ${g.hipY} ${g.cx - 3.8} ${hem} Q${g.cx} ${hem + 0.8} ${g.cx + 3.8} ${hem} Q${g.cx + 3.6} ${g.hipY} ${g.cx + 2.6} ${g.waistY} Z" fill="${a.color}" stroke="${ln}" stroke-width="0.3"/>`;
      b += lace(g.cx - 3.8, g.cx + 3.8, hem + 0.3, a.color, 0.4);
      b += `<path d="M${g.cx - 1.8} ${g.shY + 1.4} H${g.cx + 1.8} L${g.cx + 2.2} ${g.waistY} H${g.cx - 2.2} Z" fill="${a.color}" stroke="${ln}" stroke-width="0.3"/>`;
      b += `<path d="M${f2(g.cx - g.wa - 0.2)} ${g.waistY + 0.2} H${f2(g.cx + g.wa + 0.2)}" stroke="${a.color}" stroke-width="0.7"/>`;
      return b;
    },
  },
  /** 着物（上半身。浴衣・振袖・紋付）。accent=帯の色。color2 は柄 */
  kimono: {
    fill: (g, a) => band('cT', g.neckY - 1, g.crotchY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.2, a.color),
    top: (g, a) => kimonoSleeves(g, a.color, 2.6) + kimonoCollar(g, a),
    over: (g, a) => band('cT', g.waistY - 1.1, g.waistY + 1.2, a.accent) + (g.view === 'back' ? `<rect x="${g.cx - 2.2}" y="${g.waistY - 1.6}" width="4.4" height="3.2" rx="0.8" fill="${a.accent}" stroke="${lineOf(a.accent)}" stroke-width="0.3"/>` : ''),
  },
  /** 振袖: 長い袖、背中に大きなお太鼓結び */
  furisode: {
    fill: (g, a) => band('cT', g.neckY - 1, g.crotchY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.2, a.color),
    top: (g, a) => kimonoSleeves(g, a.color, 6.2) + kimonoCollar(g, a),
    over: (g, a) => band('cT', g.waistY - 1.2, g.waistY + 1.3, a.accent) + (g.view === 'back' ? bow(g.cx, g.waistY, a.accent, 1.5) : g.view === 'front' ? `<path d="M${g.cx - 2.4} ${g.waistY} h4.8" stroke="${WHITE}" stroke-width="0.35"/>` : ''),
  },
  /** 着物のすそ（くるぶしまでのまっすぐな形）。柄の点 */
  kimonoSkirt: {
    fill: (g, a) => band('cL', g.hipY - 3, g.ankleY - 0.4, a.color),
    over: (g, a) => {
      const hem = g.ankleY - 0.4;
      let b = `<path d="${skirt(g, hem, -0.6)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      if (g.view === 'front') b += `<path d="M${g.cx - 1.4} ${g.waistY + 1.2} L${g.cx + 1.6} ${hem + 0.4}" stroke="${lineOf(a.color)}" stroke-width="0.35"/>`;
      if (g.view !== 'back') for (const [dx, dy] of [[-2.2, 2.5], [1.6, 4.4], [-1.0, 6.6], [2.4, 7.8], [-2.6, 8.8]]) b += `<circle cx="${f2(g.cx + dx)}" cy="${f2(g.hipY + dy - 2)}" r="0.45" fill="${a.accent2 ?? lightOf(a.color, 0.55)}"/>`;
      return b;
    },
  },
  /** ウェディングドレス: 肩を出した白いドレス、床までのスカート */
  weddingDress: {
    fill: (g, a) => band('cT', g.shY + 0.8, g.hipY + 2, a.color),
    top: (g) => g.hands.map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="1.0" fill="${WHITE}" stroke="#c8c4cc" stroke-width="0.3"/>`).join(''),
    over: (g, a) => {
      const hem = g.footY + 0.2, fl = 3.2;
      const [l, r] = skirtEdges(g, hem, fl);
      let b = `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="#c8c4cc" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      b += lace(l + 0.4, r - 0.4, hem - 0.3, a.color, 0.45);
      b += `<path d="${skirt(g, g.kneeY, 1.6)}" fill="${a.color}" stroke="#d8d4dc" stroke-width="0.3"/>`;
      if (g.view !== 'side') b += lace(g.cx - g.sh + 0.6, g.cx + g.sh - 0.6, g.shY + 0.8, a.color, 0.3);
      if (g.view === 'front') b += `<circle cx="${g.cx}" cy="${g.waistY}" r="0.6" fill="${a.accent}"/>`;
      if (g.view === 'back') b += bow(g.cx, g.waistY + 0.2, a.color, 1.2);
      return b;
    },
  },
  /** 聖夜の服: 赤に白いふわ毛のふち、黒いベルト（男性はすそ短め＋ズボン） */
  santa: {
    fill: (g, a) => band('cT', g.neckY - 1, g.hipY + 2, a.color),
    arm: (g, a) => band('cA', g.shY - 2, g.waistY + 2.0, a.color),
    top: (g) => {
      let b = g.hands.map(([hx, hy]) => `<path d="M${f2(hx - 1.1)} ${f2(hy - 1.0)} h2.2" stroke="${WHITE}" stroke-width="0.9" stroke-linecap="round"/>`).join('');
      b += g.view === 'side' ? `<path d="M${g.cx - 1.4} ${g.neckY} h2.8" stroke="${WHITE}" stroke-width="1.3" stroke-linecap="round"/>` : `<path d="M${g.cx - 2.0} ${g.neckY} Q${g.cx} ${g.neckY + 1.2} ${g.cx + 2.0} ${g.neckY}" stroke="${WHITE}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
      return b;
    },
    over: (g, a) => {
      const hem = g.fem ? g.kneeY - 0.6 : g.hipY + 2.6, fl = g.fem ? 1.6 : 0.6;
      const [l, r] = skirtEdges(g, hem, fl);
      let b = `<path d="${skirt(g, hem, fl)}" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="${LINE_W}" stroke-linejoin="round"/>`;
      b += `<path d="M${f2(l + 0.2)} ${f2(hem - 0.1)} Q${g.cx} ${f2(hem + 1.0)} ${f2(r - 0.2)} ${f2(hem - 0.1)}" stroke="${WHITE}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
      b += band('cT', g.waistY - 0.4, g.waistY + 0.7, '#2a2228');
      if (g.view === 'front') b += `<rect x="${g.cx - 0.7}" y="${g.waistY - 0.5}" width="1.4" height="1.3" fill="none" stroke="#f0c850" stroke-width="0.35"/><path d="M${g.cx} ${g.neckY + 1} V${g.waistY - 0.6}" stroke="${WHITE}" stroke-width="0.8"/>`;
      return b;
    },
  },

  // ---------------- 装飾品 ----------------
  /** マフラー（首に巻いて、片方のはしを垂らす） */
  muffler: {
    top: (g, a) => {
      const d = darkOf(a.color, 0.25);
      const s = `stroke="${lineOf(a.color)}" stroke-width="0.3"`;
      if (g.view === 'side') return `<path d="M${g.cx - 1.6} ${g.neckY - 0.6} h3.4 v1.8 h-3.4 Z" fill="${a.color}" ${s}/><path d="M${g.cx - 1.4} ${g.neckY + 0.8} L${g.cx - 2.6} ${g.waistY + 0.6} h1.6 L${g.cx} ${g.neckY + 1} Z" fill="${a.color}" ${s}/>`;
      let b = `<rect x="${g.cx - 2.8}" y="${g.neckY - 0.7}" width="5.6" height="2.0" rx="1.0" fill="${a.color}" ${s}/>`;
      const tx = g.view === 'front' ? g.cx + 1.0 : g.cx - 2.0;
      b += `<path d="M${tx} ${g.neckY + 0.8} L${tx + 0.2} ${g.waistY + 0.8} h1.6 L${tx + 1.5} ${g.neckY + 0.6} Z" fill="${a.color}" ${s}/>`;
      b += `<path d="M${tx + 0.15} ${g.shY + 1.6} h1.6 M${tx + 0.2} ${g.shY + 2.8} h1.6" stroke="${d}" stroke-width="0.45"/>`;
      b += `<path d="M${tx + 0.3} ${g.waistY + 0.8} v0.6 M${tx + 0.9} ${g.waistY + 0.8} v0.6 M${tx + 1.5} ${g.waistY + 0.8} v0.6" stroke="${a.color}" stroke-width="0.3"/>`;
      return b;
    },
  },
  /** 日傘（手に持って肩にかける） */
  parasol: {
    top: (g, a) => {
      const [hx, hy] = g.hands[g.hands.length - 1];
      const tx = hx + (g.view === 'side' ? -3.0 : 2.6), ty = 12.4;
      const ln = lineOf(a.color);
      let b = `<path d="M${hx} ${hy} L${f2(tx)} ${ty}" stroke="#8a6a4a" stroke-width="0.45"/>`;
      b += `<path d="M${f2(tx - 7.2)} ${ty + 2.4} Q${f2(tx - 6.2)} ${ty - 4.2} ${f2(tx)} ${ty - 4.6} Q${f2(tx + 6.2)} ${ty - 4.2} ${f2(tx + 7.2)} ${ty + 2.4} Q${f2(tx + 5.4)} ${ty + 1.4} ${f2(tx + 3.6)} ${ty + 2.4} Q${f2(tx + 1.8)} ${ty + 1.4} ${f2(tx)} ${ty + 2.4} Q${f2(tx - 1.8)} ${ty + 1.4} ${f2(tx - 3.6)} ${ty + 2.4} Q${f2(tx - 5.4)} ${ty + 1.4} ${f2(tx - 7.2)} ${ty + 2.4} Z" fill="${a.color}" stroke="${ln}" stroke-width="0.35" stroke-linejoin="round"/>`;
      b += `<path d="M${f2(tx)} ${ty - 4.6} L${f2(tx - 3.6)} ${ty + 2.4} M${f2(tx)} ${ty - 4.6} L${f2(tx + 3.6)} ${ty + 2.4}" stroke="${ln}" stroke-width="0.25" opacity="0.6"/>`;
      b += lace(tx - 7.2, tx + 7.2, ty + 2.5, a.accent, 0.35);
      b += `<circle cx="${f2(tx)}" cy="${ty - 4.9}" r="0.4" fill="${a.accent}"/>`;
      return b;
    },
  },

  // ---------------- 防具（徴兵中だけ） ----------------
  /** ふわ毛の胴着 */
  furVest: {
    fill: (g, a) => band('cT', g.shY - 0.4, g.hipY + 0.6, a.color),
    over: (g, a) => (g.view !== 'side' ? fluff(g.cx - g.wa - 0.8, g.cx + g.wa + 0.8, g.hipY + 0.6, a.color) : '') + (g.view === 'front' ? `<path d="M${g.cx} ${g.neckY + 0.6} V${g.hipY + 0.4}" stroke="${lineOf(a.color)}" stroke-width="0.3"/><circle cx="${g.cx + 0.5}" cy="${g.shY + 2.2}" r="0.3" fill="#a8722a"/><circle cx="${g.cx + 0.5}" cy="${g.waistY + 0.6}" r="0.3" fill="#a8722a"/>` : ''),
    top: (g, a) => (g.view !== 'side' ? fluff(g.cx - g.sh, g.cx + g.sh, g.neckY + 0.5, a.color) : ''),
  },
  /** 木の鎧: 板の胸当てと肩当て */
  woodPlate: {
    fill: (g, a) => band('cT', g.shY + 0.2, g.hipY + 0.2, a.color),
    over: (g, a) => {
      const d = darkOf(a.color, 0.3);
      let b = '';
      for (let i = 1; i < 4; i++) b += band('cT', g.shY + 0.2 + i * 1.7, g.shY + 0.5 + i * 1.7, d);
      b += band('cT', g.waistY + 0.6, g.waistY + 1.5, '#5a3a20');
      return b;
    },
    top: (g, a) => pauldrons(g, a.color),
  },
  /** レザーアーマー: 革の胴当て（縫い目）とベルト、小さな肩当て */
  leatherArmor: {
    fill: (g, a) => band('cT', g.shY - 0.2, g.hipY + 0.4, a.color),
    over: (g, a) => {
      const d = darkOf(a.color, 0.35);
      let b = band('cT', g.waistY + 0.5, g.waistY + 1.3, '#3a2418');
      if (g.view === 'front') {
        b += `<path d="M${g.cx - 1.6} ${g.shY + 0.8} V${g.waistY + 0.3} M${g.cx + 1.6} ${g.shY + 0.8} V${g.waistY + 0.3}" stroke="${d}" stroke-width="0.3" stroke-dasharray="0.5 0.4"/>`;
        b += `<rect x="${g.cx - 0.5}" y="${g.waistY + 0.55}" width="1" height="0.7" fill="#c8a040"/>`;
      }
      return b;
    },
    top: (g, a) => pauldrons(g, a.color),
  },
  /** 鉄の鎧: 金属の胸当て、肩当て、鋲 */
  ironPlate: {
    fill: (g, a) => band('cT', g.neckY - 0.4, g.hipY + 1.2, a.color),
    arm: (g, a) => band('cA', g.waistY - 0.6, g.waistY + 2.2, darkOf(a.color, 0.1)),
    over: (g, a) => {
      let b = band('cT', g.waistY + 0.4, g.waistY + 0.9, darkOf(a.color, 0.35)) + band('cT', g.hipY - 0.6, g.hipY - 0.1, darkOf(a.color, 0.35));
      if (g.view === 'front') {
        b += `<path d="M${g.cx - 2.2} ${g.shY + 1.0} Q${g.cx} ${g.shY + 0.2} ${g.cx + 2.2} ${g.shY + 1.0}" stroke="${lightOf(a.color, 0.5)}" stroke-width="0.5" fill="none"/>`;
        b += `<path d="M${g.cx} ${g.shY + 0.6} V${g.waistY + 0.2}" stroke="${darkOf(a.color, 0.25)}" stroke-width="0.35"/>`;
        for (const dx of [-2.2, 2.2]) b += `<circle cx="${g.cx + dx}" cy="${g.waistY + 0.65}" r="0.25" fill="${lightOf(a.color, 0.5)}"/>`;
      }
      return b;
    },
    top: (g, a) => pauldrons(g, a.color, true),
  },
};

/** キャミソールなどの肩ひも */
function straps(g: BodyGeo, color: string): string {
  if (g.view === 'side') return `<path d="M${g.cx + 0.2} ${g.shY - 0.3} L${g.cx + 0.8} ${g.shY + 1.8}" stroke="${color}" stroke-width="0.4"/>`;
  return `<path d="M${f2(g.cx - g.sh + 1.6)} ${g.shY - 0.3} L${f2(g.cx - g.sh + 1.9)} ${g.shY + 1.8} M${f2(g.cx + g.sh - 1.6)} ${g.shY - 0.3} L${f2(g.cx + g.sh - 1.9)} ${g.shY + 1.8}" stroke="${color}" stroke-width="0.4"/>`;
}

/** 袖口の線 */
function cuffLines(g: BodyGeo): string {
  return g.hands.map(([hx, hy]) => `<path d="M${f2(hx - 0.9)} ${f2(hy - 0.9)} h1.8" stroke="${LINE}" stroke-width="0.25" opacity="0.6"/>`).join('');
}

/** ワイシャツの尖った襟 */
function pointCollar(g: BodyGeo, color: string): string {
  const s = `fill="${color}" stroke="${lineOf(color)}" stroke-width="0.3" stroke-linejoin="round"`;
  if (g.view === 'back') return `<path d="M${g.cx - 2.0} ${g.neckY + 0.2} Q${g.cx} ${g.neckY + 1.2} ${g.cx + 2.0} ${g.neckY + 0.2} L${g.cx + 1.8} ${g.neckY - 0.6} Q${g.cx} ${g.neckY + 0.2} ${g.cx - 1.8} ${g.neckY - 0.6} Z" ${s}/>`;
  if (g.view === 'side') return `<path d="M${g.cx - 0.8} ${g.neckY - 0.4} L${g.cx + 1.6} ${g.neckY + 1.4} L${g.cx + 1.0} ${g.neckY - 0.2} Z" ${s}/>`;
  return `<path d="M${g.cx} ${g.neckY + 1.0} L${g.cx - 1.9} ${g.neckY + 1.6} L${g.cx - 1.6} ${g.neckY - 0.4} Z M${g.cx} ${g.neckY + 1.0} L${g.cx + 1.9} ${g.neckY + 1.6} L${g.cx + 1.6} ${g.neckY - 0.4} Z" ${s}/>`;
}

/** 背中のフード（前からは首のまわりに少し見える） */
function hood(g: BodyGeo, color: string): string {
  const s = `fill="${darkOf(color, 0.08)}" stroke="${lineOf(color)}" stroke-width="0.35" stroke-linejoin="round"`;
  if (g.view === 'back') return `<path d="M${g.cx - 3.2} ${g.neckY + 0.2} Q${g.cx - 3.4} ${g.shY + 3.6} ${g.cx} ${g.shY + 4.4} Q${g.cx + 3.4} ${g.shY + 3.6} ${g.cx + 3.2} ${g.neckY + 0.2} Q${g.cx} ${g.neckY + 1.2} ${g.cx - 3.2} ${g.neckY + 0.2} Z" ${s}/>`;
  if (g.view === 'side') return `<path d="M${g.cx - 0.8} ${g.neckY - 0.2} Q${g.cx - 3.8} ${g.neckY} ${g.cx - 3.0} ${g.shY + 3.2} Q${g.cx - 1.6} ${g.shY + 2.6} ${g.cx - 0.6} ${g.shY + 0.8} Z" ${s}/>`;
  return `<path d="M${g.cx - 2.8} ${g.neckY + 0.4} Q${g.cx - 2.6} ${g.neckY - 0.8} ${g.cx - 1.4} ${g.neckY - 0.4} L${g.cx} ${g.neckY + 1.2} L${g.cx + 1.4} ${g.neckY - 0.4} Q${g.cx + 2.6} ${g.neckY - 0.8} ${g.cx + 2.8} ${g.neckY + 0.4} Q${g.cx} ${g.neckY + 2.4} ${g.cx - 2.8} ${g.neckY + 0.4} Z" ${s}/>`;
}

/** 着物の袂（腕の下に垂れる広い袖）。len=垂れる長さ */
function kimonoSleeves(g: BodyGeo, color: string, len: number): string {
  const s = `fill="${color}" stroke="${lineOf(color)}" stroke-width="${LINE_W}" stroke-linejoin="round"`;
  if (g.view === 'side') {
    const [hx, hy] = g.hands[0];
    return `<path d="M${g.cx - 0.8} ${g.shY + 0.4} L${f2(hx + 0.6)} ${f2(hy - 1.2)} L${f2(hx - 0.2)} ${f2(hy - 1.6 + len)} Q${f2(hx - 2.4)} ${f2(hy - 1.4 + len)} ${f2(hx - 2.6)} ${f2(hy - 2.6 + len)} L${g.cx - 1.8} ${g.shY + 1.8} Z" ${s}/>`;
  }
  return g.hands.map(([hx, hy]) => {
    const o = hx > g.cx ? 1 : -1;
    const x0 = hx - o * 1.2, x1 = hx + o * 1.1;
    return `<path d="M${f2(g.cx + o * (g.sh - 0.4))} ${g.shY} L${f2(x1)} ${f2(g.shY + 1.4)} L${f2(x1)} ${f2(hy - 1.6 + len)} Q${f2((x0 + x1) / 2)} ${f2(hy - 0.8 + len)} ${f2(x0)} ${f2(hy - 1.6 + len)} L${f2(x0)} ${f2(hy - 1.0)} Z" ${s}/>`;
  }).join('');
}

/** 着物の衿（前で重ねる。内側は白） */
function kimonoCollar(g: BodyGeo, a: Apparel): string {
  if (g.view === 'back') return `<path d="M${g.cx - 1.6} ${g.neckY - 0.4} Q${g.cx} ${g.neckY + 0.6} ${g.cx + 1.6} ${g.neckY - 0.4}" stroke="${WHITE}" stroke-width="0.6" fill="none"/>`;
  if (g.view === 'side') return `<path d="M${g.cx - 0.6} ${g.neckY - 0.4} L${g.cx + 1.8} ${g.shY + 2.4}" stroke="${WHITE}" stroke-width="0.6"/>`;
  return `<path d="M${g.cx - 1.5} ${g.neckY - 0.4} L${g.cx + 0.9} ${g.shY + 3.0} M${g.cx + 1.5} ${g.neckY - 0.4} L${g.cx - 0.1} ${g.shY + 1.8}" stroke="${WHITE}" stroke-width="0.7"/>` +
    `<path d="M${g.cx - 2.1} ${g.neckY - 0.1} L${g.cx + 1.2} ${g.shY + 3.6} M${g.cx + 2.1} ${g.neckY - 0.1} L${g.cx + 0.2} ${g.shY + 2.2}" stroke="${darkOf(a.color, 0.3)}" stroke-width="0.35"/>`;
}

/** ふわふわのふち */
function fluff(x1: number, x2: number, y: number, color: string): string {
  let b = '';
  const n = Math.max(3, Math.round((x2 - x1) / 1.1));
  for (let i = 0; i <= n; i++) b += `<circle cx="${f2(x1 + ((x2 - x1) * i) / n)}" cy="${f2(y + (i % 2) * 0.2)}" r="0.75" fill="${color}" stroke="${lineOf(color)}" stroke-width="0.2"/>`;
  return b;
}

/** 肩当て */
function pauldrons(g: BodyGeo, color: string, metal = false): string {
  const ln = lineOf(color);
  const at: [number, number][] = g.view === 'side' ? [[g.cx + 0.2, g.shY + 0.9]] : [[g.cx - g.sh - 0.2, g.shY + 0.9], [g.cx + g.sh + 0.2, g.shY + 0.9]];
  return at.map(([x, y]) => `<ellipse cx="${f2(x)}" cy="${f2(y)}" rx="1.8" ry="1.35" fill="${color}" stroke="${ln}" stroke-width="0.35"/>` + (metal ? `<path d="M${f2(x - 1.0)} ${f2(y - 0.4)} q1.0 -0.6 2.0 0" stroke="${lightOf(color, 0.5)}" stroke-width="0.35" fill="none"/>` : `<path d="M${f2(x - 1.4)} ${f2(y + 0.3)} h2.8" stroke="${darkOf(color, 0.3)}" stroke-width="0.3"/>`)).join('');
}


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

// =====================================================================
// 頭にのせるもの（頭の座標: 幅32・中心 x=16、髪のてっぺん y≈9）
// behind: 体より奥（ヴェールなど） / back: 耳より奥（帽子の山。耳が穴から出る） / front: 髪より手前（つば・飾り）
// =====================================================================
type HeadPart = 'behind' | 'back' | 'front';
type HeadArt = Partial<Record<HeadPart, (v: View, a: Apparel) => string>>;
const sx = (v: View) => (v === 'side' ? 0.8 : 0);

/** かぶる深さ（頭の座標で下げる量） */
const HEAD_DY: Record<string, number> = { strawhat: 2.4, knitcap: 1.6, beret: 1.6, witchhat: 2.2, flowercrown: 0.8, headdress: 0.6, veil: 0.6 };

const HEAD_ART: Record<string, HeadArt> = {
  strawhat: {
    back: (v, a) => {
      const x = 16 + sx(v), ln = lineOf(a.color);
      return `<path d="M${x - 5.6} 10.2 Q${x - 5.4} 3.8 ${x} 3.6 Q${x + 5.4} 3.8 ${x + 5.6} 10.2 Z" fill="${a.color}" stroke="${ln}" stroke-width="0.4"/>` +
        `<path d="M${x - 5.5} 8.0 Q${x} 7.0 ${x + 5.5} 8.0 L${x + 5.6} 9.6 Q${x} 8.6 ${x - 5.6} 9.6 Z" fill="${a.accent}"/>` +
        `<path d="M${x - 3} 5.2 q3 -1 6 0" stroke="${lightOf(a.color, 0.4)}" stroke-width="0.4" fill="none"/>`;
    },
    front: (v, a) => {
      const x = 16 + sx(v);
      return `<path d="M${x - 11.2} 10.8 Q${x} 6.6 ${x + 11.2} 10.8 Q${x} 13.6 ${x - 11.2} 10.8 Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="0.4"/>` +
        `<path d="M${x - 8} 11.2 Q${x} 9.0 ${x + 8} 11.2" stroke="${darkOf(a.color, 0.18)}" stroke-width="0.35" fill="none"/>`;
    },
  },
  knitcap: {
    back: (v, a) => {
      const x = 16 + sx(v), d = darkOf(a.color, 0.18);
      let b = `<path d="M${x - 7.4} 12.2 Q${x - 7.6} 4.0 ${x} 3.8 Q${x + 7.6} 4.0 ${x + 7.4} 12.2 Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="0.4"/>`;
      for (const dx of [-4, -1.4, 1.4, 4]) b += `<path d="M${x + dx} 5.0 Q${x + dx * 1.15} 8 ${x + dx * 1.2} 11" stroke="${d}" stroke-width="0.35" fill="none"/>`;
      b += `<circle cx="${x}" cy="3.4" r="2.0" fill="${lightOf(a.color, 0.55)}" stroke="${lineOf(a.color)}" stroke-width="0.35"/>`;
      return b;
    },
    front: (v, a) => {
      const x = 16 + sx(v), d = darkOf(a.color, 0.15);
      let b = `<path d="M${x - 7.8} 10.2 Q${x} 7.6 ${x + 7.8} 10.2 L${x + 7.9} 12.6 Q${x} 10.2 ${x - 7.9} 12.6 Z" fill="${d}" stroke="${lineOf(a.color)}" stroke-width="0.4"/>`;
      for (let i = -6; i <= 6; i += 1.5) b += `<path d="M${x + i} ${f2(9.4 + Math.abs(i) * 0.11)} v1.9" stroke="${darkOf(a.color, 0.3)}" stroke-width="0.3"/>`;
      return b;
    },
  },
  beret: {
    back: (v, a) => {
      const x = 15.4 + sx(v);
      return `<ellipse cx="${x}" cy="7.6" rx="8.4" ry="3.6" transform="rotate(-10 ${x} 7.6)" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="0.4"/><path d="M${x + 0.6} 4.2 l0.4 -1.4" stroke="${a.color}" stroke-width="0.8" stroke-linecap="round"/><path d="M${x - 5} 6.6 q4 -2.4 8 -1.8" stroke="${lightOf(a.color, 0.3)}" stroke-width="0.45" fill="none"/>`;
    },
  },
  flowercrown: {
    front: (v, a) => {
      const x0 = 16 + sx(v);
      const cols = ['#f6a0c0', '#ffffff', '#f8d860', '#c8a0f0', a.accent];
      let b = `<path d="M${x0 - 7.6} 11.4 Q${x0} 7.6 ${x0 + 7.6} 11.4" stroke="#5aa05a" stroke-width="0.6" fill="none"/>`;
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, x = x0 - 7.6 + 15.2 * t, y = 11.4 - 3.8 * 4 * t * (1 - t) * 0.5 - 0.2;
        if (i % 2) b += `<ellipse cx="${f2(x)}" cy="${f2(y + 0.4)}" rx="0.9" ry="0.45" fill="#6ab05a" transform="rotate(${f2(-30 + 60 * t)} ${f2(x)} ${f2(y + 0.4)})"/>`;
        const c = cols[i % cols.length];
        b += `<circle cx="${f2(x)}" cy="${f2(y)}" r="1.05" fill="${c}" stroke="${lineOf(c)}" stroke-width="0.25"/><circle cx="${f2(x)}" cy="${f2(y)}" r="0.35" fill="#f8c040"/>`;
      }
      return b;
    },
  },
  witchhat: {
    back: (v, a) => {
      const x = 16 + sx(v);
      return `<path d="M${x - 6} 10.0 Q${x - 3.2} 4.4 ${x - 0.6} -1.6 Q${x + 1.2} -4.6 ${x + 4.6} -3.6 Q${x + 2.0} -2.6 ${x + 1.8} 0.2 Q${x + 3.4} 5 ${x + 6} 10.0 Z" fill="${a.color}" stroke="${lineOf(a.color)}" stroke-width="0.4" stroke-linejoin="round"/>` +
        `<path d="M${x - 5.2} 8.2 Q${x} 7.0 ${x + 5.2} 8.2 L${x + 5.6} 9.8 Q${x} 8.6 ${x - 5.6} 9.8 Z" fill="${a.accent}"/><path d="M${x - 0.6} 7.8 l0.6 -0.9 l0.6 0.9 l-0.6 0.9 Z" fill="#f8d860"/>`;
    },
    front: (v, a) => {
      const x = 16 + sx(v);
      return `<path d="M${x - 12} 10.6 Q${x} 6.8 ${x + 12} 10.6 Q${x + 4} 12.6 ${x} 12.2 Q${x - 4} 12.6 ${x - 12} 10.6 Z" fill="${darkOf(a.color, 0.1)}" stroke="${lineOf(a.color)}" stroke-width="0.4"/>`;
    },
  },
  veil: {
    behind: (v, a) => {
      const x = 16 + (v === 'side' ? -2 : 0);
      return `<path d="M${x - 6.4} 9.6 Q${x - 11.6} 20 ${x - 10.4} 34 Q${x} 36 ${x + 10.4} 34 Q${x + 11.6} 20 ${x + 6.4} 9.6 Z" fill="${a.color}" opacity="${v === 'back' ? 0.35 : 0.55}" stroke="#d8d4e0" stroke-width="0.35"/>` +
        `<path d="M${x - 7} 20 Q${x - 8} 28 ${x - 7.4} 34 M${x + 7} 20 Q${x + 8} 28 ${x + 7.4} 34" stroke="#ffffff" stroke-width="0.4" fill="none" opacity="0.7"/>`;
    },
    front: (v, a) => {
      const x = 16 + sx(v);
      let b = `<path d="M${x - 5.8} 10.6 Q${x} 7.4 ${x + 5.8} 10.6" stroke="#d8d4e0" stroke-width="0.7" fill="none"/>`;
      for (const dx of [-3.6, 0, 3.6]) b += `<circle cx="${x + dx}" cy="${f2(9.0 + Math.abs(dx) * 0.18)}" r="0.95" fill="${a.color}" stroke="#c8c4d0" stroke-width="0.25"/><circle cx="${x + dx}" cy="${f2(9.0 + Math.abs(dx) * 0.18)}" r="0.35" fill="${a.accent}"/>`;
      return b;
    },
  },
  headdress: {
    front: (v, a) => {
      const x = 16 + sx(v);
      let b = `<path d="M${x - 7.0} 11.6 Q${x} 6.8 ${x + 7.0} 11.6 L${x + 6.6} 12.6 Q${x} 8.2 ${x - 6.6} 12.6 Z" fill="${a.color}" stroke="#c8c4d0" stroke-width="0.3"/>`;
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, px = x - 7 + 14 * t, py = 11.6 - 4.8 * 4 * t * (1 - t) * 0.5 - 0.5;
        b += `<circle cx="${f2(px)}" cy="${f2(py)}" r="0.7" fill="${a.color}" stroke="#c8c4d0" stroke-width="0.2"/>`;
      }
      if (v !== 'back') b += bow(x - 6.6, 12.4, a.accent, 0.35) + (v === 'front' ? bow(x + 6.6, 12.4, a.accent, 0.35) : '');
      return b;
    },
  },
};

/** 頭にのせるものの絵（頭の座標） */
export function headwear(apparel: Apparel[] | undefined, view: View, part: HeadPart): string {
  if (!apparel) return '';
  let b = '';
  for (const a of apparel) {
    const d = HEAD_ART[a.key]?.[part]?.(view, a);
    if (!d) continue;
    const dy = part === 'behind' ? 0 : HEAD_DY[a.key] ?? 0;
    b += dy ? `<g transform="translate(0 ${dy})">${d}</g>` : d;
  }
  return b;
}
