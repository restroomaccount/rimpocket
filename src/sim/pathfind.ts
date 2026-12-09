/** 8方向 A*（角抜け禁止）。コストは移動先マスのコスト */
export interface PathGrid {
  width: number;
  height: number;
  /** 通行コスト。0以下なら通行不可 */
  cost(idx: number): number;
}

class Heap {
  private items: number[] = [];
  private prio: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, p: number) {
    const a = this.items, q = this.prio;
    let i = a.length;
    a.push(item);
    q.push(p);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (q[parent] <= p) break;
      a[i] = a[parent];
      q[i] = q[parent];
      i = parent;
    }
    a[i] = item;
    q[i] = p;
  }
  pop(): number {
    const a = this.items, q = this.prio;
    const top = a[0];
    const lastI = a.pop()!, lastP = q.pop()!;
    if (a.length > 0) {
      let i = 0;
      const n = a.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && q[c + 1] < q[c]) c++;
        if (q[c] >= lastP) break;
        a[i] = a[c];
        q[i] = q[c];
        i = c;
      }
      a[i] = lastI;
      q[i] = lastP;
    }
    return top;
  }
}

let gScore = new Float32Array(0);
let came = new Int32Array(0);
let visitStamp = new Uint32Array(0);
let closedStamp = new Uint32Array(0);
/** 1回の探索の中でのコストの覚え書き（同じマスのコストを何度も計算しない） */
let costMemo = new Float32Array(0);
let costStamp = new Uint32Array(0);
let stamp = 0;

/** この距離より遠い目的地は重みつきの見積もりで探す */
const FAR_PATH = 40;
const FAR_WEIGHT = 1.25;

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/**
 * start から target へ。adjacent=true なら target の8近傍（または target 自身）に着けばOK。
 * 戻り値は start を含まないタイル番号の列。到達不能なら null。既に到達済みなら []。
 */
export function findPath(g: PathGrid, start: number, target: number, adjacent: boolean, maxNodes?: number): number[] | null {
  const W = g.width, H = g.height, N = W * H;
  if (gScore.length !== N) {
    gScore = new Float32Array(N);
    came = new Int32Array(N);
    visitStamp = new Uint32Array(N);
    closedStamp = new Uint32Array(N);
    costMemo = new Float32Array(N);
    costStamp = new Uint32Array(N);
    stamp = 0;
  }
  stamp++;
  const cost = (i: number) => {
    if (costStamp[i] === stamp) return costMemo[i];
    costStamp[i] = stamp;
    return (costMemo[i] = g.cost(i));
  };
  const tx = target % W, ty = (target / W) | 0;
  const isGoal = (i: number) => {
    if (i === target) return true;
    if (!adjacent) return false;
    const x = i % W, y = (i / W) | 0;
    return Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1;
  };
  const h0 = (i: number) => {
    const dx = Math.abs((i % W) - tx), dy = Math.abs(((i / W) | 0) - ty);
    const d = Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    return adjacent ? Math.max(0, d - 1) : d;
  };
  // 遠い目的地は少し欲張って探す（最短より少し遠回りでも、探すマスがずっと少なくて済む。広いマップ用）
  const d0 = h0(start);
  const hw = d0 > FAR_PATH * 3 ? FAR_WEIGHT * 1.2 : d0 > FAR_PATH ? FAR_WEIGHT : 1;
  // 探す上限: 100×100 のころの 12000 を下限に、遠い目的地ほど広く（最大でマップ全体）。
  // 近くの行けない場所を、広いマップ全体を探してあきらめる…とならないように
  maxNodes ??= Math.max(12000, Math.min(N, 64 * d0 ** 2));
  const h = hw === 1 ? h0 : (i: number) => h0(i) * hw;
  if (isGoal(start)) return [];
  if (!adjacent && cost(target) <= 0) return null;

  const open = new Heap();
  gScore[start] = 0;
  came[start] = -1;
  visitStamp[start] = stamp;
  open.push(start, h(start));
  let expanded = 0;
  while (open.size > 0) {
    const cur = open.pop();
    if (closedStamp[cur] === stamp) continue;
    closedStamp[cur] = stamp;
    if (isGoal(cur)) {
      const path: number[] = [];
      for (let i = cur; i !== start; i = came[i]) path.push(i);
      return path.reverse();
    }
    if (++expanded > maxNodes) return null;
    const cx = cur % W, cy = (cur / W) | 0;
    for (const [dx, dy, len] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      const c = cost(ni);
      if (c <= 0) continue;
      if (dx !== 0 && dy !== 0 && (cost(cy * W + nx) <= 0 || cost(ny * W + cx) <= 0)) continue;
      const ng = gScore[cur] + len * c;
      if (visitStamp[ni] === stamp && ng >= gScore[ni]) continue;
      visitStamp[ni] = stamp;
      gScore[ni] = ng;
      came[ni] = cur;
      open.push(ni, ng + h(ni));
    }
  }
  return null;
}
