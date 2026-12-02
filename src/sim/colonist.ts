import { SPECIES_BY_KEY } from '../data/species';
import type { World } from './world';

/** 住人。M1ではうろうろ歩くだけ（欲求・仕事はM2） */
export interface Colonist {
  id: number;
  name: string;
  species: string;
  x: number; // 現在タイル
  y: number;
  fromX: number; // 移動元（描画補間用）
  fromY: number;
  moveProgress: number; // 0..1。1で到着済み
  idleTicks: number;
}

const BASE_TICKS_PER_TILE = 30; // 1xで0.5秒/マス

export function tickColonist(c: Colonist, w: World): void {
  if (c.moveProgress < 1) {
    const sp = SPECIES_BY_KEY[c.species]?.moveSpeed ?? 1;
    c.moveProgress = Math.min(1, c.moveProgress + sp / BASE_TICKS_PER_TILE);
    return;
  }
  if (c.idleTicks > 0) {
    c.idleTicks--;
    return;
  }
  // ランダムに隣接マスへ
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const [dx, dy] = w.rng.pick(dirs);
  const nx = c.x + dx, ny = c.y + dy;
  if (w.map.passable(nx, ny)) {
    c.fromX = c.x;
    c.fromY = c.y;
    c.x = nx;
    c.y = ny;
    c.moveProgress = 0;
  }
  c.idleTicks = w.rng.next() < 0.3 ? w.rng.int(240) : 0;
}
