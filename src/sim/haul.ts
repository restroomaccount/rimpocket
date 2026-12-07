import { GATHER_MAX, nextGather, storePlanner } from './jobs';
import { cargoIndex, cargoKeep, invAdd, invOf, invRoom, invTake, type HasInv } from './inventory';
import type { Job } from './types';
import type { World } from './world';

/** 運搬する者（住人・召喚獣） */
export interface Hauler extends HasInv {
  id: number;
  x: number;
  y: number;
}
type Status = 'continue' | 'done' | 'fail';
/** そのマスへ行く（着いたら true・行けなければ 'fail'） */
type Go = (i: number) => boolean | 'fail';

/**
 * 運搬: 拾ってインベントリへ入れ、近くの運ぶべき物（違う種類も）を重さの残りまで続けて拾う。
 * 下ろすのは荷下ろし（unloadStep）
 */
export function haulStep(w: World, u: Hauler, job: Job, kg: number, go: Go, clearPath: () => void): Status {
  const s = w.items.get(job.target);
  const picked = (job.picks ?? 0) > 0;
  if (!s || s.def !== job.def || s.forbid) return picked ? 'done' : 'fail';
  const g = go(job.target);
  if (g === 'fail') return picked ? 'done' : 'fail';
  if (!g) return 'continue';
  const n = Math.min(job.count ?? s.count, s.count, invRoom(u, s.def, kg));
  if (n <= 0) return picked ? 'done' : 'fail';
  invAdd(u, w.takeItem(job.target, n)!);
  for (const r of job.reserve) if (w.reservations.get(r) === u.id) w.reservations.delete(r);
  job.reserve = [];
  job.picks = (job.picks ?? 0) + 1;
  job.fails = 0;
  if (job.picks >= GATHER_MAX) return 'done';
  const next = nextGather(u, w, job.origin ?? job.target, (def) => invRoom(u, def, kg));
  if (!next || !w.reserve(`item:${next.i}`, u.id)) return 'done';
  job.target = next.i;
  job.def = next.def;
  job.count = next.count;
  job.reserve = [`item:${next.i}`];
  clearPath();
  return 'continue';
}

/**
 * 荷下ろし: インベントリの荷物を1つずつ備蓄所へ（優先度の高い備蓄所 → 同じ物の山 → 近い順）。
 * 置き場がない・行けなければ足元に下ろす。keepFood: 持ち歩く食料（料理2食）は残す（住人）
 */
export function unloadStep(w: World, u: Hauler, job: Job, go: Go, clearPath: () => void, keepFood: boolean): Status {
  const k = cargoIndex(u, keepFood);
  if (k < 0) return 'done';
  const st = invOf(u)[k];
  const q = st.q ?? 0;
  const keep = keepFood ? cargoKeep(u, k) : 0;
  const dropHere = (): Status => {
    const got = invTake(u, k, st.count - keep)!;
    w.dropItem(u.x, u.y, got.def, got.count, got.q ?? 0, got.age ?? 0, got.keep);
    job.dest = undefined;
    return 'continue';
  };
  if (job.dest === undefined || job.def !== st.def || w.stockpileRoom(job.dest, st.def, q) <= 0) {
    for (const r of job.reserve) if (w.reservations.get(r) === u.id) w.reservations.delete(r);
    job.reserve = [];
    const d = storePlanner(w, u.id).dest(w.idx(u.x, u.y), st.def, q);
    if (d < 0 || !w.reserve(`drop:${d}`, u.id)) return dropHere();
    job.dest = d;
    job.def = st.def;
    job.reserve = [`drop:${d}`];
    job.fails = 0;
    clearPath();
  }
  const g = go(job.dest);
  if (g === 'fail') return dropHere();
  if (!g) return 'continue';
  const n = Math.min(st.count - keep, w.stockpileRoom(job.dest, st.def, q));
  const got = invTake(u, k, n)!;
  const left = w.addItemAt(job.dest, got.def, got.count, got.q ?? 0, got.age ?? 0, got.keep);
  if (left > 0) invAdd(u, { ...got, count: left });
  job.dest = undefined;
  return 'continue';
}
