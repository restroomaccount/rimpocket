import { Rng } from '../core/rng';
import { GIVEN_NAMES, SPECIES } from '../data/species';
import { tickColonist, type Colonist } from './colonist';
import { GridMap, decodeTiles, encodeTiles, generateMap } from './map';
import { TICKS_PER_HOUR } from '../core/time';

export const SAVE_VERSION = 1;

export interface SaveData {
  version: number;
  savedAt: number;
  seed: number;
  tick: number;
  rngState: number;
  map: { width: number; height: number; tiles: string };
  colonists: Colonist[];
  nextId: number;
}

/** ゲーム状態（描画に依存しない純粋データ） */
export class World {
  tick = 6 * TICKS_PER_HOUR; // 1日目 6:00 開始
  colonists: Colonist[] = [];
  nextId = 1;

  constructor(public seed: number, public map: GridMap, public rng: Rng) {}

  static create(seed: number): World {
    const w = new World(seed, generateMap(seed), new Rng(seed ^ 0x9e3779b9));
    const cx = Math.floor(w.map.width / 2), cy = Math.floor(w.map.height / 2);
    const names = [...GIVEN_NAMES];
    for (let i = 0; i < 3; i++) {
      const [x, y] = w.findPassableNear(cx, cy);
      const name = names.splice(w.rng.int(names.length), 1)[0];
      w.colonists.push({
        id: w.nextId++, name, species: SPECIES[i % SPECIES.length].key,
        x, y, fromX: x, fromY: y, moveProgress: 1, idleTicks: 0,
      });
    }
    return w;
  }

  findPassableNear(cx: number, cy: number): [number, number] {
    for (let r = 0; r < 50; r++) {
      for (let i = 0; i < 20; i++) {
        const x = cx + this.rng.int(r * 2 + 1) - r, y = cy + this.rng.int(r * 2 + 1) - r;
        if (this.map.passable(x, y)) return [x, y];
      }
    }
    return [cx, cy];
  }

  step(): void {
    this.tick++;
    for (const c of this.colonists) tickColonist(c, this);
  }

  colonistAt(x: number, y: number): Colonist | undefined {
    return this.colonists.find((c) => c.x === x && c.y === y);
  }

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
    };
  }

  static deserialize(raw: unknown): World {
    const d = migrate(raw);
    const map = new GridMap(d.map.width, d.map.height, decodeTiles(d.map.tiles));
    const w = new World(d.seed, map, new Rng(d.rngState));
    w.tick = d.tick;
    w.colonists = d.colonists;
    w.nextId = d.nextId;
    return w;
  }
}

/** 古いセーブを現行形式へ変換する。バージョンを上げたらここに追記 */
function migrate(raw: unknown): SaveData {
  const d = raw as SaveData;
  if (!d || typeof d !== 'object' || typeof d.version !== 'number') throw new Error('セーブデータの形式が不正です');
  if (d.version > SAVE_VERSION) throw new Error('新しいバージョンのセーブデータです');
  return d;
}
