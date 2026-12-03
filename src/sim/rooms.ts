import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import type { World } from './world';

const MAX_ROOM = 400;

/** 部屋の境界になるマス: 岩・鉱脈、完成した壁/扉 */
export function isBoundary(w: World, i: number): boolean {
  const t = TERRAINS[w.map.tiles[i]];
  if (t.key === 'rock' || t.key === 'manavein' || t.key === 'ironvein') return true;
  const m = w.mainAt(i);
  return !!m && !m.bp && THING_BY_KEY[m.def].category === 'structure';
}

/**
 * 壁で囲まれた領域を部屋として番号付け（0 = 屋外）。
 * マップ端に触れる・広すぎる領域は屋外扱い。屋根は自動（囲めば屋内）。
 */
export function computeRooms(w: World): { roomOf: Int32Array; sizes: Map<number, number> } {
  const W = w.width, H = w.height, N = W * H;
  const roomOf = new Int32Array(N);
  const seen = new Uint8Array(N);
  const sizes = new Map<number, number>();
  let next = 1;
  const stack: number[] = [];
  const tiles: number[] = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || isBoundary(w, s)) continue;
    tiles.length = 0;
    stack.push(s);
    seen[s] = 1;
    let edge = false;
    while (stack.length) {
      const i = stack.pop()!;
      tiles.push(i);
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
      for (const n of [i - 1, i + 1, i - W, i + W]) {
        if (n < 0 || n >= N) continue;
        if ((n === i - 1 && x === 0) || (n === i + 1 && x === W - 1)) continue;
        if (seen[n] || isBoundary(w, n)) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    if (edge || tiles.length > MAX_ROOM) continue;
    const id = next++;
    for (const i of tiles) roomOf[i] = id;
    sizes.set(id, tiles.length);
  }
  return { roomOf, sizes };
}
