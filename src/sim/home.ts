import { THING_BY_KEY, footprint } from '../data/things';
import type { World } from './world';

/**
 * コロニーゾーン（RimWorld のホームエリア）。ふだんの区画（備蓄所など）とは別の層で、重なってよい。
 * 役割: 掃除する範囲・壊れた物を自動で修理する範囲（火事ができたら消火する範囲にも使う）。
 * 建築・ゾーンを置くと自動で広がる（自動拡張はオンオフできる）。
 */

/** 建物を置いたとき、まわり何マスまでコロニーゾーンにするか（RimWorld と同じ 4） */
export const HOME_RADIUS = 4;
/** 床を置いたときの広がり */
export const HOME_RADIUS_FLOOR = 1;

/** マスをコロニーゾーンにする / 外す。変わったマスの数 */
export function setHomeTiles(w: World, tiles: Iterable<number>, on: boolean): number {
  let n = 0;
  const v = on ? 1 : 0;
  for (const i of tiles) {
    if (i < 0 || i >= w.homeArea.length || w.homeArea[i] === v) continue;
    w.homeArea[i] = v;
    n++;
  }
  if (n) {
    w.homeVersion++;
    w.version++;
  }
  return n;
}

/** 長方形（x,y から fw×fh）のまわり r マスをコロニーゾーンにする */
export function expandHomeRect(w: World, x: number, y: number, fw: number, fh: number, r: number): number {
  const tiles: number[] = [];
  for (let ty = y - r; ty < y + fh + r; ty++)
    for (let tx = x - r; tx < x + fw + r; tx++) if (w.inBounds(tx, ty)) tiles.push(w.idx(tx, ty));
  return setHomeTiles(w, tiles, true);
}

/** 建物（設計図）を置いたときの自動拡張 */
export function expandHomeForThing(w: World, def: string, x: number, y: number, rot = 0): number {
  const d = THING_BY_KEY[def];
  if (!d || d.category === 'plant' || d.category === 'crop') return 0;
  const [fw, fh] = footprint(def, rot);
  return expandHomeRect(w, x, y, fw, fh, d.layer === 'floor' ? HOME_RADIUS_FLOOR : HOME_RADIUS);
}

/** v29以前のセーブ: 今ある建物（設計図を含む）とゾーンからコロニーゾーンを作る */
export function buildInitialHome(w: World): void {
  for (const th of w.things.values()) {
    if (th.bp?.onWall) continue;
    expandHomeForThing(w, th.def, th.x, th.y, th.rot ?? 0);
  }
  for (const z of w.zones.values()) setHomeTiles(w, z.tiles, true);
}
