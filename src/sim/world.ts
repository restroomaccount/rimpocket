import { Rng } from '../core/rng';
import { TICKS_PER_HOUR } from '../core/time';
import { GIVEN_NAMES, SPECIES } from '../data/species';
import { TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { THING_BY_KEY, type ThingDef } from '../data/things';
import { ITEM_BY_KEY } from '../data/items';
import { DEFAULT_PRIORITY, SKILLS, WORK_TYPES, type Priority, type SkillKey, type WorkType } from '../data/work';
import { TEMPLATE_BY_KEY } from '../data/templates';
import { CROP_BY_KEY } from '../data/crops';
import { RECIPES, RECIPE_BY_KEY } from '../data/recipes';
import { GridMap, decodeTiles, encodeTiles, generateMap } from './map';
import { findPath, type PathGrid } from './pathfind';
import { tickColonist, releaseJob } from './colonist';
import type { Colonist, Designation, ItemStack, Thing } from './types';

export const SAVE_VERSION = 3;

export interface SaveData {
  version: number;
  savedAt: number;
  seed: number;
  tick: number;
  rngState: number;
  map: { width: number; height: number; tiles: string };
  colonists: Colonist[];
  nextId: number;
  things?: Thing[];
  items?: [number, ItemStack][];
  designations?: [number, Designation][];
  stockpile?: number[];
  fields?: [number, string][];
  cookTargets?: Record<string, number>;
}

const PLANT_INTERVAL = 60;

/** ゲーム状態（描画に依存しない純粋データ＋ルール） */
export class World implements PathGrid {
  tick = 6 * TICKS_PER_HOUR;
  colonists: Colonist[] = [];
  nextId = 1;
  things = new Map<number, Thing>();
  mainGrid: Int32Array;
  floorGrid: Int32Array;
  items = new Map<number, ItemStack>();
  designations = new Map<number, Designation>();
  stockpile: Uint8Array;
  /** 畑: タイル → 作物key */
  fields = new Map<number, string>();
  /** 料理の目標数（常にこの数だけ用意する） */
  cookTargets: Record<string, number> = Object.fromEntries(RECIPES.map((r) => [r.key, r.defaultTarget]));
  /** 予約: キー → 住人ID（ジョブから再構築できるので保存しない） */
  reservations = new Map<string, number>();
  /** 描画用の変更カウンタ */
  version = 0;
  terrainVersion = 0;
  onLog: (text: string) => void = () => {};

  readonly width: number;
  readonly height: number;

  constructor(public seed: number, public map: GridMap, public rng: Rng) {
    this.width = map.width;
    this.height = map.height;
    const n = map.width * map.height;
    this.mainGrid = new Int32Array(n);
    this.floorGrid = new Int32Array(n);
    this.stockpile = new Uint8Array(n);
  }

  // ---------- 生成 ----------
  static create(seed: number): World {
    const w = new World(seed, generateMap(seed), new Rng(seed ^ 0x9e3779b9));
    const cx = Math.floor(w.width / 2), cy = Math.floor(w.height / 2);
    w.populatePlants(cx, cy);
    const names = [...GIVEN_NAMES];
    for (let i = 0; i < 3; i++) {
      const [x, y] = w.findWalkableNear(cx, cy);
      const name = names.splice(w.rng.int(names.length), 1)[0];
      const c = newColonist(w, name, SPECIES[i % SPECIES.length].key, x, y);
      c.thoughts.push({ key: 'newColony', until: w.tick + 3 * 60000 });
      w.colonists.push(c);
    }
    w.dropItem(cx + 2, cy, 'wood', 80);
    w.dropItem(cx + 2, cy + 2, 'stone', 20);
    w.dropItem(cx - 2, cy, 'berry', 40);
    return w;
  }

  private populatePlants(cx: number, cy: number): void {
    const T = TERRAIN_BY_KEY;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (Math.hypot(x - cx, y - cy) < 5) continue;
        const t = this.map.get(x, y);
        const r = this.rng.next();
        if (t === T.forest.id && r < 0.7) this.addThing('tree', x, y);
        else if ((t === T.grass.id || t === T.soil.id) && r < 0.035) this.addThing('tree', x, y);
        else if (t === T.grass.id && r < 0.06) this.addThing('bush', x, y, { growth: this.rng.next() });
        else if (t === T.forest.id && r < 0.76) this.addThing('bush', x, y, { growth: this.rng.next() });
      }
    }
  }

  // ---------- 座標 ----------
  idx(x: number, y: number): number {
    return y * this.width + x;
  }
  xy(i: number): [number, number] {
    return [i % this.width, (i / this.width) | 0];
  }
  inBounds(x: number, y: number): boolean {
    return this.map.inBounds(x, y);
  }

  /** PathGrid: 通行コスト（0 = 不可） */
  cost(i: number): number {
    const t = TERRAINS[this.map.tiles[i]];
    if (!t.passable) return 0;
    let c = t.moveCost;
    const m = this.mainGrid[i];
    if (m) {
      const th = this.things.get(m)!;
      if (!th.bp) {
        const d = THING_BY_KEY[th.def];
        if (d.blocks) return 0;
        c *= d.passCost;
      }
    }
    const f = this.floorGrid[i];
    if (f && !this.things.get(f)!.bp) c *= THING_BY_KEY[this.things.get(f)!.def].passCost;
    return c;
  }
  walkable(i: number): boolean {
    return this.cost(i) > 0;
  }
  path(from: number, to: number, adjacent: boolean): number[] | null {
    return findPath(this, from, to, adjacent);
  }

  findWalkableNear(cx: number, cy: number): [number, number] {
    for (let r = 0; r < 30; r++) {
      for (let i = 0; i < 24; i++) {
        const x = cx + this.rng.int(r * 2 + 1) - r, y = cy + this.rng.int(r * 2 + 1) - r;
        if (this.inBounds(x, y) && this.walkable(this.idx(x, y))) return [x, y];
      }
    }
    return [cx, cy];
  }

  // ---------- Thing ----------
  addThing(def: string, x: number, y: number, extra: Partial<Thing> = {}): Thing {
    const d = THING_BY_KEY[def];
    const th: Thing = { id: this.nextId++, def, x, y, ...extra };
    this.things.set(th.id, th);
    this.grid(d)[this.idx(x, y)] = th.id;
    this.version++;
    return th;
  }
  removeThing(id: number): void {
    const th = this.things.get(id);
    if (!th) return;
    const d = THING_BY_KEY[th.def];
    const g = this.grid(d);
    const i = this.idx(th.x, th.y);
    if (g[i] === id) g[i] = 0;
    this.things.delete(id);
    this.designations.delete(i);
    this.version++;
  }
  private grid(d: ThingDef): Int32Array {
    return d.layer === 'floor' ? this.floorGrid : this.mainGrid;
  }
  mainAt(i: number): Thing | undefined {
    const id = this.mainGrid[i];
    return id ? this.things.get(id) : undefined;
  }
  floorAt(i: number): Thing | undefined {
    const id = this.floorGrid[i];
    return id ? this.things.get(id) : undefined;
  }

  // ---------- アイテム ----------
  /** 置けるマス: 通行可能 かつ 空 or 同種で空きあり */
  private canHold(i: number, def: string, q = 0): number {
    if (!this.walkable(i)) return 0;
    const s = this.items.get(i);
    const max = ITEM_BY_KEY[def].stackMax;
    if (!s) return max;
    return s.def === def && (s.q ?? 0) === q ? max - s.count : 0;
  }
  addItemAt(i: number, def: string, count: number, q = 0): number {
    const room = Math.min(count, this.canHold(i, def, q));
    if (room <= 0) return count;
    const s = this.items.get(i);
    if (s) s.count += room;
    else this.items.set(i, q ? { def, count: room, q } : { def, count: room });
    this.version++;
    return count - room;
  }
  /** (x,y) 付近に広げて置く */
  dropItem(x: number, y: number, def: string, count: number, q = 0): void {
    let left = count;
    const seen = new Set<number>();
    const queue = [this.idx(x, y)];
    seen.add(queue[0]);
    while (queue.length && left > 0) {
      const i = queue.shift()!;
      left = this.addItemAt(i, def, left, q);
      const [cx, cy] = this.xy(i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.inBounds(nx, ny)) continue;
        const ni = this.idx(nx, ny);
        if (!seen.has(ni) && seen.size < 400) (seen.add(ni), queue.push(ni));
      }
    }
  }
  takeItem(i: number, count: number): ItemStack | null {
    const s = this.items.get(i);
    if (!s) return null;
    const n = Math.min(count, s.count);
    s.count -= n;
    if (s.count <= 0) this.items.delete(i);
    this.version++;
    return s.q ? { def: s.def, count: n, q: s.q } : { def: s.def, count: n };
  }
  countItem(def: string): number {
    let n = 0;
    for (const s of this.items.values()) if (s.def === def) n += s.count;
    for (const c of this.colonists) if (c.carry?.def === def) n += c.carry.count;
    return n;
  }
  /** 備蓄所ゾーン上にある数（HUD表示用）。filter でまとめて数える */
  countStored(filter: string | ((def: string) => boolean)): number {
    const f = typeof filter === 'string' ? (d: string) => d === filter : filter;
    let n = 0;
    for (const [i, s] of this.items) if (this.stockpile[i] && f(s.def)) n += s.count;
    return n;
  }
  /** 備蓄所でこのアイテムを受け入れられる量 */
  stockpileRoom(i: number, def: string, q = 0): number {
    return this.stockpile[i] ? this.canHold(i, def, q) : 0;
  }
  /** マップ上の食べ物の満腹度合計 */
  totalNutrition(): number {
    let n = 0;
    for (const s of this.items.values()) n += (ITEM_BY_KEY[s.def].nutrition ?? 0) * s.count;
    return n;
  }

  /** 設計図・作業台に足りない材料 */
  materialNeeds(th: Thing): [string, number][] {
    const cost = th.bp ? THING_BY_KEY[th.def].cost ?? {} : th.craft ? RECIPE_BY_KEY[th.craft.recipe].ingredients : {};
    const got = th.bp?.delivered ?? th.craft?.delivered ?? {};
    return Object.entries(cost).map(([k, n]) => [k, n - (got[k] ?? 0)] as [string, number]).filter(([, n]) => n > 0);
  }

  // ---------- 予約 ----------
  reserve(key: string, cid: number): boolean {
    const r = this.reservations.get(key);
    if (r !== undefined && r !== cid) return false;
    this.reservations.set(key, cid);
    return true;
  }
  isReserved(key: string, cid?: number): boolean {
    const r = this.reservations.get(key);
    return r !== undefined && r !== cid;
  }

  // ---------- 進行 ----------
  step(): void {
    this.tick++;
    if (this.tick % PLANT_INTERVAL === 0) this.growPlants();
    for (const c of this.colonists) tickColonist(c, this);
  }

  private growPlants(): void {
    for (const th of this.things.values()) {
      const d = THING_BY_KEY[th.def];
      if (d.crop) {
        const before = th.growth ?? 0;
        if (before >= 1) continue;
        const fert = TERRAINS[this.map.tiles[this.idx(th.x, th.y)]].fertility ?? 0;
        th.growth = Math.min(1, before + (PLANT_INTERVAL * fert) / (CROP_BY_KEY[d.crop].growDays * 60000));
        // 見た目が変わる段階（4段階）でだけ再描画
        if (Math.floor(th.growth * 4) !== Math.floor(before * 4)) this.version++;
        continue;
      }
      if (d.regrowDays && th.growth !== undefined && th.growth < 1) {
        const before = th.growth;
        th.growth = Math.min(1, th.growth + PLANT_INTERVAL / (d.regrowDays * 60000));
        if (before < 1 && th.growth >= 1) this.version++;
      }
    }
  }

  colonistAt(x: number, y: number): Colonist | undefined {
    return this.colonists.find((c) => c.x === x && c.y === y);
  }

  /** 通行不可になったマスにいる住人・アイテムを押し出す */
  displaceFrom(i: number): void {
    const [x, y] = this.xy(i);
    for (const c of this.colonists) {
      if (c.x === x && c.y === y) {
        const [nx, ny] = this.findWalkableNear(x, y);
        c.x = c.fromX = nx;
        c.y = c.fromY = ny;
        c.moveProgress = 1;
        c.path = [];
      }
    }
    const s = this.items.get(i);
    if (s) {
      this.items.delete(i);
      this.dropItem(x, y, s.def, s.count);
    }
  }

  // ---------- プレイヤー指示 ----------
  canPlace(def: string, x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const d = THING_BY_KEY[def];
    const i = this.idx(x, y);
    const t = TERRAINS[this.map.get(x, y)];
    if (!t.passable || t.key === 'shallow') return false;
    if (d.layer === 'floor') return !this.floorGrid[i];
    return !this.mainGrid[i] && !this.designations.has(i);
  }
  placeBlueprint(def: string, x: number, y: number): boolean {
    if (!this.canPlace(def, x, y)) return false;
    this.addThing(def, x, y, { bp: { delivered: {}, progress: 0 } });
    return true;
  }
  designate(type: Designation, x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    if (type === 'cut') {
      const m = this.mainAt(i);
      if (!m || !['plant', 'crop'].includes(THING_BY_KEY[m.def].category)) return false;
    } else if (type === 'mine') {
      if (!TERRAINS[this.map.get(x, y)].minable) return false;
    } else {
      const m = this.mainAt(i) ?? this.floorAt(i);
      if (!m) return false;
      if (m.bp) return this.cancelBlueprint(m), true;
      if (['plant', 'crop'].includes(THING_BY_KEY[m.def].category)) return false;
    }
    this.designations.set(i, type);
    this.version++;
    return true;
  }
  cancelBlueprint(th: Thing): void {
    if (!th.bp) return;
    for (const [k, n] of Object.entries(th.bp.delivered)) if (n > 0) this.dropItem(th.x, th.y, k, n);
    this.removeThing(th.id);
  }
  /** 指定・設計図の取り消し */
  cancelAt(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    let changed = this.designations.delete(i);
    for (const th of [this.mainAt(i), this.floorAt(i)]) if (th?.bp) (this.cancelBlueprint(th), (changed = true));
    if (changed) this.version++;
    return changed;
  }
  setStockpile(x: number, y: number, on: boolean): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    if (on && (!TERRAINS[this.map.get(x, y)].passable || this.fields.has(i))) return false;
    if (!!this.stockpile[i] === on) return false;
    this.stockpile[i] = on ? 1 : 0;
    this.version++;
    return true;
  }
  canFarm(x: number, y: number): boolean {
    return this.inBounds(x, y) && (TERRAINS[this.map.get(x, y)].fertility ?? 0) > 0;
  }
  setField(x: number, y: number, crop: string | null): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    if (crop === null) {
      if (!this.fields.delete(i)) return false;
      this.version++;
      return true;
    }
    if (!this.canFarm(x, y) || this.stockpile[i] || this.fields.get(i) === crop) return false;
    this.fields.set(i, crop);
    this.version++;
    return true;
  }
  /** ゾーン（備蓄所・畑）を消す */
  clearZone(x: number, y: number): boolean {
    const a = this.setStockpile(x, y, false);
    const b = this.setField(x, y, null);
    return a || b;
  }

  placeTemplate(key: string, cx: number, cy: number): number {
    const t = TEMPLATE_BY_KEY[key];
    const ox = cx - Math.floor(t.rows[0].length / 2), oy = cy - Math.floor(t.rows.length / 2);
    let n = 0;
    t.rows.forEach((row, dy) => {
      [...row].forEach((ch, dx) => {
        const x = ox + dx, y = oy + dy;
        const main = ch === '#' ? 'wall' : ch === 'D' ? 'door' : ch === 'B' ? 'bed' : null;
        if (main && this.placeBlueprint(main, x, y)) n++;
        if ((ch === '.' || (t.floorUnder && (ch === 'B' || ch === 'D'))) && this.placeBlueprint('woodfloor', x, y)) n++;
        if (ch === 'S' && this.setStockpile(x, y, true)) n++;
      });
    });
    return n;
  }

  // ---------- 結果系（ジョブ完了時） ----------
  finishBlueprint(th: Thing): void {
    th.bp = undefined;
    const i = this.idx(th.x, th.y);
    if (THING_BY_KEY[th.def].blocks) this.displaceFrom(i);
    this.version++;
  }
  deconstruct(th: Thing): void {
    const d = THING_BY_KEY[th.def];
    this.removeThing(th.id);
    for (const [k, n] of Object.entries(th.craft?.delivered ?? {})) if (n > 0) this.dropItem(th.x, th.y, k, n);
    for (const [k, n] of Object.entries(d.cost ?? {})) {
      const back = Math.floor(n * 0.5);
      if (back > 0) this.dropItem(th.x, th.y, k, back);
    }
  }
  mineTile(i: number): void {
    const t = TERRAINS[this.map.tiles[i]];
    const [x, y] = this.xy(i);
    this.map.tiles[i] = TERRAIN_BY_KEY.rockfloor.id;
    this.designations.delete(i);
    this.terrainVersion++;
    this.version++;
    for (const [k, n] of Object.entries(t.minable ?? {})) this.dropItem(x, y, k, n);
  }

  // ---------- セーブ ----------
  serialize(): SaveData {
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      seed: this.seed,
      tick: this.tick,
      rngState: this.rng.state,
      map: { width: this.map.width, height: this.map.height, tiles: encodeTiles(this.map.tiles) },
      colonists: structuredClone(this.colonists),
      nextId: this.nextId,
      things: structuredClone([...this.things.values()]),
      items: [...this.items.entries()].map(([i, s]) => [i, { ...s }]),
      designations: [...this.designations.entries()],
      stockpile: [...this.stockpile.keys()].filter((i) => this.stockpile[i]),
      fields: [...this.fields.entries()],
      cookTargets: { ...this.cookTargets },
    };
  }

  static deserialize(raw: unknown): World {
    const d = migrate(raw);
    const map = new GridMap(d.map.width, d.map.height, decodeTiles(d.map.tiles));
    const w = new World(d.seed, map, new Rng(d.rngState));
    w.tick = d.tick;
    w.nextId = d.nextId;
    for (const th of d.things ?? []) {
      w.things.set(th.id, th);
      w.grid(THING_BY_KEY[th.def])[w.idx(th.x, th.y)] = th.id;
    }
    for (const [i, s] of d.items ?? []) w.items.set(i, s);
    for (const [i, t] of d.designations ?? []) w.designations.set(i, t);
    for (const i of d.stockpile ?? []) w.stockpile[i] = 1;
    for (const [i, c] of d.fields ?? []) w.fields.set(i, c);
    Object.assign(w.cookTargets, d.cookTargets ?? {});
    w.colonists = d.colonists.map((c) => normalizeColonist(c));
    for (const c of w.colonists) for (const k of c.job?.reserve ?? []) w.reservations.set(k, c.id);
    if (d.version < 2) {
      const cx = Math.floor(w.width / 2), cy = Math.floor(w.height / 2);
      w.populatePlants(cx, cy);
      w.dropItem(cx + 2, cy, 'wood', 80);
      w.dropItem(cx - 2, cy, 'berry', 40);
    }
    return w;
  }

  /** デバッグ・テスト用: 住人の仕事を全部やめさせる */
  resetJobs(): void {
    for (const c of this.colonists) releaseJob(c, this);
  }
}

export function newColonist(w: World, name: string, species: string, x: number, y: number): Colonist {
  const skills = {} as Colonist['skills'];
  for (const s of SKILLS) skills[s.key] = { level: w.rng.int(9), xp: 0 };
  const priorities = {} as Record<WorkType, Priority>;
  for (const wt of WORK_TYPES) priorities[wt.key] = DEFAULT_PRIORITY;
  return {
    id: w.nextId++, name, species, x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    needs: { food: 0.8 + w.rng.next() * 0.2, rest: 0.8 + w.rng.next() * 0.2, mood: 0.6, hp: 100 },
    skills, priorities, thoughts: [], job: null, carry: null, thinkCooldown: 0, asleep: false, emote: null,
  };
}

/** 古いセーブや欠けた項目を補う（乱数を消費しないこと: ロード後の再現性のため） */
function normalizeColonist(raw: Partial<Colonist> & { id: number; name: string; species: string; x: number; y: number }): Colonist {
  const c = {
    fromX: raw.x, fromY: raw.y, moveProgress: 1, stepTicks: 1, path: [],
    needs: { food: 0.8, rest: 0.8, mood: 0.6, hp: 100 },
    skills: {}, priorities: {}, thoughts: [], job: null, carry: null, thinkCooldown: 0, asleep: false, emote: null,
    ...raw,
  } as Colonist;
  for (const s of SKILLS) c.skills[s.key as SkillKey] ??= { level: 0, xp: 0 };
  for (const wt of WORK_TYPES) c.priorities[wt.key] ??= DEFAULT_PRIORITY;
  return c;
}

function migrate(raw: unknown): SaveData {
  const d = raw as SaveData;
  if (!d || typeof d !== 'object' || typeof d.version !== 'number') throw new Error('セーブデータの形式が不正です');
  if (d.version > SAVE_VERSION) throw new Error('新しいバージョンのセーブデータです');
  return d;
}
