import { BIOME_BY_KEY } from '../data/biomes';
import { ANIMALS, ANIMAL_BY_KEY, ANIMAL_NAMES, GRAZE_PER_DAY, HUNGRY, WILD_POP_BY_SEASON, WILD_STAY_DAYS, grazes, habitatWeight, type AnimalDef } from '../data/animals';
import { healthCanGetUp, healthDown, injureHealth, newHealth, partName, pickPart, tickHealth, type Health, type WoundKind } from './health';
import { corpseKey } from '../data/items';
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { TICKS_PER_DAY, toCalendar } from '../core/time';
import { statsOf } from './combat';
import type { Colonist } from './types';
import type { Enemy } from './enemies';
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
  /** 攻撃の間隔（0で攻撃できる） */
  cooldown?: number;
  /** 怒って反撃している相手（住人・敵・動物のID）と、怒りが収まる tick */
  angryAt?: number;
  angryUntil?: number;
  /** 捕食者が狙っている獲物（動物のID） */
  preyId?: number;
  /** 家畜が戦っている敵のID */
  fightId?: number;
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

function newAnimal(w: World, def: AnimalDef, at: number, exit: number, stayDays: number): Animal {
  const [x, y] = w.xy(at);
  return {
    id: w.nextId++, def: def.key, name: '', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    tame: false, food: 0.6 + w.rng.next() * 0.3, produce: 0, idle: w.rng.int(200), leaveAt: w.tick + stayDays * TICKS_PER_DAY, exit, heldBy: 0, tameWanted: false,
    health: newHealth(def.body, def.bodySize),
  };
}

/** このバイオーム・季節に出てくる動物を、出やすさの重みで1種えらぶ */
export function pickWildSpecies(w: World, filter: (d: AnimalDef) => boolean = () => true): AnimalDef | null {
  const season = toCalendar(w.tick).season;
  const cands = ANIMALS.filter(filter).map((d) => [d, habitatWeight(d, w.biome, season)] as const).filter(([, wt]) => wt > 0);
  const total = cands.reduce((s, [, wt]) => s + wt, 0);
  if (total <= 0) return null;
  let r = w.rng.next() * total;
  for (const [d, wt] of cands) if ((r -= wt) <= 0) return d;
  return cands[cands.length - 1][0];
}

/** 家畜向きの動物（産物のある種）がはぐれて迷い込んでくる（拠点のほうへ寄ってくる） */
export function spawnStray(w: World, defKey?: string): Animal | null {
  const side = w.rng.int(4);
  const entry = edgeTile(w, side);
  const exit = edgeTile(w, side ^ 1);
  if (entry === null || exit === null) return null;
  const def = defKey ? ANIMAL_BY_KEY[defKey] : pickWildSpecies(w, (d) => !!d.produce) ?? ANIMAL_BY_KEY.piyo;
  const a = newAnimal(w, def, entry, exit, STAY_DAYS);
  const home = w.home();
  const p = w.path(entry, w.idx(home[0], home[1]), true, false);
  if (p) a.path = p.slice(0, Math.max(1, p.length - 6));
  w.animals.push(a);
  w.onLog(`はぐれた${def.name}が迷い込んできた！（タップして手なずけ指定できます。必要な動物スキル Lv${def.tameLevel}）`);
  return a;
}

/**
 * 野生の動物の群れがマップ端から入ってくる。数日（WILD_STAY_DAYS）いて、端から出ていく。
 * inside: マップの中にすでにいる状態で置く（開拓をはじめたとき）
 */
export function spawnHerd(w: World, defKey?: string, inside = false): Animal[] {
  const def = defKey ? ANIMAL_BY_KEY[defKey] : pickWildSpecies(w);
  if (!def) return [];
  const side = w.rng.int(4);
  const n = def.herd[0] + w.rng.int(def.herd[1] - def.herd[0] + 1);
  const [lo, hi] = WILD_STAY_DAYS;
  const stay = inside ? 0.5 + w.rng.next() * (hi - 0.5) : lo + w.rng.next() * (hi - lo);
  // 群れの集まる場所（マップの内側）
  let center: number | null = null;
  for (let k = 0; k < 30 && center === null; k++) {
    const x = 6 + w.rng.int(w.width - 12), y = 6 + w.rng.int(w.height - 12);
    if (w.walkable(w.idx(x, y)) && Math.hypot(x - w.home()[0], y - w.home()[1]) > (inside ? 14 : 0)) center = w.idx(x, y);
  }
  if (center === null) return [];
  const [cx, cy] = w.xy(center);
  const out: Animal[] = [];
  for (let k = 0; k < n; k++) {
    const exit = edgeTile(w, w.rng.int(4));
    if (exit === null) continue;
    let at: number | null = inside ? null : edgeTile(w, side);
    if (inside) {
      for (let t = 0; t < 10 && at === null; t++) {
        const x = cx + w.rng.int(5) - 2, y = cy + w.rng.int(5) - 2;
        if (w.inBounds(x, y) && w.walkable(w.idx(x, y))) at = w.idx(x, y);
      }
    }
    if (at === null) continue;
    const a = newAnimal(w, def, at, exit, stay);
    if (!inside) {
      const tx = cx + w.rng.int(7) - 3, ty = cy + w.rng.int(7) - 3;
      const p = w.inBounds(tx, ty) && w.walkable(w.idx(tx, ty)) ? w.path(at, w.idx(tx, ty), false, false) : null;
      if (p) a.path = p;
    }
    w.animals.push(a);
    out.push(a);
  }
  if (out.length && !inside) {
    const what = `${def.name}${out.length > 1 ? `の群れ（${out.length}頭）` : ''}`;
    w.onLog(def.predator && def.bodySize >= 0.8 ? `⚠ ${what}が現れた（攻撃すると反撃してくることがあります）` : `🐾 ${what}が現れた`);
  }
  return out;
}

/** 今日の野生の動物の数の目安（季節とバイオームで変わり、日ごとにばらつく） */
export function wildTargetToday(w: World): number {
  const base = WILD_POP_BY_SEASON[toCalendar(w.tick).season] * (BIOME_BY_KEY[w.biome]?.fauna ?? 1);
  return Math.max(1, Math.round(base * (0.75 + w.rng.next() * 0.5)));
}

/** 1時間ごと: 野生の動物が目安より少なければ、ときどき新しい群れがやってくる */
export function tickWildlife(w: World): void {
  const day = Math.floor(w.tick / TICKS_PER_DAY);
  if (w.wildDay !== day) {
    w.wildDay = day;
    w.wildTarget = wildTargetToday(w);
  }
  const wild = w.animals.filter((a) => !a.tame).length;
  if (wild < w.wildTarget && w.rng.next() < 0.4) spawnHerd(w);
}

/** 開拓をはじめたときにマップにいる動物 */
export function populateWild(w: World): void {
  w.wildDay = Math.floor(w.tick / TICKS_PER_DAY);
  w.wildTarget = wildTargetToday(w);
  const goal = Math.round(w.wildTarget * 0.7);
  for (let k = 0; k < 20 && w.animals.filter((a) => !a.tame).length < goal; k++) spawnHerd(w, undefined, true);
}

/** 攻撃してきた相手（住人・敵・動物） */
export type Attacker = { id: number; x: number; y: number };

/**
 * 傷を負う。急所が壊れたり血が尽きたら死んで死体が残る。痛みがひどいとダウン。
 * 動ければ、気性しだいで反撃してくる（怒る）か逃げ出す。家畜は敵に襲われたら戦える種なら戦う
 */
export function hurtAnimal(w: World, a: Animal, dmg: number, from?: Attacker, kind: WoundKind = 'cut'): void {
  const def = ANIMAL_BY_KEY[a.def];
  const r = injureHealth(a.health, pickPart(a.health, w.rng.next()), kind, dmg);
  a.emote = { text: r.lost ? `-${dmg} ${partName(a.health, r.part)}` : `-${dmg}`, until: w.tick + (r.lost ? 100 : 40) };
  if (r.fatal) return killAnimal(w, a, `${animalName(a)}は${partName(a.health, r.part)}に致命傷を負った`);
  if (healthDown(a.health)) return downAnimal(w, a);
  a.heldBy = 0;
  if (!from) return;
  // すでに怒っていれば相手を変えずに戦い続ける
  if ((a.angryUntil ?? 0) > w.tick || a.fightId) return;
  const isEnemy = w.enemies.some((e) => e.id === from.id);
  if (a.tame) {
    if (isEnemy && fights(def)) a.fightId = from.id;
    else (a.fleeUntil = w.tick + 600), fleeFrom(w, a, from);
    return;
  }
  if (w.rng.next() < def.revenge) {
    a.angryAt = from.id;
    a.angryUntil = w.tick + TICKS_PER_DAY / 2;
    a.path = [];
    a.preyId = undefined;
    a.emote = { text: '💢', until: w.tick + 200 };
    const c = w.colonists.find((c) => c.id === from.id);
    if (c) w.notice(`💢 ${def.name}が怒って${c.name}に反撃してきた！`);
    return;
  }
  a.fleeUntil = w.tick + 600;
  fleeFrom(w, a, from);
}
/** 家畜として敵と戦う気性か（反撃しやすい種・大きい種） */
export function fights(d: AnimalDef): boolean {
  return d.revenge >= 0.3 || d.attack.damage >= 10;
}
export function animalName(a: Animal): string {
  return a.tame ? a.name : ANIMAL_BY_KEY[a.def].name;
}
/** 住人に敵意を向けている野生の動物か（怒って反撃中） */
export function isHostileAnimal(w: World, a: Animal): boolean {
  return !a.tame && !a.downed && !a.gone && (a.angryUntil ?? 0) > w.tick && w.colonists.some((c) => c.id === a.angryAt);
}

type Target = { kind: 'colonist'; u: Colonist } | { kind: 'enemy'; u: Enemy } | { kind: 'animal'; u: Animal };
function findTarget(w: World, id: number): Target | null {
  const c = w.colonists.find((c) => c.id === id);
  if (c) return c.downed || c.carriedBy ? null : { kind: 'colonist', u: c };
  const e = w.enemies.find((e) => e.id === id);
  if (e) return e.state === 'raid' || e.state === 'flee' ? { kind: 'enemy', u: e } : null;
  const o = w.animals.find((o) => o.id === id);
  if (o) return o.gone || o.downed ? null : { kind: 'animal', u: o };
  return null;
}

/** 動物の格闘の一撃（きば・つめ・けり） */
export function animalAttack(w: World, a: Animal, t: Target): void {
  const atk = ANIMAL_BY_KEY[a.def].attack;
  a.cooldown = atk.cooldown;
  w.effects.push({ x1: a.x, y1: a.y, x2: t.u.x, y2: t.u.y, kind: 'melee', until: w.tick + 14 });
  const st = t.kind === 'animal' ? null : statsOf(t.u);
  if (w.rng.next() > 0.8 * (1 - (st?.evasion ?? 0))) {
    t.u.emote = { text: 'ミス', until: w.tick + 40 };
    return;
  }
  const armor = atk.wound === 'burn' ? (st?.armor ?? 0) * 0.5 : st?.armor ?? 0;
  const dmg = Math.max(1, Math.round(atk.damage * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
  if (t.kind === 'animal') return hurtAnimal(w, t.u, dmg, a, atk.wound);
  t.u.emote = { text: `-${dmg}`, until: w.tick + 40 };
  if (t.kind === 'colonist') w.hurtColonist(t.u, dmg, atk.wound);
  else w.hurtEnemy(t.u, dmg, atk.wound);
}

/** 相手に近づいて、届けば攻撃する。相手がいなくなったら false */
function chaseAndAttack(w: World, a: Animal, id: number): boolean {
  const t = findTarget(w, id);
  if (!t) return false;
  const d = Math.max(Math.abs(t.u.x - a.x), Math.abs(t.u.y - a.y));
  if (d <= 1) {
    a.path = [];
    if ((a.cooldown ?? 0) <= 0) animalAttack(w, a, t);
    return true;
  }
  if (a.path.length && w.tick % 30 !== a.id % 30) return true;
  const p = w.path(w.idx(a.x, a.y), w.idx(t.u.x, t.u.y), true, a.tame);
  if (!p) return false;
  a.path = p.slice(0, 3);
  return true;
}

/** 捕食者: おなかがすいていたら近くの小さい野生の動物を狙う */
function findPrey(w: World, a: Animal): Animal | null {
  const def = ANIMAL_BY_KEY[a.def];
  let best: Animal | null = null, bestD = 16;
  for (const o of w.animals) {
    if (o === a || o.tame || o.gone || o.def === a.def) continue;
    if (ANIMAL_BY_KEY[o.def].bodySize > def.bodySize * 0.8) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d < bestD) (bestD = d), (best = o);
  }
  return best;
}

export function downAnimal(w: World, a: Animal): void {
  if (a.downed) return;
  a.downed = true;
  a.path = [];
  a.heldBy = 0;
  a.trough = undefined;
  const def = ANIMAL_BY_KEY[a.def];
  a.angryUntil = a.preyId = a.fightId = undefined;
  w.onLog(`${a.tame ? a.name : def.name}が倒れて動けなくなった${a.tame ? '' : '（タップでトドメを指定できます）'}`);
  w.version++;
}
function fleeFrom(w: World, a: Animal, from: { x: number; y: number }): void {
  const dx = a.x - from.x, dy = a.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  for (let k = 0; k < 4; k++) {
    const x = Math.round(a.x + (dx / len) * 8 + w.rng.int(5) - 2), y = Math.round(a.y + (dy / len) * 8 + w.rng.int(5) - 2);
    if (!w.inBounds(x, y) || !w.walkable(w.idx(x, y))) continue;
    const p = w.path(w.idx(a.x, a.y), w.idx(x, y), false, a.tame);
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
  if (a.cooldown) a.cooldown--;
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
  // 戦い・捕食（反撃・家畜の防衛・狩り）
  const busy = combatTick(w, a);
  if (a.path.length) {
    const next = a.path[0];
    if (!w.canStep(next, a.tame)) {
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
  if (busy) return;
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
      const p = w.path(w.idx(a.x, a.y), w.idx(th.x, th.y), true, a.tame);
      if (p) {
        a.path = p;
        a.trough = th.id;
        return;
      }
    }
  }

  if (!a.tame && w.tick >= a.leaveAt && !a.tameWanted && !a.huntWanted) {
    // マップの端から出ていく
    if (w.idx(a.x, a.y) === a.exit || a.x === 0 || a.y === 0 || a.x === w.width - 1 || a.y === w.height - 1) {
      a.gone = true;
      w.onLog(`${def.name}は去っていった`);
      return;
    }
    const p = w.path(w.idx(a.x, a.y), a.exit, false, a.tame);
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
    const p = w.path(w.idx(a.x, a.y), target, false, a.tame);
    if (p) a.path = p.slice(0, 12);
  }
}

/** 戦い・捕食の判断。戦っている間は true（ふだんの行動をしない） */
function combatTick(w: World, a: Animal): boolean {
  const def = ANIMAL_BY_KEY[a.def];
  // 怒って反撃している
  if (a.angryAt && (a.angryUntil ?? 0) > w.tick) {
    if (chaseAndAttack(w, a, a.angryAt)) return true;
    // 相手の住人が倒れたら、近くのほかの住人へ
    if (w.colonists.some((c) => c.id === a.angryAt)) {
      let next: Colonist | null = null, nd = 10;
      for (const c of w.colonists) {
        if (c.downed || c.carriedBy) continue;
        const d = Math.hypot(c.x - a.x, c.y - a.y);
        if (d < nd) (nd = d), (next = c);
      }
      if (next) {
        a.angryAt = next.id;
        return true;
      }
    }
    a.angryAt = a.angryUntil = undefined;
    a.emote = { text: '…', until: w.tick + 100 };
    return false;
  }
  if (a.angryAt) a.angryAt = a.angryUntil = undefined;
  // 家畜: 近くの敵と戦う（戦わない種は逃げる）
  if (a.tame && (a.fightId || (w.enemies.length && w.tick % 30 === a.id % 30))) {
    if (a.fightId && chaseAndAttack(w, a, a.fightId)) return true;
    a.fightId = undefined;
    let near: Enemy | null = null, nd = 7;
    for (const e of w.enemies) {
      if (e.state !== 'raid') continue;
      const d = Math.hypot(e.x - a.x, e.y - a.y);
      if (d < nd) (nd = d), (near = e);
    }
    if (near) {
      if (fights(def)) {
        a.fightId = near.id;
        a.emote = { text: '！', until: w.tick + 100 };
        return chaseAndAttack(w, a, near.id);
      }
      if ((a.fleeUntil ?? 0) <= w.tick) {
        a.fleeUntil = w.tick + 300;
        fleeFrom(w, a, near);
      }
    }
  }
  // 捕食者の狩り
  if (def.predator && !a.tame) {
    if (a.preyId) {
      const prey = w.animals.find((o) => o.id === a.preyId && !o.gone);
      if (!prey || prey.tame) {
        a.preyId = undefined;
        return false;
      }
      if (Math.max(Math.abs(prey.x - a.x), Math.abs(prey.y - a.y)) <= 1) {
        a.path = [];
        if ((a.cooldown ?? 0) <= 0) {
          animalAttack(w, a, { kind: 'animal', u: prey });
          if (prey.gone) {
            a.food = 1;
            a.preyId = undefined;
            a.idle = 600;
            w.onLog(`${def.name}が${ANIMAL_BY_KEY[prey.def].name}を仕留めて食べた`);
          }
        }
        return true;
      }
      if (!a.path.length || w.tick % 30 === a.id % 30) {
        const p = w.path(w.idx(a.x, a.y), w.idx(prey.x, prey.y), true, a.tame);
        if (!p) a.preyId = undefined;
        else a.path = p.slice(0, 3);
      }
      return !!a.preyId;
    }
    if (a.food < 0.35 && w.tick % 120 === a.id % 120) {
      const prey = findPrey(w, a);
      if (prey) {
        a.preyId = prey.id;
        return true;
      }
    }
  }
  return false;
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
