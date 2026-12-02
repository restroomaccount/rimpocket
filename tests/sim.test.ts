import { describe, expect, it } from 'vitest';
import { toCalendar, TICKS_PER_DAY, TICKS_PER_HOUR, darkness } from '../src/core/time';
import { generateMap } from '../src/sim/map';
import { World } from '../src/sim/world';
import { findPath } from '../src/sim/pathfind';

const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};

describe('time', () => {
  it('1日 = 60000tick, 1時間 = 2500tick', () => {
    expect(TICKS_PER_DAY).toBe(60000);
    const c = toCalendar(TICKS_PER_DAY * 16 + TICKS_PER_HOUR * 13.5);
    expect(c).toMatchObject({ year: 1, season: 1, day: 2, hour: 13, minute: 30 });
  });
  it('昼は明るく夜は暗い', () => {
    expect(darkness(0.5)).toBe(0);
    expect(darkness(0)).toBe(1);
  });
});

describe('pathfind', () => {
  it('壁を回り込む', () => {
    const W = 5, H = 5;
    const wall = new Set([2, 7, 12, 17]); // x=2 の縦壁（y=4 だけ空き）
    const g = { width: W, height: H, cost: (i: number) => (wall.has(i) ? 0 : 1) };
    const p = findPath(g, 0, 4, false)!;
    expect(p).not.toBeNull();
    expect(p[p.length - 1]).toBe(4);
    expect(p.some((i) => wall.has(i))).toBe(false);
  });
  it('到達不能なら null', () => {
    const g = { width: 3, height: 1, cost: (i: number) => (i === 1 ? 0 : 1) };
    expect(findPath(g, 0, 2, false)).toBeNull();
  });
});

describe('world', () => {
  it('同じシードなら同じマップ', () => {
    expect(generateMap(42).tiles).toEqual(generateMap(42).tiles);
  });

  it('セーブ→ロードで同じ状態から同じように進む（仕事中でも）', () => {
    const a = World.create(123);
    const [cx, cy] = [a.colonists[0].x, a.colonists[0].y];
    for (let x = -3; x <= 3; x++) a.placeBlueprint('wall', cx + x, cy - 4);
    run(a, 3000);
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    run(a, 4000);
    run(b, 4000);
    expect(b.colonists).toEqual(a.colonists);
    expect(b.serialize().things).toEqual(a.serialize().things);
  });

  it('壁の設計図が資材運搬→建設で完成する', () => {
    const w = World.create(5);
    const c = w.colonists[0];
    let placed = 0;
    for (let x = -2; x <= 2; x++) placed += +w.placeBlueprint('wall', c.x + x, c.y + 3);
    expect(placed).toBeGreaterThan(0);
    const woodBefore = w.countItem('wood');
    run(w, TICKS_PER_DAY / 2);
    const walls = [...w.things.values()].filter((t) => t.def === 'wall');
    expect(walls.length).toBe(placed);
    expect(walls.every((t) => !t.bp)).toBe(true);
    expect(w.countItem('wood')).toBe(woodBefore - placed * 5);
  });

  it('伐採指定すると木材が増える・備蓄所へ運ばれる', () => {
    const w = World.create(9);
    const trees = [...w.things.values()].filter((t) => t.def === 'tree').slice(0, 400);
    const c = w.colonists[0];
    trees.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    for (const t of trees.slice(0, 3)) w.designate('cut', t.x, t.y);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) w.setStockpile(c.x + x, c.y + y, true);
    const before = w.countItem('wood');
    run(w, TICKS_PER_DAY / 2);
    expect(w.countItem('wood')).toBeGreaterThan(before);
    const inZone = [...w.items.entries()].filter(([i, s]) => w.stockpile[i] && s.def === 'wood');
    expect(inZone.length).toBeGreaterThan(0);
  });

  it('5日間放置しても住人は食事と睡眠をとって元気', () => {
    const w = World.create(77);
    let minFood = 1;
    for (let d = 0; d < 5 * 24; d++) {
      run(w, TICKS_PER_HOUR);
      for (const c of w.colonists) minFood = Math.min(minFood, c.needs.food);
    }
    expect(minFood).toBeGreaterThan(0.05);
    for (const c of w.colonists) {
      expect(c.needs.rest).toBeGreaterThan(0.1);
      expect(w.walkable(w.idx(c.x, c.y))).toBe(true);
    }
  });

  it('寝室テンプレートが配置できる', () => {
    const w = World.create(11);
    const c = w.colonists[0];
    expect(w.placeTemplate('bedroom', c.x, c.y + 6)).toBeGreaterThan(5);
  });
});

describe('備蓄表示', () => {
  it('備蓄所ゾーン上のアイテムだけ数える', () => {
    const w = World.create(3);
    w.items.clear();
    w.addItemAt(w.idx(10, 10), 'wood', 20);
    w.addItemAt(w.idx(11, 10), 'wood', 7);
    w.setStockpile(10, 10, true);
    expect(w.countStored('wood')).toBe(20);
    expect(w.countItem('wood')).toBe(27);
  });
});
