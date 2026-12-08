/**
 * 材質の塗り分け: 既定の材質で描いた SVG の「その材質らしい色」を、選んだ材質の色に置き換える。
 * 例: 木の椅子の茶色 → 石の灰色。明るさの差（影・ハイライト）はそのまま残す。
 */
import { STUFF_BY_KEY } from '../../data/stuff';

type HSL = [number, number, number];

function hexToHsl(hex: string): HSL {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex([h, s, l]: HSL): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** その材質らしい色か（置き換える色） */
const FAMILY: Record<string, (h: number, s: number, l: number) => boolean> = {
  wood: (h, s, l) => h >= 12 && h <= 45 && s >= 0.2 && l >= 0.1 && l <= 0.8,
  stone: (_h, s, l) => s <= 0.16 && l >= 0.25 && l <= 0.92,
  iron: (_h, s, l) => s <= 0.2 && l >= 0.25 && l <= 0.9,
  manastone: (h, s) => h >= 240 && h <= 295 && s >= 0.3,
  tanned: (h, s, l) => h >= 10 && h <= 45 && s >= 0.2 && l >= 0.1 && l <= 0.75,
  wool: () => true,
  cotton: () => true,
};
/** 塗り分けの基準の色（布は色をはっきり変える） */
const BASE: Record<string, string> = { wool: '#e8a8b8', cotton: '#a8c8e0' };
const baseColor = (k: string) => BASE[k] ?? STUFF_BY_KEY[k]?.color[0] ?? '#888888';

/** SVG の材質の色を置き換える */
export function recolorSvg(svg: string, from: string, to: string): string {
  if (from === to) return svg;
  const fam = FAMILY[from];
  if (!fam) return svg;
  const [fh, fs, fl] = hexToHsl(baseColor(from));
  const [th, ts, tl] = hexToHsl(baseColor(to));
  const grey = fs < 0.08;
  const memo = new Map<string, string>();
  return svg.replace(/#[0-9a-fA-F]{6}\b/g, (c) => {
    let out = memo.get(c);
    if (out === undefined) {
      const [h, s, l] = hexToHsl(c);
      out = fam(h, s, l) ? hslToHex([(grey ? th : th + (h - fh) + 360) % 360, clamp(ts + (s - fs)), clamp(tl + (l - fl), 0.05, 0.97)]) : c;
      memo.set(c, out);
    }
    return out;
  });
}

/** 材質つきの絵のキー（`元のキー@既定>材質`）を分ける。材質なしなら null */
export function splitStuffKey(key: string): { base: string; from: string; to: string } | null {
  const at = key.lastIndexOf('@');
  if (at < 0) return null;
  const [from, to] = key.slice(at + 1).split('>');
  return from && to ? { base: key.slice(0, at), from, to } : null;
}
