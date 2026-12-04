import { BIOME_BY_KEY } from '../data/biomes';
import { ANIMALS, ANIMAL_BY_KEY, ANIMAL_NAMES, GAME_ANIMALS, GRAZE_PER_DAY, HUNGRY } from '../data/animals';
import { corpseKey } from '../data/items';
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { TICKS_PER_DAY, toCalendar } from '../core/time';
import type { World } from './world';

export interface Animal {
  id: number;
  def: string;
  name: string;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  moveProgress: number;
  stepTicks: number;
  path: number[];
  tame: boolean;
  food: number;
  produce: number; // 0..1 で産物ができる
  idle: number;
  leaveAt: number; // 野生: この時刻を過ぎたら去る
  exit: number; // 野生: 去る先のタイル
  heldBy: number; // 作業中の住人ID（0 = なし）
  tameWanted: boolean; // 手なずけ指定
  trough?: number; // 食べに向かっている餌箱のID
  gone?: boolean;
  emote?: { text: string; until: number } | null;
  /** 体力（省略 = 満タン） */
  hp?: number;
  /** 狩猟指定 */
  huntWanted?: boolean;
  /** 撃たれて逃げている（この tick まで） */
  fleeUntil?: number;
}

/** 草を食べられる場所か（家畜は放牧地の中だけ。野生はどこでも） */
export function canGraze(w: World, a: Animal): boolean {
  const i = w.idx(a.x, a.y);
  if ((TERRAINS[w.map.tiles[i]].fertility ?? 0) <= 0) return false;
  return !a.tame || w.isPasture(i);
}

export function grazeRate(w: World): number {
  return GRAZE_PER_DAY[toCalendar(w.tick).season] / TICKS_PER_DAY;
}

function nearestTrough(w: World, a: Animal) {
  let best = null, bestD = Infinity;
  for (const th of w.things.values()) {
    if (th.bp || !THING_BY_KEY[th.def].trough || (th.feed ?? 0) <= 0.05) continue;
    const d = Math.hypot(th.x - a.x, th.y - a.y);
    if (d < bestD) (bestD = d), (best = th);
  }
  return best;
}

const TICKS_PER_TILE = 22;
const STAY_DAYS = 1.5;

function edgeTile(w: World, side: number): number | null {
  for (let k = 0; k < 40; k++) {
    const r = w.rng.int(side < 2 ? w.width : w.height);
    const [x, y] = side === 0 ? [r, 0] : side === 1 ? [r, w.height - 1] : side === 2 ? [0, r] : [w.width - 1, r];
    const i = w.idx(x, y);
    if (w.walkable(i)) return i;
  }
  return null;
}

/** 野良家畜の迷い込み（マップ端から入ってきて、しばらくすると反対側へ去る） */
export function spawnStray(w: World, defKey?: string): Animal | null {
  const side = w.rng.int(4);
  const entry = edgeTile(w, side);
  const exit = edgeTile(w, side ^ 1);
  if (entry === null || exit === null) return null;
  const def = defKey ? ANIMAL_BY_KEY[defKey] : ANIMAL_BY_KEY[w.rng.pick(BIOME_BY_KEY[w.biome]?.animals ?? ANIMALS.map((a) => a.key))];
  const [x, y] = w.xy(entry);
  const a: Animal = {
    id: w.nextId++, def: def.key, name: '', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    tame: false, food: 0.8, produce: 0, idle: 0, leaveAt: w.tick + STAY_DAYS * TICKS_PER_DAY, exit, heldBy: 0, tameWanted: false,
  };
  // 拠点のほうへ寄ってくる
  const home = w.home();
  const p = w.path(entry, w.idx(home[0], home[1]), true);
  if (p) a.path = p.slice(0, Math.max(1, p.length - 6));
  w.animals.push(a);
  w.onLog(`野良の${def.name}が迷い込んできた！${w.isResearched('husbandry') ? '（タップして手なずけ指定できます）' : '（「牧畜」の研究で手なずけられます）'}`);
  return a;
}

/** 野生の獲物の群れ（1〜3頭）がマップ端から入ってくる。数日いて去っていく */
const GAME_STAY_DAYS = 4;
export function spawnGame(w: World, defKey?: string): Animal[] {
  const side = w.rng.int(4);
  const def = ANIMAL_BY_KEY[defKey ?? w.rng.pick(GAME_ANIMALS)];
  const n = def.key === 'deer' ? 1 + w.rng.int(2) : 1 + w.rng.int(3);
  const out: Animal[] = [];
  for (let k = 0; k < n; k++) {
    const entry = edgeTile(w, side);
    const exit = edgeTile(w, side ^ 1);
    if (entry === null || exit === null) continue;
    const [x, y] = w.xy(entry);
    const a: Animal = {
      id: w.nextId++, def: def.key, name: '', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
      tame: false, food: 0.8, produce: 0, idle: w.rng.int(200), leaveAt: w.tick + GAME_STAY_DAYS * TICKS_PER_DAY, exit, heldBy: 0, tameWanted: false,
    };
    // マップの内側へ少し入ってくる
    const [cx, cy] = [w.width >> 1, w.height >> 1];
    const tx = Math.round(x + (cx - x) * 0.35 + w.rng.int(9) - 4), ty = Math.round(y + (cy - y) * 0.35 + w.rng.int(9) - 4);
    if (w.inBounds(tx, ty) && w.walkable(w.idx(tx, ty))) {
      const p = w.path(entry, w.idx(tx, ty), false);
      if (p) a.path = p;
    }
    w.animals.push(a);
    out.push(a);
  }
  if (out.length) w.onLog(`🦌 ${def.name}${out.length > 1 ? `の群れ（${out.length}頭）` : ''}が現れた（タップして狩猟指定できます）`);
  return out;
}

/** 狩猟などで傷を負う。0になったら死んで死体が残る。生きていれば逃げ出す */
export function hurtAnimal(w: World, a: Animal, dmg: number, from?: { x: number; y: number }): void {
  const def = ANIMAL_BY_KEY[a.def];
  a.hp = Math.max(0, (a.hp ?? def.hp) - dmg);
  a.emote = { text: `-${dmg}`, until: w.tick + 40 };
  if (a.hp <= 0) return killAnimal(w, a);
  a.heldBy = 0;
  a.fleeUntil = w.tick + 600;
  if (from) fleeFrom(w, a, from);
}
function fleeFrom(w: World, a: Animal, from: { x: number; y: number }): void {
  const dx = a.x - from.x, dy = a.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  for (let k = 0; k < 4; k++) {
    const x = Math.round(a.x + (dx / len) * 8 + w.rng.int(5) - 2), y = Math.round(a.y + (dy / len) * 8 + w.rng.int(5) - 2);
    if (!w.inBounds(x, y) || !w.walkable(w.idx(x, y))) continue;
    const p = w.path(w.idx(a.x, a.y), w.idx(x, y), false);
    if (p) return void (a.path = p.slice(0, 10));
  }
}
export function killAnimal(w: World, a: Animal): void {
  const def = ANIMAL_BY_KEY[a.def];
  a.gone = true;
  a.hp = 0;
  w.dropCorpse(a.x, a.y, corpseKey(a.def));
  w.onLog(`${a.tame ? a.name : def.name}が仕留められた`);
}

export function tameAnimal(w: World, a: Animal): void {
  a.tame = true;
  a.tameWanted = false;
  const used = new Set(w.animals.map((o) => o.name));
  a.name = ANIMAL_NAMES.find((n) => !used.has(n)) ?? `${ANIMAL_BY_KEY[a.def].name}${a.id}`;
}

export function tickAnimal(a: Animal, w: World): void {
  const def = ANIMAL_BY_KEY[a.def];
  if (a.emote && a.emote.until <= w.tick) a.emote = null;
  a.food = Math.max(0, a.food - 1 / TICKS_PER_DAY);
  // 撃たれた傷は少しずつ治る
  if (a.hp !== undefined && w.tick % 600 === a.id % 600) {
    a.hp = Math.min(def.hp, a.hp + def.hp * 0.02);
    if (a.hp >= def.hp) delete a.hp;
  }
  // おなかがすいていると産物は育たない（死にはしない）
  if (a.tame && a.food >= HUNGRY && def.produce) {
    a.produce = Math.min(1, a.produce + 1 / (def.produce.days * TICKS_PER_DAY));
    if (a.produce >= 1 && def.produce.mode === 'auto') {
      w.dropItem(a.x, a.y, def.produce.item, def.produce.count);
      a.produce = 0;
    }
  }
  // 作業されている間はじっとしている
  if (a.heldBy) {
    const c = w.colonists.find((c) => c.id === a.heldBy);
    if (c?.job?.targetId === a.id) return;
    a.heldBy = 0;
  }
  if (a.moveProgress < 1) {
    a.moveProgress = Math.min(1, a.moveProgress + def.moveSpeed / a.stepTicks);
    return;
  }
  if (a.path.length) {
    const next = a.path[0];
    if (!w.walkable(next)) {
      a.path = [];
      return;
    }
    a.path.shift();
    const [nx, ny] = w.xy(next);
    a.stepTicks = TICKS_PER_TILE * (nx !== a.x && ny !== a.y ? Math.SQRT2 : 1) * w.cost(next);
    a.fromX = a.x;
    a.fromY = a.y;
    a.x = nx;
    a.y = ny;
    a.moveProgress = 0;
    return;
  }
  // 餌箱に着いたら食べる
  if (a.trough !== undefined) {
    const th = w.things.get(a.trough);
    a.trough = undefined;
    if (th && Math.max(Math.abs(th.x - a.x), Math.abs(th.y - a.y)) <= 1 && (th.feed ?? 0) > 0) {
      const eat = Math.min(1 - a.food, th.feed!);
      th.feed! -= eat;
      a.food += eat;
      w.version++;
      a.idle = 60;
      return;
    }
  }
  // 草を食む（放牧地の中・季節で量が変わる）
  if (canGraze(w, a)) a.food = Math.min(1, a.food + grazeRate(w));

  // 家畜はおなかがすいたら餌箱へ
  if (a.tame && a.food < 0.5 && w.tick % 60 === a.id % 60) {
    const th = nearestTrough(w, a);
    if (th) {
      const p = w.path(w.idx(a.x, a.y), w.idx(th.x, th.y), true);
      if (p) {
        a.path = p;
        a.trough = th.id;
        return;
      }
    }
  }

  if (!a.tame && w.tick >= a.leaveAt && !a.tameWanted && !a.huntWanted) {
    if (w.idx(a.x, a.y) === a.exit || a.x === 0 || a.y === 0 || a.x === w.width - 1 || a.y === w.height - 1) {
      a.gone = true;
      w.onLog(`${def.name}は去っていった`);
      return;
    }
    const p = w.path(w.idx(a.x, a.y), a.exit, false);
    if (!p) a.gone = true;
    else a.path = p;
    return;
  }
  if (a.idle > 0) {
    a.idle--;
    return;
  }
  // 撃たれたばかりの獲物は近くの住人から逃げ続ける
  if ((a.fleeUntil ?? 0) > w.tick) {
    let near: { x: number; y: number } | null = null, nd = 14;
    for (const c of w.colonists) {
      const d = Math.hypot(c.x - a.x, c.y - a.y);
      if (d < nd) (nd = d), (near = c);
    }
    if (near) {
      fleeFrom(w, a, near);
      if (a.path.length) return;
    }
  }
  a.idle = 120 + w.rng.int(400);
  const target = wanderTarget(a, w);
  if (target !== null) {
    const p = w.path(w.idx(a.x, a.y), target, false);
    if (p) a.path = p.slice(0, 12);
  }
}

function wanderTarget(a: Animal, w: World): number | null {
  if (a.tame) {
    const pasture = w.pastureTiles();
    if (pasture.length) {
      // 放牧地から出ていたら戻る
      return w.rng.pick(pasture);
    }
    const [hx, hy] = w.home();
    const x = hx + w.rng.int(13) - 6, y = hy + w.rng.int(13) - 6;
    return w.inBounds(x, y) && w.walkable(w.idx(x, y)) ? w.idx(x, y) : null;
  }
  const x = a.x + w.rng.int(11) - 5, y = a.y + w.rng.int(11) - 5;
  return w.inBounds(x, y) && w.walkable(w.idx(x, y)) ? w.idx(x, y) : null;
}
