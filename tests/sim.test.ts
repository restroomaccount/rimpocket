import { addBill, allowOf, billsFromTargets } from '../src/sim/bills';
import { describe, expect, it } from 'vitest';
import { toCalendar, TICKS_PER_DAY, TICKS_PER_HOUR, darkness } from '../src/core/time';
import { generateMap } from '../src/sim/map';
import { World, migrateStuff, OLD_GEAR_DEFS } from '../src/sim/world';
import { baseBeauty, maxHp as stuffMaxHp, thingPassCost, thingWork } from '../src/data/things';
import { ITEMS, ITEM_BY_KEY, STORE_CATEGORIES, corpseStage, storeCat } from '../src/data/items';
import { spawnHerd } from '../src/sim/animals';
import { BED_HEAL, activityLabel, activeThoughts, observeCorpses, orderPickup, releaseJob, setItemForbid, setThingForbid } from '../src/sim/colonist';
import { invAdd, invDrop, invMass, kitCount } from '../src/sim/inventory';
import { findPath } from '../src/sim/pathfind';
import { lyingBedId, needsBedRest, assignBed, findBed, findFood, findJoy, findStoreHaul, storePlanner, ownedBed, productCount } from '../src/sim/jobs';
import { bedHead, buildCat, THING_BY_KEY } from '../src/data/things';
import { armMult, bleedRate, eyeMult, hpPct, legMult, pain } from '../src/sim/health';
import type { Aim, Colonist, Thing } from '../src/sim/types';
import { aimed, COMBAT_CD_MULT } from '../src/sim/combat';
import { orderMove } from '../src/sim/colonist';

/** 特性を外す（特性の効果で数値が変わらないように確かめたいとき） */
const noTraits = (w: World) => {
  for (const c of w.colonists) c.traits = [];
  return w;
};
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
/** 切り傷を何か所か負わせてダウンさせる（致命傷にはならない量） */
const woundDown = (w: World, c: Colonist) => {
  w.hurtColonist(c, 20, 'cut', 'lleg');
  w.hurtColonist(c, 20, 'cut', 'rleg');
  w.hurtColonist(c, 20, 'cut', 'larm');
  w.hurtColonist(c, 18, 'cut', 'torso');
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
    const inZone = [...w.items.entries()].filter(([i, s]) => w.isStockpile(i) && s.def === 'wood');
    expect(inZone.length).toBeGreaterThan(0);
  });

  it('5日間放置しても住人は食事と睡眠をとって元気', () => {
    const w = World.create(77);
    w.nextThreatAt = Infinity; // 食事と睡眠だけを見る（襲撃で倒れると食べられない）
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

/** 住人の近くの畑にできるマスを n 個探す */
function fertileNear(w: World, n: number): [number, number][] {
  const c = w.colonists[0];
  const out: [number, number][] = [];
  for (let r = 2; r < 20 && out.length < n; r++)
    for (let dy = -r; dy <= r && out.length < n; dy++)
      for (let dx = -r; dx <= r && out.length < n; dx++) {
        const x = c.x + dx, y = c.y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (w.canFarm(x, y) && !w.mainAt(w.idx(x, y)) && !w.items.has(w.idx(x, y))) out.push([x, y]);
      }
  return out;
}

/** エーテル設備のそばに燃料の入った魔力炉を置く（設備から2〜5マス。テスト用）。魔力炉を返す */
function powerNear(w: World, th: { x: number; y: number }, fuel = 200): Thing {
  for (let r = 2; r <= 5; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || dx * dx + dy * dy > 25) continue;
        const x = th.x + dx, y = th.y + dy;
        if (!w.inBounds(x, y) || w.placeProblem('manareactor', x, y, 0, -1) || w.items.has(w.idx(x, y)) || w.roomAt(w.idx(x, y))) continue;
        if (w.colonists.some((c) => c.x === x && c.y === y)) continue;
        const re = w.addThing('manareactor', x, y, { fuel });
        w.rebuildActiveMagic();
        return re;
      }
  throw new Error('魔力炉を置く場所がない');
}

describe('M3a 農業・料理', () => {
  it('畑は元手なしで種まき→成長→収穫できる', () => {
    const w = World.create(21);
    const tiles = fertileNear(w, 6);
    const ids = tiles.map(([x, y]) => w.idx(x, y));
    expect(w.paintZone('farm', ids)).toBe(tiles.length);
    w.setZoneCrop(w.zoneAt(ids[0])!, 'rice'); // 米は4日（肥沃度1.0）
    run(w, TICKS_PER_DAY * 5.5);
    expect(w.countItem('rice')).toBeGreaterThan(0);
  });

  it('調理台で料理の目標数まで料理を作り、品質がつくこともある', () => {
    const w = World.create(33);
    const c = w.colonists[0];
    const [sx, sy] = fertileNear(w, 1)[0];
    w.addThing('stove', sx, sy);
    w.dropItem(c.x, c.y, 'potato', 60);
    addBill(w, 'soup', 'until', 6);
    for (const col of w.colonists) col.skills.cooking.level = 15;
    run(w, TICKS_PER_DAY / 2);
    const eaten = w.colonists.some((col) => col.thoughts.some((t) => t.key === 'meal'));
    expect(w.countItem('soup') + (eaten ? 1 : 0)).toBeGreaterThanOrEqual(5); // 持ち歩いている分も含む
    expect(w.countOnMap('soup')).toBeLessThanOrEqual(6);
  });

  it('目標数∞（-1）は材料がある限り作り続け、数のある目標が優先される', () => {
    const w = World.create(33);
    const c = w.colonists[0];
    const [sx, sy] = fertileNear(w, 1)[0];
    w.addThing('stove', sx, sy);
    w.dropItem(c.x, c.y, 'potato', 200);
    w.dropItem(c.x + 1, c.y, 'flour', 10);
    addBill(w, 'soup', 'forever');
    addBill(w, 'bread', 'until', 1);
    for (const col of w.colonists) col.skills.cooking.level = 15;
    run(w, TICKS_PER_DAY / 2);
    expect(w.countItem('bread')).toBeGreaterThanOrEqual(1);
    expect(w.countItem('soup')).toBeGreaterThan(8); // 数の上限なく作る
  });

  it('料理は生の食材より優先して食べられ、気分が上がる', () => {
    const w = World.create(44);
    const c = w.colonists[0];
    w.items.clear();
    w.dropItem(c.x + 1, c.y, 'potato', 20);
    w.dropItem(c.x + 6, c.y, 'nikujaga', 3, 2);
    c.needs.food = 0.2;
    run(w, 1500);
    const meal = c.thoughts.find((t) => t.key === 'meal');
    expect(meal?.mood).toBeCloseTo(0.12); // 料理に品質はない（品質を付けて置いても外れる）
    expect(meal?.label).toBe('肉じゃがを食べた');
  });
});

import { outdoorTemp } from '../src/sim/climate';
import { spawnStray } from '../src/sim/animals';

/** 壁で囲まれた所にすべて屋根を張る（部屋＝屋内にする） */
function roofEnclosed(w: World) {
  for (let i = 0; i < w.roof.length; i++) if (w.enclosedAt(i) && !w.roof[i]) w.roof[i] = 1;
  w.roofVersion++;
}

/** (cx,cy) を中心に完成済みの壁で囲った部屋を作る（内寸 size×size。屋根も張る） */
function buildRoom(w: World, cx: number, cy: number, size = 3) {
  const h = Math.floor(size / 2) + 1;
  for (let y = cy - h; y <= cy + h; y++)
    for (let x = cx - h; x <= cx + h; x++) {
      const i = w.idx(x, y);
      const m = w.mainAt(i);
      if (m) w.removeThing(m.id);
      w.map.tiles[i] = 3; // 草地にならす
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === h) w.addThing('wall', x, y);
    }
  w.structureVersion++;
  roofEnclosed(w);
}

describe('M3b 気温・部屋・魔法設備', () => {
  it('夏は冬より暑い', () => {
    const summer = outdoorTemp(TICKS_PER_DAY * 18 + TICKS_PER_HOUR * 14);
    const winter = outdoorTemp(TICKS_PER_DAY * 48 + TICKS_PER_HOUR * 14);
    expect(summer).toBeGreaterThan(25);
    expect(winter).toBeLessThan(5);
  });

  it('壁で囲むと部屋になり、温調の魔晶で冬でも暖かい', () => {
    const w = World.create(8);
    w.tick = TICKS_PER_DAY * 48; // 冬
    const [cx, cy] = [20, 20];
    buildRoom(w, cx, cy, 3);
    expect(w.roomAt(w.idx(cx, cy))).not.toBe(0);
    expect(w.roomAt(w.idx(cx + 5, cy))).toBe(0);
    const dev = w.addThing('climate', cx, cy);
    const re = powerNear(w, dev);
    for (let i = 0; i < 4000; i++) w.step();
    expect(w.tempAt(w.idx(cx + 1, cy))).toBeGreaterThan(18);
    expect(w.tempAt(w.idx(cx + 5, cy))).toBeLessThan(10);
    expect(re.fuel!).toBeLessThan(200);
  });

  it('液化マナが減った魔力炉に住人が補充する', () => {
    const w = World.create(12);
    const c = w.colonists[0];
    const [x, y] = fertileNear(w, 1)[0];
    const re = w.addThing('manareactor', x, y, { fuel: 0 });
    w.dropItem(c.x, c.y, 'liquidmana', 300);
    run(w, TICKS_PER_DAY / 4);
    expect(re.fuel!).toBeGreaterThan(100);
  });
});

describe('M3b 研究', () => {
  it('研究机で研究が進み、完了すると建てられるものが増える', () => {
    const w = World.create(14);
    const [x, y] = fertileNear(w, 1)[0];
    w.addThing('researchbench', x, y);
    expect(w.canBuild('lamp')).toBe(false);
    w.research.current = 'manastone';
    run(w, TICKS_PER_DAY * 1.5); // 春のはじめは日が短く、暗い間は少し遅い
    expect(w.isResearched('manastone')).toBe(true);
    expect(w.canBuild('lamp')).toBe(true);
    expect(w.canResearch('climate')).toBe(true);
  });
});

describe('魔石作業台', () => {
  it('研究「魔石利用」で4種類が解放され、魔石があるときだけ作業が速い', () => {
    expect(RES.manause.requires).toEqual(['manastone', 'smithing']);
    expect(RES.manause.cost).toBe(1500);
    for (const [k, base] of [['manastove', 'stove'], ['manacraft', 'craftbench'], ['manaresearch', 'researchbench'], ['manasew', 'sewbench']]) {
      const d = THING_BY_KEY[k];
      expect(d.research).toBe('manause');
      expect(d.upgradeOf).toBe(base);
      expect(d.workbench).toBe(THING_BY_KEY[base].workbench);
      expect(!!d.researchBench).toBe(!!THING_BY_KEY[base].researchBench);
      expect(d.benchSpeed!).toBeGreaterThanOrEqual(1.5);
      expect(d.benchSpeed!).toBeLessThanOrEqual(2);
      expect(buildCat(d)).toBe('production');
    }
    const w = World.create(14);
    const [x, y] = fertileNear(w, 1)[0];
    const b = w.addThing('manastove', x, y);
    w.colonists.length = 0;
    expect(w.benchEnergy(b)).toBe(1); // エーテルなし: ふつうの速さ
    const re = powerNear(w, b);
    run(w, TICKS_PER_DAY / 2);
    expect(re.fuel!).toBeGreaterThan(199.9); // 置いているだけではほとんど減らない
    expect(w.benchEnergy(b)).toBe(1.5);
    run(w, 600);
    expect(re.fuel).toBeLessThan(200); // 作業していると減る
  });

  it('魔石研究机は魔石があると研究が2倍の速さで進む', () => {
    const pts = (def: string, fuel: number) => {
      const w = World.create(14);
      const [x, y] = fertileNear(w, 1)[0];
      const t = w.addThing(def, x, y);
      const re = fuel ? powerNear(w, t, fuel) : undefined;
      w.research.current = 'cooling';
      run(w, TICKS_PER_DAY / 4);
      return [w.research.progress.cooling ?? 0, re?.fuel ?? 0];
    };
    const [base] = pts('researchbench', 0);
    const [plain] = pts('manaresearch', 0);
    const [fast, left] = pts('manaresearch', 200);
    expect(base).toBeGreaterThan(0);
    expect(plain).toBeCloseTo(base, 0);
    expect(fast).toBeGreaterThan(base * 1.8);
    expect(left).toBeLessThan(200);
  });
});

describe('M3b 家畜', () => {
  it('野良家畜は手なずけ指定で仲間になり、ぴよ鳥は卵を産む', () => {
    const w = World.create(16);
    w.research.done.push('husbandry');
    const a = spawnStray(w, 'piyo')!;
    expect(a).toBeTruthy();
    a.tameWanted = true;
    for (const c of w.colonists) c.priorities.animals = 1;
    run(w, TICKS_PER_DAY);
    expect(a.tame).toBe(true);
    expect(a.name).not.toBe('');
    // 放牧地を用意（家畜は放牧地の草で食事）
    const [hx, hy] = w.home();
    const pt: number[] = [];
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (w.inBounds(hx + x, hy + y)) pt.push(w.idx(hx + x, hy + y));
    w.paintZone('pasture', pt);
    a.food = 1;
    const before = w.countItem('egg');
    run(w, TICKS_PER_DAY + 100);
    expect(w.countItem('egg') + w.colonists.length * 0).toBeGreaterThan(before);
  });

  it('手なずけなかった野良は去っていく', () => {
    const w = World.create(18);
    const a = spawnStray(w, 'moongoat')!;
    run(w, TICKS_PER_DAY * 2.5);
    expect(w.animals).not.toContain(a); // 新しく来た分は数えない
  });

  it('家畜を含めてセーブ→ロードしても同じように進む', () => {
    const a = World.create(19);
    a.research.done.push('husbandry');
    const an = spawnStray(a, 'cloudsheep')!;
    an.tameWanted = true;
    run(a, 3000);
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    run(a, 5000);
    run(b, 5000);
    expect(b.animals).toEqual(a.animals);
    expect(b.colonists).toEqual(a.colonists);
  });
});

describe('家畜の餌', () => {
  function tamed(w: World, key = 'moongoat') {
    const a = spawnStray(w, key)!;
    a.tame = true;
    a.name = 'テスト';
    a.food = 0.6;
    a.path = [];
    const [hx, hy] = w.home();
    a.x = a.fromX = hx + 2;
    a.y = a.fromY = hy + 2;
    return a;
  }

  it('放牧地も餌箱もないと、おなかがすいて産物が止まる', () => {
    const w = World.create(30);
    const a = tamed(w);
    run(w, TICKS_PER_DAY);
    expect(a.food).toBeLessThan(0.3);
    const p = a.produce;
    run(w, TICKS_PER_DAY / 4);
    expect(a.produce).toBe(p);
  });

  it('住人が餌箱に食材を補充し、家畜はそこで食べる', () => {
    const w = World.create(31);
    w.research.done.push('husbandry');
    const a = tamed(w);
    const [x, y] = fertileNear(w, 1)[0];
    const trough = w.addThing('trough', x, y);
    trough.feed = 0;
    const c = w.colonists[0];
    w.dropItem(c.x, c.y, 'wheat', 60);
    run(w, TICKS_PER_DAY * 2);
    expect(a.food).toBeGreaterThan(0.3);
    expect(trough.feed! + 0).toBeGreaterThan(0);
  });

  it('冬の放牧は春より回復が少ない', async () => {
    const { grazeRate } = await import('../src/sim/animals');
    const w = World.create(32);
    const spring = grazeRate(w);
    w.tick = TICKS_PER_DAY * 50;
    expect(grazeRate(w)).toBeLessThan(spring / 5);
  });
});

import { spawnRaid } from '../src/sim/enemies';
import { orderEquip, setDrafted, unequip } from '../src/sim/colonist';
import { statsOf } from '../src/sim/combat';

describe('M4a 戦闘・ダウン・捕縛', () => {
  it('襲撃が来ると交戦し、いずれ決着する', () => {
    const w = World.create(11);
    w.tick = TICKS_PER_DAY * 2;
    expect(spawnRaid(w, 'monsters', 2)).toBe(2);
    expect(w.activeRaid()).toBe(2);
    const foes = [...w.enemies];
    for (const e of foes) e.rest = 1; // 途中で眠り込まないように
    for (const c of w.colonists) c.hostile = 'fight'; // 逃げ回って追いかけっこにならないように
    run(w, TICKS_PER_DAY / 2);
    const fought = foes.some((e) => hpPct(e.health) < 100) || w.colonists.some((c) => c.needs.hp < 100);
    expect(fought).toBe(true);
    run(w, TICKS_PER_DAY);
    expect(w.activeRaid()).toBe(0);
  });

  it('放置したダウン中の敵は起き上がって逃げ去る', () => {
    const w = World.create(12);
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    w.downEnemy(e);
    e.bleedAt = w.tick + TICKS_PER_DAY * 5; // 出血死はさせない
    expect(e.state).toBe('downed');
    run(w, TICKS_PER_DAY * 0.6 + 10);
    expect(e.state === 'flee' || e.gone || !w.enemies.includes(e)).toBe(true);
  });

  it('捕縛指定した敵は捕虜用ベッドに運ばれる', () => {
    const w = World.create(13);
    const c = w.colonists[0];
    const bed = w.addThing('bed', c.x + 1, c.y, { prisoner: true });
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    w.downEnemy(e);
    e.x = c.x + 4; e.y = c.y; e.fromX = e.x; e.fromY = e.y;
    e.bleedAt = w.tick + TICKS_PER_DAY * 5;
    e.recoverAt = w.tick + TICKS_PER_DAY * 5;
    e.captureWanted = true;
    for (const k of w.colonists) k.priorities.warden = 1;
    run(w, 6000);
    expect(e.state).toBe('prisoner');
    expect(e.bedId).toBe(bed.id);
  });

  it('ダウンした住人は手当てされれば助かり、放置すると力尽きる', () => {
    const a = noTraits(World.create(14));
    const v = a.colonists[0];
    for (const k of a.colonists) k.priorities.doctor = 1;
    woundDown(a, v);
    expect(v.downed).toBe(true);
    run(a, 8000);
    expect(v.tended).toBe(true);
    expect(a.colonists).toContain(v);

    const b = noTraits(World.create(14));
    for (const k of b.colonists) k.priorities.doctor = 0;
    const u = b.colonists[0];
    woundDown(b, u);
    run(b, TICKS_PER_DAY + 100);
    expect(b.colonists).not.toContain(u);
  });

  it('命令モードで移動し、装備を拾って持ち替える', () => {
    const w = World.create(15);
    const c = w.colonists[0];
    setDrafted(c, w, true);
    expect(c.drafted).toBe(true);
    setDrafted(c, w, false);
    w.dropItem(c.x + 2, c.y, 'longbow', 1, 2);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'longbow')![0];
    orderEquip(c, w, i);
    run(w, 1500);
    expect(c.gear.weapon?.def).toBe('longbow');
    expect(statsOf(c).range).toBeGreaterThan(5);
  });

  it('襲撃中でもセーブ→ロードで同じように進む', () => {
    const a = World.create(16);
    spawnRaid(a, 'bandits', 3);
    run(a, 2000);
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    run(a, 3000);
    run(b, 3000);
    expect(b.colonists).toEqual(a.colonists);
    expect(b.serialize().enemies).toEqual(a.serialize().enemies);
  });
});

import { compat, opinion } from '../src/sim/social';
import { spawnTrader, buy, sell, silverAvailable, tradeStock, traderSilver, caravanHolders } from '../src/sim/visitors';
import { fireRandomEvent, resolveChoice } from '../src/sim/events';

describe('M4b 人間関係・イベント・外交・勧誘', () => {
  it('相性は乱数を使わず決まり、一緒に暮らすと好感度が動く', () => {
    const w = World.create(21);
    const [a, b] = w.colonists;
    const st = w.rng.state;
    expect(compat(a, b)).toBe(compat(b, a));
    expect(w.rng.state).toBe(st);
    w.nextThreatAt = Infinity;
    run(w, TICKS_PER_DAY * 3);
    const total = w.colonists.reduce((s, c) => s + Object.values(c.rel).reduce((x, v) => x + Math.abs(v), 0), 0);
    expect(total).toBeGreaterThan(0);
    expect(opinion(a, b)).toBeGreaterThanOrEqual(-100);
  });

  it('行商人が来て、買う・売るができ、そのうち帰る', () => {
    const w = World.create(22);
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    const c = w.colonists[0];
    // 備蓄所を作って木材を置く
    w.paintZone('stockpile', [0, 1, 2].map((dx) => w.idx(c.x + dx, c.y + 6)));
    w.addItemAt(w.idx(c.x, c.y + 6), 'wood', 50);
    const v = spawnTrader(w, 'guild')!;
    expect(v).toBeTruthy();
    run(w, TICKS_PER_DAY * 0.4);
    expect(v.state).toBe('stay');
    const before = silverAvailable(w);
    const st = tradeStock(w, v).find((s) => s.def === 'wood' || s.def === 'stone');
    if (st) {
      expect(buy(w, v, st.def, 0, 5)).toBeNull();
      expect(silverAvailable(w)).toBeLessThan(before);
    }
    const stored = w.countStored('wood');
    expect(sell(w, v, 'wood', 0, 20)).toBeNull();
    expect(w.countStored('wood')).toBe(stored - 20);
    run(w, TICKS_PER_DAY * 1.5);
    expect(w.visitors.length).toBe(0);
  });

  it('旅人を迎え入れると住人が増える／頼みを断ると友好度が下がる', () => {
    const w = World.create(23);
    const n = w.colonists.length;
    fireRandomEvent(w, 'wanderer');
    const p = w.pendingEvents[0];
    expect(p.kind).toBe('wanderer');
    resolveChoice(w, p.id, true);
    expect(w.colonists.length).toBe(n + 1);
    fireRandomEvent(w, 'request');
    const r = w.pendingEvents[0];
    const g = w.goodwill(r.faction!);
    resolveChoice(w, r.id, false);
    expect(w.goodwill(r.faction!)).toBe(g - 3);
  });

  it('捕虜は看守の勧誘で仲間になり、解放すると友好度が上がる', () => {
    const w = World.create(24);
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    const c = w.colonists[0];
    for (const k of w.colonists) {
      k.priorities.warden = 1;
      k.skills.social.level = 10;
    }
    const bed = w.addThing('bed', c.x + 1, c.y, { prisoner: true });
    const bed2 = w.addThing('bed', c.x + 2, c.y, { prisoner: true });
    spawnRaid(w, 'bandits', 2);
    const [e, f] = w.enemies;
    for (const [x, b] of [[e, bed], [f, bed2]] as const) {
      x.state = 'prisoner';
      x.x = x.fromX = b.x;
      x.y = x.fromY = b.y;
      x.bedId = b.id;
      x.tended = true;
      x.food = 0.8;
      x.resistance = 8;
      x.nextChatAt = 0;
    }
    f.pmode = 'release';
    const g = w.goodwill('kurozume');
    const n = w.colonists.length;
    run(w, TICKS_PER_DAY * 2);
    expect(w.goodwill('kurozume')).toBe(g + 15);
    expect(w.colonists.length).toBe(n + 1);
    expect(w.colonists.some((k) => k.name === e.name)).toBe(true);
  });

  it('M4bの状態込みでセーブ→ロードしても同じように進む', () => {
    const a = World.create(25);
    spawnTrader(a, 'tsukimi');
    fireRandomEvent(a, 'weather');
    run(a, 3000);
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    run(a, 6000);
    run(b, 6000);
    expect(b.colonists).toEqual(a.colonists);
    expect(b.serialize().visitors).toEqual(a.serialize().visitors);
    expect(b.weather).toEqual(a.weather);
  });
});

import { BIOMES } from '../src/data/biomes';
import { growthTempFactor } from '../src/sim/world';

describe('M5 バイオーム', () => {
  it('どのバイオームでも開始地点のまわりは歩けて、住人と資材がそろう', () => {
    for (const b of BIOMES) {
      const w = World.create(31, b.key);
      expect(w.biome).toBe(b.key);
      const [cx, cy] = [w.width >> 1, w.height >> 1];
      let ok = 0;
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) ok += +w.walkable(w.idx(cx + x, cy + y));
      expect(ok).toBeGreaterThan(60);
      expect(w.colonists.length).toBe(3);
      // 開始地点からマップの端まで出られる（行商人や襲撃が来られる）
      expect(w.nearestEdge(cx, cy)).not.toBeNull();
    }
  });

  it('雪原は冬が寒く、砂漠は暑い。0℃以下では作物が育たない', () => {
    const tundra = World.create(32, 'tundra');
    const desert = World.create(32, 'desert');
    const temperate = World.create(32, 'temperate');
    for (const w of [tundra, desert, temperate]) w.tick = TICKS_PER_DAY * 52 + TICKS_PER_HOUR * 14;
    expect(tundra.outdoor()).toBeLessThan(-5);
    expect(desert.outdoor()).toBeGreaterThan(15);
    expect(tundra.outdoor()).toBeLessThan(temperate.outdoor());
    expect(growthTempFactor(-3)).toBe(0);
    expect(growthTempFactor(20)).toBe(1);
  });

  it('バイオームはセーブに残る', () => {
    const a = World.create(33, 'highland');
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    expect(b.biome).toBe('highland');
    expect(b.map.tiles).toEqual(a.map.tiles);
  });
});

import { raidCandidates } from '../src/data/enemies';
import { tickEnemy } from '../src/sim/enemies';
import { ROCKY, TERRAIN_BY_KEY, TERRAINS as TERRAIN_DEFS, fallenOre } from '../src/data/terrain';

describe('M6 中盤の備え', () => {
  const awayFromColony = (w: World) => {
    const [hx, hy] = w.home();
    for (let r = 25; r < 45; r++) for (let dx = -r; dx <= r; dx++) {
      const x = hx + dx, y = hy + r;
      if (w.inBounds(x, y) && w.inBounds(x + 1, y) && w.walkable(w.idx(x, y)) && w.walkable(w.idx(x + 1, y)) && !w.mainAt(w.idx(x + 1, y))) return [x, y] as const;
    }
    throw new Error('no tile');
  };

  it('岩山に鉄の鉱脈ができ、掘ると鉄が出る', () => {
    const w = World.create(1);
    const iron = TERRAIN_BY_KEY.ironvein.id;
    const i = w.map.tiles.indexOf(iron);
    expect(i).toBeGreaterThanOrEqual(0);
    w.mineTile(i);
    expect(w.countItem('iron')).toBeGreaterThanOrEqual(4);
  });

  it('脅威ポイントが大きいと強い襲撃が混ざり、黒爪団の襲撃は敵対中だけ', () => {
    expect(raidCandidates(60, true).map((r) => r.key)).toEqual(['monsters']);
    expect(raidCandidates(300, false).map((r) => r.key)).toEqual(['monsters', 'ogres']);
    expect(raidCandidates(300, true).map((r) => r.key)).toContain('elite');
  });

  it('大鬼は1体で何体分もの枠を使う', () => {
    const w = World.create(41);
    expect(spawnRaid(w, 'ogres', 5)).toBe(3);
    expect(w.enemies.filter((e) => e.def === 'ogre')).toHaveLength(1);
  });

  it('トゲ罠は敵が踏むとダメージを与え、しばらく再装填する', () => {
    const w = World.create(42);
    w.research.done.push('defense');
    spawnRaid(w, 'monsters', 1);
    const e = w.enemies[0];
    const [x, y] = awayFromColony(w);
    e.x = e.fromX = x; e.y = e.fromY = y; e.moveProgress = 1;
    const trap = w.addThing('spiketrap', x + 1, y);
    e.path = [w.idx(x + 1, y)];
    const hp = hpPct(e.health);
    tickEnemy(e, w);
    expect(hpPct(e.health)).toBeLessThan(hp);
    expect(trap.cool).toBeGreaterThan(w.tick);
    // 住人は罠にかからない
    const c = w.colonists[0];
    const chp = c.needs.hp;
    c.x = x + 1; c.y = y;
    run(w, 30);
    expect(c.needs.hp).toBe(chp);
  });

  it('守りの魔晶はエーテルが来ていれば範囲内の敵を撃つ', () => {
    const w = World.create(43);
    spawnRaid(w, 'monsters', 1);
    const e = w.enemies[0];
    const [x, y] = awayFromColony(w);
    e.x = e.fromX = x; e.y = e.fromY = y;
    e.leaveAt = w.tick + TICKS_PER_DAY;
    const g = w.addThing('guard', x + 1, y);
    const re = powerNear(w, g);
    const hp = hpPct(e.health);
    run(w, 1200);
    expect(hpPct(e.health) < hp || e.state !== 'raid').toBe(true);
    expect(re.fuel!).toBeLessThan(200);
  });

  it('薬草軟膏があると手当てで大きく回復する', () => {
    const heal = (salve: boolean) => {
      const w = World.create(44);
      for (const k of w.colonists) k.priorities.doctor = 1;
      const v = w.colonists[0];
      if (salve) w.dropItem(v.x + 2, v.y, 'salve', 2);
      woundDown(w, v);
      run(w, 8000);
      expect(v.tended).toBe(true);
      return { tq: v.health.injuries[0].tq!, left: w.countItem('salve') };
    };
    const a = heal(false), b = heal(true);
    expect(b.left).toBe(1);
    expect(b.tq).toBeGreaterThan(a.tq + 0.2);
  });

  it('古いセーブ（v7）を読むと岩山の一部が鉄の鉱脈になる', () => {
    const w = World.create(1);
    const iron = TERRAIN_BY_KEY.ironvein.id, rock = TERRAIN_BY_KEY.rock.id;
    const d = JSON.parse(JSON.stringify(w.serialize()));
    const old = new World(1, generateMap(1), w.rng);
    old.map.tiles.forEach((t, i) => t === iron && (old.map.tiles[i] = rock));
    d.version = 7;
    d.map.tiles = old.serialize().map.tiles;
    const b = World.deserialize(d);
    expect(Array.from(b.map.tiles)).toEqual(Array.from(w.map.tiles));
  });

  it('罠と守りの魔晶込みでセーブ→ロードしても同じように進む', () => {
    const a = World.create(45);
    const [hx, hy] = a.home();
    a.addThing('spiketrap', hx + 3, hy + 3);
    powerNear(a, a.addThing('guard', hx - 3, hy + 3), 6);
    spawnRaid(a, 'elite', 4);
    run(a, 2000);
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    run(a, 4000);
    run(b, 4000);
    const strip = (w: World) => ({ ...w.serialize(), savedAt: 0 });
    expect(strip(b)).toEqual(strip(a));
  });
});

describe('要望対応（操作まわり）', () => {
  it('種まきを止めた農業ゾーンには種をまかず、セーブ後も設定が残る', () => {
    const w = World.create(51);
    const [hx, hy] = w.home();
    const tiles: number[] = [];
    for (let dx = 2; dx < 6; dx++) for (const dy of [3, 4]) if (w.canFarm(hx + dx, hy + dy) && !w.mainAt(w.idx(hx + dx, hy + dy))) tiles.push(w.idx(hx + dx, hy + dy));
    expect(w.paintZone('farm', tiles)).toBeGreaterThan(1);
    const z = w.zoneAt(tiles[0])!;
    w.setZoneSowing(z, false);
    for (const k of w.colonists) k.priorities.growing = 1;
    run(w, 6000);
    expect(z.tiles.filter((i) => w.mainAt(i))).toHaveLength(0);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const bz = b.zoneAt(tiles[0])!;
    expect(bz.noSow).toBe(true);
    expect(bz.tiles).toEqual(z.tiles);
  });

  it('研究が終わると通知が呼ばれる', () => {
    const w = World.create(52);
    let done = '';
    w.onResearchDone = (k) => (done = k);
    w.research.current = 'manastone';
    w.addResearch(999999);
    expect(done).toBe('manastone');
  });
});

describe('魔石の継続入手', () => {
  it('魔力の泉は毎日液化マナを生み、鉱脈の近くほど多い', () => {
    const w = World.create(61);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 3, hy + 3);
    const well = w.addThing('manawell', x, y);
    const before = w.countItem('liquidmana');
    run(w, TICKS_PER_DAY * 2 + 60);
    expect(w.countItem('liquidmana') - before).toBeGreaterThanOrEqual(40);
    const base = w.springRate(well);
    w.map.set(x + 1, y + 1, TERRAIN_BY_KEY.manavein.id);
    expect(w.springRate(well)).toBeGreaterThan(base);
  });

  it('魔石錬成釜はエーテルが来ていれば5日ごとに魔石30個、隣のアンテナ1本ごとに0.5日早まる', () => {
    const w = World.create(63);
    const [hx, hy] = w.home();
    const x = hx + 4, y = hy + 4;
    for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) {
      w.map.set(x + dx, y + dy, TERRAIN_BY_KEY.grass.id);
      const m = w.mainAt(w.idx(x + dx, y + dy));
      if (m) w.removeThing(m.id);
    }
    const forge = w.addThing('manaforge', x, y);
    expect(w.forgeInterval(forge)).toBe(5);
    w.addThing('manaantenna', x - 1, y);
    w.addThing('manaantenna', x + 2, y + 1);
    w.addThing('manaantenna', x - 1, y - 1); // 斜めは数えない
    expect(w.forgeAntennas(forge)).toBe(2);
    expect(w.forgeInterval(forge)).toBe(4);
    // エーテルなしでは動かない
    w.colonists.length = 0;
    w.nextThreatAt = w.nextEventAt = Infinity; // 襲撃・出来事で魔石が増えないように
    const before = w.countItem('manastone');
    run(w, TICKS_PER_DAY);
    expect(forge.acc ?? 0).toBe(0);
    powerNear(w, forge, 1000);
    run(w, TICKS_PER_DAY * 4 + 600);
    expect(w.countItem('manastone') - before).toBe(30);
    expect(RES.massmana.requires).toContain('manawell');
    expect(THING_BY_KEY.manaforge.research).toBe('massmana');
    expect(THING_BY_KEY.manaantenna.magic).toBeUndefined();
  });

  it('魔物を倒すと魔石を落とす（1回だけ）', () => {
    const w = World.create(62);
    spawnRaid(w, 'ogres', 3);
    const o = w.enemies.find((e) => e.def === 'ogre')!;
    const before = w.countItem('manastone');
    w.downEnemy(o);
    expect(w.countItem('manastone') - before).toBe(5);
    o.state = 'raid';
    w.downEnemy(o);
    expect(w.countItem('manastone') - before).toBe(5);
  });
});

import { sendNegotiator, buyPrice as bp, sellPrice as sp2, endTrade } from '../src/sim/visitors';

describe('交渉役による取引', () => {
  it('交渉役が行商人のところへ行くと取引が始まり、社交が高いほど安く買える', () => {
    const w = World.create(71);
    const v = spawnTrader(w, 'guild')!;
    let ready = 0;
    w.onTradeReady = (id) => (ready = id);
    run(w, TICKS_PER_DAY * 0.4);
    expect(v.state).toBe('stay');
    const [a, b] = w.colonists;
    a.skills.social.level = 0;
    b.skills.social.level = 15;
    sendNegotiator(w, v, a);
    const low = bp(w, v, 'wood');
    sendNegotiator(w, v, b);
    expect(a.job?.kind).not.toBe('trade');
    const high = bp(w, v, 'wood');
    expect(high).toBeLessThan(low);
    expect(sp2(w, v, 'ring')).toBeLessThan(bp(w, v, 'ring'));
    run(w, 3000);
    expect(ready).toBe(v.id);
    expect(v.negotiating).toBe(true);
    expect(Math.max(Math.abs(b.x - v.x), Math.abs(b.y - v.y))).toBeLessThanOrEqual(1);
    endTrade(v);
    run(w, 10);
    expect(b.job?.kind).not.toBe('trade');
  });
});

describe('植物の自然発生', () => {
  it('木や茂みが芽吹いて育ち、若木を切ると木材が少ない', () => {
    const w = World.create(81);
    const count = () => [...w.things.values()].filter((t) => t.mature !== undefined).length;
    run(w, TICKS_PER_DAY);
    expect(count()).toBeGreaterThan(0);
    const sap = [...w.things.values()].find((t) => t.def === 'tree' && t.mature !== undefined)!;
    expect(sap).toBeTruthy();
    // 若木の伐採
    const [x, y] = [sap.x, sap.y];
    sap.mature = 0.5;
    for (const k of w.colonists) k.priorities.plants = 1;
    w.designate('cut', x, y);
    const before = w.countItem('wood');
    run(w, 6000);
    const got = w.countItem('wood') - before;
    expect(got).toBeGreaterThan(0);
    expect(got).toBeLessThan(20);
  });

  it('芽吹いた茂みは育ちきるまで実がならない', () => {
    const w = World.create(82);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 8, hy + 8);
    const b = w.addThing('bush', x, y, { mature: 0, growth: 0 });
    run(w, TICKS_PER_DAY);
    expect(b.growth).toBe(0);
    expect(b.mature!).toBeGreaterThan(0);
  });
});

describe('食べ物の腐敗', () => {
  it('暖かいと腐ってなくなり、0℃以下では傷まない', () => {
    const w = World.create(91);
    w.colonists.length = 0; // 食べられないように
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 5, hy + 5);
    w.dropItem(x, y, 'soup', 5);
    const i = w.idx(x, y);
    w.weather = { kind: 'heat', offset: 20, until: w.tick + TICKS_PER_DAY * 30 } as never;
    expect(w.spoilRate(i)).toBeGreaterThan(0);
    run(w, TICKS_PER_DAY * 2);
    expect(w.items.get(i)?.age ?? 0).toBeGreaterThan(0.3);
    run(w, TICKS_PER_DAY * 4);
    expect(w.countItem('soup')).toBe(0);
    // 凍っていると傷まない
    w.weather = { kind: 'cold', offset: -40, until: w.tick + TICKS_PER_DAY * 30 } as never;
    w.dropItem(x, y, 'soup', 5);
    run(w, TICKS_PER_DAY * 3);
    expect(w.items.get(i)?.age ?? 0).toBe(0);
  });

  it('混ぜて置くと傷み具合は平均になる', () => {
    const w = World.create(92);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 5, hy + 5);
    const i = w.idx(x, y);
    w.addItemAt(i, 'berry', 10, 0, 0.8);
    w.addItemAt(i, 'berry', 10, 0, 0);
    expect(w.items.get(i)!.age).toBeCloseTo(0.4);
    expect(w.takeItem(i, 5)!.age).toBeCloseTo(0.4);
  });
});

describe('娯楽', () => {
  it('娯楽は起きていると減り、娯楽家具で遊ぶと回復する', () => {
    const w = World.create(101);
    const c = w.colonists[0];
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 3, hy + 1);
    w.addThing('bookshelf', x, y);
    for (const k of w.colonists) k.needs.joy = 0.1;
    let usedShelf = false;
    for (let i = 0; i < 6000; i++) {
      w.step();
      if (w.colonists.some((k) => k.job?.kind === 'relax' && k.job.targetId)) usedShelf = true;
    }
    expect(usedShelf).toBe(true);
    expect(Math.max(...w.colonists.map((k) => k.needs.joy))).toBeGreaterThan(0.2);
    // ほうっておくと減る
    const j = c.needs.joy;
    c.job = null;
    c.drafted = true; // 遊びに行かないように
    run(w, 3000);
    expect(c.needs.joy).toBeLessThan(j);
  });
});

describe('部位ごとの体力', () => {
  it('攻撃は部位に怪我を残し、切り傷は出血する。手当てで止まる', () => {
    const w = World.create(111);
    const c = w.colonists[0];
    // 種族の体質（ミャオの耐久−15%）でダメージが変わらないように
    c.species = 'kitsune';
    w.hurtColonist(c, 10, 'cut', 'torso');
    w.hurtColonist(c, 8, 'bruise', 'lleg');
    expect(c.health.injuries.length).toBe(2);
    expect(c.needs.hp).toBeCloseTo(100 - 10 - 8 * 0.8);
    expect(bleedRate(c.health)).toBeGreaterThan(0);
    expect(c.downed).toBe(false);
    expect(legMult(c.health)).toBeLessThan(1);
    // 自分で手当てする
    run(w, 3000);
    expect(c.tended).toBe(true);
    expect(bleedRate(c.health)).toBe(0);
    // しばらくすると治る
    run(w, TICKS_PER_DAY * 2);
    expect(c.health.injuries.length).toBe(0);
    expect(c.needs.hp).toBe(100);
    expect(c.health.blood).toBe(1);
  });

  it('腕を失うと作業と攻撃が落ち、魔導義肢で補える', () => {
    const w = noTraits(World.create(112));
    const c = w.colonists[0];
    const r = w.hurtColonist(c, 40, 'cut', 'rarm');
    expect(r.lost).toBe(true);
    expect(c.health.lost.rarm).toBe('lost');
    const m = armMult(c.health);
    expect(m).toBeLessThan(0.75);
    // 失った部位にはもう当たらない
    for (let k = 0; k < 30; k++) w.hurtColonist(c, 0.01, 'bruise');
    expect(c.health.injuries.every((i) => i.part !== 'rarm' || i.kind === 'cut')).toBe(true);
    const [hx, hy] = w.home();
    w.dropItem(hx + 1, hy, 'prosthetic', 1);
    let ok = false;
    for (let i = 0; i < TICKS_PER_DAY && !ok; i++) {
      w.step();
      ok = c.health.lost.rarm === 'prosthetic';
    }
    expect(ok).toBe(true);
    expect(armMult(c.health)).toBeGreaterThan(m);
    expect(w.countItem('prosthetic')).toBe(0);
  });

  it('目を失うと命中が落ちる', () => {
    const w = World.create(113);
    const c = w.colonists[0];
    w.hurtColonist(c, 20, 'burn', 'eyes');
    expect(c.health.lost.eyes).toBe('lost');
    expect(eyeMult(c.health)).toBeCloseTo(0.4);
  });

  it('打撲では部位はちぎれない', () => {
    const w = World.create(118);
    const c = w.colonists[0];
    w.hurtColonist(c, 25, 'bruise', 'larm');
    w.hurtColonist(c, 25, 'bruise', 'larm');
    expect(c.health.lost.larm).toBeUndefined();
  });

  it('頭に致命傷を負うと死ぬ', () => {
    const w = World.create(114);
    const c = w.colonists[0];
    const r = w.hurtColonist(c, 40, 'bruise', 'head');
    expect(r.fatal).toBe(true);
    expect(w.colonists).not.toContain(c);
  });

  it('ダウンして手当てされると回復して起き上がる', () => {
    const w = World.create(115);
    for (const k of w.colonists) k.priorities.doctor = 1;
    const v = w.colonists[0];
    woundDown(w, v);
    expect(v.downed).toBe(true);
    expect(pain(v.health)).toBeGreaterThanOrEqual(75);
    run(w, TICKS_PER_DAY * 2);
    expect(w.colonists).toContain(v);
    expect(v.downed).toBe(false);
  });

  it('セーブ・ロードで怪我が残り、古いセーブの体力は怪我に変換される', () => {
    const w = World.create(116);
    const c = w.colonists[0];
    w.hurtColonist(c, 30, 'cut', 'larm');
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.colonists[0].health).toEqual(c.health);
    const d = JSON.parse(JSON.stringify(World.create(117).serialize()));
    d.version = 10;
    for (const k of d.colonists) {
      delete k.health;
      k.needs.hp = 40;
    }
    const o = World.deserialize(d);
    expect(o.colonists[0].health.injuries.length).toBeGreaterThan(0);
    expect(o.colonists[0].needs.hp).toBeCloseTo(40);
    expect(o.colonists[0].health.lost).toEqual({});
  });
});

/** 横に2マス空いている場所 */
function openPair(w: World, cx: number, cy: number): [number, number] {
  for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = cx + dx, y = cy + dy;
    if (w.canPlace('table', x, y) && w.canPlace('table', x + 1, y) && w.canPlace('table', x + 2, y)) return [x, y];
  }
  throw new Error('no space');
}

describe('冷蔵・冷凍と食卓', () => {
  it('5℃以下は冷蔵（傷む速さ半分）、0℃以下は冷凍（傷まない）', () => {
    const w = World.create(121);
    const i = w.idx(...w.home());
    const orig = w.tempAt.bind(w);
    for (const [t, r] of [[20, 1], [5, 0.5], [3, 0.5], [0, 0], [-10, 0]]) {
      w.tempAt = () => t;
      expect(w.spoilRate(i)).toBe(r);
    }
    w.tempAt = orig;
  });

  it('冷蔵・冷凍の魔晶で部屋が冷える', () => {
    for (const [def, max] of [['fridge', 5], ['freezer', 0]] as const) {
      const w = World.create(122);
      w.tick = TICKS_PER_DAY * 20; // 夏
      const [cx, cy] = [20, 20];
      buildRoom(w, cx, cy, 3);
      const dev = w.addThing(def, cx, cy);
      powerNear(w, dev);
      run(w, 6000);
      expect(w.tempAt(w.idx(cx + 1, cy))).toBeLessThanOrEqual(max);
    }
  });

  it('テーブルと椅子があれば座って食べ、なければ地べたで食べた気分になる', () => {
    const eat = (dining: boolean) => {
      const w = World.create(123);
      const c = w.colonists[0];
      const [hx, hy] = w.home();
      if (dining) {
        const [x, y] = openPair(w, hx + 4, hy + 3);
        w.addThing('table', x, y);
        const ch = w.addThing('chair', x + 1, y, { rot: 1 }); // 左（テーブル）を向く
        expect(w.isSeat(ch)).toBe(true);
      }
      w.dropItem(hx + 1, hy, 'soup', 3);
      w.resetJobs();
      for (const k of w.colonists) k.needs.food = k === c ? 0.1 : 1;
      for (const k of w.colonists) k.needs.joy = 1; // 椅子でくつろいで席を取らないように
      for (let t = 0; t < 4000 && c.needs.food < 0.5; t++) w.step();
      return c.thoughts.map((x) => x.key);
    };
    expect(eat(true)).not.toContain('ateStanding');
    expect(eat(false)).toContain('ateStanding');
  });

  it('テーブルの隣の椅子でくつろげる', () => {
    const w = World.create(124);
    const [hx, hy] = w.home();
    const [x, y] = openPair(w, hx + 4, hy + 3);
    w.addThing('table', x, y);
    const ch = w.addThing('chair', x + 1, y, { rot: 1 });
    for (const k of w.colonists) k.needs.joy = 0.1;
    let used = false;
    for (let i = 0; i < 6000 && !used; i++) {
      w.step();
      used = w.colonists.some((k) => k.job?.kind === 'relax' && k.job.targetId === ch.id);
    }
    expect(used).toBe(true);
  });

  it('研究はポイント制で、以前より時間がかかる（古いセーブの進み具合は1/10に）', () => {
    const w = World.create(125);
    const [x, y] = w.findWalkableNear(...w.home());
    w.addThing('researchbench', x + 2, y);
    w.research.current = 'manastone';
    run(w, TICKS_PER_HOUR * 3);
    const p = w.research.progress.manastone ?? 0;
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThan(300); // 3時間では半分も進まない
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 11;
    d.research.progress.manastone = 3000;
    expect(World.deserialize(d).research.progress.manastone).toBe(300);
  });
});

describe('家具の向きと大きいテーブル', () => {
  it('椅子は向いている先がテーブルのときだけ席になり、回すと変わる', () => {
    const w = World.create(131);
    const [x, y] = openPair(w, 20, 20);
    w.addThing('table', x, y);
    const ch = w.addThing('chair', x + 1, y); // 下向き
    expect(w.isSeat(ch)).toBe(false);
    expect(w.rotateThing(ch)).toBe(true); // 左向き
    expect(ch.rot).toBe(1);
    expect(w.isSeat(ch)).toBe(true);
    w.rotateThing(ch);
    expect(w.isSeat(ch)).toBe(false);
  });

  it('2×3のテーブルは6マスを占め、どのマスの隣の椅子からも座れる。回すと縦横が入れ替わる', () => {
    const w = World.create(132);
    let p: [number, number] | null = null;
    for (let y = 10; y < 60 && !p; y++) for (let x = 10; x < 60 && !p; x++) {
      let ok = true;
      for (let dy = -1; dy <= 4 && ok; dy++) for (let dx = -1; dx <= 4 && ok; dx++) ok = w.canPlace('table', x + dx, y + dy);
      if (ok) p = [x, y];
    }
    const [x, y] = p!;
    expect(w.placeBlueprint('table2x3', x, y)).toBe(true);
    const t = w.mainAt(w.idx(x, y))!;
    expect(w.mainAt(w.idx(x + 2, y + 1))).toBe(t);
    expect(w.mainAt(w.idx(x + 3, y))).toBeUndefined();
    expect(w.canPlace('chair', x + 1, y + 1)).toBe(false);
    delete t.bp;
    expect(w.walkable(w.idx(x + 2, y + 1))).toBe(false);
    const ch = w.addThing('chair', x + 2, y + 2, { rot: 2 }); // 下の辺から上を向く
    expect(w.isSeat(ch)).toBe(true);
    w.removeThing(ch.id);
    expect(w.rotateThing(t)).toBe(true);
    expect(w.mainAt(w.idx(x + 1, y + 2))).toBe(t);
    expect(w.mainAt(w.idx(x + 2, y))).toBeUndefined();
    // 撤去すると全部のマスが空く
    w.removeThing(t.id);
    expect(w.mainAt(w.idx(x, y + 1))).toBeUndefined();
    // セーブ・ロードで全マスが戻る
    w.placeBlueprint('table3x3', x, y);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.mainAt(b.idx(x + 2, y + 2))?.def).toBe('table3x3');
  });

  it('古いセーブの椅子は隣のテーブルの方を向く', () => {
    const w = World.create(133);
    const [x, y] = openPair(w, 20, 20);
    w.addThing('table', x, y);
    w.addThing('chair', x + 1, y);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 12;
    const b = World.deserialize(d);
    const ch = b.mainAt(b.idx(x + 1, y))!;
    expect(ch.rot).toBe(1);
    expect(b.isSeat(ch)).toBe(true);
  });
});

describe('作業台の立ち位置', () => {
  /** 周り2マスが空いている場所 */
  const open5 = (w: World): [number, number] => {
    for (let y = 10; y < 70; y++) for (let x = 10; x < 70; x++) {
      let ok = true;
      for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2 && ok; dx++) ok = w.canPlace('table', x + dx, y + dy);
      if (ok) return [x, y];
    }
    throw new Error('no space');
  };

  it('立ち位置が壁や家具でふさがる置き方はできない', () => {
    const w = World.create(141);
    const [x, y] = open5(w);
    w.addThing('wall', x, y + 1);
    expect(w.placeProblem('researchbench', x, y, 0)).toMatch('立ち位置');
    expect(w.canPlace('researchbench', x, y, 1)).toBe(true); // 左向きなら空いている
    w.placeBlueprint('researchbench', x, y, 1);
    // 置いた後は立ち位置に物を置けない（床はよい）
    expect(w.placeProblem('chair', x - 1, y)).toMatch('立ち位置');
    expect(w.canPlace('floor', x - 1, y)).toBe(true);
    expect(w.canPlace('chair', x + 1, y)).toBe(true);
  });

  it('回すときはふさがった向きを飛ばす', () => {
    const w = World.create(142);
    const [x, y] = open5(w);
    const b = w.addThing('stove', x, y);
    w.addThing('wall', x - 1, y); // 左がふさがっている
    expect(w.rotateThing(b)).toBe(true);
    expect(b.rot).toBe(2); // 1(左)を飛ばして上
  });

  it('研究は立ち位置に立って行う', () => {
    const w = World.create(143);
    const [x, y] = open5(w);
    const b = w.addThing('researchbench', x, y, { rot: 3 }); // 右向き → 立ち位置は (x+1, y)
    w.research.current = 'manastone';
    for (const c of w.colonists) c.priorities.research = 1;
    let at = false;
    for (let i = 0; i < 6000 && !at; i++) {
      w.step();
      at = w.colonists.some((c) => c.job?.kind === 'research' && c.job.stage === 1 && c.x === x + 1 && c.y === y);
    }
    expect(at).toBe(true);
    expect(w.workSpotOf(b)).toBe(w.idx(x + 1, y));
  });

  it('古いセーブで立ち位置がふさがっている作業台は空いている向きに回る', () => {
    const w = World.create(144);
    const [x, y] = open5(w);
    w.addThing('craftbench', x, y);
    w.addThing('wall', x, y + 1);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 13;
    const b = World.deserialize(d);
    const t = b.mainAt(b.idx(x, y))!;
    expect(t.rot).toBe(1);
  });
});

describe('ゾーン', () => {
  /** 地形に関係なくゾーンを置けるよう、草地の平らなマップを用意 */
  const flat = (seed = 61) => {
    const w = World.create(seed);
    w.map.tiles.fill(TERRAIN_BY_KEY.soil.id);
    for (const th of [...w.things.values()]) w.removeThing(th.id);
    w.items.clear();
    w.resetJobs();
    return w;
  };
  const rect = (w: World, x0: number, y0: number, x1: number, y1: number) => {
    const out: number[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(w.idx(x, y));
    return out;
  };

  it('隣に塗り足すと同じゾーンに合流し、すでにあるゾーン同士は別々のまま', () => {
    const w = flat();
    w.paintZone('stockpile', rect(w, 10, 10, 12, 12));
    const a = w.zoneAt(w.idx(10, 10))!;
    w.paintZone('stockpile', rect(w, 13, 10, 14, 12));
    expect(w.zoneAt(w.idx(14, 12))).toBe(a);
    expect(a.tiles).toHaveLength(15);
    // 離れた所に別の備蓄所（優先度を変える）
    w.paintZone('stockpile', rect(w, 17, 10, 18, 12));
    const b = w.zoneAt(w.idx(17, 10))!;
    expect(b).not.toBe(a);
    w.setZonePriority(b, 4);
    // 間を塗ってつないでも、設定が違うので b は別のまま（つないだマスは大きい a に入る）
    w.paintZone('stockpile', rect(w, 15, 10, 16, 12));
    expect(w.zoneAt(w.idx(16, 11))).toBe(a);
    expect(w.zoneAt(w.idx(17, 11))).toBe(b);
    // 設定が同じでも、すでにあるゾーン同士はまとまらない
    w.setZonePriority(b, a.priority!);
    w.clearZones([w.idx(16, 11)]);
    w.paintZone('stockpile', [w.idx(16, 11)]);
    expect(w.zoneAt(w.idx(16, 11))).toBe(a);
    expect(w.zoneAt(w.idx(17, 11))).toBe(b);
    expect(w.zones.has(b.id)).toBe(true);
  });

  it('2つのゾーンの間を塗るとき、範囲に巻き込んだゾーンに合流する', () => {
    const w = flat();
    w.paintZone('stockpile', rect(w, 10, 10, 13, 12)); // 大きい a
    const a = w.zoneAt(w.idx(10, 10))!;
    w.paintZone('stockpile', rect(w, 16, 10, 16, 12)); // 小さい b
    const b = w.zoneAt(w.idx(16, 10))!;
    // b を巻き込んで間を塗る → 小さくても b に入る
    w.paintZone('stockpile', rect(w, 14, 10, 16, 12));
    expect(w.zoneAt(w.idx(14, 11))).toBe(b);
    expect(w.zoneAt(w.idx(15, 11))).toBe(b);
    expect(a.tiles).toHaveLength(12);
  });

  it('拡張: 選んだゾーンにつながるマスは、ほかのゾーンを巻き込んでもそのゾーンに入る', () => {
    const w = flat();
    w.paintZone('stockpile', rect(w, 10, 10, 13, 12)); // 大きい a
    const a = w.zoneAt(w.idx(10, 10))!;
    w.paintZone('stockpile', rect(w, 16, 10, 16, 12)); // 小さい b
    const b = w.zoneAt(w.idx(16, 10))!;
    // b を巻き込んで間を塗っても、a の拡張なら a に入る
    expect(w.paintZone('stockpile', rect(w, 14, 10, 16, 12), a.id)).toBe(6);
    expect(w.zoneAt(w.idx(15, 11))).toBe(a);
    expect(b.tiles).toHaveLength(3);
    // 離れた所を塗ると、同じ種類の新しいゾーンになる
    w.paintZone('stockpile', rect(w, 20, 10, 21, 11), a.id);
    const c = w.zoneAt(w.idx(20, 10))!;
    expect(c).not.toBe(a);
    expect(c.kind).toBe('stockpile');
  });

  it('壁の下には床を置けず、床の上には壁を置ける', () => {
    const w = flat();
    expect(w.placeBlueprint('wall', 20, 20)).toBe(true);
    expect(w.placeProblem('floor', 20, 20, 0, -1)).toBe('壁の下には床を置けません');
    expect(w.placeBlueprint('floor', 21, 20)).toBe(true);
    expect(w.placeBlueprint('wall', 21, 20)).toBe(true);
  });

  it('ドアは壁の上に置けて、完成すると壁が解体される', () => {
    const w = flat();
    w.placeBlueprint('wall', 20, 20);
    const wall = w.mainAt(w.idx(20, 20))!;
    w.finishBlueprint(wall);
    const wood0 = w.countItem('wood');
    expect(w.placeBlueprint('door', 20, 20)).toBe(true);
    const door = [...w.things.values()].find((t) => t.def === 'door')!;
    // 完成までは壁のまま（通れない）
    expect(w.mainAt(w.idx(20, 20))).toBe(wall);
    expect(w.walkable(w.idx(20, 20))).toBe(false);
    expect(w.placeBlueprint('door', 20, 20)).toBe(false); // 二重には置けない
    // セーブして読み込んでも壁のマスのまま
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.mainAt(w2.idx(20, 20))!.def).toBe('wall');
    w.finishBlueprint(door);
    expect(w.things.has(wall.id)).toBe(false);
    expect(w.mainAt(w.idx(20, 20))).toBe(door);
    expect(w.walkable(w.idx(20, 20))).toBe(true);
    expect(w.countItem('wood')).toBeGreaterThan(wood0); // 壁の資材が半分戻る
  });

  it('壁の上のドアの設計図は取り消せて、壁の設計図はドアに置き換わる', () => {
    const w = flat();
    w.placeBlueprint('wall', 20, 20);
    const wall = w.mainAt(w.idx(20, 20))!;
    w.finishBlueprint(wall);
    w.placeBlueprint('door', 20, 20);
    w.designate('deconstruct', 20, 20); // 1回目はドアの設計図の取り消し
    expect([...w.things.values()].some((t) => t.def === 'door')).toBe(false);
    expect(w.mainAt(w.idx(20, 20))).toBe(wall);
    expect(w.designations.has(w.idx(20, 20))).toBe(false);
    w.placeBlueprint('wall', 21, 20);
    expect(w.placeBlueprint('door', 21, 20)).toBe(true);
    expect(w.mainAt(w.idx(21, 20))!.def).toBe('door');
  });

  it('敵対者と野生動物はドアを通れない', () => {
    const w = flat();
    // 縦の壁で左右に分けて、真ん中にドア
    for (let y = 0; y < w.height; y++) {
      w.placeBlueprint(y === 20 ? 'door' : 'wall', 30, y);
      w.finishBlueprint(w.mainAt(w.idx(30, y))!);
    }
    const from = w.idx(25, 20), to = w.idx(35, 20);
    expect(w.path(from, to, false)).not.toBeNull();
    expect(w.path(from, to, false, false)).toBeNull();
    expect(w.canStep(w.idx(30, 20), false)).toBe(false);
    expect(w.canStep(w.idx(30, 20), true)).toBe(true);
  });

  it('ゾーンは重ならない', () => {
    const w = flat();
    w.paintZone('farm', rect(w, 10, 10, 12, 12));
    expect(w.paintZone('stockpile', rect(w, 11, 11, 14, 14))).toBe(16 - 4);
    expect(w.zoneAt(w.idx(12, 12))!.kind).toBe('farm');
    expect(w.paintZone('pasture', rect(w, 10, 10, 12, 12))).toBe(0);
  });

  it('途中を消して分断されたら、いちばん大きいかたまりだけ残る', () => {
    const w = flat();
    w.paintZone('pasture', rect(w, 10, 10, 19, 10));
    const z = w.zoneAt(w.idx(10, 10))!;
    w.clearZones([w.idx(13, 10)]); // 左3マス / 右6マス
    expect(z.tiles).toHaveLength(6);
    expect(w.zoneAt(w.idx(10, 10))).toBeUndefined();
    expect(w.zoneAt(w.idx(19, 10))).toBe(z);
    expect(w.zones.size).toBe(1);
  });

  it('農業ゾーンの作物を変えると、その作物をまく', () => {
    const w = flat();
    const c = w.colonists[0];
    w.paintZone('farm', rect(w, c.x + 2, c.y, c.x + 3, c.y + 1));
    const z = w.zoneAt(w.idx(c.x + 2, c.y))!;
    w.setZoneCrop(z, 'wheat');
    for (const k of w.colonists) k.priorities.growing = 1;
    run(w, 6000);
    const sown = z.tiles.map((i) => w.mainAt(i)).filter(Boolean);
    expect(sown.length).toBeGreaterThan(0);
    expect(sown.every((th) => th!.def === 'crop_wheat')).toBe(true);
  });

  it('置かない設定のものは運ばず、置いてあったものは別の備蓄所へ運び出す', () => {
    const w = flat();
    const c = { ...w.colonists[0] }; // 住人が動いても基準の位置は変えない
    w.paintZone('stockpile', rect(w, c.x + 3, c.y, c.x + 4, c.y + 1));
    const z = w.zoneAt(w.idx(c.x + 3, c.y))!;
    w.setZoneAllow(z, ['stone'], false);
    w.addItemAt(w.idx(c.x - 3, c.y), 'stone', 10);
    w.addItemAt(w.idx(c.x - 3, c.y + 1), 'wood', 10);
    run(w, 3000);
    expect(w.countStored('wood')).toBe(10);
    expect(w.countStored('stone')).toBe(0);
    // 木材を外して別の備蓄所を作ると、そちらへ運び直す
    w.paintZone('stockpile', rect(w, c.x - 6, c.y + 4, c.x - 5, c.y + 5));
    const z2 = w.zoneAt(w.idx(c.x - 6, c.y + 4))!;
    w.setZoneAllow(z, ['wood'], false);
    run(w, 4000);
    const inZ2 = (def: string) => z2.tiles.reduce((n, i) => n + (w.items.get(i)?.def === def ? w.items.get(i)!.count : 0), 0);
    expect(inZ2('wood')).toBe(10);
    expect(inZ2('stone')).toBe(10);
  });

  it('優先度の高い備蓄所へ先に置き、あとから高い備蓄所ができたら運び直す', () => {
    const w = flat();
    const c0 = w.colonists[0];
    const c = { x: c0.x, y: c0.y }; // 最初の位置で塗る（住人は動くので）
    w.paintZone('stockpile', rect(w, c.x + 2, c.y, c.x + 3, c.y + 1));
    const mid = w.zoneAt(w.idx(c.x + 2, c.y))!;
    w.paintZone('stockpile', rect(w, c.x + 8, c.y, c.x + 9, c.y + 1));
    const far = w.zoneAt(w.idx(c.x + 8, c.y))!;
    w.setZonePriority(far, 3);
    w.addItemAt(w.idx(c.x - 2, c.y), 'wood', 20);
    run(w, 3000);
    const count = (z: typeof mid) => z.tiles.reduce((n, i) => n + (w.items.get(i)?.count ?? 0), 0);
    expect(count(far)).toBe(20); // 近くの「中」より遠くの「高」へ
    // 「中」に置いてある石材は、「最高」の備蓄所ができると運び直す
    w.addItemAt(mid.tiles[0], 'stone', 15);
    w.paintZone('stockpile', rect(w, c.x - 6, c.y, c.x - 5, c.y + 1));
    const top = w.zoneAt(w.idx(c.x - 6, c.y))!;
    w.setZonePriority(top, 4);
    run(w, 4000);
    expect(count(mid)).toBe(0);
    expect(count(top)).toBe(35);
  });

  it('v14のセーブ（マスごとの印）をゾーンに移行する', () => {
    const w = flat();
    const d = JSON.parse(JSON.stringify(w.serialize()));
    delete d.zones;
    delete d.nextZoneId;
    d.version = 14;
    d.stockpile = rect(w, 10, 10, 11, 11).concat(rect(w, 20, 20, 20, 20));
    d.fields = [...rect(w, 30, 30, 31, 30).map((i) => [i, 'potato']), [w.idx(32, 30), 'wheat']];
    d.noSow = [w.idx(32, 30)];
    d.pasture = rect(w, 10, 10, 10, 13); // 備蓄所と重なる所は備蓄所が残る
    const b = World.deserialize(d);
    const kinds = [...b.zones.values()].map((z) => `${z.kind}:${z.tiles.length}:${z.crop ?? ''}:${!!z.noSow}`).sort();
    expect(kinds).toEqual(['farm:1:wheat:true', 'farm:2:potato:false', 'pasture:2::false', 'stockpile:1::false', 'stockpile:4::false']);
    expect(b.zoneAt(w.idx(10, 10))!.kind).toBe('stockpile');
  });

  it('すべてのアイテムがどれかの備蓄カテゴリに入る', () => {
    const cats = new Set(STORE_CATEGORIES.map((c) => c.key));
    for (const it of ITEMS) expect(cats.has(storeCat(it.key))).toBe(true);
  });
});

describe('家具の再設置', () => {
  const setup = (seed = 71) => {
    const w = World.create(seed);
    w.map.tiles.fill(TERRAIN_BY_KEY.soil.id);
    for (const th of [...w.things.values()]) w.removeThing(th.id);
    w.items.clear();
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    for (const k of w.colonists) k.priorities.construction = 1;
    const c = w.colonists[0];
    const bed = w.addThing('bed', c.x + 2, c.y, { ownerId: c.id });
    return { w, c, bed };
  };

  it('取り外して行き先に運び、同じ家具（持ち主もそのまま）として据え付ける', () => {
    const { w, c, bed } = setup();
    const before = w.countItem('wood');
    const [x0, y0] = [bed.x, bed.y];
    expect(w.placeReinstall(bed.id, x0 + 4, y0 + 3, 2)).toBe(true);
    expect(w.reinstallOf(bed.id)).toBeTruthy();
    run(w, 6000);
    const moved = w.things.get(bed.id)!;
    expect(moved).toBeTruthy();
    expect([moved.x, moved.y, moved.rot]).toEqual([x0 + 4, y0 + 3, 2]);
    expect(moved.ownerId).toBe(c.id);
    expect(moved.bp).toBeUndefined();
    expect(w.mainAt(w.idx(x0, y0))).toBeUndefined();
    expect(w.mainAt(w.idx(x0 + 4, y0 + 3))).toBe(moved);
    expect([...w.things.values()].filter((t) => t.def === 'bed')).toHaveLength(1);
    expect(w.countItem('wood')).toBe(before); // 材料は増えも減りもしない
  });

  it('元の場所に重ねて置ける（2×2 を右に1マスずらす・その場で回す）。同じ場所には置けない', () => {
    const { w, c, bed } = setup(73);
    const table = w.addThing('table2x2', c.x + 6, c.y);
    const [tx, ty] = [table.x, table.y];
    expect(w.reinstallProblem(table.id, tx, ty)).not.toBeNull(); // 同じ場所
    expect(w.placeReinstall(table.id, tx + 1, ty)).toBe(true);
    // 取り外すまで、重なるマスは元のテーブルのもの
    expect(w.mainAt(w.idx(tx + 1, ty))).toBe(table);
    expect(w.mainAt(w.idx(tx + 2, ty))?.bp?.from).toBe(table.id);
    // 行き先を決め直すとき、前の行き先にも重ねられる
    expect(w.placeReinstall(table.id, tx + 1, ty + 1)).toBe(true);
    expect(w.placeReinstall(table.id, tx + 1, ty)).toBe(true);
    // セーブ→ロードしてもマスの持ち主は同じ
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.mainAt(b.idx(tx + 1, ty))?.id).toBe(table.id);
    run(w, 6000);
    const moved = w.things.get(table.id)!;
    expect([moved.x, moved.y, moved.bp]).toEqual([tx + 1, ty, undefined]);
    expect(w.mainAt(w.idx(tx, ty))).toBeUndefined();
    for (const [dx, dy] of [[1, 0], [2, 0], [1, 1], [2, 1]]) expect(w.mainAt(w.idx(tx + dx, ty + dy))).toBe(moved);
    expect([...w.things.values()].filter((t) => t.def === 'table2x2')).toHaveLength(1);
    // ベッドをその場で回す（向きが変わるので重なってよい）
    expect(w.placeReinstall(bed.id, bed.x, bed.y, 2)).toBe(true);
    run(w, 6000);
    expect(w.things.get(bed.id)!.rot).toBe(2);
  });

  it('取り外す前にやめれば元のまま。取り外し後にやめると元の場所に戻す', () => {
    const { w, c, bed } = setup(72);
    w.placeReinstall(bed.id, c.x + 6, c.y + 3);
    w.cancelBlueprint(w.reinstallOf(bed.id)!);
    expect(w.reinstallOf(bed.id)).toBeUndefined();
    expect(w.things.get(bed.id)!.x).toBe(c.x + 2);
    // 取り外した直後にやめる
    w.placeReinstall(bed.id, c.x + 6, c.y + 3);
    const bp = w.reinstallOf(bed.id)!;
    w.uninstall(bp);
    expect(w.things.has(bed.id)).toBe(false);
    expect(bp.bp!.held).toBeTruthy();
    // セーブしても運んでいる家具は失われない
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const bp2 = [...b.things.values()].find((t) => t.bp?.from === bed.id)!;
    b.cancelBlueprint(bp2);
    const back = b.things.get(bed.id)!;
    expect([back.x, back.y]).toEqual([c.x + 2, c.y]);
    expect(b.mainAt(b.idx(c.x + 2, c.y))).toBe(back);
  });

  it('予定のある家具を撤去したら行き先の設計図も消える。行き先を変えると前の予定は消える', () => {
    const { w, c, bed } = setup(73);
    w.placeReinstall(bed.id, c.x + 6, c.y + 3);
    w.placeReinstall(bed.id, c.x - 4, c.y + 3);
    expect([...w.things.values()].filter((t) => t.bp?.from === bed.id)).toHaveLength(1);
    w.deconstruct(bed);
    expect([...w.things.values()].filter((t) => t.bp?.from)).toHaveLength(0);
  });

  it('壁や床は再設置できず、ふさがった所には置けない', () => {
    const { w, c, bed } = setup(74);
    w.placeBlueprint('wall', c.x + 4, c.y + 4);
    const wall = w.mainAt(w.idx(c.x + 4, c.y + 4))!;
    w.finishBlueprint(wall);
    expect(w.canReinstall(wall)).toBe(false);
    expect(w.placeReinstall(wall.id, c.x + 8, c.y)).toBe(false);
    expect(w.placeReinstall(bed.id, c.x + 4, c.y + 4)).toBe(false);
  });
});

describe('家具の撤去（梱包）と設置', () => {
  const setup = (seed = 81) => {
    const w = World.create(seed);
    w.map.tiles.fill(TERRAIN_BY_KEY.soil.id);
    for (const th of [...w.things.values()]) w.removeThing(th.id);
    w.items.clear();
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    w.research.done.push('manastone');
    for (const k of w.colonists) k.priorities.construction = 1;
    const c = w.colonists[0];
    const lamp = w.addThing('manareactor', c.x + 3, c.y, { fuel: 7 });
    return { w, c, lamp, x0: c.x + 3, y0: c.y };
  };

  it('撤去すると梱包アイテムになり、燃料の残りも持っている', () => {
    const { w, lamp, x0, y0 } = setup();
    expect(w.designate('uninstall', x0, y0)).toBe(true);
    run(w, 6000);
    expect(w.things.has(lamp.id)).toBe(false);
    const packs = [...w.items.values()].filter((s) => s.def === 'pack_manareactor');
    expect(packs).toHaveLength(1);
    expect(packs[0].keep?.fuel).toBeGreaterThan(6.5);
    expect(w.countItem('iron')).toBe(0); // 材料は戻らない（解体ではない）
  });

  it('梱包アイテムから設置すると、燃料の残りがそのまま戻る', () => {
    const { w, lamp, x0, y0 } = setup(82);
    w.uninstallToItem(lamp);
    expect(w.packsAvailable('manareactor')).toBe(1);
    expect(w.placeInstall('manareactor', x0 + 3, y0 + 3)).toBe(true);
    expect(w.packsAvailable('manareactor')).toBe(0);
    expect(w.placeInstall('manareactor', x0 - 3, y0 + 3)).toBe(false); // しまってある分しか置けない
    run(w, 3000);
    const placed = [...w.things.values()].find((t) => t.def === 'manareactor')!;
    expect(placed.bp).toBeUndefined();
    expect([placed.x, placed.y]).toEqual([x0 + 3, y0 + 3]);
    expect(placed.fuel).toBeGreaterThan(6.5);
    expect(w.countItem('pack_manareactor')).toBe(0);
  });

  it('設置をやめると、運び込んだ梱包アイテムは中身ごと戻る。セーブしても中身は残る', () => {
    const { w, lamp, x0, y0 } = setup(83);
    w.uninstallToItem(lamp);
    w.placeInstall('manareactor', x0 + 3, y0 + 3);
    const bp = [...w.things.values()].find((t) => t.bp?.pack)!;
    const [i] = [...w.items.entries()].find(([, s]) => s.def === 'pack_manareactor')!;
    const s = w.takeItem(i, 1)!;
    bp.bp!.delivered.pack_manareactor = 1;
    bp.bp!.keep = s.keep;
    w.cancelBlueprint(bp);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const back = [...b.items.values()].find((x) => x.def === 'pack_manareactor')!;
    expect(back.keep?.fuel).toBe(7);
  });

  it('壁は撤去（梱包）できず、解体だけ', () => {
    const { w, c } = setup(84);
    w.placeBlueprint('wall', c.x - 3, c.y);
    w.finishBlueprint(w.mainAt(w.idx(c.x - 3, c.y))!);
    expect(w.designate('uninstall', c.x - 3, c.y)).toBe(false);
    expect(w.designate('deconstruct', c.x - 3, c.y)).toBe(true);
  });
});

describe('温泉（2×2）', () => {
  /** まわり3×3が空いている場所 */
  const openSpot = (w: World): [number, number] => {
    const [hx, hy] = w.home();
    for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = hx + dx, y = hy + dy;
      let ok = true;
      for (let j = -1; j <= 2 && ok; j++) for (let i = -1; i <= 2 && ok; i++) ok = w.placeProblem('wall', x + i, y + j, 0, -1) === null && !w.items.has(w.idx(x + i, y + j));
      if (ok) return [x, y];
    }
    throw new Error('no spot');
  };

  it('旧セーブ（1マスの温泉）は空いていれば2×2に広がり、ふさがっていれば梱包される', () => {
    const w = World.create(7);
    const [x, y] = openSpot(w);
    w.addThing('hotspring', x, y);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 15;
    const b = World.deserialize(d);
    const hs = [...b.things.values()].find((t) => t.def === 'hotspring')!;
    expect(b.tilesOf(hs).every((i) => b.mainGrid[i] === hs.id)).toBe(true);
    expect(b.tilesOf(hs)).toContain(b.idx(x, y));

    const w2 = World.create(7);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) w2.addThing('wall', x + i, y + j);
    w2.addThing('hotspring', x, y);
    const d2 = JSON.parse(JSON.stringify(w2.serialize()));
    d2.version = 15;
    const b2 = World.deserialize(d2);
    expect([...b2.things.values()].some((t) => t.def === 'hotspring')).toBe(false);
    expect(b2.countItem('pack_hotspring')).toBe(1);
  });

  it('温泉には何人かで一緒に入れる', () => {
    const w = World.create(7);
    const [x, y] = openSpot(w);
    const hs = w.addThing('hotspring', x, y);
    const [a, c] = w.colonists;
    const ja = findJoy(a, w)!;
    for (const k of ja.reserve ?? []) w.reservations.set(k, a.id);
    const jc = findJoy(c, w)!;
    expect(ja.targetId).toBe(hs.id);
    expect(jc.targetId).toBe(hs.id);
    expect(ja.target).not.toBe(jc.target);
  });
});

describe('命令モードとダウン', () => {
  it('ダウンした住人は命令モードが解除される', () => {
    const w = World.create(5);
    const c = w.colonists[0];
    setDrafted(c, w, true);
    expect(c.drafted).toBe(true);
    w.downColonist(c);
    expect(c.drafted).toBe(false);
  });
});

describe('ベッド（1×2）', () => {
  const openSpot = (w: World): [number, number] => {
    const [hx, hy] = w.home();
    for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = hx + dx, y = hy + dy;
      let ok = true;
      for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) ok = w.placeProblem('wall', x + i, y + j, 0, -1) === null && !w.items.has(w.idx(x + i, y + j));
      if (ok) return [x, y];
    }
    throw new Error('no spot');
  };

  it('向きごとに枕のマスが決まり、寝る仕事は枕のマスへ行く', () => {
    expect(bedHead({ x: 5, y: 5, rot: 0 })).toEqual([5, 5]);
    expect(bedHead({ x: 5, y: 5, rot: 1 })).toEqual([6, 5]);
    expect(bedHead({ x: 5, y: 5, rot: 2 })).toEqual([5, 6]);
    expect(bedHead({ x: 5, y: 5, rot: 3 })).toEqual([5, 5]);
    const w = World.create(7);
    const [x, y] = openSpot(w);
    const bed = w.addThing('bed', x, y - 1, { rot: 2 });
    expect(w.tilesOf(bed)).toEqual([w.idx(x, y - 1), w.idx(x, y)]);
    const job = findBed(w.colonists[0], w)!;
    expect(job.targetId).toBe(bed.id);
    expect(job.target).toBe(w.idx(x, y));
  });

  it('旧セーブ（1マスのベッド）は元のマスを枕にして空いている向きに伸び、ふさがっていれば梱包される', () => {
    const w = World.create(7);
    const [x, y] = openSpot(w);
    w.addThing('wall', x, y + 1);
    w.addThing('bed', x, y);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 33;
    const b = World.deserialize(d);
    const bed = [...b.things.values()].find((t) => t.def === 'bed')!;
    expect(bedHead(bed)).toEqual([x, y]);
    expect(bed.rot).toBe(2);
    expect(b.tilesOf(bed).every((i) => b.mainGrid[i] === bed.id)).toBe(true);
    expect(b.mainAt(b.idx(x, y + 1))?.def).toBe('wall');

    const w2 = World.create(7);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) w2.addThing('wall', x + i, y + j);
    w2.addThing('bed', x, y);
    const d2 = JSON.parse(JSON.stringify(w2.serialize()));
    d2.version = 33;
    const b2 = World.deserialize(d2);
    expect([...b2.things.values()].some((t) => t.def === 'bed')).toBe(false);
    expect(b2.countItem('pack_bed')).toBe(1);
  });
});

describe('重さと運搬量', () => {
  it('1回に運べるのは40kgぶんまで（木材80個・石材40個・銀貨4000枚）。重くても1個は運べる', async () => {
    const { carryLimit, ITEM_BY_KEY } = await import('../src/data/items');
    expect(carryLimit('wood')).toBe(80);
    expect(carryLimit('stone')).toBe(40);
    expect(carryLimit('silver')).toBe(4000);
    expect(ITEM_BY_KEY.pack_hotspring.mass).toBeGreaterThan(1);
    expect(carryLimit('pack_hotspring', 1)).toBe(1);
    for (const d of ITEMS) expect(d.mass).toBeGreaterThan(0);
  });

  it('大量の木材は何回かに分けて備蓄所へ運ぶ', () => {
    const w = World.create(9);
    const c = w.colonists[0];
    for (const k of w.colonists) for (const p of Object.keys(k.priorities)) k.priorities[p as keyof typeof k.priorities] = p === 'hauling' ? 1 : 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) w.setStockpile(c.x + x, c.y + y, true);
    // 備蓄所の外に木材300個
    w.dropItem(c.x + 6, c.y, 'wood', 300);
    let maxCarry = 0;
    for (let t = 0; t < TICKS_PER_DAY / 2; t++) {
      w.step();
      for (const k of w.colonists) for (const st of k.inv ?? []) if (st.def === 'wood') maxCarry = Math.max(maxCarry, st.count);
    }
    expect(maxCarry).toBeGreaterThan(0);
    expect(maxCarry).toBeLessThanOrEqual(Math.max(...w.colonists.map((k) => carryKg(k))) / ITEM_BY_KEY.wood.mass); // 40×体格 kg まで
    const stored = [...w.items.entries()].filter(([i, s]) => w.isStockpile(i) && s.def === 'wood').reduce((a, [, s]) => a + s.count, 0);
    expect(stored).toBeGreaterThan(80);
  });

  it('大きい家具の材料も分けて運び込んで完成する', () => {
    const w = World.create(9);
    const c = w.colonists[0];
    w.dropItem(c.x + 2, c.y, 'wood', 200);
    let spot: [number, number] | null = null;
    for (let r = 3; r < 20 && !spot; r++) for (let dx = -r; dx <= r && !spot; dx++) if (w.canPlace('table3x3', c.x + dx, c.y + r)) spot = [c.x + dx, c.y + r];
    expect(w.placeBlueprint('table3x3', spot![0], spot![1])).toBe(true);
    run(w, TICKS_PER_DAY);
    const th = w.mainAt(w.idx(spot![0], spot![1]))!;
    expect(th.def).toBe('table3x3');
    expect(th.bp).toBeUndefined();
  });
});

describe('明るさ・たいまつ', () => {
  /** (x,y) を左上にした 5×5 の木の壁の部屋（中は3×3） */
  const room = (w: World, x: number, y: number) => {
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (i === 0 || j === 0 || i === 4 || j === 4) w.addThing('wall', x + i, y + j);
    roofEnclosed(w);
  };
  const spot = (w: World): [number, number] => {
    const [hx, hy] = w.home();
    for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      let ok = true;
      for (let j = 0; j < 5 && ok; j++) for (let i = 0; i < 5 && ok; i++) ok = w.placeProblem('wall', hx + dx + i, hy + dy + j, 0, -1) === null;
      if (ok) return [hx + dx, hy + dy];
    }
    throw new Error('no spot');
  };

  it('部屋の中は昼でも暗く、たいまつで明るくなり少し暖まる。屋外は夜に暗い', () => {
    const w = World.create(5);
    w.tick = TICKS_PER_DAY / 2; // 昼
    const [x, y] = spot(w);
    room(w, x, y);
    const inside = w.idx(x + 2, y + 2);
    run(w, 600);
    expect(w.lightAt(w.idx(x - 3, y))).toBeGreaterThan(0.9);
    expect(w.lightAt(inside)).toBeLessThan(0.3);
    const t0 = w.tempAt(inside);
    const th = w.addThing('torch', x + 1, y + 1);
    th.fuel = 20;
    run(w, 3000);
    expect(w.lightAt(inside)).toBeGreaterThan(0.6);
    expect(w.tempAt(inside)).toBeGreaterThan(t0 + 0.5);
    expect(w.fuelPerDay(th)).toBe(4);
    expect(th.fuel).toBeLessThan(20);
    // 夜の屋外は暗い
    w.tick = Math.floor(TICKS_PER_DAY * 0.98);
    expect(w.lightAt(w.idx(x - 6, y))).toBeLessThan(0.3);
  });

  it('暗い所にいると「暗い」の思いが付く', async () => {
    const { activeThoughts } = await import('../src/sim/colonist');
    const w = World.create(5);
    const c = w.colonists[0];
    c.env = { temp: 20, indoor: true, dark: true };
    c.asleep = false;
    expect(activeThoughts(c).some((t) => t.key === 'dark')).toBe(true);
  });

  it('たいまつは木材を補充してもらえる・研究なしで建てられる', () => {
    const w = World.create(5);
    expect(w.canBuild('torch')).toBe(true);
    const [x, y] = spot(w);
    const th = w.addThing('torch', x, y);
    th.fuel = 0;
    w.dropItem(x + 2, y, 'wood', 50);
    run(w, 6000);
    expect(th.fuel).toBeGreaterThan(5);
  });
});

describe('生活リズム', () => {
  it('はじめは22時〜6時が睡眠・ほかは自由。古いセーブにも入る', () => {
    const w = World.create(3);
    const c = w.colonists[0];
    expect(c.schedule).toHaveLength(24);
    expect(c.schedule[23]).toBe('sleep');
    expect(c.schedule[12]).toBe('any');
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 16;
    for (const k of d.colonists) delete k.schedule;
    const b = World.deserialize(d);
    expect(b.colonists[0].schedule[3]).toBe('sleep');
  });

  it('睡眠の時間は昼でも寝る・娯楽の時間は遊ぶ・仕事の時間は遊ばない', () => {
    const w = World.create(3);
    w.tick = TICKS_PER_DAY / 2; // 昼
    const [a, b, c] = w.colonists;
    a.schedule = Array(24).fill('sleep');
    a.needs.rest = 0.6;
    b.schedule = Array(24).fill('joy');
    b.needs.joy = 0.5;
    c.schedule = Array(24).fill('work');
    c.needs.joy = 0.3;
    w.resetJobs();
    let slept = false, played = false, cPlayed = false;
    for (let t = 0; t < 3000; t++) {
      w.step();
      if (a.asleep) slept = true;
      if (b.job?.kind === 'relax') played = true;
      if (c.job?.kind === 'relax') cPlayed = true;
    }
    expect(slept).toBe(true);
    expect(played).toBe(true);
    expect(cPlayed).toBe(false);
  });

  it('睡眠の時間が終わると、休めていれば起きる', () => {
    const w = World.create(3);
    const a = w.colonists[0];
    w.tick = Math.floor(w.tick / TICKS_PER_DAY) * TICKS_PER_DAY + 5 * TICKS_PER_HOUR; // 5時
    a.schedule = defaultScheduleOf();
    a.schedule[6] = 'work';
    a.needs.rest = 0.7;
    w.resetJobs();
    run(w, TICKS_PER_HOUR / 2);
    expect(a.asleep).toBe(true);
    run(w, TICKS_PER_HOUR); // 6時半
    expect(a.asleep).toBe(false);
  });
});

function defaultScheduleOf() {
  return Array.from({ length: 24 }, (_, h) => (h >= 22 || h < 6 ? 'sleep' : 'any')) as World['colonists'][number]['schedule'];
}

import { canRomance, MIN_AGE } from '../src/sim/bio';
import { gainXp } from '../src/sim/colonist';
import { xpToNext } from '../src/data/work';
import { DAYS_PER_YEAR } from '../src/core/time';
import { tickSocial } from '../src/sim/social';

describe('住人のプロフィール（性別・年齢・誕生日・情熱）', () => {
  it('新しい住人には性別・年齢・誕生日・1つ以上の情熱がある', () => {
    const w = World.create(301);
    for (const c of w.colonists) {
      expect(['male', 'female', 'none']).toContain(c.gender);
      expect(c.age).toBeGreaterThanOrEqual(MIN_AGE);
      expect(c.birthday).toBeGreaterThanOrEqual(0);
      expect(c.birthday).toBeLessThan(DAYS_PER_YEAR);
      expect(Object.values(c.skills).some((s) => s.passion)).toBe(true);
    }
  });

  it('情熱で経験値の入りが ×0.35 / ×1 / ×1.5（RimWorld と同じ）', () => {
    const w = noTraits(World.create(302));
    const c = w.colonists[0];
    const got = (p: 0 | 1 | 2) => {
      c.skills.cooking = { level: 0, xp: 0, passion: p };
      gainXp(c, w, 'cooking', 100);
      return c.skills.cooking.xp;
    };
    expect(got(0)).toBeCloseTo(35);
    expect(got(1)).toBeCloseTo(100);
    expect(got(2)).toBeCloseTo(150);
  });

  it('次のLvまでの経験値は RimWorld と同じカーブ、1日4000を超えると2割だけ入る', () => {
    expect(xpToNext(0)).toBe(1000);
    expect(xpToNext(9)).toBe(10000);
    expect(xpToNext(19)).toBe(30000);
    const w = World.create(305);
    const c = w.colonists[0];
    c.skills.cooking = { level: 0, xp: 0, passion: 1 };
    gainXp(c, w, 'cooking', 1000);
    expect(c.skills.cooking.level).toBe(1);
    expect(c.skills.cooking.xp).toBeCloseTo(0);
    c.skills.cooking = { level: 15, xp: 0, passion: 1 };
    gainXp(c, w, 'cooking', 4000);
    gainXp(c, w, 'cooking', 1000);
    expect(c.skills.cooking.xp).toBeCloseTo(4200);
  });

  it('誕生日に1歳とる', () => {
    const w = World.create(303);
    const c = w.colonists[0];
    const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    c.birthday = day % DAYS_PER_YEAR;
    const age = c.age;
    while (w.tick < day * TICKS_PER_DAY) w.step();
    expect(c.age).toBe(age + 1);
    expect(c.thoughts.some((t) => t.key === 'birthday')).toBe(true);
  });

  it('恋人になれるのは性別が違う者どうし', () => {
    const w = noTraits(World.create(304));
    const [a, b] = w.colonists;
    a.gender = 'male';
    b.gender = 'male';
    expect(canRomance(a, b)).toBe(false);
    b.gender = 'none';
    expect(canRomance(a, b)).toBe(true);
    b.gender = 'male';
    for (const o of w.colonists) o.partner = 0;
    a.rel[b.id] = 100;
    b.rel[a.id] = 100;
    b.x = a.x + 1;
    b.y = a.y;
    for (let t = 0; t < 400; t++) {
      w.tick = (a.id * 37) % 2500 + t * 2500;
      a.asleep = b.asleep = false;
      for (const o of w.colonists) if (o !== a && o !== b) o.x = o.y = 0;
      tickSocial(a, w);
    }
    expect(a.partner).toBe(0);
  });

  it('古いセーブ: 乱数を使わずにプロフィールを補い、同性の恋人は性別を直す', () => {
    const w = World.create(305);
    const [a, b] = w.colonists;
    a.partner = b.id;
    b.partner = a.id;
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 17;
    for (const c of d.colonists) {
      delete c.gender, delete c.age, delete c.birthday;
      for (const s of Object.values(c.skills) as { passion?: number }[]) delete s.passion;
      c.gender = undefined;
    }
    d.colonists[0].gender = undefined;
    const x = World.deserialize(d);
    const y = World.deserialize(JSON.parse(JSON.stringify(d)));
    expect(x.rng.next()).toBe(y.rng.next());
    const [xa, xb] = x.colonists;
    expect(xa.gender).not.toBe(xb.gender);
    expect(x.colonists.every((c) => c.age >= MIN_AGE && Object.values(c.skills).some((s) => s.passion))).toBe(true);
    expect(x.colonists.map((c) => c.gender)).toEqual(y.colonists.map((c) => c.gender));
  });
});

describe('無性', () => {
  it('ふつうには生まれず、v18 のセーブの無性は男女に直す', () => {
    const w = World.create(306);
    for (let s = 0; s < 30; s++) expect(World.create(400 + s).colonists.every((c) => c.gender !== 'none')).toBe(true);
    for (const o of w.colonists) o.partner = 0;
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 18;
    d.colonists[0].gender = 'none';
    expect(World.deserialize(d).colonists[0].gender).not.toBe('none');
  });
});

import { qualityOdds, rollQuality } from '../src/data/quality';
import { impressiveness, impressiveTier } from '../src/sim/roomStats';
import { itemValue, thingValue } from '../src/data/factions';
import { packKey as packKeyQ } from '../src/data/items';
import { activeThoughts as activeThoughtsQ } from '../src/sim/colonist';

/** (x0,y0) を左上の壁にして、中が iw×ih の部屋を作る（中は草地・空っぽ） */
function rectRoom(w: World, x0: number, y0: number, iw: number, ih: number) {
  for (let y = y0; y <= y0 + ih + 1; y++)
    for (let x = x0; x <= x0 + iw + 1; x++) {
      const i = w.idx(x, y);
      for (const t of [w.mainAt(i), w.floorAt(i)]) if (t) w.removeThing(t.id);
      w.items.delete(i);
      w.filth.delete(i);
      w.map.tiles[i] = 3;
      if (x === x0 || y === y0 || x === x0 + iw + 1 || y === y0 + ih + 1) w.addThing('wall', x, y);
    }
  w.terrainVersion++;
  roofEnclosed(w);
  return w.idx(x0 + 1, y0 + 1);
}

describe('品質（7段階）', () => {
  it('作った物の品質の確率は本家と同じ（Lv10: 低3%・標準40%・良44%・秀12%）', () => {
    const p = qualityOdds(10);
    expect(p[1]).toBeCloseTo(0.034, 2);
    expect(p[2]).toBeCloseTo(0.40, 1);
    expect(p[3]).toBeCloseTo(0.44, 1);
    expect(p[4]).toBeCloseTo(0.12, 1);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    const w = World.create(5);
    const qs = Array.from({ length: 400 }, () => rollQuality(w.rng, 10));
    expect(Math.min(...qs)).toBeGreaterThanOrEqual(-2);
    expect(Math.max(...qs)).toBeLessThanOrEqual(4);
  });

  it('値打ちは品質で増え、家具は材料＋工数ぶん', () => {
    expect(itemValue('sword', 1)).toBeCloseTo(itemValue('sword') * 1.25);
    expect(itemValue('sword', -2)).toBeCloseTo(itemValue('sword') * 0.5);
    expect(thingValue('bed')).toBeCloseTo(25 * 1.2 + 50 * 0.2);
    expect(itemValue(packKeyQ('bed'), 2)).toBeCloseTo(thingValue('bed', 2));
  });

  it('撤去（梱包）すると品質がアイテムに残り、設置し直すと戻る', () => {
    const w = World.create(6);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 4, hy + 4);
    const th = w.addThing('sculpt_small', x, y, { q: 3 });
    w.uninstallToItem(th);
    const s = [...w.items.values()].find((it) => it.def === packKeyQ('sculpt_small'))!;
    expect(s.q).toBe(3);
    expect(w.placeInstall('sculpt_small', x, y)).toBe(true);
    run(w, TICKS_PER_DAY / 2);
    const placed = [...w.things.values()].find((t) => t.def === 'sculpt_small' && !t.bp);
    expect(placed?.q).toBe(3);
  });

  it('彫刻台で芸術の仕事をすると彫刻（梱包品）ができる', () => {
    const w = World.create(7);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 3, hy);
    w.addThing('artbench', x, y);
    w.dropItem(hx, hy, 'wood', 60);
    addBill(w, packKeyQ('sculpt_small'), 'until', 1);
    run(w, TICKS_PER_DAY * 1.5);
    expect(w.countItem(packKeyQ('sculpt_small'))).toBe(1);
  });
});

describe('部屋の評価', () => {
  it('見栄えの計算は本家の例どおり（富3000・美しさ3・広さ25・清潔さ0 → 70）', () => {
    expect(Math.floor(impressiveness(3000, 3, 25, 0))).toBe(70);
    expect(impressiveTier(70)).toBe(5);
    expect(impressiveTier(19)).toBe(0);
    expect(impressiveTier(240)).toBe(9);
  });

  it('広さは何もないマス1.4・物のあるマス0.5（3×5に物5マス（ベッドは2マス）→ 16.5）。椅子は空き扱い', () => {
    const w = World.create(8);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx + 8, hy + 8, 3, 5);
    const [x, y] = w.xy(at);
    w.addThing('bed', x, y);
    w.addThing('table', x + 1, y);
    w.addThing('bookshelf', x + 2, y);
    w.addThing('torch', x, y + 4);
    w.addThing('chair', x + 1, y + 1);
    const st = w.roomStatsAt(at)!;
    expect(st.size).toBe(15);
    expect(st.space).toBeCloseTo(16.5);
    expect(st.role).toBe('bedroom');
  });

  it('土の床は汚れ扱い（清潔さ−1・美しさ−3）、床を敷けば0。汚れで下がる', () => {
    const w = World.create(9);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx + 8, hy - 12, 3, 3);
    let st = w.roomStatsAt(at)!;
    expect(st.cleanliness).toBeCloseTo(-1);
    expect(st.beauty).toBeCloseTo((-3 * 9) / (20 + 9 / 2));
    const [x, y] = w.xy(at);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) w.addThing('floor', x + i, y + j);
    w.tick += 100;
    st = w.roomStatsAt(at)!;
    expect(st.cleanliness).toBeCloseTo(0);
    expect(st.beauty).toBeCloseTo(0);
    w.addFilth(at, 'dirt');
    w.tick += 100;
    st = w.roomStatsAt(at)!;
    expect(st.cleanliness).toBeCloseTo(-5 / 9);
    expect(st.beauty).toBeCloseTo(-15 / (20 + 4.5));
  });

  it('彫刻で美しさ・富が上がり、良品は美しさ2倍', () => {
    const w = World.create(10);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx - 14, hy + 8, 4, 4);
    const [x, y] = w.xy(at);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) w.addThing('floor', x + i, y + j);
    const s = w.addThing('sculpt_small', x + 1, y + 1, { q: 1, stuff: 'stone' });
    w.tick += 100;
    const st = w.roomStatsAt(at)!;
    expect(st.beauty).toBeCloseTo(100 / (20 + 8));
    expect(st.wealth).toBeGreaterThan(thingValue('sculpt_small', 1, 'stone'));
    expect(w.beautyAt(w.idx(s.x, s.y))).toBeCloseTo(100);
  });

  it('寝室で寝て起きると豪華さの思い、宿舎はマイナス。寒い部屋で寝ると「寒い中で寝た」', () => {
    const w = World.create(11);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx + 10, hy + 2, 4, 5);
    const [x, y] = w.xy(at);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) w.addThing('floor', x + i, y + j);
    const bed = w.addThing('bed', x + 1, y + 1);
    const c = w.colonists[0];
    w.colonists = [c];
    c.x = c.fromX = x + 1;
    c.y = c.fromY = y + 1;
    c.needs.rest = 0.9;
    c.needs.food = 1;
    bed.ownerId = c.id;
    const st = w.roomStatsAt(at)!;
    expect(st.role).toBe('bedroom');
    c.job = { kind: 'sleep', stage: 0, target: w.idx(bed.x, bed.y), targetId: bed.id, work: 0, reserve: [], fails: 0 };
    run(w, TICKS_PER_HOUR * 3);
    const tier = impressiveTier(w.roomStatsAt(at)!.impressiveness);
    const t = c.thoughts.find((th) => th.key === 'roomBedroom');
    if ([-2, 0, 1, 2, 3, 4, 5, 6, 7, 8][tier]) expect(t?.mood).toBeCloseTo([-2, 0, 1, 2, 3, 4, 5, 6, 7, 8][tier] / 100);
    // 2つ目のベッドで宿舎になる
    w.addThing('bed', x + 3, y + 3);
    w.tick += 100;
    expect(w.roomStatsAt(at)!.role).toBe('barracks');
  });

  it('標準のベッドで眠ると8時間で睡眠が0→100%回復する', () => {
    const w = World.create(12);
    const [hx, hy] = w.home();
    const bed = w.addThing('bed', hx + 2, hy + 2);
    const c = w.colonists[0];
    w.colonists = [c];
    c.x = c.fromX = bed.x;
    c.y = c.fromY = bed.y;
    c.needs.rest = 0;
    c.needs.food = 1;
    c.job = { kind: 'sleep', stage: 0, target: w.idx(bed.x, bed.y), targetId: bed.id, work: 0, reserve: [], fails: 0 };
    run(w, TICKS_PER_HOUR * 7.5);
    expect(c.asleep).toBe(true);
    expect(c.needs.rest).toBeGreaterThan(0.9);
    expect(c.needs.rest).toBeLessThan(0.97);
  });

  it('掃除の仕事で部屋の中の汚れが消える', () => {
    const w = World.create(12);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx - 4, hy - 4, 3, 3);
    const [x, y] = w.xy(at);
    w.removeThing(w.mainAt(w.idx(x + 1, y - 1))!.id);
    w.addThing('door', x + 1, y - 1);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) w.addThing('floor', x + i, y + j);
    w.addFilth(at, 'dirt', 3);
    w.addFilth(w.idx(x + 2, y + 2), 'blood');
    w.setHome([...w.filth.keys()], true); // 掃除するのはコロニーゾーンの中だけ
    for (const c of w.colonists) for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = k === 'cleaning' ? 1 : 0;
    run(w, TICKS_PER_HOUR * 3);
    expect(w.filth.has(at)).toBe(false);
    expect(w.filth.has(w.idx(x + 2, y + 2))).toBe(false);
  });

  it('寝る前にまわり5×5マスの同じ部屋の汚れを軽く掃除する（壁越しはしない）', () => {
    const w = World.create(12);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx - 4, hy - 4, 4, 4);
    const [x, y] = w.xy(at);
    const bed = w.addThing('bed', x + 3, y + 1);
    const c = w.colonists[0];
    w.colonists = [c];
    c.x = c.fromX = bed.x;
    c.y = c.fromY = bed.y;
    c.needs.rest = 0.1;
    c.needs.food = 1;
    const inside = w.idx(bed.x - 2, bed.y), outside = w.idx(bed.x + 2, bed.y); // 右は壁の向こう
    w.addFilth(inside, 'blood');
    w.addFilth(outside, 'dirt');
    c.job = { kind: 'sleep', stage: 0, target: w.idx(bed.x, bed.y), targetId: bed.id, work: 0, reserve: [], fails: 0 };
    w.step();
    expect(c.asleep).toBe(false);
    run(w, 300);
    expect(w.filth.has(inside)).toBe(false);
    expect(w.filth.has(outside)).toBe(true);
    expect(c.asleep).toBe(true);
  });

  it('痛みの強さで心情が段階的に下がる', () => {
    const w = World.create(14);
    const c = w.colonists[0];
    const mood = () => activeThoughts(c, w).find((t) => t.key === 'injured')?.mood ?? 0;
    expect(mood()).toBe(0);
    c.health.injuries.push({ part: 'torso', kind: 'cut', dmg: 8, tq: 1 } as never);
    const light = mood();
    c.health.injuries.push({ part: 'torso', kind: 'cut', dmg: 40, tq: 1 } as never);
    const heavy = mood();
    expect(light).toBeLessThan(0);
    expect(heavy).toBeLessThan(light);
  });

  it('土の上を歩いた住人が床に泥を持ち込む', () => {
    const w = World.create(13);
    const c = w.colonists[0];
    w.colonists = [c];
    c.feet = 3;
    const [hx, hy] = w.home();
    for (let i = 0; i < 40; i++) {
      const [x, y] = w.findWalkableNear(hx + i % 8, hy + 5);
      if (!w.floorAt(w.idx(x, y))) w.addThing('floor', x, y);
    }
    w.map.tiles.fill(7); // 岩の地面（汚れを拾わない）
    w.terrainVersion++;
    for (let k = 0; k < 400 && c.feet; k++) {
      c.path = [w.idx(c.x + (k % 2 ? 1 : -1), c.y)];
      c.moveProgress = 1;
      run(w, 30);
    }
    expect(w.filth.size).toBeGreaterThan(0);
  });

  it('美しい場所にいると美しさの欲求が上がり、思いが付く', () => {
    const w = World.create(14);
    w.items.clear();
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx + 6, hy - 10, 5, 5);
    const [x, y] = w.xy(at);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) w.addThing('floor', x + i, y + j);
    w.addThing('sculpt_large', x + 2, y + 2, { stuff: 'manastone' });
    const c = w.colonists[0];
    w.colonists = [c];
    c.x = c.fromX = x;
    c.y = c.fromY = y;
    c.job = { kind: 'idle', stage: 0, target: at, work: -1e9, reserve: [], fails: 0 };
    run(w, TICKS_PER_HOUR * 2);
    expect(c.needs.beauty).toBeGreaterThan(0.95);
    expect(activeThoughtsQ(c).some((t) => t.key === 'beauty' && t.mood > 0)).toBe(true);
  });

  it('セーブ・ロードで汚れと品質が残る。古いセーブ（v19）は芸術スキルが補われ、料理の品質が外れる', () => {
    const w = World.create(15);
    w.items.clear();
    const [hx, hy] = w.home();
    w.addFilth(w.idx(hx, hy), 'blood', 2);
    w.addThing('chair', hx + 2, hy + 2, { q: 2 });
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.filth.get(w.idx(hx, hy))).toEqual(w.filth.get(w.idx(hx, hy)));
    expect([...b.things.values()].find((t) => t.def === 'chair')?.q).toBe(2);
    const old = JSON.parse(JSON.stringify(w.serialize()));
    old.version = 19;
    delete old.filth;
    for (const c of old.colonists) delete c.skills.art;
    old.items.push([w.idx(hx + 5, hy + 5), { def: 'soup', count: 3, q: 2 }]);
    const o = World.deserialize(old);
    for (const c of o.colonists) expect(c.skills.art.level).toBeGreaterThanOrEqual(0);
    expect(o.items.get(w.idx(hx + 5, hy + 5))?.q).toBeUndefined();
  });
});

describe('狩猟・死体・解体・弔い', () => {
  /** 住人0の近くの、5×5 が空いている場所 */
  const near = (w: World): [number, number] => {
    const c = w.colonists[0];
    for (let r = 2; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = c.x + dx, y = c.y + dy;
      let ok = true;
      for (let yy = -2; yy <= 2 && ok; yy++) for (let xx = -2; xx <= 2 && ok; xx++) ok = w.canPlace('table', x + xx, y + yy) && !w.items.has(w.idx(x + xx, y + yy));
      if (ok && w.path(w.idx(c.x, c.y), w.idx(x, y), false)) return [x, y];
    }
    throw new Error('no space');
  };
  /** 仕事を1種類だけにする。野生動物・襲撃は来ないように */
  const only = (w: World, work: string) => {
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = Infinity;
    for (const c of w.colonists) for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = k === work ? 1 : 0;
  };
  const corpses = (w: World, def?: string) => [...w.items.values()].filter((s) => s.keep?.corpse && (!def || s.def === def));

  it('狩猟指定した獲物を弓で仕留めると死体が残る', () => {
    const w = World.create(501);
    only(w, 'hunting');
    for (const c of w.colonists) c.gear.weapon = { def: 'shortbow', q: 0 };
    const [x, y] = near(w);
    const a = spawnHerd(w, 'hare')[0];
    a.x = a.fromX = x;
    a.y = a.fromY = y;
    a.path = [];
    a.huntWanted = true;
    run(w, 16000); // 照準・命中率の調整で狩りは時間がかかる
    expect(a.gone).toBe(true);
    expect(corpses(w, 'corpse_hare').length).toBe(1);
  });

  it('近接武器や素手でも、近づいて殴って狩猟できる', () => {
    const w = World.create(502);
    only(w, 'hunting');
    for (const c of w.colonists) c.gear.weapon = { def: 'sword', q: 0, stuff: 'wood' };
    const [x, y] = near(w);
    const a = spawnHerd(w, 'hare')[0];
    Object.assign(a, { x, y, fromX: x, fromY: y, path: [], huntWanted: true });
    run(w, 8000);
    expect(a.gone).toBe(true);
  });

  it('死体は2日で腐り、15日で白骨になる（凍っていると進まない）', () => {
    expect(corpseStage(0)).toBe('fresh');
    expect(corpseStage(2.1)).toBe('rotten');
    expect(corpseStage(15)).toBe('bones');
    const w = World.create(503);
    w.nextWildAt = w.nextThreatAt = Infinity;
    const [x, y] = near(w);
    w.dropCorpse(x, y, 'corpse_deer');
    const s = w.items.get(w.idx(x, y))!;
    w.weather = { kind: 'heat', until: Infinity, offset: 30 };
    run(w, 3 * TICKS_PER_DAY);
    expect(corpseStage(s.keep!.corpse!.rot)).toBe('rotten');
    const f = World.create(504);
    f.nextWildAt = f.nextThreatAt = Infinity;
    f.weather = { kind: 'cold', until: Infinity, offset: -60 };
    const [fx, fy] = near(f);
    f.dropCorpse(fx, fy, 'corpse_deer');
    run(f, TICKS_PER_DAY);
    expect(f.items.get(f.idx(fx, fy))?.keep?.corpse?.rot).toBe(0);
  });

  it('5℃以下の冷蔵では死体の傷みが半分の速さになる', () => {
    const w = World.create(508);
    w.nextWildAt = w.nextThreatAt = Infinity;
    const [x, y] = near(w);
    w.dropCorpse(x, y, 'corpse_deer');
    w.tempAt = () => 3;
    expect(w.spoilRate(w.idx(x, y))).toBe(0.5);
    run(w, TICKS_PER_DAY / 2);
    expect(w.items.get(w.idx(x, y))!.keep!.corpse!.rot).toBeCloseTo(0.25, 2);
  });

  it('近くの人の死体を見ると気分が下がる（腐乱・白骨はより重く、数で重なる）', () => {
    const w = noTraits(World.create(509));
    const c = w.colonists[0];
    const [x, y] = near(w);
    Object.assign(c, { x, y, path: [] });
    const saw = () => activeThoughts(c).filter((t) => t.key.startsWith('saw'));
    w.dropCorpse(x + 3, y, 'corpse_deer');
    observeCorpses(c, w);
    expect(saw().length).toBe(0); // 動物の死体は気にしない
    w.dropCorpse(x + 9, y, 'corpse_human');
    observeCorpses(c, w);
    expect(saw().length).toBe(0); // 遠すぎる
    w.dropCorpse(x - 2, y, 'corpse_human');
    observeCorpses(c, w);
    const fresh = saw().find((t) => t.key === 'sawCorpse')!;
    expect(fresh.mood).toBeCloseTo(-0.04);
    w.dropCorpse(x, y + 2, 'corpse_human', undefined, 5);
    w.dropCorpse(x, y - 2, 'corpse_human', undefined, 15);
    w.dropCorpse(x + 2, y + 2, 'corpse_human');
    observeCorpses(c, w);
    const by = (k: string) => saw().find((t) => t.key === k)!;
    expect(by('sawCorpse').mood).toBeCloseTo(-0.06); // 2体
    expect(by('sawCorpse').label).toContain('×2');
    expect(by('sawRottenCorpse').mood).toBeLessThan(fresh.mood);
    expect(by('sawBones').mood).toBeLessThan(fresh.mood);
  });

  it('住人が亡くなると名前つきの死体が残る', () => {
    const w = World.create(505);
    const c = w.colonists[0];
    w.killColonist(c);
    const s = corpses(w, 'corpse_human');
    expect(s.length).toBe(1);
    expect(s[0].keep!.corpse!.name).toBe(c.name);
  });

  it('解体場（2×1）で新鮮な死体をお肉にする', () => {
    const w = World.create(506);
    only(w, 'cooking');
    const [x, y] = near(w);
    const b = w.addThing('butcher', x - 1, y - 1);
    expect(w.workSpotOf(b)).toBe(w.idx(x - 1, y)); // 下向き: 左のマスの下
    addBill(w, 'butcher_animal', 'until', 150);
    w.dropCorpse(x + 2, y + 2, 'corpse_deer');
    run(w, 6000);
    expect(corpses(w).length).toBe(0);
    expect(w.countItem('meat')).toBeGreaterThan(50); // 角鹿 49 × 2倍 × スキル補正
    expect(w.countItem('tanned')).toBeGreaterThan(15); // 角鹿（体格1.4）はなめし革 20 × 2倍 × スキル補正
  });

  it('腐った死体は解体しない・人の死体は目標数が0なら解体しない', () => {
    const w = World.create(507);
    only(w, 'cooking');
    const [x, y] = near(w);
    w.addThing('butcher', x - 1, y - 1);
    w.dropCorpse(x + 2, y + 2, 'corpse_deer', undefined, 3);
    w.dropCorpse(x - 2, y + 2, 'corpse_human', 'ガルド');
    run(w, 4000);
    expect(corpses(w).length).toBe(2);
    expect(w.countItem('meat') + w.countItem('humanmeat')).toBe(0);
  });

  it('生肉を食べると「生肉を食べた」。ほかの食べ物があればそちらを先に食べる', () => {
    const w = World.create(508);
    only(w, 'hauling');
    for (const [i, s] of [...w.items]) if (ITEM_BY_KEY[s.def].nutrition) w.items.delete(i);
    const [x, y] = near(w);
    const c = w.colonists[0];
    w.dropItem(x, y, 'meat', 30);
    w.dropItem(x + 1, y + 1, 'potato', 30);
    c.needs.food = 0.2;
    for (let i = 0; i < 3000 && c.needs.food < 0.5; i++) w.step();
    expect(w.countItem('potato')).toBeLessThan(30);
    expect(w.countItem('meat')).toBe(30);
    w.removeFree('potato', 999, undefined, false);
    c.needs.food = 0.2;
    for (let i = 0; i < 3000 && c.needs.food < 0.5; i++) w.step();
    expect(w.countItem('meat')).toBeLessThan(30);
    expect(c.thoughts.some((t) => t.key === 'ateRawMeat')).toBe(true);
  });

  it('人肉はぺこぺこでないと食べない。食べると「人肉を食べた」', () => {
    const w = World.create(509);
    only(w, 'hauling');
    for (const [i, s] of [...w.items]) if (ITEM_BY_KEY[s.def].nutrition) w.items.delete(i);
    const [x, y] = near(w);
    const c = w.colonists[0];
    w.dropItem(x, y, 'humanmeat', 30);
    c.needs.food = 0.2;
    run(w, 1500);
    expect(w.countItem('humanmeat')).toBe(30);
    c.needs.food = 0.1;
    for (let i = 0; i < 3000 && c.needs.food < 0.5; i++) w.step();
    expect(w.countItem('humanmeat')).toBeLessThan(30);
    const t = activeThoughts(c).find((t) => t.key === 'ateHumanMeat');
    expect(t?.mood).toBeLessThanOrEqual(-0.25);
  });

  it('人肉を使う設定のときだけ、人肉入りのステーキができる', () => {
    const w = World.create(510);
    only(w, 'cooking');
    addBill(w, 'steak', 'until', 1);
    const [x, y] = near(w);
    w.addThing('stove', x, y - 1);
    w.dropItem(x + 2, y + 2, 'humanmeat', 7);
    w.dropItem(x - 2, y + 2, 'potato', 3);
    run(w, 3000);
    expect(w.countItem('steak') + w.countItem('steak_h')).toBe(0);
    w.bills[0].allow = { '@meat': ['meat', 'humanmeat'], meat: ['meat', 'humanmeat'] };
    run(w, 6000);
    expect(w.countItem('steak_h')).toBe(1);
    expect(ITEM_BY_KEY.steak_h.human).toBe(true);
    expect(ITEM_BY_KEY.steak.mealTier).toBe('fine');
    expect(ITEM_BY_KEY.meatball.mealTier).toBe('simple');
  });

  it('火葬場: 火葬を指示した死体を運んで燃やす。再設置・梱包はできない', () => {
    const w = World.create(511);
    only(w, 'crafting');
    const [x, y] = near(w);
    const cr = w.addThing('crematorium', x - 1, y - 1);
    expect(w.canReinstall(cr)).toBe(false);
    expect(ITEM_BY_KEY['pack_crematorium']).toBeUndefined();
    w.dropCorpse(x + 2, y + 2, 'corpse_human', 'ガルド');
    w.dropCorpse(x - 2, y + 2, 'corpse_hare');
    corpses(w, 'corpse_human')[0].keep!.corpse!.order = 'cremate';
    run(w, 5000);
    expect(corpses(w, 'corpse_human').length).toBe(0);
    expect(corpses(w, 'corpse_hare').length).toBe(1); // 指示していない死体はそのまま
  });

  it('お墓: 掘ってから死体を埋葬し、1年で中身が土に還る', () => {
    const w = World.create(512);
    only(w, 'construct');
    for (const c of w.colonists) c.priorities.hauling = 2;
    const [x, y] = near(w);
    expect(w.placeProblem('grave', x, y)).toBeNull();
    w.placeBlueprint('grave', x, y);
    w.dropCorpse(x + 2, y + 2, 'corpse_human', 'ガルド');
    corpses(w)[0].keep!.corpse!.order = 'bury';
    run(w, 6000);
    const g = [...w.things.values()].find((t) => t.def === 'grave')!;
    expect(g.bp).toBeUndefined();
    expect(g.buried?.name).toBe('ガルド');
    expect(corpses(w).length).toBe(0);
    expect(w.canReinstall(g)).toBe(false);
    // セーブ→ロードしても中身はそのまま
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect([...b.things.values()].find((t) => t.def === 'grave')!.buried?.name).toBe('ガルド');
    g.buried!.at -= 60 * TICKS_PER_DAY;
    run(w, TICKS_PER_HOUR);
    expect(g.buried).toBeUndefined();
  });

  it('お墓は土の地面にだけ掘れる', () => {
    const w = World.create(513);
    const [x, y] = near(w);
    w.addThing('floor', x, y);
    expect(w.placeProblem('grave', x, y)).toMatch('土の地面');
  });

  it('死体の情報はセーブ→ロードで残る', () => {
    const w = World.create(514);
    const [x, y] = near(w);
    w.dropCorpse(x, y, 'corpse_human', 'ガルド', 1.5);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const s = b.items.get(b.idx(x, y))!;
    expect(s.keep?.corpse).toMatchObject({ name: 'ガルド', rot: 1.5 });
  });
});

import { BODY_BY_KEY } from '../src/data/bodies';
import { ANIMAL_BY_KEY, tameChance } from '../src/data/animals';
import { downAnimal, hurtAnimal } from '../src/sim/animals';
import { partsOf } from '../src/sim/health';

describe('生き物の体・トドメ・手なずけ', () => {
  /** 住人のそばの開けた場所 */
  const open = (w: World): [number, number] => {
    const c = w.colonists[0];
    for (let r = 3; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = c.x + dx, y = c.y + dy;
      let ok = true;
      for (let yy = -1; yy <= 1 && ok; yy++) for (let xx = -1; xx <= 1 && ok; xx++) ok = w.canPlace('table', x + xx, y + yy) && !w.items.has(w.idx(x + xx, y + yy));
      if (ok && w.path(w.idx(c.x, c.y), w.idx(x, y), false)) return [x, y];
    }
    throw new Error('no space');
  };
  const quiet = (w: World, work?: string) => {
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = Infinity;
    if (work) for (const c of w.colonists) for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = k === work ? 1 : 0;
  };
  const place = (u: { x: number; y: number; fromX: number; fromY: number; path: number[] }, x: number, y: number) => Object.assign(u, { x, y, fromX: x, fromY: y, path: [] });

  it('動物・魔物は種類ごとに違う体（部位）を持つ', () => {
    const w = World.create(601);
    quiet(w);
    const piyo = spawnStray(w, 'piyo')!, deer = spawnHerd(w, 'deer')[0];
    expect(partsOf(piyo.health).map((p) => p.key)).toContain('lwing');
    expect(partsOf(deer.health).map((p) => p.key)).toContain('hlleg');
    spawnRaid(w, 'monsters', 3);
    const slime = w.enemies.find((e) => e.def === 'slime')!, wolf = w.enemies.find((e) => e.def === 'wolf')!;
    expect(partsOf(slime.health).map((p) => p.key)).toEqual(['body', 'core']);
    expect(partsOf(wolf.health)).toBe(BODY_BY_KEY.quadruped.parts);
    spawnRaid(w, 'bandits', 1);
    expect(partsOf(w.enemies.find((e) => e.def === 'bandit')!.health)).toBe(BODY_BY_KEY.humanlike.parts);
  });

  it('急所（頭など）を壊されると即死し、痛みがひどいとダウンする', () => {
    const w = World.create(602);
    quiet(w);
    spawnRaid(w, 'bandits', 2);
    const [a, b] = w.enemies;
    w.hurtEnemy(a, 50, 'cut', 'head');
    expect(a.gone).toBe(true);
    expect([...w.items.values()].some((s) => s.def === 'corpse_human' && s.keep?.corpse?.name === a.name)).toBe(true);
    w.hurtEnemy(b, 30, 'bruise', 'lleg');
    w.hurtEnemy(b, 30, 'bruise', 'rleg');
    w.hurtEnemy(b, 30, 'bruise', 'larm');
    expect(b.state).toBe('raid'); // 痛み72（ダウンは75から）
    w.hurtEnemy(b, 10, 'bruise', 'rarm');
    expect(b.gone).toBeFalsy();
    expect(b.state).toBe('downed');
    // 動物: 脚を撃たれ続けるとダウン、胴を壊されると死ぬ
    const deer = spawnHerd(w, 'deer')[0];
    hurtAnimal(w, deer, 23, undefined, 'bruise');
    expect(deer.downed).toBeFalsy();
    for (const p of ['flleg', 'frleg', 'hlleg', 'hrleg', 'tail']) deer.health.injuries.push({ part: p, kind: 'bruise', dmg: 20 });
    hurtAnimal(w, deer, 1, undefined, 'bruise');
    expect(deer.downed).toBe(true);
    // 脚などに当たればちぎれるだけ。急所に当たれば死ぬ
    for (let k = 0; k < 10 && !deer.gone; k++) hurtAnimal(w, deer, 999, undefined, 'cut');
    expect(deer.gone).toBe(true);
  });

  it('ダウンした敵にトドメを指定すると、看守がトドメを刺して死体になる', () => {
    const w = World.create(603);
    quiet(w, 'warden');
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    const [x, y] = open(w);
    place(e, x, y);
    w.downEnemy(e);
    e.bleedAt = e.recoverAt = Infinity;
    e.finishWanted = true;
    run(w, 3000);
    expect(e.gone).toBe(true);
    expect([...w.items.values()].some((s) => s.def === 'corpse_human')).toBe(true);
  });

  it('ダウンした野生動物は弓がなくてもトドメを刺せる（家畜には指定できない）', () => {
    const w = World.create(604);
    quiet(w, 'hunting');
    for (const c of w.colonists) c.gear.weapon = null;
    const a = spawnHerd(w, 'deer')[0];
    const [x, y] = open(w);
    place(a, x, y);
    a.huntWanted = false;
    downAnimal(w, a);
    a.finishWanted = true;
    run(w, 3000);
    expect(a.gone).toBe(true);
    expect([...w.items.values()].some((s) => s.def === 'corpse_deer')).toBe(true);
    // 家畜は対象外
    const pet = spawnStray(w, 'piyo')!;
    pet.tame = true;
    place(pet, x, y);
    downAnimal(w, pet);
    pet.finishWanted = true;
    run(w, 2000);
    expect(pet.gone).toBeFalsy();
  });

  it('手なずけの成功率: 必要レベルちょうど25%、+1ごとに15%、+5で100%、足りなければ0', () => {
    expect(tameChance(3, 3)).toBeCloseTo(0.25);
    expect(tameChance(4, 3)).toBeCloseTo(0.4);
    expect(tameChance(7, 3)).toBeCloseTo(0.85);
    expect(tameChance(8, 3)).toBe(1);
    expect(tameChance(15, 3)).toBe(1);
    expect(tameChance(2, 3)).toBe(0);
  });

  it('手なずけは食性に合った餌を使う（失敗しても使う）。動物スキルが足りないと試さない', () => {
    const w = World.create(605);
    quiet(w, 'animals');
    const a = spawnHerd(w, 'deer')[0]; // 草食・必要Lv5
    const [x, y] = open(w);
    place(a, x, y);
    a.leaveAt = Infinity;
    a.tameWanted = true;
    for (const c of w.colonists) c.skills.animals.level = 4;
    run(w, 2000);
    expect(w.colonists.some((c) => c.job?.kind === 'tame')).toBe(false);
    const berries = w.countItem('berry');
    expect(berries).toBeGreaterThan(0);
    // ちょうど必要レベル（25%）: 何度か試し、試すたびにベリーを2個ずつ使う
    for (const c of w.colonists) c.skills.animals.level = 5;
    w.dropItem(x + 2, y, 'meat', 30); // 草食なのでお肉は使わない
    for (let k = 0; k < 30; k++) {
      for (const c of w.colonists) c.needs.food = 1; // おなかがすいてお肉を食べないように
      run(w, TICKS_PER_DAY / 60);
    }
    const used = berries - w.countItem('berry');
    expect(used).toBeGreaterThan(0);
    expect(used % 2).toBe(0);
    expect(w.countItem('meat')).toBe(30);
  });

  it('手なずけに失敗したら、その動物には2時間たつまで次を試さない', () => {
    const w = World.create(608);
    quiet(w, 'animals');
    const a = spawnHerd(w, 'boar')[0]; // 雑食・必要Lv6
    const [x, y] = open(w);
    place(a, x, y);
    a.leaveAt = Infinity;
    a.tameWanted = true;
    for (const c of w.colonists) c.skills.animals.level = 6; // 25%
    w.dropItem(x + 2, y, 'berry', 200);
    let tries = 0, last = -Infinity, minGap = Infinity;
    const origLog = w.onLog;
    w.onLog = (m: string) => origLog(m);
    for (let t = 0; t < TICKS_PER_DAY && !a.tame; t++) {
      const before = a.tameRetryAt;
      w.step();
      if (a.tameRetryAt !== before) {
        tries++;
        minGap = Math.min(minGap, w.tick - last);
        last = w.tick;
      }
    }
    expect(tries).toBeGreaterThan(0);
    if (tries > 1) expect(minGap).toBeGreaterThanOrEqual(2 * TICKS_PER_HOUR);
    expect(tries).toBeLessThanOrEqual(12);
  });

  it('肉食の動物はお肉でしか手なずけられず、草は食べない', () => {
    const w = World.create(606);
    quiet(w, 'animals');
    const fox = spawnHerd(w, 'fox')[0];
    expect(ANIMAL_BY_KEY.fox.diet).toBe('carnivore');
    const [x, y] = open(w);
    place(fox, x, y);
    fox.leaveAt = Infinity;
    fox.tameWanted = true;
    for (const c of w.colonists) c.skills.animals.level = 9; // +5 で必ず成功
    const berries = w.countItem('berry');
    run(w, 2000);
    expect(fox.tame).toBe(false);
    expect(w.countItem('berry')).toBe(berries);
    w.dropItem(x + 2, y, 'meat', 10);
    run(w, 3000);
    expect(fox.tame).toBe(true);
    expect([7, 4]).toContain(w.countItem('meat')); // 手なずけで3個（すぐ服従の調教をすればさらに3個）
    // 草は食べない
    fox.food = 0.2;
    const [hx, hy] = w.home();
    const pt: number[] = [];
    for (let yy = -6; yy <= 6; yy++) for (let xx = -6; xx <= 6; xx++) if (w.inBounds(hx + xx, hy + yy)) pt.push(w.idx(hx + xx, hy + yy));
    w.paintZone('pasture', pt);
    run(w, 3000);
    expect(fox.food).toBeLessThan(0.2);
  });

  it('古いセーブ（体力だけの敵・動物）を読み込むと体に変換される', () => {
    const w = World.create(607);
    quiet(w);
    spawnRaid(w, 'bandits', 1);
    const a = spawnHerd(w, 'deer')[0];
    const data = JSON.parse(JSON.stringify(w.serialize()));
    data.version = 21;
    for (const e of data.enemies) (delete e.health, (e.hp = 50), (e.maxHp = 100));
    for (const an of data.animals) (delete an.health, (an.hp = 40));
    const b = World.deserialize(data);
    const e = b.enemies[0], d = b.animals.find((x) => x.id === a.id)!;
    expect(e.health.injuries.length).toBe(1);
    expect(hpPct(e.health)).toBeLessThan(100);
    expect(e.health.body).toBeUndefined(); // 人型
    expect(d.health.body).toBe('quadruped');
    expect(hpPct(d.health)).toBeLessThan(100);
    expect((e as unknown as { hp?: number }).hp).toBeUndefined();
  });
});

import { ANIMALS, WILD_POP_BY_SEASON, habitatWeight } from '../src/data/animals';
import { STUFF_BY_KEY, inStuffGroup } from '../src/data/stuff';
import { isHostileAnimal, tickWildlife } from '../src/sim/animals';

describe('野生の動物の出入り・動物の格闘', () => {
  const calm = (w: World) => {
    w.nextThreatAt = w.nextEventAt = Infinity;
    w.enemies = [];
  };
  const spot = (w: World, dx: number): [number, number] => {
    const c = w.colonists[0];
    for (let r = 0; r < 20; r++) for (const s of [1, -1]) {
      const x = c.x + s * (dx + r), y = c.y;
      if (w.inBounds(x, y) && w.walkable(w.idx(x, y))) return [x, y];
    }
    throw new Error('no space');
  };
  const put = (u: { x: number; y: number; fromX: number; fromY: number; path: number[] }, [x, y]: [number, number]) => Object.assign(u, { x, y, fromX: x, fromY: y, path: [] });

  it('どのバイオーム・季節にも出てくる動物がいて、すべての動物はどこかに住んでいる', () => {
    for (const b of BIOMES) for (let s = 0; s < 4; s++) expect(ANIMALS.some((d) => habitatWeight(d, b.key, s) > 0)).toBe(true);
    for (const d of ANIMALS.filter((a) => !a.summon && a.diet !== 'mana')) expect(BIOMES.some((b) => (d.habitat[b.key] ?? 0) > 0)).toBe(true);
    expect(ANIMALS.length).toBeGreaterThanOrEqual(20);
  });

  it('開拓をはじめたときから野生の動物がいて、日ごとに入れ替わりながら季節の目安くらいの数になる', () => {
    const w = World.create(901);
    calm(w);
    expect(w.animals.filter((a) => !a.tame).length).toBeGreaterThan(3);
    const first = new Set(w.animals.map((a) => a.id));
    let max = 0;
    for (let d = 0; d < 6; d++) {
      run(w, TICKS_PER_DAY);
      max = Math.max(max, w.animals.length);
    }
    // 春の目安（16前後）を大きく超えない・最初の動物は数日で去っている
    expect(max).toBeLessThanOrEqual(Math.round(WILD_POP_BY_SEASON[0] * 1.25) + 4);
    expect(w.animals.length).toBeGreaterThan(5);
    expect(w.animals.filter((a) => first.has(a.id)).length).toBeLessThan(first.size / 3);
  });

  it('冬は野生の動物が少ない', () => {
    const w = World.create(902);
    calm(w);
    w.animals = [];
    w.tick = 45 * TICKS_PER_DAY; // 冬
    for (let k = 0; k < 200; k++) tickWildlife(w);
    expect(w.animals.length).toBeLessThanOrEqual(Math.round(WILD_POP_BY_SEASON[3] * 1.25) + 4);
  });

  it('気性の荒い動物は攻撃されると怒って反撃してくる', () => {
    const w = World.create(903);
    calm(w);
    w.nextWildAt = Infinity;
    w.animals = [];
    const c = w.colonists[0];
    const a = spawnHerd(w, 'tiger')[0];
    w.animals = [a];
    put(a, spot(w, 3));
    hurtAnimal(w, a, 3, c);
    expect(isHostileAnimal(w, a)).toBe(true);
    const hp = c.needs.hp;
    run(w, 1500);
    expect(c.needs.hp < hp || a.gone || a.downed || c.downed).toBe(true);
  });

  it('おとなしい動物は攻撃されると逃げる', () => {
    const w = World.create(904);
    calm(w);
    w.nextWildAt = Infinity;
    const a = spawnHerd(w, 'hare')[0];
    put(a, spot(w, 3));
    hurtAnimal(w, a, 1, w.colonists[0]);
    expect(isHostileAnimal(w, a)).toBe(false);
    expect(a.fleeUntil).toBeGreaterThan(w.tick);
  });

  it('おなかのすいた捕食者は小さい野生の動物を狩って食べる', () => {
    const w = World.create(905);
    calm(w);
    w.nextWildAt = Infinity;
    w.animals = [];
    const wolf = spawnHerd(w, 'graywolf')[0];
    const hare = spawnHerd(w, 'hare')[0];
    w.animals = [wolf, hare];
    put(wolf, spot(w, 12));
    put(hare, spot(w, 15));
    hare.leaveAt = wolf.leaveAt = Infinity;
    wolf.food = 0.1;
    run(w, 3000);
    expect(hare.gone).toBe(true);
    expect(wolf.food).toBeGreaterThan(0.8);
  });

  it('戦える家畜は襲撃してきた敵と戦う', () => {
    const w = World.create(906);
    calm(w);
    w.nextWildAt = Infinity;
    w.animals = [];
    const boar = spawnHerd(w, 'boar')[0];
    w.animals = [boar];
    boar.tame = true;
    boar.name = 'ぶー';
    put(boar, spot(w, 2));
    spawnRaid(w, undefined, 1);
    const e = w.enemies[0];
    put(e, spot(w, 5));
    e.leaveAt = Infinity;
    for (const k of w.colonists) k.downed = true;
    run(w, 600);
    expect(boar.fightId === e.id || e.state !== 'raid' || hpPct(e.health) < 100).toBe(true);
  });

  it('命令モードの住人は動物を攻撃できる', () => {
    const w = World.create(907);
    calm(w);
    w.nextWildAt = Infinity;
    w.animals = [];
    const c = w.colonists[0];
    setDrafted(c, w, true);
    c.gear.weapon = { def: 'sword', q: 0, stuff: 'wood' };
    const a = spawnHerd(w, 'deer')[0];
    w.animals = [a];
    put(a, spot(w, 3));
    a.leaveAt = Infinity;
    c.order = { kind: 'attack', id: a.id };
    run(w, 600);
    expect(hpPct(a.health) < 100 || a.gone).toBe(true);
  });
});

describe('見た目（髪型・顔・耳・体つき）', () => {
  it('同じシード・IDなら同じ見た目。性別に合った候補から選ばれる', async () => {
    const { rollLook } = await import('../src/sim/looks');
    const { HAIR_BY_KEY, EYES_BY_KEY, EAR_SHAPES } = await import('../src/data/looks');
    const { SPECIES_BY_KEY } = await import('../src/data/species');
    expect(rollLook(5, 9, 'neko', 'female')).toEqual(rollLook(5, 9, 'neko', 'female'));
    for (let id = 0; id < 200; id++) {
      for (const sp of ['neko', 'kitsune', 'usagi', 'inu']) {
        const g = id % 2 ? 'male' : 'female';
        const l = rollLook(123, id, sp, g);
        expect(l.fem).toBe(g === 'female');
        expect(HAIR_BY_KEY[l.hair].w[l.fem ? 0 : 1]).toBeGreaterThan(0);
        expect(EYES_BY_KEY[l.eyes].w[l.fem ? 0 : 1]).toBeGreaterThan(0);
        expect(EAR_SHAPES[l.ear]).toBeDefined();
        expect(SPECIES_BY_KEY[sp].ears.some(([k]) => k === l.ear)).toBe(true);
        expect(SPECIES_BY_KEY[sp].hairColors).toContain(l.hairColor);
      }
    }
  });

  it('住人は見た目を持ち、セーブ・ロードで変わらない。古いセーブは乱数を使わずに補う', () => {
    const a = World.create(77);
    for (const c of a.colonists) expect(c.look.fem).toBe(c.gender === 'female');
    const b = World.deserialize(JSON.parse(JSON.stringify(a.serialize())));
    expect(b.colonists.map((c) => c.look)).toEqual(a.colonists.map((c) => c.look));
    const old = JSON.parse(JSON.stringify(a.serialize()));
    old.version = 23;
    for (const c of old.colonists) delete c.look;
    const o = World.deserialize(old);
    expect(o.colonists.map((c) => c.look)).toEqual(a.colonists.map((c) => c.look));
    expect(o.rng.next()).toBe(b.rng.next());
  });

  it('捕虜が仲間になっても見た目はそのまま', async () => {
    const { recruitPrisoner } = await import('../src/sim/enemies');
    const { rollLook, genderFromSeed } = await import('../src/sim/looks');
    const w = World.create(31);
    const [x, y] = w.home();
    const e = { id: w.nextId++, def: 'bandit', name: 'テスト', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [], health: { injuries: [], blood: 1, lost: {} }, weapon: null, armor: null, state: 'prisoner', group: 0, targetId: 0, cooldown: 0, bleedAt: 0, recoverAt: 0, tended: true, captureWanted: false, carriedBy: 0, bedId: 0, leaveAt: 0, emote: null, species: 'kitsune', faction: 'kurozume' } as never;
    w.enemies.push(e);
    const c = recruitPrisoner(w, e);
    const g = genderFromSeed(31, (e as { id: number }).id);
    expect(c.gender).toBe(g);
    expect(c.look).toEqual(rollLook(31, (e as { id: number }).id, 'kitsune', g));
  });

  it('捕虜の素性（年齢・スキル・特性）は捕虜のときに見えるもののまま仲間になる。素性を見ても乱数は進まない', async () => {
    const { recruitPrisoner, enemyProfile } = await import('../src/sim/enemies');
    const w = World.create(32);
    const [x, y] = w.home();
    const e = { id: w.nextId++, def: 'bandit', name: 'テスト', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [], health: { injuries: [], blood: 1, lost: {} }, weapon: null, armor: null, state: 'prisoner', group: 0, targetId: 0, cooldown: 0, bleedAt: 0, recoverAt: 0, tended: true, captureWanted: false, carriedBy: 0, bedId: 0, leaveAt: 0, emote: null, species: 'inu', faction: 'kurozume' } as never;
    w.enemies.push(e);
    const before = w.rng.state;
    const p = enemyProfile(w, e);
    expect(enemyProfile(w, e)).toEqual(p);
    expect(w.rng.state).toBe(before);
    expect(p.age).toBeGreaterThanOrEqual(16);
    const c = recruitPrisoner(w, e);
    expect([c.gender, c.age, c.birthday, c.traits]).toEqual([p.gender, p.age, p.birthday, p.traits]);
    expect(c.skills).toEqual(p.skills);
  });
});

import { rollTraits, rollTraitsWith, traitsClash, addTrait, romanceOk, applyTraitThoughts } from '../src/sim/traits';
import { TRAITS, TRAIT_BY_KEY } from '../src/data/traits';
import { Rng } from '../src/core/rng';
import { moodTarget, workSpeed } from '../src/sim/colonist';
import { shouldDown } from '../src/sim/health';
import { opinion as opinionOf } from '../src/sim/social';

describe('特性', () => {
  it('自然に生まれる特性は2〜6個で、3か4が多い。同じ系統・反対の特性は同時に持たない', () => {
    const counts = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const t = rollTraitsWith(new Rng(i * 7919 + 1));
      counts[t.length]++;
      for (let a = 0; a < t.length; a++) for (let b = a + 1; b < t.length; b++) expect(traitsClash(t[a], t[b])).toBe(false);
    }
    expect(counts[0] + counts[1] + counts[7]).toBe(0);
    expect((counts[3] + counts[4]) / 4000).toBeGreaterThan(0.6);
    expect(counts[2]).toBeGreaterThan(200);
    expect(counts[6]).toBeGreaterThan(50);
    for (const t of TRAITS) for (const k of t.conflicts ?? []) expect(TRAIT_BY_KEY[k], k).toBeTruthy();
  });

  it('特性はシードとIDで決まり、ワールドの乱数を使わない。古いセーブにはロード時に付く', () => {
    const w = World.create(901);
    for (const c of w.colonists) expect(c.traits).toEqual(rollTraits(w.seed, c.id));
    const d = w.serialize() as unknown as { version: number; colonists: Partial<Colonist>[] };
    d.version = 25;
    for (const c of d.colonists) delete c.traits;
    const rng = w.rng.state;
    const l = World.deserialize(JSON.parse(JSON.stringify(d)));
    expect(l.rng.state).toBe(rng);
    for (const c of l.colonists) expect(c.traits.length).toBeGreaterThanOrEqual(2);
  });

  it('数の上限なく足せ、同じ系統は入れ替わる', () => {
    const w = noTraits(World.create(902));
    const c = w.colonists[0];
    for (const t of ['lazy', 'optimist', 'tough', 'nimble', 'kind', 'quickSleeper', 'loner', 'animalLover']) addTrait(c, t);
    expect(c.traits.length).toBe(8);
    addTrait(c, 'industrious');
    expect(c.traits).not.toContain('lazy');
    addTrait(c, 'abrasive');
    expect(c.traits).not.toContain('kind');
  });

  it('作業速度・気分・ダメージ・ダウンに効く', () => {
    const w = noTraits(World.create(903));
    const c = w.colonists[0];
    const base = workSpeed(c, 'construction');
    c.traits = ['hardWorker'];
    expect(workSpeed(c, 'construction') / base).toBeCloseTo(1.2);
    c.traits = [];
    const m0 = moodTarget(c, w);
    c.traits = ['depressive'];
    expect(moodTarget(c, w) - m0).toBeCloseTo(-0.12);
    // 神経: 悪い思いの強さ
    const line = [{ key: 'insulted', label: '悪口', mood: -0.06 }];
    c.traits = ['ironWilled'];
    expect(applyTraitThoughts(c, line)[0].mood).toBeCloseTo(-0.03);
    c.traits = ['psychopath'];
    expect(applyTraitThoughts(c, [{ key: 'colonistDied', label: '', mood: -0.08 }]).length).toBe(0);
    // ひ弱は痛み40でダウン
    c.traits = ['wimp'];
    w.hurtColonist(c, 25, 'bruise', 'lleg');
    w.hurtColonist(c, 25, 'bruise', 'rleg');
    expect(shouldDown(c)).toBe(true);
    // 頑丈はダメージ半分
    const d = w.colonists[1];
    d.traits = ['tough'];
    w.hurtColonist(d, 10, 'bruise', 'torso');
    expect(d.health.injuries[0].dmg).toBeCloseTo(5);
  });

  it('容姿は好感度に、恋愛対象の特性は恋人になれる相手に効く', () => {
    const w = noTraits(World.create(904));
    const [a, b] = w.colonists;
    a.gender = 'female';
    b.gender = 'female';
    expect(romanceOk(a, b)).toBe(false);
    a.traits = ['gay'];
    b.traits = ['bisexual'];
    expect(romanceOk(a, b)).toBe(true);
    b.traits = ['asexual'];
    expect(romanceOk(a, b)).toBe(false);
    const v = opinionOf(a, b);
    b.traits = ['beautiful'];
    expect(opinionOf(a, b) - v).toBe(20);
    a.traits = ['misogynist'];
    expect(opinionOf(a, b) - v).toBe(-5);
  });
});

import { CROP_BY_KEY, cropGrowthMult, cropYieldMult, PADDY_FERTILITY } from '../src/data/crops';
import { MEALS, MEAL_BY_KEY } from '../src/data/foods';
import { canZone } from '../src/sim/zones';
import { allocateDelivered } from '../src/sim/world';

describe('作物と料理の整理', () => {
  const only = (w: World, work: string) => {
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = Infinity;
    for (const c of w.colonists) for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = k === work ? 1 : 0;
  };

  it('肥沃度の効き方: じゃがいもは土地を選ばず、米は肥沃度で速さと量が上がる', () => {
    const potato = CROP_BY_KEY.potato, wheat = CROP_BY_KEY.wheat, rice = CROP_BY_KEY.rice;
    expect(cropGrowthMult(potato, 0.5)).toBeGreaterThan(0.8);
    expect(cropGrowthMult(potato, 1.4)).toBeLessThan(1.2);
    expect(cropGrowthMult(wheat, 0.5)).toBeCloseTo(0.5);
    expect(cropGrowthMult(rice, 1.4)).toBeGreaterThan(cropGrowthMult(wheat, 1.4));
    expect(cropGrowthMult(rice, PADDY_FERTILITY)).toBeGreaterThan(cropGrowthMult(rice, 1.4));
    expect(cropYieldMult(rice, PADDY_FERTILITY)).toBeGreaterThan(1.3);
    expect(cropYieldMult(potato, 1.4)).toBe(1);
  });

  it('浅瀬は畑にでき、米だけ育つ。薬草・カカオ・マナベリー・木は研究が要る', () => {
    const w = World.create(901);
    const [x, y] = fertileNear(w, 1)[0];
    const i = w.idx(x, y);
    w.map.tiles[i] = 1; // 浅瀬
    expect(canZone(w, 'farm', i)).toBe(true);
    expect(w.canSow('rice', i)).toBe(true);
    expect(w.canSow('potato', i)).toBe(false);
    const j = w.idx(...fertileNear(w, 2)[1]);
    expect(w.canSow('potato', j)).toBe(true);
    for (const k of ['herb', 'cacao', 'manaberry', 'tree']) {
      expect(w.canSow(k, j)).toBe(false);
      w.research.done.push(CROP_BY_KEY[k].research!);
      expect(w.canSow(k, j)).toBe(true);
    }
  });

  it('植林した木は育つと伐採（収穫）で木材35前後', () => {
    const w = World.create(902);
    only(w, 'growing');
    w.research.done.push('forestry');
    const tiles = fertileNear(w, 1).map(([x, y]) => w.idx(x, y));
    w.paintZone('farm', tiles);
    w.setZoneCrop(w.zoneAt(tiles[0])!, 'tree');
    const [x, y] = w.xy(tiles[0]);
    w.addThing('crop_tree', x, y, { growth: 1 });
    for (const c of w.colonists) c.skills.plants.level = 7; // 0.8 + 7*0.03 ≒ 1
    const before = w.countItem('wood');
    run(w, 2500);
    const got = w.countItem('wood') - before;
    expect(got).toBeGreaterThanOrEqual(30);
    expect(got).toBeLessThanOrEqual(40);
  });

  it('材料の分類: 決まった材料を先に、「野菜（何でも）」は残りから数える', () => {
    // 炊き込みご飯: 米5・野菜2（何でも）・肉3
    const ing = MEAL_BY_KEY.takikomi.ingredients;
    expect(allocateDelivered(ing, { rice: 6, meat: 3 })).toEqual({ rice: 5, meat: 3, '@veg': 1 });
    expect(allocateDelivered(ing, { rice: 5, potato: 2 })).toEqual({ rice: 5, meat: 0, '@veg': 2 });
    const w = World.create(903);
    w.items.clear();
    const c = w.colonists[0];
    w.dropItem(c.x, c.y, 'rice', 5);
    w.dropItem(c.x + 1, c.y, 'meat', 3);
    expect(w.canMake(ing)).toBe(false); // 米5は米の枠で使うので野菜が足りない
    w.dropItem(c.x + 2, c.y, 'wheat', 2);
    expect(w.canMake(ing)).toBe(true);
    expect(w.canMake({ '@fruit': 1 })).toBe(false);
  });

  it('野菜スープはどの野菜でも作れる（小麦・米でも）', () => {
    const w = World.create(904);
    only(w, 'cooking');
    addBill(w, 'soup', 'until', 2);
    w.items.clear();
    const [sx, sy] = fertileNear(w, 1)[0];
    w.addThing('stove', sx, sy);
    const c = w.colonists[0];
    w.dropItem(c.x, c.y, 'wheat', 10);
    w.dropItem(c.x + 1, c.y, 'rice', 10);
    for (const col of w.colonists) col.needs.food = 1;
    run(w, 4000);
    expect(w.countItem('soup')).toBe(2);
    expect(w.countItem('wheat') + w.countItem('rice')).toBe(0);
  });

  it('石臼で小麦5→小麦粉4。小麦粉は傷まない', () => {
    expect(ITEM_BY_KEY.flour.spoilDays).toBeUndefined();
    const w = World.create(905);
    only(w, 'cooking');
    addBill(w, 'flour', 'until', 4);
    w.items.clear();
    const [sx, sy] = fertileNear(w, 1)[0];
    w.addThing('millstone', sx, sy);
    const c = w.colonists[0];
    w.dropItem(c.x, c.y, 'wheat', 12);
    run(w, 3000);
    expect(w.countItem('flour')).toBe(4);
    expect(w.countItem('wheat')).toBe(7);
  });

  it('料理は4分類。肉を使う料理には人肉版がある', () => {
    const tiers = new Set(MEALS.map((m) => m.tier));
    expect([...tiers].sort()).toEqual(['dessert', 'fine', 'lavish', 'simple']);
    for (const m of MEALS) {
      expect(ITEM_BY_KEY[m.key].mealTier).toBe(m.tier);
      const meat = 'meat' in m.ingredients;
      expect(!!ITEM_BY_KEY[`${m.key}_h`]?.human).toBe(meat);
    }
    expect(MEAL_BY_KEY.curry.tier).toBe('lavish');
    expect(MEAL_BY_KEY.omurice.tier).toBe('lavish');
  });

  it('デザートは食事にはせず、おやつとして1日1回食べると気分と娯楽が上がる', () => {
    const w = World.create(906);
    only(w, 'none');
    w.items.clear();
    const c = w.colonists[0];
    w.dropItem(c.x + 2, c.y, 'pudding', 3);
    // ほかの住人は今日はもうおやつを食べたことに
    for (const o of w.colonists) if (o !== c) o.thoughts.push({ key: 'dessert', until: Infinity });
    c.needs.food = 0.25;
    c.needs.joy = 1;
    run(w, 600);
    expect(w.countItem('pudding')).toBe(3); // 食事には食べない
    c.needs.food = 0.9;
    c.needs.joy = 0.3;
    const j = findJoy(c, w);
    expect(j?.kind).toBe('eat');
    expect(j?.def).toBe('snack');
    w.resetJobs();
    c.job = j;
    for (const k of j!.reserve) w.reservations.set(k, c.id);
    const joy = c.needs.joy;
    run(w, 600);
    expect(w.countItem('pudding')).toBe(2);
    expect(c.thoughts.find((t) => t.key === 'dessert')?.label).toBe('おやつにプリンを食べた');
    expect(c.needs.joy).toBeGreaterThan(joy);
    expect(findJoy(c, w)?.def).not.toBe('snack'); // 今日はもう食べた
  });

  it('v26以前のセーブ: 香草シチューは肉じゃがに、作りかけの料理は材料を戻す', () => {
    const w = World.create(907);
    const c = w.colonists[0];
    const [sx, sy] = fertileNear(w, 1)[0];
    const st = w.addThing('stove', sx, sy);
    st.craft = { recipe: 'bread', delivered: { wheat: 4 }, progress: 0.5 };
    w.dropItem(c.x + 3, c.y, 'nikujaga', 2);
    const raw = JSON.parse(JSON.stringify(w.serialize()).replaceAll('"nikujaga"', '"herbstew"'));
    raw.version = 26;
    const b = World.deserialize(raw);
    expect(b.countItem('nikujaga')).toBe(2);
    expect(b.things.get(st.id)!.craft).toBeUndefined();
    expect(b.countItem('wheat')).toBeGreaterThanOrEqual(4);
  });
});

import { goWild, initTame, sleepTime, tameAnimal, trainLv } from '../src/sim/animals';
import { trainChance, OBEDIENCE_DECAY_DAYS, TRAIN_INTERVAL_DAYS } from '../src/data/animals';
import { dueTraining } from '../src/sim/jobs';

describe('家畜の世話と調教', () => {
  function pet(w: World, key = 'dog') {
    const a = spawnStray(w, key)!;
    tameAnimal(w, a);
    a.food = 1;
    a.path = [];
    const [hx, hy] = w.home();
    a.x = a.fromX = hx + 2;
    a.y = a.fromY = hy + 2;
    return a;
  }

  it('手なずけると服従3・ほかは0、調教は服従だけオン、ゾーンは放牧', () => {
    const w = World.create(40);
    const a = pet(w);
    expect(a.train).toEqual({ obedience: 3, combat: 0, clean: 0, growth: 0 });
    expect(a.trainOn).toEqual({ obedience: true, combat: false, clean: false, growth: false });
    expect(a.zone).toBe('pasture');
  });

  it('成功率: 難易度ちょうど15%・1レベルごとに±5%', () => {
    expect(trainChance(3, 3)).toBeCloseTo(0.15);
    expect(trainChance(5, 3)).toBeCloseTo(0.25);
    expect(trainChance(1, 3)).toBeCloseTo(0.05);
    expect(trainChance(0, 3)).toBe(0);
    expect(trainChance(20, 0)).toBe(1);
  });

  it('服従は約10日で1下がり、0になると野生に帰る', () => {
    const w = World.create(41);
    const a = pet(w);
    a.trainOn!.obedience = false;
    a.train!.obedience = 1;
    a.obeyDecay = 1 - 100 / (OBEDIENCE_DECAY_DAYS * TICKS_PER_DAY);
    run(w, 120);
    expect(a.tame).toBe(false);
    expect(a.name).toBe('');
  });

  it('住人が餌を持って調教し、項目ごとに半日あける。成功すると段階が上がる', async () => {
    const w = World.create(42);
    const a = pet(w, 'piyo');
    for (const c of w.colonists) {
      c.priorities.animals = 1;
      c.skills.animals.level = 20; // 成功率100%
    }
    a.trainOn!.clean = true;
    a.train!.obedience = 4;
    expect(dueTraining(w, a)).toBe('obedience');
    // 餌がないと調教しない（はじめの食料は片付ける。住人は満腹にしておく）
    const { FEED_VALUE } = await import('../src/data/animals');
    for (const [i, st] of [...w.items]) if (FEED_VALUE[st.def]) w.items.delete(i);
    for (const c of w.colonists) c.needs.food = 1;
    run(w, TICKS_PER_HOUR);
    expect(a.train!.obedience).toBe(4);
    // 餌（小麦2個×2回）を用意すると調教し、使った分だけ減る
    const c0 = w.colonists[0];
    w.dropItem(c0.x, c0.y, 'wheat', 10);
    run(w, TICKS_PER_DAY / 4);
    expect(w.countItem('wheat')).toBe(6);
    expect(a.train!.obedience).toBe(5);
    expect(a.train!.clean).toBe(1);
    expect((a.trainAt!.clean ?? 0) - w.tick).toBeGreaterThan(0);
    expect((a.trainAt!.clean ?? 0) - w.tick).toBeLessThanOrEqual(TRAIN_INTERVAL_DAYS * TICKS_PER_DAY);
    expect(dueTraining(w, a)).toBe(null);
  });

  it('服従も5なら調教しない（下がったらまた調教する）', () => {
    const w = World.create(48);
    const a = pet(w);
    a.train!.obedience = 5;
    expect(dueTraining(w, a)).toBe(null);
    a.train!.obedience = 4;
    expect(dueTraining(w, a)).toBe('obedience');
  });

  it('発育で部位の耐久と産物の量が増える', async () => {
    const { partMax } = await import('../src/sim/health');
    const { syncGrowth, produceCount } = await import('../src/sim/animals');
    const w = World.create(43);
    const a = pet(w, 'cow');
    const before = partMax(a.health, 'torso');
    a.train!.growth = 5;
    syncGrowth(a);
    expect(partMax(a.health, 'torso')).toBeCloseTo(before * 2);
    expect(produceCount(w, a, 8)).toBe(16);
  });

  it('夜は寝床で眠り、家畜のベッドなら眠気の回復が早い', () => {
    const w = World.create(44);
    const a = pet(w, 'piyo');
    const [hx, hy] = w.home();
    const bed = w.addThing('animalbed', hx + 3, hy + 3);
    w.tick = Math.ceil(w.tick / TICKS_PER_DAY) * TICKS_PER_DAY + 22.5 * TICKS_PER_HOUR;
    expect(sleepTime(w)).toBe(true);
    a.rest = 0.3;
    run(w, TICKS_PER_HOUR * 2);
    expect(a.bedId).toBe(bed.id);
    expect(a.asleep).toBe(true);
    expect(a.x).toBe(bed.x);
    expect(a.rest!).toBeGreaterThan(0.4);
  });

  it('共闘: 主人の徴兵中はそばに寄って待機する', () => {
    const w = World.create(45);
    const a = pet(w, 'dog');
    const m = w.colonists[0];
    a.master = m.id;
    a.train!.combat = 1;
    const [hx, hy] = w.home();
    a.x = a.fromX = hx + 10;
    a.y = a.fromY = hy + 10;
    setDrafted(m, w, true);
    run(w, 1200);
    expect(Math.max(Math.abs(a.x - m.x), Math.abs(a.y - m.y))).toBeLessThanOrEqual(3);
  });

  it('清潔5なら床を汚さない', async () => {
    const w = World.create(46);
    const a = pet(w, 'cow');
    a.train!.clean = 5;
    const [hx, hy] = w.home();
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) w.addThing('floor', hx + x, hy + y);
    a.zone = 'none';
    w.filth.clear();
    w.colonists = [];
    run(w, TICKS_PER_DAY / 2);
    expect(w.filth.size).toBe(0);
  });

  it('古いセーブの家畜は服従3で読み込む', () => {
    const w = World.create(47);
    const a = pet(w);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    const sa = d.animals.find((x: { id: number }) => x.id === a.id);
    delete sa.train;
    delete sa.trainOn;
    d.version = 27;
    const b = World.deserialize(d);
    expect(trainLv(b.animals.find((x) => x.id === a.id)!, 'obedience')).toBe(3);
    void initTame;
    void goWild;
  });
});

describe('衣服', () => {
  it('はじめの住人は見た目のふだん着と下着を着ていて、快適温度は種族＋衣服で決まる', async () => {
    const { comfortRange } = await import('../src/sim/apparel');
    const { SPECIES_BY_KEY } = await import('../src/data/species');
    const w = World.create(61);
    for (const c of w.colonists) {
      expect(c.gear.under).not.toBeNull();
      expect(c.gear.top).not.toBeNull();
      const [lo, hi] = comfortRange(c);
      const bare = SPECIES_BY_KEY[c.species].comfort;
      expect(lo).toBeLessThan(bare[0]);
      // 全部脱ぐと素の範囲
      for (const s of ['head', 'top', 'bottom', 'under', 'accessory'] as const) c.gear[s] = null;
      expect(comfortRange(c)).toEqual(bare);
      expect(hi).toBeGreaterThan(0);
    }
  });

  it('はじめの服は簡素な衣類からばらばらに選ばれ、同じシードとIDなら同じ', async () => {
    const { dressStarter } = await import('../src/sim/apparel');
    const { APPAREL } = await import('../src/data/apparel');
    const tops = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      const w = World.create(seed);
      for (const c of w.colonists) {
        for (const s of ['head', 'top', 'bottom', 'under'] as const) {
          const g = c.gear[s];
          if (g) expect(APPAREL.find((a) => a.key === g.def)?.tier).toBe('simple');
        }
        tops.add(c.gear.top!.def);
        const before = JSON.stringify(c.gear);
        dressStarter(c, w.seed);
        expect(JSON.stringify(c.gear)).toBe(before);
      }
    }
    expect(tops.size).toBeGreaterThan(3);
  });

  it('ワンピースは上と下をふさぎ、上だけ着ると脱いで落とす。性別の合わない服は着ない', async () => {
    const { putOn, coveredBy, emptyGear } = await import('../src/sim/apparel');
    const { canWear, GEAR_BY_KEY } = await import('../src/data/gear');
    const w = World.create(62);
    const c = w.colonists[0];
    c.gear = emptyGear();
    putOn(c, { def: 'blouse', q: 0 });
    putOn(c, { def: 'skirt', q: 0 });
    const off = putOn(c, { def: 'onepiece', q: 0 });
    expect(off.map((g) => g.def).sort()).toEqual(['blouse', 'skirt']);
    expect(c.gear.top?.def).toBe('onepiece');
    expect(c.gear.bottom).toBeNull();
    expect(coveredBy(c, 'bottom')).toBe('top');
    expect(putOn(c, { def: 'pants', q: 0 }).map((g) => g.def)).toEqual(['onepiece']);
    expect(canWear(GEAR_BY_KEY.onepiece, 'male')).toBe(false);
    expect(canWear(GEAR_BY_KEY.onepiece, 'female')).toBe(true);
    expect(canWear(GEAR_BY_KEY.hoodie, 'male')).toBe(true);
  });

  it('寒いと「さむい」、厚着をすれば平気。暑すぎると「うだるように暑い」', async () => {
    const { putOn, emptyGear } = await import('../src/sim/apparel');
    const w = World.create(63);
    const c = w.colonists[0];
    c.species = 'inu'; // 素の快適温度 10〜31
    c.gear = emptyGear();
    c.env = { temp: 0, indoor: false, dark: false };
    expect(activeThoughts(c, w).some((t) => t.key === 'cold')).toBe(true);
    putOn(c, { def: 'duffle', q: 0 });
    putOn(c, { def: 'woolpants', q: 0 });
    expect(activeThoughts(c, w).some((t) => t.key === 'cold' || t.key === 'freezing')).toBe(false);
    c.env = { temp: 45, indoor: false, dark: false };
    expect(activeThoughts(c, w).some((t) => t.key === 'scorching')).toBe(true);
  });

  it('裁縫台で研究済みの服を作り、住人が着替える', async () => {
    const { orderEquip } = await import('../src/sim/colonist');
    const w = World.create(64);
    w.research.done.push('cotton', 'sewing', 'apparel1');
    const [hx, hy] = w.home();
    const th = w.addThing('sewbench', hx + 2, hy - 2);
    expect(th).toBeTruthy();
    w.dropItem(hx, hy + 2, 'cotton', 200);
    addBill(w, 'hoodie', 'until', 1);
    for (const k of w.colonists) k.priorities.crafting = 1;
    run(w, TICKS_PER_DAY);
    const at = [...w.items.entries()].find(([, s]) => s.def === 'hoodie');
    expect(at).toBeTruthy();
    const c = w.colonists[0];
    const old = c.gear.top!.def;
    orderEquip(c, w, at![0]);
    run(w, 3000);
    expect(c.gear.top?.def).toBe('hoodie');
    expect([...w.items.values()].some((s) => s.def === old)).toBe(true);
  });

  it('v28のセーブを読むと、住人ははじめの服を着ている', () => {
    const a = World.create(65);
    const d = JSON.parse(JSON.stringify(a.serialize()));
    d.version = 28;
    for (const c of d.colonists) c.gear = { weapon: c.gear.weapon, armor: null, accessory: null };
    const b = World.deserialize(d);
    b.colonists.forEach((c, i) => {
      expect(c.gear.under).not.toBeNull();
      expect(c.gear.top).not.toBeNull();
      // 新しく始めたときと同じ服（シードとIDで決まる）
      const { weapon: _w, ...clothes } = a.colonists[i].gear;
      expect(c.gear).toMatchObject(clothes);
    });
  });
});

import { maxHp } from '../src/data/things';
import { HOME_RADIUS } from '../src/sim/home';

describe('コロニーゾーン・耐久度・壁破り', () => {
  it('建築・ゾーンを置くとコロニーゾーンが自動で広がる（自動拡張オフなら広がらない）', () => {
    const w = World.create(60);
    const [hx, hy] = w.home();
    expect(w.homeArea.some((v) => v)).toBe(false);
    expect(w.placeBlueprint('wall', hx + 3, hy)).toBe(true);
    expect(w.inHome(w.idx(hx + 3 + HOME_RADIUS, hy))).toBe(true);
    expect(w.inHome(w.idx(hx + 3 + HOME_RADIUS + 1, hy))).toBe(false);
    const far = [hx - 20, hy - 20] as const;
    w.map.tiles[w.idx(far[0], far[1])] = 3;
    w.paintZone('stockpile', [w.idx(far[0], far[1])]);
    expect(w.inHome(w.idx(far[0], far[1]))).toBe(true);
    w.autoHome = false;
    w.placeBlueprint('wall', hx - 15, hy + 15);
    expect(w.inHome(w.idx(hx - 15, hy + 15))).toBe(false);
    // 手で消す・塗る
    expect(w.setHome([w.idx(hx + 3, hy)], false)).toBe(1);
    expect(w.inHome(w.idx(hx + 3, hy))).toBe(false);
  });

  it('掃除はコロニーゾーンの中の汚れだけ', () => {
    const w = World.create(61);
    for (const c of w.colonists) for (const k of Object.keys(c.priorities)) c.priorities[k as keyof typeof c.priorities] = 0;
    w.colonists[0].priorities.cleaning = 1;
    const [hx, hy] = w.home();
    const a = w.idx(hx + 2, hy), b = w.idx(hx - 2, hy);
    w.map.tiles[a] = w.map.tiles[b] = 3;
    w.addFilth(a, 'dirt', 2);
    w.addFilth(b, 'dirt', 2);
    w.setHome([a], true);
    run(w, 2500);
    expect(w.filth.has(a)).toBe(false);
    expect(w.filth.has(b)).toBe(true);
  });

  it('耐久度0で壊れて素材の1割を落とす。コロニーゾーンの中なら建設係が修理する', () => {
    const w = World.create(62);
    const [hx, hy] = w.home();
    const x = hx + 3, y = hy + 3;
    w.map.tiles[w.idx(x, y)] = 3;
    const bed = w.addThing('bed', x, y);
    expect(maxHp('bed')).toBeGreaterThan(0);
    expect(maxHp('floor')).toBe(0);
    expect(w.damageThing(bed, 10)).toBe(false);
    expect(w.isDamaged(bed)).toBe(true);
    // ゾーンの外なので修理しない
    run(w, 1500);
    expect(w.isDamaged(bed)).toBe(true);
    w.setHome([w.idx(x, y)], true);
    run(w, 4000);
    expect(w.isDamaged(bed)).toBe(false);
    expect(bed.hp).toBeUndefined();
    // 壊す
    const before = w.countItem('wood');
    expect(w.damageThing(bed, 9999)).toBe(true);
    expect(w.things.has(bed.id)).toBe(false);
    const got = w.countItem('wood') - before;
    expect(got).toBeGreaterThanOrEqual(2);
    expect(got).toBeLessThanOrEqual(3); // ベッド（木材25）の1割
  });

  it('自然の壁にも耐久度があり、0で岩の地面になる', () => {
    const w = World.create(63);
    const i = w.map.tiles.findIndex((t) => t === TERRAIN_BY_KEY.rock.id);
    expect(w.rockHpAt(i)).toBe(600);
    expect(w.damageRock(i, 100)).toBe(false);
    expect(w.rockHpAt(i)).toBe(500);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.rockHpAt(i)).toBe(500);
    expect(w.damageRock(i, 500)).toBe(true);
    expect(w.map.tiles[i]).toBe(TERRAIN_BY_KEY.rockfloor.id);
  });

  it('住人が壁の中にいると、襲撃者は扉か壁を壊して入ってくる', () => {
    const w = World.create(64);
    const c = w.colonists[0];
    const [cx, cy] = [c.x, c.y];
    buildRoom(w, cx, cy, 3);
    // 扉を1つ
    const dw = w.mainAt(w.idx(cx + 2, cy))!;
    w.removeThing(dw.id);
    const door = w.addThing('door', cx + 2, cy);
    // ほかの住人も部屋の中へ（部屋の外の住人を狙わないように）
    for (const o of w.colonists) {
      o.x = o.fromX = cx; o.y = o.fromY = cy; o.path = []; o.job = null; o.drafted = true;
    }
    w.animals = w.animals.filter((a) => !a.tame); // 家畜も狙われるので、部屋の外にいないように
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    e.leaveAt = w.tick + 10 * TICKS_PER_DAY;
    e.weapon = 'smallbow'; // 弓でも壁越しには撃てない（射線）ので、壊しに来る
    let broke = false;
    for (let k = 0; k < 20000 && !broke; k++) {
      w.step();
      broke = !w.things.has(door.id) || [...w.things.values()].filter((t) => t.def === 'wall').length < 15;
      if (e.state !== 'raid') break;
    }
    expect(broke).toBe(true);
  });

  it('コロニーゾーンと耐久度はセーブ→ロードで残る。古いセーブは建物からコロニーゾーンを作る', () => {
    const w = World.create(65);
    const [hx, hy] = w.home();
    w.placeBlueprint('wall', hx + 3, hy);
    const t = w.addThing('table', hx - 3, hy);
    t.hp = 30;
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(Array.from(b.homeArea)).toEqual(Array.from(w.homeArea));
    expect(b.things.get(t.id)!.hp).toBe(30);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 29;
    delete d.homeArea;
    delete d.autoHome;
    const old = World.deserialize(d);
    expect(old.inHome(old.idx(hx + 3, hy))).toBe(true);
    expect(old.inHome(old.idx(hx - 3 - HOME_RADIUS, hy))).toBe(true);
    expect(old.autoHome).toBe(true);
  });
});

import { SKIES, SKY_BY_KEY, SNOW_DEEP, SNOW_THIN } from '../src/data/weather';
import { rollSky, setSky, strikeLightning, tickSnow } from '../src/sim/weather';
import { FIRE_STEP, ignite, itemFlammable, thingFlammable, tickFires } from '../src/sim/fire';
import { rangedSky } from '../src/sim/combat';

describe('天気・雷・火事・雪', () => {
  /** まわりを草地にして植物・アイテムを片づける */
  const clearArea = (w: World, cx: number, cy: number, r: number) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const i = w.idx(x, y);
      w.map.tiles[i] = TERRAIN_BY_KEY.grass.id;
      const m = w.mainAt(i);
      if (m) w.removeThing(m.id);
      w.items.delete(i);
    }
    w.structureVersion++;
  };

  it('晴れ > 雨/霧雨 > 雷雨 > 暴風雨 の順に起きやすく、寒いと雨のかわりに雪', () => {
    const w = World.create(70);
    w.weather = { kind: 'heat', offset: 30, until: w.tick + TICKS_PER_DAY };
    const count: Record<string, number> = {};
    for (let k = 0; k < 4000; k++) {
      const s = rollSky(w);
      count[s] = (count[s] ?? 0) + 1;
    }
    w.weather = null;
    expect(count.clear).toBeGreaterThan(count.rain);
    expect(count.rain).toBeGreaterThan(count.thunder);
    expect(count.thunder).toBeGreaterThan(count.rainstorm);
    if (w.outdoor() > 5) expect(count.snow ?? 0).toBe(0);
    // 寒波で5℃以下にすると雨・霧雨は降らず雪になる
    w.weather = { kind: 'cold', offset: -60, until: w.tick + TICKS_PER_DAY };
    const cold: Record<string, number> = {};
    for (let k = 0; k < 2000; k++) {
      const s = rollSky(w);
      cold[s] = (cold[s] ?? 0) + 1;
    }
    expect(cold.snow).toBeGreaterThan(0);
    expect(cold.rain ?? 0).toBe(0);
    expect(cold.drizzle ?? 0).toBe(0);
    // 雷雨・暴風雨は短い
    expect(SKY_BY_KEY.thunder.hours[1]).toBeLessThan(SKY_BY_KEY.rain.hours[1]);
    expect(SKY_BY_KEY.rainstorm.hours[1]).toBeLessThan(SKY_BY_KEY.rain.hours[1]);
    expect(SKIES.every((s) => s.hours[0] >= 1)).toBe(true);
  });

  it('天気は数時間続いて移り変わる', () => {
    const w = World.create(71);
    const seen = new Set<string>([w.sky.kind]);
    let changes = 0, last = w.sky.kind;
    for (let k = 0; k < 6 * TICKS_PER_DAY; k += 60) {
      run(w, 60);
      if (w.sky.kind !== last) (changes++, (last = w.sky.kind), seen.add(last));
    }
    expect(seen.size).toBeGreaterThan(1);
    expect(changes).toBeGreaterThan(3);
    expect(changes).toBeLessThan(6 * 24); // 1時間ごとには変わらない
  });

  it('遠距離の命中: 雨・雷雨・雪は80%、霧雨・暴風雨は50%。近接は変わらない', () => {
    const w = World.create(72);
    const acc = (k: keyof typeof SKY_BY_KEY) => ((w.sky = { kind: k, until: w.tick + 9999 }), rangedSky(w, 'ranged'));
    expect(acc('clear')).toBe(1);
    expect(acc('rain')).toBe(0.8);
    expect(acc('thunder')).toBe(0.8);
    expect(acc('snow')).toBe(0.8);
    expect(acc('drizzle')).toBe(0.5);
    expect(acc('rainstorm')).toBe(0.5);
    expect(rangedSky(w, 'melee')).toBe(1);
    expect(rangedSky(w, 'magic')).toBe(0.5);
  });

  it('燃える物: 木の家具・植物・木材は燃え、石の壁・石材は燃えない', () => {
    expect(thingFlammable('wall')).toBe(true);
    expect(thingFlammable('bed')).toBe(true);
    expect(thingFlammable('tree')).toBe(true);
    expect(thingFlammable('floor')).toBe(true);
    expect(thingFlammable('wall', 'stone')).toBe(false);
    expect(thingFlammable('floor', 'stone')).toBe(false);
    expect(itemFlammable('wood')).toBe(true);
    expect(itemFlammable('stone')).toBe(false);
    expect(itemFlammable('silver')).toBe(false);
  });

  it('落雷は耐久度を削って火をつける。火は周囲8マスの燃える物へ飛び火し、燃え尽きる', () => {
    const w = World.create(73);
    for (const c of w.colonists) c.drafted = true; // 消火させない
    const [hx, hy] = w.home();
    const cx = hx + 12, cy = hy + 12;
    clearArea(w, cx, cy, 4);
    w.weather = { kind: 'heat', offset: 20, until: w.tick + 10 * TICKS_PER_DAY };
    setSky(w, 'clear', 50);
    const wall = w.addThing('wall', cx, cy);
    strikeLightning(w, w.idx(cx, cy));
    expect(w.thingHp(wall)).toBeLessThan(maxHp('wall'));
    expect(w.fires.map.has(w.idx(cx, cy))).toBe(true);
    // 斜め隣の木の壁へ飛び火する。石の壁には燃え移らない
    const diag = w.addThing('wall', cx + 1, cy + 1);
    const stone = w.addThing('wall', cx - 1, cy, { stuff: 'stone' });
    let spread = false;
    for (let k = 0; k < 3000 && !spread; k++) {
      w.step();
      spread = w.fires.map.has(w.idx(cx + 1, cy + 1));
    }
    expect(spread).toBe(true);
    expect(w.fires.map.has(w.idx(cx - 1, cy))).toBe(false);
    run(w, 4000);
    expect(w.things.has(wall.id)).toBe(false);
    expect(w.things.has(diag.id)).toBe(false);
    expect(w.things.has(stone.id)).toBe(true);
    // 燃える物がなくなると火は消える
    run(w, 600);
    expect(w.fires.map.has(w.idx(cx, cy))).toBe(false);
  });

  it('雨のあいだはマップ全体の火が少しずつ消えていく', () => {
    const w = World.create(74);
    for (const c of w.colonists) c.drafted = true;
    const [hx, hy] = w.home();
    const cx = hx + 12, cy = hy - 12;
    clearArea(w, cx, cy, 3);
    const wall = w.addThing('wall', cx, cy);
    w.weather = { kind: 'heat', offset: 20, until: w.tick + 10 * TICKS_PER_DAY };
    ignite(w, w.idx(cx, cy), 1);
    setSky(w, 'drizzle', 20);
    let ticks = 0;
    while (w.fires.map.size && ticks < 20000) {
      for (let k = 0; k < FIRE_STEP; k++) w.step();
      delete wall.hp; // 燃え尽きないように
      ticks += FIRE_STEP;
    }
    expect(w.fires.map.size).toBe(0);
    expect(ticks).toBeGreaterThan(1500); // 一瞬では消えない
    // 晴れなら燃え続ける
    ignite(w, w.idx(cx, cy), 0.5);
    setSky(w, 'clear', 20);
    for (let k = 0; k < 20; k++) (tickFires(w), delete wall.hp);
    expect(w.fires.map.get(w.idx(cx, cy))?.size).toBe(1);
  });

  it('コロニーゾーンの火事は住人が何度か叩いて消す', () => {
    const w = World.create(75);
    noTraits(w);
    const c = w.colonists[0];
    for (const o of w.colonists) if (o !== c) o.drafted = true;
    const cx = c.x + 3, cy = c.y;
    clearArea(w, cx, cy, 1);
    const wall = w.addThing('wall', cx, cy);
    w.setHome([w.idx(cx, cy)], true);
    setSky(w, 'clear', 20);
    ignite(w, w.idx(cx, cy), 1);
    let beats = 0, out = false;
    for (let k = 0; k < 2000 && !out; k++) {
      w.step();
      if (c.job?.kind === 'extinguish' && w.effects.some((f) => f.until === w.tick + 12)) beats++;
      out = !w.fires.map.size;
    }
    expect(out).toBe(true);
    expect(beats).toBeGreaterThanOrEqual(3);
    expect(w.things.has(wall.id)).toBe(true);
  });

  it('命令モードの住人は、自分のマスと周囲8マスの火をコロニーゾーンの外でも叩いて消す', () => {
    const w = World.create(78);
    const c = w.colonists[0];
    for (const o of w.colonists) o.drafted = true;
    w.weather = { kind: 'heat', offset: 20, until: w.tick + 10 * TICKS_PER_DAY };
    setSky(w, 'clear', 50);
    const near = w.idx(c.x + 1, c.y + 1), far = w.idx(c.x + 4, c.y);
    for (const i of [near, far]) {
      const [x, y] = w.xy(i);
      clearArea(w, x, y, 0);
      w.addThing('wall', x, y).hp = undefined;
      w.setHome([i], false);
    }
    ignite(w, near, 1);
    ignite(w, far, 1);
    let out = false;
    for (let k = 0; k < 600 && !out; k++) {
      w.step();
      out = !w.fires.map.has(near);
    }
    expect(out).toBe(true);
    expect(w.fires.map.has(far)).toBe(true); // 離れた火は消さない
  });

  it('マップの8%が燃えると、救済の雨が降る（寒くても雪にならない）', () => {
    const w = World.create(79);
    for (const c of w.colonists) c.drafted = true;
    w.weather = { kind: 'cold', offset: -40, until: w.tick + 10 * TICKS_PER_DAY };
    setSky(w, 'clear', 50);
    const n = Math.ceil(0.08 * w.width * w.height);
    for (let i = 0; w.fires.map.size < n - 5 && i < w.snow.length; i++) ignite(w, i, 1, true);
    tickFires(w);
    expect(w.sky.kind).toBe('clear');
    for (let i = w.snow.length - 1; w.fires.map.size < n + 50 && i >= 0; i--) ignite(w, i, 1, true);
    tickFires(w);
    expect(w.sky.kind).toBe('rain');
    run(w, 600);
    expect(w.sky.kind).toBe('rain');
  });

  it('雪は5℃以下で屋根のないマスに積もり、薄雪75%・深雪50%の速さになる。暖かいと解ける', () => {
    const w = World.create(76);
    const c = w.colonists[0];
    buildRoom(w, c.x, c.y, 3);
    w.weather = { kind: 'cold', offset: -60, until: w.tick + 10 * TICKS_PER_DAY };
    setSky(w, 'snow', 12);
    const out = w.idx(c.x + 8, c.y + 8), inside = w.idx(c.x, c.y);
    w.map.tiles[out] = TERRAIN_BY_KEY.grass.id;
    const m = w.mainAt(out);
    if (m) w.removeThing(m.id);
    const base = w.cost(out);
    for (let k = 0; k < SNOW_THIN; k++) tickSnow(w);
    expect(w.snow[out]).toBeGreaterThanOrEqual(SNOW_THIN);
    expect(w.snow[inside]).toBe(0);
    expect(w.cost(out)).toBeCloseTo(base / 0.75);
    for (let k = 0; k < SNOW_DEEP; k++) tickSnow(w);
    expect(w.cost(out)).toBeCloseTo(base / 0.5);
    // セーブ→ロードで残る
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.snow[out]).toBe(w.snow[out]);
    expect(b.sky).toEqual(w.sky);
    // 暖かくなると解ける
    w.weather = { kind: 'heat', offset: 40, until: w.tick + 10 * TICKS_PER_DAY };
    setSky(w, 'clear', 50);
    for (let k = 0; k < 60; k++) tickSnow(w);
    expect(w.snow[out]).toBe(0);
    expect(w.cost(out)).toBeCloseTo(base);
  });

  it('火事はセーブ→ロードで残り、古いセーブは晴れから始まる', () => {
    const w = World.create(77);
    const [hx, hy] = w.home();
    clearArea(w, hx + 10, hy, 1);
    w.addThing('wall', hx + 10, hy);
    ignite(w, w.idx(hx + 10, hy), 0.5);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.fires.map.get(w.idx(hx + 10, hy))?.size).toBe(0.5);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 30;
    delete d.sky;
    delete d.snow;
    delete d.fires;
    const old = World.deserialize(d);
    expect(old.sky.kind).toBe('clear');
    expect(old.sky.until).toBeGreaterThan(old.tick);
    expect(old.fires.map.size).toBe(0);
  });
});

import { THREAT_GAP_DAYS, threatBlocked, tickStoryteller } from '../src/sim/storyteller';
import { EVENTS } from '../src/sim/events';
import { GEAR_BY_KEY, gearOf } from '../src/data/gear';
import { stackName } from '../src/data/items';
import { RECIPE_BY_KEY } from '../src/data/recipes';
import { ENEMY_BY_KEY } from '../src/data/enemies';
import { isRaider } from '../src/sim/enemies';

describe('襲撃の改修（語り部・弱い武器・家畜・略奪）', () => {
  const quietAll = (w: World) => {
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = w.nextEventAt = Infinity;
  };
  /** 住人を全員、打撲でダウンさせる（出血しない） */
  const downAll = (w: World) => {
    for (const c of w.colonists) for (const p of ['lleg', 'rleg', 'larm', 'rarm', 'torso', 'torso'] as const) if (!c.downed) w.hurtColonist(c, 30, 'bruise', p);
  };

  it('語り部: 脅威の番に襲撃が起き、襲撃中や半数以上ダウン中は先送りする', () => {
    const w = World.create(901);
    quietAll(w);
    expect(EVENTS.find((e) => e.key === 'raid')?.cat).toBe('threat');
    expect(EVENTS.filter((e) => e.cat === 'misc').some((e) => e.key === 'raid')).toBe(false);
    w.tick = TICKS_PER_DAY * 5;
    w.nextThreatAt = w.tick;
    tickStoryteller(w);
    expect(w.activeRaid()).toBeGreaterThan(0);
    expect(w.nextThreatAt).toBeGreaterThanOrEqual(w.tick + THREAT_GAP_DAYS[0] * TICKS_PER_DAY);
    // 襲撃中は次の脅威を起こさない
    expect(threatBlocked(w)).not.toBeNull();
    w.nextThreatAt = w.tick;
    const n = w.enemies.length;
    tickStoryteller(w);
    expect(w.enemies.length).toBe(n);
    expect(w.nextThreatAt).toBeGreaterThan(w.tick);
    // 敵がいなくなっても、住人の半数以上がダウンしていれば先送り
    w.enemies = [];
    downAll(w);
    expect(threatBlocked(w)).toBe('コロニーが立て直せていない');
  });

  it('古いセーブの nextRaidAt は語り部の nextThreatAt に移る', () => {
    const w = World.create(902);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 31;
    delete d.nextThreatAt;
    d.nextRaidAt = 123456;
    expect(World.deserialize(d).nextThreatAt).toBe(123456);
  });

  it('弱い武器が作れて、遠距離武器は近接より当たりにくい', () => {
    for (const k of ['club', 'knife', 'spear', 'smallbow', 'twigstaff']) {
      expect(GEAR_BY_KEY[k]?.slot).toBe('weapon');
      expect(RECIPE_BY_KEY[k]).toBeTruthy();
      expect(GEAR_BY_KEY[k].damage!).toBeLessThan(GEAR_BY_KEY.sword.damage! + 0.1);
    }
    expect(GEAR_BY_KEY.smallbow.name).toBe('ショートボウ');
    expect(ENEMY_BY_KEY.bandit.weapons).toContain('club');
    for (const g of Object.values(GEAR_BY_KEY)) {
      if (g.role === 'ranged' || g.role === 'magic') expect(g.accuracy!).toBeLessThanOrEqual(0.6);
      if (g.role === 'melee') expect(g.accuracy!).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('襲撃者は家畜も狙い、家畜は戦わない種でも攻撃されたら反撃する', () => {
    const w = World.create(903);
    quietAll(w);
    const a = spawnStray(w, 'piyo')!;
    a.tame = true;
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    // 住人はみんな遠くでダウン、家畜のすぐそばに敵
    downAll(w);
    Object.assign(e, { x: a.x + 1, y: a.y, fromX: a.x + 1, fromY: a.y, path: [], cooldown: 0, weapon: 'club' });
    e.leaveAt = Infinity;
    w.raidGroups = {}; // 略奪に移らないように
    for (let k = 0; k < 400 && !a.downed && !a.gone; k++) (w.tick++, tickEnemy(e, w)); // 照準は tick で進む
    expect(e.targetId === a.id || a.downed || a.gone).toBe(true);
    expect(a.health.injuries.length > 0 || a.downed || a.gone).toBe(true);
    if (!a.downed && !a.gone) expect(a.fightId).toBe(e.id);
  });

  it('住人も家畜も全員ダウンすると、襲撃者は物資を奪って去る（倒せば取り返せる）', () => {
    const w = World.create(904);
    quietAll(w);
    for (const an of w.animals) if (an.tame) an.tame = false;
    const [hx, hy] = w.home();
    w.dropItem(hx, hy, 'silver', 300);
    const silver0 = w.countItem('silver');
    spawnRaid(w, 'bandits', 3);
    for (const e of w.enemies) e.leaveAt = Infinity;
    downAll(w);
    run(w, 120);
    expect(w.enemies.some((e) => e.steal)).toBe(true);
    // 運んでいる1人を倒すと、その場に落とす
    const loot = (e: (typeof w.enemies)[number]) => e.inv?.find((s) => s.stolen);
    for (let k = 0; k < TICKS_PER_DAY / 6 && !w.enemies.some(loot); k++) w.step();
    const thief = w.enemies.find(loot);
    expect(thief).toBeTruthy();
    expect(isRaider(thief!)).toBe(true);
    const got = loot(thief!)!;
    w.downEnemy(thief!);
    expect(loot(thief!)).toBeUndefined(); // 奪った物は落とす（食料は持ったまま）
    expect([...w.items.values()].some((s) => s.def === got.def)).toBe(true);
    // 残りは持ち去る
    run(w, TICKS_PER_DAY / 2);
    expect(w.enemies.filter((e) => e.state === 'raid' || e.state === 'flee').length).toBe(0);
    expect(w.countItem('silver')).toBeLessThan(silver0);
  });
});

import { hasLOS } from '../src/sim/combat';

describe('射線', () => {
  it('壁・扉・岩壁は射線をさえぎり、家具や木はさえぎらない', () => {
    const w = World.create(905);
    const [hx, hy] = w.home();
    // 開けた横一列を探す
    let y0 = -1, x0 = -1;
    for (let y = hy - 15; y < hy + 15 && y0 < 0; y++) for (let x = hx - 15; x < hx + 10 && y0 < 0; x++) {
      let ok = true;
      for (let k = 0; k <= 6 && ok; k++) ok = w.canPlace('wall', x + k, y) && !w.items.has(w.idx(x + k, y));
      if (ok) (x0 = x), (y0 = y);
    }
    expect(y0).toBeGreaterThanOrEqual(0);
    const a = { x: x0, y: y0 }, b = { x: x0 + 6, y: y0 };
    expect(hasLOS(w, a, b)).toBe(true);
    const tbl = w.addThing('table', x0 + 3, y0);
    expect(hasLOS(w, a, b)).toBe(true); // 家具は通る
    w.removeThing(tbl.id);
    const wall = w.addThing('wall', x0 + 3, y0);
    expect(hasLOS(w, a, b)).toBe(false);
    expect(hasLOS(w, a, { x: x0 + 1, y: y0 + 1 })).toBe(true); // となりは常に通る
    w.removeThing(wall.id);
    w.addThing('door', x0 + 3, y0);
    expect(hasLOS(w, a, b)).toBe(false);
  });

  it('壁の向こうの敵は、命令モードの住人が射程内でも撃たない', () => {
    const w = World.create(906);
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = w.nextEventAt = Infinity;
    const c = w.colonists[0];
    c.gear.weapon = { def: 'longbow', q: 0 };
    setDrafted(c, w, true);
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    e.leaveAt = Infinity;
    // 住人と敵のあいだに縦の壁（3マス先）
    const ex = c.x + 5;
    Object.assign(e, { x: ex, y: c.y, fromX: ex, fromY: c.y, path: [], weapon: 'smallbow' });
    for (let dy = -3; dy <= 3; dy++) {
      const i = w.idx(c.x + 3, c.y + dy);
      const m = w.mainGrid[i];
      if (m) w.removeThing(m.id);
      w.addThing('wall', c.x + 3, c.y + dy);
    }
    expect(hasLOS(w, c, e)).toBe(false);
    c.cooldown = 0;
    for (let k = 0; k < 30; k++) w.step();
    expect(c.cooldown).toBe(0); // 撃っていない（撃てば外れてもクールダウンが入る）
    // 壁をどければ撃つ
    for (let dy = -3; dy <= 3; dy++) w.removeThing(w.mainGrid[w.idx(c.x + 3, c.y + dy)]);
    for (let k = 0; k < 60; k++) w.step(); // 照準（攻撃の間隔の1/3）のあとで撃つ
    expect(c.cooldown).toBeGreaterThan(0);
  });
});

import { MAX_RAIDERS } from '../src/sim/enemies';
import { ADAPT_MAX, addAdaptation, colonyWealth, enemyPoints, threatPoints, wealthPoints } from '../src/sim/wealth';

describe('資産価値と脅威ポイント', () => {
  const quietAll = (w: World) => {
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = w.nextEventAt = Infinity;
  };

  it('資産価値は品物・建物・装備・家畜の合計で、物が増えると上がる', () => {
    const w = World.create(911);
    const a = colonyWealth(w);
    expect(a.total).toBeCloseTo(a.items + a.buildings + a.gear + a.animals);
    expect(a.gear).toBeGreaterThan(0);
    const [hx, hy] = w.home();
    w.dropItem(hx, hy, 'silver', 500);
    w.addThing('wall', hx + 8, hy + 8);
    const b = colonyWealth(w);
    expect(b.items - a.items).toBeCloseTo(500);
    expect(b.buildings).toBeGreaterThan(a.buildings);
    // 死体は数えない
    w.dropCorpse(hx - 3, hy - 3, 'corpse_human', 'だれか');
    expect(colonyWealth(w).items).toBeCloseTo(b.items);
  });

  it('脅威ポイントは資産と住人数で増え、資産の伸びは鈍っていく', () => {
    expect(wealthPoints(0)).toBe(0);
    expect(wealthPoints(5000)).toBeCloseTo(120);
    expect(wealthPoints(10000) - wealthPoints(5000)).toBeLessThan(wealthPoints(5000) - wealthPoints(0));
    const w = World.create(912);
    const p0 = threatPoints(w);
    expect(p0.total).toBeCloseTo(p0.fromWealth + p0.fromColonists);
    w.dropItem(...w.home(), 'silver', 5000);
    expect(threatPoints(w).total).toBeGreaterThan(p0.total);
    // 日数は関係しない
    const st = threatPoints(w).total;
    w.tick += 30 * TICKS_PER_DAY;
    expect(threatPoints(w).total).toBeCloseTo(st);
  });

  it('適応: 住人が亡くなると脅威ポイントが下がり、日ごとに戻る（セーブにも残る）', () => {
    const w = World.create(913);
    quietAll(w);
    const before = threatPoints(w).total;
    w.killColonist(w.colonists[0], 'テストで');
    expect(w.adaptation).toBeGreaterThan(0);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.adaptation).toBeCloseTo(w.adaptation);
    expect(threatPoints(w).total).toBeLessThan(before);
    addAdaptation(w, 5);
    expect(w.adaptation).toBe(ADAPT_MAX);
    const a0 = w.adaptation;
    for (let k = 0; k < 60 * 10; k++) w.step(); // 600 tick
    expect(w.adaptation).toBeLessThan(a0);
  });

  it('襲撃の編成は敵のコストで予算を使い切る（強い武器ほど高い）', () => {
    expect(enemyPoints('bandit', 'sword', 'plate')).toBeGreaterThan(enemyPoints('bandit', 'club', null));
    const w = World.create(914);
    quietAll(w);
    const cost = () => w.enemies.reduce((s, e) => s + enemyPoints(e.def, e.weapon, e.armor), 0);
    spawnRaid(w, 'bandits', undefined, 100);
    const small = w.enemies.length, c1 = cost();
    expect(small).toBeGreaterThanOrEqual(1);
    expect(c1).toBeLessThanOrEqual(110 + 1e-6);
    w.enemies = [];
    spawnRaid(w, 'bandits', undefined, 600);
    expect(w.enemies.length).toBeGreaterThan(small);
    expect(cost()).toBeGreaterThan(600 * 0.7);
    expect(cost()).toBeLessThanOrEqual(660 + 1e-6);
    // どんなに大きくても上限まで
    w.enemies = [];
    spawnRaid(w, 'monsters', undefined, 100000);
    expect(w.enemies.length).toBe(MAX_RAIDERS);
    // 予算が小さくても1体は来る
    w.enemies = [];
    expect(spawnRaid(w, 'ogres', undefined, 10)).toBe(1);
  });
});

import { CROP_BY_KEY as CROPS_BY } from '../src/data/crops';
import { FEED_VALUE as FEEDS } from '../src/data/animals';
import { RESEARCH_BY_KEY as RES } from '../src/data/research';

describe('牧草', () => {
  const only = (w: World, work: string) => {
    w.resetJobs();
    w.nextWildAt = w.nextThreatAt = Infinity;
    for (const c of w.colonists) for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = k === work ? 1 : 0;
  };

  it('作物とアイテムの定義: 3日で20個・肥沃度に鈍い・人は食べられない・研究は植林の後', () => {
    const c = CROPS_BY.hay;
    expect(c.yield).toBe(20);
    expect(c.growDays).toBe(3);
    expect(c.fertSens).toBeLessThan(0.5);
    expect(c.research).toBeUndefined();
    expect(ITEM_BY_KEY.hay.nutrition).toBeUndefined();
    expect(ITEM_BY_KEY.hay.group).not.toBe('ingredient');
    expect(FEEDS.hay).toBeGreaterThan(0);
    expect(RES.weedeye.cost).toBe(1200);
    expect(RES.weedeye.requires).toEqual(['forestry']);
  });

  it('餌箱には小麦より牧草を先に入れる', () => {
    const w = World.create(31);
    only(w, 'animals');
    w.research.done.push('husbandry');
    const c = w.colonists[0];
    const [x, y] = fertileNear(w, 1)[0];
    const trough = w.addThing('trough', x, y);
    trough.feed = 0;
    w.dropItem(c.x, c.y, 'wheat', 60); // 小麦のほうが近い
    w.dropItem(c.x + 6, c.y + 6, 'hay', 100);
    run(w, TICKS_PER_DAY / 4);
    expect(trough.feed!).toBeGreaterThan(3);
    expect(w.countItem('hay')).toBeLessThan(100);
    expect(w.countItem('wheat')).toBe(60);
  });

  it('たいまつの燃料は木材より牧草を先に使い、牧草がなければ木材', () => {
    const w = World.create(5);
    only(w, 'hauling');
    const c = w.colonists[0];
    const [x, y] = [c.x, c.y];
    const th = w.addThing('torch', x + 3, y);
    th.fuel = 0;
    w.dropItem(x + 1, y, 'wood', 50);
    w.dropItem(x - 5, y - 5, 'hay', 50);
    const wood0 = w.countItem('wood');
    run(w, 3000);
    expect(th.fuel).toBeGreaterThan(5);
    expect(w.countItem('wood')).toBe(wood0);
    expect(w.countItem('hay')).toBeLessThan(50);
    // 牧草を使い切ったら木材
    for (const [i, s] of [...w.items.entries()]) if (s.def === 'hay') w.takeItem(i, s.count);
    th.fuel = 0;
    run(w, 3000);
    expect(th.fuel).toBeGreaterThan(5);
    expect(w.countItem('wood')).toBeLessThan(wood0);
  });

  it('雑草の目利き: 作物の収穫で収穫量の半分の牧草も取れる', () => {
    const harvest = (research: boolean) => {
      const w = World.create(902);
      only(w, 'growing');
      if (research) w.research.done.push('weedeye');
      const tiles = fertileNear(w, 1).map(([x, y]) => w.idx(x, y));
      w.paintZone('farm', tiles);
      w.setZoneCrop(w.zoneAt(tiles[0])!, 'potato');
      const [x, y] = w.xy(tiles[0]);
      w.addThing('crop_potato', x, y, { growth: 1 });
      for (const c of w.colonists) c.skills.plants.level = 8;
      const p0 = w.countItem('potato'), h0 = w.countItem('hay');
      run(w, 2000);
      return [w.countItem('potato') - p0, w.countItem('hay') - h0];
    };
    const [p, h] = harvest(false);
    expect(p).toBeGreaterThan(10);
    expect(h).toBe(0);
    const [p2, h2] = harvest(true);
    expect(h2).toBe(Math.round(p2 * 0.5));
  });
});

import { addJobXp, boostOf, callingIn, castSpell, cannotCast, cannotUseMagicItem, forgetCalling, manaRegen, maxMana, migrateRaceJobs, profOf, raceJobIn, rollOutsiderMagic, takeJob, toggleSpell, PER_MIN_TO_TICK, type MagicState } from '../src/sim/magic';
import { GENERIC_SPELLS, JOB_BY_KEY, RACE_JOBS, SCROLLS, jobXpToNext, raceJobFor } from '../src/data/jobs';
import { SPELL_BY_KEY, MAX_PROF, cleanEffect } from '../src/data/spells';
import { carryKg, orderAwaken } from '../src/sim/colonist';
import { RECIPES } from '../src/data/recipes';


/** 種族職に目覚めさせ、汎用魔法（もとの見習いの魔法）を全部覚えさせる。種族はヒューマン（霊長者 マナ30・回復0.05） */
const awaken = (c: Colonist, w: World, species = 'human') => {
  c.species = species;
  takeJob(c, w, raceJobFor(species));
  for (const k of GENERIC_SPELLS) c.magic!.spells[k] = { uses: 0, ready: 0, auto: SPELL_BY_KEY[k].autoDefault };
};
/** 種族職の累計のジョブ経験値 */
const totalJobXp = (c: Colonist) => {
  const st = c.magic!.levels[raceJobIn(c.magic)!];
  let t = st.xp;
  for (let l = 1; l < st.level; l++) t += jobXpToNext(l);
  return t;
};

describe('魔法とジョブ', () => {
  it('はじめはジョブなし・マナ0。種族職に就くと Lv1・種族ごとのマナ（霊長者は最大マナ30）', () => {
    const w = World.create(21);
    const c = w.colonists[0];
    c.species = 'human';
    expect(c.magic).toBeUndefined();
    expect(maxMana(c.magic)).toBe(0);
    expect(takeJob(c, w, 'r_human')).toBe(true);
    expect(c.magic!.levels.r_human.level).toBe(1);
    expect(c.magic!.spells).toEqual({});
    expect(maxMana(c.magic)).toBe(30);
    expect(manaRegen(c.magic, w.tick)).toBeCloseTo(0.05);
    expect(takeJob(c, w, 'r_human')).toBe(false); // 同じジョブは重ねない
    expect(takeJob(c, w, 'r_neko')).toBe(false); // 種族職は1つ
    expect(takeJob(c, w, 'mage')).toBe(true);
    expect(takeJob(c, w, 'healer')).toBe(false); // 天職は1つ
    expect(c.magic!.jobs).toEqual(['r_human', 'mage']);
    // 全10種族に種族職がある
    expect(RACE_JOBS.length).toBe(10);
    for (const sp of ['human', 'neko', 'kitsune', 'usagi', 'inu', 'nezumi', 'elf', 'majin', 'moyo', 'ryujin']) expect(JOB_BY_KEY[raceJobFor(sp)].race).toBe(sp);
  });

  it('マナは20分で1回復し、上限で止まる', () => {
    const w = noTraits(World.create(22));
    const c = w.colonists[0];
    awaken(c, w);
    c.magic!.spells.focus.auto = false;
    c.magic!.mana = 0;
    run(w, Math.round(TICKS_PER_DAY / 1440 * 200)); // 200分
    expect(c.magic!.mana).toBeGreaterThan(9);
    expect(c.magic!.mana).toBeLessThan(11);
    c.magic!.mana = 29.99;
    run(w, 600);
    expect(c.magic!.mana).toBe(30);
  });

  it('スキル経験値がジョブにも入り、レベルが上がる。最大マナはLvごとに2%', () => {
    const w = World.create(23);
    const c = w.colonists[0];
    awaken(c, w);
    let need = 0;
    for (let l = 1; l < 5; l++) need += jobXpToNext(l);
    addJobXp(c, w, need - 1);
    expect(c.magic!.levels.r_human.level).toBe(4);
    gainXp(c, w, 'construction', 100);
    expect(c.magic!.levels.r_human.level).toBeGreaterThanOrEqual(5);
    for (let l = c.magic!.levels.r_human.level; l < 10; l++) addJobXp(c, w, jobXpToNext(l));
    expect(c.magic!.levels.r_human.level).toBe(10);
    expect(maxMana(c.magic)).toBeCloseTo(30 * 1.18);
    // スキル経験値の1割がジョブに入る（スキルが最大でも）
    c.skills.mining.level = 5;
    c.skills.mining.xp = 0;
    const xp = c.magic!.levels.r_human.xp;
    gainXp(c, w, 'mining', 50);
    expect(c.magic!.levels.r_human.xp - xp).toBeCloseTo(c.skills.mining.xp * 0.1);
    c.skills.mining.level = 20;
    const xp2 = c.magic!.levels.r_human.xp;
    gainXp(c, w, 'mining', 50);
    expect(c.magic!.levels.r_human.xp).toBeGreaterThan(xp2);
  });

  it('忘却の雫: 天職をレベルごと忘れ、その天職の魔法（メモライズの魔法も）と熟練度も消える。種族職と汎用魔法は残る', () => {
    const w = World.create(24);
    const c = w.colonists[0];
    awaken(c, w);
    c.magic!.levels.mage = { level: 20, xp: 5 };
    takeJob(c, w, 'mage');
    c.magic!.spells.ignite.uses = 50;
    c.magic!.spells.heal = { uses: 3, ready: 0, auto: true, memo: true };
    expect(callingIn(c.magic)).toBe('mage');
    expect(cannotUseMagicItem(c, 'healbook')).toMatch(/天職/);
    expect(cannotUseMagicItem(c, 'oblivion')).toBeNull();
    forgetCalling(c, w);
    expect(c.magic!.jobs).toEqual(['r_human']);
    expect(c.magic!.levels.mage).toBeUndefined();
    expect(c.magic!.spells.ignite).toBeUndefined();
    expect(c.magic!.spells.heal).toBeUndefined();
    expect(c.magic!.spells.focus).toBeDefined();
    expect(maxMana(c.magic)).toBe(30);
    expect(cannotUseMagicItem(c, 'oblivion')).toMatch(/天職がありません/);
    // 読み直すと Lv1 から
    takeJob(c, w, 'mage');
    expect(c.magic!.levels.mage.level).toBe(1);
  });

  it('目覚める前は天職の書・巻物・忘却の雫を使えない。巻物は覚えていない汎用魔法だけ', () => {
    const w = World.create(34);
    const c = w.colonists[0];
    for (const d of ['magebook', 'scroll_focus', 'oblivion']) expect(cannotUseMagicItem(c, d)).toMatch(/目覚め/);
    expect(cannotUseMagicItem(c, 'awakenseed')).toBeNull();
    c.species = 'kitsune';
    takeJob(c, w, raceJobFor(c.species));
    expect(c.magic!.jobs).toEqual(['r_kitsune']);
    expect(cannotUseMagicItem(c, 'awakenseed')).toMatch(/すでに目覚めて/);
    expect(cannotUseMagicItem(c, 'magebook')).toBeNull();
    expect(cannotUseMagicItem(c, 'scroll_focus')).toBeNull();
    expect(Object.values(SCROLLS).sort()).toEqual([...GENERIC_SPELLS].sort());
    w.dropItem(c.x + 1, c.y, 'scroll_focus', 1);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'scroll_focus')![0];
    c.skills.intellect.level = 10;
    expect(orderAwaken(c, w, i)).toBeNull();
    run(w, 1400); // 知識Lv10 で 2500÷2 tick
    expect(c.magic!.spells.focus).toBeDefined();
    expect(w.items.get(i)).toBeUndefined();
    expect(cannotUseMagicItem(c, 'scroll_focus')).toMatch(/すでに/);
    // 初級の巻物は研究「魔導書写」で布＋液化マナから作れる
    const r = RECIPES.find((x) => x.key === 'scroll_clean')!;
    expect(r.research).toBe('scribing');
    expect(r.ingredients).toEqual({ '@cloth': 10, liquidmana: 30 });
    expect(RES.scribing.requires).toEqual(['awakening']);
  });

  it('外から来る人は 3% で種族職だけ、2% で種族職＋天職', () => {
    let race = 0, both = 0, other = 0;
    const rng = new Rng(7);
    for (let k = 0; k < 20000; k++) {
      const m = rollOutsiderMagic(rng, 'usagi');
      if (!m) continue;
      if (m.jobs[0] !== 'r_usagi') other++;
      if (m.jobs.length === 2) both++;
      else race++;
      expect(m.mana).toBeCloseTo(maxMana(m));
    }
    expect(other).toBe(0);
    expect(race / 20000).toBeGreaterThan(0.024);
    expect(race / 20000).toBeLessThan(0.036);
    expect(both / 20000).toBeGreaterThan(0.015);
    expect(both / 20000).toBeLessThan(0.025);
  });

  it('v53以前のセーブ: 1つ目のジョブは同じレベルの種族職、2つ目は天職に。見習いは消え、見習いの魔法は残る', () => {
    const m1: MagicState = { mana: 99, jobs: ['apprentice', 'mage'], levels: { apprentice: { level: 12, xp: 3 }, mage: { level: 7, xp: 1 } }, spells: { focus: { uses: 1, ready: 0, auto: true }, ignite: { uses: 0, ready: 0, auto: true } } };
    migrateRaceJobs(m1, 'neko');
    expect(m1.jobs).toEqual(['r_neko', 'mage']);
    expect(m1.levels).toEqual({ r_neko: { level: 12, xp: 3 }, mage: { level: 7, xp: 1 } });
    expect(Object.keys(m1.spells)).toEqual(['focus', 'ignite']);
    expect(m1.mana).toBeCloseTo(maxMana(m1));
    const m2: MagicState = { mana: 0, jobs: ['mage', 'apprentice'], levels: { mage: { level: 30, xp: 0 }, apprentice: { level: 5, xp: 0 } }, spells: {} };
    migrateRaceJobs(m2, 'inu');
    expect(m2.jobs).toEqual(['r_inu']);
    expect(m2.levels).toEqual({ r_inu: { level: 30, xp: 0 } });
    // セーブ全体から: 住人
    const w = World.create(35);
    const c = w.colonists[0];
    c.species = 'usagi';
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 53;
    d.colonists[0].magic = { mana: 10, jobs: ['healer'], levels: { healer: { level: 9, xp: 0 } }, spells: { heal: { uses: 2, ready: 0, auto: true } } };
    const w2 = World.deserialize(d);
    expect(w2.colonists[0].magic!.jobs).toEqual(['r_usagi']);
    expect(w2.colonists[0].magic!.levels.r_usagi.level).toBe(9);
    expect(w2.colonists[0].magic!.spells.heal).toBeDefined();
  });

  it('集中持続: マナ5で24時間 回復+0.05、72時間は使えない。魔法でジョブ経験値', () => {
    const w = World.create(25);
    const c = w.colonists[0];
    awaken(c, w);
    c.magic!.mana = 30;
    const xp = totalJobXp(c);
    expect(castSpell(c, w, 'focus')).toBe(true);
    expect(c.magic!.mana).toBe(26); // 霊長者: 汎用魔法の消費マナ−20%（5 → 4）
    expect(totalJobXp(c) - xp).toBe(50 + 5 * 50); // 24時間 → ×1
    expect(manaRegen(c.magic, w.tick)).toBeCloseTo(0.1);
    expect(cannotCast(c, w, 'focus')).toMatch(/あと/);
    expect(manaRegen(c.magic, w.tick + TICKS_PER_HOUR * 24 + 1)).toBeCloseTo(0.05);
    expect(c.magic!.spells.focus.ready).toBe(w.tick + TICKS_PER_HOUR * 72);
    expect(c.magic!.spells.focus.uses).toBe(1);
  });

  it('集中持続の経験値は持続時間に比例（熟練度10の54時間なら×2.25）', () => {
    const w = World.create(33);
    const c = w.colonists[0];
    awaken(c, w);
    c.magic!.spells.focus.uses = 1e6;
    c.magic!.mana = 30;
    const xp = totalJobXp(c);
    castSpell(c, w, 'focus');
    expect(totalJobXp(c) - xp).toBeCloseTo(300 * 54 / 24);
  });

  it('集中持続は自動で使う（手が空いているとき）', () => {
    const w = World.create(26);
    const c = w.colonists[0];
    awaken(c, w);
    c.magic!.mana = 10;
    for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = 0; // 仕事をしない
    c.job = null;
    run(w, 400); // 詠唱3秒
    expect(c.magic!.spells.focus.uses).toBe(1);
    expect(c.magic!.focusUntil).toBeGreaterThan(w.tick);
  });

  it('身体強化: オンで最大マナ−30・被ダメ−20%・近接+20%・運搬+10kg・移動速度アップ', () => {
    const w = noTraits(World.create(27));
    const c = w.colonists[0];
    awaken(c, w, 'kitsune'); // 種族の体質で被ダメが変わらないように
    addJobXp(c, w, 6000);
    c.gear.weapon = { def: 'sword', q: 0, stuff: 'wood' };
    const before = statsOf(c), kg = carryKg(c);
    c.magic!.mana = 45;
    expect(castSpell(c, w, 'boost')).toBe(true);
    expect(boostOf(c)).not.toBeNull();
    expect(maxMana(c.magic)).toBeCloseTo(Math.max(0, baseMaxMana(c.magic) - 30));
    expect(c.magic!.mana).toBeLessThanOrEqual(maxMana(c.magic));
    const after = statsOf(c);
    expect(after.damage / before.damage).toBeCloseTo(1.2);
    expect(after.moveMult / before.moveMult).toBeCloseTo(1.1);
    expect(carryKg(c) - kg).toBeCloseTo(10);
    // 受けるダメージ −20%
    const a = w.colonists[1];
    a.traits = [];
    w.hurtColonist(c, 10, 'bruise', 'torso');
    w.hurtColonist(a, 10, 'bruise', 'torso');
    const dmg = (u: Colonist) => u.health.injuries.reduce((s, i) => s + i.dmg, 0);
    expect(dmg(c) / dmg(a)).toBeCloseTo(0.8);
    expect(toggleSpell(c, w, 'boost', false)).toBe(true);
    expect(boostOf(c)).toBeNull();
    expect(c.magic!.spells.boost.uses).toBe(1);
    // 付け外しを連打しても、経験値と使用回数は6時間に1回まで
    const xp1 = c.magic!.levels.r_kitsune.xp;
    for (let k = 0; k < 5; k++) toggleSpell(c, w, 'boost', true), toggleSpell(c, w, 'boost', false);
    expect(c.magic!.spells.boost.uses).toBe(1);
    expect(c.magic!.levels.r_kitsune.xp).toBe(xp1);
  });

  it('身体強化はオンのまま6時間ごとに使用回数+1', () => {
    const w = World.create(28);
    const c = w.colonists[0];
    awaken(c, w);
    addJobXp(c, w, 6000);
    toggleSpell(c, w, 'boost', true);
    const xp0 = totalJobXp(c);
    run(w, TICKS_PER_HOUR * 6 + 120);
    expect(c.magic!.spells.boost.uses).toBe(2);
    // 6時間続けた経験値 = 50 × 6/24（ほかはスキル経験値ぶん）
    expect(totalJobXp(c) - xp0).toBeGreaterThanOrEqual(12.5);
  });

  it('クリーニング: マナ10で3×3の汚れを落とし、3時間は使えない', () => {
    const w = World.create(29);
    const c = w.colonists[0];
    awaken(c, w);
    addJobXp(c, w, 20000);
    c.magic!.mana = 30;
    for (let dx = -2; dx <= 2; dx++) w.addFilth(w.idx(c.x + dx, c.y), 'dirt', 3);
    expect(castSpell(c, w, 'clean')).toBe(true);
    expect(c.magic!.mana).toBe(22); // 霊長者: 汎用魔法の消費マナ−20%（10 → 8）
    expect(w.filth.has(w.idx(c.x, c.y))).toBe(false);
    expect(w.filth.has(w.idx(c.x + 1, c.y))).toBe(false);
    expect(w.filth.has(w.idx(c.x + 2, c.y))).toBe(true);
    expect(c.magic!.spells.clean.ready - w.tick).toBe(TICKS_PER_HOUR * 3);
    expect(castSpell(c, w, 'clean')).toBe(false);
  });

  it('熟練度は使用回数で最大Lv10まで上がり、効果・範囲・間隔が良くなる', () => {
    const w = World.create(30);
    const c = w.colonists[0];
    awaken(c, w);
    addJobXp(c, w, 20000);
    expect(MAX_PROF).toBe(10);
    for (const k of ['focus', 'boost', 'clean']) expect(SPELL_BY_KEY[k].profUses.length).toBe(10);
    const s = c.magic!.spells.clean;
    s.uses = SPELL_BY_KEY.clean.profUses[0] - 1;
    expect(profOf(c.magic, 'clean')).toBe(0);
    s.uses++;
    expect(profOf(c.magic, 'clean')).toBe(1);
    s.uses = 1e6;
    expect(profOf(c.magic, 'clean')).toBe(10);
    expect(cleanEffect(10).radius).toBeGreaterThan(cleanEffect(0).radius);
    c.magic!.mana = 30;
    castSpell(c, w, 'clean');
    expect(c.magic!.spells.clean.ready - w.tick).toBeLessThan(TICKS_PER_HOUR * 3);
  });

  it('目覚めの種: 研究「魔力の目覚め」でマナベリーから作れ、使うとその種族の種族職に就く', () => {
    expect(RES.awakening.requires).toEqual(['manacrop']);
    const r = RECIPES.find((x) => x.key === 'awakenseed')!;
    expect(r.research).toBe('awakening');
    expect(r.ingredients).toEqual({ manaberry: 200 });
    const w = World.create(31);
    const c = w.colonists[0];
    c.species = 'majin';
    w.dropItem(c.x + 1, c.y, 'awakenseed', 1);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'awakenseed')![0];
    expect(orderAwaken(c, w, i)).toBeNull();
    run(w, 1200);
    expect(c.magic?.jobs).toEqual(['r_majin']);
    expect(w.items.get(i)).toBeUndefined();
    expect(c.magic!.mana).toBeGreaterThan(50 * 1.3 - 0.01); // 満タン（天魔の器の最大マナ+30%。マナの親和でさらに少し）
    expect(c.magic!.mana).toBeLessThanOrEqual(50 * 1.3 * 1.04 + 0.01);
    // 目覚めていれば使えない
    w.dropItem(c.x + 1, c.y, 'awakenseed', 1);
    const j = [...w.items.entries()].find(([, s]) => s.def === 'awakenseed')![0];
    expect(orderAwaken(c, w, j)).toMatch(/すでに目覚めて/);
  });

  it('マナはセーブ・ロードで引き継がれる', () => {
    const w = World.create(32);
    const c = w.colonists[0];
    awaken(c, w);
    c.magic!.mana = 12.5;
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.colonists[0].magic).toEqual(c.magic);
    expect(w2.colonists[1].magic).toBeUndefined();
  });

  it('PER_MIN_TO_TICK と JOB の定義', () => {
    expect(PER_MIN_TO_TICK * TICKS_PER_DAY).toBe(1440);
    expect(JOB_BY_KEY.apprentice).toBeUndefined();
    expect(GENERIC_SPELLS).toEqual(['focus', 'clean', 'boost', 'bullet', 'blink', 'hyper']);
    expect(JOB_BY_KEY.mage.spells).toEqual({ 1: 'ignite', 8: 'freeze', 16: 'lightning', 24: 'chain', 32: 'prism' });
  });
});

import { beginCast, cancelCast, cooldownOf } from '../src/sim/magic';
import { lineTiles, tryCombatSpell } from '../src/sim/spellcast';
import { castTicks, freezeEffect, igniteEffect, SPELLS } from '../src/data/spells';
import { REQUEST_BOOK_CHANCE } from '../src/sim/events';
import { FACTION_BY_KEY as FACTIONS_BY_KEY, STOCK_CHANCE } from '../src/data/factions';

/** 狐火＋魔導士（どちらも Lv40）＋汎用魔法 = 全部の魔法・マナ満タン・特性なし・ほかの住人と敵から離す（常に効く力のない種族職） */
const archmage = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { r_kitsune: { level: 40, xp: 0 }, mage: { level: 40, xp: 0 } }, spells: {} };
  awaken(c, w, 'kitsune');
  takeJob(c, w, 'mage');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  return { w, c };
};
/** 住人の近くの、まわりが開けた場所に敵（盗賊）を置く */
const placeFoe = (w: World, x: number, y: number) => {
  spawnRaid(w, 'bandits', 1);
  const e = w.enemies[w.enemies.length - 1];
  e.x = e.fromX = x;
  e.y = e.fromY = y;
  e.armor = null;
  e.magic = undefined;
  return e;
};
/** 住人のまわり r マスを草地の更地にする（家具・木・壁をどけ、コロニーゾーンの外扱い） */
const openGround = (w: World, c: Colonist, r = 8) => {
  const cx = Math.max(r, Math.min(w.width - r - 1, c.x)), cy = Math.max(r, Math.min(w.height - r - 1, c.y));
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const i = w.idx(cx + dx, cy + dy);
    const m = w.mainAt(i);
    if (m) w.removeThing(m.id);
    w.map.tiles[i] = 3; // 草地にならす
  }
  w.structureVersion++;
  for (const o of w.colonists) if (o !== c) (o.x = o.fromX = 1), (o.y = o.fromY = 1), (o.path = []);
  c.x = c.fromX = cx;
  c.y = c.fromY = cy;
  c.path = [];
  c.job = null;
};
const injSum = (h: { injuries: { dmg: number; kind: string }[] }, kind?: string) => h.injuries.filter((i) => !kind || i.kind === kind).reduce((s, i) => s + i.dmg, 0);

describe('魔法とジョブ（その2: 狙う魔法・魔導士）', () => {
  it('汎用魔法（マナバレット・ブリンク・超集中）と、魔導士 Lv1〜32 の属性魔法。最大マナは種族職と天職の合計', () => {
    const { c } = archmage(101);
    for (const k of ['bullet', 'blink', 'hyper', 'ignite', 'freeze', 'lightning', 'chain', 'prism']) expect(c.magic!.spells[k]).toBeDefined();
    expect(maxMana(c.magic)).toBeCloseTo((45 * (1 + 0.02 * 39) + 60 * (1 + 0.02 * 39)) * 1.15 + 4 * 5); // 狐火の最大マナ+15%・尻尾5本
    for (const s of SPELLS) {
      expect(s.profUses.length).toBe(10);
      expect(s.castSec).toBeGreaterThanOrEqual(1);
      expect(s.castSec).toBeLessThanOrEqual(10);
    }
  });

  it('魔法には詠唱がある: 詠唱が終わるまで効果は出ず、終わるとマナが減る', () => {
    const { w, c } = archmage(102);
    c.magic!.mana = 30;
    expect(beginCast(c, w, 'focus')).toBe(true);
    expect(c.magic!.cast?.key).toBe('focus');
    expect(cannotCast(c, w, 'clean')).toBe('詠唱中');
    expect(c.magic!.mana).toBe(30);
    run(w, castTicks('focus', 0) + 2);
    expect(c.magic!.cast).toBeUndefined();
    expect(c.magic!.mana).toBeLessThan(30);
    expect(c.magic!.spells.focus.uses).toBe(1);
  });

  it('ジョブ経験値は 50＋消費マナ×50', () => {
    const { w, c } = archmage(103);
    const st = c.magic!.levels.mage;
    const before = st.xp;
    c.magic!.mana = 100;
    castSpell(c, w, 'hyper');
    expect(st.xp - before).toBe(50 + 10 * 50);
  });

  it('マナバレット・ライトニング: 相手にかならず当たる。射程の外・見えない相手には使えない', () => {
    const { w, c } = archmage(104);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    expect(castSpell(c, w, 'bullet', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health, 'bruise')).toBeGreaterThan(0);
    const before = injSum(e.health);
    expect(castSpell(c, w, 'lightning', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health) - before).toBeGreaterThan(15);
    // 遠すぎる
    const far = placeFoe(w, c.x + 1, c.y);
    far.x = far.fromX = c.x + 20;
    const mana = c.magic!.mana;
    c.magic!.spells.bullet.ready = 0;
    expect(castSpell(c, w, 'bullet', { id: far.id, x: far.x, y: far.y })).toBe(false);
    expect(c.magic!.mana).toBe(mana); // 外れたらマナは減らない
  });

  it('秒単位の待ち時間。超集中の間は短くなる', () => {
    const { w, c } = archmage(105);
    const base = cooldownOf(c.magic!, 'lightning', w.tick);
    expect(base).toBe(Math.round((20 - profOf(c.magic, 'lightning')) * 60));
    castSpell(c, w, 'hyper');
    expect(cooldownOf(c.magic!, 'lightning', w.tick)).toBeLessThan(base * 0.5);
    expect(cooldownOf(c.magic!, 'focus', w.tick)).toBe(cooldownOf({ ...c.magic!, hyperUntil: 0 }, 'focus', w.tick));
  });

  it('チェインボルト: 近くの敵へ飛び移る', () => {
    const { w, c } = archmage(106);
    openGround(w, c);
    const a = placeFoe(w, c.x + 4, c.y);
    const b = placeFoe(w, c.x + 6, c.y);
    const z = placeFoe(w, c.x + 6, c.y + 2);
    expect(castSpell(c, w, 'chain', { id: a.id, x: a.x, y: a.y })).toBe(true);
    for (const e of [a, b, z]) expect(injSum(e.health)).toBeGreaterThan(0);
  });

  it('イグナイト・フリーズ: 範囲の敵だけにダメージ（味方は無傷）。フリーズは雪・鈍足・火を消す', () => {
    const { w, c } = archmage(107);
    openGround(w, c);
    const ally = w.colonists[1];
    const e = placeFoe(w, c.x + 4, c.y);
    ally.x = ally.fromX = c.x + 4;
    ally.y = ally.fromY = c.y + 1;
    ally.path = [];
    const hp0 = injSum(ally.health);
    expect(castSpell(c, w, 'ignite', { x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health, 'burn')).toBeGreaterThan(0);
    expect(injSum(ally.health)).toBe(hp0);
    expect(w.fires.map.has(w.idx(e.x, e.y))).toBe(true);
    expect(w.fires.map.has(w.idx(ally.x, ally.y))).toBe(false); // 味方のマスには火をつけない
    expect(castSpell(c, w, 'freeze', { x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health, 'frost')).toBeGreaterThan(0);
    expect(injSum(ally.health)).toBe(hp0);
    expect(e.slowUntil).toBeGreaterThan(w.tick);
    expect(w.fires.map.has(w.idx(e.x, e.y))).toBe(false);
    expect(w.snow[w.idx(e.x, e.y)]).toBeGreaterThan(0);
    expect(igniteEffect(10).radius).toBe(2);
    expect(freezeEffect(0).radius).toBe(1);
  });

  it('プリズムランス: 直線上の敵すべてに防具を無視して当たり、壁で止まる', () => {
    const { w, c } = archmage(108);
    openGround(w, c);
    const a = placeFoe(w, c.x + 2, c.y);
    const b = placeFoe(w, c.x + 6, c.y);
    b.armor = 'plate';
    const off = placeFoe(w, c.x + 3, c.y + 3);
    expect(castSpell(c, w, 'prism', { x: c.x + 1, y: c.y })).toBe(true);
    expect(injSum(a.health)).toBeGreaterThan(0);
    expect(injSum(b.health)).toBeGreaterThan(0);
    expect(injSum(off.health)).toBe(0);
    // 壁で止まる
    w.addThing('wall', c.x, c.y - 3);
    const tiles = lineTiles(w, c, c.x, c.y - 1, 10);
    expect(tiles.length).toBe(2);
  });

  it('ブリンク: 見えている歩ける場所へ瞬間移動', () => {
    const { w, c } = archmage(109);
    openGround(w, c);
    const x0 = c.x;
    expect(castSpell(c, w, 'blink', { x: c.x + 4, y: c.y })).toBe(true);
    expect(c.x).toBe(x0 + 4);
    c.magic!.spells.blink.ready = 0;
    expect(castSpell(c, w, 'blink', { x: c.x + 30, y: c.y })).toBe(false); // 遠すぎる
  });

  it('戦闘中は攻撃魔法を自動で詠唱する（命令モードの待機中も）', () => {
    const { w, c } = archmage(110);
    openGround(w, c);
    for (const k of ['bullet', 'lightning']) c.magic!.spells[k].auto = true;
    const e = placeFoe(w, c.x + 5, c.y);
    expect(tryCombatSpell(c, w, e)).toBe(true);
    expect(c.magic!.cast?.key).toBe('lightning');
    run(w, castTicks('lightning', profOf(c.magic, 'lightning')) + 2);
    expect(c.magic!.spells.lightning.uses).toBe(1);
  });

  it('魔法を覚えた襲撃者は住人に攻撃魔法を使う', () => {
    const w = noTraits(World.create(111));
    const c = w.colonists[0];
    openGround(w, c);
    const e = placeFoe(w, c.x + 5, c.y);
    e.magic = { mana: 0, jobs: [], levels: { mage: { level: 20, xp: 0 } }, spells: {} };
    takeJob(e, null, 'mage');
    e.magic.mana = maxMana(e.magic);
    expect(tryCombatSpell(e, w, c)).toBe(true);
  });

  it('魔導士の書: 作れない。行商人（旅商ギルド）がまれに売り、頼みごとのお礼でもらえる。使うと魔導士に就く', () => {
    expect(RECIPES.some((r) => r.key === 'magebook')).toBe(false);
    expect(FACTIONS_BY_KEY.guild.stock!.some(([d]) => d === 'magebook')).toBe(true);
    expect(STOCK_CHANCE.magebook).toBeLessThan(0.5);
    expect(itemValue('magebook')).toBeGreaterThan(1000);
    expect(REQUEST_BOOK_CHANCE).toBeGreaterThan(0);
    const w = World.create(112);
    const c = w.colonists[0];
    w.dropItem(c.x + 1, c.y, 'magebook', 1);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'magebook')![0];
    expect(orderAwaken(c, w, i)).toMatch(/目覚め/); // 目覚める前は読めない
    takeJob(c, w, raceJobFor(c.species));
    expect(orderAwaken(c, w, i)).toBeNull();
    run(w, 1200);
    expect(c.magic?.jobs).toEqual([raceJobFor(c.species), 'mage']);
    expect(c.magic!.spells.ignite).toBeDefined();
    // 頼みごとのお礼
    w.pendingEvents.push({ id: 999, kind: 'request', title: '', text: '', accept: '', decline: '', expiresAt: w.tick + 100, faction: 'tsukimi', need: 0, reward: 'magebook' });
    resolveChoice(w, 999, true);
    expect(w.countItem('magebook')).toBe(1);
  });

  it('詠唱中の魔法はセーブ・ロードで引き継がれ、凍傷も読める', () => {
    const { w, c } = archmage(113);
    beginCast(c, w, 'focus');
    w.hurtColonist(c, 3, 'frost', 'torso');
    c.slowUntil = w.tick + 100;
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.colonists[0].magic!.cast).toEqual(c.magic!.cast);
    expect(w2.colonists[0].health.injuries.some((x) => x.kind === 'frost')).toBe(true);
    expect(w2.colonists[0].slowUntil).toBe(c.slowUntil);
  });
});

import { healEffect, regenEffect, circleEffect, medifyEffect } from '../src/data/spells';
import { buffPower } from '../src/sim/buffs';
import { tendAll } from '../src/sim/health';
import { tryAutoHeal } from '../src/sim/healing';
import { stepCastOrder } from '../src/sim/spellcast';

/** 癒術士 Lv40（全部の魔法）＋マナ満タン・自動オフ */
const archhealer = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { healer: { level: 40, xp: 0 } }, spells: {} };
  takeJob(c, w, 'healer');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  return { w, c };
};

describe('魔法とジョブ（その3: 癒術士）', () => {
  it('癒術士 Lv1/12/18/28 でヒール・メディファイ・ヒーリングサークル・リジェネレート', () => {
    const w = noTraits(World.create(201));
    const c = w.colonists[0];
    takeJob(c, w, 'healer');
    expect(Object.keys(c.magic!.spells)).toEqual(['heal']);
    expect(c.magic!.spells.heal.auto).toBe(true); // ヒールは初期で自動
    const st = c.magic!.levels.healer;
    st.level = 27;
    addJobXp(c, w, 1e6); // Lv27 から上がると Lv28 までの魔法を覚える
    for (const k of ['heal', 'medify', 'healcircle', 'regen']) expect(c.magic!.spells[k]).toBeDefined();
  });

  it('ヒール: 重い傷から治し、出血を止める。失った部位は戻らない。けががない相手には使えない', () => {
    const { w, c } = archhealer(202);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    expect(castSpell(c, w, 'heal', { id: o.id, x: o.x, y: o.y })).toBe(false); // けががない
    w.hurtColonist(o, 20, 'burn', 'torso');
    w.hurtColonist(o, 6, 'cut', 'larm');
    o.health.lost.rarm = 'lost';
    expect(bleedRate(o.health)).toBeGreaterThan(0);
    const before = injSum(o.health);
    expect(castSpell(c, w, 'heal', { id: o.id, x: o.x, y: o.y })).toBe(true);
    const amt = healEffect(0).amount;
    expect(before - injSum(o.health)).toBeCloseTo(Math.min(before, amt));
    expect(injSum(o.health, 'burn')).toBeLessThan(20 - amt + 0.01); // やけど（重い方）から
    expect(bleedRate(o.health)).toBe(0); // 傷口がふさがる
    expect(o.health.lost.rarm).toBe('lost');
  });

  it('ヒール・リジェネレートは敵や動物にもかけられる', () => {
    const { w, c } = archhealer(203);
    openGround(w, c);
    const e = placeFoe(w, c.x + 3, c.y);
    w.hurtEnemy(e, 10, 'cut');
    expect(castSpell(c, w, 'heal', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(e.tended).toBe(true);
    expect(castSpell(c, w, 'regen', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(buffPower(e, 'regen', w.tick)).toBeCloseTo(regenEffect(0).mult);
    expect(buffPower(e, 'regen', w.tick + regenEffect(0).hours * TICKS_PER_HOUR + 1)).toBe(0); // 時間で切れる
  });

  it('リジェネレート: 傷の治りが速くなる', () => {
    const mk = (regen: boolean) => {
      const { w, c } = archhealer(204);
      w.hurtColonist(c, 10, 'bruise', 'lleg');
      tendAll(c, 1);
      if (regen) castSpell(c, w, 'regen', { id: c.id, x: c.x, y: c.y });
      run(w, 4000);
      return injSum(c.health);
    };
    expect(mk(true)).toBeLessThan(mk(false) - 0.5);
  });

  it('メディファイ: 食中毒を軽くする（熟練度10で治る）。病気でなければ使えない', () => {
    const { w, c } = archhealer(205);
    expect(castSpell(c, w, 'medify', { id: c.id, x: c.x, y: c.y })).toBe(false);
    c.poisonUntil = w.tick + 20000;
    expect(castSpell(c, w, 'medify', { id: c.id, x: c.x, y: c.y })).toBe(true);
    expect(c.poisonUntil! - w.tick).toBeCloseTo(20000 * (1 - medifyEffect(0).cure), -1);
    c.magic!.spells.medify.uses = 1e6;
    c.magic!.spells.medify.ready = 0;
    expect(castSpell(c, w, 'medify', { id: c.id, x: c.x, y: c.y })).toBe(true);
    expect(c.poisonUntil).toBeUndefined();
  });

  it('ヒーリングサークル: 輪の中の味方（住人・捕虜）を毎秒治し、敵は治さない。時間で消え、セーブに残る', () => {
    const { w, c } = archhealer(206);
    openGround(w, c);
    const e = placeFoe(w, c.x + 1, c.y);
    w.hurtEnemy(e, 8, 'bruise');
    w.downEnemy(e); // ダウンした敵（捕虜ではない）
    w.hurtColonist(c, 10, 'bruise', 'torso');
    expect(castSpell(c, w, 'healcircle', { x: c.x, y: c.y })).toBe(true);
    expect(w.healZones.length).toBe(1);
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.healZones.length).toBe(1);
    const cb = injSum(c.health), eb = injSum(e.health);
    run(w, 300);
    expect(cb - injSum(c.health)).toBeGreaterThan(circleEffect(0).perSec * 3);
    expect(injSum(e.health)).toBeGreaterThan(eb - 0.5); // 敵はほとんど治らない（自然に治るぶんだけ）
    run(w, circleEffect(0).secs * 60);
    expect(w.healZones.length).toBe(0);
  });

  it('ヒールの自動使用: 出血中の味方に詠唱を始める。命令で味方をねらうこともできる', () => {
    const { w, c } = archhealer(207);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    expect(tryAutoHeal(c, w)).toBe(false); // 自動オフ
    c.magic!.spells.heal.auto = true;
    expect(tryAutoHeal(c, w)).toBe(false); // だれもけがしていない
    w.hurtColonist(o, 8, 'cut', 'torso');
    expect(tryAutoHeal(c, w)).toBe(true);
    expect(c.magic!.cast).toMatchObject({ key: 'heal', id: o.id });
    cancelCast(c);
    expect(stepCastOrder(c, w, { key: 'heal', id: o.id, x: o.x, y: o.y })).toBe('done');
    expect(c.magic!.cast?.key).toBe('heal');
  });

  it('癒術士の書: 作れない。行商人がまれに売る。使うと癒術士に就く', () => {
    expect(RECIPES.some((r) => r.key === 'healbook')).toBe(false);
    expect(FACTIONS_BY_KEY.guild.stock!.some(([d]) => d === 'healbook')).toBe(true);
    expect(STOCK_CHANCE.healbook).toBeLessThan(0.5);
    const w = World.create(208);
    const c = w.colonists[0];
    w.dropItem(c.x + 1, c.y, 'healbook', 1);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'healbook')![0];
    expect(orderAwaken(c, w, i)).toMatch(/目覚め/); // 目覚める前は読めない
    takeJob(c, w, raceJobFor(c.species));
    expect(orderAwaken(c, w, i)).toBeNull();
    run(w, 1200);
    expect(c.magic?.jobs).toEqual([raceJobFor(c.species), 'healer']);
  });
});

import { bumpEffect, dryadEffect, gravityEffect, growEffect } from '../src/data/spells';
import { gravityMult, plantVigorMax } from '../src/sim/nature';

/** 自然術士 Lv40（全部の魔法）＋マナ満タン・自動オフ */
const archdruid = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { druid: { level: 40, xp: 0 } }, spells: {} };
  takeJob(c, w, 'druid');
  c.magic.mana = maxMana(c.magic);
  return { w, c };
};

describe('魔法とジョブ（その4: 自然術士）', () => {
  it('自然術士 Lv1/5/15/22/28 でバンプサンド・グロウアップ・インプローブ・グラビティ・ドライアディケーション', () => {
    const w = noTraits(World.create(301));
    const c = w.colonists[0];
    takeJob(c, w, 'druid');
    expect(Object.keys(c.magic!.spells)).toEqual(['bumpsand']);
    const { c: d } = archdruid(302);
    for (const k of ['bumpsand', 'growup', 'improve', 'gravity', 'dryad']) expect(d.magic!.spells[k]).toBeDefined();
  });

  it('バンプサンド: 横向きの土の壁を作り、1マスごとにマナを使う。時間で崩れる', () => {
    const { w, c } = archdruid(303);
    openGround(w, c);
    const len = bumpEffect(0).length;
    const mana = c.magic!.mana;
    expect(castSpell(c, w, 'bumpsand', { x: c.x + 3, y: c.y })).toBe(true);
    const walls = [...w.things.values()].filter((t) => t.def === 'earthwall');
    expect(walls.length).toBe(len);
    expect(walls.every((t) => t.x === c.x + 3)).toBe(true); // 東に撃つと縦（南北）に並ぶ
    expect(mana - c.magic!.mana).toBeCloseTo(len * 3);
    expect(w.walkable(w.idx(c.x + 3, c.y))).toBe(false);
    // マナが足りるぶんだけ
    c.magic!.mana = 6;
    c.magic!.spells.bumpsand.ready = 0;
    expect(castSpell(c, w, 'bumpsand', { x: c.x - 3, y: c.y })).toBe(true);
    expect([...w.things.values()].filter((t) => t.def === 'earthwall').length).toBe(len + 2);
    run(w, Math.round(bumpEffect(0).hours * TICKS_PER_HOUR) + 700);
    expect([...w.things.values()].some((t) => t.def === 'earthwall')).toBe(false);
  });

  it('グロウアップ: 範囲の作物と若木の成長が進む', () => {
    const { w, c } = archdruid(304);
    openGround(w, c);
    const crop = w.addThing('tree', c.x + 2, c.y, { mature: 0.2 }); // 若木
    const before = crop.mature!;
    expect(castSpell(c, w, 'growup', { x: c.x + 2, y: c.y })).toBe(true);
    expect(crop.mature ?? 1).toBeCloseTo(before + growEffect(0).amount);
  });

  it('インプローブ: 草地は肥沃な土に、砂地は草地に。岩には効かない', () => {
    const { w, c } = archdruid(305);
    openGround(w, c);
    const T = TERRAIN_BY_KEY;
    const i1 = w.idx(c.x + 3, c.y), i2 = w.idx(c.x + 3, c.y + 1);
    w.map.tiles[i2] = T.sand.id;
    expect(castSpell(c, w, 'improve', { x: c.x + 3, y: c.y })).toBe(true);
    expect(w.map.tiles[i1]).toBe(T.soil.id);
    expect(w.map.tiles[i2]).toBe(T.grass.id);
  });

  it('グラビティ: 範囲の中は全員（味方も）足が遅くなり、時間で消えてセーブに残る', () => {
    const { w, c } = archdruid(306);
    openGround(w, c);
    expect(castSpell(c, w, 'gravity', { x: c.x + 2, y: c.y })).toBe(true);
    expect(gravityMult(w, c.x + 2, c.y)).toBeCloseTo(gravityEffect(0).mult);
    expect(gravityMult(w, c.x, c.y)).toBeCloseTo(gravityEffect(0).mult); // 半径2なので自分も入る
    expect(gravityMult(w, c.x + 6, c.y)).toBe(1);
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.gravityZones.length).toBe(1);
    run(w, Math.round(gravityEffect(0).secs * 60) + 61);
    expect(w.gravityZones.length).toBe(0);
  });

  it('ドライアディケーション: オンで最大マナが減り、受けるダメージをまわりの植物が肩代わりする。尽きた植物は枯れる', () => {
    const { w, c } = archdruid(307);
    c.species = 'kitsune'; // 種族の体質で被ダメが変わらないように
    openGround(w, c);
    const base = maxMana(c.magic);
    expect(castSpell(c, w, 'dryad')).toBe(true);
    expect(c.magic!.spells.dryad.on).toBe(true);
    expect(maxMana(c.magic)).toBeCloseTo(base - dryadEffect(0).manaPenalty);
    // 植物がなければ肩代わりはない
    w.hurtColonist(c, 10, 'bruise', 'torso');
    expect(injSum(c.health)).toBeGreaterThan(9);
    const tree = w.addThing('tree', c.x + 1, c.y);
    const before = injSum(c.health);
    w.hurtColonist(c, 10, 'bruise', 'torso');
    expect(injSum(c.health) - before).toBeCloseTo(10 * (1 - dryadEffect(0).absorb));
    expect(tree.vigor).toBeCloseTo(plantVigorMax(tree) - 10 * dryadEffect(0).absorb);
    // 大きなダメージで木は枯れる
    w.hurtColonist(c, 200, 'bruise', 'larm');
    expect(w.things.has(tree.id)).toBe(false);
  });

  it('自然術士の書: 行商人がまれに売る。使うと自然術士に就く', () => {
    expect(RECIPES.some((r) => r.key === 'naturebook')).toBe(false);
    expect(FACTIONS_BY_KEY.guild.stock!.some(([d]) => d === 'naturebook')).toBe(true);
    const w = World.create(308);
    const c = w.colonists[0];
    w.dropItem(c.x + 1, c.y, 'naturebook', 1);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'naturebook')![0];
    expect(orderAwaken(c, w, i)).toMatch(/目覚め/); // 目覚める前は読めない
    takeJob(c, w, raceJobFor(c.species));
    expect(orderAwaken(c, w, i)).toBeNull();
    run(w, 1200);
    expect(c.magic?.jobs).toEqual([raceJobFor(c.species), 'druid']);
  });
});

import { auraEffect, guardEffect, invincibleEffect, powerEffect, quickEffect } from '../src/data/spells';
import { tryAutoEnchant } from '../src/sim/enchant';

/** 付与術士 Lv40（全部の魔法）＋マナ満タン・自動オフ */
const archenchanter = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { enchanter: { level: 40, xp: 0 } }, spells: {} };
  takeJob(c, w, 'enchanter');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  return { w, c };
};

describe('魔法とジョブ（その5: 付与術士）', () => {
  it('付与術士 Lv1/5/8/22/30 で覚え、どれも初期で自動オン', () => {
    const w = noTraits(World.create(401));
    const c = w.colonists[0];
    takeJob(c, w, 'enchanter');
    expect(Object.keys(c.magic!.spells)).toEqual(['power']);
    expect(c.magic!.spells.power.auto).toBe(true);
    const { c: d } = archenchanter(402);
    for (const k of ['power', 'guard', 'quick', 'restless', 'invincible']) expect(d.magic!.spells[k]).toBeDefined();
  });

  it('パワー・クイック: 範囲の味方の与ダメージ・運搬・移動・攻撃速度が上がり、時間で切れる。範囲の外と敵にはかからない', () => {
    const { w, c } = archenchanter(403);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 1;
    o.y = o.fromY = c.y;
    const far = w.colonists[2];
    const e = placeFoe(w, c.x, c.y + 1);
    const dmg = statsOf(o).damage, kg = carryKg(o), mv = statsOf(o).moveMult, cd = statsOf(o).cooldown;
    expect(castSpell(c, w, 'power', { x: c.x, y: c.y })).toBe(true);
    expect(castSpell(c, w, 'quick', { x: c.x, y: c.y })).toBe(true);
    expect(statsOf(o).damage).toBeCloseTo(dmg * (1 + powerEffect(0).dmg));
    expect(carryKg(o)).toBeGreaterThan(kg + powerEffect(0).carry * 0.5);
    expect(statsOf(o).moveMult).toBeCloseTo(mv * (1 + quickEffect(0).move));
    expect(statsOf(o).cooldown).toBeLessThan(cd);
    expect(far.buffs).toBeUndefined();
    expect(e.buffs).toBeUndefined();
    run(w, Math.round(auraEffect(0).hours * TICKS_PER_HOUR) + 120);
    expect(o.buffs ?? []).toEqual([]);
  });

  it('ガード: 受けるダメージが減り、身体強化と重ねて効く。インビンシブル中はダメージを受けない', () => {
    const { w, c } = archenchanter(404);
    c.species = 'kitsune'; // 種族の体質で被ダメが変わらないように
    castSpell(c, w, 'guard', { x: c.x, y: c.y });
    w.hurtColonist(c, 10, 'bruise', 'torso');
    expect(injSum(c.health)).toBeCloseTo(10 * (1 - guardEffect(0).cut));
    const before = injSum(c.health);
    expect(castSpell(c, w, 'invincible', { id: c.id, x: c.x, y: c.y })).toBe(true);
    w.hurtColonist(c, 50, 'cut', 'torso');
    expect(injSum(c.health)).toBeCloseTo(before);
    run(w, Math.round(invincibleEffect(0).secs * 60) + 120);
    w.hurtColonist(c, 5, 'cut', 'larm');
    expect(injSum(c.health)).toBeGreaterThan(before + 3);
  });

  it('レストレス: 睡眠・娯楽・食事が減らない。敵にもかけられる', () => {
    const { w, c } = archenchanter(405);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 1;
    o.y = o.fromY = c.y;
    expect(castSpell(c, w, 'restless', { id: o.id, x: o.x, y: o.y })).toBe(true);
    const n = { ...o.needs };
    run(w, 1500);
    expect(o.needs.food).toBeCloseTo(n.food);
    expect(o.needs.rest).toBeGreaterThanOrEqual(n.rest - 1e-9);
    const e = placeFoe(w, c.x + 2, c.y);
    c.magic!.spells.restless.ready = 0;
    expect(castSpell(c, w, 'restless', { id: e.id, x: e.x, y: e.y })).toBe(true);
  });

  it('自動使用: かかっていない味方がいれば使う。インビンシブルは敵が近いときだけ', () => {
    const { w, c } = archenchanter(406);
    openGround(w, c);
    c.magic!.spells.invincible.auto = true;
    expect(tryAutoEnchant(c, w)).toBe(false); // 敵がいない
    c.magic!.spells.guard.auto = true;
    expect(tryAutoEnchant(c, w)).toBe(true);
    expect(c.magic!.cast?.key).toBe('guard');
    cancelCast(c);
    placeFoe(w, c.x + 3, c.y);
    expect(tryAutoEnchant(c, w)).toBe(true);
    expect(c.magic!.cast?.key).toBe('invincible');
  });

  it('付与術士の書: 使うと付与術士に就く', () => {
    expect(FACTIONS_BY_KEY.guild.stock!.some(([d]) => d === 'enchantbook')).toBe(true);
    const w = World.create(407);
    const c = w.colonists[0];
    w.dropItem(c.x + 1, c.y, 'enchantbook', 1);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'enchantbook')![0];
    expect(orderAwaken(c, w, i)).toMatch(/目覚め/); // 目覚める前は読めない
    takeJob(c, w, raceJobFor(c.species));
    expect(orderAwaken(c, w, i)).toBeNull();
    run(w, 1200);
    expect(c.magic?.jobs).toEqual([raceJobFor(c.species), 'enchanter']);
  });
});

import { pullEffect, summonEffect } from '../src/data/spells';
import { GOLEM_TAUNT, spawnSummons, summonsOf } from '../src/sim/summon';

/** 召喚士 Lv60（全部の魔法）＋マナ満タン・自動オフ。住人はほかの仕事をしない */
const archsummoner = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { summoner: { level: 60, xp: 0 } }, spells: {} };
  takeJob(c, w, 'summoner');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};
const maxProf = (c: Colonist, key: string) => (c.magic!.spells[key].uses = SPELL_BY_KEY[key].profUses[9]);

describe('魔法とジョブ（その6: 召喚士）', () => {
  it('召喚士 Lv1/10/20/40/60 で覚える。Lv60で最大マナはドラゴンに足りる', () => {
    const w = noTraits(World.create(501));
    const c = w.colonists[0];
    takeJob(c, w, 'summoner');
    expect(Object.keys(c.magic!.spells)).toEqual(['summon']);
    const { c: d } = archsummoner(502);
    for (const k of ['summon', 'summonFairy', 'summonGolem', 'summonDevil', 'summonDragon']) expect(d.magic!.spells[k]).toBeDefined();
    expect(maxMana(d.magic)).toBeGreaterThanOrEqual(SPELL_BY_KEY.summonDragon.cost);
  });

  it('1回で呼ぶ数: 熟練度0は1体、熟練度10でフェアリー3・ゴーレム3・デビル2・ドラゴン1', () => {
    expect(['fairy', 'golem', 'devil', 'dragon'].map((k) => summonEffect(k, 0).count)).toEqual([1, 1, 1, 1]);
    expect(['fairy', 'golem', 'devil', 'dragon'].map((k) => summonEffect(k, 10).count)).toEqual([3, 3, 2, 1]);
    const { w, c } = archsummoner(503);
    openGround(w, c);
    expect(castSpell(c, w, 'summonFairy', { x: c.x + 2, y: c.y })).toBe(true);
    expect(summonsOf(w, c.id, 'fairy').length).toBe(1);
    maxProf(c, 'summonGolem');
    expect(castSpell(c, w, 'summonGolem', { x: c.x - 2, y: c.y })).toBe(true);
    const golems = summonsOf(w, c.id, 'golem');
    expect(golems.length).toBe(3);
    // 熟練度が高いほど丈夫で、ダメージを受けにくい
    expect(golems[0].health.size).toBeCloseTo(2.4 * summonEffect('golem', 10).size);
    // 同時に出せる数の上限はない（待ち時間だけ）
    c.magic!.spells.summonFairy.ready = 0;
    c.magic!.mana = maxMana(c.magic);
    expect(castSpell(c, w, 'summonFairy', { x: c.x + 2, y: c.y })).toBe(true);
    expect(summonsOf(w, c.id, 'fairy').length).toBe(2);
    // 歩けない場所には呼べない
    w.map.tiles[w.idx(c.x + 3, c.y + 3)] = 6;
    w.structureVersion++;
    c.magic!.spells.summonDevil.ready = 0;
    expect(castSpell(c, w, 'summonDevil', { x: c.x + 3, y: c.y + 3 })).toBe(false);
  });

  it('召喚獣は時間で消え、死体を残さない。食べない・資産に数えない・調教しない', () => {
    const { w, c } = archsummoner(504);
    openGround(w, c);
    const before = colonyWealth(w).animals;
    const [a] = spawnSummons(w, c, 'devil', 0, c.x + 2, c.y);
    expect(a.tame).toBe(true);
    expect(a.train).toBeUndefined();
    expect(colonyWealth(w).animals).toBe(before);
    const corpses = () => [...w.items.values()].filter((s) => ITEM_BY_KEY[s.def].group === 'corpse').length;
    const n = corpses();
    run(w, TICKS_PER_HOUR);
    expect(a.food).toBe(1);
    run(w, Math.round(summonEffect('devil', 0).hours * TICKS_PER_HOUR));
    expect(w.animals.includes(a)).toBe(false);
    expect(corpses()).toBe(n);
    // 倒れても消える
    const [b] = spawnSummons(w, c, 'fairy', 0, c.x + 2, c.y);
    for (let k = 0; k < 30 && !b.gone; k++) (hurtAnimal(w, b, 30, undefined, 'cut'), run(w, 61));
    expect(b.gone).toBe(true);
    expect(corpses()).toBe(n);
  });

  it('サモン: 範囲の中の者（住人・敵・動物）を自分のそばへ引き寄せる', () => {
    const { w, c } = archsummoner(505);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 6;
    o.y = o.fromY = c.y;
    const e = placeFoe(w, c.x + 6, c.y + 1);
    expect(pullEffect(0).radius).toBe(1);
    expect(castSpell(c, w, 'summon', { x: c.x + 6, y: c.y })).toBe(true);
    expect(Math.max(Math.abs(o.x - c.x), Math.abs(o.y - c.y))).toBe(1);
    expect(Math.max(Math.abs(e.x - c.x), Math.abs(e.y - c.y))).toBe(1);
    expect(o.x !== e.x || o.y !== e.y).toBe(true);
  });

  it('フェアリーはコロニーゾーンの汚れを掃除し、ゴーレムは指定した岩を掘る', () => {
    const { w, c } = archsummoner(506);
    openGround(w, c);
    const fi = w.idx(c.x + 3, c.y + 1);
    w.homeArea[fi] = 1;
    w.addFilth(fi, 'dirt', 2);
    spawnSummons(w, c, 'fairy', 0, c.x, c.y);
    const ri = w.idx(c.x - 3, c.y);
    w.map.tiles[ri] = 6; // 岩山
    w.structureVersion++;
    w.designations.set(ri, 'mine');
    spawnSummons(w, c, 'golem', 0, c.x, c.y);
    run(w, 1500);
    expect(w.filth.has(fi)).toBe(false);
    run(w, 1500);
    expect(w.map.tiles[ri]).not.toBe(6);
    expect([...w.items.values()].some((s) => s.def === 'stone')).toBe(true);
  });

  it('フェアリーも近くの物をまとめてインベントリに拾い、備蓄所へ下ろす', () => {
    const { w, c } = archsummoner(508);
    openGround(w, c);
    w.items.clear();
    for (const o of w.colonists) for (const k of Object.keys(o.priorities)) o.priorities[k as keyof typeof o.priorities] = 0;
    w.paintZone('stockpile', [0, 1, 2].map((d) => w.idx(c.x - 5 + d, c.y - 5)));
    w.dropItem(c.x + 3, c.y, 'stone', 4);
    w.dropItem(c.x + 4, c.y + 1, 'wood', 6);
    const [f] = spawnSummons(w, c, 'fairy', 0, c.x, c.y);
    let kinds = 0;
    for (let t = 0; t < 3000; t++) {
      w.step();
      kinds = Math.max(kinds, f.inv?.length ?? 0);
    }
    expect(kinds).toBe(2);
    expect(w.countStored('stone')).toBe(4);
    expect(w.countStored('wood')).toBe(6);
  });

  it('ゴーレムは囮: 襲撃者は少し遠くのゴーレムを住人より先に狙う', () => {
    const { w, c } = archsummoner(507);
    openGround(w, c);
    const e = placeFoe(w, c.x + 3, c.y);
    const [g] = spawnSummons(w, c, 'golem', 0, c.x + 3, c.y + 4);
    g.x = g.fromX = e.x;
    g.y = g.fromY = e.y + 3 + GOLEM_TAUNT - 1;
    run(w, 40);
    expect(e.targetId).toBe(g.id);
  });

  it('デビルは召喚士に付き従って近くの敵と戦い、ドラゴンは炎の息で敵の群れを焼く', () => {
    const { w, c } = archsummoner(508);
    openGround(w, c);
    const [dv] = spawnSummons(w, c, 'devil', 0, c.x - 4, c.y);
    const e = placeFoe(w, c.x + 4, c.y);
    run(w, 600);
    expect(injSum(e.health) > 0 || e.state !== 'raid').toBe(true);
    expect(dv.gone).toBeFalsy();
    const { w: w2, c: c2 } = archsummoner(509);
    openGround(w2, c2);
    const foes = [placeFoe(w2, c2.x + 4, c2.y), placeFoe(w2, c2.x + 4, c2.y + 1), placeFoe(w2, c2.x + 5, c2.y)];
    spawnSummons(w2, c2, 'dragon', 0, c2.x + 1, c2.y);
    run(w2, 200);
    expect(foes.filter((f) => f.health.injuries.some((i) => i.kind === 'burn')).length).toBeGreaterThanOrEqual(2);
  });

  it('徴兵中はフェアリー・ゴーレムも仕事をやめて付き従う', () => {
    const { w, c } = archsummoner(510);
    openGround(w, c);
    const [f] = spawnSummons(w, c, 'fairy', 0, c.x + 6, c.y + 6);
    c.drafted = true;
    run(w, 800);
    expect(Math.max(Math.abs(f.x - c.x), Math.abs(f.y - c.y))).toBeLessThanOrEqual(3);
  });

  it('戦闘中は自動でデビルを呼ぶ（自分のデビルがいるうちは呼ばない）', () => {
    const { w, c } = archsummoner(511);
    openGround(w, c);
    c.magic!.spells.summonDevil.auto = true;
    const e = placeFoe(w, c.x + 6, c.y);
    expect(tryCombatSpell(c, w, e)).toBe(true);
    expect(c.magic!.cast?.key).toBe('summonDevil');
    run(w, 400);
    expect(summonsOf(w, c.id, 'devil').length).toBe(1);
    c.magic!.spells.summonDevil.ready = 0;
    expect(tryCombatSpell(c, w, e) && c.magic!.cast?.key === 'summonDevil').toBe(false);
  });

  it('召喚獣はセーブ・ロードで残る（仕事の予約も）', () => {
    const { w, c } = archsummoner(512);
    openGround(w, c);
    const [a] = spawnSummons(w, c, 'golem', 3, c.x + 1, c.y);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const a2 = b.animals.find((x) => x.id === a.id)!;
    expect(a2.summon).toEqual(a.summon);
    expect(a2.train).toBeUndefined();
  });
});

import { curseEffect, deathlessEffect, initiationEffect, burstEffect } from '../src/data/spells';
import { freeUndead, orderUndeadAttack, orderUndeadHold, undeadOf } from '../src/sim/necro';

/** 闇魔導士 Lv35（全部の魔法）＋マナ満タン・自動オフ。住人はほかの仕事をしない */
const archnecro = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { necromancer: { level: 35, xp: 0 } }, spells: {} };
  takeJob(c, w, 'necromancer');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};
const refill = (c: Colonist) => {
  c.magic!.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic!.spells)) s.ready = 0;
};
/** 敵を倒して死体を置く（武器は持たせない。そのマスを返す） */
const foeCorpse = (w: World, x: number, y: number) => {
  const e = placeFoe(w, x, y);
  e.weapon = null;
  w.items.delete(w.idx(x, y)); // 置いてあった物をどける
  w.killEnemy(e);
  expect(w.items.get(w.idx(x, y))?.def).toBe('corpse_human');
  return w.idx(x, y);
};
/** 住人を死なせて、死体のあるマス（持ち物が先に落ちるので、となりのこともある） */
const colonistCorpse = (w: World, o: Colonist): [number, number] => {
  w.killColonist(o);
  const i = [...w.items.entries()].find(([, st]) => st.keep?.corpse?.name === o.name)![0];
  return w.xy(i);
};

describe('魔法とジョブ（その7: 闇魔導士）', () => {
  it('闇魔導士 Lv1/5/15/22/35 で覚える', () => {
    const w = noTraits(World.create(601));
    const c = w.colonists[0];
    takeJob(c, w, 'necromancer');
    expect(Object.keys(c.magic!.spells)).toEqual(['initiation']);
    const { c: d } = archnecro(602);
    for (const k of ['initiation', 'curse', 'necroburst', 'spellseal', 'deathless']) expect(d.magic!.spells[k]).toBeDefined();
    expect(maxMana(d.magic)).toBeGreaterThanOrEqual(SPELL_BY_KEY.deathless.cost);
  });

  it('イニシエーション: 襲撃者の死体が元の見た目のアンデッドになる。死体は消え、資産に数えない', () => {
    const { w, c } = archnecro(603);
    openGround(w, c);
    const before = colonyWealth(w).animals;
    const i = foeCorpse(w, c.x + 3, c.y);
    const corpse = w.items.get(i)!;
    expect(corpse.keep?.corpse?.look).toBeDefined();
    expect(castSpell(c, w, 'initiation', { x: c.x + 3, y: c.y })).toBe(true);
    expect(w.items.get(i)).toBeUndefined();
    const [u] = undeadOf(w, c.id);
    expect(u.def).toBe('undead');
    expect(u.summon!.undead!.look).toEqual(corpse.keep!.corpse!.look);
    expect(u.tame).toBe(true);
    expect(colonyWealth(w).animals).toBe(before);
    // 死体のないところには使えない
    refill(c);
    expect(castSpell(c, w, 'initiation', { x: c.x - 4, y: c.y })).toBe(false);
  });

  it('腐った死体は弱く、白骨はスケルトン。動物・魔物の死体はその動物のアンデッド', () => {
    const { w, c } = archnecro(604);
    openGround(w, c);
    const sizeOf = (rot: number) => {
      w.dropCorpse(c.x + 2, c.y, 'corpse_human', 'テスト', rot);
      refill(c);
      expect(castSpell(c, w, 'initiation', { x: c.x + 2, y: c.y })).toBe(true);
      const list = undeadOf(w, c.id);
      return list[list.length - 1];
    };
    c.magic!.spells.initiation.uses = SPELL_BY_KEY.initiation.profUses[9]; // 上限5体
    const fresh = sizeOf(0), rotten = sizeOf(5), bones = sizeOf(20);
    expect(rotten.health.size!).toBeLessThan(fresh.health.size ?? 1);
    expect(bones.def).toBe('skeleton');
    expect(bones.health.size!).toBeLessThan(rotten.health.size!);
    w.dropCorpse(c.x - 2, c.y, 'corpse_graywolf');
    refill(c);
    expect(castSpell(c, w, 'initiation', { x: c.x - 2, y: c.y })).toBe(true);
    w.dropCorpse(c.x, c.y + 2, 'corpse_wolf');
    refill(c);
    expect(castSpell(c, w, 'initiation', { x: c.x, y: c.y + 2 })).toBe(true);
    expect(undeadOf(w, c.id).map((a) => a.def).slice(-2)).toEqual(['graywolf', 'deadwolf']);
  });

  it('同時に動かせる数は熟練度で決まり、超えると古いものから崩れる', () => {
    expect(initiationEffect(0).max).toBe(1);
    expect(initiationEffect(10).max).toBe(5);
    const { w, c } = archnecro(605);
    openGround(w, c);
    foeCorpse(w, c.x + 2, c.y);
    foeCorpse(w, c.x - 2, c.y);
    expect(castSpell(c, w, 'initiation', { x: c.x + 2, y: c.y })).toBe(true);
    const first = undeadOf(w, c.id)[0];
    refill(c);
    expect(castSpell(c, w, 'initiation', { x: c.x - 2, y: c.y })).toBe(true);
    expect(first.gone).toBe(true);
    expect(undeadOf(w, c.id).length).toBe(1);
  });

  it('住人の死体をアンデッドにすると、みんなの気分が下がる', () => {
    const { w, c } = archnecro(606);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    const [ox, oy] = colonistCorpse(w, o);
    expect(w.items.get(w.idx(ox, oy))?.keep?.corpse?.colonist).toBe(true);
    expect(castSpell(c, w, 'initiation', { x: ox, y: oy })).toBe(true);
    expect(c.thoughts.some((t) => t.key === 'defiledFriend')).toBe(true);
    expect(undeadOf(w, c.id)[0].summon!.undead!.look).toEqual(o.look);
  });

  it('アンデッドは時間では消えず、ダウンすると崩れて消える（死体は残らない）。傷は自然に治る', () => {
    const { w, c } = archnecro(607);
    openGround(w, c);
    foeCorpse(w, c.x + 2, c.y);
    castSpell(c, w, 'initiation', { x: c.x + 2, y: c.y });
    const [u] = undeadOf(w, c.id);
    hurtAnimal(w, u, 8, undefined, 'cut');
    const hurt = injSum(u.health);
    run(w, TICKS_PER_HOUR * 3);
    expect(u.gone).toBeFalsy();
    expect(injSum(u.health)).toBeLessThan(hurt);
    expect(u.health.blood).toBe(1);
    const corpses = () => [...w.items.values()].filter((s) => ITEM_BY_KEY[s.def].group === 'corpse').length;
    const n = corpses();
    for (let k = 0; k < 30 && !u.gone; k++) hurtAnimal(w, u, 30, undefined, 'cut');
    expect(u.gone).toBe(true);
    expect(corpses()).toBe(n);
  });

  it('命令: 地面をタップでそこで待機、敵をタップで攻撃。解除すると闇魔導士に付き従う', () => {
    const { w, c } = archnecro(608);
    openGround(w, c);
    foeCorpse(w, c.x + 1, c.y);
    castSpell(c, w, 'initiation', { x: c.x + 1, y: c.y });
    const [u] = undeadOf(w, c.id);
    const [hx, hy] = [c.x - 5, c.y + 3];
    orderUndeadHold(w, u, hx, hy);
    run(w, 900);
    expect([u.x, u.y]).toEqual([hx, hy]);
    const e = placeFoe(w, c.x + 6, c.y - 4); // 待機の場所から遠い敵: 命令がなければ相手にしない
    run(w, 60);
    expect(injSum(e.health)).toBe(0);
    orderUndeadAttack(u, e.id);
    run(w, 900);
    expect(injSum(e.health) > 0 || e.state !== 'raid').toBe(true);
    freeUndead(u);
    w.enemies = [];
    run(w, 900);
    expect(Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y))).toBeLessThanOrEqual(3);
  });

  it('カース: 範囲の敵の移動・攻撃・命中が下がる（味方にはかからない）', () => {
    const { w, c } = archnecro(609);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    const ally = w.colonists[1];
    ally.x = ally.fromX = c.x + 4;
    ally.y = ally.fromY = c.y + 1;
    const s0 = statsOf(e), a0 = statsOf(ally);
    expect(castSpell(c, w, 'curse', { x: c.x + 4, y: c.y })).toBe(true);
    const s1 = statsOf(e), k = curseEffect(profOf(c.magic, 'curse'));
    expect(s1.damage).toBeCloseTo(s0.damage * (1 - k.dmg));
    expect(s1.accuracy).toBeCloseTo(s0.accuracy * (1 - k.acc));
    expect(s1.moveMult).toBeCloseTo(s0.moveMult * (1 - k.move));
    expect(statsOf(ally)).toEqual(a0);
    run(w, Math.round(k.secs * 60) + 120);
    expect(e.buffs?.some((b) => b.key === 'curse')).toBeFalsy();
  });

  it('ネクロバースト: 死体を爆発させて範囲の敵にダメージ。アンデッドを使うと威力が上がって消える', () => {
    const { w, c } = archnecro(610);
    openGround(w, c);
    const i = foeCorpse(w, c.x + 4, c.y);
    const e = placeFoe(w, c.x + 5, c.y);
    const ally = w.colonists[1];
    ally.x = ally.fromX = c.x + 4;
    ally.y = ally.fromY = c.y + 1;
    expect(castSpell(c, w, 'necroburst', { x: c.x + 4, y: c.y })).toBe(true);
    expect(w.items.get(i)).toBeUndefined();
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(injSum(ally.health)).toBe(0);
    // アンデッド
    foeCorpse(w, c.x - 3, c.y);
    refill(c);
    castSpell(c, w, 'initiation', { x: c.x - 3, y: c.y });
    const [u] = undeadOf(w, c.id);
    refill(c);
    expect(castSpell(c, w, 'necroburst', { x: u.x, y: u.y })).toBe(true);
    expect(u.gone).toBe(true);
    expect(burstEffect(0).undead).toBeGreaterThan(1);
    // 何もない場所には使えない
    refill(c);
    expect(castSpell(c, w, 'necroburst', { x: c.x, y: c.y - 5 })).toBe(false);
  });

  it('スペルシール: 敵の魔法を封じ、詠唱を止める', () => {
    const { w, c } = archnecro(611);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    takeJob(e, w, 'mage');
    e.magic!.mana = 100;
    e.magic!.spells.ignite = { uses: 0, ready: 0, auto: true };
    expect(beginCast(e, w, 'ignite', { x: c.x, y: c.y })).toBe(true);
    expect(castSpell(c, w, 'spellseal', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(e.magic!.cast).toBeUndefined();
    expect(cannotCast(e, w, 'ignite')).toBe('魔法を封じられている');
  });

  it('デスレスナイト: 受けるダメージが減り、傷がみるみる治る', () => {
    const { w, c } = archnecro(612);
    openGround(w, c);
    const o = w.colonists[1];
    c.species = o.species = 'kitsune'; // 種族の体質で被ダメが変わらないように
    w.hurtColonist(o, 10, 'cut', 'torso');
    expect(castSpell(c, w, 'deathless')).toBe(true);
    w.hurtColonist(c, 10, 'cut', 'torso');
    const k = deathlessEffect(profOf(c.magic, 'deathless'));
    expect(injSum(c.health)).toBeCloseTo(10 * (1 - k.cut), 0);
    run(w, TICKS_PER_HOUR);
    expect(injSum(c.health)).toBeLessThan(injSum(o.health));
  });

  it('戦闘中の自動使用: 住人以外の死体をアンデッドに起こす（住人の死体は使わない）', () => {
    const { w, c } = archnecro(613);
    openGround(w, c);
    c.magic!.spells.initiation.auto = true;
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 1;
    o.y = o.fromY = c.y;
    colonistCorpse(w, o);
    const e = placeFoe(w, c.x + 6, c.y);
    expect(tryCombatSpell(c, w, e)).toBe(false);
    foeCorpse(w, c.x + 3, c.y + 1);
    expect(tryCombatSpell(c, w, e)).toBe(true);
    expect(c.magic!.cast?.key).toBe('initiation');
    expect([c.magic!.cast?.x, c.magic!.cast?.y]).toEqual([c.x + 3, c.y + 1]);
  });

  it('アンデッドはセーブ・ロードで残る', () => {
    const { w, c } = archnecro(614);
    openGround(w, c);
    foeCorpse(w, c.x + 2, c.y);
    castSpell(c, w, 'initiation', { x: c.x + 2, y: c.y });
    const [u] = undeadOf(w, c.id);
    orderUndeadHold(w, u, c.x, c.y + 3);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const u2 = b.animals.find((x) => x.id === u.id)!;
    expect(u2.summon).toEqual(u.summon);
    run(b, TICKS_PER_HOUR);
    expect(u2.gone).toBeFalsy();
  });
});

import { warpEffect, stopEffect, airwallEffect, accelEffect, leapEffect, YEAR_GROWTH } from '../src/data/spells';
import { stopped } from '../src/sim/chrono';
import { normalizeMagic } from '../src/sim/magic';
import { blocksSight } from '../src/sim/combat';
import { targetProblem } from '../src/sim/spellcast';
import { cropThingKey } from '../src/data/crops';

/** 時空術士 Lv55（全部の魔法）＋癒術士 Lv40（リザレクション）。マナ満タン・ほかの住人は仕事をしない */
const archchrono = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { chrono: { level: 55, xp: 0 }, r_human: { level: 40, xp: 0 } }, spells: {} };
  c.species = 'human';
  takeJob(c, w, 'r_human');
  takeJob(c, w, 'chrono');
  // 癒術士の魔法（リザレクションなど）も覚えている（天職は1つなので、魔法だけ）
  for (const k of Object.values(JOB_BY_KEY.healer.spells)) c.magic.spells[k] = { uses: 0, ready: 0, auto: SPELL_BY_KEY[k].autoDefault };
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};
/** 魔法の熟練度を p にする */
const setProf = (c: Colonist, key: string, p: number) => {
  c.magic!.spells[key].uses = p > 0 ? SPELL_BY_KEY[key].profUses[p - 1] : 0;
};

describe('魔法とジョブ（その8: 時空術士）', () => {
  it('時空術士 Lv1/16/33/40/55、癒術士 Lv40 でリザレクションを覚える。古いセーブの癒術士もロードで覚える', () => {
    const w = noTraits(World.create(701));
    const c = w.colonists[0];
    takeJob(c, w, 'chrono');
    expect(Object.keys(c.magic!.spells)).toEqual(['airwall']);
    const { c: d } = archchrono(702);
    for (const k of ['airwall', 'warp', 'stop', 'accel', 'timeleap', 'resurrect']) expect(d.magic!.spells[k]).toBeDefined();
    expect(maxMana(d.magic)).toBeGreaterThanOrEqual(SPELL_BY_KEY.timeleap.cost);
    const m = normalizeMagic({ mana: 10, jobs: ['healer'], levels: { healer: { level: 40, xp: 0 } }, spells: { heal: { uses: 0, ready: 0, auto: true } } })!;
    expect(m.spells.resurrect).toBeDefined();
  });

  it('エアウォール: 通れず射線もさえぎる見えない壁。時間がたつと消える', () => {
    const { w, c } = archchrono(703);
    openGround(w, c);
    expect(castSpell(c, w, 'airwall', { x: c.x + 2, y: c.y })).toBe(true);
    const walls = [...w.things.values()].filter((t) => t.def === 'airwall');
    expect(walls.length).toBe(airwallEffect(0).length);
    const i = w.idx(c.x + 2, c.y);
    expect(w.walkable(i)).toBe(false);
    expect(blocksSight(w, i)).toBe(true);
    expect(hasLOS(w, c, { x: c.x + 4, y: c.y })).toBe(false);
    run(w, Math.round((airwallEffect(0).secs + 15) * 60));
    expect([...w.things.values()].some((t) => t.def === 'airwall')).toBe(false);
    expect(w.walkable(i)).toBe(true);
  });

  it('ワープ: 範囲の者と物を送り先へ。マップの外や見えない場所へは送れない', () => {
    const { w, c } = archchrono(704);
    openGround(w, c);
    setProf(c, 'warp', 4);
    expect(warpEffect(4).radius).toBe(1);
    const e = placeFoe(w, c.x + 3, c.y);
    w.items.delete(w.idx(c.x + 3, c.y + 1));
    w.dropItem(c.x + 3, c.y + 1, 'wood', 7);
    expect(castSpell(c, w, 'warp', { x: c.x + 3, y: c.y, x2: c.x - 3, y2: c.y })).toBe(true);
    expect([e.x, e.y]).toEqual([c.x - 3, c.y]);
    expect(w.items.get(w.idx(c.x - 3, c.y + 1))?.def).toBe('wood');
    expect(w.items.get(w.idx(c.x + 3, c.y + 1))).toBeUndefined();
    // マップの外へは送れない
    refill(c);
    expect(targetProblem(w, c, 'warp', { x: c.x - 3, y: c.y, x2: -1, y2: c.y })).toBe('マップの外へは送れません');
    expect(castSpell(c, w, 'warp', { x: c.x - 3, y: c.y, x2: -1, y2: c.y })).toBe(false);
    // 送り先を指定しないと使えない
    expect(targetProblem(w, c, 'warp', { x: c.x - 3, y: c.y })).toBe('送り先を指定してください');
  });

  it('ストップ: 範囲の全員が止まり、ダメージを受けず、魔法も使えない。時間で切れる', () => {
    const { w, c } = archchrono(705);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 4;
    o.y = o.fromY = c.y + 1;
    const age = o.age;
    expect(castSpell(c, w, 'stop', { x: c.x + 4, y: c.y })).toBe(true);
    expect(stopped(e)).toBe(true);
    expect(stopped(o)).toBe(true);
    expect(stopped(c)).toBe(false);
    const before = injSum(e.health);
    w.hurtEnemy(e, 20, 'cut');
    expect(injSum(e.health)).toBe(before);
    const food = o.needs.food;
    const [ex, ey] = [e.x, e.y];
    run(w, 120);
    expect([e.x, e.y]).toEqual([ex, ey]);
    expect(o.needs.food).toBe(food); // 時間が止まっていて、おなかもすかない
    // 止まった者は時間の魔法も受けない
    refill(c);
    expect(castSpell(c, w, 'accel', { x: c.x + 4, y: c.y })).toBe(true);
    expect(o.age).toBe(age);
    // 止まった魔法使いは魔法を使えない
    c.buffs = [{ key: 'stop', until: w.tick + 100, power: 0 }];
    expect(cannotCast(c, w, 'airwall')).toBe('時間が止まっている');
    c.buffs = [];
    run(w, Math.round((stopEffect(0).secs + 2) * 60));
    expect(stopped(e)).toBe(false);
  });

  it('アクセラレーション: 年をとらせ、作物を育て、食べ物を傷ませる', () => {
    const { w, c } = archchrono(706);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3;
    o.y = o.fromY = c.y;
    o.age = 30;
    const crop = w.addThing(cropThingKey('potato'), c.x + 3, c.y + 1, { growth: 0.1 });
    w.items.delete(w.idx(c.x + 2, c.y));
    w.dropItem(c.x + 2, c.y, 'potato', 10);
    expect(castSpell(c, w, 'accel', { x: c.x + 3, y: c.y })).toBe(true);
    expect(o.age).toBe(31);
    expect(crop.growth).toBeCloseTo(0.1 + YEAR_GROWTH);
    expect(w.items.get(w.idx(c.x + 2, c.y))!.age).toBeCloseTo(0.5);
    // 熟練度10なら3年。食べ物は腐ってなくなる
    setProf(c, 'accel', 10);
    refill(c);
    expect(accelEffect(10).years).toBe(3);
    expect(castSpell(c, w, 'accel', { x: c.x + 3, y: c.y })).toBe(true);
    expect(o.age).toBe(34);
    expect(crop.growth).toBe(1);
    expect(w.items.get(w.idx(c.x + 2, c.y))).toBeUndefined();
  });

  it('タイムリープ: 若返り、熟練度5でけがと失った部位、熟練度10で住人の死体も戻す', () => {
    const { w, c } = archchrono(707);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3;
    o.y = o.fromY = c.y;
    o.age = 30;
    w.hurtColonist(o, 6, 'cut', 'larm');
    expect(castSpell(c, w, 'timeleap', { x: c.x + 3, y: c.y })).toBe(true);
    expect(o.age).toBe(29);
    expect(o.health.injuries.length).toBeGreaterThan(0); // 熟練度0ではけがは戻らない
    setProf(c, 'timeleap', 5);
    refill(c);
    expect(leapEffect(5).wounds).toBe(true);
    o.health.lost.lleg = 'lost';
    expect(castSpell(c, w, 'timeleap', { x: c.x + 3, y: c.y })).toBe(true);
    expect(o.health.injuries.length).toBe(0);
    expect(o.health.lost.lleg).toBeUndefined();
    // 年齢の下限
    o.age = 16;
    refill(c);
    castSpell(c, w, 'timeleap', { x: c.x + 3, y: c.y });
    expect(o.age).toBe(15);
    // 熟練度10: 死体から生き返る
    setProf(c, 'timeleap', 10);
    refill(c);
    const n = w.colonists.length;
    const [ox, oy] = colonistCorpse(w, o);
    expect(w.colonists.length).toBe(n - 1);
    expect(castSpell(c, w, 'timeleap', { x: ox, y: oy })).toBe(true);
    expect(w.colonists.length).toBe(n);
    expect(w.colonists.some((x) => x.name === o.name)).toBe(true);
  });

  it('リザレクション: 住人の死体を生き返らせる（みんなの気分が上がる）。死体がなければ使えない', () => {
    const { w, c } = archchrono(708);
    openGround(w, c);
    expect(castSpell(c, w, 'resurrect', { x: c.x + 2, y: c.y })).toBe(false);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    const name = o.name, look = o.look, skills = JSON.stringify(o.skills);
    const [ox, oy] = colonistCorpse(w, o);
    expect(c.thoughts.some((t) => t.key === 'colonistDied' || t.key === 'lostFriend')).toBe(true);
    refill(c);
    expect(castSpell(c, w, 'resurrect', { x: ox, y: oy })).toBe(true);
    const r = w.colonists.find((x) => x.name === name)!;
    expect(r).toBeDefined();
    expect(r.look).toEqual(look);
    expect(JSON.stringify(r.skills)).toBe(skills);
    expect(r.downed).toBe(false);
    expect(r.health.injuries.length).toBe(0);
    expect(c.thoughts.some((t) => t.key === 'friendRevived')).toBe(true);
    expect(c.thoughts.some((t) => t.key === 'colonistDied' || t.key === 'lostFriend')).toBe(false);
    expect([...w.items.values()].some((s) => s.keep?.corpse?.name === name)).toBe(false);
  });

  it('住人の死体の中身はセーブ・ロードで残り、ロード後も生き返らせられる', () => {
    const { w, c } = archchrono(709);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    const [ox, oy] = colonistCorpse(w, o);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.items.get(b.idx(ox, oy))?.keep?.corpse?.pawn?.name).toBe(o.name);
    const c2 = b.colonists.find((x) => x.id === c.id)!;
    c2.x = c2.fromX = ox - 1; // 持ち物が先に落ちて、死体は少し離れることがある
    c2.y = c2.fromY = oy;
    expect(targetProblem(b, c2, 'resurrect', { x: ox, y: oy })).toBe(null);
    expect(cannotCast(c2, b, 'resurrect')).toBe(null);
    expect(castSpell(c2, b, 'resurrect', { x: ox, y: oy })).toBe(true);
    expect(b.colonists.some((x) => x.name === o.name)).toBe(true);
    run(b, TICKS_PER_HOUR);
  });
});

import { whisperEffect, prayEffect, chantEffect, bindEffect, explosionEffect, EXHAUST_MOVE } from '../src/data/spells';
import { explosionScale, whisperMult } from '../src/sim/blast';
import { spellCost, tickCast } from '../src/sim/magic';
import { workSpeed as workSpeedOf } from '../src/sim/colonist';
import { statsOf as statsOfUnit } from '../src/sim/combat';

/** 爆裂魔導士 Lv75（全部の魔法）。マナ満タン・ほかの住人は仕事をしない */
const archblast = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { blaster: { level: 75, xp: 0 } }, spells: {} };
  takeJob(c, w, 'blaster');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その9: 爆裂魔導士）', () => {
  it('爆裂魔導士 Lv1/20/33/50/75 で覚える', () => {
    const w = noTraits(World.create(801));
    const c = w.colonists[0];
    takeJob(c, w, 'blaster');
    expect(Object.keys(c.magic!.spells)).toEqual(['whisper']);
    const { c: d } = archblast(802);
    for (const k of ['whisper', 'pray', 'chant', 'bind', 'explosion']) expect(d.magic!.spells[k]).toBeDefined();
    expect(maxMana(d.magic)).toBeGreaterThan(SPELL_BY_KEY.explosion.cost * 1.5);
  });

  it('囁き: 攻撃魔法のダメージが上がる（時間で切れる）', () => {
    const { w, c } = archblast(803);
    openGround(w, c);
    expect(whisperMult(c)).toBe(1);
    expect(castSpell(c, w, 'whisper')).toBe(true);
    expect(whisperMult(c)).toBeCloseTo(1 + whisperEffect(0).dmg);
    run(w, Math.round((whisperEffect(0).secs + 2) * 60));
    expect(whisperMult(c)).toBe(1);
  });

  it('祈り: シールドがダメージを先に吸収し、尽きたら消える', () => {
    const { w, c } = archblast(804);
    openGround(w, c);
    expect(castSpell(c, w, 'pray')).toBe(true);
    const sh = prayEffect(0).shield;
    w.hurtColonist(c, sh - 5, 'cut', 'torso');
    expect(c.health.injuries.length).toBe(0);
    expect(c.buffs!.find((b) => b.key === 'shield')!.amt).toBeCloseTo(5);
    w.hurtColonist(c, 12, 'cut', 'torso');
    expect(injSum(c.health)).toBeGreaterThan(0);
    expect(c.buffs?.some((b) => b.key === 'shield')).toBeFalsy();
  });

  it('詠唱: 消費マナが減る', () => {
    const { w, c } = archblast(805);
    openGround(w, c);
    expect(spellCost(c, 'bind')).toBe(SPELL_BY_KEY.bind.cost);
    expect(castSpell(c, w, 'chant')).toBe(true);
    const cut = chantEffect(0).cut;
    expect(spellCost(c, 'bind')).toBeCloseTo(SPELL_BY_KEY.bind.cost * (1 - cut));
    placeFoe(w, c.x + 6, c.y);
    const before = c.magic!.mana;
    expect(castSpell(c, w, 'bind', { x: c.x + 6, y: c.y })).toBe(true);
    expect(before - c.magic!.mana).toBeCloseTo(SPELL_BY_KEY.bind.cost * (1 - cut));
  });

  it('念じる: 遠くの範囲の敵が動けなくなる（味方はそのまま）', () => {
    const { w, c } = archblast(806);
    openGround(w, c);
    expect(bindEffect(0).range).toBeGreaterThanOrEqual(15);
    const e = placeFoe(w, c.x + 7, c.y);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 7;
    o.y = o.fromY = c.y + 1;
    expect(castSpell(c, w, 'bind', { x: c.x + 7, y: c.y })).toBe(true);
    expect(e.buffs?.some((b) => b.key === 'bind')).toBe(true);
    expect(o.buffs?.some((b) => b.key === 'bind')).toBeFalsy();
    expect(statsOfUnit(e).moveMult).toBe(0);
    const [ex, ey] = [e.x, e.y];
    run(w, 200);
    expect([e.x, e.y]).toEqual([ex, ey]);
  });

  it('エクスプロージョン: マナをすべて使い、敵だけを傷つけ、範囲の建物・木・岩壁を吹き飛ばす。使ったあとは疲れる', () => {
    const { w, c } = archblast(807);
    openGround(w, c);
    const tx = c.x + 6, ty = c.y;
    const e = placeFoe(w, tx, ty);
    const o = w.colonists[1];
    o.x = o.fromX = tx;
    o.y = o.fromY = ty + 1;
    w.addThing('wall', tx + 1, ty - 2);
    w.addThing('tree', tx - 1, ty - 2);
    const outside = w.addThing('wall', tx + explosionEffect(0).radius + 1, ty);
    const ri = w.idx(tx + 2, ty + 2);
    w.map.tiles[ri] = 6; // 岩山
    const move = statsOfUnit(c).moveMult, work = workSpeedOf(c, null);
    expect(castSpell(c, w, 'explosion', { x: tx, y: ty })).toBe(true);
    expect(c.magic!.mana).toBe(0);
    expect(e.state === 'raid' ? injSum(e.health) : 1).toBeGreaterThan(0);
    expect(e.state).not.toBe('raid'); // 倒れるか死ぬ
    expect(o.health.injuries.length).toBe(0);
    expect(w.mainAt(w.idx(tx + 1, ty - 2))).toBeUndefined();
    expect(w.mainAt(w.idx(tx - 1, ty - 2))).toBeUndefined();
    expect(w.things.has(outside.id)).toBe(true);
    expect(w.map.tiles[ri]).not.toBe(6);
    expect(c.buffs?.some((b) => b.key === 'exhaust')).toBe(true);
    expect(statsOfUnit(c).moveMult).toBeCloseTo(move * EXHAUST_MOVE);
    expect(workSpeedOf(c, null)).toBeCloseTo(work * 0.5);
  });

  it('エクスプロージョン: 最低限のマナが要り、マナが多いほど・詠唱中ほど強い', () => {
    const { w, c } = archblast(808);
    openGround(w, c);
    c.magic!.mana = SPELL_BY_KEY.explosion.cost - 1;
    expect(castSpell(c, w, 'explosion', { x: c.x + 6, y: c.y })).toBe(false);
    c.magic!.mana = 100;
    expect(explosionScale(c)).toBeCloseTo(1);
    c.magic!.mana = 150;
    expect(explosionScale(c)).toBeCloseTo(1.5);
    castSpell(c, w, 'chant');
    c.magic!.mana = 100;
    expect(explosionScale(c)).toBeCloseTo(1 / (1 - chantEffect(0).cut));
    // 詠唱中は最低限のマナも減る
    c.magic!.mana = SPELL_BY_KEY.explosion.cost - 1;
    for (const s of Object.values(c.magic!.spells)) s.ready = 0;
    expect(castSpell(c, w, 'explosion', { x: c.x + 6, y: c.y })).toBe(true);
  });

  it('戦闘中の自動使用: 祈り・囁き・詠唱を自分に、念じるを敵に。エクスプロージョンは自動では使わない', () => {
    const { w, c } = archblast(809);
    openGround(w, c);
    for (const k of ['whisper', 'pray', 'chant', 'bind']) c.magic!.spells[k].auto = true;
    const e = placeFoe(w, c.x + 8, c.y);
    const seen: string[] = [];
    for (let k = 0; k < 4; k++) {
      expect(tryCombatSpell(c, w, e)).toBe(true);
      seen.push(c.magic!.cast!.key);
      c.magic!.cast!.until = w.tick;
      tickCast(c, w);
    }
    expect(seen).toEqual(['pray', 'whisper', 'chant', 'bind']);
    expect(SPELL_BY_KEY.explosion.autoAllowed).toBe(false);
  });
});

import { distortionEffect, fortuneEffect, FORTUNE_BY_KEY, meteorEffect, starrayEffect, stellarEffect } from '../src/data/spells';
import { distortWeight, fortuneMove, fortuneOf, fortuneWork, giveFortune, rollFortune, tickTurrets, tryAstroInCombat, turrets } from '../src/sim/astro';
import { carryKg as carryKgOf } from '../src/sim/colonist';
import { powerMult as powerMultOf } from '../src/sim/enchant';
import { targetProblem as targetProblemOf } from '../src/sim/spellcast';

/** 占星術士 Lv60（全部の魔法）。マナ満タン・ほかの住人は仕事をしない */
const archastro = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { astrologer: { level: 60, xp: 0 } }, spells: {} };
  takeJob(c, w, 'astrologer');
  c.magic.mana = maxMana(c.magic);
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その10: 占星術士）', () => {
  it('占星術士 Lv1/8/15/30/60 で覚える。書は取引と頼みごとのお礼で手に入る', () => {
    const w = noTraits(World.create(901));
    const c = w.colonists[0];
    takeJob(c, w, 'astrologer');
    expect(Object.keys(c.magic!.spells)).toEqual(['fortune']);
    const { c: d } = archastro(902);
    for (const k of ['fortune', 'distortion', 'starray', 'stellar', 'meteor']) expect(d.magic!.spells[k]).toBeDefined();
    expect(maxMana(d.magic)).toBeGreaterThan(SPELL_BY_KEY.meteor.cost);
    expect(STOCK_CHANCE.starbook).toBeGreaterThan(0);
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'starbook')).toBe(true);
  });

  it('占い: 誰にでもかけられ、結果ごとに作業・移動・運搬・与ダメ・気分・傷の治りが変わる', () => {
    const { w, c } = archastro(903);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    expect(castSpell(c, w, 'fortune', { id: o.id, x: o.x, y: o.y })).toBe(true);
    expect(fortuneOf(o)).toBeDefined();
    // 結果ごとの効果
    o.buffs = [];
    const work = workSpeedOf(o, null), move = statsOfUnit(o).moveMult, carry = carryKgOf(o), dmg = powerMultOf(o);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.daikichi);
    expect(fortuneWork(o)).toBeCloseTo(1.15);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.kichi);
    expect(fortuneWork(o)).toBe(1);
    expect(fortuneMove(o)).toBeCloseTo(1.1);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.money);
    expect(carryKgOf(o)).toBeGreaterThan(carry);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.fight);
    expect(powerMultOf(o)).toBeCloseTo(dmg * 1.1);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.love);
    expect(activeThoughts(o, w).some((t) => t.label === '占い: 恋愛運' && t.mood > 0)).toBe(true);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.kyo);
    expect(activeThoughts(o, w).some((t) => t.label === '占い: 凶' && t.mood < 0)).toBe(true);
    expect(activeThoughts(o, w).some((t) => t.label === '占い: 恋愛運')).toBe(false);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.daikyo);
    expect(workSpeedOf(o, null)).toBeCloseTo(work * 0.8);
    giveFortune(w, o, 0, FORTUNE_BY_KEY.health);
    expect(o.buffs!.some((b) => b.key === 'regen')).toBe(true);
    expect(o.buffs!.filter((b) => b.key === 'fortune').length).toBe(1);
    expect(statsOfUnit(o).moveMult).toBeCloseTo(move);
    // 敵や動物にもかけられる
    const e = placeFoe(w, c.x + 3, c.y);
    for (const s of Object.values(c.magic!.spells)) s.ready = 0;
    expect(castSpell(c, w, 'fortune', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(fortuneOf(e)).toBeDefined();
    // 時間で切れる
    run(w, Math.round((fortuneEffect(0).hours + 0.1) * TICKS_PER_HOUR));
    expect(fortuneWork(o)).toBe(1);
  });

  it('占い: 熟練度が上がるほど悪い結果が出にくい', () => {
    const w = World.create(904);
    const bad = (p: number) => {
      let n = 0;
      for (let k = 0; k < 2000; k++) if (!rollFortune(w, p).good) n++;
      return n / 2000;
    };
    const b0 = bad(0), b10 = bad(10);
    expect(b0).toBeGreaterThan(0.18);
    expect(b0).toBeLessThan(0.32);
    expect(b10).toBeLessThan(0.05);
  });

  it('ディストーション: 良い出来事の重みが上がり、悪い出来事が下がる。次の脅威が延び、セーブに残る', () => {
    const { w, c } = archastro(905);
    const good = EVENTS.filter((e) => e.mood === 'good').map((e) => e.key);
    const bad = EVENTS.filter((e) => e.mood === 'bad').map((e) => e.key);
    expect(good).toEqual(expect.arrayContaining(['trader', 'cargo', 'meteor', 'allyGift', 'wanderer']));
    expect(bad).toEqual(expect.arrayContaining(['blight', 'weather']));
    expect(EVENTS.find((e) => e.key === 'raid')!.mood).toBeUndefined();
    expect(distortWeight(w, 'good')).toBe(1);
    const threat = w.nextThreatAt;
    expect(castSpell(c, w, 'distortion')).toBe(true);
    const e = distortionEffect(0);
    expect(distortWeight(w, 'good')).toBeCloseTo(e.good);
    expect(distortWeight(w, 'bad')).toBeCloseTo(e.bad);
    expect(distortWeight(w, undefined)).toBe(1);
    expect(w.nextThreatAt).toBe(threat + Math.round(e.delayHours * TICKS_PER_HOUR));
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(distortWeight(b, 'good')).toBeCloseTo(e.good);
    w.tick += Math.round(e.days * TICKS_PER_DAY) + 1;
    expect(distortWeight(w, 'good')).toBe(1);
  });

  it('スターレイ: 見えない場所（壁の向こう）の敵にも届く。敵だけに当たる', () => {
    const { w, c } = archastro(906);
    openGround(w, c);
    const tx = c.x + 6, ty = c.y;
    for (let dy = -2; dy <= 2; dy++) w.addThing('wall', c.x + 3, c.y + dy);
    w.structureVersion++;
    const e = placeFoe(w, tx, ty);
    const o = w.colonists[1];
    o.x = o.fromX = tx;
    o.y = o.fromY = ty + 1;
    expect(targetProblemOf(w, c, 'lightning', { id: e.id, x: tx, y: ty })).not.toBe(null);
    expect(targetProblemOf(w, c, 'starray', { x: tx, y: ty })).toBe(null);
    expect(starrayEffect(0).radius).toBe(0);
    expect(castSpell(c, w, 'starray', { x: tx, y: ty })).toBe(true);
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
  });

  it('ステラタレット: 置くと近くの敵を撃ち、時間で消える。壊されても消える', () => {
    const { w, c } = archastro(907);
    openGround(w, c);
    expect(castSpell(c, w, 'stellar', { x: c.x + 1, y: c.y })).toBe(true);
    const th = turrets(w)[0];
    expect(th).toBeDefined();
    expect(w.thingHp(th)).toBe(stellarEffect(0).hp);
    // 置けない場所（壁のマス）
    for (const s of Object.values(c.magic!.spells)) s.ready = 0;
    expect(targetProblemOf(w, c, 'stellar', { x: c.x + 1, y: c.y })).not.toBe(null);
    const e = placeFoe(w, c.x + 5, c.y);
    e.leaveAt = w.tick + 100000;
    for (let k = 0; k < 120; k++) {
      w.tick++;
      tickTurrets(w);
    }
    expect(injSum(e.health)).toBeGreaterThan(0);
    // 襲撃者はタレットを壊しに来る
    w.damageThing(th, 1000);
    expect(turrets(w).length).toBe(0);
    // 時間で消える
    for (const s of Object.values(c.magic!.spells)) s.ready = 0;
    expect(castSpell(c, w, 'stellar', { x: c.x - 1, y: c.y })).toBe(true);
    w.enemies = [];
    run(w, Math.round((stellarEffect(0).secs + 12) * 60));
    expect([...w.things.values()].some((t) => t.def === 'starturret')).toBe(false);
  });

  it('ステラタレット: 襲撃者は近くのタレットを先に壊そうとする', () => {
    const { w, c } = archastro(908);
    openGround(w, c);
    expect(castSpell(c, w, 'stellar', { x: c.x + 3, y: c.y })).toBe(true);
    const th = turrets(w)[0];
    c.x = c.fromX = c.x - 6; // 住人は離れたところ
    const e = placeFoe(w, th.x + 2, th.y);
    e.leaveAt = w.tick + 100000;
    e.weapon = 'club';
    w.structureVersion++;
    run(w, 600);
    expect(!w.things.has(th.id) || w.thingHp(th) < stellarEffect(0).hp).toBe(true);
  });

  it('メテオ: 範囲の敵に大ダメージ（味方は無傷）。建物・木をつぶし、岩山と鉱脈が降り積もる。見えなくても届く', () => {
    const { w, c } = archastro(909);
    openGround(w, c, 10);
    const tx = c.x + 7, ty = c.y;
    const e = placeFoe(w, tx, ty);
    const o = w.colonists[1];
    o.x = o.fromX = tx + 1;
    o.y = o.fromY = ty + 1;
    w.addThing('wall', tx - 1, ty - 1);
    w.addThing('tree', tx + 1, ty - 1);
    const outside = w.addThing('wall', tx, ty + meteorEffect(0).radius + 2);
    for (let dy = -2; dy <= 2; dy++) w.addThing('wall', c.x + 3, c.y + dy);
    w.structureVersion++;
    expect(targetProblemOf(w, c, 'meteor', { x: tx, y: ty })).toBe(null);
    const rocksBefore = w.map.tiles.filter((t) => t === 6 || t === 8 || t === 10).length;
    expect(castSpell(c, w, 'meteor', { x: tx, y: ty })).toBe(true);
    expect(e.state === 'raid' ? injSum(e.health) : 1).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
    expect(w.mainAt(w.idx(tx - 1, ty - 1))).toBeUndefined();
    expect(w.mainAt(w.idx(tx + 1, ty - 1))).toBeUndefined();
    expect(w.things.has(outside.id)).toBe(true);
    const rocksAfter = w.map.tiles.filter((t) => t === 6 || t === 8 || t === 10).length;
    expect(rocksAfter).toBeGreaterThan(rocksBefore);
    // 人のいるマスには積もらない
    expect([6, 8, 10]).not.toContain(w.map.tiles[w.idx(o.x, o.y)]);
    expect([6, 8, 10]).not.toContain(w.map.tiles[w.idx(c.x, c.y)]);
    run(w, 60);
  });

  it('自動使用: 戦闘中はタレットとスターレイ、ふだんはディストーションと占い', () => {
    const { w, c } = archastro(910);
    openGround(w, c);
    for (const k of ['fortune', 'distortion', 'starray', 'stellar']) c.magic!.spells[k].auto = true;
    const e = placeFoe(w, c.x + 7, c.y);
    expect(tryAstroInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('stellar');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    expect(turrets(w).length).toBe(1);
    expect(tryAstroInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('starray');
    delete c.magic!.cast;
    w.enemies = [];
    c.magic!.mana = maxMana(c.magic);
    for (let k = 0; k < 120 && !c.magic!.cast; k++) run(w, 1);
    expect(c.magic!.cast?.key).toBe('distortion');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    for (let k = 0; k < 120 && !c.magic!.cast; k++) run(w, 1);
    expect(c.magic!.cast?.key).toBe('fortune');
    expect(SPELL_BY_KEY.meteor.autoAllowed).toBe(false);
  });
});

import { chargeEffect, enhanceEffect, imbueEffect, overdriveEffect, slashEffect, boostEffect } from '../src/data/spells';
import { imbueStrike, tryBladeInCombat } from '../src/sim/sword';
import { dist } from '../src/sim/combat';

/** 魔剣士 Lv30（全部の魔法）。マナ満タン・ほかの住人は仕事をしない・素手 */
const archsword = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { swordmage: { level: 30, xp: 0 } }, spells: {} };
  takeJob(c, w, 'swordmage');
  c.magic.mana = maxMana(c.magic);
  c.gear.weapon = null;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その11: 魔剣士）', () => {
  it('魔剣士 Lv1/5/12/20/30 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1001));
    const c = w.colonists[0];
    takeJob(c, w, 'swordmage');
    expect(Object.keys(c.magic!.spells)).toEqual(['imbue']);
    const { c: d } = archsword(1002);
    for (const k of ['imbue', 'charge', 'enhance', 'manaslash', 'overdrive']) expect(d.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'swordbook')).toBe(true);
  });

  it('エンチャント: オンの間マナ回復が減り、近接攻撃でときどき魔法の追加ダメージ（射撃では出ない）', () => {
    const { w, c } = archsword(1003);
    openGround(w, c);
    const regen = manaRegen(c.magic, w.tick);
    const e = placeFoe(w, c.x + 1, c.y);
    const s = statsOfUnit(c);
    expect(imbueStrike(w, c, e, s)).toBe(false); // オフ
    expect(castSpell(c, w, 'imbue')).toBe(true);
    expect(c.magic!.spells.imbue.on).toBe(true);
    expect(manaRegen(c.magic, w.tick)).toBeCloseTo(regen * (1 - imbueEffect(0).regenCut));
    let n = 0;
    for (let k = 0; k < 200; k++) {
      e.health.injuries = [];
      if (imbueStrike(w, c, e, s)) n++;
    }
    expect(n / 200).toBeGreaterThan(imbueEffect(0).chance - 0.1);
    expect(n / 200).toBeLessThan(imbueEffect(0).chance + 0.1);
    expect(imbueStrike(w, c, e, { ...s, role: 'ranged' })).toBe(false);
  });

  it('チャージアタック: 敵のとなりへ一瞬で移り、強い一撃。通り道の敵も斬る。味方は無傷', () => {
    const { w, c } = archsword(1004);
    openGround(w, c);
    const [sx, sy] = [c.x, c.y];
    const mid = placeFoe(w, sx + 2, sy);
    const o = w.colonists[1];
    o.x = o.fromX = sx + 3;
    o.y = o.fromY = sy;
    const e = placeFoe(w, sx + 4, sy);
    expect(chargeEffect(0).range).toBeGreaterThanOrEqual(4);
    expect(castSpell(c, w, 'charge', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(dist(c, e)).toBeLessThanOrEqual(1.5);
    expect(c.x === o.x && c.y === o.y).toBe(false); // 味方のマスには止まらない
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(injSum(mid.health)).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
  });

  it('チャージアタック: 壁の手前で止まる', () => {
    const { w, c } = archsword(1005);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    w.addThing('stove', c.x + 2, c.y); // 見通しは通すが歩けない家具
    w.structureVersion++;
    const sx = c.x;
    expect(castSpell(c, w, 'charge', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(c.x).toBe(sx + 1);
    expect(e.health.injuries.length).toBe(0);
  });

  it('エンハンス: 近接攻撃の間隔が短くなる（射撃は変わらない）', () => {
    const { w, c } = archsword(1006);
    openGround(w, c);
    const cd = statsOfUnit(c).cooldown;
    expect(castSpell(c, w, 'enhance')).toBe(true);
    expect(statsOfUnit(c).cooldown).toBe(Math.round(cd * enhanceEffect(0).cd));
    c.gear.weapon = { def: 'shortbow' } as never;
    const bow = statsOfUnit(c).cooldown;
    c.buffs = [];
    expect(statsOfUnit(c).cooldown).toBe(bow);
  });

  it('マナスラッシュ: 直線上の敵すべてに当たり、味方は素通り、壁で止まる', () => {
    const { w, c } = archsword(1007);
    openGround(w, c);
    const a = placeFoe(w, c.x + 2, c.y);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3;
    o.y = o.fromY = c.y;
    const b = placeFoe(w, c.x + 4, c.y);
    w.addThing('wall', c.x + 5, c.y);
    const behind = placeFoe(w, c.x + 6, c.y);
    expect(slashEffect(0).length).toBeGreaterThanOrEqual(5);
    expect(castSpell(c, w, 'manaslash', { x: c.x + 6, y: c.y })).toBe(true);
    expect(injSum(a.health)).toBeGreaterThan(0);
    expect(injSum(b.health)).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
    expect(behind.health.injuries.length).toBe(0);
  });

  it('超強化: 最大マナと回復が減り、身体強化と重ねて効く（受けるダメージ減は上限まで）', () => {
    const { w, c } = archsword(1008);
    takeJob(c, w, raceJobFor(c.species));
    c.magic!.levels[raceJobFor(c.species)].level = 5;
    c.magic!.spells.boost = { uses: 0, ready: 0, auto: false };
    const max = maxMana(c.magic), regen = manaRegen(c.magic, w.tick);
    const melee = statsOfUnit(c).damage, carry = carryKgOf(c);
    expect(castSpell(c, w, 'overdrive')).toBe(true);
    const o = overdriveEffect(0);
    expect(maxMana(c.magic)).toBeCloseTo(max - o.manaPenalty);
    expect(manaRegen(c.magic, w.tick)).toBeCloseTo(regen * (1 - o.regenCut));
    expect(statsOfUnit(c).damage).toBeCloseTo(melee * (1 + o.melee));
    expect(carryKgOf(c)).toBeGreaterThan(carry);
    expect(castSpell(c, w, 'boost')).toBe(true);
    const b = boostEffect(0);
    expect(boostOf(c)!.melee).toBeCloseTo(b.melee + o.melee);
    expect(boostOf(c)!.guard).toBeCloseTo(b.guard + o.guard);
    expect(statsOfUnit(c).damage).toBeCloseTo(melee * (1 + b.melee + o.melee));
  });

  it('戦闘中の自動使用: エンハンス → チャージアタック、離れていればマナスラッシュ', () => {
    const { w, c } = archsword(1009);
    openGround(w, c);
    for (const k of ['charge', 'enhance', 'manaslash']) c.magic!.spells[k].auto = true;
    const e = placeFoe(w, c.x + 4, c.y);
    expect(tryBladeInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('enhance');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    expect(tryCombatSpell(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('charge');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    expect(dist(c, e)).toBeLessThanOrEqual(1.5);
    // 遠い敵にはマナスラッシュ（チャージアタックは待ち時間）
    const far = placeFoe(w, c.x, c.y + 5);
    expect(tryCombatSpell(c, w, far)).toBe(true);
    expect(c.magic!.cast!.key).toBe('manaslash');
  });
});

import { armoredEffect, autorepairEffect, cannonEffect, fortressEffect, shellEffect } from '../src/data/spells';
import { autorepairMult, tryAutoHeavy, tryHeavyInCombat } from '../src/sim/heavy';
import { guardMult as guardMultOf } from '../src/sim/enchant';

/** 魔導重装 Lv40（全部の魔法）。マナ満タン・ほかの住人は仕事をしない */
const archheavy = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { heavy: { level: 40, xp: 0 } }, spells: {} };
  takeJob(c, w, 'heavy');
  c.magic.mana = 999;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};
const manawalls = (w: World) => [...w.things.values()].filter((t) => t.def === 'manawall');

describe('魔法とジョブ（その12: 魔導重装）', () => {
  it('魔導重装 Lv1/10/18/31/40 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1101));
    const c = w.colonists[0];
    takeJob(c, w, 'heavy');
    expect(Object.keys(c.magic!.spells)).toEqual(['shell']);
    const { c: d } = archheavy(1102);
    for (const k of ['shell', 'armored', 'fortress', 'cannon', 'autorepair']) expect(d.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'heavybook')).toBe(true);
  });

  it('シェル: ダメージを先に吸い取り、尽きたら消える', () => {
    const { w, c } = archheavy(1103);
    expect(castSpell(c, w, 'shell')).toBe(true);
    const amt = shellEffect(0).shield;
    expect(c.buffs!.find((b) => b.key === 'shield')!.amt).toBe(amt);
    w.hurtColonist(c, 10, 'cut');
    expect(c.health.injuries.length).toBe(0);
    expect(c.buffs!.find((b) => b.key === 'shield')!.amt).toBe(amt - 10);
    w.hurtColonist(c, amt, 'cut');
    expect(c.buffs!.some((b) => b.key === 'shield')).toBe(false);
    expect(c.health.injuries.length).toBeGreaterThan(0);
  });

  it('アームド: オンの間、最大マナが減り、受けるダメージが減る（ほかの守りと重なる）', () => {
    const { w, c } = archheavy(1104);
    const max = maxMana(c.magic);
    expect(guardMultOf(c)).toBe(1);
    expect(castSpell(c, w, 'armored')).toBe(true);
    const e = armoredEffect(0);
    expect(maxMana(c.magic)).toBeCloseTo(max - e.manaPenalty);
    expect(guardMultOf(c)).toBeCloseTo(1 - e.cut);
    c.buffs = [{ key: 'guard', until: w.tick + 999, power: 0 }];
    expect(guardMultOf(c)).toBeLessThan(1 - e.cut);
  });

  it('フォートレス: まわり8マスのうち狙った方向の1マスを空けて壁を立て、人のいるマスには立てない。時間で消える', () => {
    const { w, c } = archheavy(1105);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x - 1;
    o.y = o.fromY = c.y + 1;
    expect(castSpell(c, w, 'fortress', { x: c.x + 5, y: c.y })).toBe(true);
    const walls = manawalls(w);
    expect(walls).toHaveLength(6);
    expect(walls.some((t) => t.x === c.x + 1 && t.y === c.y)).toBe(false); // 出入り口
    expect(walls.some((t) => t.x === o.x && t.y === o.y)).toBe(false);
    expect(w.thingMaxHp(walls[0])).toBe(fortressEffect(0).hp);
    run(w, Math.round(fortressEffect(0).secs * 60) + 700);
    expect(manawalls(w)).toHaveLength(0);
  });

  it('ヘビーキャノン: 幅3の直線の敵に当たり、壁を貫いて壊し、味方は無傷', () => {
    const { w, c } = archheavy(1106);
    openGround(w, c);
    const a = placeFoe(w, c.x + 2, c.y - 1);
    const b = placeFoe(w, c.x + 3, c.y + 1);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3;
    o.y = o.fromY = c.y;
    const wall = w.addThing('wall', c.x + 5, c.y);
    const behind = placeFoe(w, c.x + 7, c.y);
    const off = placeFoe(w, c.x + 3, c.y + 3);
    expect(cannonEffect(0).length).toBeGreaterThanOrEqual(8);
    expect(castSpell(c, w, 'cannon', { x: c.x + 8, y: c.y })).toBe(true);
    for (const f of [a, b, behind]) expect(injSum(f.health)).toBeGreaterThan(0);
    expect(off.health.injuries.length).toBe(0);
    expect(o.health.injuries.length).toBe(0);
    expect(w.thingHp(wall)).toBe(200 - cannonEffect(0).thingDmg);
  });

  it('オートリペア: 傷の治る速さが上がる。けがをしていれば自動で使う', () => {
    const { w, c } = archheavy(1107);
    c.magic!.spells.autorepair.auto = true;
    expect(tryAutoHeavy(c, w)).toBe(false); // けがなし
    w.hurtColonist(c, 5, 'cut');
    expect(tryAutoHeavy(c, w)).toBe(true);
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    expect(autorepairMult(c, w.tick)).toBeCloseTo(autorepairEffect(0).heal);
    expect(tryAutoHeavy(c, w)).toBe(false); // もうかかっている
  });

  it('戦闘中の自動使用: シェル → ヘビーキャノン。壁を壊してしまうときは撃たない', () => {
    const { w, c } = archheavy(1108);
    openGround(w, c);
    for (const k of ['shell', 'cannon']) c.magic!.spells[k].auto = true;
    const e = placeFoe(w, c.x + 5, c.y);
    expect(tryHeavyInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('shell');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    const wall = w.addThing('wall', c.x + 3, c.y + 1);
    expect(tryCombatSpell(c, w, e)).toBe(false);
    w.removeThing(wall.id);
    expect(tryCombatSpell(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('cannon');
  });
});

import { holyEffect, knockEffect, parryEffect, saintguardEffect, selfhealEffect } from '../src/data/spells';
import { parried, tryPaladinInCombat } from '../src/sim/paladin';
import { attack as attackUnit } from '../src/sim/combat';

/** 聖騎士 Lv30（全部の魔法）。マナ多め・ほかの住人は仕事をしない */
const archpaladin = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { paladin: { level: 30, xp: 0 } }, spells: {} };
  takeJob(c, w, 'paladin');
  c.magic.mana = 999;
  c.gear.weapon = null;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その13: 聖騎士）', () => {
  it('聖騎士 Lv1/5/15/23/30 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1201));
    const c = w.colonists[0];
    takeJob(c, w, 'paladin');
    expect(Object.keys(c.magic!.spells)).toEqual(['selfheal']);
    const { c: d } = archpaladin(1202);
    for (const k of ['selfheal', 'saintguard', 'knockaway', 'parry', 'holycharge']) expect(d.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'holybook')).toBe(true);
  });

  it('セルフヒール: 自分の傷を治す', () => {
    const { w, c } = archpaladin(1203);
    w.hurtColonist(c, 12, 'cut');
    const before = injSum(c.health);
    expect(castSpell(c, w, 'selfheal')).toBe(true);
    expect(injSum(c.health)).toBeLessThan(before);
    expect(selfhealEffect(0).amount).toBeGreaterThanOrEqual(12);
    expect(c.health.injuries.length).toBe(0);
  });

  it('セイントガード: 誰にでもシールドをかけられる（敵にも）', () => {
    const { w, c } = archpaladin(1204);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    expect(castSpell(c, w, 'saintguard', { id: o.id, x: o.x, y: o.y })).toBe(true);
    expect(o.buffs!.find((b) => b.key === 'shield')!.amt).toBe(saintguardEffect(0).shield);
    w.hurtColonist(o, 10, 'cut');
    expect(o.health.injuries.length).toBe(0);
    const e = placeFoe(w, c.x, c.y + 2);
    c.magic!.spells.saintguard.ready = 0;
    expect(castSpell(c, w, 'saintguard', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(e.buffs!.some((b) => b.key === 'shield')).toBe(true);
  });

  it('ノックアウェイ: まわりを弾き飛ばす（味方も）。ダメージは敵だけで、壁にぶつかると追加とよろめき', () => {
    const { w, c } = archpaladin(1205);
    openGround(w, c);
    const a = placeFoe(w, c.x + 1, c.y);
    const b = placeFoe(w, c.x - 1, c.y);
    w.addThing('wall', c.x - 2, c.y); // b は壁にぶつかる
    w.structureVersion++;
    const o = w.colonists[1];
    o.x = o.fromX = c.x;
    o.y = o.fromY = c.y + 1;
    expect(castSpell(c, w, 'knockaway')).toBe(true);
    const k = knockEffect(0);
    expect(a.x).toBe(c.x + 1 + k.push);
    expect(b.x).toBe(c.x - 1);
    expect(o.y).toBe(c.y + 1 + k.push);
    expect(injSum(a.health)).toBeGreaterThan(0);
    expect(injSum(b.health)).toBeGreaterThan(injSum(a.health) * 0.8);
    expect((b.slowUntil ?? 0) > w.tick).toBe(true);
    expect((a.slowUntil ?? 0) > w.tick).toBe(false);
    expect(o.health.injuries.length).toBe(0);
  });

  it('パリィ: オンの間マナ回復が減り、近接はよくはじき、射撃は半分の確率', () => {
    const { w, c } = archpaladin(1206);
    openGround(w, c);
    const regen = manaRegen(c.magic, w.tick);
    expect(parried(w, c, false)).toBe(false); // オフ
    expect(castSpell(c, w, 'parry')).toBe(true);
    expect(manaRegen(c.magic, w.tick)).toBeCloseTo(regen * (1 - parryEffect(0).regenCut));
    let m = 0, r = 0;
    for (let k = 0; k < 400; k++) {
      if (parried(w, c, false)) m++;
      if (parried(w, c, true)) r++;
    }
    const ch = parryEffect(0).chance;
    expect(m / 400).toBeGreaterThan(ch - 0.07);
    expect(m / 400).toBeLessThan(ch + 0.07);
    expect(r / 400).toBeLessThan(ch / 2 + 0.07);
    // 実際の攻撃: はじいた回数ぶん傷が入らない
    const e = placeFoe(w, c.x + 1, c.y);
    let hits = 0;
    for (let k = 0; k < 60; k++) {
      c.health.injuries = [];
      attackUnit(w, e, c);
      if (c.health.injuries.length) hits++;
    }
    expect(hits).toBeLessThan(60);
  });

  it('ホーリーチャージ: 壁を越えて跳び、着地点のまわりの敵にダメージ。人のいる所には降りない', () => {
    const { w, c } = archpaladin(1207);
    openGround(w, c);
    w.addThing('stove', c.x + 1, c.y); // 歩けない家具を越える
    w.structureVersion++;
    const e = placeFoe(w, c.x + 4, c.y);
    const far = placeFoe(w, c.x + 4, c.y + 4);
    expect(castSpell(c, w, 'holycharge', { x: e.x, y: e.y })).toBe(false); // 敵のいるマス
    const [tx, ty] = [c.x + 3, c.y];
    expect(castSpell(c, w, 'holycharge', { x: tx, y: ty })).toBe(true);
    expect([c.x, c.y]).toEqual([tx, ty]);
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(far.health.injuries.length).toBe(0);
    expect(holyEffect(0).range).toBeGreaterThanOrEqual(6);
  });

  it('戦闘中の自動使用: セイントガード → ノックアウェイ（敵2人以上）→ ホーリーチャージ', () => {
    const { w, c } = archpaladin(1208);
    openGround(w, c);
    for (const k of ['saintguard', 'knockaway', 'holycharge']) c.magic!.spells[k].auto = true;
    for (const o of w.colonists.slice(1)) (o.x = o.fromX = c.x - 8), (o.y = o.fromY = c.y + 8);
    const e = placeFoe(w, c.x + 1, c.y);
    expect(tryPaladinInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('saintguard');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    expect(c.buffs!.some((b) => b.key === 'shield')).toBe(true);
    expect(tryPaladinInCombat(c, w, e)).toBe(false); // 敵1人ではノックアウェイを使わない
    placeFoe(w, c.x - 1, c.y);
    expect(tryPaladinInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('knockaway');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    const far = placeFoe(w, c.x, c.y + 5);
    expect(tryCombatSpell(c, w, far)).toBe(true);
    expect(c.magic!.cast!.key).toBe('holycharge');
  });
});

import { assassinEffect, handEffect, shadowslashEffect, swampEffect } from '../src/data/spells';
import { tryShadowInCombat } from '../src/sim/shadow';

/** 潜影兵 Lv35（全部の魔法）。マナ多め・ほかの住人は仕事をしない・素手 */
const archshadow = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { shadow: { level: 35, xp: 0 } }, spells: {} };
  takeJob(c, w, 'shadow');
  c.magic.mana = 999;
  c.gear.weapon = null;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その14: 潜影兵）', () => {
  it('潜影兵 Lv1/10/15/22/35 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1301));
    const c = w.colonists[0];
    takeJob(c, w, 'shadow');
    expect(Object.keys(c.magic!.spells)).toEqual(['shadowwarp']);
    const { c: d } = archshadow(1302);
    for (const k of ['shadowwarp', 'shadowslash', 'shadeswamp', 'hiddenhand', 'assassin']) expect(d.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'shadowbook')).toBe(true);
  });

  it('シャドウワープ: 誰の背後へも（見えていなくても）移る。移るだけで傷つけない', () => {
    const { w, c } = archshadow(1303);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    w.addThing('wall', c.x + 2, c.y); // 見通しをさえぎる
    w.addThing('wall', c.x + 2, c.y - 1);
    w.addThing('wall', c.x + 2, c.y + 1);
    w.structureVersion++;
    expect(castSpell(c, w, 'shadowwarp', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect([c.x, c.y]).toEqual([e.x + 1, e.y]);
    expect(e.health.injuries.length).toBe(0);
    // 味方の背後へも
    const o = w.colonists[1];
    o.x = o.fromX = c.x;
    o.y = o.fromY = c.y + 3;
    c.magic!.spells.shadowwarp.ready = 0;
    expect(castSpell(c, w, 'shadowwarp', { id: o.id, x: o.x, y: o.y })).toBe(true);
    expect([c.x, c.y]).toEqual([o.x, o.y + 1]);
  });

  it('シャドウスラッシュ: 直線の敵に当たり、味方は素通り', () => {
    const { w, c } = archshadow(1304);
    openGround(w, c);
    const a = placeFoe(w, c.x + 2, c.y);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3;
    o.y = o.fromY = c.y;
    const b = placeFoe(w, c.x + 4, c.y);
    expect(shadowslashEffect(0).length).toBeGreaterThanOrEqual(5);
    expect(castSpell(c, w, 'shadowslash', { x: c.x + 5, y: c.y })).toBe(true);
    expect(injSum(a.health)).toBeGreaterThan(0);
    expect(injSum(b.health)).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
  });

  it('シェイドスワンプ: 中は全員遅く、真っ暗で、射撃が当たりにくい', () => {
    const { w, c } = archshadow(1305);
    openGround(w, c);
    const [tx, ty] = [c.x + 3, c.y];
    expect(castSpell(c, w, 'shadeswamp', { x: tx, y: ty })).toBe(true);
    const e = swampEffect(0);
    expect(gravityMult(w, tx, ty)).toBeCloseTo(e.mult);
    expect(gravityMult(w, c.x - 3, c.y)).toBe(1);
    expect(w.lightAt(w.idx(tx, ty))).toBe(0);
    expect(w.lightGrid()[w.idx(tx, ty)]).toBe(0);
    run(w, Math.round(e.secs * 60) + 120);
    expect(gravityMult(w, tx, ty)).toBe(1);
  });

  it('ヒドゥンハンド: 敵の武器を足もとに落とさせて気絶させる。気絶が解けると拾い直す', () => {
    const { w, c } = archshadow(1306);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    e.weapon = 'club';
    expect(castSpell(c, w, 'hiddenhand', { x: e.x, y: e.y })).toBe(true);
    expect(e.weapon).toBeNull();
    expect(e.dropped).toBe('club');
    expect(w.items.get(w.idx(e.x, e.y))?.def).toBe('club');
    expect(e.buffs!.some((b) => b.key === 'stun')).toBe(true);
    const [sx, sy] = [e.x, e.y];
    e.buffs = e.buffs!.filter((b) => b.key !== 'bind'); // placeFoe の足止めがあれば外す
    run(w, Math.round(handEffect(0).stunSec * 60) - 30);
    expect([e.x, e.y]).toEqual([sx, sy]); // 気絶中は動かない
    run(w, 200);
    expect(e.weapon).toBe('club');
    expect(e.dropped).toBeUndefined();
  });

  it('アサシンスラスト: となりの敵に強い一撃。ときどき即死', () => {
    const { w, c } = archshadow(1307);
    openGround(w, c);
    let kills = 0, hurtN = 0;
    for (let k = 0; k < 60; k++) {
      const e = placeFoe(w, c.x + 1, c.y);
      c.magic!.spells.assassin.ready = 0;
      expect(castSpell(c, w, 'assassin', { id: e.id, x: e.x, y: e.y })).toBe(true);
      if (e.gone || !w.enemies.includes(e) || e.state === 'dead' as never) kills++;
      else if (injSum(e.health) > 0) hurtN++;
      w.enemies = w.enemies.filter((o) => o !== e);
    }
    expect(hurtN).toBeGreaterThan(0);
    expect(kills).toBeGreaterThan(0);
    expect(assassinEffect(0).kill).toBeLessThan(0.1);
    const far = placeFoe(w, c.x + 3, c.y);
    c.magic!.spells.assassin.ready = 0;
    expect(castSpell(c, w, 'assassin', { id: far.id, x: far.x, y: far.y })).toBe(false); // となりでない
  });

  it('戦闘中の自動使用: となりならアサシンスラスト、武器を持った敵にヒドゥンハンド、遠ければシャドウスラッシュ', () => {
    const { w, c } = archshadow(1308);
    openGround(w, c);
    for (const k of ['assassin', 'hiddenhand', 'shadowslash']) c.magic!.spells[k].auto = true;
    const near = placeFoe(w, c.x + 1, c.y);
    expect(tryShadowInCombat(c, w, near)).toBe(true);
    expect(c.magic!.cast!.key).toBe('assassin');
    delete c.magic!.cast;
    const armed = placeFoe(w, c.x + 4, c.y + 2);
    armed.weapon = 'club';
    expect(tryShadowInCombat(c, w, armed)).toBe(true);
    expect(c.magic!.cast!.key).toBe('hiddenhand');
    delete c.magic!.cast;
    armed.weapon = null;
    expect(tryCombatSpell(c, w, armed)).toBe(true);
    expect(c.magic!.cast!.key).toBe('shadowslash');
  });
});

import { atkOrderEffect, defOrderEffect, exhaustionEffect, orderEffect, workOrderEffect } from '../src/data/spells';
import { tryCommandInCombat, tryAutoCommand } from '../src/sim/command';
import { tickMagic } from '../src/sim/magic';
import { downPain } from '../src/sim/health';

/** 指揮官 Lv25（全部の魔法）。マナ多め・ほかの住人は仕事をしない */
const archcommander = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { commander: { level: 25, xp: 0 } }, spells: {} };
  takeJob(c, w, 'commander');
  c.magic.mana = 999;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};
/** tickMagic を1回ぶん（MAGIC_TICK の倍数の tick に合わせる） */
const magicTick = (w: World, c: Colonist) => {
  while ((w.tick + c.id) % 60 !== 0) w.tick++;
  tickMagic(c, w, { awake: true, canAct: true, support: true });
};

describe('魔法とジョブ（その15: 指揮官）', () => {
  it('指揮官 Lv1/5/10/18/25 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1401));
    const c = w.colonists[0];
    takeJob(c, w, 'commander');
    expect(Object.keys(c.magic!.spells)).toEqual(['atkorder']);
    const { c: d } = archcommander(1402);
    for (const k of ['atkorder', 'deforder', 'workorder', 'exhaustion', 'rescue']) expect(d.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'commandbook')).toBe(true);
  });

  it('オーダーは1つだけオンにでき、オンの間は最大マナが減る', () => {
    const { w, c } = archcommander(1403);
    const m = c.magic!;
    const base = maxMana(m);
    expect(toggleSpell(c, w, 'atkorder', true)).toBe(true);
    expect(maxMana(m)).toBeCloseTo(base - orderEffect(0).manaPenalty);
    expect(toggleSpell(c, w, 'workorder', true)).toBe(true);
    expect(m.spells.atkorder.on).toBe(false);
    expect(m.spells.workorder.on).toBe(true);
    expect(maxMana(m)).toBeCloseTo(base - orderEffect(0).manaPenalty); // 重ならない
    toggleSpell(c, w, 'workorder', false);
    expect(maxMana(m)).toBeCloseTo(base);
  });

  it('アタックオーダー: 範囲の住人の与ダメと攻撃の速さが上がる（範囲の外は変わらない）', () => {
    const { w, c } = archcommander(1404);
    openGround(w, c);
    const [near, far] = [w.colonists[1], w.colonists[2]];
    near.x = near.fromX = c.x + 3;
    near.y = near.fromY = c.y;
    const b0 = statsOf(near);
    toggleSpell(c, w, 'atkorder', true);
    magicTick(w, c);
    const b1 = statsOf(near);
    expect(b1.damage).toBeCloseTo(b0.damage * (1 + atkOrderEffect(0).dmg));
    expect(b1.cooldown).toBeLessThan(b0.cooldown);
    expect(far.buffs?.some((b) => b.key === 'atkOrder')).toBeFalsy();
    expect(c.buffs!.some((b) => b.key === 'atkOrder')).toBe(true); // 自分にも
    // オフにすると少しで切れる
    toggleSpell(c, w, 'atkorder', false);
    run(w, 300);
    expect(near.buffs?.some((b) => b.key === 'atkOrder')).toBeFalsy();
  });

  it('ディフェンスオーダー: 受けるダメージが減り、ダウンしにくい。家畜と捕虜にも効く', () => {
    const { w, c } = archcommander(1405);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    const pet = spawnStray(w, 'moongoat')!;
    pet.tame = true;
    pet.x = pet.fromX = c.x - 2;
    pet.y = pet.fromY = c.y;
    const pr = placeFoe(w, c.x, c.y + 2);
    pr.state = 'prisoner';
    const raider = placeFoe(w, c.x + 1, c.y + 1);
    expect(guardMultOf(o)).toBe(1);
    const pain0 = downPain(o);
    toggleSpell(c, w, 'deforder', true);
    magicTick(w, c);
    expect(guardMultOf(o)).toBeCloseTo(1 - defOrderEffect(0).cut);
    expect(downPain(o)).toBeCloseTo(pain0 + defOrderEffect(0).pain);
    expect(pet.buffs?.some((b) => b.key === 'defOrder')).toBe(true);
    expect(pr.buffs?.some((b) => b.key === 'defOrder')).toBe(true);
    expect(raider.buffs?.some((b) => b.key === 'defOrder')).toBeFalsy(); // 敵にはかからない
  });

  it('ワークオーダー: 作業速度と移動が上がる', () => {
    const { w, c } = archcommander(1406);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    const ws0 = workSpeedOf(o, 'construction');
    const mv0 = statsOf(o).moveMult;
    toggleSpell(c, w, 'workorder', true);
    magicTick(w, c);
    expect(workSpeedOf(o, 'construction')).toBeCloseTo(ws0 * (1 + workOrderEffect(0).work));
    expect(statsOf(o).moveMult).toBeCloseTo(mv0 * (1 + workOrderEffect(0).move));
  });

  it('エグゾーション: まわりの敵と野生動物を気絶させる。味方・家畜・範囲の外には効かない', () => {
    const { w, c } = archcommander(1407);
    openGround(w, c);
    const e = placeFoe(w, c.x + 2, c.y);
    const farE = placeFoe(w, c.x + exhaustionEffect(0).radius + 2, c.y);
    const wild = spawnStray(w, 'moongoat')!;
    wild.x = wild.fromX = c.x - 2;
    wild.y = wild.fromY = c.y;
    const pet = spawnStray(w, 'moongoat')!;
    pet.tame = true;
    pet.x = pet.fromX = c.x;
    pet.y = pet.fromY = c.y - 2;
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 1;
    o.y = o.fromY = c.y + 1;
    expect(castSpell(c, w, 'exhaustion')).toBe(true);
    const stun = (u: { buffs?: { key: string }[] }) => !!u.buffs?.some((b) => b.key === 'stun');
    expect(stun(e)).toBe(true);
    expect(stun(wild)).toBe(true);
    expect(stun(farE)).toBe(false);
    expect(stun(pet)).toBe(false);
    expect(stun(o)).toBe(false);
    expect(cannotCast(c, w, 'exhaustion')).not.toBeNull(); // 待ち時間
  });

  it('レスキューオーダー: 範囲の味方（住人・家畜・捕虜）のけがを最高の質で手当てする。敵はしない', () => {
    const { w, c } = archcommander(1408);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3;
    o.y = o.fromY = c.y;
    w.hurtColonist(o, 12, 'cut');
    const pr = placeFoe(w, c.x + 4, c.y);
    pr.state = 'prisoner';
    pr.health.injuries.push({ part: 'torso', kind: 'cut', dmg: 6 });
    const raider = placeFoe(w, c.x + 3, c.y + 1);
    raider.health.injuries.push({ part: 'torso', kind: 'cut', dmg: 6 });
    expect(o.health.injuries.some((i) => i.tq === undefined)).toBe(true);
    expect(castSpell(c, w, 'rescue', { x: c.x + 3, y: c.y })).toBe(true);
    expect(o.health.injuries.every((i) => i.tq === 1)).toBe(true);
    expect(o.tended).toBe(true);
    expect(pr.health.injuries.every((i) => i.tq === 1)).toBe(true);
    expect(raider.health.injuries.some((i) => i.tq === undefined)).toBe(true);
  });

  it('自動: 手当てのないけが人にレスキューオーダー、敵が2人以上まわりにいればエグゾーション', () => {
    const { w, c } = archcommander(1409);
    openGround(w, c);
    c.magic!.spells.rescue.auto = true;
    c.magic!.spells.exhaustion.auto = true;
    expect(tryAutoCommand(c, w)).toBe(false); // けが人がいない
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    w.hurtColonist(o, 10, 'cut');
    expect(tryAutoCommand(c, w)).toBe(true);
    expect(c.magic!.cast!.key).toBe('rescue');
    delete c.magic!.cast;
    const e = placeFoe(w, c.x + 3, c.y + 2);
    expect(tryCommandInCombat(c, w, e)).toBe(false); // 1人で離れている
    placeFoe(w, c.x - 2, c.y);
    expect(tryCommandInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('exhaustion');
  });

  it('家畜の攻撃にもパワー（与ダメ）がのる', () => {
    const w = noTraits(World.create(1410));
    const pet = spawnStray(w, 'moongoat')!;
    pet.tame = true;
    expect(powerMultOf(pet)).toBe(1);
    pet.buffs = [{ key: 'atkOrder', until: w.tick + 999, power: 0 }];
    expect(powerMultOf(pet)).toBeCloseTo(1 + atkOrderEffect(0).dmg);
  });
});

import { CHAOS_TABLE, SPELLS as ALL_SPELLS, chaosEffect, drainEffect, iceflareEffect } from '../src/data/spells';
import { tryRedInCombat } from '../src/sim/redmage';

/** 赤魔道士 Lv100（全部の魔法）。マナ多め・ほかの住人は仕事をしない */
const archred = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { redmage: { level: 100, xp: 0 } }, spells: {} };
  takeJob(c, w, 'redmage');
  c.magic.mana = 999;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その16: 赤魔道士）', () => {
  it('赤魔道士 Lv1/5/10/20/100 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1501));
    const c = w.colonists[0];
    takeJob(c, w, 'redmage');
    expect(Object.keys(c.magic!.spells)).toEqual(['return']);
    const { c: d } = archred(1502);
    for (const k of ['return', 'iceflare', 'drain', 'chaos', 'memorize']) expect(d.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'redbook')).toBe(true);
  });

  it('リターン: 遠くの見えない住人・家畜のそばへ移る。敵には使えない', () => {
    const { w, c } = archred(1503);
    openGround(w, c);
    const o = w.colonists[1];
    o.x = o.fromX = 2;
    o.y = o.fromY = 2;
    w.colonists[2].x = w.colonists[2].fromX = 40; // 邪魔にならない所へ
    expect(castSpell(c, w, 'return', { id: o.id, x: o.x, y: o.y })).toBe(true);
    expect(Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y))).toBe(1);
    const e = placeFoe(w, c.x + 4, c.y);
    c.magic!.spells.return.ready = 0;
    expect(castSpell(c, w, 'return', { id: e.id, x: e.x, y: e.y })).toBe(false);
    const pet = spawnStray(w, 'moongoat')!;
    pet.tame = true;
    pet.x = pet.fromX = c.x + 10;
    pet.y = pet.fromY = c.y;
    expect(castSpell(c, w, 'return', { id: pet.id, x: pet.x, y: pet.y })).toBe(true);
    expect(dist(c, pet)).toBeLessThan(1.5);
  });

  it('アイスフレア: 範囲の敵に凍傷と、しばらく燃え続けるやけど。雪が残り、味方は無傷', () => {
    const { w, c } = archred(1504);
    openGround(w, c);
    const e = placeFoe(w, c.x + 4, c.y);
    const e2 = placeFoe(w, c.x + 5, c.y + 1);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 4;
    o.y = o.fromY = c.y + 1;
    expect(castSpell(c, w, 'iceflare', { x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health, 'frost')).toBeGreaterThan(0);
    expect(injSum(e2.health, 'frost')).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
    expect(w.snow[w.idx(e.x, e.y)]).toBeGreaterThan(0);
    expect(e.buffs!.some((b) => b.key === 'ablaze')).toBe(true);
    for (const f of [e, e2]) f.buffs = f.buffs!.filter((b) => b.key !== 'bind');
    run(w, Math.round(iceflareEffect(0).burnSec * 60) + 60);
    expect(injSum(e.health, 'burn')).toBeGreaterThan(0);
    expect(e.buffs?.some((b) => b.key === 'ablaze')).toBeFalsy();
  });

  it('ドレインスラスト: となりの敵に一撃を入れ、自分の傷が治る', () => {
    const { w, c } = archred(1505);
    openGround(w, c);
    w.hurtColonist(c, 15, 'cut', 'torso');
    const before = injSum(c.health);
    const e = placeFoe(w, c.x + 1, c.y);
    expect(castSpell(c, w, 'drain', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(injSum(c.health)).toBeLessThan(before);
    const far = placeFoe(w, c.x + 3, c.y);
    c.magic!.spells.drain.ready = 0;
    expect(castSpell(c, w, 'drain', { id: far.id, x: far.x, y: far.y })).toBe(false);
    expect(drainEffect(0).absorb).toBeGreaterThan(0);
    expect(tryRedInCombat(c, w, e)).toBe(false); // 自動がオフ
    c.magic!.spells.drain.auto = true;
    c.magic!.spells.drain.ready = 0;
    expect(tryRedInCombat(c, w, e)).toBe(true);
    expect(c.magic!.cast!.key).toBe('drain');
  });

  it('カオスポータル: 資材の山がいくつか落ちてくる（表の資材だけ）', () => {
    const { w, c } = archred(1506);
    openGround(w, c);
    w.items.clear();
    expect(castSpell(c, w, 'chaos', { x: c.x + 3, y: c.y })).toBe(true);
    const defs = new Set(CHAOS_TABLE.map(([d]) => d));
    const got = [...w.items.values()];
    expect(got.length).toBeGreaterThanOrEqual(1);
    for (const s of got) expect(defs.has(s.def)).toBe(true);
    expect(chaosEffect(10).stacks).toBeGreaterThan(chaosEffect(0).stacks);
  });

  it('メモライズ: 覚えていない魔法を1つ覚える。全部覚えたら使えない', () => {
    const { w, c } = archred(1507);
    const m = c.magic!;
    const n = Object.keys(m.spells).length;
    expect(castSpell(c, w, 'memorize')).toBe(true);
    expect(Object.keys(m.spells).length).toBe(n + 1);
    expect(cannotCast(c, w, 'memorize')).not.toBeNull(); // 待ち時間
    for (const s of ALL_SPELLS) m.spells[s.key] ??= { uses: 0, ready: 0, auto: false };
    m.spells.memorize.ready = 0;
    expect(cannotCast(c, w, 'memorize')).toBe('覚えていない魔法がありません');
  });
});

import { flashEffect, luminousEffect, possessEffect, rayEffect, skipEffect } from '../src/data/spells';
import { tryBladeArtInCombat } from '../src/sim/blade';

/** 閃刀鬼 Lv35（全部の魔法）。マナ多め・ほかの住人は仕事をしない・素手 */
const archblade = (seed: number) => {
  const w = noTraits(World.create(seed));
  const c = w.colonists[0];
  c.magic = { mana: 0, jobs: [], levels: { blade: { level: 35, xp: 0 } }, spells: {} };
  takeJob(c, w, 'blade');
  c.magic.mana = 999;
  c.gear.weapon = null;
  for (const s of Object.values(c.magic.spells)) s.auto = false;
  for (const o of w.colonists) for (const k of Object.keys(o.priorities) as (keyof typeof o.priorities)[]) o.priorities[k] = 0;
  return { w, c };
};

describe('魔法とジョブ（その17: 閃刀鬼）', () => {
  it('閃刀鬼 Lv1/5/10/22/35 で覚える。書は取引で手に入る', () => {
    const w = noTraits(World.create(1601));
    takeJob(w.colonists[0], w, 'blade');
    expect(Object.keys(w.colonists[0].magic!.spells)).toEqual(['lightskip']);
    const { c } = archblade(1602);
    for (const k of ['lightskip', 'flashedge', 'luminous', 'raythrust', 'possess']) expect(c.magic!.spells[k]).toBeDefined();
    expect(FACTIONS_BY_KEY.guild.stock.some(([k]) => k === 'lightbook')).toBe(true);
  });

  it('ライトスキップ: 壁の向こうの遠くへ飛べる。屋根の下へは降りられない', () => {
    const { w, c } = archblade(1603);
    openGround(w, c);
    for (let dy = -1; dy <= 1; dy++) w.addThing('wall', c.x + 2, c.y + dy);
    w.structureVersion++;
    expect(skipEffect(0).range).toBeGreaterThanOrEqual(10);
    const [tx, ty] = [c.x + 6, c.y];
    expect(castSpell(c, w, 'lightskip', { x: tx, y: ty })).toBe(true);
    expect([c.x, c.y]).toEqual([tx, ty]);
    // 部屋（屋根の下）を作る
    const [rx, ry] = [c.x - 5, c.y];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) === 2 || Math.abs(dy) === 2) w.addThing('wall', rx + dx, ry + dy);
    w.structureVersion++;
    roofEnclosed(w);
    c.magic!.spells.lightskip.ready = 0;
    expect(w.roomAt(w.idx(rx, ry))).not.toBe(0);
    expect(castSpell(c, w, 'lightskip', { x: rx, y: ry })).toBe(false);
    expect([c.x, c.y]).toEqual([tx, ty]);
  });

  it('フラッシュエッジ: となりの敵に連撃。離れていると使えない', () => {
    const { w, c } = archblade(1604);
    openGround(w, c);
    const e = placeFoe(w, c.x + 1, c.y);
    expect(flashEffect(0).hits).toBe(3);
    expect(castSpell(c, w, 'flashedge', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health)).toBeGreaterThan(0);
    const far = placeFoe(w, c.x + 3, c.y);
    c.magic!.spells.flashedge.ready = 0;
    expect(castSpell(c, w, 'flashedge', { id: far.id, x: far.x, y: far.y })).toBe(false);
  });

  it('ルミナスブレイク: まわりの敵にやけど、味方は無傷だがひるむ', () => {
    const { w, c } = archblade(1605);
    openGround(w, c);
    const e = placeFoe(w, c.x + 2, c.y);
    const o = w.colonists[1];
    o.x = o.fromX = c.x - 1;
    o.y = o.fromY = c.y;
    expect(castSpell(c, w, 'luminous')).toBe(true);
    expect(injSum(e.health, 'burn')).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
    const stun = (u: { buffs?: { key: string }[] }) => !!u.buffs?.some((b) => b.key === 'stun');
    expect(stun(e)).toBe(true);
    expect(stun(o)).toBe(true);
    expect(stun(c)).toBe(false);
    expect(luminousEffect(0).stunSec).toBeLessThan(3);
  });

  it('レイスラスト: 扇の形に3本。正面と斜めの敵に当たり、味方は素通り', () => {
    const { w, c } = archblade(1606);
    openGround(w, c);
    expect(rayEffect(0).rays).toBe(3);
    expect(rayEffect(10).rays).toBe(5);
    const a = placeFoe(w, c.x + 3, c.y);
    const b = placeFoe(w, c.x + 3, c.y + 1); // 斜めの斬撃（約20度）
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2;
    o.y = o.fromY = c.y;
    expect(castSpell(c, w, 'raythrust', { x: c.x + 5, y: c.y })).toBe(true);
    expect(injSum(a.health)).toBeGreaterThan(0);
    expect(injSum(b.health)).toBeGreaterThan(0);
    expect(o.health.injuries.length).toBe(0);
  });

  it('ライトポゼッション: 移動と攻撃が速くなる', () => {
    const { w, c } = archblade(1607);
    const s0 = statsOf(c);
    expect(castSpell(c, w, 'possess')).toBe(true);
    const s1 = statsOf(c);
    expect(s1.moveMult).toBeCloseTo(s0.moveMult * (1 + possessEffect(0).move));
    expect(s1.cooldown).toBeLessThan(s0.cooldown);
  });

  it('自動: ポゼッション → となりならフラッシュエッジ → 離れた敵へライトスキップ', () => {
    const { w, c } = archblade(1608);
    openGround(w, c);
    for (const k of ['possess', 'flashedge', 'lightskip']) c.magic!.spells[k].auto = true;
    const near = placeFoe(w, c.x + 1, c.y);
    expect(tryBladeArtInCombat(c, w, near)).toBe(true);
    expect(c.magic!.cast!.key).toBe('possess');
    c.magic!.cast!.until = w.tick;
    tickCast(c, w);
    expect(tryBladeArtInCombat(c, w, near)).toBe(true);
    expect(c.magic!.cast!.key).toBe('flashedge');
    delete c.magic!.cast;
    const far = placeFoe(w, c.x - 6, c.y);
    expect(tryBladeArtInCombat(c, w, far)).toBe(true);
    expect(c.magic!.cast!.key).toBe('lightskip');
  });
});

describe('禁止・目標数の一時停止・ベッドの持ち主', () => {
  it('禁止したアイテムは運ばれず、食べられず、材料にも数えない', () => {
    const w = World.create(71);
    const c = w.colonists[0];
    openGround(w, c);
    w.items.clear();
    w.dropItem(c.x + 2, c.y, 'potato', 10);
    const i = w.idx(c.x + 2, c.y);
    setItemForbid(w, i, true);
    c.needs.food = 0.2;
    expect(findFood(c, w)).toBeNull();
    expect(w.canMake({ potato: 5 })).toBe(false);
    w.paintZone('stockpile', [w.idx(c.x - 3, c.y)]);
    expect(findStoreHaul(c, w)).toBeNull();
    // 禁止の山には同じ物を重ねない
    w.dropItem(c.x + 2, c.y, 'potato', 5);
    expect(w.items.get(i)!.count).toBe(10);
    setItemForbid(w, i, false);
    expect(w.canMake({ potato: 5 })).toBe(true);
    expect(findFood(c, w)?.target).toBe(i);
  });

  it('禁止したアイテムを取りに行く途中の住人は仕事をやめる', () => {
    const w = World.create(72);
    const c = w.colonists[0];
    openGround(w, c);
    w.items.clear();
    w.dropItem(c.x + 5, c.y, 'nikujaga', 2);
    const i = w.idx(c.x + 5, c.y);
    c.needs.food = 0.2;
    c.job = findFood(c, w);
    expect(c.job?.kind).toBe('eat');
    setItemForbid(w, i, true);
    expect(c.job).toBeNull();
    expect(w.reservations.has(`item:${i}`)).toBe(false);
  });

  it('禁止したドアは住人が通れず、禁止した調理台は使われない', () => {
    const w = World.create(73);
    const c = w.colonists[0];
    openGround(w, c);
    const door = w.addThing('door', c.x + 2, c.y);
    const di = w.idx(door.x, door.y);
    expect(w.canStep(di)).toBe(true);
    setThingForbid(w, door, true);
    expect(w.canStep(di)).toBe(false);
    expect(w.canStep(di, false)).toBe(false);
    expect(w.path(w.idx(c.x, c.y), di, false)).toBeNull();
    setThingForbid(w, door, false);
    expect(w.path(w.idx(c.x, c.y), di, false)).not.toBeNull();

    const stove = w.addThing('stove', c.x - 3, c.y);
    expect(w.canForbid(stove)).toBe(true);
    expect(w.canForbid(w.addThing('bed', c.x, c.y + 3))).toBe(false);
    w.dropItem(c.x, c.y - 2, 'potato', 30);
    addBill(w, 'soup', 'until', 4);
    setThingForbid(w, stove, true);
    for (const o of w.colonists) o.priorities.cooking = 1;
    run(w, TICKS_PER_HOUR * 4);
    expect(w.countItem('soup')).toBe(0);
    expect(stove.craft).toBeUndefined();
  });

  it('生産管理: N回の注文は作り終えると消える・N個までは在庫で止まる', () => {
    const w = World.create(75);
    const c = w.colonists[0];
    openGround(w, c);
    w.addThing('stove', c.x - 3, c.y);
    w.dropItem(c.x, c.y - 2, 'potato', 60);
    for (const o of w.colonists) (o.priorities.cooking = 1), (o.skills.cooking.level = 10);
    addBill(w, 'soup', 'count', 2);
    run(w, TICKS_PER_HOUR * 12);
    expect(w.bills).toEqual([]);
    const made = w.countItem('soup');
    expect(made).toBeGreaterThanOrEqual(2);
    addBill(w, 'soup', 'until', made);
    run(w, TICKS_PER_HOUR * 6);
    expect(w.bills.length).toBe(1);
    expect(productCount(w, 'soup')).toBeLessThanOrEqual(made);
  });
  it('生産管理: 使ってよい材料に人肉を入れなければ人肉は使わない', () => {
    const w = World.create(76);
    w.items.clear();
    const c = w.colonists[0];
    openGround(w, c);
    w.addThing('stove', c.x - 3, c.y);
    w.dropItem(c.x, c.y - 2, 'humanmeat', 40);
    w.dropItem(c.x + 1, c.y - 2, 'potato', 10);
    expect(w.canMake(RECIPE_BY_KEY.steak.ingredients, allowOf(w, addBill(w, 'steak', 'forever')))).toBe(false);
    w.bills[0].allow = { meat: ['meat', 'humanmeat'] };
    expect(w.canMake(RECIPE_BY_KEY.steak.ingredients, allowOf(w, w.bills[0]))).toBe(true);
  });
  it('生産管理: 古いセーブの目標数は注文に移る（数のあるものが先・無制限は後・一時停止はそのまま）', () => {
    const bs = billsFromTargets({ soup: -1, steak: 5, meatball: 0 }, ['steak'], true, RECIPES);
    expect(bs.map((b) => [b.recipe, b.mode, b.paused ?? false])).toEqual([['steak', 'until', true], ['soup', 'forever', false]]);
    expect(bs[0].allow?.meat).toContain('humanmeat');
  });
  it('生産管理: はじめは注文なし。一時停止した注文は作らない（セーブに残る）', () => {
    const w = World.create(74);
    expect(w.bills).toEqual([]);
    const c = w.colonists[0];
    openGround(w, c);
    w.addThing('stove', c.x - 3, c.y);
    w.dropItem(c.x, c.y - 2, 'potato', 30);
    const b = addBill(w, 'soup', 'until', 4);
    b.paused = true;
    for (const o of w.colonists) (o.priorities.cooking = 1), (o.skills.cooking.level = 10);
    run(w, TICKS_PER_HOUR * 4);
    expect(w.countItem('soup')).toBe(0);
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.bills[0]).toMatchObject({ recipe: 'soup', mode: 'until', n: 4, paused: true });
    b.paused = false;
    run(w, TICKS_PER_HOUR * 6);
    expect(w.countItem('soup')).toBeGreaterThan(0);
  });

  it('自分のベッドがない住人は空いているベッドを自分のものにしに行き、手動でも変えられる', () => {
    const w = World.create(75);
    const c = w.colonists[0];
    openGround(w, c);
    const bed = w.addThing('bed', c.x + 3, c.y);
    const bed2 = w.addThing('bed', c.x + 5, c.y);
    for (const o of w.colonists) o.needs.rest = o.needs.food = o.needs.joy = 1;
    run(w, TICKS_PER_HOUR * 2);
    const owners = [bed.ownerId, bed2.ownerId];
    expect(owners.every((o) => o !== undefined)).toBe(true);
    expect(new Set(owners).size).toBe(2);
    // 手動で持ち主を変える: 新しい持ち主の前のベッドは空く
    const o2 = w.colonists.find((o) => o.id === bed2.ownerId)!;
    assignBed(w, bed, o2.id);
    expect(bed.ownerId).toBe(o2.id);
    expect(bed2.ownerId).toBeUndefined();
    expect(ownedBed(w, o2.id)).toBe(bed);
  });
});

describe('インベントリと運搬', () => {
  const setup = (seed: number) => {
    const w = World.create(seed);
    const c = w.colonists[0];
    openGround(w, c, 12);
    w.items.clear();
    for (const o of w.colonists) {
      o.needs.food = o.needs.rest = o.needs.joy = 1;
      for (const k of Object.keys(o.priorities)) o.priorities[k as keyof typeof o.priorities] = 0;
    }
    w.colonists = [c];
    c.priorities.hauling = 1;
    return { w, c };
  };

  it('運搬は近くの違う種類の物もまとめてインベントリに拾い、備蓄所へ下ろす', () => {
    const { w, c } = setup(81);
    w.paintZone('stockpile', [0, 1, 2, 3].map((d) => w.idx(c.x - 6 + d, c.y - 6)));
    w.dropItem(c.x + 4, c.y, 'wood', 10);
    w.dropItem(c.x + 5, c.y + 1, 'stone', 3);
    w.dropItem(c.x + 6, c.y - 1, 'potato', 5);
    let maxKinds = 0;
    for (let t = 0; t < TICKS_PER_HOUR * 3; t++) {
      w.step();
      maxKinds = Math.max(maxKinds, c.inv?.length ?? 0);
    }
    expect(maxKinds).toBeGreaterThanOrEqual(2); // まとめて拾った
    expect(w.countStored('wood')).toBe(10);
    expect(w.countStored('stone')).toBe(3);
    expect(w.countStored('potato')).toBe(5);
    expect(c.inv).toBeUndefined();
  });

  it('備蓄所の同じ物の別の山は1つにまとめる', () => {
    const { w, c } = setup(82);
    const tiles = [0, 1, 2, 3].map((d) => w.idx(c.x - 4 + d, c.y - 4));
    w.paintZone('stockpile', tiles);
    w.addItemAt(tiles[0], 'wood', 30);
    w.addItemAt(tiles[3], 'wood', 12);
    run(w, TICKS_PER_HOUR * 3);
    const piles = [...w.items.entries()].filter(([, s]) => s.def === 'wood');
    expect(piles).toHaveLength(1);
    expect(piles[0][1].count).toBe(42);
  });

  it('山をまとめるとき、拾った元の山へ戻して拾い直すのを繰り返さない', () => {
    const { w, c } = setup(84);
    const tiles = [0, 1, 2, 3].map((d) => w.idx(c.x - 4 + d, c.y - 4));
    w.paintZone('stockpile', tiles);
    w.addItemAt(tiles[0], 'hay', 500);
    w.addItemAt(tiles[3], 'hay', 150);
    // 小さい山から250拾ったところ（重さで残りを拾えなかった）。足元は元の山
    [c.x, c.y] = w.xy(tiles[3]);
    c.inv = [{ def: 'hay', count: 250 }];
    expect(storePlanner(w, c.id).dest(tiles[3], 'hay', 0)).toBe(tiles[0]);
    run(w, TICKS_PER_HOUR * 3);
    const piles = [...w.items.values()].filter((s) => s.def === 'hay').map((s) => s.count).sort((a, b) => b - a);
    expect(piles).toEqual([750, 150]);
  });

  it('山をまとめるとき、大きい山の空きより多く拾わない', () => {
    const { w, c } = setup(85);
    const tiles = [0, 1, 2, 3].map((d) => w.idx(c.x - 4 + d, c.y - 4));
    w.paintZone('stockpile', tiles);
    w.addItemAt(tiles[0], 'hay', 700);
    w.addItemAt(tiles[3], 'hay', 600);
    let most = 0;
    for (let t = 0; t < TICKS_PER_HOUR * 3; t++) {
      w.step();
      most = Math.max(most, (c.inv ?? []).reduce((n, s) => n + s.count, 0));
    }
    expect(most).toBe(50);
    const piles = [...w.items.values()].filter((s) => s.def === 'hay').map((s) => s.count).sort((a, b) => b - a);
    expect(piles).toEqual([750, 550]);
  });

  it('作業台でできた物は作った住人が備蓄所へ運ぶ', () => {
    const { w, c } = setup(83);
    c.priorities.hauling = 0;
    c.priorities.crafting = 1;
    c.skills.crafting.level = 10;
    w.addThing('craftbench', c.x + 2, c.y + 2);
    w.paintZone('stockpile', [0, 1, 2].map((d) => w.idx(c.x - 6 + d, c.y - 6)));
    w.dropItem(c.x - 2, c.y, 'wood', 10);
    addBill(w, 'club', 'until', 1);
    run(w, TICKS_PER_HOUR * 6);
    expect(w.countStored('club')).toBe(1);
  });

  it('住人は料理を2食まで持ち歩き、食べ物が遠いときに食べる', () => {
    const { w, c } = setup(84);
    w.dropItem(c.x + 3, c.y, 'soup', 5);
    run(w, TICKS_PER_HOUR);
    expect(kitCount(c)).toBe(2);
    expect(w.items.get(w.idx(c.x, c.y)) === undefined).toBe(true);
    w.items.clear();
    c.needs.food = 0.2;
    const j = findFood(c, w);
    expect(j?.fromInv).toBe(true);
    c.job = j;
    run(w, 200);
    expect(kitCount(c)).toBe(1);
    expect(c.needs.food).toBeGreaterThan(0.5);
  });

  it('アイテムを指定して拾わせ、手動で下ろせる。拾わせた物は備蓄所へ下ろさない', () => {
    const { w, c } = setup(85);
    w.paintZone('stockpile', [w.idx(c.x - 4, c.y - 4)]);
    w.dropItem(c.x + 3, c.y, 'silver', 20);
    expect(orderPickup(c, w, w.idx(c.x + 3, c.y))).toBeNull();
    run(w, TICKS_PER_HOUR);
    expect(c.inv?.[0]).toMatchObject({ def: 'silver', count: 20, pinned: true });
    expect(w.countStored('silver')).toBe(0);
    expect(w.countItem('silver')).toBe(20); // 持ち物も数える
    invDrop(w, c, 0);
    expect(c.inv).toBeUndefined();
    expect(w.items.get(w.idx(c.x, c.y))?.def).toBe('silver');
  });

  it('手に持っていた物は仕事が中断してもインベントリに残り、重さにも数える', () => {
    const { w, c } = setup(88);
    c.carry = { def: 'stone', count: 10 };
    expect(invMass(c)).toBeCloseTo(ITEM_BY_KEY.stone.mass * 10);
    releaseJob(c, w);
    expect(c.carry).toBeNull();
    expect(c.inv?.[0]).toMatchObject({ def: 'stone', count: 10 });
    expect(w.items.size).toBe(0);
  });

  it('持ち運んでいる分は目標数に数えない', () => {
    const { w, c } = setup(89);
    invAdd(c, { def: 'soup', count: 2 });
    w.dropItem(c.x + 3, c.y, 'soup', 1);
    expect(productCount(w, 'soup')).toBe(1);
  });

  it('住人が亡くなると持ち物を落とし、敵の奪った物はインベントリに入る', () => {
    const { w, c } = setup(86);
    invAdd(c, { def: 'wood', count: 7 });
    const [x, y] = [c.x, c.y];
    w.killColonist(c);
    expect(w.countItem('wood')).toBe(7);
    expect(w.items.get(w.idx(x, y))).toBeDefined();
    const w2 = World.create(87);
    const e = placeFoe(w2, 10, 10);
    invAdd(e, { def: 'silver', count: 5, stolen: true });
    const back = World.deserialize(JSON.parse(JSON.stringify(w2.serialize())));
    expect(back.enemies.find((o) => o.id === e.id)!.inv?.find((s) => s.stolen)?.def).toBe('silver');
  });
});

import { RAIDER_FOOD } from '../src/sim/enemies';

describe('体格と隊商', () => {
  it('体格: 人間は1（小柄0.8・大柄1.2）で持てる重さは40×体格、動物は0.5〜8', () => {
    const w = noTraits(World.create(91));
    const c = w.colonists[0];
    expect(carryKg(c)).toBe(40);
    c.traits = ['burly'];
    expect(carryKg(c)).toBe(48);
    c.traits = ['petite'];
    expect(carryKg(c)).toBe(32);
    for (const d of ANIMALS) {
      expect(d.build).toBeGreaterThanOrEqual(0.5);
      expect(d.build).toBeLessThanOrEqual(8);
    }
  });

  it('人型の襲撃者と旅人は食料を持っている', () => {
    const w = World.create(92);
    spawnRaid(w, 'bandits', 3);
    for (const e of w.enemies) {
      if (e.def === 'bandit' || e.def === 'rogueMage') expect(e.inv?.[0].def).toBe(RAIDER_FOOD);
    }
    fireRandomEvent(w, 'wanderer');
    resolveChoice(w, w.pendingEvents[0].id, true);
    expect(w.colonists[w.colonists.length - 1].inv?.[0].count).toBeGreaterThan(0);
  });

  it('行商人は2〜3人と駄載獣で来て、売り物と銀貨はみんなのインベントリに積んである', () => {
    const w = World.create(93);
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    const v = spawnTrader(w, 'guild')!;
    const people = w.visitors.filter((o) => o === v || o.leaderId === v.id);
    expect(people.length).toBeGreaterThanOrEqual(2);
    expect(people.length).toBeLessThanOrEqual(3);
    const packs = w.animals.filter((a) => a.caravan === v.id);
    expect(packs.length).toBeGreaterThanOrEqual(1);
    expect(packs.some((a) => a.inv?.length)).toBe(true);
    for (const p of people) expect(p.inv?.some((s) => s.pinned)).toBe(true); // 道中の食料
    const silver = traderSilver(w, v);
    expect(silver).toBeGreaterThanOrEqual(300);
    expect(tradeStock(w, v).length).toBeGreaterThan(0);
    expect(caravanHolders(w, v).length).toBe(people.length + packs.length);
    // 隊商はついて歩き、滞在する
    run(w, TICKS_PER_DAY * 0.4);
    expect(v.state).toBe('stay');
    for (const a of packs) expect(Math.max(Math.abs(a.x - v.x), Math.abs(a.y - v.y))).toBeLessThanOrEqual(8);
    // 買うと銀貨が隊商に積まれ、品物が減る
    w.dropItem(w.colonists[0].x, w.colonists[0].y, 'silver', 2000);
    const st = tradeStock(w, v)[0];
    expect(buy(w, people[1], st.def, st.q ?? 0, 1)).toBeNull(); // 連れからでも先頭の行商人と取引する
    expect(traderSilver(w, v)).toBeGreaterThan(silver);
    const left = tradeStock(w, v).find((x) => x.def === st.def && (x.q ?? 0) === (st.q ?? 0))?.count ?? 0;
    expect(left).toBe(st.count - 1);
    // セーブ→ロードしても同じ
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(traderSilver(b, b.visitors.find((o) => o.id === v.id)!)).toBe(traderSilver(w, v));
    // 帰るときは連れも駄載獣も一緒に帰る
    run(w, TICKS_PER_DAY * 1.5);
    expect(w.visitors.length).toBe(0);
    expect(w.animals.some((a) => a.caravan !== undefined)).toBe(false);
  });
});

describe('隕石・汚れ・作業ゲージ', () => {
  it('隕石: 建物のない場所に歪な岩の塊（4〜9マス）が降り、まわりの住人が傷つき、埋まった者ははじき出される', async () => {
    const { meteorite } = await import('../src/sim/events');
    const w = World.create(71);
    const c = w.colonists[0];
    openGround(w, c);
    for (const [i] of [...w.items]) if (Math.abs(w.xy(i)[0] - c.x) <= 4 && Math.abs(w.xy(i)[1] - c.y) <= 4) w.items.delete(i);
    const before = injSum(c.health);
    expect(meteorite(w, [c.x, c.y])).toBe(true);
    let rocks = 0;
    for (let dy = -2; dy <= 3; dy++) for (let dx = -2; dx <= 3; dx++) {
      const k = w.map.tiles[w.idx(c.x + dx, c.y + dy)];
      if (ROCKY[k]) rocks++;
    }
    expect(rocks).toBeGreaterThanOrEqual(4);
    expect(rocks).toBeLessThanOrEqual(9);
    expect(injSum(c.health)).toBeGreaterThan(before);
    expect(w.walkable(w.idx(c.x, c.y))).toBe(true);
  });

  it('隕石: 建物のそばには落ちない', async () => {
    const { meteorite } = await import('../src/sim/events');
    const w = World.create(72);
    const c = w.colonists[0];
    openGround(w, c);
    w.addThing('floor', c.x + 1, c.y);
    expect(meteorite(w, [c.x, c.y])).toBe(false);
  });

  it('隕石は年に1回くらい（重みが低め）', async () => {
    const { EVENTS, METEORITE_WEIGHT } = await import('../src/sim/events');
    const w = World.create(73);
    w.tick = 20 * TICKS_PER_DAY;
    const misc = EVENTS.filter((e) => e.cat === 'misc').reduce((s, e) => s + e.weight(w), 0);
    const perYear = (60 / 2.5) * (METEORITE_WEIGHT / misc);
    expect(perYear).toBeGreaterThan(0.5);
    expect(perYear).toBeLessThan(2);
  });

  it('作業中はマス上の進捗ゲージが出る（採掘）', async () => {
    const { workGauge } = await import('../src/sim/jobs');
    const w = World.create(74);
    const c = w.colonists[0];
    openGround(w, c);
    const i = w.idx(c.x + 1, c.y);
    w.map.tiles[i] = TERRAIN_BY_KEY.rock.id;
    w.structureVersion++;
    w.designations.set(i, 'mine' as never);
    expect(workGauge(w, c.x, c.y, c.job)).toBeNull();
    let g = null;
    for (let k = 0; k < 3000 && !g; k++) {
      w.step();
      if (c.job?.kind === 'mine') g = workGauge(w, c.x, c.y, c.job);
    }
    expect(g).not.toBeNull();
    expect(g!.f).toBeGreaterThan(0);
    expect(g!.f).toBeLessThanOrEqual(1);
    expect([g!.x, g!.y]).toEqual([c.x + 1, c.y]);
  });
});

describe('ベッドでの休息', () => {
  const setup = (seed: number, rest: number) => {
    const w = World.create(seed);
    const c = w.colonists[0];
    openGround(w, c);
    w.colonists = [c];
    w.animals = [];
    w.enemies = [];
    for (const k of Object.keys(c.priorities)) (c.priorities as Record<string, number>)[k] = 0;
    c.priorities.rest = rest as never;
    c.needs.food = 1;
    c.needs.rest = 0.9;
    c.needs.joy = 1;
    c.schedule = c.schedule.map(() => 'work');
    const bed = w.addThing('bed', c.x + 2, c.y);
    return { w, c, bed };
  };

  it('休息の優先度があると、けがをした住人はベッドで横になって休み、治ると起きる', () => {
    const { w, c, bed } = setup(81, 1);
    w.hurtColonist(c, 8, 'bruise', 'torso');
    run(w, 600);
    expect(c.job?.kind).toBe('bedrest');
    expect(c.job?.targetId).toBe(bed.id);
    expect(lyingBedId(c)).toBe(bed.id);
    expect(activityLabel(c, w)).toBe('ベッドで休息中');
    run(w, TICKS_PER_DAY * 3);
    expect(needsBedRest(c, w)).toBe(false);
    expect(c.job?.kind).not.toBe('bedrest');
  });

  it('休息が無効ならけがをしても休まない', () => {
    const { w, c } = setup(82, 0);
    w.hurtColonist(c, 8, 'bruise', 'torso');
    run(w, 600);
    expect(c.job?.kind).not.toBe('bedrest');
  });

  it('ベッドで休むと、けがと食中毒が早く治る', () => {
    const heal = (rest: number) => {
      const { w, c } = setup(83, rest);
      w.hurtColonist(c, 10, 'bruise', 'torso');
      c.poisonUntil = w.tick + TICKS_PER_DAY;
      run(w, TICKS_PER_DAY / 3);
      return { dmg: injSum(c.health), poison: c.poisonUntil ?? 0, w };
    };
    const bed = heal(1), none = heal(0);
    expect(bed.dmg).toBeLessThan(none.dmg);
    expect(bed.poison).toBeLessThan(none.poison);
    expect(BED_HEAL).toBeGreaterThan(2);
  });
});

describe('材質', () => {
  /** 物も落ちている物もない、壁を置ける場所 */
  const openSpot = (w: World, dx: number, dy: number): [number, number] => {
    const [hx, hy] = w.home();
    for (let r = 0; r < 20; r++) for (let y = hy + dy - r; y <= hy + dy + r; y++) for (let x = hx + dx - r; x <= hx + dx + r; x++) {
      if (w.canPlace('wall', x, y) && w.canPlace('wall', x + 1, y) && !w.items.has(w.idx(x, y)) && !w.items.has(w.idx(x + 1, y)) && !w.floorAt(w.idx(x + 1, y))) return [x, y];
    }
    throw new Error('no spot');
  };
  it('壁を石で置くと材料は石材・耐久が高く・燃えず・解体で石材が戻る', () => {
    const w = World.create(11);
    w.items.clear();
    const [x, y] = openSpot(w, 6, 6);
    w.research.done.push('masonry');
    expect(w.placeBlueprint('wall', x, y, 0, 'stone')).toBe(true);
    const bp = w.mainAt(w.idx(x, y))!;
    expect(bp.stuff).toBe('stone');
    expect(w.materialNeeds(bp)).toEqual([['stone', 5]]);
    expect(stuffMaxHp('wall', 'stone')).toBeGreaterThan(stuffMaxHp('wall', 'wood'));
    expect(thingWork('wall', 'stone')).toBeGreaterThan(thingWork('wall', 'wood'));
    w.finishBlueprint(bp);
    expect(w.thingMaxHp(bp)).toBe(stuffMaxHp('wall', 'stone'));
    w.deconstruct(bp);
    expect(w.countItem('stone')).toBeGreaterThanOrEqual(2);
    expect(w.countItem('wood')).toBe(0);
  });

  it('石の壁・石の床は研究「石工」が要る。グループにない素材は既定の材質になる', () => {
    const w = World.create(12);
    const [x, y] = openSpot(w, 6, -6);
    w.research.done = w.research.done.filter((k) => k !== 'masonry');
    expect(w.canBuild('wall', 'stone')).toBe(false);
    expect(w.placeBlueprint('wall', x, y, 0, 'stone')).toBe(false);
    expect(w.placeBlueprint('wall', x, y, 0, 'iron')).toBe(true);
    expect(w.placeBlueprint('carpet', x + 1, y, 0, 'stone')).toBe(true);
    expect(w.floorAt(w.idx(x + 1, y))!.stuff).toBe('wool');
  });

  it('扉は材質で通りやすさが変わる・魔石の家具は美しい', () => {
    expect(thingPassCost('door', 'stone')).toBeGreaterThan(thingPassCost('door', 'wood'));
    expect(thingPassCost('door', 'wood')).toBeCloseTo(THING_BY_KEY.door.passCost);
    expect(baseBeauty('chair', 'manastone')).toBeGreaterThan(baseBeauty('chair', 'wood'));
    expect(baseBeauty('chair', 'wood')).toBe(THING_BY_KEY.chair.beauty);
  });

  it('撤去すると材質が梱包品に残り、同じ材質で設置し直せる', () => {
    const w = World.create(13);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 4, hy + 4);
    const th = w.addThing('chair', x, y, { stuff: 'iron' });
    w.uninstallToItem(th);
    const s = [...w.items.values()].find((it) => it.def === packKeyQ('chair'))!;
    expect(s.keep?.stuff).toBe('iron');
    expect(w.packsAvailable('chair', 'iron')).toBe(1);
    expect(w.packsAvailable('chair', 'wood')).toBe(0);
    expect(w.placeInstall('chair', x, y, 0, 'wood')).toBe(false);
    expect(w.placeInstall('chair', x, y, 0, 'iron')).toBe(true);
    run(w, TICKS_PER_DAY / 2);
    const placed = [...w.things.values()].find((t) => t.def === 'chair' && !t.bp);
    expect(placed?.stuff).toBe('iron');
  });

  it('作業台の素材グループは1種類の素材でそろえる（足りない分を混ぜない）', () => {
    const w = World.create(14);
    w.items.clear();
    const [hx, hy] = w.home();
    expect(w.canMake({ '@solid': 50 })).toBe(false);
    w.dropItem(hx, hy, 'wood', 30);
    w.dropItem(hx, hy + 2, 'stone', 30);
    expect(w.canMake({ '@solid': 50 })).toBe(false);
    expect(w.pickStuff({ '@solid': 20 })).not.toBeNull();
    w.dropItem(hx + 2, hy, 'stone', 30);
    expect(w.pickStuff({ '@solid': 50 })).toBe('stone');
  });

  it('彫刻台は在庫のある素材で彫刻を作り、材質が付く', () => {
    const w = World.create(15);
    w.items.clear();
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 3, hy);
    w.addThing('artbench', x, y);
    w.dropItem(hx, hy, 'manastone', 60);
    addBill(w, packKeyQ('sculpt_small'), 'until', 1);
    run(w, TICKS_PER_DAY * 3);
    const all = [...w.items.values(), ...w.colonists.flatMap((c) => c.inv ?? [])];
    expect(all.find((it) => it.def === packKeyQ('sculpt_small'))?.keep?.stuff).toBe('manastone');
  });

  it('古いセーブ: 石の壁・木の床・彫刻9種は1つの定義＋材質になる', () => {
    const d = {
      things: [{ id: 1, def: 'stonewall', x: 0, y: 0 }, { id: 2, def: 'woodfloor', x: 1, y: 0 }, { id: 3, def: 'sculpt_large_manastone', x: 2, y: 0 }, { id: 4, def: 'artbench', x: 3, y: 0, craft: { recipe: 'pack_sculpt_small_stone', delivered: { stone: 10 }, progress: 0 } }],
      items: [[5, { def: 'pack_sculpt_small_stone', count: 1 }]],
      cookTargets: { pack_sculpt_small_wood: 1, pack_sculpt_small_stone: 3 },
    };
    migrateStuff(d);
    expect(d.things[0]).toMatchObject({ def: 'wall', stuff: 'stone' });
    expect(d.things[1]).toMatchObject({ def: 'floor', stuff: 'wood' });
    expect(d.things[2]).toMatchObject({ def: 'sculpt_large', stuff: 'manastone' });
    expect(d.things[3].craft).toMatchObject({ recipe: 'pack_sculpt_small', stuff: 'stone' });
    expect(d.items[0][1]).toMatchObject({ def: 'pack_sculpt_small', keep: { stuff: 'stone' } });
    expect(d.cookTargets).toEqual({ pack_sculpt_small: 3 });
  });
});

describe('材質（装備・衣服）', () => {
  const setup = (seed: number) => {
    const w = World.create(seed);
    const c = w.colonists[0];
    openGround(w, c, 12);
    w.items.clear();
    for (const o of w.colonists) {
      o.needs.food = o.needs.rest = o.needs.joy = 1;
      for (const k of Object.keys(o.priorities)) o.priorities[k as keyof typeof o.priorities] = 0;
    }
    w.colonists = [c];
    c.priorities.hauling = 1;
    return { w, c };
  };

  it('材質で性能が変わる: 木の剣は鉄の剣より弱く、魔石の杖は魔法が強い、ふわ毛の服は暖かい', () => {
    const wood = gearOf({ def: 'sword', stuff: 'wood' }), iron = gearOf({ def: 'sword' });
    expect(wood.name).toBe('木の剣');
    expect(wood.damage!).toBeLessThan(iron.damage!);
    expect(gearOf({ def: 'staff', stuff: 'manastone' }).damage!).toBeGreaterThan(gearOf({ def: 'staff' }).damage!);
    expect(gearOf({ def: 'plate', stuff: 'wood' }).armor!).toBeLessThan(gearOf({ def: 'plate' }).armor!);
    expect(gearOf({ def: 'sweater', stuff: 'cotton' }).cold!).toBeLessThan(gearOf({ def: 'sweater' }).cold!);
    // 石の大槌（殴る）は木でも威力が落ちにくい。剣（斬る）は大きく落ちる
    expect(gearOf({ def: 'hammer', stuff: 'wood' }).damage! / GEAR_BY_KEY.hammer.damage!).toBeGreaterThan(wood.damage! / iron.damage!);
    expect(itemValue('sword', 0, 'wood')).toBeLessThan(itemValue('sword', 0, 'iron'));
  });

  it('工作台は注文で許した素材で作り、できた装備に材質が付く。鉄は鍛冶の研究がいる', () => {
    const { w, c } = setup(91);
    c.priorities.crafting = 1;
    c.skills.crafting.level = 10;
    w.addThing('craftbench', c.x + 2, c.y + 2);
    w.dropItem(c.x - 2, c.y, 'iron', 20);
    w.dropItem(c.x - 2, c.y + 2, 'wood', 30);
    const b = addBill(w, 'sword', 'count', 1, { '@solid': ['iron', 'stone'] });
    expect(w.canMake(RECIPE_BY_KEY.sword.ingredients, allowOf(w, b))).toBe(w.isResearched('smithing'));
    w.research.done.push('smithing');
    expect(w.isResearched('smithing')).toBe(true);
    run(w, TICKS_PER_HOUR * 8);
    const made = [...w.items.values()].find((s) => s.def === 'sword');
    expect(made?.keep?.stuff).toBe('iron');
    expect(stackName(made!)).toContain('スチールの剣');
    expect(w.bills).toEqual([]);
  });

  it('装備すると材質が装備に移り、外すとアイテムに戻る', () => {
    const { w, c } = setup(92);
    c.gear.weapon = null;
    w.dropItem(c.x + 2, c.y, 'sword', 1, 0, 0, { stuff: 'manastone' });
    const i = [...w.items.entries()].find(([, s]) => s.def === 'sword')![0];
    orderEquip(c, w, i);
    run(w, 1500);
    expect(c.gear.weapon).toMatchObject({ def: 'sword', stuff: 'manastone' });
    expect(statsOf(c).weaponName).toBe('魔石の剣');
    unequip(c, w, 'weapon');
    expect([...w.items.values()].find((s) => s.def === 'sword')?.keep?.stuff).toBe('manastone');
  });

  it('精鋭は鉄の剣・木や鉄の鎧で来て、倒すと材質つきで落とす', () => {
    const w = World.create(93);
    spawnRaid(w, 'elite', 12);
    const sw = w.enemies.find((e) => e.def === 'raider' && e.weapon === 'sword');
    if (sw) {
      expect(sw.weaponStuff).toBe('iron');
      w.killEnemy(sw);
      expect([...w.items.values()].some((s) => s.def === 'sword' && s.keep?.stuff === 'iron')).toBe(true);
    }
    expect(sw).toBeTruthy();
    for (const e of w.enemies) if (e.armor === 'plate') expect(['wood', 'iron']).toContain(e.armorStuff);
  });

  it('古いセーブ: 木の剣・鉄の鎧・ふわ毛の胴着などは1つの定義＋材質に', () => {
    const d = {
      items: [[1, { def: 'woodsword', count: 1 }]],
      colonists: [{ gear: { weapon: { def: 'ironsword', q: 1 }, armor: { def: 'woodarmor', q: 0 } } }],
      enemies: [{ weapon: 'stonehammer', armor: 'ironarmor' }],
      bills: [{ id: 1, recipe: 'woodsword', mode: 'until', n: 2, done: 0 }],
      things: [{ craft: { recipe: 'woolcoat', delivered: {} } }],
    };
    migrateStuff(d, OLD_GEAR_DEFS);
    expect(d.items[0][1]).toMatchObject({ def: 'sword', keep: { stuff: 'wood' } });
    expect(d.colonists[0].gear.weapon).toMatchObject({ def: 'sword', q: 1, stuff: 'iron' });
    expect(d.colonists[0].gear.armor).toMatchObject({ def: 'plate', stuff: 'wood' });
    expect(d.enemies[0]).toMatchObject({ weapon: 'hammer', weaponStuff: 'stone', armor: 'plate', armorStuff: 'iron' });
    expect(d.bills[0]).toMatchObject({ recipe: 'sword', allow: { '@solid': ['wood'] } });
    expect(d.things[0].craft).toMatchObject({ recipe: 'coat', stuff: 'wool' });
  });
});

describe('珍しい鉱石', () => {
  const count = (seed: number, key: string) => {
    const m = generateMap(seed);
    const id = TERRAIN_BY_KEY[key].id;
    let n = 0;
    for (const t of m.tiles) if (t === id) n++;
    return n;
  };

  it('鉱脈は岩山の中にでき、珍しいものほど少ない（40マップの合計）', () => {
    const total: Record<string, number> = {};
    const keys = ['ironvein', 'jadevein', 'mithrilvein', 'goldvein', 'silvervein', 'adamantvein'];
    for (let s = 1; s <= 40; s++) for (const k of keys) total[k] = (total[k] ?? 0) + count(s * 7919, k);
    expect(total.ironvein).toBeGreaterThan(total.jadevein);
    expect(total.jadevein).toBeGreaterThan(total.goldvein);
    expect(total.mithrilvein).toBeGreaterThan(total.goldvein);
    expect(total.goldvein + total.silvervein).toBeGreaterThan(total.adamantvein);
    expect(total.adamantvein).toBeGreaterThan(0);
  });

  it('掘ると素材が出る。銀の鉱脈からは銀貨。アダマンは掘るのに時間がかかる', () => {
    const w = World.create(1);
    const i = w.idx(5, 5);
    for (const [vein, item] of [['jadevein', 'jade'], ['mithrilvein', 'mithril'], ['goldvein', 'gold'], ['silvervein', 'silver'], ['adamantvein', 'adamant']]) {
      const before = w.countItem(item);
      w.map.tiles[i] = TERRAIN_BY_KEY[vein].id;
      expect(ROCKY[w.map.tiles[i]]).toBe(true);
      w.mineTile(i);
      expect(w.countItem(item)).toBeGreaterThan(before);
    }
    expect(TERRAIN_BY_KEY.adamantvein.mineMult!).toBeGreaterThan(TERRAIN_BY_KEY.mithrilvein.mineMult!);
  });

  it('係数: ミスリルはスチールより強く軽い、アダマンは最も強く重い、ヒスイ・ゴールドは美しいが武具には弱い', () => {
    const sw = (s: string) => gearOf({ def: 'sword', stuff: s });
    const pl = (s: string) => gearOf({ def: 'plate', stuff: s });
    expect(sw('mithril').damage!).toBeGreaterThan(sw('iron').damage!);
    expect(sw('adamant').damage!).toBeGreaterThan(sw('mithril').damage!);
    expect(pl('adamant').armor!).toBeGreaterThan(pl('mithril').armor!);
    expect(pl('mithril').armor!).toBeGreaterThan(pl('iron').armor!);
    // 鎧の重さ: ミスリルは動きやすく、アダマンは動きにくい
    expect(pl('mithril').moveMult!).toBeGreaterThan(pl('iron').moveMult!);
    expect(pl('adamant').moveMult!).toBeLessThan(pl('iron').moveMult!);
    expect(sw('jade').damage!).toBeLessThan(sw('iron').damage!);
    expect(sw('gold').damage!).toBeLessThan(sw('iron').damage!);
    expect(sw('iron').name).toBe('スチールの剣');
    // 美しさ: ゴールド > ヒスイ > ミスリル > スチール > アダマン（彫刻）
    const b = (s: string) => baseBeauty('sculpt_small', s);
    expect(b('gold')).toBeGreaterThan(b('jade'));
    expect(b('jade')).toBeGreaterThan(b('mithril'));
    expect(b('mithril')).toBeGreaterThan(b('iron'));
    expect(b('adamant')).toBeLessThan(b('iron'));
    // 値打ち: ゴールドが飛び抜けて高い
    expect(itemValue('gold')).toBeGreaterThan(itemValue('adamant'));
    expect(itemValue('adamant')).toBeGreaterThan(itemValue('jade'));
    expect(itemValue('jade')).toBeGreaterThan(itemValue('mithril'));
    expect(itemValue('mithril')).toBeGreaterThan(itemValue('iron'));
    expect(thingValue('sculpt_small', 0, 'gold')).toBeGreaterThan(thingValue('sculpt_small', 0, 'stone') * 5);
  });

  it('ゴールドを貯めると資産が増えて襲撃が強くなる', () => {
    const w = World.create(3);
    const before = threatPoints(w).total;
    w.dropItem(w.colonists[0].x + 2, w.colonists[0].y, 'gold', 200);
    expect(threatPoints(w).total).toBeGreaterThan(before);
  });

  it('隕石・星落としの鉱脈はほとんどスチールと魔石、まれに珍しい鉱石', () => {
    const kinds = new Map<string, number>();
    for (let k = 0; k < 1000; k++) {
      const key = TERRAIN_DEFS[fallenOre(k / 1000)].key;
      kinds.set(key, (kinds.get(key) ?? 0) + 1);
    }
    expect(Math.abs(kinds.get('ironvein')! - 600)).toBeLessThanOrEqual(1);
    expect(Math.abs(kinds.get('adamantvein')! - 5)).toBeLessThanOrEqual(1);
    expect(Math.abs(kinds.get('goldvein')! - 20)).toBeLessThanOrEqual(1);
  });

  it('古いセーブ（v49）を読むと、岩山のままの場所に珍しい鉱脈が足される', () => {
    const w = World.create(1);
    const rare = new Set(['jadevein', 'mithrilvein', 'goldvein', 'silvervein', 'adamantvein'].map((k) => TERRAIN_BY_KEY[k].id));
    expect(Array.from(w.map.tiles).some((t) => rare.has(t))).toBe(true);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    const old = new World(1, generateMap(1), w.rng);
    old.map.tiles.forEach((t, i) => rare.has(t) && (old.map.tiles[i] = TERRAIN_BY_KEY.rock.id));
    d.version = 49;
    d.map.tiles = old.serialize().map.tiles;
    const b = World.deserialize(d);
    expect(Array.from(b.map.tiles)).toEqual(Array.from(w.map.tiles));
  });
});

describe('革', () => {
  it('肉の量と革の種類・量は体格で決まる（革は肉の25〜60%）', () => {
    const a = (k: string) => ANIMALS.find((x) => x.key === k)!;
    expect(a('hare').leather).toBe('lightleather');
    expect(a('deer').leather).toBe('tanned');
    expect(a('elephant').leather).toBe('heavyleather');
    expect(a('mofubee').leather).toBeNull();
    expect(a('elephant').meat).toBeGreaterThan(a('cow').meat);
    expect(a('cow').meat).toBeGreaterThan(a('deer').meat);
    expect(a('deer').meat).toBeGreaterThan(a('hare').meat);
    for (const x of ANIMALS) if (x.leather) {
      expect(x.leatherCount / x.meat).toBeGreaterThanOrEqual(0.25 - 0.1);
      expect(x.leatherCount / x.meat).toBeLessThanOrEqual(0.6 + 0.1);
    }
    expect(ITEM_BY_KEY.corpse_human.corpse!.leather).toBe('humanleather');
    expect(ITEM_BY_KEY.corpse_ogre.corpse!.leather).toBe('heavyleather');
  });

  it('生地グループは布でも革でも使え、革グループは革だけ', () => {
    expect(inStuffGroup('@fabric', 'cotton')).toBe(true);
    expect(inStuffGroup('@fabric', 'tanned')).toBe(true);
    expect(inStuffGroup('@leather', 'cotton')).toBe(false);
    expect(inStuffGroup('@cloth', 'heavyleather')).toBe(false);
  });

  it('係数: 軽い革は脆く軽い・重い革は丈夫で重い・人革は丈夫さも美しさもないが高く売れる', () => {
    const S = STUFF_BY_KEY;
    expect(S.lightleather.hp).toBeLessThan(S.tanned.hp);
    expect(S.heavyleather.hp).toBeGreaterThan(S.tanned.hp);
    expect(S.lightleather.weight).toBeLessThan(S.heavyleather.weight);
    expect(S.tanned.beautyAdd).toBeGreaterThan(S.lightleather.beautyAdd);
    expect(S.humanleather.hp).toBeLessThan(S.lightleather.hp);
    expect(S.humanleather.beauty).toBeLessThan(1);
    expect(itemValue('humanleather')).toBeGreaterThan(itemValue('heavyleather'));
    const la = (s: string) => gearOf({ def: 'leatherarmor', stuff: s });
    expect(la('heavyleather').armor!).toBeGreaterThan(la('tanned').armor!);
    expect(la('tanned').armor!).toBeLessThan(gearOf({ def: 'plate' }).armor!);
    expect(la('tanned').moveMult!).toBeGreaterThan(gearOf({ def: 'plate' }).moveMult!);
    expect(la('tanned').name).toBe('なめし革のレザーアーマー');
  });

  it('裁縫台で革50からレザーアーマーを作る。人革は注文で許可しないと使わない', () => {
    const w = World.create(91);
    const c = w.colonists[0];
    openGround(w, c, 12);
    w.items.clear();
    for (const o of w.colonists) {
      o.needs.food = o.needs.rest = o.needs.joy = 1;
      for (const k of Object.keys(o.priorities)) o.priorities[k as keyof typeof o.priorities] = 0;
    }
    w.colonists = [c];
    c.priorities.crafting = 1;
    c.priorities.hauling = 1;
    c.skills.crafting.level = 10;
    expect(RECIPE_BY_KEY.leatherarmor.ingredients).toEqual({ '@leather': 50 });
    w.addThing('sewbench', c.x + 2, c.y + 2);
    w.dropItem(c.x - 2, c.y, 'humanleather', 60);
    const b = addBill(w, 'leatherarmor', 'count', 1);
    expect(w.canMake(RECIPE_BY_KEY.leatherarmor.ingredients, allowOf(w, b))).toBe(false);
    w.dropItem(c.x - 2, c.y + 2, 'heavyleather', 60);
    run(w, TICKS_PER_HOUR * 10);
    const made = [...w.items.values(), ...(c.inv ?? [])].find((s) => s.def === 'leatherarmor');
    expect(made?.keep?.stuff).toBe('heavyleather');
    expect(w.countItem('humanleather')).toBe(60);
  });
});

describe('人革の心情', () => {
  const mood = (c: Colonist, w: World) => activeThoughts(c, w).find((t) => t.key === 'humanLeather')?.mood ?? 0;
  it('人革の品を身につけると1品ごとに気分 −5（3品まで）。サイコパス・人食いは平気', () => {
    const w = World.create(7);
    const c = w.colonists[0];
    c.traits = [];
    expect(mood(c, w)).toBe(0);
    c.gear.armor = { def: 'leatherarmor', q: 0, stuff: 'humanleather' };
    expect(mood(c, w)).toBeCloseTo(-0.05);
    c.gear.armor = { def: 'leatherarmor', q: 0, stuff: 'tanned' };
    expect(mood(c, w)).toBe(0);
    c.gear.armor = { def: 'leatherarmor', q: 0, stuff: 'humanleather' };
    c.gear.top = { def: 'hoodie', q: 0, stuff: 'humanleather' };
    c.gear.bottom = { def: 'pants', q: 0, stuff: 'humanleather' };
    c.gear.head = { def: 'knitcap', q: 0, stuff: 'humanleather' };
    expect(mood(c, w)).toBeCloseTo(-0.15);
    c.traits = ['psychopath'];
    expect(mood(c, w)).toBe(0);
    c.traits = ['cannibal'];
    expect(mood(c, w)).toBe(0);
  });
});

import { REQUEST_CLOTH } from '../src/sim/events';
import { joyOf as joyOfThing, SEAT_JOY, THINGS as THING_DEFS } from '../src/data/things';

describe('布素材（樹皮革・ムーンシルク・エーテルクロス）', () => {
  it('どれも布・生地グループ。樹皮革は木材50→10を裁縫台で（縫製の研究）、珍しい布は作れない', () => {
    for (const k of ['barkcloth', 'moonsilk', 'aethercloth']) {
      expect(inStuffGroup('@cloth', k)).toBe(true);
      expect(inStuffGroup('@fabric', k)).toBe(true);
      expect(inStuffGroup('@leather', k)).toBe(false);
    }
    const r = RECIPE_BY_KEY.barkcloth;
    expect(r.ingredients).toEqual({ wood: 50 });
    expect(r.count).toBe(10);
    expect(r.bench).toBe('sew');
    expect(r.research).toBe('sewing');
    expect(RECIPES.some((x) => Object.keys(x.ingredients).length && (x.key === 'moonsilk' || x.key === 'aethercloth'))).toBe(false);
  });

  it('係数: 樹皮革は粗悪、ムーンシルクは見栄えだけ、エーテルクロスは何でも最高。珍しい布は高値で売買できる', () => {
    const S = STUFF_BY_KEY;
    for (const p of ['hp', 'beauty', 'armor', 'cold'] as const) expect(S.barkcloth[p] ?? 0).toBeLessThan(S.cotton[p] ?? 0);
    expect(S.moonsilk.beauty).toBeGreaterThan(S.wool.beauty);
    expect(S.moonsilk.hp).toBeLessThan(S.cotton.hp);
    for (const p of ['hp', 'beauty', 'armor', 'cold', 'heat'] as const) {
      expect(S.aethercloth[p] ?? 0).toBeGreaterThanOrEqual(S.wool[p] ?? 0);
      expect(S.aethercloth[p] ?? 0).toBeGreaterThanOrEqual(S.moonsilk[p] ?? 0);
    }
    expect(itemValue('barkcloth')).toBeLessThan(itemValue('cotton'));
    expect(itemValue('moonsilk')).toBeGreaterThan(itemValue('wool'));
    expect(itemValue('aethercloth')).toBeGreaterThan(itemValue('moonsilk'));
    expect(FACTIONS_BY_KEY.guild.stock!.some(([d]) => d === 'aethercloth')).toBe(true);
  });

  it('頼みごとのお礼で珍しい布をまとめてもらえる', () => {
    expect(REQUEST_CLOTH.map((x) => x[0])).toEqual(['moonsilk', 'aethercloth']);
    const w = World.create(140);
    w.pendingEvents.push({ id: 998, kind: 'request', title: '', text: '', accept: '', decline: '', expiresAt: w.tick + 100, faction: 'tsukimi', need: 0, reward: 'aethercloth', rewardCount: 8 });
    resolveChoice(w, 998, true);
    expect(w.countItem('aethercloth')).toBe(8);
    // 頼みごとをたくさん起こすと、ときどき布のお礼が付く
    let cloth = 0;
    for (let s = 0; s < 80; s++) {
      const v = World.create(200 + s);
      fireRandomEvent(v, 'request');
      const p = v.pendingEvents.find((x) => x.kind === 'request');
      if (p?.reward === 'moonsilk' || p?.reward === 'aethercloth') {
        cloth++;
        expect(p.rewardCount).toBeGreaterThan(1);
      }
    }
    expect(cloth).toBeGreaterThan(0);
  });
});

describe('絨毯とソファ', () => {
  it('絨毯は6種類。家具の下に敷けて、家具も絨毯の上に置ける。絨毯同士・壁の下はだめ', () => {
    expect(THING_DEFS.filter((d) => d.layer === 'rug').map((d) => d.key)).toEqual(['rug2x2', 'rug2x3', 'rug3x2', 'rug3x3', 'rug4x4', 'rug5x5']);
    expect(THING_BY_KEY.rug3x3.cost).toEqual({ '@fabric': 45 });
    const w = World.create(141);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 6, hy + 6);
    for (let j = -1; j < 6; j++) for (let i = -1; i < 6; i++) {
      const k = w.idx(x + i, y + j);
      w.map.tiles[k] = w.map.tiles[w.idx(x, y)];
      const m = w.mainAt(k);
      if (m) w.removeThing(m.id);
    }
    w.addThing('table', x, y);
    expect(w.placeProblem('rug3x3', x, y)).toBeNull();
    const rug = w.addThing('rug3x3', x, y, { stuff: 'cotton' });
    expect(w.rugAt(w.idx(x + 2, y + 2))?.id).toBe(rug.id);
    expect(w.mainAt(w.idx(x, y))?.def).toBe('table');
    expect(w.placeProblem('chair', x + 1, y + 1)).toBeNull();
    expect(w.placeProblem('rug2x2', x + 2, y + 2)).toMatch('もう絨毯');
    w.addThing('wall', x + 4, y);
    expect(w.placeProblem('rug2x2', x + 3, y)).toMatch('壁の下');
    // セーブ・ロードで残る
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(w2.rugAt(w.idx(x + 1, y + 1))?.def).toBe('rug3x3');
  });

  it('絨毯で部屋が美しくなり、富は1枚ぶんだけ数える', () => {
    const w = World.create(142);
    const [hx, hy] = w.home();
    const at = rectRoom(w, hx + 8, hy + 8, 3, 3);
    const [x, y] = w.xy(at);
    const before = w.roomStatsAt(at)!;
    w.addThing('rug3x3', x, y, { stuff: 'wool' });
    w.tick += 100;
    const after = w.roomStatsAt(at)!;
    expect(after.beauty).toBeGreaterThan(before.beauty);
    expect(after.wealth - before.wealth).toBeCloseTo(thingValue('rug3x3', 0, 'wool'));
  });

  it('ソファは椅子より座り心地がよく見栄えも高い。テーブルの隣ならゆったりくつろげ、食事で気分が上がる', () => {
    expect(THING_BY_KEY.sofa.seat).toBe(true);
    expect(THING_BY_KEY.sofa.beauty!).toBeGreaterThan(THING_BY_KEY.chair.beauty ?? 0);
    expect(joyOfThing('sofa', true)!.perHour).toBeGreaterThan(SEAT_JOY.perHour);
    expect(joyOfThing('sofa', false)).toBeUndefined();
    const w = World.create(123);
    const c = w.colonists[0];
    const [hx, hy] = w.home();
    const [x, y] = openPair(w, hx + 4, hy + 3);
    w.addThing('table', x, y);
    const so = w.addThing('sofa', x + 1, y, { rot: 1 });
    expect(w.isSeat(so)).toBe(true);
    w.dropItem(hx + 1, hy, 'soup', 3);
    w.resetJobs();
    for (const k of w.colonists) k.needs.food = k === c ? 0.1 : 1;
    for (const k of w.colonists) k.needs.joy = 1;
    for (let t = 0; t < 4000 && c.needs.food < 0.5; t++) w.step();
    expect(c.thoughts.map((t) => t.key)).toContain('comfySeat');
  });
});

import { BUILD_SKILL } from '../src/data/things';
import { RECIPE_SKILL, recipeSkill } from '../src/data/recipes';

describe('必要スキル', () => {
  it('寝床やすぐできる物は0・壁や床は2・高度な設備は9以上。表のキーはどれも実在する', () => {
    for (const k of Object.keys(BUILD_SKILL)) expect(THING_BY_KEY[k], k).toBeDefined();
    for (const k of Object.keys(RECIPE_SKILL)) expect(RECIPE_BY_KEY[k], k).toBeDefined();
    expect(THING_BY_KEY.bed.skill ?? 0).toBe(0);
    expect(THING_BY_KEY.animalspot.skill ?? 0).toBe(0);
    expect(THING_BY_KEY.wall.skill).toBe(2);
    expect(THING_BY_KEY.floor.skill).toBe(2);
    expect(THING_BY_KEY.manaforge.skill!).toBeGreaterThanOrEqual(9);
    expect(recipeSkill(RECIPE_BY_KEY.soup)).toEqual({ skill: 'cooking', level: 0 });
    expect(recipeSkill(RECIPE_BY_KEY.sword)).toEqual({ skill: 'crafting', level: 5 });
    expect(recipeSkill(RECIPE_BY_KEY.pack_sculpt_grand).skill).toBe('art');
    expect(RECIPE_BY_KEY.wedding.skill).toBe(6);
  });

  it('建設スキルが足りない住人は設計図を建てない（材料は運ぶ）', () => {
    const build = (lv: number) => {
      const w = World.create(5);
      for (const c of w.colonists) c.skills.construction.level = lv;
      const c = w.colonists[0];
      let placed = 0;
      for (let x = -2; x <= 2; x++) placed += +w.placeBlueprint('wall', c.x + x, c.y + 3);
      run(w, TICKS_PER_DAY / 2);
      const walls = [...w.things.values()].filter((t) => t.def === 'wall');
      return { placed, done: walls.filter((t) => !t.bp).length, delivered: walls.filter((t) => t.bp && (t.bp.delivered.wood ?? 0) > 0).length };
    };
    const low = build(1);
    expect(low.done).toBe(0);
    expect(low.delivered).toBeGreaterThan(0);
    const ok = build(2);
    expect(ok.done).toBe(ok.placed);
  });

  it('製作スキルが足りない注文は飛ばして、作れる注文を作る。作業を中止すると材料を降ろして注文を止める', () => {
    const w = World.create(91);
    const c = w.colonists[0];
    openGround(w, c, 12);
    w.items.clear();
    for (const o of w.colonists) {
      o.needs.food = o.needs.rest = o.needs.joy = 1;
      for (const k of Object.keys(o.priorities)) o.priorities[k as keyof typeof o.priorities] = 0;
    }
    w.colonists = [c];
    c.priorities.crafting = 1;
    c.priorities.hauling = 1;
    c.skills.crafting.level = 3;
    const bench = w.addThing('craftbench', c.x + 2, c.y + 2);
    w.dropItem(c.x - 2, c.y, 'wood', 200);
    const sword = addBill(w, 'sword', 'count', 1); // Lv5
    const club = addBill(w, 'club', 'count', 1); // Lv0
    run(w, TICKS_PER_HOUR * 6);
    const made = (k: string) => [...w.items.values(), ...(c.inv ?? [])].filter((s) => s.def === k).length;
    expect(made('club')).toBe(1);
    expect(made('sword')).toBe(0);
    expect(w.bills).toContain(sword);
    expect(w.bills).not.toContain(club);
    // 上達すると作る。途中で中止
    c.skills.crafting.level = 5;
    for (let t = 0; t < TICKS_PER_HOUR * 3 && !(bench.craft && Object.values(bench.craft.delivered).some((n) => n > 0)); t++) w.step();
    expect(bench.craft?.recipe).toBe('sword');
    const before = w.countItem('wood');
    const inBench = Object.values(bench.craft!.delivered).reduce((s, n) => s + n, 0);
    w.cancelCraft(bench);
    expect(bench.craft).toBeUndefined();
    expect(sword.paused).toBe(true);
    expect(w.countItem('wood')).toBe(before + inBench);
    run(w, TICKS_PER_HOUR);
    expect(bench.craft).toBeUndefined();
    expect(c.job?.kind).not.toBe('cook');
  });
});

describe('エーテル網（魔力炉・魔導線）', () => {
  /** 更地の上で、住人・出来事なし */
  const flat = (seed: number, keepOne = false) => {
    const w = World.create(seed);
    w.colonists.length = keepOne ? 1 : 0;
    w.nextThreatAt = w.nextEventAt = Infinity;
    const [hx, hy] = w.home();
    for (let y = hy - 12; y <= hy + 12; y++) for (let x = hx - 12; x <= hx + 12; x++) {
      if (!w.inBounds(x, y)) continue;
      w.map.set(x, y, TERRAIN_BY_KEY.grass.id);
      const i = w.idx(x, y);
      const m = w.mainAt(i);
      if (m) w.removeThing(m.id);
      w.items.delete(i);
    }
    w.structureVersion++;
    return { w, hx, hy };
  };

  it('魔導線でつないだ網から5マス以内の設備にだけエーテルが届く', () => {
    const { w, hx, hy } = flat(901);
    const re = w.addThing('manareactor', hx - 8, hy, { fuel: 200 });
    for (let x = hx - 7; x <= hx; x++) w.addThing('conduit', x, hy);
    const near = w.addThing('lamp', hx + 5, hy); // 網の端から5マス
    const far = w.addThing('lamp', hx + 6, hy + 1); // 6マス以上
    run(w, 120);
    expect(w.aether.nets).toHaveLength(1);
    expect(w.aether.powered.has(near.id)).toBe(true);
    expect(w.aether.powered.has(far.id)).toBe(false);
    expect(w.aether.netOf.has(far.id)).toBe(false);
    // 魔導線を1本抜くと網が切れて、炉から遠い設備には届かない
    w.removeThing(w.conduitAt(w.idx(hx - 3, hy))!.id);
    run(w, 120);
    expect(w.aether.nets).toHaveLength(2);
    expect(w.aether.powered.has(near.id)).toBe(false);
    expect(re.fuel).toBeLessThanOrEqual(200);
  });

  it('供給が足りないと後から置いた設備から止まり、燃料は負荷に比例して減る', () => {
    const { w, hx, hy } = flat(902);
    const re = w.addThing('manareactor', hx, hy, { fuel: 200 });
    const a = w.addThing('growth', hx + 2, hy); // 200Et
    const b = w.addThing('growth', hx - 2, hy); // 200Et
    const c = w.addThing('growth', hx, hy + 2); // 200Et → 合計600 > 500
    run(w, 120);
    expect(w.aether.powered.has(a.id)).toBe(true);
    expect(w.aether.powered.has(b.id)).toBe(true);
    expect(w.aether.powered.has(c.id)).toBe(false);
    const net = w.aether.net(w.aether.netAt[w.idx(re.x, re.y)])!;
    expect(net.supply).toBe(500);
    expect(net.load).toBe(400);
    expect(net.demand).toBe(600);
    const f0 = re.fuel!;
    run(w, TICKS_PER_DAY);
    // 全力で1日50個 → 400/500 で約40個
    expect(f0 - re.fuel!).toBeGreaterThan(38);
    expect(f0 - re.fuel!).toBeLessThan(42);
    // 燃料が切れると全部止まる
    re.fuel = 0;
    run(w, 120);
    expect(w.aether.powered.size).toBe(0);
    expect(w.activeMagic.growth).toHaveLength(0);
  });

  it('魔導線は壁や家具の下にも置け、解体では壁が先・魔導線解体は魔導線だけ・床は「床を剥がす」だけ', () => {
    const { w, hx, hy } = flat(903, true);
    const c = w.colonists[0];
    c.x = c.fromX = hx + 6; c.y = c.fromY = hy + 6;
    w.research.done.push('manastone');
    const wall = w.addThing('wall', hx, hy);
    expect(w.canPlace('conduit', hx, hy)).toBe(true);
    const cd = w.addThing('conduit', hx, hy);
    expect(w.canPlace('conduit', hx, hy)).toBe(false);
    // ふつうの解体は壁から
    expect(w.designate('deconstruct', hx, hy)).toBe(true);
    w.deconstruct(wall);
    expect(w.things.has(cd.id)).toBe(true);
    expect(w.designations.has(w.idx(hx, hy))).toBe(false);
    // 壁がなくなれば魔導線が解体される
    expect(w.designate('deconstruct', hx, hy)).toBe(true);
    w.cancelAt(hx, hy);
    // 床だけのマスはふつうの解体では指定できない
    const fl = w.addThing('floor', hx + 1, hy);
    expect(w.designate('deconstruct', hx + 1, hy)).toBe(false);
    expect(w.designate('deconduit', hx + 1, hy)).toBe(false);
    expect(w.designate('unfloor', hx + 1, hy)).toBe(true);
    // 魔導線解体は壁があっても魔導線だけ
    const wall2 = w.addThing('wall', hx, hy);
    expect(w.designate('deconduit', hx, hy)).toBe(true);
    for (const k of Object.keys(c.priorities) as (keyof typeof c.priorities)[]) c.priorities[k] = 0;
    c.priorities.construct = 1;
    c.schedule = c.schedule.map(() => 'work');
    c.needs.joy = c.needs.rest = c.needs.food = 1;
    run(w, 2000);
    expect(w.things.has(cd.id)).toBe(false);
    expect(w.things.has(wall2.id)).toBe(true);
    expect(w.things.has(fl.id)).toBe(false);
  });

  it('液化マナは魔石1→20・マナベリー10→2で精製でき（魔石学）、魔力の泉から湧く', () => {
    const a = RECIPE_BY_KEY.liquidmana, b = RECIPE_BY_KEY.liquidmana_berry;
    expect(a.ingredients).toEqual({ manastone: 1 });
    expect(a.count).toBe(20);
    expect(b.ingredients).toEqual({ manaberry: 10 });
    expect(b.count).toBe(2);
    expect(b.product).toBe('liquidmana');
    expect(a.research).toBe('manastone');
    expect(b.research).toBe('manastone');
    expect(ITEM_BY_KEY.liquidmana.stackMax).toBe(750);
    for (const k of ['manareactor', 'conduit']) expect(THING_BY_KEY[k].research).toBe('manastone');
    expect(THING_BY_KEY.conduit.cost).toEqual({ iron: 1 });
    expect(Object.keys(THING_BY_KEY.manareactor.cost!).sort()).toEqual(['iron', 'manastone']);
    // 魔石を燃料にする設備はもうない
    for (const t of Object.values(THING_BY_KEY)) expect(t.magic?.fuel === 'manastone').toBe(false);
  });

  it('液化マナに火がつくと爆発して、山がなくなり周りが傷つく', () => {
    const w = World.create(904);
    const c = w.colonists[0];
    const [x, y] = w.findWalkableNear(c.x + 1, c.y);
    w.dropItem(x, y, 'liquidmana', 300);
    const i = [...w.items.entries()].find(([, s]) => s.def === 'liquidmana')![0];
    const [ix, iy] = w.xy(i);
    c.x = c.fromX = ix + 1; c.y = c.fromY = iy;
    const hp = hpPct(c.health);
    expect(ignite(w, i)).toBe(true);
    tickFires(w);
    expect(w.items.get(i)?.def).not.toBe('liquidmana');
    expect(hpPct(c.health)).toBeLessThan(hp);
    expect(w.effects.some((e) => e.kind === 'explosion')).toBe(true);
  });

  it('古いセーブ（v50）の魔法設備の魔石の残りは捨て、セーブ→ロードしても網は同じに動く', () => {
    const w = World.create(905);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 4, hy + 4);
    const lamp = w.addThing('lamp', x, y, { fuel: 7 });
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 50;
    const b = World.deserialize(d);
    expect(b.things.get(lamp.id)!.fuel).toBeUndefined();
    // 網込みでセーブ→ロードしても同じように進む
    powerNear(w, lamp);
    const c = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    run(w, 3000);
    run(c, 3000);
    const strip = (v: World) => ({ ...v.serialize(), savedAt: 0 });
    expect(strip(c)).toEqual(strip(w));
  });
});

describe('魔工学（魔工学台・魔法回路・マナウィーブ・安定魔力炉）', () => {
  it('研究「魔工学」（魔力の泉の後・2400）で魔工学台と魔法回路・マナウィーブ、「効率的な魔力炉」で安定魔力炉', () => {
    expect(RES.magitech.requires).toEqual(['manawell']);
    expect(RES.magitech.cost).toBe(2400);
    expect(RES.effreactor.requires).toContain('magitech');
    expect(THING_BY_KEY.magitechbench.research).toBe('magitech');
    expect(THING_BY_KEY.magitechbench.workbench).toBe('magitech');
    const mc = RECIPE_BY_KEY.magiccircuit;
    expect(mc.ingredients).toEqual({ iron: 10, manastone: 1 });
    expect(mc.bench).toBe('magitech');
    expect(mc.research).toBe('magitech');
    const mw = RECIPE_BY_KEY.manaweave;
    expect(mw.bench).toBe('magitech');
    expect(mw.ingredients.liquidmana).toBeGreaterThan(0);
    const st = THING_BY_KEY.stablereactor;
    expect(st.research).toBe('effreactor');
    expect(st.size).toEqual([2, 2]);
    expect(st.fixed).toBe(true);
    expect(st.reactor!.output).toBe(2400);
    expect(Object.keys(st.cost!).sort()).toEqual(['iron', 'magiccircuit', 'manastone']);
    // 燃費（1Etあたりの燃料）が低出力魔力炉より良い
    const lo = THING_BY_KEY.manareactor.reactor!;
    expect(st.reactor!.perDay / st.reactor!.output).toBeLessThan(lo.perDay / lo.output);
    // マナウィーブはふつうの布より丈夫で美しい
    for (const k of ['cotton', 'wool', 'barkcloth']) {
      expect(STUFF_BY_KEY.manaweave.hp).toBeGreaterThan(STUFF_BY_KEY[k].hp);
      expect(STUFF_BY_KEY.manaweave.beauty).toBeGreaterThan(STUFF_BY_KEY[k].beauty);
    }
    expect(inStuffGroup('@cloth', 'manaweave')).toBe(true);
  });

  it('魔工学台で魔法回路とマナウィーブを作る（マナウィーブには材料の素材が付かない）', () => {
    const w = World.create(911);
    w.research.done.push('manastone', 'manawell', 'magitech');
    w.nextThreatAt = w.nextEventAt = Infinity;
    for (const c of w.colonists) {
      c.priorities.crafting = 1;
      c.skills.crafting.level = 10;
    }
    const [x, y] = fertileNear(w, 1)[0];
    const b = w.addThing('magitechbench', x, y);
    expect(b.def).toBe('magitechbench');
    addBill(w, 'magiccircuit', 'count', 1);
    addBill(w, 'manaweave', 'count', 1);
    const c = w.colonists[0];
    w.dropItem(c.x, c.y, 'iron', 20);
    w.dropItem(c.x, c.y + 1, 'manastone', 2);
    w.dropItem(c.x + 1, c.y, 'cotton', 20);
    w.dropItem(c.x + 1, c.y + 1, 'liquidmana', 60);
    run(w, TICKS_PER_DAY);
    expect(w.countItem('magiccircuit')).toBe(1);
    expect(w.countItem('manaweave')).toBe(10);
    const s = [...w.items.values()].find((x) => x.def === 'manaweave');
    expect(s?.keep?.stuff).toBeUndefined();
  });

  it('安定魔力炉は2400Etを供給し、再設置（撤去）できない', () => {
    const w = World.create(912);
    const [hx, hy] = w.home();
    const [x, y] = [hx + 5, hy + 5];
    for (let dy = -1; dy <= 3; dy++) for (let dx = -1; dx <= 3; dx++) {
      w.map.set(x + dx, y + dy, TERRAIN_BY_KEY.grass.id);
      const m = w.mainAt(w.idx(x + dx, y + dy));
      if (m) w.removeThing(m.id);
    }
    const re = w.addThing('stablereactor', x, y, { fuel: 600 });
    expect(w.canReinstall(re)).toBe(false);
    const g = w.addThing('growth', x + 3, y + 3);
    run(w, 120);
    const net = w.aether.net(w.aether.netAt[w.idx(x + 1, y + 1)])!;
    expect(net.supply).toBe(2400);
    expect(w.aether.powered.has(g.id)).toBe(true);
  });
});

describe('調整（泉のまとめ出し・季節の日の長さ・敵への対応・立ち位置・照準）', () => {
  it('魔力の泉は置いてから1日ごとにまとめて液化マナを出す', () => {
    const w = World.create(71);
    const [hx, hy] = w.home();
    const [x, y] = w.findWalkableNear(hx + 3, hy + 3);
    const well = w.addThing('manawell', x, y);
    const before = w.countItem('liquidmana');
    run(w, TICKS_PER_DAY - 200);
    expect(w.countItem('liquidmana')).toBe(before); // まだ出ない
    expect(well.acc!).toBeGreaterThan(15);
    run(w, 400);
    expect(w.countItem('liquidmana') - before).toBeGreaterThanOrEqual(19); // 1日ぶんまとめて
    expect(well.acc!).toBeLessThan(1);
  });

  it('夏は日が長く、冬は短い（明るさはなめらかに変わる）', () => {
    const summer = 0.375, winter = 0.875;
    expect(darkness(5.5 / 24, summer)).toBeLessThan(0.5); // 夏の朝5時半はもう明るい
    expect(darkness(5.5 / 24, winter)).toBe(1); // 冬はまだ真っ暗
    expect(darkness(17.5 / 24, winter)).toBeGreaterThan(0.5); // 冬の夕方は早く暗い
    expect(darkness(17.5 / 24, summer)).toBe(0);
    const d1 = darkness(18 / 24), d2 = darkness(18.1 / 24);
    expect(d2 - d1).toBeLessThan(0.1);
    expect(darkness(0.5)).toBe(0);
    expect(darkness(0)).toBe(1);
  });

  it('攻撃の前に照準時間（攻撃の間隔の1/3）がかかる', () => {
    const w = World.create(72);
    const u: { aim?: Aim } = {};
    const t = { id: 999, x: 1, y: 1 };
    let n = 0;
    while (!aimed(w, u, t, 90)) (w.tick++, n++);
    expect(n).toBe(30);
    // 相手が変わればやり直し
    expect(aimed(w, u, { ...t, id: 998 }, 90)).toBe(false);
  });

  it('クールダウン1.2倍・命中率0.7倍', () => {
    const w = World.create(73);
    const c = w.colonists[0];
    c.traits = [];
    c.gear.weapon = { def: 'sword', q: 0 } as any;
    const s = statsOf(c);
    expect(s.cooldown).toBe(Math.round(70 * COMBAT_CD_MULT));
    expect(s.accuracy).toBeLessThan(0.87 * 0.75 * 1.0);
  });

  it('敵への対応: 逃走（初期値）は隠れ、戦闘は体力が減っても戦い、無関心は攻撃されるまで仕事を続ける', () => {
    const w = World.create(74);
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    const [c1, c2, c3] = w.colonists;
    for (const c of w.colonists) c.job = null;
    // 3人のそばに敵を置く
    e.x = e.fromX = c1.x + 5;
    e.y = e.fromY = c1.y;
    c2.hostile = 'fight';
    c3.hostile = 'ignore';
    c2.needs.hp = 20; // 体力が少なくても戦う
    for (let i = 0; i < 31; i++) w.step();
    expect(c1.hostile ?? 'flee').toBe('flee');
    expect(c1.job?.kind).toBe('flee');
    expect(c2.job?.kind).toBe('fight');
    expect(c3.job?.kind).not.toBe('fight');
    expect(c3.job?.kind).not.toBe('flee');
    // 攻撃されると無関心でも反撃する
    c3.hitBy = e.id;
    c3.hitAt = w.tick;
    c3.job = null;
    for (let i = 0; i < 31; i++) w.step();
    expect(c3.job?.kind).toBe('fight');
  });

  it('同じマスへの移動命令は近くの空きマスに止まる・重なって止まったポーンはずれる', () => {
    const w = World.create(75);
    const [a, b] = w.colonists;
    setDrafted(a, w, true);
    setDrafted(b, w, true);
    const [tx, ty] = w.findWalkableNear(a.x + 3, a.y);
    expect(orderMove(a, w, tx, ty)).toBe(true);
    expect(orderMove(b, w, tx, ty)).toBe(true);
    run(w, 600);
    expect(a.x === b.x && a.y === b.y).toBe(false);
    expect(Math.max(Math.abs(b.x - tx), Math.abs(b.y - ty))).toBeLessThanOrEqual(1);
    // 倒れたポーンも重ならない
    const c = w.colonists[2];
    setDrafted(c, w, false);
    woundDown(w, c);
    c.x = c.fromX = a.x;
    c.y = c.fromY = a.y;
    c.path = [];
    run(w, 60);
    expect(c.x === a.x && c.y === a.y).toBe(false);
  });
});

import { tickStarve, wakeNear, STARVE_DAYS } from '../src/sim/outsider';
describe('よそ者の満腹・睡眠', () => {
  const quiet = (seed: number) => {
    const w = World.create(seed);
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    return w;
  };
  it('行商人は滞在中に拠点のまわりをうろうろし、夜は眠り、おなかがすくと持ち歩く食料を食べる', () => {
    const w = quiet(31);
    const v = spawnTrader(w, 'guild')!;
    run(w, TICKS_PER_DAY * 0.3);
    expect(v.state).toBe('stay');
    const seen = new Set<number>();
    for (let k = 0; k < 40; k++) {
      run(w, 150);
      seen.add(w.idx(v.x, v.y));
    }
    expect(seen.size).toBeGreaterThan(3); // 立ち止まったままではない
    // 夜になって眠気があれば眠る
    v.rest = 0.5;
    while (toCalendar(w.tick).hour !== 23) w.step();
    run(w, 120);
    expect(v.asleep).toBe(true);
    // 取引の相手が来たら起きる
    sendNegotiator(w, v, w.colonists[0]);
    run(w, 2);
    expect(v.asleep).toBe(false);
    releaseJob(w.colonists[0], w);
    endTrade(v);
    // おなかがすいたら食べる
    v.asleep = false;
    v.rest = 1;
    v.food = 0.1;
    const food = v.inv!.find((s) => s.pinned)!.count;
    run(w, 200);
    expect(v.food).toBeGreaterThan(0.3);
    expect(v.inv!.find((s) => s.pinned)?.count ?? 0).toBe(food - 1);
  });
  it('襲撃者は眠気が尽きるとその場で眠り込み、攻撃や近くの爆発で目を覚ます', () => {
    const w = quiet(32);
    spawnRaid(w, 'bandits', 2);
    const [e, f] = w.enemies;
    e.rest = f.rest = 0;
    run(w, 30);
    expect(e.asleep && f.asleep).toBe(true);
    const [x, y] = [e.x, e.y];
    run(w, 300);
    expect([e.x, e.y]).toEqual([x, y]); // 眠っている間は動かない
    w.hurtEnemy(e, 1, 'bruise');
    expect(e.asleep).toBe(false);
    wakeNear(w, f.x, f.y, 1);
    expect(f.asleep).toBe(false);
  });
  it('人型の敵はおなかがすくと持っているパンを食べる', () => {
    const w = quiet(33);
    spawnRaid(w, 'bandits', 1);
    const e = w.enemies[0];
    const n = e.inv!.find((s) => s.def === 'bread')!.count;
    e.food = 0.05;
    run(w, 200);
    expect(e.food).toBeGreaterThan(0.3);
    expect(e.inv!.find((s) => s.def === 'bread')?.count ?? 0).toBe(n - 1);
  });
  it('おなかをすかせた牙狼は近くの動物の死体を食べる', () => {
    const w = quiet(34);
    spawnRaid(w, 'monsters', 3);
    const e = w.enemies.find((x) => x.def === 'wolf')!;
    e.food = 0.1;
    // 住人から離れた歩ける場所に死体
    let tile = -1;
    for (let d = 2; d < 6 && tile < 0; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      const x = e.x + dx, y = e.y + dy;
      if (tile < 0 && w.inBounds(x, y) && w.walkable(w.idx(x, y)) && !w.items.has(w.idx(x, y))) tile = w.idx(x, y);
    }
    w.dropCorpse(...w.xy(tile), 'corpse_piyo');
    const at = [...w.items].find(([, s]) => s.def === 'corpse_piyo')![0];
    run(w, 1200);
    expect(w.items.get(at)?.def).not.toBe('corpse_piyo');
    expect(e.food).toBeGreaterThan(0.9);
  });
  it('満腹0が続くとよそ者は力尽きる', () => {
    const u = { food: 0, starve: 0 };
    for (let k = 0; k < STARVE_DAYS * TICKS_PER_DAY - 10; k++) expect(tickStarve(u)).toBe(false);
    for (let k = 0; k < 20; k++) tickStarve(u);
    expect(u.starve).toBeGreaterThanOrEqual(STARVE_DAYS);
    const w = quiet(35);
    const v = spawnTrader(w, 'guild')!;
    v.inv = [];
    v.food = 0;
    v.starve = STARVE_DAYS - 0.001;
    run(w, 100);
    expect(v.gone).toBe(true);
    expect([...w.items.values()].some((s) => s.def === 'corpse_human')).toBe(true);
  });
  it('野生の動物は夜に眠る', () => {
    const w = quiet(36);
    const herd = spawnHerd(w);
    expect(herd.length).toBeGreaterThan(0);
    while (toCalendar(w.tick).hour !== 23) w.step();
    for (const a of herd) a.rest = 0.5;
    run(w, 200);
    expect(herd.filter((a) => !a.gone).some((a) => a.asleep)).toBe(true);
  });
  it('v52 のセーブの捕虜の満腹 pfood は food に移る', () => {
    const w = quiet(37);
    spawnRaid(w, 'bandits', 1);
    const d = JSON.parse(JSON.stringify(w.serialize()));
    d.version = 52;
    d.enemies[0].pfood = 0.42;
    delete d.enemies[0].food;
    const b = World.deserialize(d);
    expect(b.enemies[0].food).toBe(0.42);
  });
});

describe('動物の飢え', () => {
  it('家畜も満腹0が続くと飢え死にする', () => {
    const w = World.create(41);
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    const a = spawnHerd(w)[0];
    tameAnimal(w, a);
    a.food = 0;
    a.starve = STARVE_DAYS - 0.002;
    run(w, 200);
    expect(a.gone).toBe(true);
    expect([...w.items.values()].some((s) => s.def === `corpse_${a.def}`)).toBe(true);
  });
  it('野生の動物は飢えはじめるとマップを去る（手なずけの指定中でも）', () => {
    const w = World.create(42);
    w.nextThreatAt = Infinity;
    w.nextEventAt = Infinity;
    const a = spawnHerd(w)[0];
    a.leaveAt = Infinity;
    a.food = 0;
    a.starve = 0.5;
    a.tameWanted = true; // 手なずけの指定中でも去る
    a.tameRetryAt = Infinity; // （手なずけを試させない）
    run(w, 30);
    expect(a.leaveAt).toBeLessThanOrEqual(w.tick);
    run(w, TICKS_PER_DAY * 0.5);
    expect(a.gone).toBe(true);
    expect([...w.items.values()].some((s) => s.def === `corpse_${a.def}`)).toBe(false); // 死なずに去った
  });
});

import { MAP_SIZES, wildScaleFor } from '../src/data/mapSizes';
import { wildTargetToday } from '../src/sim/animals';

describe('マップの広さ', () => {
  it('新規ゲームで広さを選べる（正方形・住人はまん中）', () => {
    expect(MAP_SIZES.map((m) => m.size)).toEqual([125, 200, 250, 325, 400]);
    const w = World.create(7, 'temperate', 250);
    expect([w.width, w.height]).toEqual([250, 250]);
    for (const c of w.colonists) expect(Math.hypot(c.x - 125, c.y - 125)).toBeLessThan(15);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect([b.width, b.height]).toEqual([250, 250]);
    expect(b.map.tiles).toEqual(w.map.tiles);
  });

  it('100×100 のマップは今までと同じ地形', () => {
    // 開始地点の平地の広さは半径15マスで、100×100 では以前の「幅の3割」と同じ
    const m = generateMap(42);
    const ground = (x: number, y: number) => m.passable(x, y);
    let open = 0;
    for (let y = 45; y < 55; y++) for (let x = 45; x < 55; x++) if (ground(x, y)) open++;
    expect(open).toBeGreaterThan(80);
  });

  it('広いマップほど野生の動物が多い（密度は広いほど薄く: 極小×0.5〜極大×0.25）', () => {
    const small = World.create(3, 'temperate');
    const big = World.create(3, 'temperate', 250);
    expect(big.areaScale).toBeCloseTo(6.25);
    const avg = (w: World) => {
      let s = 0;
      for (let k = 0; k < 40; k++) s += wildTargetToday(w);
      return s / 40;
    };
    // 標準 250×250: 面積6.25倍 × 密度0.39 ≒ 2.4倍
    const r = avg(big) / avg(small);
    expect(r).toBeGreaterThan(2);
    expect(r).toBeLessThan(3);
    expect(wildScaleFor(125, 125)).toBeCloseTo(1.5625 * 0.5);
    expect(wildScaleFor(400, 400)).toBeCloseTo(16 * 0.25);
  });

  it('地形で分かれた別の陸地へは探さずにあきらめる・遠くへの道は見つかる', () => {
    const w = World.create(5, 'temperate', 200);
    // まん中を水で囲った島を作る
    for (let y = 90; y <= 110; y++) for (let x = 90; x <= 110; x++) {
      const edge = x === 90 || x === 110 || y === 90 || y === 110;
      w.map.set(x, y, edge ? TERRAIN_BY_KEY.water.id : TERRAIN_BY_KEY.grass.id);
    }
    w.terrainVersion++;
    w.structureVersion++;
    const t0 = performance.now();
    expect(w.path(w.idx(100, 100), w.idx(5, 5), false)).toBeNull();
    expect(performance.now() - t0).toBeLessThan(50);
    // 島の外どうしなら、マップの端から端まで歩ける
    let from = -1, to = -1;
    for (let x = 0; x < 200 && from < 0; x++) if (w.walkable(w.idx(x, 20))) from = w.idx(x, 20);
    for (let x = 199; x >= 0 && to < 0; x--) if (w.walkable(w.idx(x, 180))) to = w.idx(x, 180);
    const p = w.path(from, to, false);
    expect(p).not.toBeNull();
    expect(p![p!.length - 1]).toBe(to);
  });
});

import { newColonist } from '../src/sim/world';
describe('種族の体質（ラットル）', () => {
  const pair = () => {
    const w = World.create(7);
    const base = w.colonists[0];
    const ref = newColonist(w, 'くらべ', 'neko', base.x, base.y);
    ref.species = 'none'; // 体質のない基準
    const rat = newColonist(w, 'チュウ', 'nezumi', base.x, base.y);
    for (const c of [ref, rat]) {
      c.traits = [];
      c.skills.crafting = { level: 0, xp: 0 };
      w.colonists.push(c);
    }
    return { w, ref, rat };
  };
  it('運べる量は −25%、製作の経験値は +15%', () => {
    const { w, ref, rat } = pair();
    expect(carryKg(rat)).toBeCloseTo(carryKg(ref) * 0.75, 0);
    gainXp(ref, w, 'crafting', 100);
    gainXp(rat, w, 'crafting', 100);
    expect(rat.skills.crafting.xp).toBeCloseTo(ref.skills.crafting.xp * 1.15, 3);
  });
  it('格闘のダメージは −25%（素手）', () => {
    const { ref, rat } = pair();
    ref.skills.melee = { level: 5, xp: 0 };
    rat.skills.melee = { level: 5, xp: 0 };
    ref.gear.weapon = null;
    rat.gear.weapon = null;
    expect(statsOf(rat).damage).toBeCloseTo(statsOf(ref).damage * 0.75, 3);
  });
  it('受けるダメージは 1.25倍（耐久−20%）', () => {
    const { w, ref, rat } = pair();
    w.hurtColonist(ref, 4, 'cut', 'torso');
    w.hurtColonist(rat, 4, 'cut', 'torso');
    const sum = (c: Colonist) => c.health.injuries.reduce((a, i) => a + i.dmg, 0);
    expect(sum(rat)).toBeCloseTo(sum(ref) * 1.25, 3);
  });
  it('小食: 空腹の進みが −30%', () => {
    const { w, ref, rat } = pair();
    for (const c of [ref, rat]) c.needs.food = 1;
    w.colonists = [ref, rat];
    for (let i = 0; i < 600; i++) w.step();
    expect((1 - rat.needs.food) / (1 - ref.needs.food)).toBeCloseTo(0.7, 1);
  });
});

describe('種族の体質（ほかの種族）', () => {
  it('ドラリア: 体の耐久+50%・やけどは半分。ウサリア: 射撃の命中+10%', () => {
    const w = World.create(8);
    const b = w.colonists[0];
    const ref = newColonist(w, 'くらべ', 'neko', b.x, b.y);
    ref.species = 'none';
    const dr = newColonist(w, 'リュウ', 'ryujin', b.x, b.y);
    w.colonists.push(ref, dr);
    w.hurtColonist(ref, 6, 'cut', 'torso');
    w.hurtColonist(dr, 6, 'cut', 'torso');
    const sum = (c: Colonist) => c.health.injuries.reduce((a, i) => a + i.dmg, 0);
    expect(sum(dr)).toBeCloseTo(sum(ref) * 0.67, 3);
    const d0 = sum(dr);
    w.hurtColonist(dr, 6, 'burn', 'torso');
    expect(sum(dr) - d0).toBeCloseTo(6 * 0.67 * 0.5, 3);
    // ウサリアの射撃
    const us = newColonist(w, 'ウサ', 'usagi', b.x, b.y);
    const u0 = newColonist(w, 'ウサ0', 'usagi', b.x, b.y);
    u0.species = 'none';
    for (const c of [us, u0]) { c.traits = []; c.skills.shooting = { level: 5, xp: 0 }; c.gear.weapon = { def: 'shortbow', q: 2 }; }
    expect(statsOf(us).accuracy).toBeCloseTo(statsOf(u0).accuracy * 1.1, 3);
  });
});

import { qualityBonus } from '../src/sim/human';
import { firstaidEffect, indomitableEffect, ingenuityEffect, spellCooldownTicks } from '../src/data/spells';
import { hasPerk, perkMult } from '../src/sim/magic';
import { handsFree, magicItemTicks } from '../src/sim/colonist';

describe('種族職: 霊長者（ヒューマン）', () => {
  /** ヒューマンの霊長者 Lv lv（そのレベルまでの魔法を覚える） */
  const primate = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'human';
    c.magic = { mana: 0, jobs: [], levels: { r_human: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_human');
    c.magic.mana = maxMana(c.magic);
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    return { w, c };
  };

  it('Lv25 応急手当・Lv35 工夫・Lv50 不屈を覚える。常に効く力はレベルで増える', () => {
    const { c } = primate(901, 50);
    for (const k of ['firstaid', 'ingenuity', 'indomitable']) expect(c.magic!.spells[k]).toBeDefined();
    expect(primate(902, 24).c.magic!.spells.firstaid).toBeUndefined();
    const low = primate(903, 4).c, high = primate(904, 40).c;
    expect(hasPerk(low.magic, 'genericCost')).toBe(true);
    expect(hasPerk(low.magic, 'xpAll')).toBe(false);
    for (const k of ['xpAll', 'scrollSpeed', 'work', 'quality', 'genericProf', 'callingXp'] as const) expect(hasPerk(high.magic, k)).toBe(true);
    expect(qualityBonus(high.magic)).toBe(1);
    // ほかの種族の種族職には効かない
    expect(hasPerk({ mana: 0, jobs: ['r_neko'], levels: { r_neko: { level: 99, xp: 0 } }, spells: {} }, 'work')).toBe(false);
  });

  it('汎用魔法の消費マナ−20%・熟練度の伸び×1.5、巻物を読む速さ×2、作業速度+5%、天職の経験値+25%', () => {
    const { w, c } = primate(905, 40);
    c.magic!.spells.clean = { uses: 0, ready: 0, auto: false };
    c.magic!.mana = 30;
    expect(castSpell(c, w, 'clean')).toBe(true);
    expect(c.magic!.mana).toBeCloseTo(30 - 10 * 0.8);
    expect(c.magic!.spells.clean.uses).toBeCloseTo(1.5);
    c.skills.intellect.level = 0;
    expect(magicItemTicks(c, 'scroll_focus')).toBe(1250);
    const fast = workSpeed(c, null);
    c.magic!.levels.r_human.level = 14;
    expect(fast / workSpeed(c, null)).toBeCloseTo(1.05);
    c.magic!.levels.r_human.level = 40;
    takeJob(c, w, 'mage');
    const rx = c.magic!.levels.r_human.xp;
    addJobXp(c, w, 100);
    expect(c.magic!.levels.mage.xp).toBeCloseTo(125);
    expect(c.magic!.levels.r_human.xp - rx).toBeCloseTo(100);
  });

  it('応急手当: 誰にでも。傷口をふさいで出血を止め、少し治す。自動では出血中の味方に', () => {
    const { w, c } = primate(906, 25);
    const a = w.colonists[1];
    a.x = c.x + 1; a.y = c.y;
    w.hurtColonist(a, 12, 'cut', 'torso');
    expect(bleedRate(a.health)).toBeGreaterThan(0);
    const before = injSum(a.health);
    expect(castSpell(c, w, 'firstaid', { id: a.id, x: a.x, y: a.y })).toBe(true);
    expect(bleedRate(a.health)).toBe(0);
    expect(injSum(a.health)).toBeCloseTo(Math.max(0, before - firstaidEffect(0).amount));
    // けががなければ使えない
    const b = w.colonists[2];
    b.x = c.x; b.y = c.y + 1;
    expect(castSpell(c, w, 'firstaid', { id: b.id, x: b.x, y: b.y })).toBe(false);
    // 敵にもかけられる
    const e = placeFoe(w, c.x + 2, c.y);
    w.hurtEnemy(e, 8, 'cut', 'torso');
    c.magic!.spells.firstaid.ready = 0;
    expect(castSpell(c, w, 'firstaid', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(bleedRate(e.health)).toBe(0);
  });

  it('工夫: オンで最大マナ−20、作る物と建てる物の品質がスキル+3相当', () => {
    const { w, c } = primate(907, 35);
    const max = maxMana(c.magic);
    expect(castSpell(c, w, 'ingenuity')).toBe(true);
    expect(c.magic!.spells.ingenuity.on).toBe(true);
    expect(maxMana(c.magic)).toBeCloseTo(max - ingenuityEffect(0).manaPenalty);
    expect(qualityBonus(c.magic)).toBe(1 + ingenuityEffect(0).quality);
    expect(ingenuityEffect(10)).toEqual({ manaPenalty: 10, quality: 5 });
  });

  it('自動使用は手が空いているとき（仕事なし・おさんぽ・命令モードの待機中）だけ', () => {
    const { w, c } = primate(909, 25);
    c.magic!.spells.firstaid.auto = true;
    const a = w.colonists[1];
    a.x = c.x + 1; a.y = c.y;
    w.hurtColonist(a, 12, 'cut', 'torso');
    const tryAuto = () => {
      delete c.magic!.cast;
      for (let t = 0; t < 60; t++) {
        tickMagic(c, w, { awake: true, canAct: true, support: true, idle: handsFree(c) });
        w.tick++;
      }
      return c.magic!.cast?.key;
    };
    c.job = { kind: 'research', target: 0, stage: 0, work: 0 } as unknown as Colonist['job'];
    expect(handsFree(c)).toBe(false);
    expect(tryAuto()).toBeUndefined();
    c.job = null;
    expect(tryAuto()).toBe('firstaid');
    c.drafted = true;
    c.order = { kind: 'attack', id: 1 };
    expect(tryAuto()).toBeUndefined();
    c.order = null;
    expect(tryAuto()).toBe('firstaid');
  });

  it('不屈: 構えの間、倒れるはずの一撃を一度だけなかったことにして奮起する', () => {
    const { w, c } = primate(908, 50);
    c.magic!.mana = 999;
    expect(castSpell(c, w, 'indomitable')).toBe(true);
    const hp = injSum(c.health);
    w.hurtColonist(c, 500, 'cut', 'torso'); // 致命傷のはず
    expect(w.colonists.includes(c)).toBe(true);
    expect(c.downed).toBe(false);
    expect(injSum(c.health)).toBe(hp);
    expect(c.buffs?.some((b) => b.key === 'rally')).toBe(true);
    expect(c.buffs?.some((b) => b.key === 'indomitable')).toBe(false);
    const dmg = statsOfUnit(c).damage;
    c.buffs = c.buffs!.filter((b) => b.key !== 'rally');
    expect(dmg / statsOfUnit(c).damage).toBeCloseTo(1 + indomitableEffect(0).up);
    // 2度目は耐えない
    w.hurtColonist(c, 500, 'cut', 'torso');
    expect(w.colonists.includes(c)).toBe(false);
    expect(spellCooldownTicks('indomitable', 0)).toBe(3 * TICKS_PER_DAY);
  });
});

import { haggle, traderPresent } from '../src/sim/visitors';
import { catpawEffect, fukuEffect, senkyakuEffect } from '../src/data/spells';
import { fukuQuality, fukuWeight, nineLivesReady } from '../src/sim/miao';
import { bindTradeInsp, endTradeInsp, inspChoices, inspCraft, inspDayChance, inspire, inspTrade, tickInspiration } from '../src/sim/inspiration';
import { INSP_TRADE, INSP_WORK, INSP_LEARN } from '../src/data/inspirations';
import { PERK } from '../src/data/jobs';
import { qualitySkillBonus, gainXp as gainXp2 } from '../src/sim/colonist';
import { WANDERER_ALONE_WEIGHT } from '../src/sim/events';

describe('種族職: 招き猫人（ミャオ）とひらめき', () => {
  /** ミャオの招き猫人 Lv lv */
  const miao = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'neko';
    c.magic = { mana: 0, jobs: [], levels: { r_neko: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_neko');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    return { w, c };
  };

  it('Lv15 猫の手・Lv25 手招き・Lv35 福招き・Lv50 千客万来。常に効く力', () => {
    const { c } = miao(1001, 50);
    for (const k of ['catpaw', 'beckon', 'fukumaneki', 'senkyaku']) expect(c.magic!.spells[k]).toBeDefined();
    expect(miao(1002, 14).c.magic!.spells.catpaw).toBeUndefined();
    for (const k of ['tradePrice', 'traderCome', 'shortSleep', 'inspire', 'nineLives'] as const) expect(hasPerk(c.magic, k)).toBe(true);
    expect(perkMult(c.magic, 'shortSleep')).toBeCloseTo(PERK.shortSleep);
    expect(hasPerk(miao(1003, 9).c.magic, 'traderCome')).toBe(false);
  });

  it('商売上手: 交渉役なら値段が良くなる。千客を招く: 行商人の出来事が起きやすい', () => {
    const { w, c } = miao(1004, 10);
    const v = spawnTrader(w, 'guild')!;
    v.negotiator = c.id;
    const h = haggle(w, v);
    const m = c.magic;
    c.magic = undefined;
    expect(h - haggle(w, v)).toBeCloseTo(PERK.tradePrice);
    const ev = EVENTS.find((e) => e.key === 'trader')!;
    w.visitors = [];
    const base = ev.weight(w);
    c.magic = m;
    expect(ev.weight(w) / base).toBeCloseTo(PERK.traderCome);
  });

  it('九つの命: 致命傷を一度まぬがれてダウン。60日は戻らない', () => {
    const { w, c } = miao(1005, 40);
    expect(nineLivesReady(c, w.tick)).toBe(true);
    w.hurtColonist(c, 500, 'cut', 'torso');
    expect(w.colonists.includes(c)).toBe(true);
    expect(c.downed).toBe(true);
    expect(c.magic!.nineUntil).toBe(w.tick + 60 * TICKS_PER_DAY);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.colonists[0].magic!.nineUntil).toBe(c.magic!.nineUntil);
    w.hurtColonist(c, 500, 'cut', 'torso');
    expect(w.colonists.includes(c)).toBe(false);
  });

  it('猫の手: 住人だけ。作業速度が上がる。自動は射程内で仕事中の住人に', () => {
    const { w, c } = miao(1006, 15);
    const a = w.colonists[1];
    a.x = c.x + 1; a.y = c.y;
    const before = workSpeed(a, null);
    expect(castSpell(c, w, 'catpaw', { id: a.id, x: a.x, y: a.y })).toBe(true);
    expect(workSpeed(a, null) / before).toBeCloseTo(1 + catpawEffect(0).work);
    const e = placeFoe(w, c.x + 2, c.y);
    c.magic!.spells.catpaw.ready = 0;
    expect(castSpell(c, w, 'catpaw', { id: e.id, x: e.x, y: e.y })).toBe(false);
    // 自動
    const b = w.colonists[2];
    b.x = c.x; b.y = c.y + 1;
    b.job = { kind: 'research', target: 0, stage: 0, work: 0 } as unknown as Colonist['job'];
    c.magic!.spells.catpaw.auto = true;
    for (let t = 0; t < 60; t++) {
      tickMagic(c, w, { awake: true, canAct: true, support: true, idle: true });
      w.tick++;
    }
    expect(c.magic!.cast?.key).toBe('catpaw');
    expect(c.magic!.cast?.id).toBe(b.id);
  });

  it('手招き: 行商人が来る（来ているときは使えない）。千客万来: 大きな商隊', () => {
    const { w, c } = miao(1007, 50);
    w.visitors = [];
    expect(castSpell(c, w, 'beckon')).toBe(true);
    expect(traderPresent(w)).toBeDefined();
    c.magic!.spells.senkyaku.ready = 0;
    expect(cannotCast(c, w, 'senkyaku')).toBe('行商人が来ている');
    w.visitors = [];
    w.animals = [];
    expect(castSpell(c, w, 'senkyaku')).toBe(true);
    const v = traderPresent(w)!;
    expect(traderSilver(w, v)).toBeGreaterThanOrEqual(300 * senkyakuEffect(0).mult);
    expect(w.visitors.filter((x) => x.id === v.id || x.leaderId === v.id).length).toBeGreaterThanOrEqual(4);
    expect(spellCooldownTicks('beckon', 0)).toBe(10 * TICKS_PER_DAY);
  });

  it('福招き: 良い出来事の重みが上がり悪い出来事が下がる。品質が上がる。セーブに残る', () => {
    const { w, c } = miao(1008, 35);
    expect(fukuWeight(w, 'good')).toBe(1);
    expect(castSpell(c, w, 'fukumaneki')).toBe(true);
    const e = fukuEffect(0);
    expect(fukuWeight(w, 'good')).toBeCloseTo(e.good);
    expect(fukuWeight(w, 'bad')).toBeCloseTo(e.bad);
    expect(fukuWeight(w, undefined)).toBe(1);
    expect(fukuQuality(w)).toBe(e.quality);
    expect(qualitySkillBonus(w.colonists[1], w, false)).toBe(e.quality);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.fuku).toEqual(w.fuku);
    w.tick += Math.round(e.days * TICKS_PER_DAY) + 1;
    expect(fukuQuality(w)).toBe(0);
  });

  it('ひらめき: 気分が高いほど起きやすい。招き猫人は倍・招福のひらめきもある', () => {
    const { w, c } = miao(1009, 30);
    const o = w.colonists[1];
    o.magic = undefined;
    o.needs.mood = 0.6;
    expect(inspDayChance(o)).toBe(0);
    o.needs.mood = 1;
    c.needs.mood = 1;
    expect(inspDayChance(c) / inspDayChance(o)).toBeCloseTo(PERK.inspire);
    expect(inspChoices(o)).not.toContain('luck');
    expect(inspChoices(c)).toContain('luck');
    // 気分100%で100日すごせばおおむね起きる（乱数はハッシュ）
    let got = 0;
    for (let h = 1; h <= 2400 && !got; h++) {
      w.tick = h * TICKS_PER_HOUR - o.id;
      tickInspiration(o, w);
      if (o.insp) got = h;
    }
    expect(got).toBeGreaterThan(0);
    expect(inspChoices(o)).toContain(o.insp!.key);
  });

  it('ひらめきの効き目: 作業・学び・創作（使うと消える）・交渉（その行商人だけ）・招福', () => {
    const { w, c } = miao(1010, 1);
    const a = w.colonists[1];
    const ws = workSpeed(a, null);
    inspire(a, w, 'work');
    expect(workSpeed(a, null) / ws).toBeCloseTo(INSP_WORK);
    inspire(a, w, 'learn'); // 上書き（同時に1つ）
    expect(workSpeed(a, null)).toBeCloseTo(ws);
    a.skills.cooking.level = 3;
    a.skills.cooking.xp = 0;
    gainXp2(a, w, 'cooking', 10);
    const x1 = a.skills.cooking.xp;
    delete a.insp;
    a.skills.cooking.xp = 0;
    gainXp2(a, w, 'cooking', 10);
    expect(x1 / a.skills.cooking.xp).toBeCloseTo(INSP_LEARN);
    inspire(a, w, 'craft');
    expect(inspCraft(a, false)).toBe(6);
    expect(qualitySkillBonus(a, w, true)).toBe(6);
    expect(a.insp).toBeUndefined();
    // 交渉: 最初に取引した行商人だけ。帰ると消える
    inspire(c, w, 'trade');
    const v = spawnTrader(w, 'guild')!;
    v.negotiator = c.id;
    expect(inspTrade(c, v.id)).toBe(INSP_TRADE);
    bindTradeInsp(c, v.id);
    expect(inspTrade(c, v.id + 999)).toBe(0);
    endTradeInsp(w, v.id);
    expect(c.insp).toBeUndefined();
    // 招福: 次の行商人が大きな商隊になって消える
    w.visitors = [];
    w.animals = [];
    inspire(c, w, 'luck');
    const L = spawnTrader(w, 'guild')!;
    expect(c.insp).toBeUndefined();
    expect(traderSilver(w, L)).toBeGreaterThanOrEqual(600);
    // セーブに残る
    inspire(a, w, 'fight');
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.colonists.find((x) => x.id === a.id)!.insp).toEqual(a.insp);
  });

  it('仲間になりたい旅人は住人がいないときだけ来る', () => {
    const w = World.create(1011);
    const ev = EVENTS.find((e) => e.key === 'wanderer')!;
    expect(ev.weight(w)).toBe(0);
    w.colonists = [];
    expect(ev.weight(w)).toBe(WANDERER_ALONE_WEIGHT);
  });
});

import { baseMaxMana, tailsOf } from '../src/sim/magic';
import { bewitchEffect, foxfireEffect, foxlampEffect, kyubiEffect, onibiEffect } from '../src/data/spells';
import { TAIL_MANA, tailsAt } from '../src/data/jobs';
import { bewitched, tickFoxfire } from '../src/sim/kitsune';
import { tickAblaze } from '../src/sim/redmage';

describe('種族職: 狐火（フォクシー）', () => {
  /** フォクシーの狐火 Lv lv */
  const fox = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'kitsune';
    c.magic = { mana: 0, jobs: [], levels: { r_kitsune: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_kitsune');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    return { w, c };
  };

  it('覚える魔法と、尻尾（Lv10ごとに1本・九尾まで）で最大マナと回復が上がる', () => {
    const { c } = fox(1101, 60);
    for (const k of ['foxlamp', 'foxfire', 'onibi', 'foxrain', 'bewitch', 'kyubi']) expect(c.magic!.spells[k]).toBeDefined();
    expect(fox(1102, 9).c.magic!.spells.foxfire).toBeUndefined();
    expect(tailsAt(1)).toBe(1);
    expect(tailsAt(10)).toBe(2);
    expect(tailsAt(80)).toBe(9);
    expect(tailsAt(200)).toBe(9);
    expect(tailsOf(fox(1103, 9).c.magic)).toBe(1);
    const a = fox(1104, 29).c.magic!, b = fox(1105, 30).c.magic!;
    expect(tailsOf(b)).toBe(4);
    // Lv29→30: ジョブのレベルの伸び＋尻尾1本ぶん
    expect(baseMaxMana(b) - baseMaxMana(a)).toBeCloseTo(45 * 0.02 * 1.15 + TAIL_MANA);
    expect(baseMaxMana(fox(1106, 1).c.magic)).toBeCloseTo(45 * 1.15);
    expect(manaRegen(b, 0) - manaRegen(a, 0)).toBeCloseTo(0.07 * 0.02 + 0.005);
  });

  it('狐火灯: 燃料なしで明るくなり、数日で消える。上限を超えると古いものから消える。セーブに残る', () => {
    const { w, c } = fox(1107, 1);
    openGround(w, c, 6);
    w.tick = Math.round(TICKS_PER_DAY * 0.99); // 夜
    const i = w.idx(c.x + 2, c.y);
    const dark = w.lightAt(i);
    expect(castSpell(c, w, 'foxlamp', { x: c.x + 2, y: c.y })).toBe(true);
    expect(w.lightAt(i)).toBeGreaterThan(dark);
    expect(w.lightAt(i)).toBeCloseTo(1);
    const e = foxlampEffect(0);
    for (let k = 0; k < e.max; k++) {
      c.magic!.spells.foxlamp.ready = 0;
      expect(castSpell(c, w, 'foxlamp', { x: c.x - 2, y: c.y - 2 + k })).toBe(true);
    }
    expect(w.foxLamps.length).toBe(e.max);
    expect(w.foxLamps.some((l) => l.x === c.x + 2 && l.y === c.y)).toBe(false);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.foxLamps).toEqual(w.foxLamps);
    w.tick += Math.round(e.days * TICKS_PER_DAY) + 1;
    tickFoxfire(w);
    expect(w.foxLamps.length).toBe(0);
  });

  it('狐火: 範囲の敵を焼き、燃やし続ける。地面に火はつかない', () => {
    const { w, c } = fox(1108, 10);
    openGround(w, c, 6);
    const f = placeFoe(w, c.x + 3, c.y);
    const fires = w.fires.map.size;
    expect(castSpell(c, w, 'foxfire', { x: f.x, y: f.y })).toBe(true);
    expect(injSum(f.health)).toBeGreaterThan(0);
    expect(f.buffs?.some((b) => b.key === 'foxburn')).toBe(true);
    expect(w.fires.map.size).toBe(fires);
    const hp = injSum(f.health);
    w.tick += 60;
    tickAblaze(w);
    expect(injSum(f.health)).toBeGreaterThan(hp);
    // 燃える時間: Lv35 で×1.5
    const g = fox(1109, 35);
    openGround(g.w, g.c, 6);
    const f2 = placeFoe(g.w, g.c.x + 3, g.c.y);
    castSpell(g.c, g.w, 'foxfire', { x: f2.x, y: f2.y });
    const bf = f2.buffs!.find((b) => b.key === 'foxburn')!;
    expect(bf.until - g.w.tick).toBe(Math.round(foxfireEffect(0).burnSec * 1.5 * 60));
  });

  it('鬼火の輪: しばらく、となりの敵を毎秒焼く', () => {
    const { w, c } = fox(1110, 20);
    openGround(w, c, 6);
    const f = placeFoe(w, c.x + 1, c.y);
    const far = placeFoe(w, c.x + 4, c.y);
    expect(castSpell(c, w, 'onibi')).toBe(true);
    expect(c.buffs?.some((b) => b.key === 'onibi')).toBe(true);
    tickFoxfire(w);
    expect(injSum(f.health)).toBeGreaterThan(0);
    expect(injSum(far.health)).toBe(0);
    expect(spellCooldownTicks('onibi', 0)).toBe(onibiEffect(0).cdSec * 60);
  });

  it('化かし: 範囲の敵は攻撃せずうろうろする', () => {
    const { w, c } = fox(1111, 45);
    openGround(w, c, 6);
    const f = placeFoe(w, c.x + 2, c.y);
    expect(castSpell(c, w, 'bewitch', { x: f.x, y: f.y })).toBe(true);
    expect(bewitched(f, w.tick)).toBe(true);
    const hp = injSum(c.health);
    for (let k = 0; k < 600; k++) {
      tickEnemy(f, w);
      w.tick++;
    }
    expect(injSum(c.health)).toBe(hp);
    expect(dist(f, c)).toBeLessThanOrEqual(2 + 3);
    w.tick += Math.round(bewitchEffect(0).secs * 60);
    expect(bewitched(f, w.tick)).toBe(false);
  });

  it('九尾の業火: 広い範囲を焼く。自動では範囲に敵が3人以上いるとき', () => {
    const { w, c } = fox(1112, 60);
    openGround(w, c, 10);
    const fs = [placeFoe(w, c.x + 8, c.y), placeFoe(w, c.x + 8, c.y + 2), placeFoe(w, c.x + 6, c.y - 2)];
    c.magic!.spells.kyubi.auto = true;
    expect(tryCombatSpell(c, w, fs[0])).toBe(true);
    expect(c.magic!.cast?.key).toBe('kyubi');
    delete c.magic!.cast;
    expect(castSpell(c, w, 'kyubi', { x: fs[0].x, y: fs[0].y })).toBe(true);
    for (const f of fs) expect(injSum(f.health)).toBeGreaterThan(0);
    expect(kyubiEffect(0).radius).toBe(4);
    // 敵が1人なら九尾の業火は使わない
    const g = fox(1113, 60);
    openGround(g.w, g.c, 10);
    const one = placeFoe(g.w, g.c.x + 8, g.c.y);
    g.c.magic!.spells.kyubi.auto = true;
    expect(tryCombatSpell(g.c, g.w, one)).toBe(false);
  });
});

import { moonFullness, moonLabel, moonPhase, MOON_DAYS } from '../src/core/time';
import { mochizukiEffect, moonArrowEffect, moonEyeEffect, thinkEffect } from '../src/data/spells';
import { hopAway, hopToward, usagiSureHit } from '../src/sim/usagi';
import { darkAcc, DARK_ACC_MIN } from '../src/sim/combat';

describe('種族職: 月の叡智（ウサリア）', () => {
  /** ウサリアの月の叡智 Lv lv（弓を持たせる） */
  const moon = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'usagi';
    c.magic = { mana: 0, jobs: [], levels: { r_usagi: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_usagi');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    c.gear.weapon = { def: 'shortbow', q: 0 };
    return { w, c };
  };

  it('覚える魔法と常に効く力（射程+1・狙う時間−30%・知識と医術+15%）', () => {
    const { w, c } = moon(1201, 60);
    for (const k of ['moonEye', 'hop', 'thinkAccel', 'moonArrow', 'mochizuki']) expect(c.magic!.spells[k]).toBeDefined();
    const plain = moon(1202, 1).c;
    plain.magic = undefined;
    expect(statsOfUnit(c).range).toBe(statsOfUnit(plain).range + 1);
    // 狙う時間
    const t = { id: 999, x: c.x + 3, y: c.y };
    let n = 0;
    while (!aimed(w, c, t, 90)) (w.tick++, n++);
    expect(n).toBe(Math.round(90 / 3 * 0.7));
    // 知識と医術
    const hi = workSpeed(c, 'intellect'), med = workSpeed(c, 'medicine'), cook = workSpeed(c, 'cooking');
    c.magic!.levels.r_usagi.level = 19;
    expect(hi / workSpeed(c, 'intellect')).toBeCloseTo(1.15);
    expect(med / workSpeed(c, 'medicine')).toBeCloseTo(1.15);
    expect(cook / workSpeed(c, 'cooking')).toBeCloseTo(1);
  });

  it('月光の眼: オンで遠距離武器の命中と射程が上がり、最大マナが減る', () => {
    const { w, c } = moon(1204, 15);
    const s0 = statsOfUnit(c), max = maxMana(c.magic);
    expect(castSpell(c, w, 'moonEye')).toBe(true);
    const e = moonEyeEffect(0);
    expect(statsOfUnit(c).range).toBe(s0.range + e.range);
    expect(statsOfUnit(c).accuracy).toBeGreaterThan(s0.accuracy);
    expect(maxMana(c.magic)).toBeCloseTo(max - e.manaPenalty);
  });

  it('跳躍: 見えている場所へ移る。自動では敵がすぐそばなら離れる方へ', () => {
    const { w, c } = moon(1205, 25);
    openGround(w, c, 8);
    const x0 = c.x, y0 = c.y;
    expect(castSpell(c, w, 'hop', { x: x0 + 3, y: y0 })).toBe(true);
    expect([c.x, c.y]).toEqual([x0 + 3, y0]);
    c.x = c.fromX = x0; c.y = c.fromY = y0;
    const f = placeFoe(w, x0 + 1, y0);
    const to = hopAway(w, c, 5)!;
    expect(Math.hypot(to.x - f.x, to.y - f.y)).toBeGreaterThan(3);
    c.magic!.spells.hop.auto = true;
    c.magic!.spells.hop.ready = 0;
    expect(tryCombatSpell(c, w, f)).toBe(true);
    expect(c.magic!.cast?.key).toBe('hop');
  });

  it('跳躍の自動: 近接武器なら届かない敵のとなりへ跳びこむ', () => {
    const { w, c } = moon(1209, 25);
    openGround(w, c, 8);
    c.gear.weapon = { def: 'sword', q: 0, stuff: 'wood' };
    const f = placeFoe(w, c.x + 4, c.y);
    const to = hopToward(w, c, f, 5)!;
    expect(Math.max(Math.abs(to.x - f.x), Math.abs(to.y - f.y))).toBe(1);
    c.magic!.spells.hop.auto = true;
    expect(tryCombatSpell(c, w, f)).toBe(true);
    expect(c.magic!.cast?.key).toBe('hop');
    // となりにいれば跳ばない
    delete c.magic!.cast;
    c.magic!.spells.hop.ready = 0;
    c.x = c.fromX = f.x - 1;
    expect(tryCombatSpell(c, w, f)).toBe(false);
  });

  it('暗さ: 狙われる側のまわりが暗いと遠距離の命中が下がる（近接・夜目・月の叡智Lv30は下がらない）', () => {
    const { w, c } = moon(1210, 1);
    openGround(w, c, 6);
    const f = placeFoe(w, c.x + 4, c.y);
    w.tick = Math.round(TICKS_PER_DAY * 0.5); // 昼
    expect(darkAcc(w, c, f, 'ranged')).toBe(1);
    w.tick = Math.round(TICKS_PER_DAY * 0.99); // 夜
    expect(w.lightAt(w.idx(f.x, f.y))).toBeLessThan(0.1);
    expect(darkAcc(w, c, f, 'ranged')).toBeLessThan(0.7);
    expect(darkAcc(w, c, f, 'ranged')).toBeGreaterThanOrEqual(DARK_ACC_MIN);
    expect(darkAcc(w, c, f, 'melee')).toBe(1);
    // 狙われる側が明るければ下がらない（攻撃する側の明るさは関係ない）
    w.foxLamps.push({ x: f.x, y: f.y, until: w.tick + 99999, owner: 0, r: 4 });
    expect(darkAcc(w, c, f, 'ranged')).toBe(1);
    w.foxLamps = [];
    // 月の叡智 Lv30・夜目
    c.magic!.levels.r_usagi.level = 30;
    expect(darkAcc(w, c, f, 'ranged')).toBe(1);
    c.magic = undefined;
    c.species = 'neko';
    expect(darkAcc(w, c, f, 'ranged')).toBe(1);
  });

  it('思考加速: 作業と遠距離攻撃の間隔が速くなる', () => {
    const { w, c } = moon(1206, 35);
    const ws = workSpeed(c, 'cooking'), cd = statsOfUnit(c).cooldown;
    expect(castSpell(c, w, 'thinkAccel')).toBe(true);
    const e = thinkEffect(0);
    expect(workSpeed(c, 'cooking') / ws).toBeCloseTo(1 + e.work);
    expect(statsOfUnit(c).cooldown).toBe(Math.round((cd / COMBAT_CD_MULT) * e.cd * COMBAT_CD_MULT));
  });

  it('月影の矢: 直線上の敵をすべて貫く', () => {
    const { w, c } = moon(1207, 45);
    openGround(w, c, 10);
    const a = placeFoe(w, c.x + 3, c.y), b = placeFoe(w, c.x + 6, c.y), off = placeFoe(w, c.x + 3, c.y + 3);
    expect(castSpell(c, w, 'moonArrow', { x: c.x + 1, y: c.y })).toBe(true);
    expect(injSum(a.health)).toBeGreaterThan(0);
    expect(injSum(b.health)).toBeGreaterThan(0);
    expect(injSum(off.health)).toBe(0);
    expect(moonArrowEffect(0).length).toBe(15);
  });

  it('望月: ほぼ必中・攻撃の間隔×0.5。月が満ちているほど長い（満月で2倍）', () => {
    expect(moonFullness(0)).toBeGreaterThanOrEqual(0);
    // 満月と新月の tick を探す
    let full = 0, newm = 0;
    for (let t = 0; t < MOON_DAYS * TICKS_PER_DAY; t += 1000) {
      if (moonFullness(t) > moonFullness(full)) full = t;
      if (moonFullness(t) < moonFullness(newm)) newm = t;
    }
    expect(moonFullness(full)).toBeGreaterThan(0.99);
    expect(moonLabel(full).icon).toBe('🌕');
    expect(moonLabel(newm).icon).toBe('🌑');
    expect(moonPhase(full + MOON_DAYS * TICKS_PER_DAY)).toBeCloseTo(moonPhase(full));
    const lenAt = (tick: number) => {
      const { w, c } = moon(1208, 60);
      w.tick = tick;
      expect(castSpell(c, w, 'mochizuki')).toBe(true);
      const b = c.buffs!.find((x) => x.key === 'mochizuki')!;
      expect(usagiSureHit(c, w.tick)).toBe(mochizukiEffect(0).acc);
      return b.until - w.tick;
    };
    const base = mochizukiEffect(0).secs * 60;
    expect(lenAt(full)).toBeCloseTo(base * 2, -2);
    expect(lenAt(newm)).toBeCloseTo(base, -2);
  });
});

import { howlEffect, packhuntEffect, pounceEffect, sprintEffect, wolfformEffect } from '../src/data/spells';
import { wolfMoveAt, PACK_RANGE } from '../src/data/jobs';
import { wolfStrike } from '../src/sim/inu';
import { quickCooldown, quickMove } from '../src/sim/enchant';

describe('種族職: 群狼（ガルフ）', () => {
  /** ガルフの群狼 Lv lv（ほかの住人は遠くへ） */
  const wolf = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'inu';
    c.magic = { mana: 0, jobs: [], levels: { r_inu: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_inu');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    for (const o of w.colonists.slice(1)) (o.x = o.fromX = c.x + 30), (o.y = o.fromY = c.y);
    w.animals = [];
    w.tick = Math.round(TICKS_PER_DAY * 0.5); // 昼
    return { w, c };
  };

  it('覚える魔法と、移動+（レベルで段階的に）・格闘+15%', () => {
    const { c } = wolf(1301, 60);
    for (const k of ['sprint', 'pounce', 'howl', 'packhunt', 'wolfform']) expect(c.magic!.spells[k]).toBeDefined();
    expect(wolfMoveAt(1)).toBeCloseTo(0.05);
    expect(wolfMoveAt(30)).toBeCloseTo(0.125);
    expect(wolfMoveAt(99)).toBeCloseTo(0.2);
    const m = quickMove(c);
    c.magic!.levels.r_inu.level = 1;
    expect(m / quickMove(c)).toBeCloseTo(1.2 / 1.05);
    c.gear.weapon = { def: 'sword', q: 0, stuff: 'wood' };
    const dmg = statsOfUnit(c).damage;
    c.magic!.levels.r_inu.level = 10;
    expect(statsOfUnit(c).damage / dmg).toBeCloseTo(1.15);
  });

  it('群れ: 5マス以内の仲間（住人・家畜）の数で与ダメが上がる。夜の牙: 暗い所の格闘+15%', () => {
    const { w, c } = wolf(1302, 35);
    openGround(w, c, 8);
    const f = placeFoe(w, c.x + 1, c.y);
    expect(wolfStrike(w, c, f, true)).toBeCloseTo(1);
    const o = w.colonists[1];
    o.x = o.fromX = c.x - 2; o.y = o.fromY = c.y;
    const a = spawnStray(w, 'moongoat')!;
    a.tame = true;
    a.x = a.fromX = c.x; a.y = a.fromY = c.y + 2;
    expect(wolfStrike(w, c, f, true)).toBeCloseTo(1.1);
    a.x = a.fromX = c.x + PACK_RANGE + 2;
    expect(wolfStrike(w, c, f, true)).toBeCloseTo(1.05);
    w.tick = Math.round(TICKS_PER_DAY * 0.99); // 夜
    expect(wolfStrike(w, c, f, true)).toBeCloseTo(1.05 * 1.15);
    expect(wolfStrike(w, c, f, false)).toBeCloseTo(1.05);
  });

  it('疾走・遠吠え（範囲の仲間に）・狼化', () => {
    const { w, c } = wolf(1303, 60);
    openGround(w, c, 8);
    const m0 = quickMove(c);
    expect(castSpell(c, w, 'sprint')).toBe(true);
    expect(quickMove(c) / m0).toBeCloseTo(1 + sprintEffect(0).move);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2; o.y = o.fromY = c.y;
    const far = w.colonists[2];
    const oc = quickCooldown(o);
    expect(castSpell(c, w, 'howl')).toBe(true);
    expect(quickCooldown(o) / oc).toBeCloseTo(howlEffect(0).cd);
    expect(far.buffs?.some((b) => b.key === 'howl') ?? false).toBe(false);
    c.gear.weapon = { def: 'sword', q: 0, stuff: 'wood' };
    const dmg = statsOfUnit(c).damage;
    expect(castSpell(c, w, 'wolfform')).toBe(true);
    expect(statsOfUnit(c).damage / dmg).toBeCloseTo(1 + wolfformEffect(0).melee);
  });

  it('飛びかかり: 敵のとなりへ跳んで噛みつき、ひるませる。自動では近接武器で届かない敵に', () => {
    const { w, c } = wolf(1304, 20);
    openGround(w, c, 8);
    const f = placeFoe(w, c.x + 4, c.y);
    expect(castSpell(c, w, 'pounce', { id: f.id, x: f.x, y: f.y })).toBe(true);
    expect(Math.max(Math.abs(c.x - f.x), Math.abs(c.y - f.y))).toBe(1);
    expect(injSum(f.health)).toBeGreaterThan(0);
    expect(f.buffs?.some((b) => b.key === 'stun')).toBe(true);
    const g = wolf(1305, 20);
    openGround(g.w, g.c, 8);
    const f2 = placeFoe(g.w, g.c.x + 3, g.c.y);
    g.c.magic!.spells.pounce.auto = true;
    expect(tryCombatSpell(g.c, g.w, f2)).toBe(true);
    expect(g.c.magic!.cast?.key).toBe('pounce');
    expect(pounceEffect(0).range).toBe(4);
  });

  it('群れ狩り: 囲んでいるほかの仲間の数で与ダメが上がる', () => {
    const { w, c } = wolf(1306, 45);
    openGround(w, c, 8);
    const f = placeFoe(w, c.x + 1, c.y);
    const o = w.colonists[1];
    o.x = o.fromX = f.x + 1; o.y = o.fromY = f.y;
    expect(castSpell(c, w, 'packhunt')).toBe(true); // o は範囲の外（遠く）なので、まず c だけ
    // 群れ（Lv20）も効いているので、その分を割る
    const pack = 1 + 0.05; // o が5マス以内
    expect(wolfStrike(w, c, f, true) / pack).toBeCloseTo(1 + packhuntEffect(0).per);
  });
});

import { gothicQuality, haulMove, hoardSpoil, nezumiWork, thousandCarry } from '../src/sim/nezumi';
import { allhandsEffect, hoardEffect, nestEffect, thousandEffect } from '../src/data/spells';
describe('種族職: 齧歯奉公（ラットル）', () => {
  /** ラットルの齧歯奉公 Lv lv（ほかの住人は遠くへ） */
  const rat = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'nezumi';
    c.magic = { mana: 0, jobs: [], levels: { r_nezumi: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_nezumi');
    c.magic.mana = 999;
    for (const o of w.colonists.slice(1)) (o.x = o.fromX = c.x + 30), (o.y = o.fromY = c.y);
    w.tick = Math.round(TICKS_PER_DAY * 0.5);
    return { w, c };
  };

  it('覚える魔法と、常に効く力（運搬・製作・採掘と伐採・ゴシック・掃除）', () => {
    const { c } = rat(1401, 50);
    for (const k of ['hoard', 'allhands', 'nest', 'thousand']) expect(c.magic!.spells[k]).toBeDefined();
    expect(haulMove(c)).toBe(1);
    c.carry = { def: 'wood', count: 1 };
    expect(haulMove(c)).toBeCloseTo(1.15);
    c.carry = null;
    expect(nezumiWork(c, 'crafting')).toBeCloseTo(1.15);
    c.job = { kind: 'mine' } as never;
    expect(nezumiWork(c, 'mining')).toBeCloseTo(1.2);
    c.job = { kind: 'clean' } as never;
    expect(nezumiWork(c, null)).toBeCloseTo(1.5);
    c.job = null;
    expect(gothicQuality(c, true)).toBe(2);
    expect(gothicQuality(c, false, 'bed')).toBe(2);
    expect(gothicQuality(c, false, 'wall')).toBe(0);
    expect(gothicQuality(c, false)).toBe(0);
    c.magic!.levels.r_nezumi.level = 20;
    expect(gothicQuality(c, true)).toBe(0);
    expect(nezumiWork(c, 'cooking')).toBe(1);
  });

  it('蓄え: 範囲の床の食べ物が腐りにくい。セーブに入り、数に上限', () => {
    const { w, c } = rat(1402, 15);
    const x = c.x + 3, y = c.y;
    const i = w.idx(x, y);
    const base = w.spoilRate(i);
    expect(castSpell(c, w, 'hoard', { x, y })).toBe(true);
    expect(w.hoards.length).toBe(1);
    expect(w.spoilRate(i)).toBeCloseTo(base * hoardEffect(0).spoil);
    expect(hoardSpoil(w, x + hoardEffect(0).radius + 1, y)).toBe(1);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.hoards.length).toBe(1);
    for (let k = 0; k < 4; k++) (c.magic!.spells.hoard.ready = 0), castSpell(c, w, 'hoard', { x: x, y: y + k });
    expect(w.hoards.length).toBe(hoardEffect(0).max);
    w.tick += Math.round(hoardEffect(0).days * TICKS_PER_DAY) + 100;
    expect(hoardSpoil(w, x, y)).toBe(1);
  });

  it('総出: ラットルは大きく、ほかの種族は少し。巣作り: 建設だけ速い', () => {
    const { w, c } = rat(1403, 35);
    const o = w.colonists[1];
    o.species = 'kitsune';
    o.x = o.fromX = c.x + 2; o.y = o.fromY = c.y;
    const far = w.colonists[2];
    expect(castSpell(c, w, 'allhands')).toBe(true);
    expect(nezumiWork(c, 'cooking')).toBeCloseTo(1 + allhandsEffect(0).rat);
    expect(nezumiWork(o, 'cooking')).toBeCloseTo(1 + allhandsEffect(0).other);
    expect(nezumiWork(far, 'cooking')).toBe(1);
    o.buffs = [];
    expect(castSpell(c, w, 'nest')).toBe(true);
    expect(nezumiWork(o, 'construction')).toBeCloseTo(1 + nestEffect(0).build);
    expect(nezumiWork(o, 'cooking')).toBe(1);
  });

  it('千の手: 住人全員の作業速度と運べる量。間隔は7日', () => {
    const { w, c } = rat(1404, 50);
    const far = w.colonists[2];
    const kg = carryKg(far);
    expect(castSpell(c, w, 'thousand')).toBe(true);
    expect(nezumiWork(far, 'cooking')).toBeCloseTo(1 + thousandEffect(0).work);
    expect(thousandCarry(far)).toBeCloseTo(thousandEffect(0).carry);
    expect(carryKg(far)).toBeGreaterThan(kg * 1.4);
    expect(cooldownOf(c.magic!, 'thousand', w.tick)).toBeGreaterThan(TICKS_PER_DAY * 6.9);
  });
});

import { NEREID_SWIM, TIDE_SLOW, inTide, isWet, nearWater, shallowStep, shoreAcc, shoreDmg, tickWet, tideHealMult, tideMove, wetGuard } from '../src/sim/moyo';
import { jiuEffect, tidalEffect, tidezoneEffect, tsunamiEffect, whirlpoolEffect } from '../src/data/spells';
describe('種族職: 暗海の闘士（ネレイド）', () => {
  /** ネレイドの暗海の闘士 Lv lv（更地・昼・晴れ） */
  const sea = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'moyo';
    c.magic = { mana: 0, jobs: [], levels: { r_moyo: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_moyo');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    openGround(w, c, 10);
    w.animals = [];
    w.tick = Math.round(TICKS_PER_DAY * 0.5);
    w.sky = { kind: 'clear', until: w.tick + 99999 };
    return { w, c };
  };

  it('濡れ: 浅瀬と屋外の雨で濡れる。ネレイドは気分が上がり、ほかは少し下がる', () => {
    const { w, c } = sea(1501, 1);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 1; o.y = o.fromY = c.y;
    tickWet(c, w);
    expect(isWet(c, w.tick)).toBe(false);
    w.map.tiles[w.idx(c.x, c.y)] = 1; // 浅瀬
    tickWet(c, w);
    expect(c.thoughts.some((t) => t.key === 'wetNereid')).toBe(true);
    w.sky = { kind: 'rain', until: w.tick + 99999 };
    o.env = { temp: 20, indoor: false, dark: false };
    tickWet(o, w);
    expect(o.thoughts.some((t) => t.key === 'wet')).toBe(true);
    w.tick += Math.round(TICKS_PER_DAY * 5 / 24);
    expect(isWet(o, w.tick)).toBe(false);
  });

  it('浅瀬の歩き・水辺の常に効く力（傷の治り・与ダメと命中・濡れで被ダメ−）', () => {
    const { w, c } = sea(1502, 25);
    const next = w.idx(c.x + 1, c.y);
    w.map.tiles[next] = 1;
    expect(shallowStep(w, c, next)).toBeCloseTo(0.95 / (3 * NEREID_SWIM));
    expect(shallowStep(w, w.colonists[1], next)).toBe(1);
    w.map.tiles[next] = 3;
    expect(nearWater(w, c.x, c.y)).toBe(false);
    expect(tideHealMult(w, c)).toBe(1);
    w.map.tiles[w.idx(c.x + 2, c.y)] = 0; // 2マス先に水
    expect(nearWater(w, c.x, c.y)).toBe(true);
    expect(tideHealMult(w, c)).toBe(1.5);
    expect(shoreDmg(w, c)).toBeCloseTo(1.15);
    expect(shoreAcc(w, c)).toBeCloseTo(1.1);
    expect(wetGuard(w, c)).toBe(1);
    c.thoughts.push({ key: 'wetNereid', until: w.tick + 999 });
    expect(wetGuard(w, c)).toBeCloseTo(0.85);
  });

  it('潮の癒し（水辺で大きい）・水域化（中はだれでも濡れて鈍り、ネレイドは鈍らない）', () => {
    const { w, c } = sea(1503, 20);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2; o.y = o.fromY = c.y;
    w.hurtColonist(o, 10, 'cut');
    const before = injSum(o.health);
    expect(castSpell(c, w, 'tidal', { id: o.id, x: o.x, y: o.y })).toBe(true);
    expect(before - injSum(o.health)).toBeCloseTo(Math.min(before, tidalEffect(0).amount), 1);
    expect(castSpell(c, w, 'tidezone', { x: c.x + 1, y: c.y })).toBe(true);
    expect(inTide(w, o.x, o.y)).toBe(true);
    expect(tideMove(w, o)).toBe(TIDE_SLOW);
    expect(tideMove(w, c)).toBeGreaterThan(1);
    const f = placeFoe(w, c.x + 1, c.y + 1);
    expect(tideMove(w, f)).toBe(TIDE_SLOW);
    o.env = { temp: 20, indoor: true, dark: false };
    tickWet(o, w);
    expect(isWet(o, w.tick)).toBe(true);
    expect(shoreDmg(w, c)).toBeCloseTo(1.15); // 水域の中は水辺
    w.tick += Math.round(tidezoneEffect(0).secs * 60) + 120;
    expect(inTide(w, o.x, o.y)).toBe(false);
  });

  it('渦潮: 敵を引き寄せて鈍らせる。慈雨: 火を消して仲間を濡らし、癒しの輪', () => {
    const { w, c } = sea(1504, 40);
    const f = placeFoe(w, c.x + 6, c.y + 2);
    expect(castSpell(c, w, 'whirlpool', { x: c.x + 5, y: c.y })).toBe(true);
    expect(Math.abs(f.y - c.y)).toBeLessThan(2);
    expect((f.slowUntil ?? 0) > w.tick).toBe(true);
    expect(injSum(f.health)).toBeGreaterThan(0);
    const i = w.idx(c.x + 3, c.y + 3);
    w.fires.map.set(i, { size: 0.5 });
    expect(castSpell(c, w, 'jiu', { x: c.x + 3, y: c.y + 3 })).toBe(true);
    expect(w.fires.map.has(i)).toBe(false);
    expect(w.healZones.length).toBe(1);
    expect(jiuEffect(0).radius).toBe(2);
    expect(whirlpoolEffect(0).radius).toBe(2);
  });

  it('大海嘯: 敵を押し流して傷つけ、ひるませる。自動では敵が3人以上で', () => {
    const { w, c } = sea(1505, 55);
    const fs = [placeFoe(w, c.x + 5, c.y), placeFoe(w, c.x + 6, c.y + 1), placeFoe(w, c.x + 5, c.y - 1)];
    const x0 = fs.map((f) => f.x);
    c.magic!.spells.tsunami.auto = true;
    expect(tryCombatSpell(c, w, fs[0])).toBe(true);
    expect(c.magic!.cast?.key).toBe('tsunami');
    c.magic!.cast = undefined;
    expect(castSpell(c, w, 'tsunami', { x: c.x + 5, y: c.y })).toBe(true);
    fs.forEach((f, k) => expect(f.x).toBeGreaterThan(x0[k]));
    for (const f of fs) expect(f.buffs?.some((b) => b.key === 'stun')).toBe(true);
    expect(tsunamiEffect(0).push).toBe(3);
  });
});

import { AFFINITY_DAYS, boundLimit, boundOf, familiarOf, overlordDmg, tickAffinity, tickBound } from '../src/sim/majin';
import { hpOf as hpOfUnit } from '../src/sim/combat';
import { vanishSummon } from '../src/sim/summon';
import { eatsFeed, grazes } from '../src/data/animals';
import { demonboltEffect, enslaveEffect, familiarEffect, overlordEffect } from '../src/data/spells';
import { tickAnimal } from '../src/sim/animals';
describe('種族職: 天魔の器（マギウス）', () => {
  /** マギウスの天魔の器 Lv lv（更地・昼） */
  const dem = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'majin';
    c.magic = { mana: 0, jobs: [], levels: { r_majin: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_majin');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    openGround(w, c, 10);
    w.animals = [];
    w.tick = Math.round(TICKS_PER_DAY * 0.5);
    return { w, c };
  };
  /** 襲撃の魔物（def）を1体、(x, y) に */
  const monster = (w: World, def: string, x: number, y: number) => {
    spawnRaid(w, 'monsters', 3);
    const e = w.enemies.filter((o) => !o.gone).find((o) => o.def === def) ?? w.enemies[w.enemies.length - 1];
    e.def = def;
    for (const o of w.enemies) if (o !== e) o.gone = true;
    e.x = e.fromX = x; e.y = e.fromY = y;
    return e;
  };

  it('マナの親和: 加わってから60日ごとに段階が上がり、最大マナ・作業速度・受けるダメージに効く', () => {
    const { w, c } = dem(1601, 1);
    tickAffinity(c, w);
    expect(c.joinedAt).toBe(w.tick);
    expect(c.affinity).toBe(1);
    const m1 = baseMaxMana(c.magic);
    w.tick += AFFINITY_DAYS * 2 * TICKS_PER_DAY;
    tickAffinity(c, w);
    expect(c.affinity).toBe(3);
    expect(baseMaxMana(c.magic) / m1).toBeCloseTo(1.12 / 1.04);
    w.tick += AFFINITY_DAYS * 10 * TICKS_PER_DAY;
    tickAffinity(c, w);
    expect(c.affinity).toBe(5);
    const o = w.colonists[1];
    tickAffinity(o, w);
    expect(o.joinedAt).toBe(w.tick);
    expect(o.affinity).toBeUndefined();
  });

  it('使い魔: 1人1体、灯りになる。倒されるとしばらく呼び直せず、主が天魔の器でなくなると消える', () => {
    const { w, c } = dem(1602, 1);
    w.tick = Math.round(TICKS_PER_DAY * 0.99); // 夜
    const dark = w.lightAt(w.idx(c.x + 1, c.y));
    expect(castSpell(c, w, 'familiar')).toBe(true);
    const f = familiarOf(w, c.id)!;
    expect(f).toBeDefined();
    expect(w.lightAt(w.idx(f.x + 1, f.y))).toBeGreaterThan(dark);
    c.magic!.spells.familiar.ready = 0;
    expect(cannotCast(c, w, 'familiar')).toBe('もう使い魔を連れている');
    vanishSummon(w, f, '');
    expect(c.magic!.spells.familiar.ready).toBeGreaterThan(w.tick + familiarEffect(0).recallHours * 2500 - 10);
    c.magic!.spells.familiar.ready = 0;
    expect(castSpell(c, w, 'familiar')).toBe(true);
    const g = familiarOf(w, c.id)!;
    c.magic!.jobs = [];
    for (let k = 0; k < 61; k++) (w.tick++, tickAnimal(g, w));
    expect(g.gone).toBe(true);
  });

  it('隷属の刻印: 弱った襲撃の魔物を使役する（魔物の餌だけ食べる・上限あり）。主がいなくなると去る', () => {
    const { w, c } = dem(1603, 25);
    const e = monster(w, 'wolf', c.x + 2, c.y);
    expect(targetProblem(w, c, 'enslave', { id: e.id, x: e.x, y: e.y })).toBe('まだ弱っていない');
    for (let k = 0; k < 40 && hpOfUnit(e) > enslaveEffect(0).hp - 5 && e.state === 'raid'; k++) w.hurtEnemy(e, 2, 'bruise');
    expect(e.state).toBe('raid');
    expect(castSpell(c, w, 'enslave', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(e.gone).toBe(true);
    const a = boundOf(w, c.id)[0];
    expect(a.def).toBe('m_wolf');
    expect(a.tame).toBe(true);
    expect(a.master).toBe(c.id);
    expect(eatsFeed('mana', 'manafeed')).toBe(true);
    expect(eatsFeed('mana', 'berry')).toBe(false);
    expect(eatsFeed('herbivore', 'manafeed')).toBe(false);
    expect(grazes('mana')).toBe(false);
    expect(boundLimit(c.magic)).toBe(2);
    c.magic!.levels.r_majin.level = 35;
    expect(boundLimit(c.magic)).toBe(4);
    c.magic!.jobs = [];
    w.tick += 60 - ((w.tick - a.id) % 60 + 60) % 60;
    tickBound(w, a);
    expect(a.bound).toBeUndefined();
    expect(a.tame).toBe(false);
  });

  it('魔弾（威力+20%が乗る）と魔王の威光（自分と使役した魔物）', () => {
    const { w, c } = dem(1604, 60);
    const e = placeFoe(w, c.x + 3, c.y);
    expect(castSpell(c, w, 'demonbolt', { id: e.id, x: e.x, y: e.y })).toBe(true);
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(demonboltEffect(0).dmg).toBe(12);
    const m = monster(w, 'slime', c.x + 1, c.y + 1);
    for (let k = 0; k < 40 && hpOfUnit(m) > 40 && m.state === 'raid'; k++) w.hurtEnemy(m, 1, 'bruise');
    expect(castSpell(c, w, 'enslave', { id: m.id, x: m.x, y: m.y })).toBe(true);
    expect(castSpell(c, w, 'overlord')).toBe(true);
    expect(overlordDmg(c)).toBeCloseTo(overlordEffect(0).dmg);
    expect(overlordDmg(boundOf(w, c.id)[0])).toBeCloseTo(overlordEffect(0).dmg);
  });
});

import { tickHealing } from '../src/sim/healing';
import { FOREST_RANGE, FOREST_TREES, WORLDTREE_HP, WORLDTREE_MOOD, blessingQuality, elfGrowMult, growWorldTree, elfHealMult, elfTend, elfWork, elfYield, inForest, tickElf, worldTree, worldTreeRadius, worldTreeStage } from '../src/sim/elf';
import { blessingEffect, earthshapeEffect, foresthealEffect, sproutEffect, worldtreeEffect } from '../src/data/spells';
describe('種族職: 大地の智慧（エルフ）', () => {
  /** エルフの大地の智慧 Lv lv（更地・昼） */
  const elf = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'elf';
    c.magic = { mana: 0, jobs: [], levels: { r_elf: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_elf');
    c.magic.mana = 999;
    openGround(w, c, 10);
    w.tick = Math.round(TICKS_PER_DAY * 0.5);
    return { w, c };
  };
  /** (x, y) のまわりに木を n 本植える */
  const plantTrees = (w: World, x: number, y: number, n: number) => {
    let k = 0;
    for (let dy = -FOREST_RANGE; dy <= FOREST_RANGE && k < n; dy++) for (let dx = -FOREST_RANGE; dx <= FOREST_RANGE && k < n; dx += 2) {
      if (!dx && !dy) continue;
      w.addThing('tree', x + dx, y + dy);
      k++;
    }
  };
  /** 10秒ごとの心情の確かめを1回 */
  const envTick = (w: World, c: Colonist) => {
    w.tick = Math.ceil(w.tick / 600) * 600 + (c.id % 600);
    tickElf(c, w);
  };

  it('覚える魔法と、常に効く力（植物の作業・収穫量・手当て・森の中の治り）', () => {
    const { w, c } = elf(1701, 60);
    for (const k of ['sprout', 'forestheal', 'earthshape', 'blessing', 'worldtree']) expect(c.magic!.spells[k]).toBeDefined();
    expect(elfWork(c, 'plants')).toBeCloseTo(1.2);
    expect(elfWork(c, 'cooking')).toBe(1);
    expect(elfYield(c)).toBeCloseTo(1.2);
    expect(elfTend(c)).toBeCloseTo(0.15);
    expect(elfHealMult(w, c)).toBe(1);
    plantTrees(w, c.x, c.y, FOREST_TREES);
    expect(elfHealMult(w, c)).toBeCloseTo(1.5);
    c.magic!.levels.r_elf.level = 10;
    expect(elfYield(c)).toBe(1);
    expect(elfTend(c)).toBe(0);
    expect(elfHealMult(w, c)).toBe(1);
  });

  it('森の中: まわりに木が多い所。エルフは森の空気で気分が上がる', () => {
    const { w, c } = elf(1702, 1);
    const o = w.colonists[1];
    o.species = 'human';
    o.x = o.fromX = c.x + 1; o.y = o.fromY = c.y;
    expect(inForest(w, c.x, c.y)).toBe(false);
    plantTrees(w, c.x, c.y, FOREST_TREES - 1);
    expect(inForest(w, c.x, c.y)).toBe(false);
    w.addThing('tree', c.x, c.y - 1);
    expect(inForest(w, c.x, c.y)).toBe(true);
    envTick(w, c);
    envTick(w, o);
    expect(c.thoughts.some((t) => t.key === 'elfForest')).toBe(true);
    expect(o.thoughts.some((t) => t.key === 'elfForest')).toBe(false);
  });

  it('芽吹き: 範囲に数日残り、中の作物が速く育つ。合計はグロウアップより多い。セーブに入り、数に上限', () => {
    const { w, c } = elf(1703, 10);
    const x = c.x + 3, y = c.y;
    const inside = w.addThing('crop_potato', x, y, { growth: 0 });
    const outside = w.addThing('crop_potato', c.x - 8, c.y, { growth: 0 });
    expect(castSpell(c, w, 'sprout', { x, y })).toBe(true);
    expect(w.sprouts.length).toBe(1);
    expect(elfGrowMult(w, undefined, x, y)).toBeCloseTo(sproutEffect(0).mult);
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(b.sprouts.length).toBe(1);
    for (let k = 0; k < 20; k++) (w as unknown as { growPlants(): void }).growPlants();
    expect(inside.growth! / outside.growth!).toBeCloseTo(sproutEffect(0).mult, 1);
    // 3日ぶんの上乗せ（じゃがいも10日）はグロウアップの一度ぶんより多い
    expect(((sproutEffect(0).mult - 1) * sproutEffect(0).days) / 10).toBeGreaterThan(growEffect(0).amount);
    for (let k = 0; k < 4; k++) (c.magic!.spells.sprout.ready = 0), castSpell(c, w, 'sprout', { x, y: y + k });
    expect(w.sprouts.length).toBe(sproutEffect(0).max);
    w.tick += Math.round(sproutEffect(0).days * TICKS_PER_DAY) + 100;
    expect(elfGrowMult(w, undefined, x, y)).toBe(1);
  });

  it('森の癒し: 範囲の仲間を長く癒し続け、森の中ではよく効く', () => {
    const { w, c } = elf(1704, 20);
    w.hurtColonist(c, 10, 'bruise', 'torso');
    expect(castSpell(c, w, 'forestheal', { x: c.x, y: c.y })).toBe(true);
    expect(w.healZones.length).toBe(1);
    expect(w.healZones[0].forest).toBe(foresthealEffect(0).forest);
    expect(w.healZones[0].until - w.tick).toBe(Math.round(foresthealEffect(0).hours * TICKS_PER_HOUR));
    const before = injSum(c.health);
    for (let k = 0; k < 5; k++) (w.tick += 60), tickHealing(w);
    const plain = before - injSum(c.health);
    expect(plain).toBeCloseTo(foresthealEffect(0).perSec * 5, 1);
    plantTrees(w, c.x, c.y, FOREST_TREES);
    const mid = injSum(c.health);
    for (let k = 0; k < 5; k++) (w.tick += 60), tickHealing(w);
    expect(mid - injSum(c.health)).toBeCloseTo(plain * foresthealEffect(0).forest, 1);
  });

  it('大地の形: 岩の地面と砂地を草地に変える（ほかの地形はそのまま）', () => {
    const { w, c } = elf(1705, 30);
    const x = c.x + 3, y = c.y;
    const T = TERRAIN_BY_KEY;
    w.map.tiles[w.idx(x, y)] = T.rockfloor.id;
    w.map.tiles[w.idx(x + 1, y)] = T.sand.id;
    w.map.tiles[w.idx(x - 1, y)] = T.soil.id;
    w.map.tiles[w.idx(x + earthshapeEffect(0).radius + 1, y)] = T.sand.id;
    expect(castSpell(c, w, 'earthshape', { x, y })).toBe(true);
    expect(w.map.tiles[w.idx(x, y)]).toBe(T.grass.id);
    expect(w.map.tiles[w.idx(x + 1, y)]).toBe(T.grass.id);
    expect(w.map.tiles[w.idx(x - 1, y)]).toBe(T.soil.id);
    expect(w.map.tiles[w.idx(x + earthshapeEffect(0).radius + 1, y)]).toBe(T.sand.id);
  });

  it('恵みの祝福: まわりの住人に、作業台で作る物の品質のバフ', () => {
    const { w, c } = elf(1706, 40);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 2; o.y = o.fromY = c.y;
    const far = w.colonists[2];
    far.x = far.fromX = c.x + 30;
    expect(castSpell(c, w, 'blessing')).toBe(true);
    expect(blessingQuality(c)).toBe(blessingEffect(0).quality);
    expect(blessingQuality(o)).toBe(blessingEffect(0).quality);
    expect(blessingQuality(far)).toBe(0);
  });

  it('世界樹の苗: コロニーに1本。育つほど範囲が広がり、植物・傷の治り・気分を上げる。壊されたら植え直せる', () => {
    const { w, c } = elf(1707, 60);
    const x = c.x + 2, y = c.y;
    expect(castSpell(c, w, 'worldtree', { x, y })).toBe(true);
    const th = worldTree(w)!;
    expect(th).toBeDefined();
    expect(worldTreeStage(th)).toBe(0);
    const r0 = worldTreeRadius(th);
    expect(r0).toBe(worldtreeEffect(0).radius[0]);
    c.magic!.spells.worldtree.ready = 0;
    expect(targetProblem(w, c, 'worldtree', { x: c.x, y: c.y + 3 })).toBe('世界樹はもう植えてある');
    expect(elfGrowMult(w, th, c.x, c.y)).toBeGreaterThan(1);
    expect(elfHealMult(w, c)).toBeGreaterThan(1);
    envTick(w, c);
    expect(c.thoughts.find((t) => t.key === 'worldtree')?.mood).toBe(WORLDTREE_MOOD[0]);
    // 育つ
    expect(w.thingMaxHp(th)).toBe(WORLDTREE_HP[0]);
    w.damageThing(th, 100);
    growWorldTree(w, worldtreeEffect(0).growDays * TICKS_PER_DAY * 0.4);
    expect(worldTreeStage(th)).toBe(1);
    expect(w.thingMaxHp(th)).toBe(WORLDTREE_HP[1]);
    expect(w.thingHp(th)).toBe(WORLDTREE_HP[1] - 100);
    growWorldTree(w, worldtreeEffect(0).growDays * TICKS_PER_DAY);
    expect(worldTreeStage(th)).toBe(2);
    expect(worldTreeRadius(th)).toBe(worldtreeEffect(0).radius[1]);
    envTick(w, c);
    expect(c.thoughts.find((t) => t.key === 'worldtree')?.mood).toBe(WORLDTREE_MOOD[2]);
    // セーブ・ロードで見つけ直す
    const b = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    expect(worldTree(b)?.id).toBe(th.id);
    // 壊されたら植え直せる
    w.removeThing(th.id);
    expect(worldTree(w)).toBeUndefined();
    expect(targetProblem(w, c, 'worldtree', { x: c.x, y: c.y + 3 })).toBeNull();
  });
});

import { breathTiles, dragonBody, fireImmune, ryujinCarry, ryujinMelee, ryujinTaken } from '../src/sim/ryujin';
import { breathEffect, dragonscaleEffect, skyfallEffect, tailattackEffect } from '../src/data/spells';
describe('種族職: 竜の血（ドラリア）', () => {
  /** ドラリアの竜の血 Lv lv（更地・昼。防具なし） */
  const dra = (seed: number, lv: number) => {
    const w = noTraits(World.create(seed));
    const c = w.colonists[0];
    c.species = 'ryujin';
    c.gear.armor = null;
    c.magic = { mana: 0, jobs: [], levels: { r_ryujin: { level: lv, xp: 0 } }, spells: {} };
    takeJob(c, w, 'r_ryujin');
    c.magic.mana = 999;
    for (const s of Object.values(c.magic.spells)) s.auto = false;
    openGround(w, c, 10);
    w.animals = [];
    w.tick = Math.round(TICKS_PER_DAY * 0.5);
    return { w, c };
  };

  it('覚える魔法と、常に効く力（体質の強化・鱗の防具・火に強い・炎を無効）', () => {
    const { w, c } = dra(1801, 60);
    for (const k of ['tailattack', 'flight', 'dragonbreath', 'dragonscale', 'skyfall']) expect(c.magic!.spells[k]).toBeDefined();
    expect(dragonBody(c)).toBeCloseTo(0.3);
    expect(ryujinMelee(c)).toBeCloseTo(1.6 / 1.3);
    expect(ryujinCarry(c)).toBeCloseTo(1.8 / 1.5);
    expect(ryujinTaken(c, 'bruise')).toBeCloseTo(1.5 / 1.8);
    expect(ryujinTaken(c, 'burn')).toBeCloseTo((1.5 / 1.8) * 0.5);
    expect(statsOf(c).armor).toBeCloseTo(0.15);
    expect(fireImmune(c)).toBe(true);
    w.hurtColonist(c, 20, 'burn');
    expect(injSum(c.health)).toBe(0);
    c.magic!.levels.r_ryujin.level = 25;
    expect(dragonBody(c)).toBeCloseTo(0.1);
    expect(ryujinTaken(c, 'burn')).toBeCloseTo(1.5 / 1.6);
    expect(fireImmune(c)).toBe(false);
    c.magic!.levels.r_ryujin.level = 9;
    expect(dragonBody(c)).toBe(0);
    expect(statsOf(c).armor).toBe(0);
  });

  it('テイルアタック: となりの敵を傷つけて外へ吹き飛ばし、ひるませる', () => {
    const { w, c } = dra(1802, 10);
    const e = placeFoe(w, c.x + 1, c.y);
    expect(castSpell(c, w, 'tailattack')).toBe(true);
    expect(e.x).toBe(c.x + 1 + tailattackEffect(0).push);
    expect(injSum(e.health)).toBeGreaterThan(0);
    expect(e.buffs?.some((b) => b.key === 'stun')).toBe(true);
  });

  it('飛翔: 見えていない場所へも、壁を越えて飛べる。人のいる所には降りられない', () => {
    const { w, c } = dra(1803, 20);
    for (let dy = -3; dy <= 3; dy++) w.addThing('wall', c.x + 2, c.y + dy);
    const t = { x: c.x + 5, y: c.y };
    expect(targetProblem(w, c, 'flight', t)).toBeNull();
    expect(castSpell(c, w, 'flight', t)).toBe(true);
    expect([c.x, c.y]).toEqual([t.x, t.y]);
    const o = w.colonists[1];
    o.x = o.fromX = c.x + 3; o.y = o.fromY = c.y;
    expect(targetProblem(w, c, 'flight', { x: o.x, y: o.y })).toBe('だれかがいます');
  });

  it('竜の息吹: 扇の中の敵を焼いて燃やす。うしろの敵は焼かない', () => {
    const { w, c } = dra(1804, 30);
    const front = placeFoe(w, c.x + 3, c.y);
    const side = placeFoe(w, c.x + 3, c.y + 1);
    const back = placeFoe(w, c.x - 3, c.y);
    const tiles = breathTiles(w, c, { x: c.x + 5, y: c.y }, breathEffect(0).length, breathEffect(0).angle);
    expect(tiles.length).toBeGreaterThan(5);
    expect(castSpell(c, w, 'dragonbreath', { x: c.x + 5, y: c.y })).toBe(true);
    expect(injSum(front.health, 'burn')).toBeGreaterThan(0);
    expect(injSum(side.health, 'burn')).toBeGreaterThan(0);
    expect(front.buffs?.some((b) => b.key === 'foxburn') || front.gone).toBe(true);
    expect(injSum(back.health)).toBe(0);
  });

  it('竜鱗: しばらく受けるダメージが大きく減る。かかっている間は重ねられない', () => {
    const { w, c } = dra(1805, 45);
    expect(castSpell(c, w, 'dragonscale')).toBe(true);
    expect(ryujinTaken(c, 'bruise')).toBeCloseTo((1.5 / 1.7) * dragonscaleEffect(0).taken);
    c.magic!.spells.dragonscale.ready = 0;
    expect(cannotCast(c, w, 'dragonscale')).toBe('もう竜鱗をまとっている');
  });

  it('天墜: 範囲の敵に大ダメージ、建物・木・岩山を壊し、落ちた場所に降り立つ', () => {
    const { w, c } = dra(1806, 60);
    const tx = c.x + 6, ty = c.y;
    const e = placeFoe(w, tx + 1, ty);
    const wall = w.addThing('wall', tx - 1, ty - 1);
    const tree = w.addThing('tree', tx + 1, ty + 1);
    const ri = w.idx(tx, ty + 2);
    w.map.tiles[ri] = TERRAIN_BY_KEY.rock.id;
    for (let dy = -3; dy <= 3; dy++) w.addThing('wall', c.x + 2, c.y + dy); // 見えなくても落ちられる
    expect(targetProblem(w, c, 'skyfall', { x: tx, y: ty })).toBeNull();
    expect(castSpell(c, w, 'skyfall', { x: tx, y: ty })).toBe(true);
    expect(e.gone || injSum(e.health) > skyfallEffect(0).dmg * 0.3).toBe(true);
    expect(w.things.has(wall.id)).toBe(false);
    expect(w.things.has(tree.id)).toBe(false);
    expect(w.map.tiles[ri]).toBe(TERRAIN_BY_KEY.rockfloor.id);
    expect(Math.max(Math.abs(c.x - tx), Math.abs(c.y - ty))).toBeLessThanOrEqual(1);
  });
});

import { snowable, tickSky } from '../src/sim/weather';
import { isBoundary } from '../src/sim/rooms';
import { AREA_BUILD, AREA_REMOVE, ROOF_BUILT, ROOF_THICK, ROOF_THIN, ROOF_SUPPORT_RANGE, collapseRoofs, roofSafeToRemove, roofSupported, roofSupportLost, setRoof, setRoofArea, withWalls } from '../src/sim/roof';

describe('屋根', () => {
  const setup = (seed: number) => {
    const w = World.create(seed);
    const c = w.colonists[0];
    openGround(w, c, 14);
    w.items.clear();
    for (const o of w.colonists) {
      o.needs.food = o.needs.rest = o.needs.joy = 1;
      for (const k of Object.keys(o.priorities)) o.priorities[k as keyof typeof o.priorities] = 0;
    }
    w.colonists = [c];
    c.priorities.construct = 1;
    for (let i = 0; i < w.roof.length; i++) if (!ROCKY[w.map.tiles[i]]) w.roof[i] = 0;
    w.roofVersion++;
    return { w, c };
  };
  /** (x0,y0) から内寸 iw×ih の壁の部屋（屋根なし） */
  const walls = (w: World, x0: number, y0: number, iw: number, ih: number) => {
    for (let y = y0; y <= y0 + ih + 1; y++)
      for (let x = x0; x <= x0 + iw + 1; x++) if (x === x0 || y === y0 || x === x0 + iw + 1 || y === y0 + ih + 1) w.addThing(x === x0 && y === y0 + 1 ? 'door' : 'wall', x, y);
  };
  const inner = (w: World, x0: number, y0: number, iw: number, ih: number) => {
    const out: number[] = [];
    for (let y = y0 + 1; y <= y0 + ih; y++) for (let x = x0 + 1; x <= x0 + iw; x++) out.push(w.idx(x, y));
    return out;
  };

  it('岩山には最初から岩盤の屋根があり、奥は厚い岩盤', () => {
    const w = World.create(5, undefined, 150);
    let thin = 0, thick = 0, open = 0;
    for (let i = 0; i < w.roof.length; i++) {
      if (ROCKY[w.map.tiles[i]]) {
        if (w.roof[i] === ROOF_THIN) thin++;
        if (w.roof[i] === ROOF_THICK) thick++;
      } else if (w.roof[i]) open++;
    }
    expect(thin).toBeGreaterThan(0);
    expect(thick).toBeGreaterThan(0);
    expect(open).toBe(0);
  });

  it('壁で囲むと屋根ゾーンが自動で置かれ、住人が屋根を張ると屋内になる', () => {
    const { w, c } = setup(901);
    const [x0, y0] = [c.x + 2, c.y - 2];
    walls(w, x0, y0, 3, 3);
    w.step();
    const tiles = inner(w, x0, y0, 3, 3);
    expect(tiles.every((i) => w.roofArea[i] === AREA_BUILD)).toBe(true);
    const wall = w.idx(x0 + 4, y0 + 4), door = w.idx(x0, y0 + 1);
    expect(w.roofArea[wall]).toBe(AREA_BUILD); // 壁（角も）と扉の上にも張る
    expect(w.roofArea[door]).toBe(AREA_BUILD);
    expect(w.roomAt(tiles[0])).toBe(0); // 屋根がないので屋外
    expect(w.enclosedAt(tiles[0])).not.toBe(0);
    run(w, TICKS_PER_HOUR * 3);
    expect(tiles.every((i) => w.roof[i] === ROOF_BUILT)).toBe(true);
    expect(w.roof[wall]).toBe(ROOF_BUILT);
    expect(w.roomAt(tiles[0])).not.toBe(0);
    expect(w.roofTodo.size).toBe(0);
  });

  it('屋根が75%以上で屋内。屋根のないマスは屋内の部屋でも雪が積もり日が差す', () => {
    const { w } = setup(902);
    const [hx, hy] = w.home();
    const [x0, y0] = [hx + 3, hy + 3];
    walls(w, x0, y0, 2, 2); // 4マス
    w.step();
    const tiles = inner(w, x0, y0, 2, 2);
    setRoofArea(w, tiles, AREA_BUILD, false);
    for (const i of tiles.slice(0, 2)) setRoof(w, i, ROOF_BUILT);
    expect(w.roomAt(tiles[0])).toBe(0); // 50%
    setRoof(w, tiles[2], ROOF_BUILT);
    expect(w.roomAt(tiles[0])).not.toBe(0); // 75%
    expect(w.roofed(tiles[3])).toBe(false);
    expect(snowable(w, tiles[3])).toBe(true);
    expect(snowable(w, tiles[0])).toBe(false);
  });

  it('屋根は支えから屋根をたどって5マス（斜めも1マス）まで。浮いた屋根は張らない（柱は通れて、部屋の境界にならない）', () => {
    const { w, c } = setup(903);
    const [cx, cy] = [c.x, c.y];
    const p = w.addThing('pillar', cx + 11, cy);
    expect(THING_BY_KEY.pillar.blocks).toBe(false);
    expect(w.walkable(w.idx(p.x, p.y))).toBe(true);
    expect(isBoundary(w, w.idx(p.x, p.y))).toBe(false);
    const line = [4, 5, 6, 7, 8, 9, 10].map((d) => w.idx(cx + d, cy));
    const floating = w.idx(cx + 8, cy + 2); // 柱からチェビシェフ3だが、間に屋根がない
    expect(roofSupported(w, floating)).toBe(false);
    setRoofArea(w, [...line, floating], AREA_BUILD, true);
    run(w, TICKS_PER_HOUR * 2);
    expect(line.map((i) => w.roof[i])).toEqual([0, 0, 1, 1, 1, 1, 1]); // 柱から1〜5マス
    expect(w.roof[floating]).toBe(0);
    expect(roofSupported(w, w.idx(cx + 7, cy + 1))).toBe(true); // 屋根のとなりなら斜めでも張れる
  });

  it('屋根の途中が切れると、支えから切り離された屋根は崩れる', () => {
    const { w, c } = setup(910);
    c.priorities.construct = 0;
    const [cx, cy] = [c.x, c.y];
    w.addThing('pillar', cx + 6, cy);
    const line = [1, 2, 3, 4, 5].map((d) => w.idx(cx + d, cy));
    for (const i of line) setRoof(w, i, ROOF_BUILT);
    setRoof(w, line[4], 0); // 柱のとなりを外す
    roofSupportLost(w, line[4]);
    w.step();
    expect(line.map((i) => w.roof[i])).toEqual([0, 0, 0, 0, 0]);
  });

  it('取り外しゾーン: 崩落が起きないよう外側から外し、崩れるマスの屋根は外さない', () => {
    const { w, c } = setup(911);
    const [cx, cy] = [c.x, c.y];
    w.addThing('pillar', cx + 6, cy);
    const line = [1, 2, 3, 4, 5].map((d) => w.idx(cx + d, cy));
    for (const i of line) setRoof(w, i, ROOF_BUILT);
    // 真ん中だけ: 外すと先が崩れるので外さない
    expect(roofSafeToRemove(w, line[2])).toBe(false);
    expect(roofSafeToRemove(w, line[0])).toBe(true);
    setRoofArea(w, [line[2]], AREA_REMOVE, true);
    run(w, TICKS_PER_HOUR);
    expect(w.roof[line[2]]).toBe(ROOF_BUILT);
    // 全部: 端から外して、崩落なしで全部なくなる
    setRoofArea(w, line, AREA_REMOVE, true);
    const notes: string[] = [];
    w.onNotice = (t) => notes.push(t);
    run(w, TICKS_PER_HOUR * 2);
    expect(line.map((i) => w.roof[i])).toEqual([0, 0, 0, 0, 0]);
    expect(notes.filter((t) => t.includes('崩れ'))).toEqual([]);
  });

  it('支えがなくなると屋根が崩れ落ち、下にいる者がけがをする', () => {
    const { w, c } = setup(904);
    c.priorities.construct = 0;
    const p = w.addThing('pillar', c.x + 2, c.y);
    const t = w.idx(c.x, c.y);
    setRoof(w, t, ROOF_BUILT);
    w.step();
    expect(w.roof[t]).toBe(ROOF_BUILT);
    w.removeThing(p.id);
    w.step();
    expect(w.roof[t]).toBe(0);
    expect(c.health.injuries.length).toBeGreaterThan(0);
  });

  it('厚い岩盤が崩れると岩山になり、下にいた者は押し潰されるか弾き出される', () => {
    const { w, c } = setup(905);
    const t = w.idx(c.x, c.y);
    w.roof[t] = ROOF_THICK;
    collapseRoofs(w, [t]);
    expect(ROCKY[w.map.tiles[t]]).toBe(true);
    expect(w.colonists.includes(c) ? w.idx(c.x, c.y) !== t : true).toBe(true);
  });

  it('岩山を広く掘ると支えのない岩盤が落ちてくる', () => {
    const { w, c } = setup(906);
    // 15×15 の岩山（屋根つき）を作り、真ん中を 13×13 掘る
    const [x0, y0] = [c.x - 7, c.y - 7];
    for (let y = y0; y < y0 + 15; y++) for (let x = x0; x < x0 + 15; x++) {
      const i = w.idx(x, y);
      w.map.tiles[i] = TERRAIN_BY_KEY.rock.id;
      w.roof[i] = ROOF_THIN;
    }
    c.x = c.fromX = 1;
    c.y = c.fromY = 1;
    for (let y = y0 + 1; y < y0 + 14; y++) for (let x = x0 + 1; x < x0 + 14; x++) w.mineTile(w.idx(x, y));
    w.step();
    const mid = w.idx(x0 + 7, y0 + 7);
    expect(w.roof[mid]).toBe(0); // 真ん中は崩れた
    expect(w.roof[w.idx(x0 + 1, y0 + 1)]).toBe(ROOF_THIN); // 端は岩が支える
  });

  it('屋根取り外しゾーンでは屋根を外す。厚い岩盤は外せない', () => {
    const { w, c } = setup(907);
    const a = w.idx(c.x + 1, c.y), b = w.idx(c.x + 2, c.y), k = w.idx(c.x + 3, c.y);
    w.addThing('wall', c.x + 2, c.y + 2);
    setRoof(w, a, ROOF_BUILT);
    setRoof(w, b, ROOF_THIN);
    w.roof[k] = ROOF_THICK;
    setRoofArea(w, [a, b, k], AREA_REMOVE, true);
    expect(w.roofTodo.has(k)).toBe(false);
    run(w, TICKS_PER_HOUR * 2);
    expect(w.roof[a]).toBe(0);
    expect(w.roof[b]).toBe(0);
    expect(w.roof[k]).toBe(ROOF_THICK);
  });

  it('落雷は屋根の下には落ちない', () => {
    const { w } = setup(909);
    w.roof.fill(1);
    w.sky = { kind: 'thunder', until: w.tick + TICKS_PER_DAY };
    for (let k = 0; k < 3000; k++) tickSky(w);
    expect(w.strikes.length).toBe(0);
    w.roof.fill(0);
    for (let k = 0; k < 3000 && !w.strikes.length; k++) tickSky(w);
    expect(w.strikes.length).toBeGreaterThan(0);
  });

  it('屋根と屋根ゾーンはセーブに残り、古いセーブは囲まれた所に屋根を張った状態になる', () => {
    const { w, c } = setup(908);
    const [x0, y0] = [c.x + 2, c.y - 2];
    walls(w, x0, y0, 2, 2);
    w.step();
    const tiles = inner(w, x0, y0, 2, 2);
    setRoof(w, tiles[0], ROOF_BUILT);
    const d = w.serialize();
    const w2 = World.deserialize(JSON.parse(JSON.stringify(d)));
    expect(w2.roof[tiles[0]]).toBe(ROOF_BUILT);
    expect(w2.roofArea[tiles[1]]).toBe(AREA_BUILD);
    expect(w2.roofTodo.has(tiles[1])).toBe(true);
    const old = JSON.parse(JSON.stringify(d));
    delete old.roof;
    delete old.roofArea;
    old.version = 60;
    const w3 = World.deserialize(old);
    expect(tiles.every((i) => w3.roof[i] === ROOF_BUILT)).toBe(true);
    expect(w3.roof[w.idx(x0, y0)]).toBe(ROOF_BUILT); // 壁の上も
    expect(w3.roomAt(tiles[0])).not.toBe(0);
  });

  it('屋根を張った部屋はロードしても屋内のままで、室温も残る', () => {
    const { w, c } = setup(909);
    const [x0, y0] = [c.x + 2, c.y - 2];
    walls(w, x0, y0, 2, 2);
    w.step();
    const tiles = inner(w, x0, y0, 2, 2);
    for (const i of withWalls(w, tiles)) setRoof(w, i, ROOF_BUILT);
    const r = w.roomAt(tiles[0]);
    expect(r).not.toBe(0);
    w.roomTemps.set(r, 31);
    const w2 = World.deserialize(JSON.parse(JSON.stringify(w.serialize())));
    const r2 = w2.roomAt(tiles[0]);
    expect(r2).not.toBe(0);
    expect(w2.roomTemps.get(r2)).toBe(31);
  });
});
