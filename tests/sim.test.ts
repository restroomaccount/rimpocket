import { describe, expect, it } from 'vitest';
import { toCalendar, TICKS_PER_DAY, TICKS_PER_HOUR, darkness } from '../src/core/time';
import { generateMap } from '../src/sim/map';
import { World } from '../src/sim/world';

describe('time', () => {
  it('1日 = 60000tick, 1時間 = 2500tick', () => {
    expect(TICKS_PER_DAY).toBe(60000);
    const c = toCalendar(TICKS_PER_DAY * 16 + TICKS_PER_HOUR * 13.5);
    expect(c).toMatchObject({ year: 1, season: 1, day: 2, hour: 13, minute: 30 });
  });
  it('年をまたぐ', () => {
    expect(toCalendar(TICKS_PER_DAY * 60).year).toBe(2);
  });
  it('昼は明るく夜は暗い', () => {
    expect(darkness(0.5)).toBe(0);
    expect(darkness(0)).toBe(1);
  });
});

describe('world', () => {
  it('同じシードなら同じマップ', () => {
    expect(generateMap(42).tiles).toEqual(generateMap(42).tiles);
    expect(generateMap(42).tiles).not.toEqual(generateMap(43).tiles);
  });
  it('セーブ→ロードで同じ状態から同じように進む', () => {
    const a = World.create(123);
    for (let i = 0; i < 500; i++) a.step();
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    for (let i = 0; i < 2000; i++) (a.step(), b.step());
    expect(b.tick).toBe(a.tick);
    expect(b.colonists).toEqual(a.colonists);
    expect(b.map.tiles).toEqual(a.map.tiles);
  });
  it('住人は通行可能マスにいる', () => {
    const w = World.create(7);
    for (let i = 0; i < 5000; i++) w.step();
    for (const c of w.colonists) expect(w.map.passable(c.x, c.y)).toBe(true);
  });
});
