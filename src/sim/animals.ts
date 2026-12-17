import { overlordDmg, overlordTaken, tickBound } from './majin';
import { tideMove, wetGuard } from './moyo';
import { wildScaleFor } from '../data/mapSizes';
import { wolfStrike } from './inu';
import { BIOME_BY_KEY } from '../data/biomes';
import {
  ANIMALS, ANIMAL_BY_KEY, ANIMAL_FILTH_CHANCE, ANIMAL_NAMES, ANIMAL_SLEEP_HOURS, GRAZE_PER_DAY, HUNGRY, OBEDIENCE_DECAY_DAYS, TRAINS, TRAIN_KEYS, WILD_POP_BY_SEASON, WILD_STAY_DAYS,
  combatDealt, combatTaken, grazes, growthMult, habitatWeight, type AnimalDef, type TrainKey,
} from '../data/animals';
import { buffPower, type Buff } from './buffs';
import { gravityMult } from './nature';
import { guardMult, powerMult, quickCooldown, quickMove } from './enchant';
import { DOWN_PAIN, painBonus, healthCanGetUp, healthDown, injureHealth, newHealth, partName, pickPart, tickHealth, type Health, type WoundKind } from './health';
import { ITEM_BY_KEY, corpseKey } from '../data/items';
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { TICKS_PER_DAY, TICKS_PER_HOUR, toCalendar } from '../core/time';
import { aimed, COMBAT_ACC_MULT, COMBAT_CD_MULT, statsOf } from './combat';
import type { Aim, Colonist, ItemStack } from './types';
import { dropAllInv } from './inventory';
import type { Enemy } from './enemies';
import type { World } from './world';
import { summonDealt, summonTaken, tickSummon, vanishSummon, type SummonState } from './summon';
import { curseAcc, curseDmg, curseMove, deathlessHeal } from './necro';
import { blastMove, shieldAbsorb } from './blast';
import { parried } from './paladin';
import { STARVE_DAYS, STARVING, tickStarve } from './outsider';

export interface Animal {
  /** 重ならないようにずらされて歩いている（src/sim/stand.ts） */
  nudge?: boolean;
  /** 攻撃の照準（src/sim/combat.ts の aimed） */
  aim?: Aim;
  /** インベントリ（持ち物。src/sim/inventory.ts） */
  inv?: ItemStack[];
  /** 隊商の駄載獣: 先頭の行商人の ID（荷物を積んでついて歩き、一緒に帰る） */
  caravan?: number;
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
  /** 時間つきの状態効果（src/sim/buffs.ts） */
  buffs?: Buff[];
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
  // ---- 家畜の世話と調教（SAVE_VERSION 28） ----
  /** 主人の住人ID（0/undefined = なし） */
  master?: number;
  /** 許可ゾーン: none=指定なし（拠点のまわりを自由に）, pasture=放牧地 */
  zone?: 'none' | 'pasture';
  /** 調教の段階（0..5） */
  train?: Record<TrainKey, number>;
  /** 調教するか（項目ごと） */
  trainOn?: Record<TrainKey, boolean>;
  /** 項目ごとの次に調教できる tick */
  trainAt?: Partial<Record<TrainKey, number>>;
  /** 服従が下がるまでの進み（1で1下がる） */
  obeyDecay?: number;
  /** 眠気 0..1（省略 = 1） */
  rest?: number;
  /** 飢えている日数（野生・駄載獣。src/sim/outsider.ts の STARVE_DAYS で力尽きる） */
  starve?: number;
  /** 眠っている */
  asleep?: boolean;
  /** 使っている寝床・家畜のベッド */
  bedId?: number;
  /** 召喚獣（召喚士の魔法で現れ、時間で消える。src/sim/summon.ts。SAVE_VERSION 39） */
  summon?: SummonState;
  /** 使役した魔物の主（天魔の器の住人ID。src/sim/majin.ts。v59〜） */
  bound?: number;
}

/** 手なずけたときの家畜の設定（名前以外） */
export function initTame(a: Animal): void {
  a.train = Object.fromEntries(TRAIN_KEYS.map((k) => [k, TRAINS[k].init])) as Record<TrainKey, number>;
  a.trainOn = { obedience: true, combat: false, clean: false, growth: false };
  a.trainAt = {};
  a.obeyDecay = 0;
  a.zone ??= 'pasture';
  a.rest ??= 1;
  syncGrowth(a);
}
export function trainLv(a: Animal, k: TrainKey): number {
  return a.train?.[k] ?? 0;
}
/** 発育に合わせて部位の耐久を上げる */
export function syncGrowth(a: Animal): void {
  const d = ANIMAL_BY_KEY[a.def];
  const size = d.bodySize * growthMult(trainLv(a, 'growth'));
  if (size === 1) delete a.health.size;
  else a.health.size = size;
}
/** 主人（いなければ null） */
export function masterOf(w: World, a: Animal): Colonist | null {
  return a.master ? w.colonists.find((c) => c.id === a.master) ?? null : null;
}
/** 主人の徴兵中、そばで共に戦っているか */
export function fightsWithMaster(w: World, a: Animal): Colonist | null {
  if (!a.tame || a.downed || trainLv(a, 'combat') < 1) return null;
  const m = masterOf(w, a);
  return m && m.drafted && !m.downed ? m : null;
}
/** 小数の個数を確率で丸める */
function roundRandom(w: World, x: number): number {
  const n = Math.floor(x);
  return n + (w.rng.next() < x - n ? 1 : 0);
}
/** 産物の量（発育で増える） */
export function produceCount(w: World, a: Animal, base: number): number {
  return Math.max(1, roundRandom(w, base * growthMult(trainLv(a, 'growth'))));
}
/** 野生に帰る（服従が0になった） */
export function goWild(w: World, a: Animal): void {
  const name = a.name;
  a.tame = false;
  a.master = undefined;
  a.train = a.trainOn = a.trainAt = undefined;
  a.obeyDecay = a.rest = a.bedId = undefined;
  a.asleep = false;
  a.fightId = undefined;
  a.trough = undefined;
  a.tameWanted = false;
  const exit = edgeTile(w, w.rng.int(4));
  if (exit !== null) a.exit = exit;
  a.leaveAt = w.tick + TICKS_PER_DAY;
  a.name = '';
  syncGrowth(a);
  w.notice(`🐾 ${name}（${ANIMAL_BY_KEY[a.def].name}）は服従しなくなり、野生に帰ってしまった…（服従の調教を続けよう）`);
  w.version++;
}

/** 草を食べられる場所か（家畜は放牧地の中だけ。野生はどこでも） */
export function canGraze(w: World, a: Animal): boolean {
  if (!grazes(ANIMAL_BY_KEY[a.def].diet)) return false;
  const i = w.idx(a.x, a.y);
  if ((TERRAINS[w.map.tiles[i]].fertility ?? 0) <= 0) return false;
  return !a.tame || a.zone === 'none' || w.isPasture(i);
}

export function grazeRate(w: World): number {
  return GRAZE_PER_DAY[toCalendar(w.tick).season] / TICKS_PER_DAY;
}

/** 餌箱にその動物が食べられる餌がどれだけあるか（草食=野菜、肉食=肉、雑食=どちらも） */
export function troughFood(d: AnimalDef, th: { feed?: number; meatFeed?: number; manaFeed?: number }): number {
  if (d.diet === 'mana') return th.manaFeed ?? 0;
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

export const TICKS_PER_TILE = 22;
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

/** 隊商の駄載獣（乱数を使わない） */
export function newCaravanAnimal(w: World, def: AnimalDef, x: number, y: number, leaderId: number): Animal {
  return {
    id: w.nextId++, def: def.key, name: '', x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    tame: false, food: 0.9, produce: 0, idle: 0, leaveAt: Infinity, exit: w.idx(x, y), heldBy: 0, tameWanted: false,
    health: newHealth(def.body, def.bodySize), caravan: leaderId,
  };
}
/** 駄載獣: 先頭の行商人についていく。行商人がいなくなったらマップの端から出ていく */
function caravanFollow(w: World, a: Animal): void {
  const L = w.visitors.find((v) => v.id === a.caravan && !v.gone);
  if (!L) {
    if (a.x === 0 || a.y === 0 || a.x === w.width - 1 || a.y === w.height - 1) {
      a.gone = true;
      return;
    }
    const exit = w.nearestEdge(a.x, a.y);
    const p = exit !== null ? w.path(w.idx(a.x, a.y), exit, false, false) : null;
    if (p) a.path = p;
    else a.gone = true;
    return;
  }
  if (canGraze(w, a)) a.food = Math.min(1, a.food + grazeRate(w));
  const d = Math.max(Math.abs(L.x - a.x), Math.abs(L.y - a.y));
  // 行商人が眠ったら、そばで眠る
  if (L.asleep && d <= 4) {
    a.asleep = true;
    a.path = [];
    a.emote = { text: 'z', until: w.tick + 120 };
    return;
  }
  // 滞在中は行商人のまわりをのんびりうろつく
  if (L.state === 'stay' && d <= 5) {
    if (a.idle > 0) return void a.idle--;
    a.idle = 240 + w.rng.int(480);
    const x = L.x + w.rng.int(7) - 3, y = L.y + w.rng.int(7) - 3;
    if (!w.inBounds(x, y) || !w.walkable(w.idx(x, y)) || w.roomAt(w.idx(x, y)) !== 0) return;
    const p = w.path(w.idx(a.x, a.y), w.idx(x, y), false, false);
    if (p && p.length < 12) a.path = p;
    return;
  }
  if (d > 2 && w.tick % 30 === a.id % 30) {
    const p = w.path(w.idx(a.x, a.y), w.idx(L.x, L.y), true, false);
    a.path = p ? p.slice(0, 6) : [];
  }
}
/** 野生の動物として数える（家畜・隊商の駄載獣を除く） */
export const isWild = (a: Animal) => !a.tame && a.caravan === undefined;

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
  const base = WILD_POP_BY_SEASON[toCalendar(w.tick).season] * (BIOME_BY_KEY[w.biome]?.fauna ?? 1) * wildScaleFor(w.width, w.height);
  return Math.max(1, Math.round(base * (0.75 + w.rng.next() * 0.5)));
}

/** 1時間ごと: 野生の動物が目安より少なければ、ときどき新しい群れがやってくる */
export function tickWildlife(w: World): void {
  const day = Math.floor(w.tick / TICKS_PER_DAY);
  if (w.wildDay !== day) {
    w.wildDay = day;
    w.wildTarget = wildTargetToday(w);
  }
  const wild = w.animals.filter(isWild).length;
  // 広いマップでは1時間に何度か（100×100 では1回）
  for (let k = 0; k < Math.max(1, Math.round(wildScaleFor(w.width, w.height))); k++) if (wild < w.wildTarget && w.rng.next() < 0.4) spawnHerd(w);
}

/** 開拓をはじめたときにマップにいる動物 */
export function populateWild(w: World): void {
  w.wildDay = Math.floor(w.tick / TICKS_PER_DAY);
  w.wildTarget = wildTargetToday(w);
  const goal = Math.round(w.wildTarget * 0.7);
  for (let k = 0; k < 20 * Math.max(1, wildScaleFor(w.width, w.height)) && w.animals.filter(isWild).length < goal; k++) spawnHerd(w, undefined, true);
}

/** 攻撃してきた相手（住人・敵・動物） */
export type Attacker = { id: number; x: number; y: number };

/**
 * 傷を負う。急所が壊れたり血が尽きたら死んで死体が残る。痛みがひどいとダウン。
 * 動ければ、気性しだいで反撃してくる（怒る）か逃げ出す。家畜は敵に襲われたら戦える種なら戦う
 */
export function hurtAnimal(w: World, a: Animal, dmg: number, from?: Attacker, kind: WoundKind = 'cut'): void {
  const def = ANIMAL_BY_KEY[a.def];
  dmg = shieldAbsorb(a, dmg * guardMult(a)); // ガード・インビンシブル・祈り
  if (dmg <= 0) return;
  a.asleep = false; // 攻撃されたら目を覚ます
  if (a.summon) dmg = Math.max(1, Math.round(dmg * summonTaken(a)));
  if (a.buffs) dmg = Math.max(1, Math.round(dmg * overlordTaken(a))); // 魔王の威光
  else if (a.tame) dmg = Math.max(1, Math.round(dmg * combatTaken(trainLv(a, 'combat'))));
  const r = injureHealth(a.health, pickPart(a.health, w.rng.next()), kind, dmg);
  a.emote = { text: r.lost ? `-${dmg} ${partName(a.health, r.part)}` : `-${dmg}`, until: w.tick + (r.lost ? 100 : 40) };
  if (r.fatal) return killAnimal(w, a, `${animalName(a)}は${partName(a.health, r.part)}に致命傷を負った`);
  if (healthDown(a.health, DOWN_PAIN + painBonus(a))) return downAnimal(w, a);
  a.heldBy = 0;
  if (!from) return;
  // すでに怒っていれば相手を変えずに戦い続ける
  if ((a.angryUntil ?? 0) > w.tick || a.fightId) return;
  const isEnemy = w.enemies.some((e) => e.id === from.id);
  if (a.tame) {
    // 家畜は襲撃者に攻撃されたら、共闘の訓練がなくても反撃する
    if (isEnemy) {
      a.fightId = from.id;
      a.fleeUntil = undefined;
      a.path = [];
    } else (a.fleeUntil = w.tick + 600), fleeFrom(w, a, from);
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

export type Target = { kind: 'colonist'; u: Colonist } | { kind: 'enemy'; u: Enemy } | { kind: 'animal'; u: Animal };
export function findTarget(w: World, id: number): Target | null {
  const c = w.colonists.find((c) => c.id === id);
  if (c) return c.downed || c.carriedBy ? null : { kind: 'colonist', u: c };
  const e = w.enemies.find((e) => e.id === id);
  if (e) return e.state === 'raid' || e.state === 'flee' ? { kind: 'enemy', u: e } : null;
  const o = w.animals.find((o) => o.id === id);
  if (o) return o.gone || o.downed ? null : { kind: 'animal', u: o };
  return null;
}

/** 動物の格闘の一撃（きば・つめ・けり） */
/** 動物の攻撃の間隔（クイック・アタックオーダーと戦闘の倍率を含む） */
export function animalCooldown(a: Animal): number {
  return Math.round(ANIMAL_BY_KEY[a.def].attack.cooldown * quickCooldown(a) * COMBAT_CD_MULT);
}
export function animalAttack(w: World, a: Animal, t: Target): void {
  const atk = ANIMAL_BY_KEY[a.def].attack;
  a.cooldown = animalCooldown(a);
  w.effects.push({ x1: a.x, y1: a.y, x2: t.u.x, y2: t.u.y, kind: 'melee', until: w.tick + 14 });
  const st = t.kind === 'animal' ? null : statsOf(t.u);
  if (t.kind === 'colonist') (t.u.hitBy = a.id), (t.u.hitAt = w.tick); // 無関心の住人の反撃
  if (w.rng.next() > 0.8 * COMBAT_ACC_MULT * curseAcc(a) * (1 - (st?.evasion ?? 0))) {
    t.u.emote = { text: 'ミス', until: w.tick + 40 };
    return;
  }
  const armor = atk.wound === 'burn' ? (st?.armor ?? 0) * 0.5 : st?.armor ?? 0;
  const mult = (a.summon ? summonDealt(a) : a.tame ? combatDealt(trainLv(a, 'combat')) : 1) * curseDmg(a) * powerMult(a) * wolfStrike(w, a, t.u, true) * overlordDmg(a) * (t.kind === 'animal' ? 1 : wetGuard(w, t.u)); // 濡れ（暗海の闘士）・ パワー・アタックオーダー・群れ狩り
  const dmg = Math.max(1, Math.round(atk.damage * mult * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
  if (t.kind === 'animal') return hurtAnimal(w, t.u, dmg, a, atk.wound);
  if (parried(w, t.u, false)) return; // パリィ（聖騎士）
  t.u.emote = { text: `-${dmg}`, until: w.tick + 40 };
  if (t.kind === 'colonist') w.hurtColonist(t.u, dmg, atk.wound);
  else w.hurtEnemy(t.u, dmg, atk.wound);
}

/** 相手に近づいて、届けば攻撃する。相手がいなくなったら false */
export function chaseAndAttack(w: World, a: Animal, id: number): boolean {
  const t = findTarget(w, id);
  if (!t) return false;
  const d = Math.max(Math.abs(t.u.x - a.x), Math.abs(t.u.y - a.y));
  if (d <= 1) {
    if (a.nudge && a.path.length) return true; // ずらされている途中
    a.path = [];
    if ((a.cooldown ?? 0) <= 0 && aimed(w, a, t.u, animalCooldown(a))) animalAttack(w, a, t);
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
  if (a.summon) return vanishSummon(w, a, `${a.name}は力尽きて消えてしまった`);
  if (a.downed) return;
  a.downed = true;
  a.asleep = false;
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
  if (a.summon) return vanishSummon(w, a, `${a.name}は力尽きて消えてしまった`);
  if (a.gone) return;
  const def = ANIMAL_BY_KEY[a.def];
  a.gone = true;
  if (ITEM_BY_KEY[corpseKey(a.def)]) w.dropCorpse(a.x, a.y, corpseKey(a.def), a.tame ? a.name : undefined);
  dropAllInv(w, a);
  w.onLog(msg ?? `${a.tame ? a.name : def.name}が仕留められた`);
  w.version++;
}

export function tameAnimal(w: World, a: Animal): void {
  a.tame = true;
  a.tameWanted = false;
  const used = new Set(w.animals.map((o) => o.name));
  a.name = ANIMAL_NAMES.find((n) => !used.has(n)) ?? `${ANIMAL_BY_KEY[a.def].name}${a.id}`;
  a.huntWanted = a.finishWanted = false;
  a.angryAt = a.angryUntil = a.preyId = undefined;
  initTame(a);
}

export function tickAnimal(a: Animal, w: World): void {
  const def = ANIMAL_BY_KEY[a.def];
  if (a.emote && a.emote.until <= w.tick) a.emote = null;
  if (a.summon) return tickSummon(a, w);
  a.food = Math.max(0, a.food - 1 / TICKS_PER_DAY);
  // 出血・傷の治り。血が尽きたら死ぬ。ダウンから回復したら起き上がる
  if (w.tick % HEALTH_INTERVAL === a.id % HEALTH_INTERVAL && (a.health.injuries.length || a.health.blood < 1)) {
    if (tickHealth(a.health, HEALTH_INTERVAL, (a.asleep ? (onAnimalBed(w, a) === 'bed' ? 1.6 : 1.1) : 1) * buffPower(a, 'regen', w.tick, 1) * deathlessHeal(a)) === 'bled') return killAnimal(w, a, `${a.tame ? a.name : def.name}は血を流しすぎて死んでしまった`);
    if (!a.downed && healthDown(a.health, DOWN_PAIN + painBonus(a))) downAnimal(w, a);
    else if (a.downed && healthCanGetUp(a.health, DOWN_PAIN + painBonus(a))) {
      a.downed = false;
      a.finishWanted = false;
      w.version++;
    }
  }
  if (a.bound !== undefined) tickBound(w, a); // 使役した魔物（主がいなくなったら去る）
  if (a.tame && a.train && a.bound === undefined) {
    a.obeyDecay = (a.obeyDecay ?? 0) + 1 / (OBEDIENCE_DECAY_DAYS * TICKS_PER_DAY);
    if (a.obeyDecay >= 1) {
      a.obeyDecay = 0;
      a.train.obedience = Math.max(0, a.train.obedience - 1);
      if (a.train.obedience <= 0) return goWild(w, a);
      if (a.train.obedience === 1) w.notice(`⚠ ${a.name}の服従が1になった。0になると野生に帰ります（服従の調教を）`);
    }
  }
  // 眠気（起きている間に減り、眠ると戻る）
  if (!a.asleep && !a.downed) a.rest = Math.max(0, (a.rest ?? 1) - 1 / (18 * TICKS_PER_HOUR));
  // 満腹0が続くと力尽きる（家畜も）。家畜は飢えはじめて1日たつと知らせる
  const starved = a.starve ?? 0;
  if (tickStarve(a)) {
    if (a.tame) w.notice(`💀 ${a.name}（${def.name}）が飢えて死んでしまった…`);
    return killAnimal(w, a, a.tame ? `${a.name}は飢えて力尽きた` : `${def.name}は飢えて力尽きた`);
  }
  if (a.tame && starved < 1 && (a.starve ?? 0) >= 1) w.notice(`⚠ ${a.name}が飢えています。放牧地か餌箱を用意しないと${STARVE_DAYS - 1}日ほどで死んでしまいます`);
  // 野生の動物は飢えはじめたら、力尽きる前に餌を求めてマップを去る
  if (isWild(a) && a.food <= STARVING) a.leaveAt = Math.min(a.leaveAt, w.tick);
  if (a.downed) return;
  if (a.cooldown) a.cooldown--;
  // おなかがすいていると産物は育たない（満腹0が続くと飢え死にする）
  if (a.tame && a.food >= HUNGRY && def.produce) {
    a.produce = Math.min(1, a.produce + 1 / (def.produce.days * TICKS_PER_DAY));
    if (a.produce >= 1 && def.produce.mode === 'auto') {
      w.dropItem(a.x, a.y, def.produce.item, produceCount(w, a, def.produce.count));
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
    a.moveProgress = Math.min(1, a.moveProgress + (def.moveSpeed * (a.tame && (a.rest ?? 1) <= 0 ? 0.7 : 1) * gravityMult(w, a.x, a.y) * tideMove(w, a) * quickMove(a) * curseMove(a) * blastMove(a)) / a.stepTicks);
    return;
  }
  if (!a.path.length) a.nudge = undefined;
  // 戦い・捕食（反撃・家畜の防衛・狩り）
  const busy = combatTick(w, a);
  if (a.path.length && !(a.buffs && blastMove(a) === 0)) {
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
    if (a.tame) animalFilth(w, a, next);
    return;
  }
  if (busy) return;
  // 眠っている（おなかがぺこぺこなら起きる。駄載獣は行商人が起きたら起きる）
  if (a.asleep) {
    const gain = onAnimalBed(w, a) === 'bed' ? 1 : 0.7;
    a.rest = Math.min(1, (a.rest ?? 0) + gain / (8 * TICKS_PER_HOUR));
    if (!a.emote && w.tick % 200 === a.id % 200) a.emote = { text: 'z', until: w.tick + 120 };
    const leaderUp = a.caravan !== undefined && !w.visitors.find((v) => v.id === a.caravan && !v.gone)?.asleep;
    if (a.rest >= 1 || (!sleepTime(w) && a.rest > 0.6) || a.food < 0.1 || leaderUp) {
      a.asleep = false;
      a.idle = 30;
    }
    return;
  }
  if (a.caravan !== undefined) return caravanFollow(w, a);
  // 餌箱に着いたら食べる
  if (a.trough !== undefined) {
    const th = w.things.get(a.trough);
    a.trough = undefined;
    if (th && Math.max(Math.abs(th.x - a.x), Math.abs(th.y - a.y)) <= 1 && troughFood(def, th) > 0) {
      // 野菜を先に（肉食は肉だけ）
      let want = 1 - a.food;
      for (const k of def.diet === 'mana' ? (['manaFeed'] as const) : def.diet === 'carnivore' ? (['meatFeed'] as const) : def.diet === 'herbivore' ? (['feed'] as const) : (['feed', 'meatFeed'] as const)) {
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

  // 家畜は夜（または眠気が限界）になったら寝床へ
  if (a.tame && ((sleepTime(w) && (a.rest ?? 1) < 0.9) || (a.rest ?? 1) < 0.1) && w.tick % 30 === a.id % 30) {
    goSleep(w, a);
    return;
  }
  // 野生の動物は夜（または眠気が限界）になったらその場で眠る（逃げている間・狩りの最中は眠らない）
  if (!a.tame && a.food >= 0.1 && ((sleepTime(w) && (a.rest ?? 1) < 0.9) || (a.rest ?? 1) < 0.1) && (a.fleeUntil ?? 0) <= w.tick && w.tick % 30 === a.id % 30) {
    a.asleep = true;
    a.path = [];
    a.emote = { text: 'z', until: w.tick + 120 };
    return;
  }

  // 手なずけ・狩猟の指定中は留まる（飢えているときは指定中でも去る）
  if (!a.tame && w.tick >= a.leaveAt && (a.food <= STARVING || (!a.tameWanted && !a.huntWanted))) {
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
  // 共闘: 主人の徴兵中はそばにいて、主人の近くの敵と戦う
  const m = fightsWithMaster(w, a);
  if (m) return followMaster(w, a, m);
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
        if ((a.cooldown ?? 0) <= 0 && aimed(w, a, prey, animalCooldown(a))) {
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
    const pasture = a.zone === 'none' ? [] : w.pastureTiles();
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

/** 共闘: 主人のそばで待機し、主人の近くの敵（襲撃者・怒った動物）と戦う */
function followMaster(w: World, a: Animal, m: Colonist): boolean {
  a.asleep = false;
  a.trough = undefined;
  if (a.fightId) {
    const t = findTarget(w, a.fightId);
    if (t && Math.hypot(t.u.x - m.x, t.u.y - m.y) <= 9 && chaseAndAttack(w, a, a.fightId)) return true;
    a.fightId = undefined;
  }
  if (w.tick % 20 === a.id % 20) {
    let near: { id: number } | null = null, nd = 7;
    for (const e of w.enemies) {
      if (e.state !== 'raid') continue;
      const d = Math.hypot(e.x - m.x, e.y - m.y);
      if (d < nd) (nd = d), (near = e);
    }
    for (const o of w.animals) {
      if (!isHostileAnimal(w, o)) continue;
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      if (d < nd) (nd = d), (near = o);
    }
    if (near) {
      a.fightId = near.id;
      a.emote = { text: '！', until: w.tick + 100 };
      return chaseAndAttack(w, a, near.id);
    }
  }
  // 主人から2マスより離れていたら寄っていく
  if (Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)) > 2) {
    if (!a.path.length || w.tick % 30 === a.id % 30) {
      const p = w.path(w.idx(a.x, a.y), w.idx(m.x, m.y), true, true);
      a.path = p ? p.slice(0, 4) : [];
    }
  } else if (a.path.length > 1 && w.tick % 30 === a.id % 30) a.path = a.path.slice(0, 1);
  return true;
}

/** 家畜の寝る時間帯か */
export function sleepTime(w: World): boolean {
  const h = toCalendar(w.tick).hour;
  const [from, to] = ANIMAL_SLEEP_HOURS;
  return h >= from || h < to;
}
/** いるマスが自分の寝床・家畜のベッドならその種類 */
export function onAnimalBed(w: World, a: Animal): 'spot' | 'bed' | null {
  if (!a.bedId) return null;
  const th = w.things.get(a.bedId);
  if (!th || th.bp || th.x !== a.x || th.y !== a.y) return null;
  return THING_BY_KEY[th.def].animalBed ?? null;
}
/** 使える寝床（自分のものがあればそれ。なければ空いているもののうち、ベッドを優先して近いもの） */
export function findAnimalBed(w: World, a: Animal) {
  const mine = a.bedId ? w.things.get(a.bedId) : undefined;
  if (mine && !mine.bp && THING_BY_KEY[mine.def].animalBed) return mine;
  a.bedId = undefined;
  const taken = new Set(w.animals.filter((o) => o !== a && o.tame && !o.gone && o.bedId).map((o) => o.bedId));
  let best = null, bestS = Infinity;
  for (const th of w.things.values()) {
    const kind = THING_BY_KEY[th.def].animalBed;
    if (!kind || th.bp || taken.has(th.id)) continue;
    const sc = Math.hypot(th.x - a.x, th.y - a.y) + (kind === 'bed' ? 0 : 40);
    if (sc < bestS) (bestS = sc), (best = th);
  }
  if (best) a.bedId = best.id;
  return best;
}
/** 寝床へ向かう（着いていれば眠る。寝床がない・行けなければその場で眠る） */
function goSleep(w: World, a: Animal): void {
  const bed = findAnimalBed(w, a);
  if (bed && (bed.x !== a.x || bed.y !== a.y)) {
    const p = w.path(w.idx(a.x, a.y), w.idx(bed.x, bed.y), false, true);
    if (p && p.length) {
      a.path = p;
      a.idle = 60;
      return;
    }
  }
  a.asleep = true;
  a.path = [];
  a.emote = { text: 'z', until: w.tick + 120 };
}
/** 家畜が床（部屋の中・床の上）を歩くと、ときどき汚す（清潔の調教で減る） */
function animalFilth(w: World, a: Animal, i: number): void {
  const fl = w.floorAt(i);
  if (!w.roomAt(i) && !(fl && !fl.bp)) return;
  const chance = ANIMAL_FILTH_CHANCE * Math.max(0, 1 - 0.2 * trainLv(a, 'clean')) * Math.min(2, Math.max(0.5, ANIMAL_BY_KEY[a.def].bodySize));
  if (chance > 0 && w.rng.next() < chance) w.addFilth(i, 'dirt');
}
