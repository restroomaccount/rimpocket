import { BIOME_BY_KEY } from '../data/biomes';
import { ANIMALS, ANIMAL_BY_KEY, ANIMAL_NAMES, GAME_ANIMALS, GRAZE_PER_DAY, HUNGRY, grazes, type AnimalDef } from '../data/animals';
import { healthCanGetUp, healthDown, injureHealth, newHealth, partName, pickPart, tickHealth, type Health, type WoundKind } from './health';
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
  /** 手なずけに失敗した後、この tick まで次を試さない */
  tameRetryAt?: number;
  trough?: number; // 食べに向かっている餌箱のID
  gone?: boolean;
  emote?: { text: string; until: number } | null;
  /** 体（部位ごとの怪我・出血） */
  health: Health;
  /** ダウンしている（動けない） */
  downed?: boolean;
  /** トドメを刺す指定（ダウン中の野生動物） */
  finishWanted?: boolean;
  /** 狩猟指定 */
  huntWanted?: boolean;
  /** 撃たれて逃げている（この tick まで） */
  fleeUntil?: number;
}

/** 草を食べられる場所か（家畜は放牧地の中だけ。野生はどこでも） */
export function canGraze(w: World, a: Animal): boolean {
  if (!grazes(ANIMAL_BY_KEY[a.def].diet)) return false;
  const i = w.idx(a.x, a.y);
  if ((TERRAINS[w.map.tiles[i]].fertility ?? 0) <= 0) return false;
  return !a.tame || w.isPasture(i);
}

export function grazeRate(w: World): number {
  return GRAZE_PER_DAY[toCalendar(w.tick).season] / TICKS_PER_DAY;
}

/** 餌箱にその動物が食べられる餌がどれだけあるか（草食=野菜、肉食=肉、雑食=どちらも） */
export function troughFood(d: AnimalDef, th: { feed?: number; meatFeed?: number }): number {
  const veg = d.diet === 'carnivore' ? 0 : th.feed ?? 0;
  const meat = d.diet === 'herbivore' ? 0 : th.meatFeed ?? 0;
  return veg + meat;
}
function nearestTrough(w: World, a: Animal) {
  let best = null, bestD = Infinity;
  const def = ANIMAL_BY_KEY[a.def];
  for (const th of w.things.values()) {
    if (th.bp || !THING_BY_KEY[th.def].trough || troughFood(def, th) <= 0.05) continue;
    const d = Math.hypot(th.x - a.x, th.y - a.y);
    if (d < bestD) (bestD = d), (best = th);
  }
  return best;
}

const TICKS_PER_TILE = 22;
const HEALTH_INTERVAL = 60;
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
    health: newHealth(def.body, def.bodySize),
  };
  // 拠点のほうへ寄ってくる
  const home = w.home();
  const p = w.path(entry, w.idx(home[0], home[1]), true);
  if (p) a.path = p.slice(0, Math.max(1, p.length - 6));
  w.animals.push(a);
  w.onLog(`野良の${def.name}が迷い込んできた！（タップして手なずけ指定できます。必要な動物スキル Lv${def.tameLevel}）`);
  return a;
}

/** 野生の獲物の群れ（1〜3頭）がマップ端から入ってくる。数日いて去っていく */
const GAME_STAY_DAYS = 4;
export function spawnGame(w: World, defKey?: string): Animal[] {
  const side = w.rng.int(4);
  const def = ANIMAL_BY_KEY[defKey ?? w.rng.pick(GAME_ANIMALS)];
  const n = def.bodySize >= 0.9 ? 1 + w.rng.int(2) : 1 + w.rng.int(3);
  const out: Animal[] = [];
  for (let k = 0; k < n; k++) {
    const entry = edgeTile(w, side);
    const exit = edgeTile(w, side ^ 1);
    if (entry === null || exit === null) continue;
    const [x, y] = w.xy(entry);
    const a: Animal = {
      id: w.nextId++, def: def.key, name: '', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
      tame: false, food: 0.8, produce: 0, idle: w.rng.int(200), leaveAt: w.tick + GAME_STAY_DAYS * TICKS_PER_DAY, exit, heldBy: 0, tameWanted: false,
      health: newHealth(def.body, def.bodySize),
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

/** 狩猟などで傷を負う。急所が壊れたり血が尽きたら死んで死体が残る。痛みがひどいとダウン、動ければ逃げ出す */
export function hurtAnimal(w: World, a: Animal, dmg: number, from?: { x: number; y: number }, kind: WoundKind = 'cut'): void {
  const def = ANIMAL_BY_KEY[a.def];
  const r = injureHealth(a.health, pickPart(a.health, w.rng.next()), kind, dmg);
  a.emote = { text: r.lost ? `-${dmg} ${partName(a.health, r.part)}` : `-${dmg}`, until: w.tick + (r.lost ? 100 : 40) };
  if (r.fatal) return killAnimal(w, a, `${a.tame ? a.name : def.name}は${partName(a.health, r.part)}に致命傷を負った`);
  if (healthDown(a.health)) return downAnimal(w, a);
  a.heldBy = 0;
  a.fleeUntil = w.tick + 600;
  if (from) fleeFrom(w, a, from);
}
export function downAnimal(w: World, a: Animal): void {
  if (a.downed) return;
  a.downed = true;
  a.path = [];
  a.heldBy = 0;
  a.trough = undefined;
  const def = ANIMAL_BY_KEY[a.def];
  w.onLog(`${a.tame ? a.name : def.name}が倒れて動けなくなった${a.tame ? '' : '（タップでトドメを指定できます）'}`);
  w.version++;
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
export function killAnimal(w: World, a: Animal, msg?: string): void {
  if (a.gone) return;
  const def = ANIMAL_BY_KEY[a.def];
  a.gone = true;
  w.dropCorpse(a.x, a.y, corpseKey(a.def), a.tame ? a.name : undefined);
  w.onLog(msg ?? `${a.tame ? a.name : def.name}が仕留められた`);
  w.version++;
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
  // 出血・傷の治り。血が尽きたら死ぬ。ダウンから回復したら起き上がる
  if (w.tick % HEALTH_INTERVAL === a.id % HEALTH_INTERVAL && (a.health.injuries.length || a.health.blood < 1)) {
    if (tickHealth(a.health, HEALTH_INTERVAL, 1) === 'bled') return killAnimal(w, a, `${a.tame ? a.name : def.name}は血を流しすぎて死んでしまった`);
    if (!a.downed && healthDown(a.health)) downAnimal(w, a);
    else if (a.downed && healthCanGetUp(a.health)) {
      a.downed = false;
      a.finishWanted = false;
      w.version++;
    }
  }
  if (a.downed) return;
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
    if (th && Math.max(Math.abs(th.x - a.x), Math.abs(th.y - a.y)) <= 1 && troughFood(def, th) > 0) {
      // 野菜を先に（肉食は肉だけ）
      let want = 1 - a.food;
      for (const k of def.diet === 'carnivore' ? (['meatFeed'] as const) : def.diet === 'herbivore' ? (['feed'] as const) : (['feed', 'meatFeed'] as const)) {
        const eat = Math.min(want, th[k] ?? 0);
        if (eat <= 0) continue;
        th[k] = (th[k] ?? 0) - eat;
        a.food += eat;
        want -= eat;
      }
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
