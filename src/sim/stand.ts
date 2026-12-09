import type { World } from './world';
import type { Aim } from './types';

/**
 * 立ち位置: ポーン（住人・敵・動物・訪問者）は、ほかのポーンが止まっている（止まる予定の）マスには止まらない。
 * 通り抜けはできる。倒れたポーンも同じマスには重ならない。
 * 仕事の場所が決まっている者（作業台・ベッドなど）は動かさない。
 */

/** 止まっているか確かめるポーンの形（住人・敵・動物・訪問者の共通部分） */
interface Standee {
  id: number;
  x: number;
  y: number;
  path: number[];
  moveProgress: number;
  aim?: Aim;
  /** ずらされて歩いている（敵・動物は届く相手がいても止まらずに歩き切る） */
  nudge?: boolean;
}
/** 1マスに止まっているポーンの持ち主（動かせるか・倒れているか） */
interface Stand {
  u: Standee;
  /** ずらしてよい（ぶらぶら・待機・戦闘・避難など、場所にこだわらない） */
  movable: boolean;
  /** 倒れている（その場でずらす） */
  downed: boolean;
}

/** 調べる間隔（tick） */
export const STAND_INTERVAL = 20;
/** 空きマスを探す広さ（マス） */
const SEARCH_R = 4;
/** 場所にこだわらない住人の仕事 */
const LOOSE_JOBS = new Set(['wander', 'idle', 'fight', 'flee']);

/** いま止まっている（または止まる予定の）ポーンを集める */
function stands(w: World): { at: Map<number, Stand[]>; dest: Map<number, number> } {
  const at = new Map<number, Stand[]>();
  const dest = new Map<number, number>(); // 歩いている者の行き先 → その id
  const add = (u: Standee, movable: boolean, downed = false) => {
    if (u.path.length) {
      dest.set(u.path[u.path.length - 1], u.id);
      return;
    }
    if (u.moveProgress < 1) return;
    const i = w.idx(u.x, u.y);
    const list = at.get(i);
    const s = { u, movable, downed };
    if (list) list.push(s);
    else at.set(i, [s]);
  };
  for (const c of w.colonists) {
    if (c.carriedBy || c.bedId) continue;
    if (c.downed) add(c, false, true);
    else add(c, c.drafted ? c.order?.kind !== 'cast' : !c.asleep && (!c.job || LOOSE_JOBS.has(c.job.kind)) && !c.magic?.cast);
  }
  for (const e of w.enemies) {
    if (e.gone || e.carriedBy || e.state === 'prisoner') continue;
    if (e.state === 'downed') add(e, false, true);
    else add(e, !e.magic?.cast && !e.asleep && e.eatUntil === undefined);
  }
  for (const a of w.animals) {
    if (a.gone) continue;
    if (a.downed) add(a, false, true);
    else add(a, !a.summon?.job && !a.asleep && !a.heldBy);
  }
  for (const v of w.visitors) if (!v.gone) add(v, !v.asleep && v.eatUntil === undefined);
  return { at, dest };
}

/** そのマスにほかのポーンが止まっている・止まる予定か（selfId は数えない） */
export function stopTaken(w: World, i: number, selfId: number): boolean {
  const own = (u: Standee) => u.id !== selfId && (u.path.length ? u.path[u.path.length - 1] === i : u.moveProgress >= 1 && w.idx(u.x, u.y) === i);
  for (const c of w.colonists) if (!c.carriedBy && own(c)) return true;
  for (const e of w.enemies) if (!e.gone && !e.carriedBy && own(e)) return true;
  for (const a of w.animals) if (!a.gone && own(a)) return true;
  for (const v of w.visitors) if (!v.gone && own(v)) return true;
  return false;
}

/**
 * (x,y) からいちばん近い、止まってよいマス（歩ける・ほかのポーンがいない）。
 * prefer があれば、そのうえで prefer を満たすマスを優先する。見つからなければ -1
 */
export function freeStopNear(w: World, x: number, y: number, selfId: number, taken?: (i: number) => boolean, prefer?: (x: number, y: number) => boolean): number {
  const isTaken = taken ?? ((i: number) => stopTaken(w, i, selfId));
  let fallback = -1;
  for (let r = 0; r <= SEARCH_R; r++) {
    // 距離 r の輪を近い順に（チェビシェフ距離。同じ輪の中は直線距離の近い順）
    const ring: [number, number][] = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push([dx, dy]);
    ring.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
    for (const [dx, dy] of ring) {
      const nx = x + dx, ny = y + dy;
      if (!w.inBounds(nx, ny)) continue;
      const i = w.idx(nx, ny);
      if (!w.canStep(i) || isTaken(i)) continue;
      if (!prefer || prefer(nx, ny)) return i;
      if (fallback < 0) fallback = i;
    }
  }
  return fallback;
}

/** 同じマスに止まっているポーンをずらす（STAND_INTERVAL ごと） */
export function unstackPawns(w: World): void {
  const { at, dest } = stands(w);
  const taken = (i: number) => at.has(i) || dest.has(i);
  for (const [i, list] of at) {
    if (list.length < 2) continue;
    // 残る者: 動かせない者（仕事中）を優先、次に倒れている者、なければ最初の者
    const keep = list.find((s) => !s.movable && !s.downed) ?? list.find((s) => s.downed) ?? list[0];
    for (const s of list) {
      if (s === keep || (!s.movable && !s.downed)) continue;
      const u = s.u;
      // 狙っている相手に届く場所を優先（近接は隣のマス）
      const a = u.aim && w.tick - u.aim.seen <= 30 ? u.aim : undefined;
      const reach = a ? Math.max(1.5, Math.hypot(a.x - u.x, a.y - u.y)) : 0;
      const prefer = a ? (nx: number, ny: number) => Math.hypot(a.x - nx, a.y - ny) <= reach : undefined;
      const to = freeStopNear(w, u.x, u.y, u.id, taken, prefer);
      if (to < 0) continue;
      const [tx, ty] = w.xy(to);
      if (s.downed) {
        // 倒れている者はその場から隣へずれる
        u.x = tx;
        u.y = ty;
        Object.assign(u, { fromX: tx, fromY: ty });
      } else {
        const p = Math.max(Math.abs(tx - u.x), Math.abs(ty - u.y)) <= 1 ? [to] : w.path(i, to, false);
        if (!p) continue;
        u.path = p;
        u.nudge = true;
      }
      dest.set(to, u.id);
    }
  }
}
