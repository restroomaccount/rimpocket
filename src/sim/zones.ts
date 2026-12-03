/**
 * ゾーン（備蓄所・農業ゾーン・放牧地）。
 * - 1マスに1つのゾーンだけ（重ならない）
 * - 隣に塗り足すと同じ種類のゾーンに合流して設定を共有する。設定の違うゾーン同士は隣り合っても別々のまま
 * - 途中を消して分断されたら、いちばん大きいかたまりだけ残る
 */
import { TERRAINS } from '../data/terrain';
import { CROPS } from '../data/crops';
import type { World } from './world';

export type ZoneKind = 'stockpile' | 'farm' | 'pasture';

export interface Zone {
  id: number;
  kind: ZoneKind;
  name: string;
  tiles: number[];
  /** 農業ゾーン: 育てる作物 */
  crop?: string;
  /** 農業ゾーン: 種まきを止める（収穫はする） */
  noSow?: boolean;
  /** 備蓄所: 優先度 0 最低 〜 4 最高 */
  priority?: number;
  /** 備蓄所: 置かないアイテム（ここにないものはすべて置ける＝新しいアイテムは最初から許可） */
  deny?: string[];
}

export const ZONE_KIND_NAME: Record<ZoneKind, string> = { stockpile: '備蓄所', farm: '農業ゾーン', pasture: '放牧地' };
export const STORE_PRIORITY_NAME = ['最低', '低', '中', '高', '最高'];
export const DEFAULT_STORE_PRIORITY = 2;

const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function neighbors(w: World, i: number): number[] {
  const [x, y] = w.xy(i);
  const out: number[] = [];
  for (const [dx, dy] of DIRS4) if (w.inBounds(x + dx, y + dy)) out.push(w.idx(x + dx, y + dy));
  return out;
}

/** 上下左右につながったかたまりに分ける（大きい順・同じ大きさなら元の順） */
export function components(w: World, tiles: number[]): number[][] {
  const set = new Set(tiles), seen = new Set<number>();
  const out: number[][] = [];
  for (const s of tiles) {
    if (seen.has(s)) continue;
    seen.add(s);
    const comp: number[] = [], stack = [s];
    while (stack.length) {
      const i = stack.pop()!;
      comp.push(i);
      for (const j of neighbors(w, i)) if (set.has(j) && !seen.has(j)) (seen.add(j), stack.push(j));
    }
    out.push(comp.sort((a, b) => a - b));
  }
  return out.map((c, k) => [c, k] as const).sort((a, b) => b[0].length - a[0].length || a[1] - b[1]).map(([c]) => c);
}

export function canZone(w: World, kind: ZoneKind, i: number): boolean {
  const t = TERRAINS[w.map.tiles[i]];
  return kind === 'farm' ? (t.fertility ?? 0) > 0 : t.passable;
}

function settingsKey(z: Zone): string {
  if (z.kind === 'farm') return `${z.crop}|${!!z.noSow}`;
  if (z.kind === 'stockpile') return `${z.priority}|${[...(z.deny ?? [])].sort().join(',')}`;
  return '';
}

function nextName(w: World, kind: ZoneKind): string {
  const used = new Set([...w.zones.values()].filter((z) => z.kind === kind).map((z) => z.name));
  let n = 1;
  while (used.has(`${ZONE_KIND_NAME[kind]}${n}`)) n++;
  return `${ZONE_KIND_NAME[kind]}${n}`;
}

export function newZone(w: World, kind: ZoneKind, tiles: number[] = []): Zone {
  const z: Zone = { id: w.nextZoneId++, kind, name: nextName(w, kind), tiles: [] };
  if (kind === 'farm') z.crop = CROPS[0].key;
  if (kind === 'stockpile') (z.priority = DEFAULT_STORE_PRIORITY), (z.deny = []);
  w.zones.set(z.id, z);
  addTiles(w, z, tiles);
  return z;
}

function addTiles(w: World, z: Zone, tiles: number[]): void {
  for (const i of tiles) w.zoneGrid[i] = z.id;
  z.tiles = [...z.tiles, ...tiles].sort((a, b) => a - b);
}

function deleteZone(w: World, z: Zone): void {
  for (const i of z.tiles) if (w.zoneGrid[i] === z.id) w.zoneGrid[i] = 0;
  w.zones.delete(z.id);
}

/** ゾーンを塗る。塗れたマス数を返す */
export function paintZone(w: World, kind: ZoneKind, tiles: number[]): number {
  const fresh = [...new Set(tiles)].filter((i) => !w.zoneGrid[i] && canZone(w, kind, i));
  if (!fresh.length) return 0;
  for (const comp of components(w, fresh)) {
    // 隣り合う同じ種類のゾーン
    const touched = new Set<number>();
    for (const i of comp) for (const j of neighbors(w, i)) {
      const z = w.zones.get(w.zoneGrid[j]);
      if (z?.kind === kind) touched.add(z.id);
    }
    const near = [...touched].map((id) => w.zones.get(id)!).sort((a, b) => b.tiles.length - a.tiles.length || a.id - b.id);
    if (!near.length) {
      newZone(w, kind, comp);
      continue;
    }
    // いちばん大きいゾーンに合流。設定が同じゾーンがほかにもつながったら一つにまとめる
    const target = near[0];
    addTiles(w, target, comp);
    for (const other of near.slice(1)) {
      if (settingsKey(other) !== settingsKey(target)) continue;
      const moved = other.tiles;
      deleteZone(w, other);
      addTiles(w, target, moved);
    }
  }
  w.version++;
  return fresh.length;
}

/** マスからゾーンを外す。分断されたゾーンはいちばん大きいかたまりだけ残す。外したマス数を返す */
export function clearZoneTiles(w: World, tiles: number[]): number {
  const affected = new Set<number>();
  let n = 0;
  for (const i of new Set(tiles)) {
    const id = w.zoneGrid[i];
    if (!id) continue;
    w.zoneGrid[i] = 0;
    affected.add(id);
    n++;
  }
  for (const id of affected) {
    const z = w.zones.get(id)!;
    const left = z.tiles.filter((i) => w.zoneGrid[i] === id);
    if (!left.length) {
      w.zones.delete(id);
      continue;
    }
    const [keep, ...drop] = components(w, left);
    for (const c of drop) for (const i of c) w.zoneGrid[i] = 0;
    z.tiles = keep;
  }
  if (n) w.version++;
  return n;
}

/** 備蓄所でこのアイテムを置けるか（設定上） */
export function storeAllows(z: Zone, def: string): boolean {
  return z.kind === 'stockpile' && !z.deny?.includes(def);
}

/** 旧セーブ（v14以前: マスごとの印）からゾーンを作る。重なっていたら 備蓄所 > 畑 > 放牧地 の順に残す */
export function migrateZones(w: World, stockpile: number[], fields: [number, string][], noSow: number[], pasture: number[]): void {
  const taken = (i: number) => !!w.zoneGrid[i];
  for (const comp of components(w, stockpile)) newZone(w, 'stockpile', comp);
  const stop = new Set(noSow);
  const crops = [...new Set(fields.map(([, c]) => c))];
  for (const crop of crops) {
    const tiles = fields.filter(([i, c]) => c === crop && !taken(i)).map(([i]) => i);
    for (const comp of components(w, tiles)) {
      const z = newZone(w, 'farm', comp);
      z.crop = crop;
      z.noSow = comp.some((i) => stop.has(i));
    }
  }
  for (const comp of components(w, pasture.filter((i) => !taken(i)))) newZone(w, 'pasture', comp);
}
