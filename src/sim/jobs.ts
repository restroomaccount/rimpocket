import { THING_BY_KEY } from '../data/things';
import { ITEM_BY_KEY } from '../data/items';
import { TERRAINS } from '../data/terrain';
import type { WorkType } from '../data/work';
import type { Colonist, Job, JobKind } from './types';
import type { World } from './world';

export const JOB_LABEL: Record<JobKind, string> = {
  wander: 'おさんぽ', idle: 'ぼーっとしている', eat: '食事', sleep: '睡眠',
  cut: '伐採', harvest: '採集', mine: '採掘', build: '建設', deliver: '資材運び',
  deconstruct: '撤去', haul: '運搬',
};

export function makeJob(kind: JobKind, target: number, extra: Partial<Job> = {}): Job {
  return { kind, stage: 0, target, work: 0, reserve: [], fails: 0, ...extra };
}

/** 自動採集をやめる食料備蓄の目安（1人あたり個数。ベリー約2日分） */
export const FOOD_STOCK_PER_COLONIST = 25;

interface Candidate {
  i: number; // 目標タイル
  adjacent: boolean;
  make: () => Job | null;
}

function octile(w: World, a: number, b: number): number {
  const [ax, ay] = w.xy(a), [bx, by] = w.xy(b);
  const dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
  return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
}

/** 近い順に数件だけ経路を試し、到達できる最初の候補を仕事にする */
function pickReachable(c: Colonist, w: World, cands: Candidate[], tries = 6): Job | null {
  if (!cands.length) return null;
  const from = w.idx(c.x, c.y);
  cands.sort((a, b) => octile(w, from, a.i) - octile(w, from, b.i));
  for (let k = 0; k < Math.min(tries, cands.length); k++) {
    const cd = cands[k];
    const p = w.path(from, cd.i, cd.adjacent);
    if (!p) continue;
    const job = cd.make();
    if (!job) continue;
    if (!job.reserve.every((r) => w.reserve(r, c.id))) {
      job.reserve.forEach((r) => w.reservations.get(r) === c.id && w.reservations.delete(r));
      continue;
    }
    c.path = p;
    return job;
  }
  return null;
}

// ---------- 仕事ごとの探索 ----------
function findConstruct(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  // 材料の在庫（予約されていない山）
  const stacks = [...w.items.entries()].filter(([i]) => !w.isReserved(`item:${i}`, c.id));
  for (const th of w.things.values()) {
    if (!th.bp || w.isReserved(`thing:${th.id}`, c.id)) continue;
    const d = THING_BY_KEY[th.def];
    const ti = w.idx(th.x, th.y);
    let missing: [string, number] | null = null;
    for (const [k, n] of Object.entries(d.cost ?? {})) {
      const left = n - (th.bp.delivered[k] ?? 0);
      if (left > 0) (missing = [k, left]);
      if (missing) break;
    }
    if (!missing) {
      cands.push({ i: ti, adjacent: true, make: () => makeJob('build', ti, { targetId: th.id, reserve: [`thing:${th.id}`] }) });
      continue;
    }
    const [def, need] = missing;
    // 一番近い材料の山
    let best = -1, bestD = Infinity;
    for (const [si, s] of stacks) {
      if (s.def !== def) continue;
      const dd = octile(w, si, ti);
      if (dd < bestD) (bestD = dd), (best = si);
    }
    if (best < 0) continue;
    const si = best;
    cands.push({
      i: si, adjacent: false,
      make: () => makeJob('deliver', si, { targetId: th.id, def, count: need, reserve: [`item:${si}`, `thing:${th.id}`] }),
    });
  }
  for (const [i, t] of w.designations) {
    if (t !== 'deconstruct' || w.isReserved(`tile:${i}`, c.id)) continue;
    const th = w.mainAt(i) ?? w.floorAt(i);
    if (!th || th.bp) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('deconstruct', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

function findPlants(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const [i, t] of w.designations) {
    if (t !== 'cut' || w.isReserved(`tile:${i}`, c.id)) continue;
    const th = w.mainAt(i);
    if (!th) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('cut', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
  }
  // 実ったベリーは自動で採集（元手なし・序盤の食料）。食料が十分あれば採りすぎない
  const food = [...w.items.values()].reduce((n, s) => n + (ITEM_BY_KEY[s.def].nutrition ? s.count : 0), 0);
  const enough = food >= w.colonists.length * FOOD_STOCK_PER_COLONIST;
  for (const th of w.things.values()) {
    if (enough) break;
    if (th.def !== 'bush' || (th.growth ?? 0) < 1) continue;
    const i = w.idx(th.x, th.y);
    if (w.isReserved(`tile:${i}`, c.id) || w.designations.has(i)) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('harvest', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

function findMining(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const [i, t] of w.designations) {
    if (t !== 'mine' || w.isReserved(`tile:${i}`, c.id)) continue;
    if (!TERRAINS[w.map.tiles[i]].minable) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('mine', i, { reserve: [`tile:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

function findHauling(c: Colonist, w: World): Job | null {
  const zone: number[] = [];
  for (let i = 0; i < w.stockpile.length; i++) if (w.stockpile[i]) zone.push(i);
  if (!zone.length) return null;
  const cands: Candidate[] = [];
  for (const [i, s] of w.items) {
    if (w.stockpile[i] || w.isReserved(`item:${i}`, c.id)) continue;
    cands.push({
      i, adjacent: false,
      make: () => {
        // 置き場所: 同じ種類の山を優先、なければ空きマス
        let best = -1, bestScore = Infinity;
        for (const z of zone) {
          if (w.isReserved(`drop:${z}`, c.id) || w.stockpileRoom(z, s.def) <= 0) continue;
          const same = w.items.get(z)?.def === s.def ? -1000 : 0;
          const sc = octile(w, i, z) + same;
          if (sc < bestScore) (bestScore = sc), (best = z);
        }
        if (best < 0) return null;
        return makeJob('haul', i, { dest: best, def: s.def, reserve: [`item:${i}`, `drop:${best}`] });
      },
    });
  }
  return pickReachable(c, w, cands);
}

export const WORK_FINDERS: Record<WorkType, (c: Colonist, w: World) => Job | null> = {
  construct: findConstruct,
  plants: findPlants,
  mining: findMining,
  hauling: findHauling,
};

// ---------- 欲求 ----------
export function findFood(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const [i, s] of w.items) {
    if (!ITEM_BY_KEY[s.def].nutrition || w.isReserved(`item:${i}`, c.id)) continue;
    cands.push({ i, adjacent: false, make: () => makeJob('eat', i, { reserve: [`item:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

export function findBed(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const th of w.things.values()) {
    if (th.def !== 'bed' || th.bp) continue;
    if (th.ownerId !== undefined && th.ownerId !== c.id && w.colonists.some((o) => o.id === th.ownerId)) continue;
    const i = w.idx(th.x, th.y);
    const mine = th.ownerId === c.id;
    cands.push({
      i: i, adjacent: false,
      make: () => {
        // 自分のベッドがあればそちらを使う
        if (!mine && [...w.things.values()].some((b) => b.def === 'bed' && !b.bp && b.ownerId === c.id)) return null;
        th.ownerId = c.id;
        return makeJob('sleep', i, { targetId: th.id, reserve: [`thing:${th.id}`] });
      },
    });
  }
  // 自分のベッドを最優先
  cands.sort((a, b) => Number(w.mainAt(b.i)?.ownerId === c.id) - Number(w.mainAt(a.i)?.ownerId === c.id));
  const own = cands.filter((cd) => w.mainAt(cd.i)?.ownerId === c.id);
  return pickReachable(c, w, own.length ? own : cands);
}
