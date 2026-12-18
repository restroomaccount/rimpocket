import { APPAREL } from '../../data/apparel';
import { MEALS, usesMeat } from '../../data/foods';
import { STUFF_BY_KEY, STUFF_GROUP_BY_KEY } from '../../data/stuff';
import { RUG_SIZES } from '../../data/things';
/**
 * SVGで描くゲーム素材。すべてコードで生成する（外部画像なし）。
 * 座標は 1タイル = 32 の viewBox。テクスチャ化するときに2倍で書き出す。
 */

/** 素材生成用の小さな乱数（決定的） */
export function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export function mix(a: number, b: number, t: number): string {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return hex((ch(16) << 16) | (ch(8) << 8) | ch(0));
}
const f = (n: number) => +n.toFixed(2);

export function svg(w: number, h: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

// =====================================================================
// 地形タイル
// =====================================================================
export const TERRAIN_VARIANTS = 4;

export function terrainSvg(key: string, v: number): string {
  const r = rand(1000 + v * 97 + key.length * 13 + key.charCodeAt(0) * 7);
  let b = '';
  const rect = (c: string) => `<rect width="32" height="32" fill="${c}"/>`;
  const dots = (n: number, col: string, rmin: number, rmax: number, op = 1) => {
    let s = '';
    for (let i = 0; i < n; i++) s += `<circle cx="${f(r() * 32)}" cy="${f(r() * 32)}" r="${f(rmin + r() * (rmax - rmin))}" fill="${col}" opacity="${op}"/>`;
    return s;
  };
  switch (key) {
    case 'grass': {
      b += rect(mix(0x6fa255, 0x7aae5c, r() * 0.6));
      b += dots(5, '#86b866', 2, 4.5, 0.35) + dots(4, '#5c8f46', 1.5, 3.5, 0.35);
      for (let i = 0; i < 9; i++) {
        const x = r() * 30 + 1, y = r() * 28 + 3, h = 2 + r() * 2.5, lean = (r() - 0.5) * 2;
        b += `<path d="M${f(x)} ${f(y)} q${f(lean)} ${f(-h / 2)} ${f(lean * 1.5)} ${f(-h)}" stroke="${r() < 0.5 ? '#4f8a3c' : '#8cc46a'}" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
      }
      break;
    }
    case 'soil': {
      b += rect(mix(0x7f6a45, 0x86704a, r()));
      b += dots(7, '#6a5636', 1, 2.6, 0.6) + dots(8, '#9a8458', 0.5, 1.2, 0.7);
      break;
    }
    case 'forest': {
      b += rect(mix(0x3f7a3c, 0x447f40, r()));
      b += dots(6, '#356a32', 2, 5, 0.5);
      for (let i = 0; i < 4; i++) {
        const x = r() * 30, y = r() * 30, a = r() * 180;
        b += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="1.6" ry="0.8" transform="rotate(${f(a)} ${f(x)} ${f(y)})" fill="${r() < 0.5 ? '#6b8a3a' : '#2e5e2c'}" opacity="0.8"/>`;
      }
      break;
    }
    case 'sand': {
      b += rect(mix(0xd8c690, 0xdccb98, r()));
      for (let i = 0; i < 3; i++) {
        const y = 5 + i * 10 + r() * 4, x = r() * 10;
        b += `<path d="M${f(x)} ${f(y)} q6 -2 12 0 t12 0" stroke="#c4b07a" stroke-width="0.8" fill="none" opacity="0.7"/>`;
      }
      b += dots(6, '#b8a46e', 0.4, 0.9, 0.8);
      break;
    }
    case 'water': {
      b += rect(mix(0x3b6fa8, 0x3a6aa2, r()));
      for (let i = 0; i < 3; i++) {
        const x = r() * 24, y = 4 + r() * 26;
        b += `<path d="M${f(x)} ${f(y)} q2 -1.6 4 0 t4 0" stroke="#7fb0e0" stroke-width="0.9" fill="none" opacity="0.6" stroke-linecap="round"/>`;
      }
      break;
    }
    case 'shallow': {
      b += rect(mix(0x5a8fc0, 0x6096c4, r()));
      b += dots(4, '#c9c08a', 1.5, 3, 0.25);
      for (let i = 0; i < 2; i++) {
        const x = r() * 24, y = 4 + r() * 26;
        b += `<path d="M${f(x)} ${f(y)} q2 -1.4 4 0" stroke="#bfe0ff" stroke-width="0.8" fill="none" opacity="0.7" stroke-linecap="round"/>`;
      }
      break;
    }
    case 'rock':
    case 'ironvein':
    case 'jadevein':
    case 'mithrilvein':
    case 'goldvein':
    case 'silvervein':
    case 'adamantvein':
    case 'manavein': {
      b += rect(mix(0x7b7b80, 0x75757c, r()));
      // 岩の面（左上が明るい）
      for (let i = 0; i < 3; i++) {
        const x = r() * 22, y = r() * 22, w = 8 + r() * 10, h = 6 + r() * 8;
        b += `<path d="M${f(x)} ${f(y + h)} L${f(x + w * 0.2)} ${f(y)} L${f(x + w)} ${f(y + h * 0.2)} L${f(x + w * 0.9)} ${f(y + h)} Z" fill="#8c8c92" opacity="0.8"/>`;
        b += `<path d="M${f(x + w * 0.9)} ${f(y + h)} L${f(x + w)} ${f(y + h * 0.2)}" stroke="#5c5c62" stroke-width="0.8"/>`;
      }
      b += `<path d="M${f(r() * 32)} ${f(r() * 32)} l${f(r() * 6 - 3)} ${f(r() * 6)} l${f(r() * 6 - 3)} ${f(r() * 5)}" stroke="#55555a" stroke-width="0.7" fill="none"/>`;
      if (key === 'ironvein') {
        for (let i = 0; i < 4; i++) {
          const x = 4 + r() * 24, y = 5 + r() * 22, s = 1.8 + r() * 1.8;
          b += `<path d="M${f(x - s)} ${f(y)} L${f(x - s * 0.3)} ${f(y - s)} L${f(x + s)} ${f(y - s * 0.4)} L${f(x + s * 0.6)} ${f(y + s * 0.8)} L${f(x - s * 0.5)} ${f(y + s * 0.7)} Z" fill="#c07a48" stroke="#6a3a22" stroke-width="0.6"/>`;
          b += `<circle cx="${f(x - s * 0.2)}" cy="${f(y - s * 0.3)}" r="${f(s * 0.3)}" fill="#e8b080"/>`;
        }
      }
      // 珍しい鉱脈: 塊（ゴールド・銀・ヒスイ）か結晶（ミスリル・アダマン）
      const nug = (n: number, fill: string, edge: string, hi: string, round: boolean) => {
        for (let i = 0; i < n; i++) {
          const x = 4 + r() * 24, y = 5 + r() * 22, s = 1.6 + r() * 1.6;
          b += round
            ? `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s * 1.2)}" ry="${f(s)}" fill="${fill}" stroke="${edge}" stroke-width="0.6"/>`
            : `<path d="M${f(x - s)} ${f(y)} L${f(x - s * 0.3)} ${f(y - s)} L${f(x + s)} ${f(y - s * 0.4)} L${f(x + s * 0.6)} ${f(y + s * 0.8)} L${f(x - s * 0.5)} ${f(y + s * 0.7)} Z" fill="${fill}" stroke="${edge}" stroke-width="0.6"/>`;
          b += `<circle cx="${f(x - s * 0.3)}" cy="${f(y - s * 0.35)}" r="${f(s * 0.32)}" fill="${hi}"/>`;
        }
      };
      const crystal = (n: number, fill: string, edge: string, hi: string) => {
        for (let i = 0; i < n; i++) {
          const x = 4 + r() * 24, y = 6 + r() * 22, s = 2 + r() * 2;
          b += `<path d="M${f(x)} ${f(y - s * 1.3)} L${f(x + s * 0.5)} ${f(y)} L${f(x)} ${f(y + s * 0.5)} L${f(x - s * 0.5)} ${f(y)} Z" fill="${fill}" stroke="${edge}" stroke-width="0.6"/>`;
          b += `<path d="M${f(x)} ${f(y - s * 1.3)} L${f(x - s * 0.5)} ${f(y)}" stroke="${hi}" stroke-width="0.6"/>`;
        }
      };
      if (key === 'goldvein') nug(5, '#f0c838', '#8a6410', '#fff4b0', false);
      if (key === 'silvervein') nug(5, '#dfe3ea', '#6a707c', '#ffffff', false);
      if (key === 'jadevein') nug(4, '#5cc090', '#246a4a', '#c8f4dc', true);
      if (key === 'mithrilvein') crystal(4, '#bcdcf4', '#4a6a90', '#ffffff');
      if (key === 'adamantvein') crystal(4, '#3a3c4c', '#14141c', '#b0b4d8');
      if (key === 'manavein') {
        for (let i = 0; i < 3; i++) {
          const x = 4 + r() * 24, y = 6 + r() * 22, s = 2.5 + r() * 2.5;
          b += `<path d="M${f(x)} ${f(y - s * 1.4)} L${f(x + s * 0.6)} ${f(y)} L${f(x)} ${f(y + s * 0.6)} L${f(x - s * 0.6)} ${f(y)} Z" fill="#b48cff" stroke="#6a3cc0" stroke-width="0.6"/>`;
          b += `<path d="M${f(x)} ${f(y - s * 1.4)} L${f(x - s * 0.6)} ${f(y)}" stroke="#e8dcff" stroke-width="0.6"/>`;
        }
      }
      break;
    }
    case 'rockfloor': {
      b += rect(mix(0x8f8a80, 0x958f84, r()));
      b += dots(6, '#7a756c', 0.6, 1.6, 0.8) + dots(4, '#a8a296', 0.6, 1.4, 0.8);
      break;
    }
    case 'snow': {
      b += rect(mix(0xe6edf2, 0xeef3f6, r()));
      for (let i = 0; i < 3; i++) {
        const x = r() * 22, y = 5 + r() * 24;
        b += `<path d="M${f(x)} ${f(y)} q5 -2.5 10 0" stroke="#c6d4e0" stroke-width="1.2" fill="none" opacity="0.8" stroke-linecap="round"/>`;
      }
      b += dots(4, '#ffffff', 0.4, 0.8, 1);
      break;
    }
    default:
      b += rect('#888');
  }
  return svg(32, 32, b);
}

// =====================================================================
// 装飾（地形の上にランダムに散らす。当たり判定なし）
// =====================================================================
export const DECOR: Record<string, string> = {
  flower_red: flower('#e8506a'),
  flower_yellow: flower('#f4c430'),
  flower_white: flower('#fafafa'),
  flower_purple: flower('#a878e0'),
  flower_blue: flower('#6aa8f0'),
  tuft: svg(32, 32, [[-6, 0], [-2, -2], [2, -1], [6, 1]].map(([dx, l], i) =>
    `<path d="M${16 + dx} 26 q${dx * 0.3} -6 ${dx * 0.7 + (i % 2 ? 1 : -1)} ${-10 + l}" stroke="${i % 2 ? '#4f8a3c' : '#6faa4c'}" stroke-width="2" fill="none" stroke-linecap="round"/>`).join('')),
  pebbles: svg(32, 32, '<ellipse cx="12" cy="20" rx="4" ry="2.8" fill="#9a968c"/><ellipse cx="12" cy="19" rx="2.6" ry="1.4" fill="#b8b4aa"/><ellipse cx="20" cy="23" rx="2.6" ry="1.9" fill="#85817a"/>'),
  mushroom: svg(32, 32, '<rect x="14.5" y="17" width="3" height="7" rx="1.2" fill="#f4ead8"/><path d="M9 18 a7 6 0 0 1 14 0 Z" fill="#d84a3a"/><circle cx="13" cy="15" r="1.1" fill="#fff"/><circle cx="18" cy="14" r="1" fill="#fff"/>'),
  leaves: svg(32, 32, '<ellipse cx="12" cy="18" rx="3" ry="1.6" transform="rotate(30 12 18)" fill="#c8823a"/><ellipse cx="19" cy="21" rx="3" ry="1.6" transform="rotate(-20 19 21)" fill="#a8622a"/><ellipse cx="15" cy="13" rx="2.6" ry="1.4" fill="#d8a040"/>'),
  reeds: svg(32, 32, [[11, 6], [15, 2], [19, 5], [22, 9]].map(([x, t]) =>
    `<path d="M${x} 28 L${x + 1} ${t + 6}" stroke="#5a8a3a" stroke-width="1.4"/><rect x="${x}" y="${t}" width="2.4" height="6" rx="1.2" fill="#8a5a2a"/>`).join('')),
  lily: svg(32, 32, '<path d="M16 16 L23 13 A8 7 0 1 1 22 20 Z" fill="#4a9a4a" stroke="#357a35" stroke-width="0.8"/><circle cx="12" cy="15" r="2.2" fill="#ffb0c8"/><circle cx="12" cy="15" r="0.9" fill="#ffe27a"/>'),
  snowdrift: svg(32, 32, '<path d="M4 24 q6 -8 12 -4 q6 -6 12 4 Z" fill="#ffffff"/><path d="M8 24 q8 -3 16 0" stroke="#c6d4e0" stroke-width="1.2" fill="none"/>'),
  icecrystal: svg(32, 32, '<g stroke="#a8d8ff" stroke-width="1.2" stroke-linecap="round"><path d="M16 10 V22"/><path d="M11 13 L21 19"/><path d="M11 19 L21 13"/></g>'),
  dryshrub: svg(32, 32, '<g stroke="#8a6a3a" stroke-width="1.2" fill="none" stroke-linecap="round"><path d="M16 26 L16 16 L12 10"/><path d="M16 18 L21 11"/><path d="M16 21 L10 17"/><path d="M16 22 L22 18"/></g>'),
  cactus: svg(32, 32, '<rect x="13.5" y="8" width="5" height="18" rx="2.5" fill="#5a9a4a" stroke="#3a7a32" stroke-width="0.8"/><path d="M13.5 17 h-3 a1.5 1.5 0 0 1 -1.5 -1.5 v-4" stroke="#5a9a4a" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M18.5 15 h2.5 a1.5 1.5 0 0 0 1.5 -1.5 v-3" stroke="#5a9a4a" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="16" cy="8" r="1.4" fill="#ff7aa8"/>'),
  crystal: svg(32, 32, '<path d="M14 24 L16 12 L19 24 Z" fill="#b48cff" stroke="#6a3cc0" stroke-width="0.7"/><path d="M18 24 L21 16 L23 24 Z" fill="#9b6cf0" stroke="#6a3cc0" stroke-width="0.7"/>'),
};

function flower(c: string): string {
  let p = '';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    p += `<circle cx="${f(16 + Math.cos(a) * 3)}" cy="${f(16 + Math.sin(a) * 3)}" r="2.4" fill="${c}"/>`;
  }
  return svg(32, 32, `<path d="M16 18 L16 27" stroke="#4f8a3c" stroke-width="1.2"/>${p}<circle cx="16" cy="16" r="1.6" fill="#f4d03f"/>`);
}

// =====================================================================
// 植物・作物
// =====================================================================
/** 木: style = round / pine / palm。高さ 40（タイルより上にはみ出す） */
export function treeSvg(style: string, v: number): string {
  const r = rand(500 + v * 31 + style.length);
  const shadow = '<ellipse cx="16" cy="37" rx="10" ry="3" fill="#000" opacity="0.18"/>';
  if (style === 'pine') {
    const snow = '#f4f8fb';
    return svg(32, 40, `${shadow}<rect x="14" y="30" width="4" height="8" fill="#6b4a2b"/>` +
      [[24, 11], [17, 9], [10, 7]].map(([y, w], i) =>
        `<path d="M${16 - w} ${y + 8} L16 ${y - 5} L${16 + w} ${y + 8} Z" fill="${i % 2 ? '#2e5e3a' : '#356a40'}"/><path d="M${16 - w * 0.6} ${y + 1} L16 ${y - 5} L${16 + w * 0.5} ${y + 1} q-3 2 -5 0 q-3 2 -5 0 Z" fill="${snow}"/>`).join(''));
  }
  if (style === 'palm') {
    const leaf = (a: number) => `<path d="M16 12 q${f(Math.cos(a) * 8)} ${f(Math.sin(a) * 8 - 6)} ${f(Math.cos(a) * 14)} ${f(Math.sin(a) * 10)}" stroke="#4a9a3a" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    return svg(32, 40, `${shadow}<path d="M16 38 q-3 -12 0 -26" stroke="#9a7040" stroke-width="3" fill="none"/>${[0.2, 1.2, 2.2, 3.0, -0.6].map((a) => leaf(a + r() * 0.3)).join('')}<circle cx="15" cy="13" r="1.6" fill="#7a5a2a"/><circle cx="18" cy="14" r="1.6" fill="#7a5a2a"/>`);
  }
  const base = ['#2f6b2e', '#336f30', '#2c6630'][v % 3];
  const hi = ['#4f8f45', '#58964a', '#4a8a48'][v % 3];
  let blobs = '';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r();
    blobs += `<circle cx="${f(16 + Math.cos(a) * 6)}" cy="${f(16 + Math.sin(a) * 5)}" r="${f(7 + r() * 2)}" fill="${base}"/>`;
  }
  let fruit = '';
  if (v % 4 === 3) for (let i = 0; i < 3; i++) fruit += `<circle cx="${f(10 + r() * 12)}" cy="${f(12 + r() * 10)}" r="1.3" fill="#e8506a"/>`;
  return svg(32, 40, `${shadow}<path d="M14 38 L14.5 24 L17.5 24 L18 38 Z" fill="#6b4a2b"/>${blobs}<circle cx="16" cy="16" r="8" fill="${base}"/><circle cx="12.5" cy="12" r="5" fill="${hi}" opacity="0.85"/><circle cx="11" cy="10.5" r="2" fill="#7ab86a" opacity="0.7"/>${fruit}`);
}

export function bushSvg(berries: boolean): string {
  let b = '<ellipse cx="16" cy="27" rx="10" ry="2.6" fill="#000" opacity="0.15"/>';
  for (const [x, y, rr] of [[10, 19, 6], [22, 19, 6], [16, 15, 7], [16, 21, 7]]) b += `<circle cx="${x}" cy="${y}" r="${rr}" fill="#3f7f3a"/>`;
  b += '<circle cx="13" cy="13.5" r="3.5" fill="#5a9a4a" opacity="0.8"/>';
  if (berries) for (const [x, y] of [[11, 18], [19, 15], [15, 22], [22, 21], [9, 23], [17, 18]]) b += `<circle cx="${x}" cy="${y}" r="1.8" fill="#d8324f"/><circle cx="${x - 0.5}" cy="${y - 0.6}" r="0.6" fill="#ffb0c0"/>`;
  return svg(32, 32, b);
}

/** 作物 4段階 */
export function cropSvg(crop: string, stage: number): string {
  const s = [0.35, 0.6, 0.85, 1][stage];
  let b = '';
  const plant = (cx: number, cy: number) => {
    let p = '';
    if (crop === 'wheat') {
      const col = stage >= 3 ? '#e0b84a' : stage >= 2 ? '#b8c25a' : '#7ab04a';
      for (const dx of [-2.5, 0, 2.5]) {
        p += `<path d="M${cx + dx} ${cy} L${cx + dx * 1.3} ${f(cy - 11 * s)}" stroke="${col}" stroke-width="1.1"/>`;
        if (stage >= 2) p += `<ellipse cx="${f(cx + dx * 1.3)}" cy="${f(cy - 11 * s)}" rx="1.3" ry="2.6" fill="${col}"/>`;
      }
    } else if (crop === 'rice') {
      // 細い葉がまっすぐ伸び、実ると金色の穂が垂れる
      const col = stage >= 3 ? '#d8c060' : stage >= 2 ? '#a8c858' : '#6ab04a';
      for (const dx of [-3, -1.5, 0, 1.5, 3]) p += `<path d="M${cx + dx * 0.5} ${cy} L${f(cx + dx)} ${f(cy - 12 * s)}" stroke="${col}" stroke-width="0.8"/>`;
      if (stage >= 2) for (const dx of [-3, 0, 3]) p += `<path d="M${f(cx + dx)} ${f(cy - 12 * s)} q${dx >= 0 ? 2 : -2} 1 ${dx >= 0 ? 2.5 : -2.5} 4" stroke="${stage >= 3 ? '#e8c860' : '#c8d070'}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    } else if (crop === 'berry' || crop === 'manaberry' || crop === 'cacao') {
      // 小さな茂み。実ると実がなる
      const leaf = crop === 'cacao' ? '#3a7a3a' : crop === 'manaberry' ? '#4a7a5a' : '#3f7f3a';
      const r = 3.2 * s + 1;
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2]]) p += `<circle cx="${f(cx + dx * s)}" cy="${f(cy - 3 * s + dy * s)}" r="${f(r)}" fill="${leaf}"/>`;
      p += `<circle cx="${f(cx - 1)}" cy="${f(cy - 4.5 * s)}" r="${f(r * 0.5)}" fill="#6aaa5a" opacity="0.7"/>`;
      if (stage >= 3) {
        if (crop === 'cacao') for (const [dx, dy] of [[-2.5, -2], [2, -3]]) p += `<ellipse cx="${cx + dx}" cy="${cy + dy}" rx="1.2" ry="1.9" fill="#c06a2a" stroke="#6a3418" stroke-width="0.4"/>`;
        else for (const [dx, dy] of [[-2.5, -3], [2, -4], [0, -1.5], [3, -1]]) p += `<circle cx="${cx + dx}" cy="${cy + dy}" r="1.1" fill="${crop === 'manaberry' ? '#a070f0' : '#d8324f'}"/>`;
        if (crop === 'manaberry') p += `<circle cx="${cx}" cy="${cy - 3}" r="5" fill="#c8a0ff" opacity="0.2"/>`;
      }
    } else if (crop === 'cotton') {
      // 細い茎に葉、実ると白いふわふわの綿
      for (const dx of [-2.5, 0, 2.5]) p += `<path d="M${cx + dx * 0.4} ${cy} L${f(cx + dx)} ${f(cy - 10 * s)}" stroke="#6a8a4a" stroke-width="0.8"/>`;
      for (const [dx, dy] of [[-3, -5], [3, -6], [0, -8]]) p += `<ellipse cx="${f(cx + dx * s)}" cy="${f(cy + dy * s)}" rx="${f(1.6 * s + 0.4)}" ry="${f(0.9 * s + 0.3)}" fill="#5a9a4a"/>`;
      if (stage >= 2) for (const [dx, dy] of [[-2.5, -10], [2.5, -10], [0, -12]]) p += `<circle cx="${f(cx + dx * s)}" cy="${f(cy + dy * s)}" r="${stage >= 3 ? 1.8 : 0.9}" fill="${stage >= 3 ? '#fbfaf6' : '#8ab06a'}" stroke="${stage >= 3 ? '#c8c4b8' : 'none'}" stroke-width="0.4"/>`;
    } else if (crop === 'hay') {
      // 細い草の株。伸びると黄緑の穂が出る
      const col = stage >= 3 ? '#a8c050' : '#6ab048';
      for (const dx of [-3, -1.8, -0.6, 0.6, 1.8, 3]) p += `<path d="M${cx + dx * 0.3} ${cy} q${f(dx * 0.4)} ${f(-6 * s)} ${f(dx * 1.1)} ${f(-11 * s)}" stroke="${col}" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
      if (stage >= 2) for (const dx of [-3, 0.6, 3]) p += `<ellipse cx="${f(cx + dx * 1.1)}" cy="${f(cy - 11 * s)}" rx="0.8" ry="1.8" fill="${stage >= 3 ? '#d4d070' : '#9ac060'}"/>`;
    } else if (crop === 'potato') {
      for (const a of [-0.9, -0.3, 0.3, 0.9]) p += `<ellipse cx="${f(cx + Math.sin(a) * 4 * s)}" cy="${f(cy - 3 * s - Math.cos(a) * 2 * s)}" rx="${f(2.6 * s + 0.6)}" ry="${f(1.6 * s + 0.4)}" transform="rotate(${f(a * 50)} ${f(cx + Math.sin(a) * 4 * s)} ${f(cy - 3 * s)})" fill="#5e9a3a"/>`;
      if (stage >= 3) p += `<circle cx="${cx}" cy="${cy - 5}" r="1.4" fill="#f4f0e6"/><circle cx="${cx}" cy="${cy - 5}" r="0.6" fill="#f4d03f"/>`;
    } else {
      for (const dx of [-2, 0, 2]) {
        p += `<path d="M${cx + dx} ${cy} q${dx} ${f(-5 * s)} ${dx * 0.5} ${f(-9 * s)}" stroke="#3f9a5a" stroke-width="1" fill="none"/>`;
        p += `<ellipse cx="${f(cx + dx * 1.2)}" cy="${f(cy - 6 * s)}" rx="${f(1.6 * s + 0.5)}" ry="${f(1 * s + 0.4)}" fill="#5ac07a"/>`;
      }
      if (stage >= 3) p += `<circle cx="${cx}" cy="${f(cy - 9)}" r="1.2" fill="#c8a0ff"/>`;
    }
    return p;
  };
  b += plant(10, 14) + plant(22, 14) + plant(10, 28) + plant(22, 28);
  return svg(32, 32, b);
}

// =====================================================================
// 建物・家具
// =====================================================================
const wood = '#a8723e', woodDark = '#6e4626', woodLight = '#c89058';

export const BUILD: Record<string, string> = {
  wall: svg(32, 32, `<rect width="32" height="32" fill="${wood}"/>${[0, 8, 16, 24].map((y, i) =>
    `<rect x="0" y="${y}" width="32" height="8" fill="${i % 2 ? '#9e6a38' : wood}"/><path d="M0 ${y + 7.5} H32" stroke="${woodDark}" stroke-width="1"/><circle cx="${i % 2 ? 6 : 26}" cy="${y + 4}" r="0.9" fill="${woodDark}"/>`).join('')}<rect x="0" y="0" width="32" height="2" fill="${woodLight}"/><rect x="0.5" y="0.5" width="31" height="31" fill="none" stroke="${woodDark}"/>`),
  stonewall: svg(32, 32, `<rect width="32" height="32" fill="#9a9aa2"/>${[0, 8, 16, 24].map((y, i) =>
    (i % 2 ? [-8, 8, 24] : [0, 16]).map((x) => `<rect x="${x + 0.6}" y="${y + 0.6}" width="14.8" height="6.8" rx="1.2" fill="${['#a6a6ae', '#9a9aa4', '#b0b0b8'][(x + y) % 3 === 0 ? 0 : (x + y) % 3]}" stroke="#6e6e76" stroke-width="0.8"/>`).join('')).join('')}`),
  door: svg(32, 32, `<rect width="32" height="32" fill="${woodDark}"/><rect x="2" y="2" width="28" height="28" rx="1" fill="${woodLight}"/>${[9, 16, 23].map((x) => `<path d="M${x} 2 V30" stroke="#a8723e" stroke-width="1"/>`).join('')}<circle cx="25" cy="16" r="1.7" fill="#f4d03f" stroke="#8a6a20" stroke-width="0.5"/>`),
  woodfloor: svg(32, 32, `<rect width="32" height="32" fill="#b98b56"/>${[0, 8, 16, 24].map((y, i) =>
    `<path d="M0 ${y} H32" stroke="#9a7044" stroke-width="0.9"/><path d="M${i % 2 ? 10 : 22} ${y} V${y + 8}" stroke="#9a7044" stroke-width="0.8"/><rect x="${i * 5 + 2}" y="${y + 3}" width="4" height="0.8" fill="#a67a4a"/>`).join('')}`),
  stonefloor: svg(32, 32, `<rect width="32" height="32" fill="#8f8b82"/>${[[1, 1, 14, 14], [17, 1, 14, 9], [17, 12, 14, 19], [1, 17, 14, 14]].map(([x, y, w, h], i) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${['#b4b0a6', '#aca89e', '#bab6ac', '#b0aca2'][i]}"/>`).join('')}`),
  stove_off: stoveSvg(false),
  stove_on: stoveSvg(true),
  craftbench_off: craftSvg(false),
  craftbench_on: craftSvg(true),
  researchbench: svg(32, 32, `<rect x="2" y="6" width="28" height="20" rx="2" fill="#8a6a48"/><rect x="2" y="6" width="28" height="3" fill="#a8845e"/><rect x="5" y="10" width="11" height="8" fill="#f4f0e6" transform="rotate(-6 10 14)"/><path d="M7 12 h7 M7 14 h6 M7 16 h7" stroke="#8a8070" stroke-width="0.6" transform="rotate(-6 10 14)"/><path d="M21 8 h4 v4 l3 7 a2 2 0 0 1 -2 2.5 h-6 a2 2 0 0 1 -2 -2.5 l3 -7 Z" fill="#cfe8ff" stroke="#5a8ad8" stroke-width="0.8"/><path d="M19.5 17 h9" stroke="#5a8ad8" stroke-width="0"/><path d="M19.8 16 l8.4 0 l0.8 2.5 a1.6 1.6 0 0 1 -1.6 2 h-6.8 a1.6 1.6 0 0 1 -1.6 -2 Z" fill="#7ab8ff" opacity="0.8"/><rect x="4" y="24" width="3" height="6" fill="#6e4e30"/><rect x="25" y="24" width="3" height="6" fill="#6e4e30"/>`),
};
for (let k = 0; k <= 3; k++) BUILD[`trough_${k}`] = troughSvg(k);
// 家畜の寝床（地面の印）と家畜のベッド（わらを敷いた木の囲い＋クッション）
BUILD.animalspot = svg(32, 32, `<ellipse cx="16" cy="17" rx="12" ry="9" fill="#d8b86a" opacity="0.55"/><ellipse cx="16" cy="17" rx="12" ry="9" fill="none" stroke="#a8843a" stroke-width="1" stroke-dasharray="2.5 2"/>${[[9, 15], [14, 20], [20, 14], [22, 19], [12, 12]].map(([x, y]) => `<path d="M${x} ${y} l4 -1.2" stroke="#b89040" stroke-width="0.9" stroke-linecap="round"/>`).join('')}<path d="M14 9.5 a1.6 1.6 0 1 1 0.01 0 M18 9.5 a1.6 1.6 0 1 1 0.01 0" fill="#a8843a"/>`);
BUILD.animalbed = svg(32, 32, `<rect x="3" y="6" width="26" height="22" rx="5" fill="#8a5a32" stroke="${woodDark}" stroke-width="1"/><rect x="5.5" y="8.5" width="21" height="17" rx="4" fill="#e6cf6a"/>${[[8, 12], [12, 20], [18, 11], [21, 21], [15, 16]].map(([x, y]) => `<path d="M${x} ${y} l4 -1.5" stroke="#c8a83a" stroke-width="0.9" stroke-linecap="round"/>`).join('')}<ellipse cx="16" cy="17" rx="8" ry="5.5" fill="#f0a8b8" stroke="#d07a90" stroke-width="0.8"/><path d="M12 16.5 q4 -2.5 8 0" stroke="#d07a90" stroke-width="0.7" fill="none"/>`);
// ---- 立体的な壁: 隣の壁とつながる上面＋手前の側面＋下への影（mask: 1=下 2=左 4=右 8=上 に壁） ----
const WALL_STYLE = {
  wall: { top: '#d09a62', topLine: '#b48050', edge: '#5e3c20', face: '#865628', faceAlt: '#764a22', faceLine: '#4e321a', hi: '#dcaa72' },
  stonewall: { top: '#c4c4cc', topLine: '#a8a8b0', edge: '#55555c', face: '#7e7e88', faceAlt: '#72727c', faceLine: '#55555c', hi: '#d4d4da' },
  earthwall: { top: '#b88a52', topLine: '#9a7040', edge: '#5a3e1e', face: '#8a6232', faceAlt: '#7a552a', faceLine: '#4e3618', hi: '#d0a46a' },
};
export const WALL_FACE = 13; // 側面の高さ（px / 32）
export const WALL_SHADOW = 8; // 下のマスに落ちる影
export function wallSvg(mat: 'wall' | 'stonewall' | 'earthwall', mask: number): string {
  const c = WALL_STYLE[mat];
  const below = mask & 1, left = mask & 2, right = mask & 4, above = mask & 8;
  const topH = below ? 32 : 32 - WALL_FACE;
  let b = `<rect width="32" height="${topH}" fill="${c.top}"/>`;
  // 上面の模様
  if (mat === 'wall') for (const y of [6, 14, 22, 30]) if (y < topH) b += `<path d="M0 ${y} H32" stroke="${c.topLine}" stroke-width="0.7" opacity="0.7"/>`;
  // 土の壁: 小石と草の切れ端
  if (mat === 'earthwall') for (const [x, y, r] of [[6, 6, 1.4], [20, 4, 1.1], [26, 12, 1.5], [10, 15, 1.2], [17, 21, 1.4], [5, 25, 1.1], [25, 26, 1.2]]) if (y < topH - 1) b += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.topLine}" opacity="0.7"/>`;
  if (mat === 'stonewall') for (const [x, y, w, h] of [[2, 2, 13, 9], [17, 3, 13, 8], [3, 13, 11, 8], [16, 13, 14, 9], [2, 24, 14, 7], [18, 25, 12, 6]]) if (y < topH - 1) b += `<rect x="${x}" y="${y}" width="${w}" height="${Math.min(h, topH - 1 - y)}" rx="1.5" fill="${c.topLine}" opacity="0.45"/>`;
  // 上面のふち（壁が続かない側を濃く）
  if (!above) b += `<rect x="0" y="0" width="32" height="1.6" fill="${c.edge}"/><rect x="0" y="1.6" width="32" height="1" fill="${c.hi}" opacity="0.7"/>`;
  if (!left) b += `<rect x="0" y="0" width="1.6" height="${topH}" fill="${c.edge}"/><rect x="1.6" y="0" width="1" height="${topH}" fill="${c.hi}" opacity="0.5"/>`;
  if (!right) b += `<rect x="30.4" y="0" width="1.6" height="${topH}" fill="${c.edge}"/>`;
  if (!below) {
    // 手前の側面
    const fy = topH;
    b += `<rect x="0" y="${fy}" width="32" height="${WALL_FACE}" fill="${c.face}"/>`;
    if (mat === 'earthwall') {
      b += `<path d="M0 ${fy + 5} q8 -2 16 0 t16 0 V${fy + WALL_FACE} H0 Z" fill="${c.faceAlt}"/><circle cx="7" cy="${fy + 8}" r="1" fill="${c.faceLine}"/><circle cx="23" cy="${fy + 4}" r="0.9" fill="${c.faceLine}"/>`;
    } else if (mat === 'wall') {
      b += `<rect x="0" y="${fy + 4.5}" width="32" height="4.3" fill="${c.faceAlt}"/><path d="M0 ${fy + 4.5} H32 M0 ${fy + 8.8} H32" stroke="${c.faceLine}" stroke-width="0.8"/><circle cx="${left ? 8 : 26}" cy="${fy + 2.4}" r="0.8" fill="${c.faceLine}"/><circle cx="${left ? 22 : 7}" cy="${fy + 10.8}" r="0.8" fill="${c.faceLine}"/>`;
    } else {
      b += `<rect x="0" y="${fy + 6.5}" width="32" height="6.5" fill="${c.faceAlt}"/><path d="M0 ${fy + 6.5} H32" stroke="${c.faceLine}" stroke-width="0.8"/>` + [[10, 26], [3, 18]].map((xs, r) => xs.map((x) => `<path d="M${x} ${fy + r * 6.5} V${fy + r * 6.5 + 6.5}" stroke="${c.faceLine}" stroke-width="0.8"/>`).join('')).join('');
    }
    b += `<rect x="0" y="${fy}" width="32" height="1.4" fill="${c.edge}"/><rect x="0" y="${fy + WALL_FACE - 1.2}" width="32" height="1.2" fill="#000" opacity="0.25"/>`;
    if (!left) b += `<rect x="0" y="${fy}" width="1.6" height="${WALL_FACE}" fill="${c.edge}"/>`;
    if (!right) b += `<rect x="30.4" y="${fy}" width="1.6" height="${WALL_FACE}" fill="${c.edge}"/>`;
    // 下のマスへの影
    b += `<defs><linearGradient id="ws" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.32"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs><rect x="0" y="32" width="32" height="${WALL_SHADOW}" fill="url(#ws)"/>`;
    return svg(32, 32 + WALL_SHADOW, b);
  }
  return svg(32, 32, b);
}
for (const mat of ['wall', 'stonewall', 'earthwall'] as const) for (let m = 0; m < 16; m++) BUILD[`${mat}_${m}`] = wallSvg(mat, m);
BUILD.earthwall = wallSvg('earthwall', 1); // 一覧などの見本
// エアウォール: 見えない壁（うっすら青い空気のゆらぎ）
// ステラタレット: 紺の台座に浮かぶ金色の星の砲台
// 世界樹（大地の智慧）: 苗・若木・大樹。根元が下端。mapView で段階ごとに大きさを変えて描く
BUILD.worldtree_0 = svg(32, 40, '<ellipse cx="16" cy="37" rx="9" ry="2.5" fill="#000" opacity="0.22"/><ellipse cx="16" cy="36" rx="7" ry="2" fill="#6a4a2a"/><circle cx="16" cy="22" r="11" fill="#d8ffb0" opacity="0.25"/><path d="M16 36 C16 30 15 26 16 20" stroke="#5a7a30" stroke-width="2" fill="none"/><path d="M16 24 C10 23 7 19 8 15 C12 15 15 18 16 24 Z" fill="#7ad05a" stroke="#3a7a2a" stroke-width="0.8"/><path d="M16 21 C22 20 25 15 24 11 C20 11 17 15 16 21 Z" fill="#8ae06a" stroke="#3a7a2a" stroke-width="0.8"/><circle cx="16" cy="18" r="1.6" fill="#fff6c0"/><circle cx="10" cy="12" r="0.9" fill="#fffbe0"/><circle cx="24" cy="8" r="0.9" fill="#fffbe0"/>');
BUILD.worldtree_1 = svg(32, 48, '<ellipse cx="16" cy="45" rx="11" ry="3" fill="#000" opacity="0.25"/><path d="M13 45 C14 38 14 30 15 22 L17 22 C18 30 18 38 19 45 Z" fill="#8a6a4a" stroke="#4a3220" stroke-width="0.8"/><path d="M15 30 C12 27 10 26 8 26 M17 27 C20 24 22 23 24 23" stroke="#6a4a2a" stroke-width="1.4" fill="none"/><circle cx="16" cy="17" r="13" fill="#e0ffb8" opacity="0.22"/><circle cx="9" cy="22" r="6" fill="#5ab04a"/><circle cx="23" cy="20" r="6.5" fill="#5ab04a"/><circle cx="16" cy="13" r="8" fill="#6ac85a"/><circle cx="12" cy="10" r="4" fill="#8ae070"/><circle cx="20" cy="15" r="3.5" fill="#8ae070"/><circle cx="14" cy="16" r="1.3" fill="#fff6c0"/><circle cx="21" cy="9" r="1.1" fill="#fff6c0"/><circle cx="8" cy="20" r="1" fill="#fff6c0"/>');
BUILD.worldtree_2 = svg(48, 64, '<ellipse cx="24" cy="61" rx="18" ry="3.5" fill="#000" opacity="0.28"/><path d="M17 61 C19 52 20 42 20 32 L28 32 C28 42 29 52 31 61 Z" fill="#9a7a58" stroke="#4a3220" stroke-width="1"/><path d="M17 61 C13 60 10 61 8 62 M31 61 C35 60 38 61 40 62 M20 60 C18 57 15 57 13 58 M28 60 C30 57 33 57 35 58" stroke="#6a4a2a" stroke-width="1.6" fill="none"/><path d="M22 44 C22 40 23 38 24 36 M26 52 C26 48 25 46 25 44" stroke="#c8a880" stroke-width="0.8" fill="none" opacity="0.8"/><path d="M21 36 C15 32 11 30 7 30 M27 35 C33 31 37 29 41 29" stroke="#7a5a3a" stroke-width="2" fill="none"/><circle cx="24" cy="22" r="22" fill="#f0ffc8" opacity="0.2"/><circle cx="9" cy="28" r="8" fill="#3a9a3a"/><circle cx="39" cy="27" r="8" fill="#3a9a3a"/><circle cx="14" cy="16" r="10" fill="#4aaa44"/><circle cx="34" cy="15" r="10" fill="#4aaa44"/><circle cx="24" cy="10" r="11" fill="#5ac050"/><circle cx="24" cy="25" r="10" fill="#4ab048"/><circle cx="18" cy="8" r="5" fill="#7ad868"/><circle cx="31" cy="11" r="4.5" fill="#7ad868"/><circle cx="12" cy="22" r="3.5" fill="#7ad868"/><circle cx="36" cy="23" r="3.5" fill="#7ad868"/><circle cx="20" cy="15" r="1.7" fill="#fff2a0"/><circle cx="30" cy="20" r="1.5" fill="#fff2a0"/><circle cx="12" cy="27" r="1.3" fill="#fff2a0"/><circle cx="37" cy="13" r="1.4" fill="#fff2a0"/><circle cx="25" cy="5" r="1.3" fill="#fff2a0"/><circle cx="24" cy="27" r="1.2" fill="#fff2a0"/>');
BUILD.worldtree = BUILD.worldtree_2; // 一覧などの見本
BUILD.starturret = svg(32, 32, '<ellipse cx="16" cy="27" rx="11" ry="3.5" fill="#000" opacity="0.25"/><path d="M8 27 l3 -9 h10 l3 9 Z" fill="#2a3470" stroke="#141a40" stroke-width="1"/><rect x="10" y="17" width="12" height="3" rx="1" fill="#4a5ac8"/><circle cx="16" cy="11" r="8.5" fill="#8ab0ff" opacity="0.25"/><path d="M16 3.5 l2.1 4.8 l5.2 0.5 l-3.9 3.4 l1.2 5.1 l-4.6 -2.7 l-4.6 2.7 l1.2 -5.1 l-3.9 -3.4 l5.2 -0.5 Z" fill="#ffe070" stroke="#c89020" stroke-width="0.8"/><circle cx="16" cy="11" r="1.8" fill="#fff8d0"/><path d="M5 6 l1 2 M27 5 l-1 2 M26 14 l2 0" stroke="#d0e0ff" stroke-width="1" opacity="0.8"/>');
BUILD.manawall = svg(32, 32, '<rect x="1.5" y="1.5" width="29" height="29" rx="3" fill="#5a6ab0" opacity="0.55" stroke="#2a3470" stroke-width="1.4"/><path d="M16 3 L28 9.5 V22.5 L16 29 L4 22.5 V9.5 Z" fill="#8aa0e8" opacity="0.55" stroke="#d0dcff" stroke-width="1.2"/><path d="M16 3 V16 M4 9.5 L16 16 L28 9.5 M16 16 V29" stroke="#e8f0ff" stroke-width="0.9" opacity="0.7"/><path d="M6 6 l5 0 M6 6 l0 5" stroke="#ffffff" stroke-width="1.3" opacity="0.8"/>');
BUILD.airwall = svg(32, 32, '<rect x="2" y="2" width="28" height="28" rx="4" fill="#9ae8ff" opacity="0.22" stroke="#bff2ff" stroke-width="1.2" stroke-opacity="0.75"/><path d="M6 10 q5 -3 10 0 t10 0 M6 17 q5 -3 10 0 t10 0 M6 24 q5 -3 10 0 t10 0" stroke="#e8fbff" stroke-width="1" fill="none" opacity="0.7"/><path d="M5 5 l5 0 M5 5 l0 5" stroke="#ffffff" stroke-width="1.2" opacity="0.7"/>');
// ---- 扉: 縦の壁用（_v）と、通過中の開いた絵 ----
const doorOpen = `<rect x="4" y="0" width="24" height="32" fill="#000" opacity="0.12"/><rect x="0" y="0" width="4" height="32" fill="${woodDark}"/><rect x="28" y="0" width="4" height="32" fill="${woodDark}"/><rect x="5" y="28" width="4" height="4" fill="#000" opacity="0.15"/><rect x="4" y="2" width="4" height="27" rx="1" fill="${woodLight}" stroke="${woodDark}" stroke-width="1"/><path d="M6 4 V27" stroke="#a8723e" stroke-width="0.6"/>`;
BUILD.door_open = svg(32, 32, doorOpen);
BUILD.door_v = svg(32, 32, `<g transform="rotate(90 16 16)">${BUILD.door.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`);
BUILD.door_open_v = svg(32, 32, `<g transform="rotate(90 16 16)">${doorOpen}</g>`);

BUILD.manawell = svg(32, 32, '<circle cx="16" cy="16" r="14" fill="#b48cff" opacity="0.18"/><ellipse cx="16" cy="21" rx="13" ry="8" fill="#8a8a94" stroke="#55555c" stroke-width="1"/><ellipse cx="16" cy="19" rx="10.5" ry="5.6" fill="#6a5a9a"/><ellipse cx="16" cy="19" rx="8.5" ry="4.2" fill="#9b6cf0"/><ellipse cx="13" cy="18" rx="3" ry="1.2" fill="#e8dcff" opacity="0.8"/>' + [[8, 24], [13, 27], [19, 27], [24, 24]].map(([x, y]) => `<rect x="${x - 2}" y="${y - 1.6}" width="4" height="3.2" rx="1" fill="#9a9aa4" stroke="#55555c" stroke-width="0.5"/>`).join('') + '<path d="M16 4 L19 10 L16 15 L13 10 Z" fill="#d8c4ff" stroke="#6a3cc0" stroke-width="0.7"/><circle cx="22" cy="9" r="1" fill="#fff"/><circle cx="10" cy="11" r="0.8" fill="#fff"/>');
// 娯楽家具
BUILD.boardgame = svg(32, 32, `<rect x="3" y="5" width="26" height="20" rx="2" fill="${wood}" stroke="${woodDark}"/><rect x="7" y="8" width="18" height="14" fill="#f4ead8" stroke="${woodDark}" stroke-width="0.6"/>` + [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((k) => ((r + k) % 2 ? `<rect x="${7 + k * 4.5}" y="${8 + r * 3.5}" width="4.5" height="3.5" fill="#5e3b1f"/>` : ''))).join('') + `<circle cx="11.5" cy="13.5" r="1.4" fill="#d0544a"/><circle cx="20.5" cy="17" r="1.4" fill="#f4f0e6" stroke="#333" stroke-width="0.4"/><rect x="5" y="25" width="3" height="5" fill="${woodDark}"/><rect x="24" y="25" width="3" height="5" fill="${woodDark}"/>`);
BUILD.bookshelf = svg(32, 32, `<rect x="3" y="2" width="26" height="28" rx="1.5" fill="${woodDark}"/><rect x="5" y="4" width="22" height="24" fill="#8a5a32"/>` + [4, 12.5, 21].map((y, r) => `<rect x="5" y="${y + 7}" width="22" height="1.5" fill="${woodDark}"/>` + [0, 1, 2, 3, 4, 5].map((k) => `<rect x="${6 + k * 3.4}" y="${y + 1 + ((k + r) % 2)}" width="2.8" height="${6 - ((k + r) % 2)}" fill="${['#c0504a', '#5a8ad8', '#6aa84f', '#e0b040', '#8a6ad0', '#d08a3c'][(k + r * 2) % 6]}"/>`).join('')).join(''));
BUILD.swing = svg(32, 32, `<path d="M4 30 L8 3 M28 30 L24 3" stroke="${woodDark}" stroke-width="2.6" stroke-linecap="round"/><rect x="5" y="2" width="22" height="3" rx="1.2" fill="${wood}" stroke="${woodDark}" stroke-width="0.6"/><path d="M12 5 L12 22 M20 5 L20 22" stroke="#d8c8a0" stroke-width="1"/><rect x="10" y="21" width="12" height="3" rx="1" fill="#e06a5a" stroke="#a04a3a" stroke-width="0.6"/>`);
BUILD.hotspring = (() => {
  // 2×2 の岩風呂。ふちの石・湯面のゆらぎ・魔石のきらめき・湯気
  const r = rand(77);
  let b = '<rect x="2" y="3" width="60" height="58" rx="18" fill="#7d7d88" stroke="#4e4e56" stroke-width="1.2"/>';
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2, rx = 32 + Math.cos(a) * 26, ry = 32 + Math.sin(a) * 25;
    b += `<ellipse cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" rx="${(4.5 + r() * 2).toFixed(1)}" ry="${(3.6 + r() * 1.5).toFixed(1)}" fill="${mix(0x8e8e98, 0x6a6a74, r())}" stroke="#55555c" stroke-width="0.7"/>`;
  }
  b += '<rect x="11" y="11" width="42" height="42" rx="13" fill="#5fb4c8"/><rect x="13" y="13" width="38" height="38" rx="11" fill="#7ccbdb"/>';
  b += '<path d="M17 24 q6 -3 12 0 t12 0" stroke="#c8f0f8" stroke-width="1.4" fill="none" opacity="0.8"/><path d="M22 40 q5 -2.5 10 0 t10 0" stroke="#c8f0f8" stroke-width="1.2" fill="none" opacity="0.6"/>';
  b += '<circle cx="42" cy="44" r="1.6" fill="#b48cff"/><circle cx="20" cy="33" r="1.2" fill="#d0b0ff"/><circle cx="46" cy="22" r="1" fill="#d0b0ff"/>';
  b += [[22, 18], [32, 14], [42, 18]].map(([x, y]) => `<path d="M${x} ${y} q-2.5 -3 0 -6 q2.5 -3 0 -6" stroke="#ffffff" stroke-width="1.6" fill="none" opacity="0.7" stroke-linecap="round"/>`).join('');
  return svg(64, 64, b);
})();
// ---- 部屋の評価まわり: 絨毯・彫刻台・彫刻・汚れ ----
BUILD.carpet = svg(32, 32, `<rect width="32" height="32" fill="#e8a8b8"/><rect x="1" y="1" width="30" height="30" fill="none" stroke="#c87890" stroke-width="1.2"/><rect x="4" y="4" width="24" height="24" fill="none" stroke="#f8d8e0" stroke-width="0.8" stroke-dasharray="2 1.5"/><path d="M16 9 l3 4 l-3 4 l-3 -4 Z M16 15 l3 4 l-3 4 l-3 -4 Z" fill="#d88aa0"/><circle cx="16" cy="16" r="1.6" fill="#fff4f6"/>`);
BUILD.artbench = svg(32, 32, `<rect x="2" y="12" width="28" height="13" rx="2" fill="${wood}" stroke="${woodDark}"/><rect x="2" y="12" width="28" height="3" fill="${woodLight}"/><rect x="4" y="24" width="3" height="6" fill="${woodDark}"/><rect x="25" y="24" width="3" height="6" fill="${woodDark}"/><path d="M9 12 v-6 a4 4 0 0 1 8 0 v6 Z" fill="#c8c4bc" stroke="#7a766e" stroke-width="0.8"/><path d="M10 4.5 l1.5 -3 l1 3.2 M16 4.5 l-1.5 -3 l-1 3.2" fill="#c8c4bc" stroke="#7a766e" stroke-width="0.6"/><path d="M21 9 l6 -6" stroke="#8a8a94" stroke-width="1.6" stroke-linecap="round"/><path d="M20 10 l2.4 -2.4" stroke="${woodDark}" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="18" r="1" fill="#c8c4bc"/><circle cx="21" cy="20" r="0.7" fill="#c8c4bc"/>`);
const SCULPT_COLOR: Record<string, [string, string, string]> = {
  wood: ['#c08a52', '#7a5230', '#dcaa72'],
  stone: ['#c4c2bc', '#76746e', '#e4e2dc'],
  manastone: ['#a888f0', '#5a3ca8', '#d8c8ff'],
  iron: ['#a8aeb8', '#626874', '#d4dae4'],
};
/** けもみみ像（小=胸像・大=立像・巨大=2×2の台座つき） */
function sculptSvg(size: string, mat: string): string {
  const [c, d, l] = SCULPT_COLOR[mat];
  const ped = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="#8a7a68" stroke="#4e4438" stroke-width="0.8"/><rect x="${x}" y="${y}" width="${w}" height="1.6" fill="#a89a88"/>`;
  const head = (cx: number, cy: number, r: number) =>
    `<path d="M${cx - r * 0.9} ${cy - r * 0.4} l${-r * 0.25} ${-r * 1.3} l${r * 0.85} ${r * 0.6} Z M${cx + r * 0.9} ${cy - r * 0.4} l${r * 0.25} ${-r * 1.3} l${-r * 0.85} ${r * 0.6} Z" fill="${c}" stroke="${d}" stroke-width="0.7"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" stroke="${d}" stroke-width="0.8"/><circle cx="${cx - r * 0.35}" cy="${cy - r * 0.35}" r="${r * 0.25}" fill="${l}" opacity="0.7"/>`;
  const shiny = mat === 'manastone' || mat === 'jade' || mat === 'mithril' || mat === 'gold';
  const shine = shiny ? '<circle cx="24" cy="8" r="1" fill="#fff"/><circle cx="8" cy="12" r="0.8" fill="#fff"/>' : '';
  if (size === 'small') return svg(32, 32, ped(8, 22, 16, 8) + `<path d="M10 22 q6 -9 12 0 Z" fill="${c}" stroke="${d}" stroke-width="0.8"/>` + head(16, 12, 5.5) + shine);
  if (size === 'large')
    return svg(32, 32, ped(9, 25, 14, 6) + `<path d="M11.5 25 l2 -11 h5 l2 11 Z" fill="${c}" stroke="${d}" stroke-width="0.8"/><path d="M13 15 l-3 6 M19 15 l3 -7" stroke="${d}" stroke-width="1.6" stroke-linecap="round"/><path d="M20 25 q6 -2 4 -8" stroke="${c}" stroke-width="2" fill="none" stroke-linecap="round"/>` + head(16, 9, 4.5) + shine);
  return svg(64, 64, ped(6, 46, 52, 16) + `<path d="M20 46 l5 -22 h14 l5 22 Z" fill="${c}" stroke="${d}" stroke-width="1"/><path d="M25 27 l-8 10 M39 27 l7 -14" stroke="${d}" stroke-width="3" stroke-linecap="round"/><circle cx="47" cy="11" r="3" fill="${l}" stroke="${d}"/><path d="M43 46 q12 -4 8 -16" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/>` + head(32, 17, 9) + (shiny ? '<circle cx="50" cy="20" r="1.6" fill="#fff"/><circle cx="14" cy="30" r="1.2" fill="#fff"/>' : ''));
}
// 絵の色を決めていない硬い素材は材質の色で
for (const m of STUFF_GROUP_BY_KEY['@solid'].members) SCULPT_COLOR[m] ??= STUFF_BY_KEY[m].color;
for (const size of ['small', 'large', 'grand']) for (const mat of Object.keys(SCULPT_COLOR)) BUILD[`sculpt_${size}_${mat}`] = sculptSvg(size, mat);
/** 汚れ（f:種類:濃さ）。1マスに重ねて描く */
export const FILTH_ART: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  const blot = (seed: number, n: number, col: string, op: number) => {
    const r = rand(seed);
    let b = '';
    for (let k = 0; k < n; k++) b += `<ellipse cx="${(6 + r() * 20).toFixed(1)}" cy="${(6 + r() * 20).toFixed(1)}" rx="${(1.5 + r() * 3.5).toFixed(1)}" ry="${(1 + r() * 2.5).toFixed(1)}" fill="${col}" opacity="${op}"/>`;
    return b;
  };
  out['dirt:1'] = svg(32, 32, blot(11, 5, '#6a4a2a', 0.55));
  out['dirt:2'] = svg(32, 32, blot(12, 11, '#5a3a20', 0.6));
  out['blood:1'] = svg(32, 32, blot(21, 4, '#a01818', 0.75));
  out['blood:2'] = svg(32, 32, blot(22, 9, '#8a1010', 0.8));
  return out;
})();
BUILD.table = svg(32, 32, `<rect x="2" y="6" width="28" height="18" rx="2" fill="${wood}" stroke="${woodDark}"/><path d="M4 11 H28 M4 17 H28" stroke="${woodDark}" stroke-width="0.6" opacity="0.6"/><rect x="4" y="24" width="3" height="6" fill="${woodDark}"/><rect x="25" y="24" width="3" height="6" fill="${woodDark}"/>`);
/** 大きいテーブル（w×h マス） */
function tableSvg(w: number, h: number): string {
  const W = w * 32, H = h * 32;
  let b = `<rect x="2" y="5" width="${W - 4}" height="${H - 10}" rx="3" fill="${wood}" stroke="${woodDark}"/>`;
  for (let y = 11; y < H - 8; y += 6) b += `<path d="M5 ${y} H${W - 5}" stroke="${woodDark}" stroke-width="0.6" opacity="0.5"/>`;
  b += `<rect x="${W / 2 - 7}" y="${H / 2 - 4}" width="14" height="6" rx="1" fill="#f4ead8" opacity="0.8"/>`; // テーブルクロス
  for (const x of [4, W - 7]) b += `<rect x="${x}" y="${H - 6}" width="3" height="6" fill="${woodDark}"/>`;
  return svg(W, H, b);
}
for (const [w, h] of [[2, 2], [2, 3], [3, 2], [3, 3]]) BUILD[`table_${w}x${h}`] = tableSvg(w, h);
// ソファ（ふわ毛の色で描く。材質の塗り分けで生地の色になる）: 背もたれが上、座面が下向き
BUILD.sofa = svg(32, 32, `<rect x="3" y="5" width="26" height="10" rx="4" fill="#d890a4" stroke="#a85870" stroke-width="0.9"/><rect x="2" y="10" width="6" height="16" rx="3" fill="#d890a4" stroke="#a85870" stroke-width="0.9"/><rect x="24" y="10" width="6" height="16" rx="3" fill="#d890a4" stroke="#a85870" stroke-width="0.9"/><rect x="7" y="13" width="18" height="12" rx="2.5" fill="#e8a8b8" stroke="#a85870" stroke-width="0.9"/><path d="M16 13.5 V24.5" stroke="#c87890" stroke-width="0.8"/><rect x="8.5" y="14.5" width="6" height="2" rx="1" fill="#f8d0dc"/><rect x="17.5" y="14.5" width="6" height="2" rx="1" fill="#f8d0dc"/><rect x="4" y="26" width="3" height="3" fill="#7a4858"/><rect x="25" y="26" width="3" height="3" fill="#7a4858"/>`);
// 絨毯（大きさごと）: ふさの付いた縁・内側の枠・真ん中の模様（ふわ毛の色で描く）
for (const [rw, rh] of RUG_SIZES) {
  const W = rw * 32, H = rh * 32, cx = W / 2, cy = H / 2, m = Math.min(W, H);
  let b = `<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="3" fill="#e8a8b8" stroke="#a85870" stroke-width="1.2"/>`;
  b += `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="2" fill="none" stroke="#c87890" stroke-width="2"/><rect x="12" y="12" width="${W - 24}" height="${H - 24}" fill="none" stroke="#f8d8e0" stroke-width="1" stroke-dasharray="3 2"/>`;
  const r = m * 0.22;
  b += `<path d="M${cx} ${cy - r} L${cx + r} ${cy} L${cx} ${cy + r} L${cx - r} ${cy} Z" fill="#d88aa0" stroke="#a85870" stroke-width="0.8"/><path d="M${cx} ${cy - r * 0.55} L${cx + r * 0.55} ${cy} L${cx} ${cy + r * 0.55} L${cx - r * 0.55} ${cy} Z" fill="#f8d8e0"/><circle cx="${cx}" cy="${cy}" r="${r * 0.18}" fill="#c87890"/>`;
  for (const [px, py] of [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]]) b += `<circle cx="${px}" cy="${py}" r="2.2" fill="#d88aa0"/>`;
  for (let x = 6; x <= W - 6; x += 4) b += `<path d="M${x} 3 v-2.4 M${x} ${H - 3} v2.4" stroke="#c87890" stroke-width="0.9"/>`;
  BUILD[`rug${rw}x${rh}`] = svg(W, H, b);
}
// 柱: 台座と柱頭のある四角い柱（屋根を支える。通れる）
BUILD.pillar = svg(32, 32, `<ellipse cx="16" cy="28" rx="9" ry="2.5" fill="#000" opacity="0.22"/><rect x="8" y="23" width="16" height="5" rx="1" fill="${woodDark}"/><rect x="11" y="6" width="10" height="18" fill="${wood}" stroke="${woodDark}" stroke-width="0.8"/><rect x="12.5" y="7" width="2.5" height="16" fill="${woodLight}" opacity="0.8"/><path d="M18.5 7 V23" stroke="${woodDark}" stroke-width="0.6" opacity="0.7"/><rect x="8" y="3" width="16" height="4" rx="1" fill="${woodDark}"/><rect x="9" y="3.6" width="14" height="1.4" fill="${woodLight}" opacity="0.7"/>`);
BUILD.chair = svg(32, 32, `<rect x="9" y="4" width="14" height="10" rx="2" fill="${woodDark}"/><rect x="11" y="6" width="10" height="2" fill="${wood}"/><rect x="8" y="14" width="16" height="9" rx="2" fill="${wood}" stroke="${woodDark}"/><rect x="9" y="23" width="2.5" height="6" fill="${woodDark}"/><rect x="20.5" y="23" width="2.5" height="6" fill="${woodDark}"/>`);
BUILD.spiketrap_ready = trapSvg(false);
BUILD.spiketrap_sprung = trapSvg(true);
for (const st of ['on', 'off', 'empty'] as const) BUILD[`guard_${st}`] = guardSvg(st);
for (const st of ['on', 'off', 'empty'] as const) BUILD[`torch_${st}`] = torchSvg(st);

/** 魔石錬成釜（2×2）: 鉄の大釜に紫の魔力が煮え立つ */
function manaforgeSvg(state: 'on' | 'off' | 'empty'): string {
  const lit = state === 'on';
  let b = '';
  if (lit) b += '<circle cx="32" cy="30" r="30" fill="#b48cff" opacity="0.18"/>';
  b += [[10, 56], [54, 56], [32, 60]].map(([x, y]) => `<rect x="${x - 4}" y="${y - 8}" width="8" height="8" rx="1.5" fill="#4a4a52" stroke="#2a2a30" stroke-width="0.8"/>`).join('');
  b += `<rect x="12" y="50" width="40" height="8" rx="2" fill="${lit ? '#f08a3a' : '#3a3036'}"/>`;
  if (lit) b += '<path d="M16 58 q3 -8 6 -2 q3 -9 6 2 q3 -7 6 0 q3 -9 6 0 q3 -6 6 0 Z" fill="#ffd84a" opacity="0.9"/>';
  b += '<path d="M6 22 Q6 54 32 54 Q58 54 58 22 Z" fill="#6a6e78" stroke="#383b42" stroke-width="1.4"/>';
  b += '<path d="M12 30 Q14 48 32 49" stroke="#8e939e" stroke-width="2" fill="none" opacity="0.7"/>';
  b += '<path d="M14 38 h36 M10 30 h44" stroke="#4e5158" stroke-width="1.2"/>';
  b += '<circle cx="32" cy="40" r="5" fill="#2e2a3a" stroke="#9b6cf0" stroke-width="1.2"/><path d="M32 36.5 L34.5 40 L32 43.5 L29.5 40 Z" fill="#c8a8ff"/>';
  b += '<ellipse cx="32" cy="22" rx="27" ry="8" fill="#55585f" stroke="#383b42" stroke-width="1.4"/>';
  b += `<ellipse cx="32" cy="22" rx="23" ry="6" fill="${state === 'empty' ? '#3a3540' : lit ? '#8a5ae0' : '#5a4a7a'}"/>`;
  if (lit) b += '<ellipse cx="26" cy="21" rx="7" ry="2" fill="#e8dcff" opacity="0.7"/><circle cx="38" cy="20" r="2.2" fill="#d8c4ff"/><circle cx="20" cy="23" r="1.4" fill="#d8c4ff"/><circle cx="33" cy="10" r="2.4" fill="#c8a8ff" opacity="0.7"/><circle cx="40" cy="4" r="1.6" fill="#c8a8ff" opacity="0.5"/><circle cx="26" cy="6" r="1.8" fill="#c8a8ff" opacity="0.55"/>';
  b += '<path d="M4 20 q-3 4 1 8 M60 20 q3 4 -1 8" stroke="#383b42" stroke-width="2" fill="none"/>';
  if (state === 'empty') b += '<circle cx="54" cy="8" r="5" fill="#d0544a" stroke="#fff" stroke-width="1.2"/><path d="M54 5 V9 M54 11 V11.3" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>';
  return svg(64, 64, b);
}
for (const st of ['on', 'off', 'empty'] as const) BUILD[`manaforge_${st}`] = manaforgeSvg(st);

/** 低出力魔力炉: 鉄の炉の中で液化マナが青く燃える */
function reactorSvg(state: 'on' | 'off' | 'empty'): string {
  const lit = state === 'on';
  let b = '<ellipse cx="16" cy="29" rx="12" ry="2.6" fill="#000" opacity="0.2"/>';
  if (lit) b += '<circle cx="16" cy="15" r="14" fill="#6ab8ff" opacity="0.22"/>';
  b += '<rect x="5" y="8" width="22" height="20" rx="3" fill="#6a6e78" stroke="#383b42" stroke-width="1.2"/>';
  b += '<rect x="5" y="8" width="22" height="4" rx="2" fill="#8e939e"/>';
  b += '<path d="M7 26 H25" stroke="#4e5158" stroke-width="1.4"/>';
  b += `<rect x="10" y="13" width="12" height="10" rx="5" fill="${lit ? '#2a5a9a' : '#2e2a3a'}" stroke="#383b42" stroke-width="1"/>`;
  if (lit) b += '<path d="M12 22 q1 -6 3 -3 q1 -6 2 0 q1 -5 3 -1 q1 3 0 4 Z" fill="#9ad8ff"/><circle cx="16" cy="19" r="1.6" fill="#ffffff" opacity="0.85"/>';
  else if (state === 'off') b += '<ellipse cx="16" cy="21" rx="4" ry="1.4" fill="#4a7ab8" opacity="0.7"/>';
  b += '<rect x="13" y="2" width="6" height="7" rx="1" fill="#55585f" stroke="#383b42" stroke-width="0.8"/>';
  if (lit) b += '<circle cx="15" cy="1.5" r="1.4" fill="#bfe4ff" opacity="0.8"/><circle cx="18" cy="0.8" r="1" fill="#bfe4ff" opacity="0.6"/>';
  b += '<circle cx="8" cy="10" r="0.9" fill="#383b42"/><circle cx="24" cy="10" r="0.9" fill="#383b42"/>';
  if (state === 'empty') b += '<circle cx="25" cy="6" r="4" fill="#d0544a" stroke="#fff" stroke-width="1"/><path d="M25 3.8 V6.6 M25 8 V8.2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>';
  return svg(32, 32, b);
}
for (const st of ['on', 'off', 'empty'] as const) BUILD[`manareactor_${st}`] = reactorSvg(st);

/** 安定魔力炉（2×2）: 鉄の大きな炉に魔法回路の帯、中央の水晶炉心が青く輝く */
function stableReactorSvg(state: 'on' | 'off' | 'empty'): string {
  const lit = state === 'on';
  let b = '<ellipse cx="32" cy="60" rx="28" ry="3.5" fill="#000" opacity="0.22"/>';
  if (lit) b += '<circle cx="32" cy="30" r="30" fill="#6ab8ff" opacity="0.2"/>';
  b += '<rect x="4" y="12" width="56" height="46" rx="6" fill="#5e626c" stroke="#33363d" stroke-width="1.6"/>';
  b += '<rect x="4" y="12" width="56" height="8" rx="4" fill="#80858f"/>';
  // 魔法回路の帯
  b += '<rect x="8" y="44" width="48" height="8" rx="2" fill="#2a4a54" stroke="#1a2e34" stroke-width="0.8"/>';
  b += `<path d="M11 48 h6 v-2 h5 v4 h6 v-2 h8 v2 h6 v-4 h5 v2 h6" stroke="${lit ? '#7af0ff' : '#4a7a84'}" stroke-width="1.1" fill="none"/>`;
  // 炉心
  b += `<circle cx="32" cy="30" r="12" fill="${lit ? '#1e4a8a' : '#262434'}" stroke="#33363d" stroke-width="1.6"/>`;
  b += `<path d="M32 20 L38 30 L32 40 L26 30 Z" fill="${lit ? '#9ad8ff' : state === 'off' ? '#4a6a98' : '#3a3648'}" stroke="${lit ? '#ffffff' : '#2a2838'}" stroke-width="0.9"/>`;
  b += `<path d="M32 20 L26 30 L32 28 Z" fill="#fff" opacity="${lit ? 0.6 : 0.15}"/>`;
  if (lit) b += '<circle cx="32" cy="30" r="15" fill="none" stroke="#9ad8ff" stroke-width="1" opacity="0.7"/>';
  // 煙突2本
  b += '<rect x="10" y="3" width="8" height="11" rx="1.5" fill="#4e5158" stroke="#33363d" stroke-width="0.9"/><rect x="46" y="3" width="8" height="11" rx="1.5" fill="#4e5158" stroke="#33363d" stroke-width="0.9"/>';
  if (lit) b += '<circle cx="13" cy="2" r="1.8" fill="#bfe4ff" opacity="0.8"/><circle cx="50" cy="1.5" r="1.6" fill="#bfe4ff" opacity="0.7"/>';
  for (const [x, y] of [[9, 24], [55, 24], [9, 38], [55, 38]]) b += `<circle cx="${x}" cy="${y}" r="1.2" fill="#33363d"/>`;
  if (state === 'empty') b += '<circle cx="54" cy="8" r="5" fill="#d0544a" stroke="#fff" stroke-width="1.2"/><path d="M54 5 V9 M54 11 V11.3" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>';
  return svg(64, 64, b);
}
for (const st of ['on', 'off', 'empty'] as const) BUILD[`stablereactor_${st}`] = stableReactorSvg(st);

/** 魔工学台: 金属の作業台に回路盤・ルーペ・液化マナの瓶 */
BUILD.magitechbench = svg(32, 32, '<rect x="2" y="5" width="28" height="18" rx="2" fill="#6a6e78" stroke="#383b42" stroke-width="0.8"/><rect x="2" y="5" width="28" height="3" fill="#8e939e"/>' +
  '<rect x="4" y="23" width="3" height="7" fill="#4e5158"/><rect x="25" y="23" width="3" height="7" fill="#4e5158"/>' +
  '<rect x="5" y="10" width="11" height="9" rx="1" fill="#2a5a4a" stroke="#1a3a30" stroke-width="0.6"/><path d="M6.5 13 h3 v3 h4 M8 11.5 v2 M12 17.5 v-3 h2" stroke="#d8c060" stroke-width="0.8" fill="none"/><circle cx="9.5" cy="16" r="0.9" fill="#d8c060"/>' +
  '<path d="M21 8 v3 q-3 2 -3 5 v3 q0 1.5 1.5 1.5 h5 q1.5 0 1.5 -1.5 v-3 q0 -3 -3 -5 v-3 Z" fill="#e8f4ff" fill-opacity="0.5" stroke="#5a7aa8" stroke-width="0.7"/><path d="M18.6 16 h7.8 v3 q0 1.2 -1.2 1.2 h-5.4 q-1.2 0 -1.2 -1.2 Z" fill="#4aa0f0"/>' +
  '<path d="M17 21.5 l3 -1" stroke="#9a6b3f" stroke-width="1.4"/><circle cx="27" cy="12" r="2.2" fill="none" stroke="#c8ccd6" stroke-width="1"/><path d="M28.5 13.5 l1.5 1.5" stroke="#9a6b3f" stroke-width="1.2"/>');


/** 魔導線: 隣の魔導線・魔力炉とつながる（mask: 1=下 2=左 4=右 8=上） */
function conduitSvg(mask: number): string {
  const segs: string[] = [];
  if (mask & 1) segs.push('M16 16 V32');
  if (mask & 2) segs.push('M16 16 H0');
  if (mask & 4) segs.push('M16 16 H32');
  if (mask & 8) segs.push('M16 16 V0');
  const d = segs.join(' ');
  let b = '';
  if (d) b += `<path d="${d}" stroke="#2a3a5a" stroke-width="5.5" stroke-linecap="butt"/><path d="${d}" stroke="#7a8aa8" stroke-width="3.4"/><path d="${d}" stroke="#9ad8ff" stroke-width="1.2" opacity="0.9"/>`;
  b += '<circle cx="16" cy="16" r="4" fill="#4a5a7a" stroke="#2a3a5a" stroke-width="1"/><circle cx="16" cy="16" r="1.8" fill="#9ad8ff"/>';
  return svg(32, 32, b);
}
for (let m = 0; m < 16; m++) BUILD[`conduit_${m}`] = conduitSvg(m);
BUILD.conduit = BUILD.conduit_6;
BUILD.manaantenna = svg(32, 32, '<ellipse cx="16" cy="28" rx="8" ry="2.6" fill="#000" opacity="0.2"/><path d="M10 29 L13 18 H19 L22 29 Z" fill="#6a6e78" stroke="#383b42" stroke-width="0.8"/><rect x="15" y="6" width="2" height="13" fill="#8e939e" stroke="#4e5158" stroke-width="0.5"/>' +
  '<path d="M8 12 q8 5 16 0" stroke="#9a9fa8" stroke-width="1.4" fill="none"/><path d="M10 8 q6 4 12 0" stroke="#9a9fa8" stroke-width="1.2" fill="none"/>' +
  '<circle cx="16" cy="4.5" r="3.2" fill="#9b6cf0" stroke="#e8dcff" stroke-width="0.8"/><circle cx="15" cy="3.6" r="1" fill="#fff"/>' +
  '<path d="M5 4 q-2 3 0 6 M27 4 q2 3 0 6" stroke="#c8a8ff" stroke-width="0.9" fill="none" opacity="0.8"/><circle cx="16" cy="23" r="1.6" fill="#c8a8ff"/>');
for (const [dev, col] of [['lamp', '#ffe27a'], ['climate', '#7ad8ff'], ['growth', '#8ef07a'], ['healing', '#ff9ad0'], ['fridge', '#bfeaff'], ['freezer', '#5a8ce8']] as const) {
  BUILD[`${dev}_on`] = deviceSvg(col, 'on');
  BUILD[`${dev}_off`] = deviceSvg(col, 'off');
  BUILD[`${dev}_empty`] = deviceSvg(col, 'empty');
}

// ---- ベッド（1×2）: 上から見た面（マットレス・枕・掛け布団）は「枕を上」にした向きで描いて回し、
// 頭板・足板・手前の側面は向きごとに描き足して立体感を出す。座標は枕のマスの中心が原点 ----
/** 掛け布団の範囲（枕を上にした向き。枕のマスの中心から。寝ている人の上に重ねる絵も同じ位置） */
export const BED_COVER = { x: -12, y: 6, w: 24, h: 36 };
const BED_COLORS = { normal: ['#7a8fd0', '#5a6fb0', '#9aaee6'], prisoner: ['#e6a85a', '#9a5a2a', '#f4c88a'] } as const;
type BedKind = keyof typeof BED_COLORS;
const bedWood = { top: '#c89058', face: '#8a5a30', dark: '#5e3c20', mid: '#a8723e' };

/** 掛け布団（0,0 が左上、BED_COVER の大きさ）。occupied: 中に人がいるふくらみ */
function blanketSvg(kind: BedKind, occupied = false): string {
  const [c, dark, light] = BED_COLORS[kind];
  const { w, h } = BED_COVER;
  let b = `<rect x="0" y="0" width="${w}" height="${h}" rx="3" fill="${c}"/>`;
  // 体のふくらみ（真ん中を明るく、両脇に影）
  b += `<path d="M1.5 6 Q${w / 2} ${occupied ? 3.5 : 5} ${w - 1.5} 6 V${h - 3} H1.5 Z" fill="${light}" opacity="${occupied ? 0.55 : 0.3}"/>`;
  b += `<rect x="0" y="0" width="2.4" height="${h}" rx="1.2" fill="${dark}" opacity="0.45"/><rect x="${w - 2.4}" y="0" width="2.4" height="${h}" rx="1.2" fill="${dark}" opacity="0.45"/>`;
  if (occupied) b += `<ellipse cx="${w / 2}" cy="${h * 0.45}" rx="${w * 0.3}" ry="${h * 0.3}" fill="${light}" opacity="0.35"/><path d="M${w * 0.28} ${h * 0.62} q${w * 0.22} 3 ${w * 0.44} 0" stroke="${dark}" stroke-width="0.7" fill="none" opacity="0.6"/>`;
  // 捕虜用はチェック柄
  if (kind === 'prisoner') b += [6, 12, 18].map((x) => `<path d="M${x} 5.5 V${h - 0.5}" stroke="${dark}" stroke-width="2" opacity="0.4"/>`).join('') + [12, 20, 28].map((y) => `<path d="M0.5 ${y} H${w - 0.5}" stroke="${dark}" stroke-width="2" opacity="0.4"/>`).join('');
  else b += `<path d="M5 ${h * 0.7} q3.5 -2 7 0 t7 0" stroke="${dark}" stroke-width="0.8" fill="none"/>`;
  // 折り返したシーツ
  b += `<rect x="0" y="0" width="${w}" height="5" rx="2" fill="#fbf8f0"/><path d="M0.6 5 H${w - 0.6}" stroke="${dark}" stroke-width="1.1"/><path d="M1 1.6 H${w - 1}" stroke="#e2dccf" stroke-width="0.6"/>`;
  return b;
}

/** 寝ている人の上に重ねる掛け布団 */
export function bedCoverSvg(kind: BedKind): string {
  return svg(BED_COVER.w, BED_COVER.h, blanketSvg(kind, true));
}

/** 上から見た面（枕を上にした向き。枕のマスの中心が原点） */
function bedTop(kind: BedKind): string {
  let b = `<rect x="-14.5" y="-14" width="29" height="60" rx="3" fill="${bedWood.mid}" stroke="${bedWood.dark}" stroke-width="1"/>`;
  b += `<rect x="-12" y="-10" width="24" height="53" rx="3" fill="#f4f0e6"/><rect x="-12" y="-10" width="24" height="53" rx="3" fill="none" stroke="#d8d0c0" stroke-width="0.6"/>`;
  b += `<rect x="-9.5" y="-8.5" width="19" height="11" rx="4.5" fill="#ffffff" stroke="#d0c8b8" stroke-width="0.7"/><path d="M-6 0.5 q6 1.8 12 0" stroke="#e0d8c8" stroke-width="0.8" fill="none"/><path d="M-7 -6 q7 -1.5 14 0" stroke="#ffffff" stroke-width="1" fill="none"/>`;
  b += `<g transform="translate(${BED_COVER.x} ${BED_COVER.y})">${blanketSvg(kind)}</g>`;
  return b;
}

/** ベッドの絵（rot: 足の向く方向 0=下 1=左 2=上 3=右） */
export function bedSvg(kind: BedKind, rot: number): string {
  const [, dark] = BED_COLORS[kind];
  const W = bedWood;
  if (rot === 3) return bedSvg(kind, 1).replace(/^(<svg[^>]*>)([\s\S]*)<\/svg>$/, `$1<g transform="matrix(-1 0 0 1 64 0)">$2</g></svg>`);
  if (rot === 0) {
    // 枕が上: 奥に高い頭板、手前に低い足板と掛け布団の垂れ
    let b = `<g transform="translate(16 16)">${bedTop(kind)}</g>`;
    b += `<rect x="3.5" y="56" width="25" height="3.5" fill="${dark}"/>`; // 掛け布団の垂れ（手前の側面）
    b += `<rect x="1" y="58" width="30" height="6" rx="1.2" fill="${W.face}" stroke="${W.dark}" stroke-width="0.8"/><rect x="1" y="57.2" width="30" height="2" rx="1" fill="${W.top}"/>`;
    b += `<path d="M1.5 1.5 Q16 -1.5 30.5 1.5 V9 H1.5 Z" fill="${W.face}" stroke="${W.dark}" stroke-width="0.8"/><path d="M2 1.8 Q16 -0.8 30 1.8 V3.6 Q16 1 2 3.6 Z" fill="${W.top}"/>`;
    b += [8, 16, 24].map((x) => `<path d="M${x} 4.5 V8.2" stroke="${W.dark}" stroke-width="0.8" opacity="0.7"/>`).join('');
    return svg(32, 64, b);
  }
  if (rot === 2) {
    // 枕が下: 奥に低い足板、手前に頭板の正面
    let b = `<g transform="translate(16 48) rotate(180)">${bedTop(kind)}</g>`;
    b += `<rect x="1.5" y="0.5" width="29" height="3.5" rx="1.2" fill="${W.top}" stroke="${W.dark}" stroke-width="0.8"/>`;
    b += `<rect x="1" y="57" width="30" height="7" rx="1.2" fill="${W.face}" stroke="${W.dark}" stroke-width="0.8"/><rect x="1" y="55.6" width="30" height="2.6" rx="1.2" fill="${W.top}" stroke="${W.dark}" stroke-width="0.6"/>`;
    b += [8, 16, 24].map((x) => `<path d="M${x} 59 V63" stroke="${W.dark}" stroke-width="0.8" opacity="0.7"/>`).join('');
    return svg(32, 64, b);
  }
  // 枕が右（rot 1）: 右に頭板、左に足板、手前（下）に側面
  let b = `<g transform="translate(48 16) rotate(90)">${bedTop(kind)}</g>`;
  b += `<rect x="${48 - BED_COVER.y - BED_COVER.h}" y="27" width="${BED_COVER.h}" height="2.6" fill="${dark}"/>`; // 掛け布団の垂れ
  b += `<rect x="1.5" y="28.5" width="61" height="3" rx="1" fill="${W.face}" stroke="${W.dark}" stroke-width="0.6"/>`; // 手前の枠
  b += `<rect x="0.5" y="1.5" width="4" height="29" rx="1.2" fill="${W.top}" stroke="${W.dark}" stroke-width="0.8"/><rect x="0.5" y="26" width="4" height="5" fill="${W.face}" stroke="${W.dark}" stroke-width="0.6"/>`;
  b += `<path d="M57 0.5 h5.5 a1 1 0 0 1 1 1 V30.5 h-6.5 Z" fill="${W.top}" stroke="${W.dark}" stroke-width="0.8"/><rect x="57" y="23" width="6.5" height="8" fill="${W.face}" stroke="${W.dark}" stroke-width="0.6"/>`;
  b += `<path d="M58.5 4 V20" stroke="${W.dark}" stroke-width="0.6" opacity="0.5"/>`;
  return svg(64, 32, b);
}

for (const kind of ['normal', 'prisoner'] as const) {
  const pre = kind === 'normal' ? 'bed' : 'bed_prisoner';
  for (let r = 0; r < 4; r++) BUILD[`${pre}_${r}`] = bedSvg(kind, r);
  BUILD[`${pre}cover`] = bedCoverSvg(kind);
  // アイコン用（正方形に縦長のベッドを収める）
  BUILD[pre] = svg(32, 32, `<svg x="8" y="0" width="16" height="32" viewBox="0 0 32 64">${bedSvg(kind, 0).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`);
}

function stoveSvg(on: boolean): string {
  let b = `<rect x="2" y="3" width="28" height="26" rx="3" fill="#5d5f68"/><rect x="2" y="3" width="28" height="4" rx="2" fill="#7d7f88"/>`;
  for (const x of [10, 22]) b += `<circle cx="${x}" cy="13" r="5" fill="#2b2b30"/><circle cx="${x}" cy="13" r="3" fill="none" stroke="#45454c" stroke-width="0.8"/>`;
  b += `<rect x="8" y="20" width="16" height="7" rx="1.5" fill="#2b2b30"/>`;
  if (on) {
    b += `<path d="M11 27 q2 -6 4 -2 q1 -5 3 0 q2 -4 3 2 Z" fill="#ff9a3c"/><path d="M14 27 q1 -3 2 -1 q1 -3 2 1 Z" fill="#ffe27a"/>`;
    b += `<ellipse cx="22" cy="10" rx="6" ry="3.5" fill="#c0c4cc"/><rect x="16" y="10" width="12" height="5" fill="#a8acb4"/><path d="M19 6 q1 -2 0 -4 M23 6 q1 -2 0 -4" stroke="#fff" stroke-width="0.8" opacity="0.7" fill="none"/>`;
  }
  return svg(32, 32, b);
}

function craftSvg(on: boolean): string {
  let b = `<rect x="2" y="5" width="28" height="18" rx="2" fill="#9a6b3f"/><rect x="2" y="5" width="28" height="3" fill="#b8854f"/><rect x="4" y="23" width="3" height="7" fill="${woodDark}"/><rect x="25" y="23" width="3" height="7" fill="${woodDark}"/>`;
  b += `<rect x="6" y="10" width="2.2" height="9" rx="1" fill="#6e4626" transform="rotate(-25 7 14)"/><rect x="3.8" y="8.5" width="7" height="3.4" rx="1" fill="#8a8d96" transform="rotate(-25 7 14)"/>`;
  b += `<path d="M16 10 l9 0 l-1 4 l-7 0 Z" fill="#d8c39a"/><circle cx="24" cy="18" r="2.5" fill="none" stroke="#8a8d96" stroke-width="1.2"/>`;
  if (on) b += `<path d="M20 16 l1 -3 l1 3 l3 1 l-3 1 l-1 3 l-1 -3 l-3 -1 Z" fill="#ffe27a"/>`;
  return svg(32, 32, b);
}

function troughSvg(k: number): string {
  let b = `<path d="M3 10 H29 L27 24 H5 Z" fill="#8a5a32" stroke="${woodDark}" stroke-width="1"/><path d="M5 12 H27 L25.5 22 H6.5 Z" fill="#5e3b1f"/>`;
  if (k > 0) {
    const top = 22 - k * 3.2;
    b += `<path d="M${6.5 - (22 - top) * 0.1} ${top} H${25.5 + (22 - top) * 0.1} L25.5 22 H6.5 Z" fill="#e6cf6a"/>`;
    for (let i = 0; i < k * 3; i++) b += `<path d="M${8 + ((i * 5) % 16)} ${top + 1} l1.5 -1" stroke="#c8a83a" stroke-width="0.8"/>`;
  }
  b += `<rect x="5" y="24" width="3" height="5" fill="${woodDark}"/><rect x="24" y="24" width="3" height="5" fill="${woodDark}"/>`;
  return svg(32, 32, b);
}

/** トゲ罠: 準備中は地面に目立たないトゲ、作動後は立ち上がったトゲ */
function trapSvg(sprung: boolean): string {
  let b = `<rect x="4" y="4" width="24" height="24" rx="3" fill="#6e5a44" opacity="0.55"/><rect x="4" y="4" width="24" height="24" rx="3" fill="none" stroke="#4a3a2a" stroke-width="1" stroke-dasharray="3 2"/>`;
  for (const [x, y] of [[10, 10], [22, 10], [16, 16], [10, 22], [22, 22]]) {
    b += sprung
      ? `<path d="M${x - 3} ${y + 3} L${x} ${y - 6} L${x + 3} ${y + 3} Z" fill="#c8ccd6" stroke="#5a5e68" stroke-width="0.7"/>`
      : `<path d="M${x - 2} ${y + 1.5} L${x} ${y - 1.5} L${x + 2} ${y + 1.5} Z" fill="#9aa0aa" stroke="#4a4e58" stroke-width="0.5"/>`;
  }
  return svg(32, 32, b);
}

/** 守りの魔晶: 石の台座＋鉄の輪＋赤い魔晶 */
function guardSvg(state: 'on' | 'off' | 'empty'): string {
  const lit = state === 'on';
  const col = '#ff6a5a';
  let b = '';
  if (lit) b += `<circle cx="16" cy="11" r="11" fill="${col}" opacity="0.22"/>`;
  b += `<path d="M7 30 L9 21 H23 L25 30 Z" fill="#7a7a84" stroke="#4a4a52" stroke-width="0.8"/><rect x="8" y="19" width="16" height="3" rx="1" fill="#9a9aa4"/>`;
  b += `<ellipse cx="16" cy="11" rx="9" ry="3.2" fill="none" stroke="#8a8f9a" stroke-width="1.6"/>`;
  b += `<path d="M16 1 L21 10 L16 19 L11 10 Z" fill="${lit ? col : '#7a6a6a'}" stroke="${lit ? '#ffffff' : '#55505a'}" stroke-width="0.8"/>`;
  b += `<path d="M16 1 L11 10 L16 8 Z" fill="#ffffff" opacity="${lit ? 0.55 : 0.2}"/>`;
  b += `<path d="M7 11 a9 3.2 0 0 0 18 0" fill="none" stroke="#b8bcc6" stroke-width="1.6"/>`;
  if (state === 'empty') b += `<circle cx="25" cy="6" r="4" fill="#d0544a" stroke="#fff" stroke-width="1"/><path d="M25 3.8 V6.6 M25 8 V8.2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`;
  return svg(32, 32, b);
}

/** たいまつ: 木の柄＋巻いた布＋炎（燃料切れは燃えかす） */
function torchSvg(state: 'on' | 'off' | 'empty'): string {
  let b = '<ellipse cx="16" cy="30" rx="5" ry="1.5" fill="#000" opacity="0.2"/>';
  if (state === 'on') b += '<circle cx="16" cy="9" r="10" fill="#ffb040" opacity="0.25"/>';
  b += '<path d="M14.6 30 L15.2 14 H16.8 L17.4 30 Z" fill="#8a5a30" stroke="#5a3a1c" stroke-width="0.6"/>';
  b += '<rect x="13.3" y="12" width="5.4" height="4.5" rx="1" fill="#c8a070" stroke="#6e4626" stroke-width="0.6"/><path d="M13.5 14 H18.5" stroke="#6e4626" stroke-width="0.5"/>';
  if (state === 'on') {
    b += '<path d="M16 2 q5 5 3 9 q-1 2 -3 2 q-2 0 -3 -2 q-2 -4 3 -9 Z" fill="#ff8a2a"/>';
    b += '<path d="M16 6 q2.5 3 1.5 5.2 q-0.6 1 -1.5 1 q-0.9 0 -1.5 -1 q-1 -2.2 1.5 -5.2 Z" fill="#ffe27a"/>';
  } else b += '<path d="M14 12 q2 -2 4 0" stroke="#3a3030" stroke-width="1.4" fill="none"/>';
  if (state === 'empty') b += `<circle cx="25" cy="6" r="4" fill="#d0544a" stroke="#fff" stroke-width="1"/><path d="M25 3.8 V6.6 M25 8 V8.2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`;
  return svg(32, 32, b);
}

function deviceSvg(col: string, state: 'on' | 'off' | 'empty'): string {
  const lit = state === 'on';
  let b = '';
  if (lit) b += `<circle cx="16" cy="12" r="11" fill="${col}" opacity="0.28"/>`;
  b += `<path d="M10 30 L12 20 H20 L22 30 Z" fill="#5a5a66"/><rect x="9" y="19" width="14" height="3" rx="1" fill="#74747e"/>`;
  b += `<path d="M16 2 L22 11 L16 20 L10 11 Z" fill="${lit ? col : '#7a7480'}" stroke="${lit ? '#ffffff' : '#55505a'}" stroke-width="0.8"/>`;
  b += `<path d="M16 2 L10 11 L16 9 Z" fill="#ffffff" opacity="${lit ? 0.55 : 0.2}"/>`;
  if (state === 'empty') b += `<circle cx="25" cy="6" r="4" fill="#d0544a" stroke="#fff" stroke-width="1"/><path d="M25 3.8 V6.6 M25 8 V8.2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`;
  return svg(32, 32, b);
}

// =====================================================================
// アイテム（地面に置かれた物）
// =====================================================================
const plate = (inner: string) => `<ellipse cx="16" cy="20" rx="11" ry="6.5" fill="#f4f0e6" stroke="#bdb4a2" stroke-width="0.8"/>${inner}`;
const bowl = (c: string, top = '') => `<path d="M6 17 h20 a10 8 0 0 1 -20 0 Z" fill="#e8dcc6" stroke="#a89a80" stroke-width="0.8"/><ellipse cx="16" cy="17" rx="10" ry="3" fill="${c}"/>${top}`;

/** 革（広げた獣の皮を2枚重ね） */
const hide = (c: string, d: string, l: string, extra = '') => {
  const one = (x: number, y: number, col: string) =>
    `<path d="M${x - 8} ${y - 4} q2 -3 4 -1 q4 -3 8 0 q2 -2 4 1 q-1 4 0 8 q-2 3 -4 1 q-4 3 -8 0 q-2 2 -4 -1 q1 -4 0 -8 Z" fill="${col}" stroke="${d}" stroke-width="0.8"/>`;
  return svg(32, 32, one(14, 15, l) + one(17, 19, c) + `<path d="M11 18 q6 2 12 0" stroke="${d}" stroke-width="0.5" fill="none" opacity="0.6"/>` + extra);
};
/** 地金の山（3本） */
const ingots = (c: string, d: string, l: string) =>
  svg(32, 32, [[9, 22], [19, 22], [14, 16]].map(([x, y]) => `<path d="M${x - 5} ${y + 3} L${x - 3} ${y - 2} H${x + 5} L${x + 7} ${y + 3} Z" fill="${c}" stroke="${d}" stroke-width="0.8"/><path d="M${x - 3} ${y - 2} H${x + 5} L${x + 4} ${y} H${x - 2} Z" fill="${l}"/>`).join(''));

export const ITEM_ART: Record<string, string> = {
  wood: svg(32, 32, [[9, 22], [16, 22], [12.5, 16]].map(([x, y]) =>
    `<rect x="${x - 3}" y="${y - 9}" width="6" height="14" rx="3" fill="#a0703c" stroke="#6e4626" stroke-width="0.8" transform="rotate(90 ${x} ${y})"/><circle cx="${x + 7}" cy="${y}" r="2.8" fill="#d8b080" stroke="#6e4626" stroke-width="0.6"/>`).join('')),
  stone: svg(32, 32, '<path d="M5 24 L8 15 L16 13 L18 24 Z" fill="#a9a9b0" stroke="#6e6e76"/><path d="M15 25 L17 17 L25 16 L28 25 Z" fill="#9a9aa2" stroke="#6e6e76"/><path d="M9 15 L16 13 L14 17 Z" fill="#c8c8cf"/>'),
  manastone: svg(32, 32, '<path d="M16 6 L22 16 L16 27 L10 16 Z" fill="#9b6cf0" stroke="#5a2cb0"/><path d="M16 6 L10 16 L16 14 Z" fill="#d8c4ff"/><path d="M22 18 L26 22 L23 27 L19 23 Z" fill="#b48cff" stroke="#5a2cb0" stroke-width="0.7"/>'),
  // 液化マナ: ガラス瓶に入った青く光る液体（2本）
  liquidmana: svg(32, 32, [[11, 0.9], [20, 1]].map(([x, k]) => `<g transform="translate(${x} 4) scale(${k})"><rect x="-2" y="0" width="4" height="4" rx="0.8" fill="#a07850"/><path d="M-2 4 V9 Q-7 12 -7 18 V22 Q-7 25 -4 25 H4 Q7 25 7 22 V18 Q7 12 2 9 V4 Z" fill="#e8f4ff" fill-opacity="0.45" stroke="#5a7aa8" stroke-width="0.9"/><path d="M-6.2 15 Q0 13 6.2 15 V22 Q6.2 24.2 4 24.2 H-4 Q-6.2 24.2 -6.2 22 Z" fill="#4aa0f0"/><path d="M-5 16 Q0 15 5 16" stroke="#bfe4ff" stroke-width="1" fill="none"/><circle cx="-2.5" cy="19" r="1" fill="#e8f6ff"/></g>`).join('') + '<circle cx="16" cy="18" r="11" fill="#6ab8ff" opacity="0.12"/>'),
  wool: svg(32, 32, [[11, 19], [19, 18], [15, 14], [15, 22], [21, 23], [10, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#f8f5ee" stroke="#d8d2c4" stroke-width="0.7"/>`).join('')),
  silver: svg(32, 32, [[12, 22], [20, 22], [16, 17]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="4" fill="#c8cdd6" stroke="#8a909c"/><ellipse cx="${x}" cy="${y - 0.6}" rx="3.6" ry="2.2" fill="#e8ecf2"/>`).join('')),
  berry: svg(32, 32, [[12, 18], [18, 17], [15, 22], [21, 22], [10, 23]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#c8304a"/><circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#ffa0b0"/>`).join('') + '<path d="M15 14 q2 -4 6 -4" stroke="#4f8a3c" stroke-width="1.2" fill="none"/>'),
  potato: svg(32, 32, '<ellipse cx="12" cy="20" rx="6" ry="4.5" fill="#c9a25a" stroke="#8a6a32"/><ellipse cx="20" cy="22" rx="5.5" ry="4" fill="#bf985a" stroke="#8a6a32"/><circle cx="10" cy="19" r="0.7" fill="#8a6a32"/><circle cx="21" cy="21" r="0.7" fill="#8a6a32"/>'),
  wheat: svg(32, 32, '<g transform="rotate(-20 16 18)">' + [-4, 0, 4].map((dx) => `<path d="M${16 + dx} 28 L${16 + dx * 0.4} 12" stroke="#c8a83a" stroke-width="1.2"/><ellipse cx="${16 + dx * 0.4}" cy="10" rx="2" ry="4" fill="#e6cf6a" stroke="#b89a3a" stroke-width="0.6"/>`).join('') + '<rect x="11" y="19" width="10" height="2.4" fill="#a05a2a"/></g>'),
  herb: svg(32, 32, [-4, 0, 4].map((dx) => `<path d="M${16 + dx} 27 q${dx} -7 ${dx * 0.3} -14" stroke="#3f8a4a" stroke-width="1.2" fill="none"/><ellipse cx="${16 + dx * 1.2}" cy="16" rx="2.6" ry="1.5" fill="#62b35a"/><ellipse cx="${16 + dx * 0.6}" cy="11" rx="2.2" ry="1.3" fill="#7ac86a"/>`).join('')),
  egg: svg(32, 32, '<ellipse cx="13" cy="20" rx="4.5" ry="5.6" fill="#fff3c4" stroke="#c8b47a"/><ellipse cx="20" cy="21" rx="4.2" ry="5.2" fill="#fff8dc" stroke="#c8b47a"/><ellipse cx="12" cy="18" rx="1.3" ry="2" fill="#fff" opacity="0.8"/>'),
  milk: svg(32, 32, '<path d="M13 8 h6 v4 l3 4 v11 a2 2 0 0 1 -2 2 h-8 a2 2 0 0 1 -2 -2 v-11 l3 -4 Z" fill="#e8f0ff" stroke="#8a9ab8"/><rect x="12.5" y="6" width="7" height="3" rx="1" fill="#6a8ad8"/><rect x="10" y="19" width="12" height="5" fill="#b8c8f0"/><circle cx="16" cy="21.5" r="1.4" fill="#fff8c0"/>'),
  soup: svg(32, 32, bowl('#e08a3c', '<circle cx="13" cy="17" r="1.2" fill="#f4d03f"/><circle cx="18" cy="16.5" r="1.2" fill="#6e9e3e"/>')),
  bread: svg(32, 32, plate('<path d="M8 19 a8 6 0 0 1 16 0 v1.5 a1 1 0 0 1 -1 1 h-14 a1 1 0 0 1 -1 -1 Z" fill="#d9a35e" stroke="#a06a2a" stroke-width="0.8"/><path d="M12 14.5 l1.5 2.5 M16 13.5 l1.5 2.5 M20 14.5 l1.5 2.5" stroke="#a06a2a" stroke-width="0.8"/>')),
  pie: svg(32, 32, plate('<path d="M7 20 a9 6 0 0 1 18 0 Z" fill="#e8b46a" stroke="#a8722a" stroke-width="0.8"/><path d="M10 18 h12 M12 15.5 h8" stroke="#b8456a" stroke-width="1.6"/>')),
  omelette: svg(32, 32, plate('<path d="M8 21 a8 5.5 0 0 1 16 -1 Z" fill="#f2d35a" stroke="#c8a830" stroke-width="0.8"/><path d="M14 16 q2 2 5 1" stroke="#d84a3a" stroke-width="1.4" fill="none" stroke-linecap="round"/>')),
  porridge: svg(32, 32, bowl('#f0eadc', '<circle cx="18" cy="16.5" r="1.3" fill="#c8304a"/>')),
  honey: svg(32, 32, '<path d="M10 11 h12 l1 3 v11 a3 3 0 0 1 -3 3 h-8 a3 3 0 0 1 -3 -3 v-11 Z" fill="#f0b030" stroke="#a8701a" stroke-width="0.9"/><path d="M9 11 h14 v-3 h-14 Z" fill="#c8884a" stroke="#7a5228" stroke-width="0.8"/><path d="M11 16 q5 3 10 0" stroke="#ffe08a" stroke-width="1.4" fill="none"/><rect x="12" y="19" width="8" height="5" rx="1" fill="#f8f0dc" opacity="0.85"/><path d="M14 21.5 h4" stroke="#a8701a" stroke-width="0.8"/>'),
  honeycake: svg(32, 32, plate('<path d="M8 20 v-5 h16 v5 Z" fill="#e8c88a" stroke="#a8722a" stroke-width="0.8"/><path d="M8 15 h16 v-2 a2 2 0 0 0 -2 -2 h-12 a2 2 0 0 0 -2 2 Z" fill="#f0b030" stroke="#a8701a" stroke-width="0.8"/><path d="M12 15 q0 3 1 3 q1 0 1 -3 M19 15 q0 2 1 2 q1 0 1 -2" fill="#f0b030"/>')),
  feast: svg(32, 32, plate('<ellipse cx="13" cy="18" rx="5" ry="3" fill="#d9a35e"/><circle cx="20" cy="18" r="3" fill="#e0603c"/><ellipse cx="17" cy="22" rx="4" ry="1.6" fill="#62b35a"/><circle cx="11" cy="21" r="1.4" fill="#c8304a"/>')),
  iron: svg(32, 32, [[9, 22], [19, 22], [14, 16]].map(([x, y]) => `<path d="M${x - 5} ${y + 3} L${x - 3} ${y - 2} H${x + 5} L${x + 7} ${y + 3} Z" fill="#8a8f9a" stroke="#4a4e58" stroke-width="0.8"/><path d="M${x - 3} ${y - 2} H${x + 5} L${x + 4} ${y} H${x - 2} Z" fill="#c4c8d2"/>`).join('')),
  // 珍しい鉱石: インゴット（ミスリル・ゴールド・アダマン）・原石（ヒスイ）
  lightleather: hide('#d8b088', '#a07850', '#f0d4b0'),
  tanned: hide('#a8683a', '#6e3e1e', '#cc9464'),
  heavyleather: hide('#6a4a34', '#3e2a1c', '#8e6a50'),
  humanleather: hide('#e0b8a0', '#a8806a', '#f4dcc8', '<path d="M14 15 q2 2 4 0" stroke="#8a5a4a" stroke-width="0.7" fill="none"/>'),
  leatherarmor: svg(32, 32, '<path d="M9 6 L16 8 L23 6 L27 11 L24 14 L24 28 H8 L8 14 L5 11 Z" fill="#a8683a" stroke="#5a3218" stroke-width="0.9"/><path d="M12.5 9 V22 M19.5 9 V22" stroke="#6e3e1e" stroke-width="0.6" stroke-dasharray="1.2 0.9"/><rect x="8" y="22" width="16" height="2.6" fill="#3a2418"/><rect x="15" y="22.2" width="2.2" height="2.2" fill="#c8a040"/><path d="M5 11 L9 6 L11 9 Z M27 11 L23 6 L21 9 Z" fill="#8a5028"/>'),
  mithril: ingots('#b4d4ee', '#4a6a90', '#eef8ff'),
  gold: ingots('#e8c040', '#8a6410', '#fff4b0'),
  adamant: ingots('#4a4c5e', '#16161e', '#9a9cb8'),
  jade: svg(32, 32, '<path d="M5 24 q1 -8 8 -10 q6 1 6 10 Z" fill="#5cb88a" stroke="#246a4a" stroke-width="0.8"/><path d="M15 25 q2 -9 8 -9 q5 2 4 9 Z" fill="#4aa87a" stroke="#246a4a" stroke-width="0.8"/><ellipse cx="11" cy="17" rx="2.2" ry="1.2" fill="#c8f4dc" opacity="0.85"/><ellipse cx="21" cy="19" rx="1.8" ry="1" fill="#c8f4dc" opacity="0.8"/>'),
  prosthetic: svg(32, 32, '<path d="M8 24 L20 12" stroke="#7a7f8a" stroke-width="6" stroke-linecap="round"/><path d="M8 24 L20 12" stroke="#b8c0cc" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="18" r="3" fill="#9b6cf0" stroke="#5a3aa0"/><path d="M20 12 l3 -5 M20 12 l5 -2 M20 12 l4 -4" stroke="#8a8f9a" stroke-width="2" stroke-linecap="round"/><circle cx="14" cy="18" r="1.2" fill="#e0d0ff"/>'),
  salve: svg(32, 32, '<rect x="9" y="13" width="14" height="14" rx="3" fill="#e8f4ea" stroke="#6a9a7a"/><rect x="8" y="9" width="16" height="5" rx="1.5" fill="#6ac08a" stroke="#3a8a5a"/><path d="M13 20 h6 M16 17 v6" stroke="#d0544a" stroke-width="2" stroke-linecap="round"/>'),
  sword: svg(32, 32, '<g transform="rotate(-45 16 16)"><path d="M14.4 2 L16 0.5 L17.6 2 V21 H14.4 Z" fill="#d8dde6" stroke="#6a707c" stroke-width="0.7"/><path d="M16 2 V20" stroke="#9aa0ac" stroke-width="0.6"/><rect x="9.5" y="20" width="13" height="2.6" rx="1" fill="#5a5e68"/><rect x="14.8" y="22.4" width="2.4" height="6" fill="#6e4626"/><circle cx="16" cy="29.2" r="1.4" fill="#5a5e68"/></g>'),
  crossbow: svg(32, 32, '<g transform="rotate(-35 16 16)"><rect x="14.8" y="6" width="2.6" height="22" rx="1" fill="#8a5a32" stroke="#5e3b1f" stroke-width="0.6"/><path d="M5 11 q11 -6 22 0" stroke="#7a7f8a" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M5 11 L16 15 L27 11" stroke="#f4f0e6" stroke-width="0.7" fill="none"/><path d="M16 4 V15" stroke="#c8ccd6" stroke-width="1"/></g>'),
  plate: svg(32, 32, '<path d="M8 7 H24 L26.5 13 L24 28 H8 L5.5 13 Z" fill="#9aa0ac" stroke="#4a4e58"/><path d="M8 7 L11 15 H21 L24 7" fill="#c4c8d2" stroke="#4a4e58" stroke-width="0.8"/><path d="M16 15 V28" stroke="#6a707c" stroke-width="0.8"/>' + [19, 23].map((y) => `<path d="M7.5 ${y} H24.5" stroke="#6a707c" stroke-width="0.8"/>`).join('') + '<circle cx="12" cy="20" r="0.9" fill="#4a4e58"/><circle cx="20" cy="20" r="0.9" fill="#4a4e58"/>'),
  club: svg(32, 32, '<g transform="rotate(-40 16 16)"><path d="M14.6 29 L14.2 13 Q13 4 16 3 Q19.5 4 18.2 13 L17.6 29 Z" fill="#a8743e" stroke="#5e3b1f" stroke-width="0.8"/><circle cx="15.2" cy="8" r="0.9" fill="#5e3b1f"/><circle cx="17.2" cy="11" r="0.8" fill="#5e3b1f"/><rect x="14.4" y="23" width="3.4" height="2" fill="#d8c8a0"/></g>'),
  knife: svg(32, 32, '<g transform="rotate(-45 16 16)"><path d="M14.6 18 V6 Q16 2.5 18 5 V18 Z" fill="#c8ccd0" stroke="#6a707c" stroke-width="0.7"/><rect x="13" y="17.6" width="6.4" height="1.8" rx="0.8" fill="#6a5a4a"/><rect x="14.8" y="19.2" width="2.8" height="8" rx="1" fill="#8a5a32" stroke="#5e3b1f" stroke-width="0.5"/></g>'),
  spear: svg(32, 32, '<g transform="rotate(-40 16 16)"><rect x="15.1" y="9" width="1.8" height="22" rx="0.8" fill="#a07848" stroke="#6e4626" stroke-width="0.4"/><path d="M16 1 L18.6 8 L16 10.5 L13.4 8 Z" fill="#9a9aa4" stroke="#5e5e66" stroke-width="0.7"/><path d="M14.8 10.5 h2.4 v1.6 h-2.4 Z" fill="#c9a46a"/></g>'),
  smallbow: svg(32, 32, '<path d="M12 8 q10 8 0 16" stroke="#b08a5a" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M12 8 L12 24" stroke="#f4f0e6" stroke-width="0.7"/><path d="M8 16 H22" stroke="#8a6a3a" stroke-width="1"/><path d="M22 16 l-2.4 -1.6 v3.2 Z" fill="#9a9aa4"/>'),
  twigstaff: svg(32, 32, '<g transform="rotate(-30 16 16)"><path d="M16 30 Q15 20 16.2 9 Q17 6 15.4 3" stroke="#7a5a32" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M16.2 12 Q19.5 10 20.5 7" stroke="#7a5a32" stroke-width="1.3" fill="none" stroke-linecap="round"/><ellipse cx="21" cy="6.5" rx="2" ry="1.2" fill="#8ac05a"/><circle cx="15.4" cy="3.6" r="2" fill="#b48cff" stroke="#6a3cc0" stroke-width="0.6"/></g>'),
  sword_wood: svg(32, 32, '<g transform="rotate(-45 16 16)"><rect x="14.5" y="3" width="3" height="18" rx="1.2" fill="#d8b080" stroke="#8a6a3a" stroke-width="0.7"/><rect x="10" y="20" width="12" height="2.5" rx="1" fill="#8a5a32"/><rect x="14.8" y="22" width="2.4" height="6" fill="#6e4626"/></g>'),
  hammer: svg(32, 32, '<g transform="rotate(-35 16 16)"><rect x="15" y="9" width="2.4" height="20" fill="#8a5a32"/><rect x="9" y="4" width="14" height="8" rx="1.5" fill="#9a9aa4" stroke="#6e6e76"/></g>'),
  shortbow: svg(32, 32, '<path d="M10 5 q14 11 0 22" stroke="#9a6a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M10 5 L10 27" stroke="#f4f0e6" stroke-width="0.7"/>'),
  longbow: svg(32, 32, '<path d="M9 2 q18 14 0 28" stroke="#c9a46a" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M9 2 L9 30" stroke="#fff" stroke-width="0.7"/><circle cx="17" cy="16" r="2" fill="#f8f5ee"/>'),
  staff: svg(32, 32, '<g transform="rotate(-30 16 16)"><rect x="15" y="9" width="2.4" height="21" rx="1" fill="#6e4626"/><path d="M16.2 2 L20 7 L16.2 12 L12.4 7 Z" fill="#9b6cf0" stroke="#5a2cb0" stroke-width="0.8"/><circle cx="16.2" cy="7" r="5.5" fill="#b48cff" opacity="0.25"/></g>'),
  coat: svg(32, 32, '<path d="M10 7 L16 9 L22 7 L28 13 L24 16 L23 28 H9 L8 16 L4 13 Z" fill="#f0ece0" stroke="#bdb4a2"/><path d="M16 9 V28" stroke="#bdb4a2"/><circle cx="17.5" cy="15" r="0.9" fill="#a8722a"/><circle cx="17.5" cy="21" r="0.9" fill="#a8722a"/>'),
  plate_wood: svg(32, 32, '<path d="M8 7 H24 L26 13 L24 28 H8 L6 13 Z" fill="#9a6a3a" stroke="#5e3b1f"/>' + [11, 16, 21].map((y) => `<path d="M7.5 ${y} H24.5" stroke="#5e3b1f" stroke-width="0.8"/>`).join('') + '<rect x="12" y="4" width="8" height="4" rx="2" fill="#7a4a2a"/>'),
  charm: svg(32, 32, '<path d="M16 6 V10" stroke="#c88aa8" stroke-width="1.2"/><rect x="10" y="10" width="12" height="16" rx="3" fill="#ff9ad0" stroke="#c0507a"/><path d="M13 15 h6 M13 18 h6 M13 21 h4" stroke="#fff" stroke-width="1"/>'),
  feather: svg(32, 32, '<path d="M8 28 C10 16 18 6 26 4 C24 12 18 22 8 28 Z" fill="#9fe0ff" stroke="#5aa8d0"/><path d="M8 28 L24 6" stroke="#5aa8d0" stroke-width="0.8"/>'),
  ring: svg(32, 32, '<circle cx="16" cy="19" r="7" fill="none" stroke="#e6c35a" stroke-width="3"/><path d="M16 7 L19.5 11.5 L16 15 L12.5 11.5 Z" fill="#b48cff" stroke="#6a3cc0" stroke-width="0.8"/>'),
};

/** 梱包した家具: 木箱の上に中身の絵 */
export function packSvg(inner: string | undefined): string {
  // 中身の svg の幅・高さを差し替えて小さく入れ子にする（属性が重なると壊れるので消してから付ける）
  const body = inner ? inner.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 x="7" y="4" width="18" height="18"') : '';
  return svg(32, 32, `<rect x="4" y="12" width="24" height="17" rx="2" fill="#c49a62" stroke="#7a5530" stroke-width="1.2"/><path d="M4 18 H28 M4 24 H28" stroke="#9a7044" stroke-width="0.9"/><path d="M6 14 L26 27 M26 14 L6 27" stroke="#9a7044" stroke-width="0.7" opacity="0.6"/>${body}`);
}

export const MONSTER: Record<string, string> = {
  ogre: svg(32, 32, '<ellipse cx="16" cy="30" rx="11" ry="2" fill="#000" opacity="0.22"/><rect x="9" y="22" width="5" height="8" rx="2" fill="#7a4a3a"/><rect x="18" y="22" width="5" height="8" rx="2" fill="#7a4a3a"/><path d="M6 14 q10 -6 20 0 l1 10 q-11 4 -22 0 Z" fill="#9a5a4a" stroke="#4a2a22" stroke-width="0.9"/><path d="M8 22 h16 l-1 3 h-14 Z" fill="#6a4a2a"/><circle cx="16" cy="10" r="6.5" fill="#a8645a" stroke="#4a2a22" stroke-width="0.9"/><path d="M11.5 5.5 l-1.5 -4 l3.5 2.5 Z M20.5 5.5 l1.5 -4 l-3.5 2.5 Z" fill="#f0e6c8" stroke="#8a7a5a" stroke-width="0.5"/><path d="M12.5 9 l2.5 1 M19.5 9 l-2.5 1" stroke="#2a1a18" stroke-width="1"/><circle cx="13.8" cy="10.6" r="0.9" fill="#ffd84a"/><circle cx="18.2" cy="10.6" r="0.9" fill="#ffd84a"/><path d="M13 14 h6" stroke="#2a1a18" stroke-width="0.9"/><path d="M14 14 l0.6 1.4 M18 14 l-0.6 1.4" stroke="#fff" stroke-width="0.8"/><g transform="rotate(25 27 18)"><rect x="25.5" y="10" width="3" height="16" rx="1.4" fill="#7a5232" stroke="#4a2e1a" stroke-width="0.6"/><circle cx="27" cy="11" r="3" fill="#8a6242" stroke="#4a2e1a" stroke-width="0.6"/></g>'),
  slime: svg(32, 32, '<ellipse cx="16" cy="29" rx="11" ry="2.4" fill="#000" opacity="0.2"/><path d="M4 26 q0 -14 12 -16 q12 2 12 16 q-12 4 -24 0 Z" fill="#7ad86a" stroke="#2f8a2e" stroke-width="1" opacity="0.92"/><ellipse cx="11" cy="16" rx="3" ry="2" fill="#ffffff" opacity="0.55"/><circle cx="12" cy="21" r="1.8" fill="#1a2a1a"/><circle cx="20" cy="21" r="1.8" fill="#1a2a1a"/><path d="M14 24.5 q2 1.5 4 0" stroke="#1a2a1a" stroke-width="0.8" fill="none"/>'),
  wolf: svg(32, 32, '<ellipse cx="16" cy="29" rx="12" ry="2.2" fill="#000" opacity="0.2"/><path d="M3 17 q-2 -4 1 -6 q1 3 3 4" fill="#7a7480"/><ellipse cx="14" cy="19" rx="10" ry="6" fill="#7a7480" stroke="#3a3440" stroke-width="0.8"/><rect x="7" y="23" width="3" height="6" rx="1" fill="#6a6470"/><rect x="18" y="23" width="3" height="6" rx="1" fill="#6a6470"/><circle cx="24" cy="14" r="5.5" fill="#7a7480" stroke="#3a3440" stroke-width="0.8"/><path d="M27 15 l4 1.5 l-4 1.8 Z" fill="#6a6470"/><path d="M21 10 l1 -5 l3 4 Z M25 9.5 l2 -4.5 l1.5 5 Z" fill="#5a5460"/><circle cx="25.5" cy="13.5" r="1" fill="#ffd84a"/><path d="M8 17 q4 -2 9 0" stroke="#a8a2ae" stroke-width="1" fill="none"/>'),
};

export const ANIMAL_ART: Record<string, string> = {
  piyo: svg(32, 32, '<ellipse cx="16" cy="29" rx="8" ry="1.8" fill="#000" opacity="0.2"/><circle cx="15" cy="19" r="9" fill="#ffd84a" stroke="#c8a020" stroke-width="0.8"/><path d="M5 17 q-2 -3 1 -4 q0 2 2 3" fill="#ffd84a"/><ellipse cx="12" cy="21" rx="4" ry="2.6" fill="#f4c430"/><circle cx="19.5" cy="16" r="1.4" fill="#2a2018"/><circle cx="19.9" cy="15.6" r="0.4" fill="#fff"/><path d="M23 18 l5 1.2 l-5 1.6 Z" fill="#f0902a"/><path d="M13 28 v2 M17 28 v2" stroke="#f0902a" stroke-width="1.2"/><path d="M15 10 q1 -3 3 -2" stroke="#c8a020" stroke-width="1" fill="none"/>'),
  moongoat: svg(32, 32, '<ellipse cx="16" cy="29.5" rx="11" ry="1.8" fill="#000" opacity="0.2"/><ellipse cx="14" cy="19" rx="10" ry="6.5" fill="#d8dce8" stroke="#6a6f80" stroke-width="0.8"/><rect x="7" y="23" width="2.6" height="6.5" rx="1" fill="#b8bcc8"/><rect x="18" y="23" width="2.6" height="6.5" rx="1" fill="#b8bcc8"/><circle cx="24.5" cy="13" r="5" fill="#d8dce8" stroke="#6a6f80" stroke-width="0.8"/><path d="M22 9 q-1 -6 -5 -6 q3 2 3 6 Z M25.5 8.5 q2 -5 6 -4 q-3 1.5 -4 5 Z" fill="#c9b57a"/><circle cx="26" cy="12.5" r="1" fill="#2a2018"/><path d="M26 17 q0 3 -1 4" stroke="#b8bcc8" stroke-width="1.4"/><path d="M12 16 a3 3 0 1 0 2.5 4.5 a2.4 2.4 0 1 1 -2.5 -4.5 Z" fill="#fff6c0"/>'),
  cloudsheep: svg(32, 32, '<ellipse cx="16" cy="29.5" rx="11" ry="1.8" fill="#000" opacity="0.2"/><rect x="9" y="23" width="2.6" height="6.5" rx="1" fill="#6a5f58"/><rect x="19" y="23" width="2.6" height="6.5" rx="1" fill="#6a5f58"/>' +
    [[9, 18], [15, 15], [21, 17], [12, 22], [19, 22], [6, 21]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="#fafafa" stroke="#dcdcdc" stroke-width="0.6"/>`).join('') +
    '<ellipse cx="26" cy="16" rx="4" ry="4.6" fill="#6a5f58"/><circle cx="27.3" cy="15.4" r="0.9" fill="#fff"/><path d="M23.5 13 q-2 -1 -2.5 1" stroke="#6a5f58" stroke-width="1.6" fill="none"/>'),
};

// =====================================================================
// 狩猟・解体・弔い（解体場・火葬場・お墓・お肉・死体・野生の獲物）
// =====================================================================
/** 解体場（横2×縦1。縦向きは別の絵） */
function butcherSvg(vertical: boolean): string {
  const body = `<rect x="2" y="5" width="60" height="22" rx="2" fill="#8a6a48" stroke="#4e3a26" stroke-width="1"/><rect x="2" y="5" width="60" height="4" fill="#a8845e"/>` +
    `<rect x="7" y="11" width="26" height="12" rx="1.5" fill="#d8c8b0" stroke="#8a7a60" stroke-width="0.8"/><path d="M10 15 h20 M10 19 h14" stroke="#c0a888" stroke-width="0.8"/>` +
    `<path d="M40 10 h12 l2 5 h-14 Z" fill="#c8ccd4" stroke="#6a6e78" stroke-width="0.8"/><rect x="51" y="9" width="6" height="3" rx="1" fill="#6e4626"/>` +
    `<path d="M40 19 l9 0 l-1.5 4 l-6 0 Z" fill="#c8564a" stroke="#8a2a24" stroke-width="0.7"/><circle cx="56" cy="21" r="2.4" fill="#b0484a" opacity="0.7"/>` +
    `<rect x="5" y="26" width="3" height="5" fill="#6e4e30"/><rect x="56" y="26" width="3" height="5" fill="#6e4e30"/>`;
  return vertical ? svg(32, 64, `<g transform="translate(32 0) rotate(90)">${body}</g>`) : svg(64, 32, body);
}
BUILD.butcher = butcherSvg(false);
BUILD.butcher_v = butcherSvg(true);
/** 裁縫台（横2×縦1）: 布と糸巻き、はさみ、ミシン */
function sewSvg(vertical: boolean): string {
  const body = `<rect x="2" y="5" width="60" height="22" rx="2" fill="#b0845a" stroke="#6e4626" stroke-width="1"/><rect x="2" y="5" width="60" height="4" fill="#c89a6a"/>` +
    `<path d="M6 11 h22 l-2 12 h-20 Z" fill="#f0c8d8" stroke="#b08898" stroke-width="0.7"/><path d="M8 15 h16 M8 19 h12" stroke="#d8a0b8" stroke-width="0.7" stroke-dasharray="1.5 1"/>` +
    `<rect x="34" y="10" width="14" height="9" rx="2" fill="#3a3a48" stroke="#22222a" stroke-width="0.7"/><rect x="44" y="14" width="3" height="9" fill="#3a3a48"/><circle cx="37" cy="14" r="1.4" fill="#d8c060"/>` +
    `<rect x="52" y="10" width="5" height="7" rx="1" fill="#5aa0d0" stroke="#2a6a9a" stroke-width="0.6"/><path d="M52 12 h5 M52 14 h5" stroke="#8ac8f0" stroke-width="0.6"/>` +
    `<path d="M52 21 l5 4 M57 21 l-5 4" stroke="#8a8d96" stroke-width="0.9"/><circle cx="51.5" cy="20.5" r="1.1" fill="none" stroke="#c84a4a" stroke-width="0.6"/><circle cx="57.5" cy="20.5" r="1.1" fill="none" stroke="#c84a4a" stroke-width="0.6"/>` +
    `<rect x="5" y="26" width="3" height="5" fill="${woodDark}"/><rect x="56" y="26" width="3" height="5" fill="${woodDark}"/>`;
  return vertical ? svg(32, 64, `<g transform="translate(32 0) rotate(90)">${body}</g>`) : svg(64, 32, body);
}
BUILD.sewbench = sewSvg(false);
BUILD.sewbench_v = sewSvg(true);
BUILD.crematorium = svg(64, 64, '<rect x="3" y="8" width="58" height="52" rx="4" fill="#8a8a92" stroke="#4e4e56" stroke-width="1.2"/>' +
  [14, 26, 38, 50].map((y, i) => (i % 2 ? [3, 21, 39] : [12, 30, 48]).map((x) => `<rect x="${x}" y="${y}" width="16" height="10" rx="1.2" fill="#9a9aa2" stroke="#6a6a72" stroke-width="0.6"/>`).join('')).join('') +
  '<rect x="16" y="22" width="32" height="26" rx="13" fill="#2a2228" stroke="#4e4e56" stroke-width="1.5"/><path d="M24 46 q4 -14 8 -6 q3 -12 8 6 Z" fill="#f08a3a"/><path d="M28 46 q3 -8 5 -3 q2 -6 4 3 Z" fill="#ffd84a"/>' +
  '<rect x="44" y="0" width="10" height="14" fill="#6a6a72" stroke="#4e4e56"/><circle cx="49" cy="-1" r="3" fill="#b8b8c0" opacity="0.6"/>');
BUILD.grave_empty = svg(32, 32, '<rect x="5" y="6" width="22" height="22" rx="3" fill="#6a5238" stroke="#4a3a28" stroke-width="1"/><rect x="8" y="9" width="16" height="16" rx="2" fill="#3a2a1e"/><path d="M27 10 q4 2 3 8 q-1 4 -4 5 Z" fill="#8a6a48" stroke="#4a3a28" stroke-width="0.7"/><path d="M22 4 l2 10" stroke="#8a6a48" stroke-width="1.6"/><path d="M20 4 h6 l-1 -2 h-4 Z" fill="#9a9aa2"/>');
BUILD.grave_full = svg(32, 32, '<ellipse cx="16" cy="21" rx="11" ry="7.5" fill="#7a5c3c" stroke="#4a3a28" stroke-width="1"/><ellipse cx="15" cy="19" rx="7" ry="3.5" fill="#8e6c48"/><rect x="11" y="2" width="10" height="13" rx="4" fill="#a8a8b0" stroke="#5e5e66" stroke-width="1"/><path d="M14 7 h4 M16 5 v6" stroke="#6e6e76" stroke-width="1.1"/><circle cx="9" cy="24" r="1.6" fill="#f0a0c0"/><circle cx="24" cy="23" r="1.4" fill="#ffffff"/><circle cx="24" cy="23" r="0.6" fill="#ffd84a"/>');

const meatPiece = (x: number, y: number, c: string, d: string) =>
  `<path d="M${x - 6} ${y} q0 -5 6 -5 q7 0 7 5 q0 4 -6 4 q-7 0 -7 -4 Z" fill="${c}" stroke="${d}" stroke-width="0.8"/><path d="M${x - 2} ${y - 2} q3 2 6 0" stroke="#f4e0d8" stroke-width="1.1" fill="none"/>`;
ITEM_ART.meat = svg(32, 32, meatPiece(13, 21, '#c8564a', '#7a2a24') + meatPiece(19, 16, '#d0645a', '#7a2a24'));
ITEM_ART.humanmeat = svg(32, 32, meatPiece(13, 21, '#b0484a', '#5a1a1e') + meatPiece(19, 16, '#a8404a', '#5a1a1e') + '<circle cx="25" cy="24" r="3.4" fill="#2a2228"/><path d="M23.6 22.6 l2.8 2.8 M26.4 22.6 l-2.8 2.8" stroke="#fff" stroke-width="0.9"/>');
const mealPlate = '<ellipse cx="16" cy="22" rx="12" ry="6" fill="#f4f0e6" stroke="#b8b0a0" stroke-width="0.8"/><ellipse cx="16" cy="21.5" rx="8" ry="3.6" fill="#e8e2d4"/>';
const meatballs = mealPlate + [[12, 19], [19, 19], [15.5, 15.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#9a5a3a" stroke="#5e3420" stroke-width="0.7"/><circle cx="${x - 1}" cy="${y - 1.2}" r="1" fill="#c8845a"/>`).join('') + '<path d="M9 21 q7 3 14 0" stroke="#c8402a" stroke-width="1.2" fill="none"/>';
const steak = mealPlate + '<path d="M8 20 q1 -7 9 -6 q8 1 7 6 q-1 4 -8 4 q-8 0 -8 -4 Z" fill="#8a3a2a" stroke="#4e1a14" stroke-width="0.8"/><path d="M11 18 l9 3 M13 16 l8 3" stroke="#5e2418" stroke-width="0.9"/><circle cx="23" cy="22" r="1.6" fill="#62b35a"/><circle cx="9" cy="23" r="1.4" fill="#e6cf6a"/>';
const humanMark = '<circle cx="26" cy="9" r="4" fill="#2a2228"/><path d="M24.3 7.3 l3.4 3.4 M27.7 7.3 l-3.4 3.4" stroke="#fff" stroke-width="1"/>';
ITEM_ART.meatball = svg(32, 32, meatballs);
ITEM_ART.meatball_h = svg(32, 32, meatballs + humanMark);
ITEM_ART.steak = svg(32, 32, steak);
ITEM_ART.steak_h = svg(32, 32, steak + humanMark);

// ---------- 作物の整理で増えた食材・料理・デザート ----------
const sack = (body: string, top: string) => `<path d="M9 13 q-3 6 -2 12 q1 3 9 3 q8 0 9 -3 q1 -6 -2 -12 Z" fill="${body}" stroke="#8a7050" stroke-width="0.9"/><path d="M10 13 q6 -3 12 0 l-1 -3 q-5 -2 -10 0 Z" fill="#c8a878" stroke="#8a7050" stroke-width="0.7"/><ellipse cx="16" cy="13" rx="6" ry="1.8" fill="${top}"/>`;
ITEM_ART.rice = svg(32, 32, sack('#d8c49a', '#fbf8ee') + [[13, 12.5], [16, 12], [19, 12.6], [15, 13.6], [18, 13.8]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1" ry="0.55" fill="#fff" stroke="#d8d0b8" stroke-width="0.3"/>`).join('') + '<path d="M12 20 q4 3 8 0" stroke="#8a7050" stroke-width="0.8" fill="none"/>');
ITEM_ART.flour = svg(32, 32, sack('#f4ecdc', '#ffffff') + '<circle cx="21" cy="10" r="1.6" fill="#fff" opacity="0.8"/><circle cx="23.5" cy="8" r="1" fill="#fff" opacity="0.6"/><path d="M13 19 l3 -2 l3 2 l-3 4 Z" fill="#e6cf6a" stroke="#b89a3a" stroke-width="0.5"/>');
const pod = (x: number, y: number, r: number) => `<g transform="rotate(${r} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="4" ry="6.5" fill="#c06a2a" stroke="#6a3418" stroke-width="0.8"/>${[-2, 0, 2].map((dx) => `<path d="M${x + dx} ${y - 5.5} q${dx * 0.6} 5.5 0 11" stroke="#8a4418" stroke-width="0.6" fill="none"/>`).join('')}<ellipse cx="${x - 1.4}" cy="${y - 2}" rx="1" ry="2" fill="#e8945a" opacity="0.7"/></g>`;
ITEM_ART.cacao = svg(32, 32, pod(12, 19, -25) + pod(20, 19, 20));
// 牧草: 束ねた干し草
ITEM_ART.hay = svg(32, 32, `<ellipse cx="16" cy="27" rx="11" ry="2.5" fill="#000" opacity="0.15"/><path d="M6 26 q2 -14 10 -16 q8 2 10 16 Z" fill="#c8c860" stroke="#8a8a3a" stroke-width="0.9"/>${[[9, 24, 12, 13], [13, 26, 15, 11], [17, 26, 18, 11], [21, 25, 21, 13], [11, 20, 16, 12], [20, 20, 17, 12]].map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#a8a84a" stroke-width="0.7"/>`).join('')}<path d="M7.5 20 q8.5 3 17 0" stroke="#8a5a2a" stroke-width="1.6" fill="none"/>`);
/** 布の反物（巻いた布2本）。extra は模様 */
const bolt = (c: string, d: string, l: string, extra = '') =>
  svg(32, 32, [[11, 19], [20, 15]].map(([x, y]) => `<rect x="${x - 7}" y="${y - 4}" width="14" height="8" rx="1.5" fill="${c}" stroke="${d}" stroke-width="0.8"/><ellipse cx="${x + 7}" cy="${y}" rx="2" ry="4" fill="${l}" stroke="${d}" stroke-width="0.7"/><ellipse cx="${x + 7}" cy="${y}" rx="0.8" ry="1.6" fill="${d}"/><path d="M${x - 5} ${y - 1.5} h9" stroke="${l}" stroke-width="0.8" opacity="0.8"/>`).join('') + extra);
ITEM_ART.barkcloth = bolt('#9a8064', '#5a4632', '#bca488', '<path d="M6 19 h3 M10 21 h4 M15 14 h3 M19 17 h4" stroke="#6a5440" stroke-width="0.6"/>');
ITEM_ART.moonsilk = bolt('#e4e8fa', '#8890c0', '#ffffff', '<path d="M24 6 a3 3 0 1 0 2.5 4.5 a2.4 2.4 0 1 1 -2.5 -4.5 Z" fill="#f8e890"/><circle cx="8" cy="9" r="0.8" fill="#fff8c8"/>');
ITEM_ART.aethercloth = bolt('#8ad8e8', '#3a7a98', '#d8f8ff', '<path d="M7 8 l1 2 l2 1 l-2 1 l-1 2 l-1 -2 l-2 -1 l2 -1 Z M25 24 l0.8 1.6 l1.6 0.8 l-1.6 0.8 l-0.8 1.6 l-0.8 -1.6 l-1.6 -0.8 l1.6 -0.8 Z" fill="#ffffff"/>');
ITEM_ART.manaweave = bolt('#7ab0f0', '#3a6aa8', '#c8e4ff', '<path d="M6 10 q4 -3 8 0 t8 0" stroke="#4aa0f0" stroke-width="1" fill="none"/><circle cx="25" cy="8" r="1.2" fill="#d8f0ff"/><circle cx="8" cy="24" r="1" fill="#d8f0ff"/>');
ITEM_ART.magiccircuit = svg(32, 32, [[9, 18], [17, 13]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect x="-6" y="-5" width="13" height="11" rx="1.2" fill="#2a6a5a" stroke="#1a3a30" stroke-width="0.8"/><path d="M-4 -2 h3 v3 h4 M-1 4 v-2 h5 M3 -3 v2" stroke="#e0c860" stroke-width="0.8" fill="none"/><rect x="-1.5" y="-1.5" width="3.5" height="3.5" fill="#3a3a44" stroke="#9ad8ff" stroke-width="0.5"/><circle cx="5" cy="4" r="0.9" fill="#9ad8ff"/></g>`).join(''));
ITEM_ART.cotton = svg(32, 32, [[11, 18], [21, 17], [16, 12], [16, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fbfaf6" stroke="#c8c4b8" stroke-width="0.8"/><path d="M${x - 2} ${y + 3.5} l2 -1.5 l2 1.5" stroke="#7a5a3a" stroke-width="0.8" fill="none"/>`).join(''));

/** 衣服のアイコン（形の種類 × 色） */
const APPAREL_SHAPE: Record<string, string> = {
  underM: 'trunks', trunks: 'trunks', underF: 'undies', bikini: 'undies', lingerie: 'undies',
  strawhat: 'hat', knitcap: 'cap', beret: 'beret', flowercrown: 'crown', witchhat: 'witchhat', veil: 'veil', headdress: 'headdress',
  dressshirt: 'shirt', tunic: 'shirt', blouse: 'shirt', vestshirt: 'shirt', hoodie: 'shirt', sweater: 'shirt', duffle: 'coat', longcoat: 'coat',
  pants: 'pants', shorts: 'shorts', shortsknee: 'shorts', woolpants: 'pants', hakama: 'skirt', skirt: 'skirt', jumperskirt: 'skirt',
  onepiece: 'dress', bigtee: 'dress', witchdress: 'dress', gothicdress: 'dress', maid: 'dress', wedding: 'gown', santa: 'dress',
  butler: 'coat', tuxedo: 'coat', yukata: 'kimono', furisode: 'kimono', montsuki: 'kimono',
  muffler: 'muffler', parasol: 'parasol',
};
function apparelIcon(shape: string, c: string): string {
  const ln = mix(parseInt(c.slice(1), 16), 0x2a1830, 0.55);
  const s = `fill="${c}" stroke="${ln}" stroke-width="1" stroke-linejoin="round"`;
  switch (shape) {
    case 'trunks': return svg(32, 32, `<path d="M8 11 H24 L25 22 L18 22 L16 17 L14 22 L7 22 Z" ${s}/>`);
    case 'undies': return svg(32, 32, `<path d="M7 8 Q11 13 15 8 M17 8 Q21 13 25 8" ${s}/><path d="M10 18 H22 L19 25 H13 Z" ${s}/>`);
    case 'hat': return svg(32, 32, `<ellipse cx="16" cy="20" rx="13" ry="4" ${s}/><path d="M10 20 Q10 10 16 10 Q22 10 22 20 Z" ${s}/><path d="M10 17 H22" stroke="#c84a4a" stroke-width="2"/>`);
    case 'cap': return svg(32, 32, `<path d="M7 22 Q7 9 16 9 Q25 9 25 22 Z" ${s}/><rect x="6" y="20" width="20" height="4" rx="1" ${s}/><circle cx="16" cy="8" r="3" fill="#f4f0ea" stroke="${ln}"/>`);
    case 'beret': return svg(32, 32, `<ellipse cx="16" cy="17" rx="12" ry="6" ${s}/><path d="M16 11 v-3" stroke="${c}" stroke-width="2"/>`);
    case 'crown': return svg(32, 32, `<ellipse cx="16" cy="17" rx="11" ry="6" fill="none" stroke="#5aa05a" stroke-width="1.6"/>${[[5, 17], [10, 12], [16, 11], [22, 12], [27, 17], [21, 22], [11, 22]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.4" fill="${['#f6a0c0', '#ffffff', '#f8d860', '#c8a0f0'][i % 4]}" stroke="#a87890" stroke-width="0.5"/>`).join('')}`);
    case 'witchhat': return svg(32, 32, `<ellipse cx="16" cy="25" rx="14" ry="3.5" ${s}/><path d="M9 25 L15 4 Q17 2 21 4 Q18 5 18 8 L23 25 Z" ${s}/><path d="M10 21 H22" stroke="#9a6cf0" stroke-width="2"/>`);
    case 'veil': return svg(32, 32, `<path d="M10 6 Q3 18 6 28 H26 Q29 18 22 6 Z" fill="#ffffff" opacity="0.75" stroke="#c8c4d0"/><path d="M10 7 Q16 3 22 7" stroke="#c8c4d0" stroke-width="1.5" fill="none"/>`);
    case 'headdress': return svg(32, 32, `<path d="M5 20 Q16 6 27 20 L25 22 Q16 10 7 22 Z" ${s}/>${[6, 10, 14, 18, 22, 26].map((x) => `<circle cx="${x}" cy="${f(20 - Math.sin(((x - 5) / 22) * Math.PI) * 8)}" r="1.6" fill="#fff" stroke="#c8c4d0" stroke-width="0.5"/>`).join('')}`);
    case 'shirt': return svg(32, 32, `<path d="M10 6 L16 8 L22 6 L29 13 L25 16 L24 28 H8 L7 16 L3 13 Z" ${s}/><path d="M13 7 L16 11 L19 7" fill="none" stroke="${ln}"/>`);
    case 'coat': return svg(32, 32, `<path d="M10 4 L16 6 L22 4 L29 11 L25 14 L25 30 H7 L7 14 L3 11 Z" ${s}/><path d="M16 6 V30" stroke="${ln}"/><circle cx="17.5" cy="13" r="1" fill="${ln}"/><circle cx="17.5" cy="19" r="1" fill="${ln}"/>`);
    case 'pants': return svg(32, 32, `<path d="M9 4 H23 L25 29 H18 L16 13 L14 29 H7 Z" ${s}/>`);
    case 'shorts': return svg(32, 32, `<path d="M8 9 H24 L26 22 H18 L16 15 L14 22 H6 Z" ${s}/>`);
    case 'skirt': return svg(32, 32, `<path d="M11 7 H21 L27 26 Q16 29 5 26 Z" ${s}/><path d="M11 9 H21" stroke="${ln}"/>`);
    case 'dress': return svg(32, 32, `<path d="M11 3 L16 5 L21 3 L25 9 L21 11 L20 15 L27 29 Q16 31 5 29 L12 15 L11 11 L7 9 Z" ${s}/><path d="M12 15 H20" stroke="${ln}"/>`);
    case 'gown': return svg(32, 32, `<path d="M12 6 H20 L20 14 L29 30 Q16 32 3 30 L12 14 Z" ${s}/><path d="M12 14 H20" stroke="#d8c060" stroke-width="1.2"/>`);
    case 'kimono': return svg(32, 32, `<path d="M11 3 L16 6 L21 3 L30 6 L30 16 L23 16 L23 30 H9 L9 16 L2 16 L2 6 Z" ${s}/><path d="M13 4 L18 14 M19 4 L16 9" stroke="#fff" stroke-width="1.2"/><rect x="9" y="13" width="14" height="4" fill="#f8d860" stroke="${ln}" stroke-width="0.6"/>`);
    case 'muffler': return svg(32, 32, `<rect x="5" y="8" width="22" height="7" rx="3.5" ${s}/><path d="M18 14 L19 28 H24 L23 14 Z" ${s}/><path d="M19 20 H24 M19 24 H24" stroke="${ln}"/>`);
    case 'parasol': return svg(32, 32, `<path d="M16 6 V28 q0 2 -2 2" stroke="#8a6a4a" stroke-width="1.4" fill="none"/><path d="M3 16 Q4 5 16 5 Q28 5 29 16 Q26 14 22.5 16 Q19 14 16 16 Q13 14 9.5 16 Q6 14 3 16 Z" ${s}/>`);
    default: return svg(32, 32, `<rect x="8" y="8" width="16" height="16" rx="3" ${s}/>`);
  }
}
for (const a of APPAREL) ITEM_ART[a.key] = apparelIcon(APPAREL_SHAPE[a.key] ?? 'shirt', hex(a.color));
ITEM_ART.awakenseed = svg(32, 32, '<circle cx="16" cy="17" r="12" fill="#c8a0ff" opacity="0.22"/><ellipse cx="16" cy="18" rx="7" ry="9" fill="#9a6ae8" stroke="#5a2cb0" stroke-width="1"/><path d="M16 10 q-3 8 0 16" stroke="#c8a8ff" stroke-width="1.2" fill="none"/><ellipse cx="13.5" cy="15" rx="1.6" ry="2.6" fill="#efe4ff" opacity="0.8"/><path d="M16 9 q1 -4 5 -5 q-1 4 -5 5 Z" fill="#6ac06a" stroke="#3a8a3a" stroke-width="0.6"/><path d="M25 20 l0.7 1.8 l1.8 0.7 l-1.8 0.7 l-0.7 1.8 l-0.7 -1.8 l-1.8 -0.7 l1.8 -0.7 Z" fill="#fff"/>');
// 魔法の巻物: 羊皮紙の巻物と、魔法ごとの色の封蝋とひも
const scrollArt = (c: string, d: string) => svg(32, 32, `<circle cx="16" cy="16" r="13" fill="${c}" opacity="0.2"/><rect x="7" y="8" width="18" height="16" rx="1" fill="#f0e2bc" stroke="#8a6a3a" stroke-width="1"/><rect x="5" y="6" width="22" height="4" rx="2" fill="#e0cc98" stroke="#8a6a3a" stroke-width="1"/><rect x="5" y="22" width="22" height="4" rx="2" fill="#e0cc98" stroke="#8a6a3a" stroke-width="1"/><path d="M10 13 h12 M10 16 h9 M10 19 h11" stroke="#a88a5a" stroke-width="0.8"/><path d="M16 24 l-2 5 M16 24 l2 5" stroke="${d}" stroke-width="1.2"/><circle cx="16" cy="24" r="3" fill="${c}" stroke="${d}" stroke-width="0.8"/><path d="M16 22.4 l0.5 1.1 l1.1 0.5 l-1.1 0.5 l-0.5 1.1 l-0.5 -1.1 l-1.1 -0.5 l1.1 -0.5 Z" fill="#fff"/>`);
ITEM_ART.scroll_focus = scrollArt('#6a9ae8', '#2a4a98');
ITEM_ART.scroll_clean = scrollArt('#6ac8d8', '#2a7888');
ITEM_ART.scroll_boost = scrollArt('#e88a4a', '#984a1a');
ITEM_ART.scroll_bullet = scrollArt('#9a6ae8', '#4a2a98');
ITEM_ART.scroll_blink = scrollArt('#4ad8b8', '#1a8868');
ITEM_ART.scroll_hyper = scrollArt('#e8c84a', '#987818');
// 忘却の雫: 淡い青の大きな雫と、中にかすむ渦
ITEM_ART.oblivion = svg(32, 32, '<circle cx="16" cy="17" r="13" fill="#a8d0ff" opacity="0.22"/><path d="M16 4 C 20 11 25 15 25 20 A 9 9 0 0 1 7 20 C 7 15 12 11 16 4 Z" fill="#8ab8e8" stroke="#3a6aa8" stroke-width="1"/><path d="M13 19 a3 3 0 1 1 3 3 a5 5 0 1 1 -5 -5" fill="none" stroke="#e8f4ff" stroke-width="1" opacity="0.8"/><ellipse cx="12" cy="15" rx="1.5" ry="2.6" fill="#fff" opacity="0.7"/>');
ITEM_ART.magebook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#ff90b0" opacity="0.18"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#8a2a48" stroke="#4a1024" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#c8486a"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#b03a5a"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><circle cx="12" cy="16" r="2.6" fill="none" stroke="#ffd870" stroke-width="1"/><path d="M12 13.4 l0.8 2 l2 0.6 l-2 0.6 l-0.8 2 l-0.8 -2 l-2 -0.6 l2 -0.6 Z" fill="#fff6c0"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#f0c8d8" stroke-width="0.8"/>');
ITEM_ART.healbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#90ffc0" opacity="0.18"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#1e6a48" stroke="#0e3a24" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#3aa878"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#2e9068"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><circle cx="12" cy="16" r="2.6" fill="none" stroke="#ffd870" stroke-width="1"/><path d="M11.2 14 h1.6 v1.2 h1.2 v1.6 h-1.2 v1.2 h-1.6 v-1.2 h-1.2 v-1.6 h1.2 Z" fill="#fff6c0"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#c8f0d8" stroke-width="0.8"/>');
ITEM_ART.enchantbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#ffd090" opacity="0.18"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#8a4a1e" stroke="#4a240e" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#d88a2a"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#b87020"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><circle cx="12" cy="16" r="2.6" fill="none" stroke="#ffd870" stroke-width="1"/><path d="M12 13 l1 2.2 l2.2 0.8 l-2.2 0.8 l-1 2.2 l-1 -2.2 l-2.2 -0.8 l2.2 -0.8 Z" fill="#fff6c0"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#f8e0c0" stroke-width="0.8"/>');
ITEM_ART.blastbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#ff8a3a" opacity="0.22"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#8a1e12" stroke="#3a0a06" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#c0341e"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#a82a18"/><path d="M16 7.6 v18.4" stroke="#f0c050" stroke-width="1.2"/><path d="M12 11 l1 3 l3 -1 l-2 2.6 l2.4 2 l-3.2 0 l-0.6 3 l-1.4 -2.6 l-2.8 1.4 l1.2 -2.8 l-2.6 -1.6 l3 -0.4 Z" fill="#ffd060" stroke="#ff7a2a" stroke-width="0.6"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#f0c050" stroke-width="0.8"/>');
ITEM_ART.shadowbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#5a4a7a" opacity="0.25"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#241a34" stroke="#0e0818" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#4a3a6a"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#3a2c58"/><path d="M16 7.6 v18.4" stroke="#a890d0" stroke-width="1.2"/><circle cx="12" cy="15" r="3.4" fill="#c8b8f0"/><circle cx="13.4" cy="14.2" r="3" fill="#4a3a6a"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#a890d0" stroke-width="0.8"/>');
ITEM_ART.commandbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#b8483a" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#6a2a22" stroke="#3a120e" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#a83a2e"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#8a2e24"/><path d="M16 7.6 v18.4" stroke="#e8c060" stroke-width="1.2"/><path d="M10.5 22 v-11" stroke="#e8d8a0" stroke-width="1"/><path d="M10.5 11 l4 1.6 l-4 1.8 Z" fill="#f0d060"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#e8c060" stroke-width="0.8"/>');
ITEM_ART.redbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#d02a2a" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#7a1414" stroke="#3a0808" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#c82a2a"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#a82222"/><path d="M16 7.6 v18.4" stroke="#f0d070" stroke-width="1.2"/><path d="M12 11 l1.2 3 l3 0.4 l-2.3 2 l0.7 3 l-2.6 -1.6 l-2.6 1.6 l0.7 -3 l-2.3 -2 l3 -0.4 Z" transform="translate(0 1)" fill="#f0e0a0"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#f0d070" stroke-width="0.8"/>');
ITEM_ART.lightbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#f0d040" opacity="0.25"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#6a5010" stroke="#302404" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#d8b830"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#b89820"/><path d="M16 7.6 v18.4" stroke="#fff4c0" stroke-width="1.2"/><path d="M9 22 l5 -11" stroke="#ffffff" stroke-width="1.6"/><path d="M9 22 l5 -11" stroke="#fff080" stroke-width="0.6"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#fff4c0" stroke-width="0.8"/>');
ITEM_ART.holybook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#ffe8a0" opacity="0.25"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#f0e8d8" stroke="#8a7040" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#fffaf0"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#f4ecd8"/><path d="M16 7.6 v18.4" stroke="#c8a040" stroke-width="1.2"/><path d="M12 10.5 v9 M9.5 13.5 h5" stroke="#c8a040" stroke-width="1.8" stroke-linecap="round"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#b8a070" stroke-width="0.8"/>');
ITEM_ART.heavybook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#b0b8d0" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#3a3a4a" stroke="#1a1a24" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#6a6a7a"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#5a5a6a"/><path d="M16 7.6 v18.4" stroke="#c8d0e0" stroke-width="1.2"/><path d="M9.5 11.5 l2.5 -0.8 l2.5 0.8 v3.6 q0 2.8 -2.5 4.2 q-2.5 -1.4 -2.5 -4.2 Z" fill="#a8b8d0" stroke="#e8eef8" stroke-width="0.6"/><path d="M12 11.5 v7.5" stroke="#5a6a8a" stroke-width="0.7"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#c8d0e0" stroke-width="0.8"/>');
ITEM_ART.swordbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#a0c8ff" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#2a3a52" stroke="#121a28" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#5a7898"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#4a6888"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><path d="M12 10.5 l1 1 v7 l-1 1.2 l-1 -1.2 v-7 Z" fill="#e8f0ff" stroke="#8aa8c8" stroke-width="0.5"/><path d="M10 19.3 h4" stroke="#e8c870" stroke-width="1"/><path d="M12 19.5 v2" stroke="#8a5a2a" stroke-width="1.2"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#c8d8f0" stroke-width="0.8"/>');
ITEM_ART.starbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#8a9aff" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#1e2660" stroke="#0a1030" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#3a48a8"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#2e3c98"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><path d="M12 12.4 l1 2.3 l2.4 0.3 l-1.8 1.6 l0.5 2.4 l-2.1 -1.2 l-2.1 1.2 l0.5 -2.4 l-1.8 -1.6 l2.4 -0.3 Z" fill="#ffe070"/><circle cx="19.5" cy="12.5" r="0.8" fill="#fff"/><circle cx="22" cy="15.5" r="0.6" fill="#fff"/><circle cx="20" cy="19" r="0.9" fill="#ffe8a0"/><path d="M19.5 12.5 L22 15.5 L20 19" stroke="#c8d0ff" stroke-width="0.5"/>');
ITEM_ART.chronobook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#5ad8f0" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#1a5a78" stroke="#0a2a3a" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#2a8ab0"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#227aa0"/><path d="M16 7.6 v18.4" stroke="#e0c880" stroke-width="1.2"/><circle cx="12" cy="16" r="3.4" fill="#e8f8ff" stroke="#e0c880" stroke-width="0.8"/><path d="M12 16 v-2.4 M12 16 h1.8" stroke="#1a5a78" stroke-width="0.8"/><path d="M19 12 h4 l-4 8 h4" stroke="#e0c880" stroke-width="0.9" fill="none"/>');
ITEM_ART.darkbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#8a5ad8" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#2a1a3a" stroke="#120818" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#4a3468"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#3a2858"/><path d="M16 7.6 v18.4" stroke="#a8a0b8" stroke-width="1.2"/><path d="M9.6 14.6 q0 -3.4 2.6 -3.4 q2.6 0 2.6 3.4 q0 1.4 -1 2 v1 h-3.2 v-1 q-1 -0.6 -1 -2 Z" fill="#e8e0cc"/><circle cx="11.3" cy="14.4" r="0.7" fill="#2a1a3a"/><circle cx="13.1" cy="14.4" r="0.7" fill="#2a1a3a"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#b8a0d8" stroke-width="0.8"/><path d="M10 21 q2 1.4 4 0" stroke="#c070ff" stroke-width="0.8" fill="none"/>');
ITEM_ART.summonbook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#c8a8ff" opacity="0.2"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#4a2a7a" stroke="#24103e" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#8a5ad8"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#7448c0"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><circle cx="12" cy="16" r="2.8" fill="none" stroke="#ffd870" stroke-width="1"/><path d="M12 13.2 l1.6 4.6 l-4 -2.8 h4.8 l-4 2.8 Z" fill="none" stroke="#fff6c0" stroke-width="0.6"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#e0d0ff" stroke-width="0.8"/>');
ITEM_ART.naturebook = svg(32, 32, '<circle cx="16" cy="16" r="13" fill="#d0f090" opacity="0.18"/><path d="M6 9 l10 -3 l10 3 v16 l-10 3 l-10 -3 Z" fill="#4a6a1e" stroke="#2a3a0e" stroke-width="1"/><path d="M8 10 l8 -2.4 v18 l-8 -2.4 Z" fill="#7a9a32"/><path d="M24 10 l-8 -2.4 v18 l8 -2.4 Z" fill="#6a8a28"/><path d="M16 7.6 v18.4" stroke="#e8c870" stroke-width="1.2"/><circle cx="12" cy="16" r="2.6" fill="none" stroke="#ffd870" stroke-width="1"/><path d="M12 18.6 V15 M12 15.6 q-2.4 -0.4 -2.4 -2.6 q2.4 0 2.4 2.6 q2.4 -0.4 2.4 -2.6 q-2.4 0 -2.4 2.6" stroke="#fff6c0" stroke-width="0.8" fill="#fff6c0"/><path d="M19 13 h4 M19 16 h4 M19 19 h3" stroke="#e0f0c0" stroke-width="0.8"/>');
ITEM_ART.manafeed = svg(32, 32, '<ellipse cx="16" cy="26" rx="10" ry="2.4" fill="#000" opacity="0.15"/>' + [[10, 21], [16, 19], [22, 21], [13, 24], [19, 24]].map(([x, y]) => `<rect x="${x - 3.2}" y="${y - 2.6}" width="6.4" height="5.2" rx="1.6" fill="#6a3ab0" stroke="#3a1a70" stroke-width="0.6"/><circle cx="${x - 1}" cy="${y - 1}" r="0.9" fill="#d0b0ff"/>`).join('') + '<path d="M23 9 l0.8 2 l2 0.8 l-2 0.8 l-0.8 2 l-0.8 -2 l-2 -0.8 l2 -0.8 Z" fill="#e8d0ff"/>');
ITEM_ART.manaberry = svg(32, 32, '<circle cx="16" cy="19" r="10" fill="#b48cff" opacity="0.18"/>' + [[12, 18], [18, 17], [15, 22], [21, 22], [10, 23]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#8a5ae0" stroke="#5a2cb0" stroke-width="0.5"/><circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#e0d0ff"/>`).join('') + '<path d="M15 14 q2 -4 6 -4" stroke="#4f8a3c" stroke-width="1.2" fill="none"/><path d="M24 9 l0.8 2 l2 0.8 l-2 0.8 l-0.8 2 l-0.8 -2 l-2 -0.8 l2 -0.8 Z" fill="#f4e8ff"/>');

const riceBall = (x: number, y: number) => `<path d="M${x} ${y - 7} q1.5 0 5 6.5 q1 2.5 -1.5 2.5 h-7 q-2.5 0 -1.5 -2.5 q3.5 -6.5 5 -6.5 Z" fill="#fbf8ee" stroke="#c8c0a8" stroke-width="0.7"/><rect x="${x - 3}" y="${y - 1}" width="6" height="3" rx="0.5" fill="#2a3a2a"/>`;
const bun = (x: number, y: number) => `<path d="M${x - 6} ${y + 2} q0 -8 6 -8 q6 0 6 8 Z" fill="#f8f2e6" stroke="#c8bca4" stroke-width="0.8"/><path d="M${x - 2} ${y - 4.5} q2 2 4 0 M${x} ${y - 6} v2" stroke="#c8bca4" stroke-width="0.7" fill="none"/>`;
const meatChunk = (x: number, y: number) => `<rect x="${x - 1.8}" y="${y - 1.4}" width="3.6" height="2.8" rx="0.8" fill="#8a4a2a"/>`;
const potatoChunk = (x: number, y: number) => `<rect x="${x - 1.8}" y="${y - 1.5}" width="3.6" height="3" rx="1" fill="#e8c878" stroke="#b8904a" stroke-width="0.4"/>`;
const carrot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.2" fill="#e8782a"/>`;
const green = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#5aa03a"/>`;
const MEAL_INNER: Record<string, string> = {
  onigiri: plate(riceBall(12, 21) + riceBall(20, 21)),
  nikuman: `<ellipse cx="16" cy="22" rx="12" ry="5.5" fill="#c8a06a" stroke="#8a6a3a" stroke-width="0.8"/><ellipse cx="16" cy="21" rx="10" ry="3.6" fill="#e8d4a8"/>${bun(11, 20)}${bun(21, 20)}`,
  nikujaga: bowl('#a8743a', potatoChunk(12, 16.5) + potatoChunk(18, 17) + meatChunk(15, 15.5) + carrot(20.5, 15.5) + green(10, 17)),
  friedrice: plate('<path d="M8 21 q2 -9 8 -9 q6 0 8 9 Z" fill="#ecc860" stroke="#c8a040" stroke-width="0.7"/>' + [[12, 18], [16, 15], [19, 19], [14, 20]].map(([x, y]) => green(x, y)).join('') + [[17, 18], [13, 16.5], [20, 16.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#e06a5a"/>`).join('')),
  takikomi: bowl('#c8a06a', [[11, 17], [15, 16], [19, 17], [21, 16]].map(([x, y], i) => (i % 2 ? carrot(x, y) : green(x, y))).join('') + meatChunk(16, 17.5) + '<ellipse cx="13" cy="16" rx="1.6" ry="0.7" fill="#6a4a2a"/>'),
  meatpie: plate('<path d="M7 21 q1 -9 9 -9 q8 0 9 9 Z" fill="#d89a4a" stroke="#a86a2a" stroke-width="0.8"/><path d="M7 21 h18" stroke="#a86a2a" stroke-width="1.6"/><path d="M13 15 l2 2 M17 14.5 l1.5 2.5 M20 16 l1.5 2" stroke="#7a4020" stroke-width="1"/>'),
  pizza: '<circle cx="16" cy="18" r="11" fill="#d8a050" stroke="#a87030" stroke-width="0.8"/><circle cx="16" cy="18" r="9" fill="#d8402a"/><path d="M9 16 q3 -3 6 -1 q4 2 7 -1 q2 3 -1 6 q-4 3 -8 1 q-5 -1 -4 -5 Z" fill="#f8e0a0"/>' + [[12, 15], [19, 14], [15, 21], [21, 20], [11, 20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#9a3a2a"/>`).join('') + green(17, 17) + green(13, 18),
  gozen: '<rect x="3" y="11" width="26" height="17" rx="2" fill="#8a4a2a" stroke="#5a2e18" stroke-width="0.8"/><circle cx="10" cy="17" r="4" fill="#fbf8ee" stroke="#c8c0a8" stroke-width="0.6"/><circle cx="21" cy="17" r="4" fill="#b8703a" stroke="#7a4020" stroke-width="0.6"/><circle cx="21" cy="16.5" r="1" fill="#5aa03a"/><ellipse cx="10" cy="24.5" rx="4" ry="2" fill="#e8e0d0"/><ellipse cx="10" cy="24" rx="2.5" ry="1" fill="#8a3a2a"/><ellipse cx="21" cy="24.5" rx="4" ry="2" fill="#e8e0d0"/><circle cx="20" cy="24" r="1" fill="#c8304a"/><circle cx="22" cy="24.2" r="1" fill="#c8304a"/><circle cx="21" cy="25" r="0.6" fill="#fff3c4"/>',
  creamstew: bowl('#f4ecd8', potatoChunk(12, 16.5) + meatChunk(17, 16) + carrot(20.5, 17) + carrot(14.5, 15.5) + green(19, 15.3) + green(11, 15.5)),
  gratin: '<ellipse cx="16" cy="19" rx="13" ry="7.5" fill="#f4f0e6" stroke="#a89a80" stroke-width="0.8"/><ellipse cx="16" cy="18.5" rx="10.5" ry="5.5" fill="#f0d080"/>' + [[11, 17, 2.2], [17, 16, 1.8], [20, 20, 2], [14, 21, 1.6], [22, 16.5, 1.2]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="#c87a2a" opacity="0.8"/>`).join('') + '<path d="M3 19 h-1.5 M29 19 h1.5" stroke="#a89a80" stroke-width="2" stroke-linecap="round"/>',
  omurice: plate('<path d="M7 21 q1 -9 9 -9 q8 0 9 9 q-9 3 -18 0 Z" fill="#f4d050" stroke="#c8a030" stroke-width="0.8"/><path d="M10 16 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5" stroke="#d8302a" stroke-width="1.4" fill="none" stroke-linecap="round"/>' + green(23, 22)),
  churrasco: plate('<path d="M5 26 L27 9" stroke="#9aa0ac" stroke-width="1.2"/>' + [[9, 23], [14, 19], [19, 15.3], [24, 11.5]].map(([x, y], i) => `<rect x="${x - 3}" y="${y - 3}" width="6" height="6" rx="1.5" fill="${i % 2 ? '#7a3020' : '#9a4a2a'}" stroke="#4e1a14" stroke-width="0.6" transform="rotate(-38 ${x} ${y})"/><path d="M${x - 1.5} ${y} l3 -1.2" stroke="#5a2014" stroke-width="0.6"/>`).join('') + green(22, 22) + green(24, 21)),
  curry: plate('<path d="M6 20 q0 -6 7 -6 q3 0 3 6 q0 4 -5 4 q-5 0 -5 -4 Z" fill="#fbf8ee" stroke="#d8d0b8" stroke-width="0.5"/><path d="M15 15 q8 -2 11 4 q0 4 -6 5 q-6 0 -5 -4 Z" fill="#b8702a"/>' + potatoChunk(19, 18) + meatChunk(22.5, 20) + carrot(18.5, 21.5)),
  cookie: plate([[11, 19], [20, 19], [15.5, 15]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.3" fill="#d8a860" stroke="#a87030" stroke-width="0.7"/><circle cx="${x - 1.5}" cy="${y - 1}" r="0.8" fill="#5a3220"/><circle cx="${x + 1.3}" cy="${y + 0.6}" r="0.8" fill="#5a3220"/><circle cx="${x + 0.5}" cy="${y - 2}" r="0.6" fill="#5a3220"/>`).join('')),
  pudding: plate('<path d="M10 22 L12 12 h8 L22 22 Z" fill="#f4d070" stroke="#c8a040" stroke-width="0.7"/><path d="M12 12 h8 l0.6 3 q-4.6 1.5 -9.2 0 Z" fill="#8a4a1a"/><circle cx="16" cy="10.6" r="1.6" fill="#d8304a"/>'),
  dango: plate('<path d="M5 25 L26 10" stroke="#c8a878" stroke-width="1.2"/>' + [[10, 21.5], [15, 18], [20, 14.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#f4ecd8" stroke="#c8b898" stroke-width="0.6"/><path d="M${x - 3} ${y - 0.5} a3.4 3.4 0 0 1 6 -1.6" fill="#c8843a" opacity="0.85"/>`).join('')),
  chocolate: '<g transform="rotate(-12 16 18)"><rect x="6" y="9" width="20" height="16" rx="1.5" fill="#5a3220" stroke="#2e180e" stroke-width="0.8"/>' + [0, 1, 2].map((i) => [0, 1].map((j) => `<rect x="${7.5 + i * 6.2}" y="${10.5 + j * 6.6}" width="5" height="5.4" rx="0.6" fill="#6e4028"/>`).join('')).join('') + '<path d="M6 18 h20 v7 h-20 Z" fill="#e8e0d0" opacity="0.9"/><path d="M6 18 h20" stroke="#c8304a" stroke-width="1.6"/></g>',
  chococake: plate('<path d="M8 21 v-7 l14 -4 v7 Z" fill="#6a3a24" stroke="#3e1e10" stroke-width="0.7"/><path d="M8 14 l14 -4 l3 2 l-14 4 Z" fill="#4a2414" stroke="#3e1e10" stroke-width="0.6"/><path d="M8 17.5 l14 -4" stroke="#f0e0c8" stroke-width="1"/><path d="M22 10 l3 2 v7 l-3 -2" fill="#5a3020" stroke="#3e1e10" stroke-width="0.6"/><circle cx="17" cy="11.5" r="1.6" fill="#d8304a"/>'),
};
for (const [k, inner] of Object.entries(MEAL_INNER)) ITEM_ART[k] = svg(32, 32, inner);
// 人肉で作った料理: 元の絵に黒い×の印
for (const m of MEALS) if (usesMeat(m) && ITEM_ART[m.key] && !ITEM_ART[`${m.key}_h`]) ITEM_ART[`${m.key}_h`] = ITEM_ART[m.key].replace('</svg>', `${humanMark}</svg>`);

BUILD.millstone = svg(32, 32, '<ellipse cx="16" cy="18" rx="13" ry="12" fill="#8a8a92" stroke="#55555c" stroke-width="1"/><ellipse cx="16" cy="16" rx="11" ry="10" fill="#a8a8b0" stroke="#6e6e76" stroke-width="0.8"/>' +
  [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return `<path d="M${f(16 + Math.cos(a) * 3)} ${f(16 + Math.sin(a) * 3)} L${f(16 + Math.cos(a + 0.4) * 10)} ${f(16 + Math.sin(a + 0.4) * 9)}" stroke="#8e8e96" stroke-width="0.8"/>`; }).join('') +
  '<circle cx="16" cy="16" r="2.6" fill="#5a5a62"/><rect x="23" y="5" width="3" height="9" rx="1.2" fill="#8a5a32" stroke="#5e3b1f" stroke-width="0.6"/><path d="M5 27 q2 2 4 1" stroke="#f4ecdc" stroke-width="2" stroke-linecap="round"/>');

/** 人の死体（布をかけた姿） */
ITEM_ART.corpse_human = svg(32, 32, '<ellipse cx="16" cy="24" rx="14" ry="3" fill="#000" opacity="0.18"/><path d="M4 21 q0 -7 7 -7 h12 q6 0 6 7 q0 4 -6 4 h-13 q-6 0 -6 -4 Z" fill="#e8e2d4" stroke="#9a9080" stroke-width="0.9"/><path d="M8 14 l-1 -5 l4 3 Z M12 13.6 l1 -5 l2 4.4 Z" fill="#c8b8a0" stroke="#8a7a60" stroke-width="0.6"/><path d="M15 15 v9 M21 15 v9" stroke="#c8c0b0" stroke-width="0.8"/><circle cx="9" cy="18" r="3.4" fill="#d8d0c0" stroke="#9a9080" stroke-width="0.6"/>');
/** 白骨 */
const bones = (big: boolean) => svg(32, 32, `<ellipse cx="16" cy="24" rx="13" ry="3" fill="#000" opacity="0.15"/><circle cx="${big ? 9 : 10}" cy="18" r="${big ? 4.5 : 3.6}" fill="#f0ecdc" stroke="#a8a090" stroke-width="0.8"/><circle cx="${big ? 7.6 : 8.8}" cy="17.5" r="1" fill="#5a5048"/><circle cx="${big ? 10.6 : 11.4}" cy="17.5" r="1" fill="#5a5048"/>` +
  `<path d="M14 19 h12" stroke="#f0ecdc" stroke-width="2.2" stroke-linecap="round"/>${[16, 19, 22].map((x) => `<path d="M${x} 15.5 q1 3.5 0 7" stroke="#e4dece" stroke-width="1.3" fill="none"/>`).join('')}<path d="M25 19 l3 -3 M25 19 l3 3" stroke="#e4dece" stroke-width="1.5" stroke-linecap="round"/>`);
ITEM_ART.bones_human = bones(true);
ITEM_ART.bones_animal = bones(false);

ANIMAL_ART.hare = svg(32, 32, '<ellipse cx="16" cy="29" rx="9" ry="1.8" fill="#000" opacity="0.2"/><ellipse cx="14" cy="21" rx="8" ry="6" fill="#c8a882" stroke="#7a5a3a" stroke-width="0.8"/><circle cx="6.5" cy="20" r="2.4" fill="#f4eee4"/><circle cx="21" cy="17" r="4.6" fill="#c8a882" stroke="#7a5a3a" stroke-width="0.8"/><path d="M19 13 q-2 -9 1 -10 q2 2 1 10 Z M22 13 q1 -9 4 -9 q1 3 -2 9.5 Z" fill="#c8a882" stroke="#7a5a3a" stroke-width="0.7"/><path d="M20 12 q-1 -6 0.5 -7.5 M23.5 12 q1 -5 2 -6.5" stroke="#f0c0b8" stroke-width="0.9" fill="none"/><circle cx="22.6" cy="16.4" r="0.9" fill="#2a2018"/><circle cx="25.3" cy="18.5" r="0.7" fill="#d08a8a"/><path d="M10 26 l-1 2.5 M17 26 l1 2.5" stroke="#7a5a3a" stroke-width="1.4" stroke-linecap="round"/>');
ANIMAL_ART.deer = svg(32, 32, '<ellipse cx="16" cy="30" rx="11" ry="1.8" fill="#000" opacity="0.2"/><ellipse cx="14" cy="19" rx="10" ry="5.6" fill="#b0784a" stroke="#5e3a20" stroke-width="0.8"/><circle cx="10" cy="18" r="1" fill="#f4e4c8"/><circle cx="14" cy="16.5" r="1" fill="#f4e4c8"/><circle cx="17" cy="19" r="0.9" fill="#f4e4c8"/><rect x="6.5" y="22" width="2.2" height="8" rx="1" fill="#8a5a32"/><rect x="18.5" y="22" width="2.2" height="8" rx="1" fill="#8a5a32"/><path d="M21 16 l3 -6 l4 1 l-2 7 Z" fill="#b0784a" stroke="#5e3a20" stroke-width="0.7"/><ellipse cx="26.5" cy="10" rx="3.6" ry="3" fill="#b0784a" stroke="#5e3a20" stroke-width="0.8"/><path d="M29.5 11 l2 0.5 l-2 1.2 Z" fill="#3a2418"/><circle cx="26.8" cy="9.2" r="0.8" fill="#2a2018"/>' +
  '<path d="M25 7 q-2 -4 -5 -5 M23.2 4.5 l-2.5 0.3 M26.5 7 q1 -4 4 -5.5 M28.8 3.4 l1.8 1" stroke="#e4d4b0" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M4.5 16 q-2 -1 -1 -3" stroke="#f4e4c8" stroke-width="1.6" stroke-linecap="round"/>');

ANIMAL_ART.fox = svg(32, 32, '<ellipse cx="16" cy="29" rx="10" ry="1.8" fill="#000" opacity="0.2"/><path d="M8 21 q-7 -2 -6 -9 q3 3 8 5 Z" fill="#d8803a" stroke="#7a3e18" stroke-width="0.8"/><path d="M2.6 13.5 q0.6 -2.2 1.6 -1.6 q0 2 1.5 3 Z" fill="#fff6ea"/><ellipse cx="14" cy="21" rx="8" ry="4.8" fill="#d8803a" stroke="#7a3e18" stroke-width="0.8"/><ellipse cx="15" cy="23.5" rx="5" ry="1.8" fill="#fff0de"/><path d="M9 24 l-0.5 5 M12 24.5 l0 4.5 M17 24.5 l0.5 4.5 M20 24 l0.8 4.8" stroke="#3a2418" stroke-width="1.5" stroke-linecap="round"/><path d="M19 18 q2 -6 7 -5 q4 1 5 4 l-4 2 q-4 2 -8 -1 Z" fill="#d8803a" stroke="#7a3e18" stroke-width="0.8"/><path d="M27 17.5 q2 1 4 -0.5 q-1 2.2 -4 2 Z" fill="#fff6ea"/><path d="M21.5 13.5 l0.5 -5 l3 4 Z M25 12.8 l2 -4.6 l1.5 5 Z" fill="#d8803a" stroke="#7a3e18" stroke-width="0.7" stroke-linejoin="round"/><circle cx="31" cy="16.6" r="0.8" fill="#2a1810"/><path d="M24.5 14.8 q1 -0.8 2 0" stroke="#2a1810" stroke-width="0.9" fill="none" stroke-linecap="round"/>');
ANIMAL_ART.boar = svg(32, 32, '<ellipse cx="16" cy="29.5" rx="12" ry="1.8" fill="#000" opacity="0.2"/><path d="M4 18 q-2 -1 -1.5 -3" stroke="#3a2a20" stroke-width="1.2" fill="none" stroke-linecap="round"/><ellipse cx="14" cy="19.5" rx="11" ry="7" fill="#6a5040" stroke="#2e2018" stroke-width="0.9"/><path d="M6 14 q4 -3 9 -3 q4 0 7 2" stroke="#3a2a20" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect x="7" y="24" width="3" height="5" rx="1.2" fill="#3a2a20"/><rect x="18" y="24" width="3" height="5" rx="1.2" fill="#3a2a20"/><ellipse cx="25" cy="20" rx="5.5" ry="4.8" fill="#6a5040" stroke="#2e2018" stroke-width="0.9"/><ellipse cx="29.5" cy="21.5" rx="2.2" ry="2.4" fill="#c89a88" stroke="#2e2018" stroke-width="0.7"/><circle cx="29" cy="21" r="0.5" fill="#2e2018"/><circle cx="30.2" cy="22" r="0.5" fill="#2e2018"/><path d="M27 23.5 q2 2.5 4 0.5" stroke="#f4ecd8" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M22 15.5 l-1 -3 l3 1.5 Z" fill="#4a3428" stroke="#2e2018" stroke-width="0.6"/><circle cx="26.5" cy="18" r="0.9" fill="#1a1008"/>');

// ---- 追加の動物（家畜向き・野の獣・ファンタジー生物） ----
const shadow = (rx: number, cy = 29.5, ry = 1.8) => `<ellipse cx="16" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity="0.2"/>`;
ANIMAL_ART.dog = svg(32, 32, shadow(10) + '<path d="M6 18 q-3 -4 -1 -7" stroke="#a87040" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M8.5 23 v6 M12 24 v5 M17 24 v5 M20 23 v6" stroke="#8a5a30" stroke-width="2" stroke-linecap="round"/><ellipse cx="14" cy="20" rx="8.5" ry="5" fill="#c89058" stroke="#6a4626" stroke-width="0.8"/><circle cx="23.5" cy="14.5" r="5" fill="#c89058" stroke="#6a4626" stroke-width="0.8"/><ellipse cx="28" cy="16.5" rx="3" ry="2.2" fill="#f0d8b0" stroke="#6a4626" stroke-width="0.7"/><circle cx="30.4" cy="15.8" r="0.9" fill="#2a1810"/><path d="M20 11 q-2 4 -0.5 7 q2 -2 2.5 -6 Z" fill="#8a5a30"/><circle cx="24.5" cy="13.5" r="0.85" fill="#2a1810"/>');
ANIMAL_ART.cat = svg(32, 32, shadow(8, 29) + '<path d="M7 21 q-6 -2 -4 -9" stroke="#e8a050" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M10 23 v5 M13 23.5 v4.5 M18 23.5 v4.5 M21 23 v5" stroke="#c07a30" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="15" cy="21" rx="7.5" ry="4.2" fill="#e8a050" stroke="#8a4e1a" stroke-width="0.8"/><path d="M12 17.5 v3 M15 17 v3 M18 17.5 v3" stroke="#c07a30" stroke-width="1"/><path d="M19.5 13 l0.5 -5 l3 3.2 Z M23.5 11 l3 -3.8 l0.8 5 Z" fill="#e8a050" stroke="#8a4e1a" stroke-width="0.7" stroke-linejoin="round"/><circle cx="23" cy="15.5" r="4.6" fill="#e8a050" stroke="#8a4e1a" stroke-width="0.8"/><circle cx="21.6" cy="15" r="0.8" fill="#2a1810"/><circle cx="25" cy="15" r="0.8" fill="#2a1810"/><path d="M23.3 17 l-0.6 0.7 M23.3 17 l0.6 0.7" stroke="#8a4e1a" stroke-width="0.6"/><path d="M26 17 h3 M26 18 l3 0.8" stroke="#fff" stroke-width="0.4"/>');
ANIMAL_ART.graywolf = svg(32, 32, shadow(11) + '<path d="M6 19 q-5 0 -4 -6 q3 2 6 3 Z" fill="#8a8a90" stroke="#4a4a52" stroke-width="0.7"/><path d="M8.5 23 v6 M12 24 v5 M17 24 v5 M20.5 23 v6" stroke="#5a5a62" stroke-width="2" stroke-linecap="round"/><ellipse cx="14" cy="19.5" rx="9" ry="5" fill="#8a8a90" stroke="#4a4a52" stroke-width="0.8"/><ellipse cx="15" cy="22" rx="5.5" ry="1.8" fill="#d8d8dc"/><path d="M20 17 q1 -6 6 -6 q3 0 5 4 l-3 2.5 q-4 2 -8 -0.5 Z" fill="#8a8a90" stroke="#4a4a52" stroke-width="0.8"/><path d="M22 12.5 l0.5 -5 l2.8 3.8 Z M25.5 11.5 l2 -4.6 l1.2 5 Z" fill="#8a8a90" stroke="#4a4a52" stroke-width="0.7" stroke-linejoin="round"/><path d="M27 16.5 q2 1 4 -0.8 q-1 2.4 -4 2.3 Z" fill="#d8d8dc"/><path d="M25 13.8 l1.6 0.4" stroke="#e8c040" stroke-width="1" stroke-linecap="round"/><circle cx="31" cy="15.4" r="0.8" fill="#1a1a20"/>');
ANIMAL_ART.bear = svg(32, 32, shadow(13, 29.5, 2) + [5, 10, 18, 23].map((x) => `<rect x="${x}" y="22" width="4" height="7.5" rx="1.6" fill="#4a3222"/>`).join('') + '<ellipse cx="15" cy="18.5" rx="12" ry="8" fill="#6a4a32" stroke="#3a2618" stroke-width="0.9"/><path d="M9 11.5 q5 -3 10 -1" stroke="#7a5a40" stroke-width="2" fill="none"/><circle cx="22" cy="10" r="1.8" fill="#6a4a32" stroke="#3a2618" stroke-width="0.7"/><circle cx="27.5" cy="9.8" r="1.8" fill="#6a4a32" stroke="#3a2618" stroke-width="0.7"/><circle cx="25" cy="15" r="5.5" fill="#6a4a32" stroke="#3a2618" stroke-width="0.9"/><ellipse cx="28.5" cy="17" rx="2.8" ry="2.1" fill="#c8a080" stroke="#3a2618" stroke-width="0.6"/><circle cx="30.4" cy="16.3" r="1" fill="#1a1008"/><circle cx="25.4" cy="13.6" r="0.85" fill="#1a1008"/>');
ANIMAL_ART.tiger = svg(32, 32, shadow(12) + '<path d="M5 18 q-4 2 -3 -5" stroke="#e08a30" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M8 23 v6 M12 24 v5 M18 24 v5 M22 23 v6" stroke="#c06a20" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="14.5" cy="19" rx="10" ry="5.5" fill="#e08a30" stroke="#6a3a10" stroke-width="0.8"/><ellipse cx="15" cy="22.5" rx="6" ry="1.6" fill="#f8f0e0"/><path d="M9 14.5 l1 5 M12.5 13.7 l0.6 5.5 M16 13.6 l0 5.4 M19.5 14 l-0.6 5" stroke="#2a1a10" stroke-width="1.2" stroke-linecap="round"/><circle cx="22.8" cy="11" r="1.6" fill="#e08a30" stroke="#6a3a10" stroke-width="0.7"/><circle cx="28" cy="11" r="1.6" fill="#e08a30" stroke="#6a3a10" stroke-width="0.7"/><circle cx="25.4" cy="15" r="5" fill="#e08a30" stroke="#6a3a10" stroke-width="0.8"/><ellipse cx="25.6" cy="17.6" rx="3" ry="2" fill="#f8f0e0"/><path d="M23.5 11 l0.5 2 M25.4 10.5 v2 M27.3 11 l-0.5 2" stroke="#2a1a10" stroke-width="0.9"/><circle cx="23.8" cy="14.4" r="0.8" fill="#2a1810"/><circle cx="27.2" cy="14.4" r="0.8" fill="#2a1810"/><path d="M24.7 16.4 h1.6 l-0.8 1 Z" fill="#c05050"/>');
ANIMAL_ART.elephant = svg(32, 32, shadow(13, 30, 2) + [6, 11, 17, 22].map((x) => `<rect x="${x}" y="21" width="4" height="8.5" rx="1.5" fill="#7a7a84" stroke="#4a4a54" stroke-width="0.6"/>`).join('') + '<path d="M2.5 16 q-1 4 0 6" stroke="#4a4a54" stroke-width="0.9" fill="none"/><ellipse cx="14" cy="16.5" rx="12" ry="8.5" fill="#9a9aa4" stroke="#4a4a54" stroke-width="0.9"/><circle cx="25" cy="13" r="6" fill="#9a9aa4" stroke="#4a4a54" stroke-width="0.9"/><path d="M29 15 q2.5 4 1 9 q-0.4 1.4 -1.6 0.6 q0.6 -4 -1.6 -7.6 Z" fill="#9a9aa4" stroke="#4a4a54" stroke-width="0.8"/><path d="M27.5 17.5 q2 2 4.5 1.5" stroke="#f4eee0" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M22 8 q-6 1 -5 8 q1 4 5 3 q2 -5 0 -11 Z" fill="#b0b0ba" stroke="#4a4a54" stroke-width="0.8"/><circle cx="26.6" cy="11.5" r="0.8" fill="#1a1a20"/>');
ANIMAL_ART.camel = svg(32, 32, shadow(12) + '<path d="M7 21 v8.5 M10.5 21.5 v8 M17.5 21.5 v8 M21 21 v8.5" stroke="#a88048" stroke-width="2" stroke-linecap="round"/><path d="M4.5 17 q-1.5 3 -0.5 6" stroke="#7a5a2a" stroke-width="0.9" fill="none"/><ellipse cx="14" cy="18" rx="9.5" ry="4.6" fill="#d0a868" stroke="#7a5a2a" stroke-width="0.8"/><path d="M8.6 15.2 q4.4 -10 9.4 0 Z" fill="#d0a868" stroke="#7a5a2a" stroke-width="0.8"/><path d="M21 17 q3 -3 3 -9 l3 0 q0 7 -3 11 Z" fill="#d0a868" stroke="#7a5a2a" stroke-width="0.8"/><path d="M25 5.5 l-0.6 -1.8 l1.4 0.8 Z" fill="#a88048"/><ellipse cx="27.5" cy="7.5" rx="3.8" ry="2.4" fill="#d0a868" stroke="#7a5a2a" stroke-width="0.8"/><circle cx="27.4" cy="6.8" r="0.7" fill="#2a1810"/>');
ANIMAL_ART.alpaca = svg(32, 32, shadow(10) + '<path d="M9 22 v7.5 M12.5 22.5 v7 M17.5 22.5 v7 M21 22 v7.5" stroke="#b89870" stroke-width="2" stroke-linecap="round"/>' + [[10, 19], [15, 18], [20, 19], [12.5, 22], [18, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#f0e0c4" stroke="#c8b08a" stroke-width="0.6"/>`).join('') + '<path d="M20 18 q2 -4 1.5 -10 l4 0 q1 6 -1 10 Z" fill="#f0e0c4" stroke="#c8b08a" stroke-width="0.6"/><path d="M22 5 l-0.6 -3.4 l1.8 1.6 Z M25.5 4.4 l0.4 -3.4 l1.4 2.2 Z" fill="#e0c8a0"/><ellipse cx="24.5" cy="7" rx="3.6" ry="3.2" fill="#f0e0c4" stroke="#c8b08a" stroke-width="0.6"/><circle cx="23.5" cy="4.6" r="2.2" fill="#fff8ea"/><ellipse cx="27.4" cy="8.2" rx="1.6" ry="1.3" fill="#e0c8a0"/><circle cx="25" cy="6.6" r="0.7" fill="#2a1810"/>');
ANIMAL_ART.cow = svg(32, 32, shadow(12) + [7, 11.5, 18, 22.5].map((x) => `<rect x="${x}" y="22" width="3" height="7.5" rx="1.2" fill="#e8e0d4" stroke="#5a5048" stroke-width="0.6"/>`).join('') + '<path d="M3.6 14 q-2 3 -1 8" stroke="#4a4038" stroke-width="0.9" fill="none"/><rect x="3.5" y="12" width="21" height="12" rx="5.5" fill="#f4f0e8" stroke="#4a4038" stroke-width="0.9"/><path d="M8 12.5 q3 3 0 6 q-3 1 -4 -1 v-4 q1 -1.5 4 -1 Z" fill="#2a2420"/><ellipse cx="17" cy="17" rx="3.2" ry="2.4" fill="#2a2420"/><ellipse cx="15" cy="24" rx="2.4" ry="1.4" fill="#f0b0b0"/><path d="M23 9.5 q-1.5 -3 0.5 -4 M29 9.5 q1.5 -3 -0.5 -4" stroke="#e8dcb8" stroke-width="1.3" fill="none" stroke-linecap="round"/><rect x="22" y="9" width="8" height="9" rx="3.5" fill="#f4f0e8" stroke="#4a4038" stroke-width="0.9"/><path d="M27 9.2 h2.5 v3 q-2 0 -2.5 -3 Z" fill="#2a2420"/><rect x="24.5" y="14" width="6" height="4.6" rx="2" fill="#f0b8b0" stroke="#4a4038" stroke-width="0.6"/><circle cx="25.4" cy="12" r="0.8" fill="#1a1008"/><circle cx="26.6" cy="16.2" r="0.45" fill="#6a4a40"/><circle cx="28.6" cy="16.2" r="0.45" fill="#6a4a40"/>');
ANIMAL_ART.ostrich = svg(32, 32, shadow(8) + '<path d="M13 20 l-1 9 M17 20 l1 9" stroke="#e8b0a0" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="14" cy="16" rx="8" ry="5.5" fill="#3a3038" stroke="#1a1018" stroke-width="0.8"/><path d="M6.5 14 q-3 -2 -3.5 1 q1.5 2 4 1.5 Z" fill="#f4f0e8"/><path d="M10 13 q5 -2 9 1 q-4 3 -9 1 Z" fill="#5a4c58"/><path d="M20 14 q2 -4 1.6 -10" stroke="#e8b0a0" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="22.6" cy="3.8" rx="2.4" ry="2" fill="#e8b0a0" stroke="#8a5a50" stroke-width="0.6"/><path d="M24.6 3.6 l3 0.8 l-3 0.8 Z" fill="#d89a50"/><circle cx="23" cy="3.3" r="0.6" fill="#1a1008"/>');
ANIMAL_ART.penguin = svg(32, 32, shadow(7, 29.5, 1.6) + '<path d="M12.5 28.5 h4 M17 28.5 h4" stroke="#f0a030" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="16" cy="18" rx="7.5" ry="10" fill="#2a2a34" stroke="#101018" stroke-width="0.8"/><ellipse cx="17" cy="20" rx="5" ry="7.5" fill="#f8f8f4"/><path d="M9 17 q-3 4 -1 8 q2 -3 2 -6 Z" fill="#2a2a34"/><circle cx="15" cy="12" r="1" fill="#fff"/><circle cx="15.2" cy="12" r="0.55" fill="#101018"/><circle cx="19.5" cy="12" r="1" fill="#fff"/><circle cx="19.7" cy="12" r="0.55" fill="#101018"/><path d="M16.6 13.5 l3.4 1 l-3.4 1 Z" fill="#f0a030"/><circle cx="21" cy="15.5" r="1" fill="#f8a0a0" opacity="0.7"/>');
ANIMAL_ART.mofubee = svg(32, 32, '<ellipse cx="16" cy="29" rx="6" ry="1.4" fill="#000" opacity="0.15"/><ellipse cx="12" cy="9" rx="4" ry="5" fill="#e8f4ff" stroke="#9ab8d8" stroke-width="0.6" opacity="0.9" transform="rotate(-20 12 9)"/><ellipse cx="18" cy="8.5" rx="3.6" ry="4.6" fill="#e8f4ff" stroke="#9ab8d8" stroke-width="0.6" opacity="0.9" transform="rotate(15 18 8.5)"/><path d="M7 18 l-3 0.6 l3 0.8 Z" fill="#3a2a18"/><circle cx="15" cy="17" r="8" fill="#f8c838" stroke="#a87810" stroke-width="0.8"/><path d="M10 11.5 q-2 5.5 0 11 M14.5 9.5 q-2 7.5 0 15" stroke="#3a2a18" stroke-width="2" fill="none"/><path d="M19 10 q1 -4 3 -4.5 M21 10.5 q2 -3 4 -3" stroke="#3a2a18" stroke-width="0.8" fill="none"/><circle cx="20" cy="15.5" r="1.1" fill="#2a1810"/><circle cx="20.3" cy="15.1" r="0.35" fill="#fff"/><circle cx="21.5" cy="18.5" r="1" fill="#f89090" opacity="0.7"/>');
ANIMAL_ART.unicorn = svg(32, 32, shadow(12) + '<path d="M7 21 v8.5 M10.5 21.5 v8 M17.5 21.5 v8 M21 21 v8.5" stroke="#d8d4e8" stroke-width="2.2" stroke-linecap="round"/><path d="M5 16 q-5 3 -3 10 q2 -5 4 -7 Z" fill="#c8a0f0"/><ellipse cx="14" cy="17.5" rx="9.5" ry="5" fill="#f8f6ff" stroke="#8a84a8" stroke-width="0.8"/><path d="M20 16 q1 -7 5 -9 q4 -1 6 3 q0.5 2 -1.5 2.8 l-3 -0.4 q-1 3 -1.5 6 Z" fill="#f8f6ff" stroke="#8a84a8" stroke-width="0.8"/><path d="M20.5 14 q0 -6 4 -8 q-3 3 -2 7 q-1 -2 -2 1 Z" fill="#f0a0c8"/><path d="M22 9 q1 -3 3 -3.5" stroke="#a0c8f0" stroke-width="1.6" fill="none"/><path d="M27 6.5 l3 -6 l-0.6 6.8 Z" fill="#f0d060" stroke="#b08a20" stroke-width="0.5"/><circle cx="27.4" cy="8.6" r="0.8" fill="#2a2040"/><path d="M8 9 l0.6 1.6 l1.6 0.6 l-1.6 0.6 l-0.6 1.6 l-0.6 -1.6 l-1.6 -0.6 l1.6 -0.6 Z" fill="#f8e070"/>');
ANIMAL_ART.griffin = svg(32, 32, shadow(12) + '<rect x="6" y="22" width="3" height="7" rx="1.2" fill="#b08040"/><rect x="10" y="22.5" width="3" height="6.5" rx="1.2" fill="#b08040"/><path d="M18.5 22 v7 M22 22 v7" stroke="#e0b040" stroke-width="2" stroke-linecap="round"/><path d="M5 17 q-4 2 -3.5 -4 q0.5 -1.5 1.5 -0.5" stroke="#b08040" stroke-width="1.5" fill="none"/><ellipse cx="13.5" cy="18.5" rx="9" ry="5.2" fill="#c89a50" stroke="#6a4a20" stroke-width="0.8"/><path d="M10 15 q4 -12 16 -12 q-3 2 -4 4 q-2 0 -3 2 q-2 0 -3 2 q-3 1 -6 4 Z" fill="#e8d8b8" stroke="#6a5a40" stroke-width="0.7"/><path d="M19 19 q-1 -6 3 -9 q4 -2 7 1 q1 2 0 3 l-3 0 q0 4 -3 7 Z" fill="#f4f0e4" stroke="#6a5a40" stroke-width="0.7"/><path d="M28.5 11.5 l3 1.4 l-2.4 1.6 q-1 -0.6 -0.6 -3 Z" fill="#f0b830" stroke="#8a6010" stroke-width="0.5"/><circle cx="26" cy="11.6" r="0.85" fill="#1a1008"/>');
ANIMAL_ART.salamander = svg(32, 32, shadow(11, 28, 1.6) + '<path d="M9 21 l-2 4 M12 22 l1 3.5 M18 22 l-1 3.5 M21 21 l2 4" stroke="#b03a1a" stroke-width="1.8" stroke-linecap="round"/><path d="M8 20 q-6 1 -6 -4 q2 2 6 1.5 Z" fill="#e0502a" stroke="#7a2210" stroke-width="0.7"/><path d="M2.5 16 q-1.5 -4 1 -6.5 q0 2.5 1.5 3 q0 -3 2 -4 q-0.5 3 0.5 4.5 q-2 2.5 -5 3 Z" fill="#f8a030"/><path d="M3.5 15 q0 -2 1 -3 q0.5 1.5 1.5 2 Z" fill="#fff0a0"/><ellipse cx="15" cy="19.5" rx="8" ry="3.8" fill="#e0502a" stroke="#7a2210" stroke-width="0.8"/><circle cx="12" cy="18.5" r="1" fill="#f8c040"/><circle cx="16" cy="18" r="1" fill="#f8c040"/><ellipse cx="24.5" cy="18" rx="4.5" ry="3.2" fill="#e0502a" stroke="#7a2210" stroke-width="0.8"/><circle cx="25.4" cy="16.8" r="1.1" fill="#f8e060"/><circle cx="25.6" cy="16.8" r="0.5" fill="#1a0808"/><path d="M26 19.5 q1.5 0.6 2.8 -0.2" stroke="#7a2210" stroke-width="0.6" fill="none"/>');
ANIMAL_ART.mammoth = svg(32, 32, shadow(13, 30, 2) + [6, 11, 17, 22].map((x) => `<rect x="${x}" y="22" width="4.2" height="8" rx="1.6" fill="#6a4a32"/>`).join('') + '<path d="M3 20 q-1 -11 11 -12 q9 -1 12 5 l0 8 q-4 4 -12 3 q-9 0 -11 -4 Z" fill="#8a6a4a" stroke="#4a3420" stroke-width="0.9"/><path d="M6 14 q1 3 0 5 M10 11 q1 3 0 6 M14 10.5 q1 3 0 6 M18 11 q1 3 0 6" stroke="#6a4a32" stroke-width="0.8" fill="none"/><circle cx="25" cy="13.5" r="5.2" fill="#8a6a4a" stroke="#4a3420" stroke-width="0.9"/><path d="M22 9 q2 -4 5 -1" stroke="#6a4a32" stroke-width="1.5" fill="none"/><path d="M28.5 15 q2.5 4 1.2 9.5 q-0.5 1.2 -1.6 0.5 q0.6 -4.5 -1.4 -8 Z" fill="#8a6a4a" stroke="#4a3420" stroke-width="0.7"/><path d="M27 17.5 q5 2 4 -3" stroke="#f4eee0" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="26.4" cy="12.6" r="0.8" fill="#1a1008"/>');

/** 動物・魔物の死体（ひっくり返った姿） */
for (const [k, art] of Object.entries({ ...ANIMAL_ART, wolf: MONSTER.wolf, ogre: MONSTER.ogre })) {
  const inner = art.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 x="2" y="2" width="28" height="28"');
  ITEM_ART[`corpse_${k}`] = svg(32, 32, `<g transform="translate(0 32) scale(1 -1)">${inner}</g><path d="M6 27 q10 3 20 0" stroke="#7a2a24" stroke-width="1.4" opacity="0.6" fill="none"/>`);
}

// ---------- アンデッド（闇魔導士のイニシエーション。人の死体は地図では元の見た目を青白く描き、ここは図鑑・パネル用と白骨） ----------
ANIMAL_ART.undead = svg(32, 32, '<ellipse cx="16" cy="30" rx="8" ry="1.6" fill="#000" opacity="0.22"/>' +
  '<path d="M13 22 l-1.4 7.5 M19 22 l1.2 7.5" stroke="#4a5a3a" stroke-width="2.4" stroke-linecap="round"/>' +
  '<path d="M10.5 13 q5.5 -2.6 11 0 l-0.6 10 q-4.8 1.6 -9.6 0 Z" fill="#5a5a4a" stroke="#2a2a20" stroke-width="0.8"/><path d="M12 23 l1 -2 l1 2 l1.2 -1.6 l1 1.6 l1.2 -2 l1 2" stroke="#2a2a20" stroke-width="0.6" fill="none"/>' +
  '<path d="M10.5 14.5 q-4 2 -6 1 M21.5 14.5 q4 2 6 1" stroke="#9ab088" stroke-width="2" fill="none" stroke-linecap="round"/>' +
  '<circle cx="16" cy="9" r="5" fill="#9ab088" stroke="#3a4a2a" stroke-width="0.8"/><path d="M11.4 7.4 q4.6 -5 9.2 0 q-2 -1.6 -4.6 -1.4 q-2.8 -0.2 -4.6 1.4 Z" fill="#4a3a2a"/>' +
  '<circle cx="14.2" cy="9.2" r="1" fill="#e8f0a0"/><circle cx="17.8" cy="9.2" r="1" fill="#e8f0a0"/><path d="M14.4 12 q1.6 -0.8 3.2 0" stroke="#2a2a20" stroke-width="0.6" fill="none"/><path d="M19.5 6.5 l-1 2" stroke="#6a2a24" stroke-width="0.6"/>');
ANIMAL_ART.skeleton = svg(32, 32, '<ellipse cx="16" cy="30" rx="8" ry="1.6" fill="#000" opacity="0.22"/>' +
  '<path d="M13.5 22 l-1.2 7.5 M18.5 22 l1.2 7.5" stroke="#e8e0cc" stroke-width="1.6" stroke-linecap="round"/><path d="M11.4 29.6 h2 M19 29.6 h2" stroke="#e8e0cc" stroke-width="1.2" stroke-linecap="round"/>' +
  '<path d="M16 13.5 v8.5" stroke="#e8e0cc" stroke-width="1.6"/><path d="M12 15 q4 1.4 8 0 M12.4 17.2 q3.6 1.2 7.2 0 M13 19.4 q3 1 6 0" stroke="#e8e0cc" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
  '<path d="M12.6 22 q3.4 -1.6 6.8 0" stroke="#e8e0cc" stroke-width="1.4" fill="none" stroke-linecap="round"/>' +
  '<path d="M12 14 l-4 4.5 l-1 3 M20 14 l4 4.5 l1 3" stroke="#e8e0cc" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<path d="M11.2 9 q0 -5.4 4.8 -5.4 q4.8 0 4.8 5.4 q0 2.6 -1.8 3.4 v1.6 h-6 v-1.6 q-1.8 -0.8 -1.8 -3.4 Z" fill="#f0e8d4" stroke="#8a806a" stroke-width="0.7"/>' +
  '<ellipse cx="14" cy="9.4" rx="1.4" ry="1.6" fill="#2a2018"/><ellipse cx="18" cy="9.4" rx="1.4" ry="1.6" fill="#2a2018"/><circle cx="14" cy="9.4" r="0.5" fill="#c070ff"/><circle cx="18" cy="9.4" r="0.5" fill="#c070ff"/>' +
  '<path d="M15.4 11.4 l0.6 -0.8 l0.6 0.8 Z" fill="#2a2018"/><path d="M13.8 13 v1 M15.2 13 v1 M16.8 13 v1 M18.2 13 v1" stroke="#8a806a" stroke-width="0.4"/>');
ANIMAL_ART.deadwolf = MONSTER.wolf;
ANIMAL_ART.deadogre = MONSTER.ogre;
// ---------- 天魔の器: 使役した魔物（襲撃の魔物の絵＋首の紫の刻印）と使い魔（小さなこうもりの魔物） ----------
const brand = (cx: number, cy: number) => `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#2a1030" stroke="#c070ff" stroke-width="0.9"/><path d="M${cx - 1.4} ${cy} h2.8 M${cx} ${cy - 1.4} v2.8" stroke="#e0b0ff" stroke-width="0.7"/>`;
const withBrand = (src: string, cx: number, cy: number) => src.replace(/<\/svg>$/, `${brand(cx, cy)}</svg>`);
ANIMAL_ART.m_slime = withBrand(MONSTER.slime, 16, 13);
ANIMAL_ART.m_wolf = withBrand(MONSTER.wolf, 22, 15);
ANIMAL_ART.m_ogre = withBrand(MONSTER.ogre, 16, 11);
ANIMAL_ART.familiar = svg(32, 32, '<ellipse cx="16" cy="30" rx="4.5" ry="1.1" fill="#000" opacity="0.15"/><circle cx="16" cy="15" r="11" fill="#c890ff" opacity="0.2"/>' +
  '<path d="M13 15 q-6 -6 -11 -3 q3 1 2.6 3.4 q2.4 -1.2 3.6 0.8 q1.8 -1.6 4.8 -1.2 Z" fill="#3a2048" stroke="#1a0820" stroke-width="0.6"/>' +
  '<path d="M19 15 q6 -6 11 -3 q-3 1 -2.6 3.4 q-2.4 -1.2 -3.6 0.8 q-1.8 -1.6 -4.8 -1.2 Z" fill="#3a2048" stroke="#1a0820" stroke-width="0.6"/>' +
  '<ellipse cx="16" cy="17" rx="4.6" ry="5" fill="#4a2a5a" stroke="#1a0820" stroke-width="0.7"/><path d="M13 12.6 l-0.6 -3 l2 1.8 Z M19 12.6 l0.6 -3 l-2 1.8 Z" fill="#4a2a5a" stroke="#1a0820" stroke-width="0.5"/>' +
  '<circle cx="14.4" cy="15.6" r="1.1" fill="#ffd040"/><circle cx="17.6" cy="15.6" r="1.1" fill="#ffd040"/><path d="M15 19 l0.5 0.8 l0.5 -0.8 M16 19 l0.5 0.8 l0.5 -0.8" stroke="#fff" stroke-width="0.5" fill="none"/>' +
  '<path d="M16 22 q0 3 2.5 4 l-0.5 -1.4 l1.6 0.2" stroke="#3a2048" stroke-width="0.9" fill="none"/>');

// ---------- 魔石作業台（ふつうの作業台の絵に魔石の飾りと紫の光） ----------
/** 絵の中身（<svg> の内側）を取り出す */
const svgBody = (src: string) => src.slice(src.indexOf('>') + 1, src.lastIndexOf('</svg>'));
function manaBenchSvg(base: string, w: number, h: number, lit: boolean): string {
  let b = '';
  if (lit) b += `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="#b48cff" opacity="0.22"/>`;
  b += svgBody(base);
  // 縁の鉄の補強と魔石のはめ込み
  b += `<rect x="1.5" y="${h - 9}" width="${w - 3}" height="2.4" rx="1" fill="#7a7e88" stroke="#454850" stroke-width="0.5"/>`;
  const cx = w - 6, cy = 6;
  if (lit) b += `<circle cx="${cx}" cy="${cy}" r="6" fill="#c8a8ff" opacity="0.45"/>`;
  b += `<path d="M${cx} ${cy - 5} L${cx + 3.6} ${cy} L${cx} ${cy + 5} L${cx - 3.6} ${cy} Z" fill="${lit ? '#a27af5' : '#5e5470'}" stroke="${lit ? '#ffffff' : '#3a3446'}" stroke-width="0.8"/>`;
  b += `<path d="M${cx} ${cy - 5} L${cx - 3.6} ${cy} L${cx} ${cy - 1} Z" fill="#fff" opacity="${lit ? 0.6 : 0.2}"/>`;
  if (!lit) b += `<circle cx="${cx - 9}" cy="${cy}" r="3.6" fill="#d0544a" stroke="#fff" stroke-width="0.9"/><path d="M${cx - 9} ${cy - 2} V${cy + 0.6} M${cx - 9} ${cy + 1.8} V${cy + 2}" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>`;
  else b += `<circle cx="${w * 0.25}" cy="${h * 0.3}" r="1" fill="#e8dcff"/><circle cx="${w * 0.6}" cy="${h * 0.2}" r="0.8" fill="#e8dcff"/>`;
  return svg(w, h, b);
}
/** 魔石作業台の絵: `${def}${_v}_${on|off}_${lit|empty}` */
for (const [def, on, off, w, h] of [
  ['manastove', BUILD.stove_on, BUILD.stove_off, 32, 32],
  ['manacraft', BUILD.craftbench_on, BUILD.craftbench_off, 32, 32],
  ['manaresearch', BUILD.researchbench, BUILD.researchbench, 32, 32],
  ['manasew', BUILD.sewbench, BUILD.sewbench, 64, 32],
  ['manasew_v', BUILD.sewbench_v, BUILD.sewbench_v, 32, 64],
] as [string, string, string, number, number][]) {
  for (const lit of [true, false]) {
    BUILD[`${def}_on_${lit ? 'lit' : 'empty'}`] = manaBenchSvg(on, w, h, lit);
    BUILD[`${def}_off_${lit ? 'lit' : 'empty'}`] = manaBenchSvg(off, w, h, lit);
  }
}

// ---- 召喚獣（召喚士の魔法） ----
ANIMAL_ART.fairy = svg(32, 32, '<ellipse cx="16" cy="30" rx="5" ry="1.2" fill="#000" opacity="0.12"/><circle cx="16" cy="16" r="12" fill="#f8c8ff" opacity="0.18"/>' +
  '<ellipse cx="10" cy="12" rx="5.5" ry="7" fill="#e8f4ff" stroke="#b49cf0" stroke-width="0.6" opacity="0.85" transform="rotate(-28 10 12)"/><ellipse cx="22" cy="12" rx="5.5" ry="7" fill="#e8f4ff" stroke="#b49cf0" stroke-width="0.6" opacity="0.85" transform="rotate(28 22 12)"/>' +
  '<ellipse cx="11" cy="20" rx="3.4" ry="4.4" fill="#f4e8ff" stroke="#b49cf0" stroke-width="0.5" opacity="0.8" transform="rotate(-40 11 20)"/><ellipse cx="21" cy="20" rx="3.4" ry="4.4" fill="#f4e8ff" stroke="#b49cf0" stroke-width="0.5" opacity="0.8" transform="rotate(40 21 20)"/>' +
  '<path d="M13 18 q3 -2 6 0 l1.6 7 q-4.6 1.6 -9.2 0 Z" fill="#f08ac8" stroke="#a04a88" stroke-width="0.6"/><path d="M14.6 25 l-0.4 3 M17.4 25 l0.4 3" stroke="#f4d8c8" stroke-width="1.1" stroke-linecap="round"/>' +
  '<circle cx="16" cy="13.5" r="4.2" fill="#fbe6d8" stroke="#8a5a6a" stroke-width="0.6"/><path d="M11.8 13 q0 -5.4 4.2 -5.4 q4.4 0 4.4 5.4 q-1.2 -2.6 -4.4 -2.8 q-3 0.2 -4.2 2.8 Z" fill="#ffe070" stroke="#c8a030" stroke-width="0.5"/>' +
  '<circle cx="14.6" cy="14" r="0.75" fill="#5a2a6a"/><circle cx="17.4" cy="14" r="0.75" fill="#5a2a6a"/><path d="M15.4 15.8 q0.6 0.5 1.2 0" stroke="#c05a7a" stroke-width="0.5" fill="none"/>' +
  '<path d="M25 6 l0.6 1.5 l1.5 0.6 l-1.5 0.6 l-0.6 1.5 l-0.6 -1.5 l-1.5 -0.6 l1.5 -0.6 Z M6 24 l0.5 1.2 l1.2 0.5 l-1.2 0.5 l-0.5 1.2 l-0.5 -1.2 l-1.2 -0.5 l1.2 -0.5 Z" fill="#fff6a0"/>');
ANIMAL_ART.golem = svg(32, 32, '<ellipse cx="16" cy="30" rx="12" ry="2" fill="#000" opacity="0.25"/>' +
  '<rect x="9" y="21" width="5.5" height="8.5" rx="1.5" fill="#7a6e62" stroke="#3e362e" stroke-width="0.8"/><rect x="17.5" y="21" width="5.5" height="8.5" rx="1.5" fill="#7a6e62" stroke="#3e362e" stroke-width="0.8"/>' +
  '<path d="M6 11 q10 -5 20 0 l1 11 q-11 3 -22 0 Z" fill="#9a8a78" stroke="#3e362e" stroke-width="0.9"/><path d="M10 14 l3 2 l-1 3 M20 13 l-2 3 l2 2" stroke="#5e5248" stroke-width="0.8" fill="none"/>' +
  '<rect x="1.5" y="12" width="5" height="11" rx="2" fill="#8a7c6a" stroke="#3e362e" stroke-width="0.8"/><rect x="25.5" y="12" width="5" height="11" rx="2" fill="#8a7c6a" stroke="#3e362e" stroke-width="0.8"/>' +
  '<rect x="11" y="3" width="10" height="8.5" rx="2.5" fill="#a89886" stroke="#3e362e" stroke-width="0.9"/><path d="M13 7.5 h2.2 M16.8 7.5 h2.2" stroke="#6af0ff" stroke-width="1.4" stroke-linecap="round"/>' +
  '<path d="M14 17 l2 -2 l2 2 l-2 2 Z" fill="#6af0ff" opacity="0.85"/><path d="M8 25 l1 -1 M23 26 l1 -1" stroke="#5a7a3a" stroke-width="1.2"/>');
ANIMAL_ART.devil = svg(32, 32, '<ellipse cx="16" cy="30" rx="8" ry="1.6" fill="#000" opacity="0.22"/>' +
  '<path d="M9 14 q-8 -4 -8 4 q3 -2 5 0 q1 -3 3 -1 Z" fill="#4a1a3a" stroke="#2a0a1e" stroke-width="0.6"/><path d="M23 14 q8 -4 8 4 q-3 -2 -5 0 q-1 -3 -3 -1 Z" fill="#4a1a3a" stroke="#2a0a1e" stroke-width="0.6"/>' +
  '<path d="M20 22 q8 2 6 7 l1.6 1 l-2.6 0.4 l0.2 -1.6" stroke="#6a2440" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
  '<path d="M13 22 l-1 7.5 M19 22 l1 7.5" stroke="#6a2440" stroke-width="2.2" stroke-linecap="round"/><path d="M10.5 13 q5.5 -3 11 0 l-1 10 q-4.5 1.6 -9 0 Z" fill="#8a3a5a" stroke="#3a1028" stroke-width="0.8"/>' +
  '<path d="M10.5 14 l-3 6 l1.6 0.4 M21.5 14 l3 6 l-1.6 0.4" stroke="#8a3a5a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M7 21 l-1 1.5 M8 21.5 l-0.2 1.8 M25 21 l1 1.5 M24 21.5 l0.2 1.8" stroke="#f0e0d0" stroke-width="0.6"/>' +
  '<circle cx="16" cy="9" r="5" fill="#9a4466" stroke="#3a1028" stroke-width="0.8"/><path d="M12.4 6 q-2 -4 -0.6 -5.4 q0.6 2.6 2.4 3.6 Z M19.6 6 q2 -4 0.6 -5.4 q-0.6 2.6 -2.4 3.6 Z" fill="#e8d8b8" stroke="#6a5a40" stroke-width="0.5"/>' +
  '<path d="M13.4 8.8 l2 0.6 M18.6 8.8 l-2 0.6" stroke="#ffd040" stroke-width="1.1" stroke-linecap="round"/><path d="M14.4 11.6 q1.6 1 3.2 0" stroke="#2a0a1e" stroke-width="0.6" fill="none"/>');
ANIMAL_ART.dragon = svg(32, 32, '<ellipse cx="16" cy="30" rx="13" ry="2" fill="#000" opacity="0.25"/>' +
  '<path d="M6 19 q-5 0 -5.5 5 q1.6 -1 3.2 -0.4 l-1 2 q3 -1 4 -4 Z" fill="#b03a2e" stroke="#5a1a12" stroke-width="0.6"/>' +
  '<path d="M11 13 q-3 -10 6 -12 q-1 3 1 5 q2 -3 5 -2 q-2 3 -1 6 Z" fill="#e8763a" stroke="#6a2a12" stroke-width="0.7" opacity="0.95"/><path d="M13 11 l3 -7 M16 11 l4 -5" stroke="#a84a22" stroke-width="0.6"/>' +
  '<rect x="7" y="21" width="3.4" height="8" rx="1.4" fill="#a8342a"/><rect x="18" y="21" width="3.4" height="8" rx="1.4" fill="#a8342a"/>' +
  '<ellipse cx="13.5" cy="18.5" rx="9.5" ry="5.6" fill="#d04a3a" stroke="#5a1a12" stroke-width="0.9"/><path d="M8 21.5 q6 3 12 0" stroke="#f0c070" stroke-width="2" fill="none" opacity="0.8"/>' +
  '<path d="M6 13.4 l1.4 -2 l1.2 1.8 l1.4 -2.2 l1.2 2 l1.4 -2 l1.2 2" stroke="#f0c070" stroke-width="1" fill="none"/>' +
  '<path d="M20 17 q0 -6 4 -8.5 q4 -1 7 2 l-0.4 2.6 l-3 0.4 q-1 3 -3 5 Z" fill="#d04a3a" stroke="#5a1a12" stroke-width="0.8"/><path d="M23 9 l-1 -4 l2.6 3 M26 8.4 l1 -4 l1 3.8" fill="#f0e0c0" stroke="#8a7a5a" stroke-width="0.6"/>' +
  '<circle cx="26.4" cy="10.8" r="1" fill="#ffe040"/><circle cx="26.6" cy="10.8" r="0.45" fill="#2a0a06"/><path d="M28.5 13.4 l1 0.6 M27 13.8 l0.6 0.8" stroke="#fff" stroke-width="0.6"/>');
