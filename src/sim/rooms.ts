import { ROCKY } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import type { World } from './world';

const MAX_ROOM = 400;

/** 部屋の境界になるマス: 岩・鉱脈、完成した壁/扉 */
export function isBoundary(w: World, i: number): boolean {
  if (ROCKY[w.map.tiles[i]]) return true;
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
  // 境界のマスは先に1回だけ調べておく（広いマップでも速く）。調べ終えたマスは seen=1、境界は seen=2
  const seen = new Uint8Array(N);
  const tiles = w.map.tiles;
  const main = w.mainGrid;
  for (let i = 0; i < N; i++) if (ROCKY[tiles[i]] || (main[i] && isBoundary(w, i))) seen[i] = 2;
  const sizes = new Map<number, number>();
  let next = 1;
  const stack: number[] = [];
  const room: number[] = [];
  const visit = (n: number) => {
    if (seen[n]) return;
    seen[n] = 1;
    stack.push(n);
  };
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue;
    room.length = 0;
    stack.push(s);
    seen[s] = 1;
    let edge = false;
    while (stack.length) {
      const i = stack.pop()!;
      if (room.length <= MAX_ROOM) room.push(i);
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
      if (x > 0) visit(i - 1);
      if (x < W - 1) visit(i + 1);
      if (y > 0) visit(i - W);
      if (y < H - 1) visit(i + W);
    }
    if (edge || room.length > MAX_ROOM) continue;
    const id = next++;
    for (const i of room) roomOf[i] = id;
    sizes.set(id, room.length);
  }
  return { roomOf, sizes };
}
