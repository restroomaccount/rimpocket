/**
 * 部屋の評価（ルームステータス）。RimWorld と同じ計算:
 * - 広さ: 何もないマス 1.4・物があるマス 0.5（椅子は空き扱い）
 * - 美しさ: 部屋の中のマス＋囲んでいる壁・扉の美しさの合計 ÷ 重み付きの広さ（40マス未満は 20+マス数/2）
 * - 清潔さ: マスごとの清潔さ（床・汚れ）の平均
 * - 富: 部屋の中の設置物・床と、囲んでいる壁・扉の値打ちの合計
 * - 見栄え: 4つを点数化（富/1500・美しさ/3・広さ/125・1+清潔さ/2.5）→ 1を超えた分は対数で丸め →
 *   平均65%＋いちばん低い項目35% → 広さの5倍で頭打ち
 * - 役割: 中の家具の点数がいちばん高いもの（寝室・宿舎・食堂・娯楽室・調理場・作業室・研究室…）
 * 美しさはマスごとの値（beautyGrid）にまとめてから使う。1つの物は置いたマス（左上）でだけ数える。
 */
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY, baseBeauty, stuffOf, type ThingDef } from '../data/things';
import { thingValue } from '../data/factions';
import { qualityBeauty } from '../data/quality';
import type { Thing } from './types';
import type { World } from './world';
import { isBoundary } from './rooms';

// ---------- 汚れ ----------
export type FilthKind = 'dirt' | 'blood';
export interface Filth {
  kind: FilthKind;
  /** 厚み 1..5（掃除の手間） */
  n: number;
  /** できた（最後に足された）tick */
  at: number;
}
export const FILTH_MAX = 5;
export const FILTHS: Record<FilthKind, { name: string; beauty: number; cleanliness: number; cleanTicks: number; days: number }> = {
  // RimWorld: 泥 美しさ−15・清潔さ−5・掃除35、血 −30・−10・70。屋外の美しさは3割
  dirt: { name: '泥よごれ', beauty: -15, cleanliness: -5, cleanTicks: 35, days: 45 },
  blood: { name: '血のあと', beauty: -30, cleanliness: -10, cleanTicks: 70, days: 35 },
};
export const OUTDOOR_FILTH_BEAUTY = 0.3;
/** 屋外の汚れは雨風で消える日数 */
export const OUTDOOR_FILTH_DAYS = 2;

// ---------- 段階 ----------
export interface Tier { min: number; label: string }
function tierOf(tiers: Tier[], v: number): Tier {
  let t = tiers[0];
  for (const x of tiers) if (v >= x.min) t = x;
  return t;
}
export const IMPRESSIVE_TIERS: Tier[] = [
  { min: -Infinity, label: '極度に悪い' },
  { min: 20, label: 'さえない' },
  { min: 30, label: '平凡' },
  { min: 40, label: '見苦しくない' },
  { min: 50, label: 'わずかに印象的' },
  { min: 65, label: 'いくぶん印象的' },
  { min: 85, label: 'とても印象的' },
  { min: 120, label: '極めて印象的' },
  { min: 170, label: '信じられないほど印象的' },
  { min: 240, label: '驚くほど印象的' },
];
export const WEALTH_TIERS: Tier[] = [
  { min: -Infinity, label: '貧しい' },
  { min: 500, label: 'やや貧しい' },
  { min: 700, label: '良くも悪くもない' },
  { min: 2000, label: 'やや豊か' },
  { min: 4000, label: '豊か' },
  { min: 10000, label: '豪華' },
  { min: 40000, label: 'とても豪華' },
  { min: 100000, label: '極めて豪華' },
  { min: 1000000, label: '信じられないほど豪華' },
];
export const BEAUTY_TIERS: Tier[] = [
  { min: -Infinity, label: '醜悪' },
  { min: -3.5, label: '醜い' },
  { min: 0, label: 'ふつう' },
  { min: 2.4, label: 'きれい' },
  { min: 5, label: '美しい' },
  { min: 15, label: 'とても美しい' },
  { min: 50, label: '極めて美しい' },
  { min: 100, label: '信じられないほど美しい' },
];
export const SPACE_TIERS: Tier[] = [
  { min: -Infinity, label: '窮屈' },
  { min: 12.5, label: 'やや窮屈' },
  { min: 29, label: '平均的な広さ' },
  { min: 55, label: 'やや広い' },
  { min: 70, label: 'かなり広い' },
  { min: 130, label: 'とても広い' },
  { min: 349.5, label: '極めて広い' },
];
export const CLEAN_TIERS: Tier[] = [
  { min: -Infinity, label: 'とても汚い' },
  { min: -1.1, label: '汚い' },
  { min: -0.4, label: 'やや汚い' },
  { min: -0.05, label: '清潔' },
  { min: 0.4, label: '無菌' },
];
export const impressiveTier = (v: number) => IMPRESSIVE_TIERS.indexOf(tierOf(IMPRESSIVE_TIERS, Math.floor(v)));
export const tierLabel = (tiers: Tier[], v: number) => tierOf(tiers, v).label;

// ---------- 役割 ----------
export type RoomRole = 'room' | 'bedroom' | 'barracks' | 'prison' | 'dining' | 'rec' | 'kitchen' | 'workshop' | 'lab';
export const ROLE_NAME: Record<RoomRole, string> = {
  room: '部屋', bedroom: '寝室', barracks: '宿舎', prison: '捕虜の部屋', dining: '食堂', rec: '娯楽室', kitchen: '調理場', workshop: '作業室', lab: '研究室',
};

export interface RoomStats {
  id: number;
  size: number;
  space: number;
  beauty: number;
  cleanliness: number;
  wealth: number;
  impressiveness: number;
  role: RoomRole;
  /** 中にあるベッド */
  beds: number[];
}

// ---------- マスの美しさ・清潔さ ----------
export function thingBeauty(th: Thing): number {
  const d = THING_BY_KEY[th.def];
  return th.bp || d.beauty === undefined ? 0 : qualityBeauty(baseBeauty(th.def, stuffOf(th)), th.q);
}

/** 床（なければ地形）の美しさ。屋外の地形は 0 */
function groundBeauty(w: World, i: number, indoor: boolean): number {
  const fl = w.floorAt(i);
  if (fl && !fl.bp) return baseBeauty(fl.def, stuffOf(fl));
  return indoor ? TERRAINS[w.map.tiles[i]].beauty ?? 0 : 0;
}
export function groundCleanliness(w: World, i: number): number {
  const fl = w.floorAt(i);
  if (fl && !fl.bp) return THING_BY_KEY[fl.def].cleanliness ?? 0;
  return TERRAINS[w.map.tiles[i]].cleanliness ?? 0;
}
export function filthBeauty(f: Filth | undefined, indoor: boolean): number {
  if (!f) return 0;
  return FILTHS[f.kind].beauty * (indoor ? 1 : OUTDOOR_FILTH_BEAUTY);
}

/**
 * マスごとの美しさ。物は置いたマス（左上）で1回だけ数える。
 * 壁・扉のマスは床と地形を数えない（物と汚れだけ）。
 */
export function buildBeautyGrid(w: World): Float32Array {
  const N = w.width * w.height;
  const g = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const indoor = w.roomAt(i) !== 0;
    if (!isBoundary(w, i)) g[i] += groundBeauty(w, i, indoor);
    g[i] += filthBeauty(w.filth.get(i), indoor || isBoundary(w, i));
  }
  for (const th of w.things.values()) {
    const b = thingBeauty(th);
    if (b) g[w.idx(th.x, th.y)] += b;
  }
  return g;
}

/** 物があって立てないマス（広さが 0.5 になる）。椅子・作物・罠は空き扱い */
function occupies(d: ThingDef): boolean {
  return (d.category === 'furniture' || d.category === 'plant') && !d.seat;
}

// ---------- 見栄え ----------
function curve(b: number): number {
  if (b >= 1) return 1 + Math.log(b);
  if (b <= -1) return -(1 + Math.log(-b));
  return b;
}
export function impressiveness(wealth: number, beauty: number, space: number, cleanliness: number): number {
  const W = curve(wealth / 1500), B = curve(beauty / 3), S = curve(space / 125), C = curve(1 + cleanliness / 2.5);
  let I = (65 * (W + B + S + C)) / 4 + 35 * Math.min(W, B, S, C);
  const cap = 500 * S;
  if (I > cap) I = 0.25 * I + 0.75 * cap;
  return I;
}

/** 部屋の役割を決める（RimWorld の点数の簡略版） */
function decideRole(w: World, things: Thing[]): RoomRole {
  const beds = things.filter((t) => t.def === 'bed');
  const prisonBeds = beds.filter((t) => t.prisoner);
  const free = beds.filter((t) => !t.prisoner);
  if (prisonBeds.length && !free.length) return 'prison';
  if (free.length === 1 && !prisonBeds.length) return 'bedroom';
  if (free.length >= 2 && !prisonBeds.length) {
    // 恋人どうしの2つのベッドなら寝室のまま
    const owners = free.map((b) => b.ownerId);
    if (free.length === 2 && owners.every((o) => o !== undefined)) {
      const a = w.colonists.find((c) => c.id === owners[0]);
      if (a && a.partner === owners[1]) return 'bedroom';
    }
    return 'barracks';
  }
  const score: Partial<Record<RoomRole, number>> = {};
  const add = (r: RoomRole, n: number) => (score[r] = (score[r] ?? 0) + n);
  for (const t of things) {
    const d = THING_BY_KEY[t.def];
    if (d.table) add('dining', 12);
    if (d.joy) add('rec', 7);
    if (d.workbench === 'stove') add('kitchen', 28);
    if (d.workbench === 'craft' || d.workbench === 'sew' || d.workbench === 'magitech' || d.workbench === 'art') add('workshop', 27);
    if (d.researchBench) add('lab', 60);
  }
  let best: RoomRole = 'room', bs = 0.99;
  for (const [r, s] of Object.entries(score) as [RoomRole, number][]) if (s > bs) (best = r), (bs = s);
  return best;
}

/** すべての部屋の評価を計算する */
export function computeRoomStats(w: World, beautyGrid: Float32Array): Map<number, RoomStats> {
  const W = w.width, H = w.height, N = W * H;
  const acc = new Map<number, { size: number; space: number; beauty: number; clean: number; wealth: number; things: Thing[] }>();
  const get = (r: number) => {
    let a = acc.get(r);
    if (!a) acc.set(r, (a = { size: 0, space: 0, beauty: 0, clean: 0, wealth: 0, things: [] }));
    return a;
  };
  const counted = new Set<number>();
  for (let i = 0; i < N; i++) {
    const r = w.roomAt(i);
    if (r) {
      const a = get(r);
      a.size++;
      a.beauty += beautyGrid[i];
      const f = w.filth.get(i);
      a.clean += groundCleanliness(w, i) + (f ? FILTHS[f.kind].cleanliness : 0);
      const m = w.mainAt(i);
      const md = m && !m.bp ? THING_BY_KEY[m.def] : undefined;
      a.space += md && occupies(md) ? 0.5 : 1.4;
      const fl = w.floorAt(i);
      if (fl && !fl.bp) a.wealth += thingValue(fl.def, fl.q, stuffOf(fl));
      const rg = w.rugAt(i);
      if (rg && !rg.bp && !counted.has(rg.id)) {
        counted.add(rg.id);
        a.wealth += thingValue(rg.def, rg.q, stuffOf(rg));
      }
      if (m && !m.bp && !counted.has(m.id)) {
        counted.add(m.id);
        a.things.push(m);
        a.wealth += thingValue(m.def, m.q, stuffOf(m));
      }
      continue;
    }
    // 壁・扉: 隣り合う（斜めも）部屋それぞれに美しさと富を足す
    if (!isBoundary(w, i)) continue;
    const x = i % W, y = (i / W) | 0;
    const near = new Set<number>();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) {
        const nr = w.roomAt(ny * W + nx);
        if (nr) near.add(nr);
      }
    }
    if (!near.size) continue;
    const m = w.mainAt(i);
    for (const r of near) {
      const a = get(r);
      a.beauty += beautyGrid[i];
      if (m && !m.bp) a.wealth += thingValue(m.def, m.q, stuffOf(m));
    }
  }
  const out = new Map<number, RoomStats>();
  for (const [id, a] of acc) {
    const weighted = a.size > 40 ? a.size : 20 + a.size / 2;
    const beauty = a.beauty / weighted;
    const cleanliness = a.clean / Math.max(1, a.size);
    out.set(id, {
      id, size: a.size, space: a.space, beauty, cleanliness, wealth: a.wealth,
      impressiveness: impressiveness(a.wealth, beauty, a.space, cleanliness),
      role: decideRole(w, a.things),
      beds: a.things.filter((t) => t.def === 'bed').map((t) => t.id),
    });
  }
  return out;
}
