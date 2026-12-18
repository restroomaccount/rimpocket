import { ROCKY, TERRAIN_BY_KEY } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { hurtAnimal } from './animals';
import { clearZoneTiles } from './zones';
import type { World } from './world';

/**
 * 屋根（RimWorld の屋根）。マスごとに 0=なし・1=屋根（住人が張る）・2=薄い岩盤・3=厚い岩盤（岩山に最初からある）。
 * - 部屋は、囲まれたマスの ROOM_ROOF_SHARE 以上に屋根があると屋内（src/sim/rooms.ts）。雨・雪・日差しはマスごとの屋根で決まる。
 * - 屋根ゾーン（roofArea=1）のマスには住人が屋根を張り、屋根取り外しゾーン（roofArea=2）では外す（厚い岩盤は外せない）。
 * - 屋根には支えがいる: ROOF_SUPPORT_RANGE マス以内に壁・扉・柱か岩山。支えがなくなると崩れ落ちる（厚い岩盤は岩山になる）。
 * - 壁で囲んで部屋になった所は、屋根のないマスに自動で屋根ゾーンを置く。
 */
export const ROOF_NONE = 0;
export const ROOF_BUILT = 1;
export const ROOF_THIN = 2;
export const ROOF_THICK = 3;
export const ROOF_NAME = ['', '屋根', '薄い岩盤', '厚い岩盤'] as const;

/** 屋根を支えられる距離（マス。円形） */
export const ROOF_SUPPORT_RANGE = 5;
/** 部屋が屋内になる屋根の割合 */
export const ROOM_ROOF_SHARE = 0.75;
/** 岩山の端からこのマス数以上奥は厚い岩盤 */
export const THICK_DEPTH = 5;
/** 工数（WORK_UNIT 単位）: 屋根を張る・外す・薄い岩盤を崩す */
export const ROOF_WORK = 2;
export const UNROOF_WORK = 1;
export const THIN_UNROOF_WORK = 8;
/** 崩れた屋根のダメージ（ポーンは打撲を2回に分けて。物はそのまま） */
export const COLLAPSE_DMG: Record<number, number> = { [ROOF_BUILT]: 12, [ROOF_THIN]: 24 };
export const COLLAPSE_THING_DMG: Record<number, number> = { [ROOF_BUILT]: 40, [ROOF_THIN]: 100 };
/** 崩れた屋根でアイテムが失われる割合 */
export const COLLAPSE_ITEM_LOSS = 0.3;
/** 厚い岩盤の落盤: 押し潰される確率（それ以外は横へ弾き出される）とダメージ */
export const CRUSH_CHANCE = 0.5;
export const CRUSH_DMG = 90;
export const PUSH_DMG = 10;

/** 屋根ゾーン: 1 = 屋根を張る・2 = 屋根を外す */
export const AREA_BUILD = 1;
export const AREA_REMOVE = 2;

/** 屋根を支えるマス: 岩山・鉱脈、完成した壁・扉・柱 */
export function isRoofSupport(w: World, i: number): boolean {
  if (ROCKY[w.map.tiles[i]]) return true;
  const m = w.mainAt(i);
  return !!m && !m.bp && !!THING_BY_KEY[m.def].holdsRoof;
}

/** このマスの屋根を支えるものが ROOF_SUPPORT_RANGE マス以内にあるか */
export function roofSupported(w: World, i: number): boolean {
  const [x, y] = w.xy(i);
  const r = ROOF_SUPPORT_RANGE;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const nx = x + dx, ny = y + dy;
      if (w.inBounds(nx, ny) && isRoofSupport(w, w.idx(nx, ny))) return true;
    }
  }
  return false;
}

/** 支えの有無のキャッシュ（壁・柱・岩山が変わる = structureVersion が変わると捨てる。仕事探し用） */
const supportCache = new WeakMap<World, { ver: number; map: Map<number, boolean> }>();
export function roofSupportedCached(w: World, i: number): boolean {
  let c = supportCache.get(w);
  if (!c || c.ver !== w.structureVersion) supportCache.set(w, (c = { ver: w.structureVersion, map: new Map() }));
  let v = c.map.get(i);
  if (v === undefined) c.map.set(i, (v = roofSupported(w, i)));
  return v;
}

/** 新しいマップ: 岩山に岩盤の屋根（端から THICK_DEPTH マス以上奥は厚い岩盤） */
export function initRockRoofs(w: World): void {
  const W = w.width, H = w.height, N = W * H;
  const tiles = w.map.tiles;
  // 岩でないマスからの距離（4方向）
  const dist = new Int32Array(N).fill(-1);
  let q: number[] = [];
  for (let i = 0; i < N; i++) if (!ROCKY[tiles[i]]) (dist[i] = 0), q.push(i);
  while (q.length) {
    const next: number[] = [];
    for (const i of q) {
      const x = i % W, y = (i / W) | 0;
      for (const n of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (n < 0 || dist[n] >= 0) continue;
        dist[n] = dist[i] + 1;
        next.push(n);
      }
    }
    q = next;
  }
  for (let i = 0; i < N; i++) {
    if (!ROCKY[tiles[i]]) continue;
    w.roof[i] = dist[i] < 0 || dist[i] >= THICK_DEPTH ? ROOF_THICK : ROOF_THIN;
  }
  w.roofVersion++;
}

/** このマスに屋根の仕事があるか（屋根ゾーンで屋根なし / 取り外しゾーンで外せる屋根あり） */
function needsRoofWork(w: World, i: number): boolean {
  const a = w.roofArea[i], r = w.roof[i];
  return (a === AREA_BUILD && r === ROOF_NONE) || (a === AREA_REMOVE && (r === ROOF_BUILT || r === ROOF_THIN));
}
export function updateRoofTodo(w: World, i: number): void {
  if (needsRoofWork(w, i)) w.roofTodo.add(i);
  else w.roofTodo.delete(i);
}
/** 読み込み後などに作り直す */
export function rebuildRoofTodo(w: World): void {
  w.roofTodo.clear();
  for (let i = 0; i < w.roofArea.length; i++) if (w.roofArea[i] && needsRoofWork(w, i)) w.roofTodo.add(i);
}

/** マスの屋根を変える */
export function setRoof(w: World, i: number, v: number): void {
  if (w.roof[i] === v) return;
  w.roof[i] = v;
  if (v && w.snow[i]) w.setSnow(i, 0);
  w.roofVersion++;
  w.version++;
  updateRoofTodo(w, i);
}

/** 屋根ゾーン（kind=AREA_BUILD）・屋根取り外しゾーン（AREA_REMOVE）を塗る / 消す。変わったマスの数 */
export function setRoofArea(w: World, tiles: Iterable<number>, kind: number, on: boolean): number {
  let n = 0;
  for (const i of tiles) {
    if (i < 0 || i >= w.roofArea.length) continue;
    const cur = w.roofArea[i];
    const v = on ? kind : cur === kind ? 0 : cur;
    if (v === cur) continue;
    w.roofArea[i] = v;
    updateRoofTodo(w, i);
    n++;
  }
  if (n) {
    w.roofAreaVersion++;
    w.version++;
  }
  return n;
}

/** 屋根の支えがなくなったかもしれない（壁・柱が消えた・岩山を掘った）。step でまとめて調べる */
export function roofSupportLost(w: World, i: number): void {
  w.roofChecks.push(i);
}

/** 支えのなくなった屋根を崩す（step ごと。調べる所があるときだけ） */
export function tickRoofChecks(w: World): void {
  if (!w.roofChecks.length) return;
  const centers = w.roofChecks;
  w.roofChecks = [];
  const seen = new Set<number>();
  const fall: number[] = [];
  const r = ROOF_SUPPORT_RANGE;
  for (const c of centers) {
    const [cx, cy] = w.xy(c);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const x = cx + dx, y = cy + dy;
        if (!w.inBounds(x, y)) continue;
        const i = w.idx(x, y);
        if (seen.has(i)) continue;
        seen.add(i);
        if (w.roof[i] && !roofSupported(w, i)) fall.push(i);
      }
    }
  }
  if (fall.length) collapseRoofs(w, fall);
}

/** 屋根が崩れ落ちる。下のポーン・物・アイテムが傷み、厚い岩盤は岩山になる */
export function collapseRoofs(w: World, tiles: number[]): void {
  const thick = tiles.filter((i) => w.roof[i] === ROOF_THICK);
  const pawns = [...w.colonists, ...w.enemies, ...w.animals, ...w.visitors];
  let hurt = 0;
  const hurtPawn = (u: (typeof pawns)[number], dmg: number, hits: number) => {
    for (let k = 0; k < hits; k++) {
      const d = Math.max(1, Math.round(dmg / hits));
      if (w.colonists.includes(u as never)) w.hurtColonist(u as never, d, 'bruise');
      else if (w.enemies.includes(u as never)) w.hurtEnemy(u as never, d, 'bruise');
      else if (w.animals.includes(u as never)) {
        if (!(u as { gone?: boolean }).gone) hurtAnimal(w, u as never, d, undefined, 'bruise');
      }
    }
  };
  // 屋根・薄い岩盤: 下の者にけが、物に傷、アイテムが一部失われる
  for (const i of tiles) {
    const kind = w.roof[i];
    if (kind === ROOF_THICK) continue;
    setRoof(w, i, ROOF_NONE);
    const [x, y] = w.xy(i);
    for (const u of pawns) {
      if (u.x !== x || u.y !== y || (u as { gone?: boolean }).gone || (u as { carriedBy?: number }).carriedBy) continue;
      hurtPawn(u, COLLAPSE_DMG[kind], 2);
      if (w.colonists.includes(u as never)) hurt++;
    }
    for (const th of [w.mainAt(i), w.rugAt(i)]) if (th && !th.bp && w.thingMaxHp(th)) w.damageThing(th, COLLAPSE_THING_DMG[kind], '落ちてきた屋根');
    const st = w.items.get(i);
    if (st) {
      const lost = Math.floor(st.count * COLLAPSE_ITEM_LOSS + w.rng.next());
      if (lost > 0) w.takeItem(i, Math.min(lost, st.count));
    }
    w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'earth', until: w.tick + 60, r: 0.6 });
  }
  // 厚い岩盤: 岩山になる。下の者は押し潰されるか横へ弾き出される。物とアイテムは埋まる
  if (thick.length) {
    const rock = TERRAIN_BY_KEY.rock.id;
    for (const i of thick) {
      for (const th of [w.mainAt(i), w.floorAt(i), w.rugAt(i), w.conduitAt(i)]) if (th && w.things.has(th.id)) w.removeThing(th.id);
      w.items.delete(i);
      w.map.tiles[i] = rock;
      w.rockHp.delete(i);
      w.designations.delete(i);
      if (w.snow[i]) w.setSnow(i, 0);
      if (w.fires.map.delete(i)) w.fires.version++;
      while (w.filth.has(i)) w.cleanFilth(i);
    }
    clearZoneTiles(w, thick);
    w.structureVersion++;
    w.terrainVersion++;
    w.decorVersion++;
    const set = new Set(thick);
    for (const u of pawns) {
      if ((u as { gone?: boolean }).gone || !set.has(w.idx(u.x, u.y))) continue;
      if (w.colonists.includes(u as never)) hurt++;
      if (w.rng.next() < CRUSH_CHANCE) hurtPawn(u, CRUSH_DMG, 3);
      else hurtPawn(u, PUSH_DMG, 1);
      if ((u as { gone?: boolean }).gone || ![...w.colonists, ...w.enemies, ...w.animals, ...w.visitors].includes(u)) continue;
      const [nx, ny] = w.findWalkableNear(u.x, u.y);
      u.x = nx;
      u.y = ny;
      u.path = [];
    }
    // 押し潰されて死んだ者の死体が岩の中に落ちたら外へ出す
    for (const i of thick) {
      const st = w.items.get(i);
      if (!st) continue;
      w.items.delete(i);
      const [x, y] = w.xy(i);
      const [nx, ny] = w.findWalkableNear(x, y);
      w.dropItem(nx, ny, st.def, st.count, st.q ?? 0, st.age ?? 0, st.keep);
    }
    for (const i of thick) {
      const [x, y] = w.xy(i);
      w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'earth', until: w.tick + 90, r: 1 });
    }
  }
  w.version++;
  const [cx, cy] = w.xy(tiles[0]);
  w.notice(`⚠ ${thick.length ? '落盤が起きた' : '屋根が崩れ落ちた'}（${tiles.length}マス・${cx},${cy}付近）${hurt ? `・${hurt}人が巻き込まれた` : ''}`);
}

/**
 * 壁で囲まれて新しくできた部屋に、屋根ゾーンを置く（屋根のないマスだけ。取り外しゾーンは除く）。
 * enclosed: 囲まれた領域の番号（0 = 囲まれていない）、prev: 前回の囲まれ方
 */
export function autoRoofArea(w: World, enclosed: Int32Array, prev: Int32Array): void {
  const fresh = new Set<number>();
  for (let i = 0; i < enclosed.length; i++) if (enclosed[i] && !prev[i]) fresh.add(enclosed[i]);
  if (!fresh.size) return;
  const inside: number[] = [];
  for (let i = 0; i < enclosed.length; i++) if (fresh.has(enclosed[i])) inside.push(i);
  const tiles = withWalls(w, inside).filter((i) => !w.roof[i] && w.roofArea[i] !== AREA_REMOVE);
  if (tiles.length) setRoofArea(w, tiles, AREA_BUILD, true);
}

/** 囲まれたマスと、それを囲む壁・扉のマス（斜めのとなりも。屋根は壁の上にも張る） */
export function withWalls(w: World, inside: number[]): number[] {
  const out = new Set(inside);
  const W = w.width;
  for (const i of inside) {
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!w.inBounds(x + dx, y + dy)) continue;
      const n = i + dy * W + dx;
      const m = w.mainAt(n);
      if (m && !m.bp && THING_BY_KEY[m.def].category === 'structure') out.add(n);
    }
  }
  return [...out];
}

/** 屋根の名前（なければ空文字） */
export function roofName(w: World, i: number): string {
  return ROOF_NAME[w.roof[i]] ?? '';
}
/** 屋根の下か（雨・雪・日差しをさえぎる） */
export function isRoofed(w: World, i: number): boolean {
  return w.roof[i] !== ROOF_NONE;
}
