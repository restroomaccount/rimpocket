import { Rng } from '../core/rng';
import { TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { BIOME_BY_KEY, DEFAULT_BIOME } from '../data/biomes';

export class GridMap {
  readonly tiles: Uint8Array;
  constructor(public readonly width: number, public readonly height: number, tiles?: Uint8Array) {
    this.tiles = tiles ?? new Uint8Array(width * height);
  }
  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }
  get(x: number, y: number): number {
    return this.tiles[y * this.width + x];
  }
  set(x: number, y: number, t: number): void {
    this.tiles[y * this.width + x] = t;
  }
  passable(x: number, y: number): boolean {
    return this.inBounds(x, y) && TERRAINS[this.get(x, y)].passable;
  }
}

/** 値ノイズ（フラクタル） */
function makeNoise(rng: Rng, size = 256) {
  const perm = new Float32Array(size * size);
  for (let i = 0; i < perm.length; i++) perm[i] = rng.next();
  const at = (x: number, y: number) => perm[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const sample = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x: number, y: number, scale: number, octaves = 4) => {
    let v = 0, amp = 1, total = 0, f = 1 / scale;
    for (let o = 0; o < octaves; o++) {
      v += sample(x * f, y * f) * amp;
      total += amp;
      amp *= 0.5;
      f *= 2;
    }
    return v / total;
  };
}

/** 開始地点のまわりを平地寄りにする半径（100×100 のころの「半径の3割」） */
const FLAT_RADIUS = 15;

/** 岩山のうちスチールの鉱脈になるしきい値（高いほど少ない） */
const IRON_THRESHOLD = 0.66;
/**
 * 珍しい鉱脈: 魔石のノイズの別の場所（ずらし x・y）を細かい模様（scale）で見て、しきい値を超えたら鉱脈。
 * 魔石・スチールの鉱脈でない岩山だけが変わる。上から順に優先。乱数は追加で消費しない
 */
export const RARE_VEINS: { key: string; dx: number; dy: number; scale: number; th: number }[] = [
  { key: 'adamantvein', dx: 4100, dy: 2300, scale: 2, th: 0.94 },
  { key: 'goldvein', dx: 2900, dy: 600, scale: 2.2, th: 0.87 },
  { key: 'silvervein', dx: 700, dy: 3300, scale: 2.2, th: 0.83 },
  { key: 'mithrilvein', dx: 1900, dy: 2700, scale: 3, th: 0.835 },
  { key: 'jadevein', dx: 3500, dy: 1300, scale: 3, th: 0.81 },
];

function rareVeinAt(noise: ReturnType<typeof makeNoise>, x: number, y: number): string | undefined {
  return RARE_VEINS.find((v) => noise(x + v.dx, y + v.dy, v.scale, 2) > v.th)?.key;
}

/** シードとバイオームからマップを作る */
export function generateMap(seed: number, width = 100, height = 100, biome = DEFAULT_BIOME): GridMap {
  const B = BIOME_BY_KEY[biome] ?? BIOME_BY_KEY[DEFAULT_BIOME];
  const rng = new Rng(seed);
  const elev = makeNoise(rng);
  const moist = makeNoise(rng);
  const mana = makeNoise(rng);
  const map = new GridMap(width, height);
  const T = TERRAIN_BY_KEY;
  const cx = width / 2, cy = height / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // 中央付近は平地寄りにして初期拠点を確保（平地の広さはマップの広さによらず半径15マスほど）
      const dist = Math.hypot(x - cx, y - cy);
      const dc = dist / (width / 2);
      let e = elev(x, y, 28) * 0.85 + 0.15 * Math.min(1, dc);
      const df = dist / FLAT_RADIUS;
      if (df < 1) e += (0.52 - e) * (1 - df) * 0.9;
      const m = moist(x + 500, y + 500, 18);
      let t: number;
      const ground = T[B.ground].id;
      if (e < B.water) t = T.water.id;
      else if (e < B.water + 0.04) t = T.shallow.id;
      else if (e < B.water + 0.08) t = T.sand.id;
      else if (e > B.rock) {
        // 魔石・スチール・珍しい鉱脈（同じノイズの別の場所を見る。乱数は追加で消費しない）
        if (mana(x + 900, y + 900, 6, 2) > B.mana) t = T.manavein.id;
        else if (mana(x + 300, y + 1700, 5, 2) > IRON_THRESHOLD) t = T.ironvein.id;
        else t = T[rareVeinAt(mana, x, y) ?? 'rock'].id;
      }
      else if (m > B.forestMoist) t = T.forest.id;
      else if (m < B.soilMoist) t = B.ground === 'sand' ? ground : T.soil.id;
      else if (B.ground === 'sand' && e < B.water + 0.14) t = T.grass.id; // オアシスのまわりだけ緑
      else t = ground;
      map.set(x, y, t);
    }
  }
  return map;
}

export function encodeTiles(tiles: Uint8Array): string {
  let s = '';
  for (let i = 0; i < tiles.length; i += 0x8000) s += String.fromCharCode(...tiles.subarray(i, i + 0x8000));
  return btoa(s);
}

export function decodeTiles(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
