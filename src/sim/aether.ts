import { AETHER_REACH, THING_BY_KEY, isEtDevice, isGridPart } from '../data/things';
import { TICKS_PER_DAY } from '../core/time';
import type { Thing } from './types';
import type { World } from './world';

/**
 * エーテル網（電気の代わり）。
 * - 魔力網 = 魔力炉と魔導線。上下左右につながったものが1つの網になる。
 * - エーテル設備（ThingDef.et）は、いちばん近い網のマスから AETHER_REACH マス以内ならその網につながる。
 * - 網の供給 = 燃料（液化マナ）のある魔力炉の出力の合計。設備は古い順（ID順）に必要量を割り当て、足りなくなった設備から止まる。
 * - 魔力炉の燃料は実際の負荷（動いている設備の消費の合計 ÷ 供給）に比例して減る。
 * セーブには持たない（ロード時・建て替えのたびに作り直す。乱数は使わない）。
 */
export interface AetherNet {
  id: number;
  /** 網のマス数（魔力炉・魔導線） */
  tiles: number;
  reactors: Thing[];
  devices: Thing[];
  /** 供給（燃料のある魔力炉の出力の合計） */
  supply: number;
  /** 必要量の合計（つながっている設備のうち、いま動かしたいもの） */
  demand: number;
  /** 実際の消費（動いている設備の消費の合計） */
  load: number;
}

export class AetherState {
  /** 網・設備が変わったら上がる（作り直しの合図） */
  version = 0;
  private built = -1;
  /** 網のマス → 網の番号（0 = 網ではない） */
  netAt: Int32Array;
  /** マス → 届く網の番号（0 = どの網からも遠い）。いちばん近い網 */
  reach: Int32Array;
  private dist: Float32Array;
  nets: AetherNet[] = [];
  /** 設備の ID → つながっている網の番号 */
  netOf = new Map<number, number>();
  /** エーテルが来ている設備の ID */
  powered = new Set<number>();
  /** 魔石作業台が最後に作業した tick（作業している間だけ消費する） */
  benchUsed = new Map<number, number>();
  /** 網の形が変わった回数（描画用） */
  shapeVersion = 0;
  constructor(n: number) {
    this.netAt = new Int32Array(n);
    this.reach = new Int32Array(n);
    this.dist = new Float32Array(n);
  }
  net(id: number | undefined): AetherNet | undefined {
    return id ? this.nets[id - 1] : undefined;
  }
  /** 網の形と設備のつながりを作り直す（変わっていなければ何もしない） */
  rebuild(w: World): void {
    if (this.built === this.version) return;
    this.built = this.version;
    this.shapeVersion++;
    this.netAt.fill(0);
    this.reach.fill(0);
    this.dist.fill(Infinity);
    this.netOf.clear();
    const grid = new Uint8Array(this.netAt.length);
    const reactorsAt: Thing[] = [];
    const devices: Thing[] = [];
    for (const th of w.things.values()) {
      if (th.bp) continue;
      const d = THING_BY_KEY[th.def];
      if (isGridPart(d)) {
        for (const i of w.tilesOf(th)) grid[i] = 1;
        if (d.reactor) reactorsAt.push(th);
      }
      if (isEtDevice(d)) devices.push(th);
    }
    // 上下左右につながった網に番号を振る
    const nets: AetherNet[] = [];
    const stack: number[] = [];
    const gridTiles: number[] = [];
    for (let i = 0; i < grid.length; i++) {
      if (!grid[i] || this.netAt[i]) continue;
      const id = nets.length + 1;
      const net: AetherNet = { id, tiles: 0, reactors: [], devices: [], supply: 0, demand: 0, load: 0 };
      nets.push(net);
      this.netAt[i] = id;
      stack.push(i);
      while (stack.length) {
        const j = stack.pop()!;
        net.tiles++;
        gridTiles.push(j);
        const [x, y] = w.xy(j);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (!w.inBounds(nx, ny)) continue;
          const k = w.idx(nx, ny);
          if (grid[k] && !this.netAt[k]) {
            this.netAt[k] = id;
            stack.push(k);
          }
        }
      }
    }
    // 届く範囲（いちばん近い網）
    const R = AETHER_REACH;
    for (const i of gridTiles) {
      const [x, y] = w.xy(i);
      const id = this.netAt[i];
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > R * R) continue;
        const nx = x + dx, ny = y + dy;
        if (!w.inBounds(nx, ny)) continue;
        const k = w.idx(nx, ny);
        if (d2 < this.dist[k]) (this.dist[k] = d2), (this.reach[k] = id);
      }
    }
    for (const th of reactorsAt) nets[this.netAt[w.idx(th.x, th.y)] - 1]?.reactors.push(th);
    for (const th of devices.sort((a, b) => a.id - b.id)) {
      let best = 0, bestD = Infinity;
      for (const i of w.tilesOf(th)) if (this.reach[i] && this.dist[i] < bestD) (bestD = this.dist[i]), (best = this.reach[i]);
      if (!best) continue;
      this.netOf.set(th.id, best);
      nets[best - 1].devices.push(th);
    }
    this.nets = nets;
  }
}

/**
 * 供給を割り当て直す（60tickごと）。consume: 魔力炉の燃料を dt tick ぶん減らす（ロード直後は減らさない）。
 * 供給が変わったら true
 */
export function updateAether(w: World, consume: boolean, dt: number): boolean {
  const a = w.aether;
  a.rebuild(w);
  const before = a.powered.size;
  const prev = a.powered;
  const next = new Set<number>();
  let changed = false;
  for (const net of a.nets) {
    net.supply = 0;
    net.demand = 0;
    net.load = 0;
    for (const r of net.reactors) if ((r.fuel ?? 0) > 0) net.supply += THING_BY_KEY[r.def].reactor!.output;
    let left = net.supply;
    for (const th of net.devices) {
      const need = THING_BY_KEY[th.def].et ?? 0;
      const want = w.etWants(th);
      if (!want) continue;
      net.demand += need;
      if (need > left) continue;
      left -= need;
      next.add(th.id);
      if (want === 'run') net.load += need;
    }
    if (!consume || net.load <= 0 || net.supply <= 0) continue;
    const share = net.load / net.supply;
    for (const r of net.reactors) {
      if ((r.fuel ?? 0) <= 0) continue;
      const rd = THING_BY_KEY[r.def].reactor!;
      r.fuel = Math.max(0, r.fuel! - (rd.perDay * share * dt) / TICKS_PER_DAY);
      if (r.fuel <= 0) changed = true;
    }
  }
  if (next.size !== before || [...next].some((id) => !prev.has(id))) changed = true;
  a.powered = next;
  return changed;
}

/** 魔力炉の1日あたりの見込み消費（今の負荷のまま） */
export function reactorPerDay(w: World, th: Thing): number {
  const net = w.aether.net(w.aether.netAt[w.idx(th.x, th.y)]);
  const rd = THING_BY_KEY[th.def].reactor;
  if (!net || !rd || net.supply <= 0 || (th.fuel ?? 0) <= 0) return 0;
  return rd.perDay * (net.load / net.supply);
}
