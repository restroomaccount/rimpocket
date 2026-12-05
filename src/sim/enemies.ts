import { genderFromSeed, rollLook } from './looks';
import { dressStarter } from './apparel';
import { BANDIT_NAMES, ENEMY_BY_KEY, RAID_TYPES } from '../data/enemies';
import { THING_BY_KEY, maxHp } from '../data/things';
import { findPath, type PathGrid } from './pathfind';
import type { Thing } from './types';
import { TICKS_PER_DAY } from '../core/time';
import { attack, attackAnimal, dist, statsOf } from './combat';
import type { World } from './world';
import { newColonist } from './world';
import type { Colonist } from './types';
import { addThought } from './colonist';
import { addOpinion } from './social';
import { FACTION_BY_KEY } from '../data/factions';
import { corpseKey } from '../data/items';
import { easeHealth, healthDown, hpPct, newHealth, tickHealth, type Health } from './health';

/** 敵が死んだら死体を残す（人型は人の死体、魔物は魔物の死体。スライムは残らない） */
export function enemyCorpse(w: World, e: Enemy): void {
  const d = ENEMY_BY_KEY[e.def];
  w.dropCorpse(e.x, e.y, d.humanoid ? 'corpse_human' : corpseKey(e.def), d.humanoid ? e.name : undefined);
}

export type EnemyState = 'raid' | 'downed' | 'flee' | 'prisoner';

export interface Enemy {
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
  /** 体（部位ごとの怪我・出血） */
  health: Health;
  /** 壁破り: 壊しに行く物（扉・壁・家具）と、そのマス */
  breachId?: number;
  breachTile?: number;
  /** 捕虜が飢えている日数（3日で力尽きる） */
  starve?: number;
  weapon: string | null;
  armor: string | null;
  state: EnemyState;
  group: number;
  targetId: number;
  cooldown: number;
  bleedAt: number;
  recoverAt: number;
  tended: boolean;
  captureWanted: boolean;
  /** トドメを刺す指定（ダウン中） */
  finishWanted?: boolean;
  carriedBy: number;
  bedId: number;
  leaveAt: number;
  emote: { text: string; until: number } | null;
  gone?: boolean;
  looted?: boolean; // 魔石を落とし済み
  // ---- M4b: 所属・捕虜 ----
  species?: string;
  faction?: string;
  resistance?: number; // 勧誘への抵抗（0で勧誘できる）
  pmode?: PrisonerMode;
  pfood?: number; // 捕虜の満腹度
  nextChatAt?: number;
}

export type PrisonerMode = 'recruit' | 'hold' | 'release';

export interface RaidGroup {
  name: string;
  total: number;
  active: boolean;
}

const TICKS_PER_TILE = 20;

/** 襲撃の規模: 日数と住人数で少しずつ増える（小競り合い程度） */
export function raidSize(w: World): number {
  const day = w.tick / TICKS_PER_DAY;
  return Math.max(1, Math.min(6, 1 + Math.floor(day / 6) + Math.floor((w.colonists.length - 1) / 2)));
}

export function spawnRaid(w: World, typeKey?: string, size?: number): number {
  const type = typeKey ? RAID_TYPES.find((r) => r.key === typeKey)! : w.rng.pick(RAID_TYPES);
  const n = size ?? raidSize(w);
  const side = w.rng.int(4);
  const group = w.nextId++;
  let spawned = 0;
  const used = new Set(w.enemies.map((e) => e.name));
  // 規模 n を「体分」として、強い敵は weight ぶん枠を使う
  for (let k = 0, budget = 0; budget < n; k++) {
    const def = ENEMY_BY_KEY[type.members[k % type.members.length]];
    budget += def.weight ?? 1;
    const entry = w.edgeTile(side);
    if (entry === null) continue;
    const [x, y] = w.xy(entry);
    const name = def.humanoid ? BANDIT_NAMES.find((nm) => !used.has(nm)) ?? `${def.name}${k + 1}` : def.name;
    const faction = def.humanoid ? 'kurozume' : undefined;
    used.add(name);
    w.enemies.push({
      id: w.nextId++, def: def.key, name, x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
      health: newHealth(def.body, def.bodySize),
      weapon: def.weapons ? w.rng.pick(def.weapons) : null,
      armor: def.armorChance && w.rng.next() < def.armorChance ? (def.armors ? w.rng.pick(def.armors) : 'woolcoat') : null,
      state: 'raid', group, targetId: 0, cooldown: 60, bleedAt: 0, recoverAt: 0, tended: false,
      captureWanted: false, carriedBy: 0, bedId: 0, leaveAt: w.tick + TICKS_PER_DAY, emote: null,
      ...(faction ? { faction, species: w.rng.pick(FACTION_BY_KEY[faction].species) } : {}),
    });
    spawned++;
  }
  if (spawned) {
    w.raidGroups[group] = { name: type.name, total: spawned, active: true };
    const msg = `⚔ ${type.name}が襲ってきた！（${spawned}体）`;
    w.onLog(msg);
    w.onRaid(msg);
  }
  return spawned;
}

const PRISONER_FOOD = 1 / (0.9 * TICKS_PER_DAY);

const STARVE_DAYS = 3;
function tickPrisoner(e: Enemy, w: World): void {
  e.pfood = Math.max(0, (e.pfood ?? 0.5) - PRISONER_FOOD);
  if (e.pfood <= 0) {
    e.starve = (e.starve ?? 0) + 1 / TICKS_PER_DAY; // 空腹で弱っていく
    if (e.starve >= STARVE_DAYS) {
      w.killEnemy(e, `捕虜の${e.name}は飢えで力尽きた…`);
      if (e.faction) w.addGoodwill(e.faction, -10, '捕虜が亡くなった');
      return;
    }
  } else if (e.starve) {
    e.starve = Math.max(0, e.starve - 1 / TICKS_PER_DAY);
    if (!e.starve) delete e.starve;
  }
  // 解放: 歩けるくらい回復したら自分で帰っていく
  if (e.pmode === 'release' && hpPct(e.health) >= 30) {
    e.state = 'flee';
    e.bedId = 0;
    e.pmode = undefined;
    w.onLog(`捕虜の${e.name}を解放した`);
    if (e.faction) w.addGoodwill(e.faction, 15, '捕虜を解放した');
    w.version++;
  }
}

/** 捕虜が仲間になる */
export function recruitPrisoner(w: World, e: Enemy, by?: Colonist): Colonist {
  const c = newColonist(w, e.name, e.species ?? 'inu', e.x, e.y);
  // 見た目と性別は捕虜のときのまま
  c.gender = genderFromSeed(w.seed, e.id);
  c.look = rollLook(w.seed, e.id, c.species, c.gender);
  c.gear.weapon = null;
  dressStarter(c, w.seed);
  // 怪我はそのまま引き継ぐ（住人の体の大きさは1）
  const size = e.health.size ?? 1;
  c.health = { injuries: e.health.injuries.map((i) => ({ ...i, dmg: i.dmg / size })), blood: e.health.blood, lost: { ...e.health.lost } };
  c.tended = !e.health.injuries.some((i) => i.tq === undefined);
  c.needs.hp = Math.max(1, Math.round(hpPct(c.health)));
  c.needs.food = Math.max(0.3, e.pfood ?? 0.5);
  w.colonists.push(c);
  e.gone = true;
  e.bedId = 0;
  addThought(c, w, 'joinedColony');
  for (const o of w.colonists) if (o !== c) addThought(o, w, 'newMember');
  if (by) {
    addOpinion(c, by.id, 15);
    addOpinion(by, c.id, 10);
  }
  w.notice(`🎉 捕虜だった${e.name}が仲間になった！`);
  w.version++;
  return c;
}

function step(e: Enemy, w: World): boolean {
  if (e.moveProgress < 1) {
    e.moveProgress = Math.min(1, e.moveProgress + ENEMY_BY_KEY[e.def].speed / e.stepTicks);
    return true;
  }
  if (!e.path.length) return false;
  const next = e.path[0];
  if (!w.canStep(next, false)) {
    e.path = [];
    return false;
  }
  e.path.shift();
  const [nx, ny] = w.xy(next);
  e.stepTicks = TICKS_PER_TILE * (nx !== e.x && ny !== e.y ? Math.SQRT2 : 1) * w.cost(next);
  e.fromX = e.x;
  e.fromY = e.y;
  e.x = nx;
  e.y = ny;
  e.moveProgress = 0;
  if (e.state === 'raid') springTrap(e, w, next);
  return true;
}

/** 罠を踏んだ */
function springTrap(e: Enemy, w: World, i: number): void {
  const th = w.mainAt(i);
  const trap = th && !th.bp ? THING_BY_KEY[th.def].trap : undefined;
  if (!th || !trap || (th.cool ?? 0) > w.tick) return;
  th.cool = w.tick + trap.rearm;
  const armor = e.armor ? statsOf(e).armor * 0.5 : 0;
  const dmg = Math.max(1, Math.round(trap.damage * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
  e.emote = { text: `罠 -${dmg}`, until: w.tick + 50 };
  w.effects.push({ x1: e.x, y1: e.y, x2: e.x, y2: e.y, kind: 'trap', until: w.tick + 20 });
  w.version++;
  w.hurtEnemy(e, dmg, 'cut');
}

const HEALTH_INTERVAL = 60;
export function tickEnemy(e: Enemy, w: World): void {
  if (e.emote && e.emote.until <= w.tick) e.emote = null;
  // 出血・傷の治り（手当てされた捕虜はよく治る）
  if (w.tick % HEALTH_INTERVAL === e.id % HEALTH_INTERVAL && (e.health.injuries.length || e.health.blood < 1)) {
    const rate = e.state === 'prisoner' ? (e.tended ? 1.5 : 0.5) : 0.5;
    if (tickHealth(e.health, HEALTH_INTERVAL, rate) === 'bled') return w.killEnemy(e, `${e.name}は血を流しすぎて力尽きた…`);
    if (e.state === 'raid' || e.state === 'flee') {
      if (healthDown(e.health)) return w.downEnemy(e);
    }
  }
  if (e.carriedBy) return;
  if (e.state === 'prisoner' || e.state === 'downed') {
    if (!e.tended && w.tick >= e.bleedAt) return w.killEnemy(e, `${e.name}は力尽きた…`);
    if (e.state === 'prisoner') return tickPrisoner(e, w);
    // 捕縛されずに放置された敵は、そのうち起き上がって逃げる
    if (w.tick >= e.recoverAt) {
      e.state = 'flee';
      easeHealth(e.health, 0.6);
      e.captureWanted = false;
      e.finishWanted = false;
      w.onLog(`${e.name}が起き上がって逃げ出した`);
    }
    return;
  }
  if (e.cooldown > 0) e.cooldown--;

  if (e.state === 'flee') {
    if (step(e, w)) return;
    if (e.x === 0 || e.y === 0 || e.x === w.width - 1 || e.y === w.height - 1) {
      e.gone = true;
      return;
    }
    const exit = w.nearestEdge(e.x, e.y);
    const p = exit !== null ? w.path(w.idx(e.x, e.y), exit, false, false) : null;
    if (!p) e.gone = true;
    else e.path = p;
    return;
  }

  // ---- raid ----
  if (w.tick >= e.leaveAt) {
    e.state = 'flee';
    return;
  }
  const s = statsOf(e);
  // 襲いかかってくる動物（戦う家畜・怒った野生の動物）がそばにいれば先に相手をする
  let beast = null, bd = 3;
  for (const a of w.animals) {
    if (a.downed || a.gone || (a.fightId !== e.id && a.angryAt !== e.id)) continue;
    const d = dist(a, e);
    if (d < bd) (bd = d), (beast = a);
  }
  if (beast) {
    if (dist(beast, e) <= s.range && e.moveProgress >= 1) {
      e.path = [];
      if (e.cooldown <= 0) attackAnimal(w, e, beast);
      return;
    }
    if (step(e, w)) return;
    const p = w.path(w.idx(e.x, e.y), w.idx(beast.x, beast.y), true, false);
    if (p) return void (e.path = p.slice(0, 2));
  }
  let target = w.colonists.find((c) => c.id === e.targetId && !c.downed);
  if (!target || w.tick % 30 === e.id % 30) {
    let best = null, bestD = Infinity;
    for (const c of w.colonists) {
      if (c.downed || c.carriedBy) continue;
      const d = dist(c, e);
      if (d < bestD) (bestD = d), (best = c);
    }
    target = best ?? undefined;
    e.targetId = target?.id ?? 0;
  }
  if (target && dist(target, e) <= s.range && e.moveProgress >= 1) {
    e.path = [];
    e.breachId = undefined;
    if (e.cooldown <= 0) attack(w, e, target);
    return;
  }
  if (step(e, w)) return;
  const from = w.idx(e.x, e.y);
  const goal = target ? w.idx(target.x, target.y) : w.idx(...w.home());
  // 壁破りの途中: ときどきだけ、ふつうに歩いて行けるようになったか確かめる（経路探索は重いので）
  const breaching = !!e.breachId && w.things.has(e.breachId);
  if (!breaching || w.tick % 120 === e.id % 120) {
    const p = w.path(from, goal, true, false);
    if (p) {
      e.breachId = undefined;
      e.path = p.slice(0, target ? 3 : 6);
      return;
    }
  }
  // 行けない（扉や壁の向こう）: じゃまな扉・壁を壊して入ってくる
  if (breach(e, w, goal)) return;
  if (target) e.state = 'flee';
}

/** 壁破りの経路で、扉・壁・家具のマスにかかるコスト（固いほど避ける。扉が通りやすい） */
const BREACH_BASE = 8;
function breachGrid(w: World): PathGrid {
  return {
    width: w.width,
    height: w.height,
    cost: (i: number) => {
      const c = w.cost(i);
      if (c > 0 && !w.isDoor(i)) return c;
      const th = w.mainAt(i);
      if (!th || th.bp || !maxHp(th.def)) return 0; // 自然の壁・水は通れない
      return BREACH_BASE + w.thingHp(th) / 25;
    },
  };
}

/** 経路の上でいちばん手前の、壊さないと通れない物 */
function pickBreach(e: Enemy, w: World, goal: number): { th: Thing; i: number } | null {
  const p = findPath(breachGrid(w), w.idx(e.x, e.y), goal, true);
  if (!p) return null;
  for (const i of p) {
    if (w.canStep(i, false)) continue;
    const th = w.mainAt(i);
    return th ? { th, i } : null;
  }
  return null;
}

/** 壁破り: 決めた物のそばまで行って殴る。続けられないなら false */
function breach(e: Enemy, w: World, goal: number): boolean {
  let th = e.breachId ? w.things.get(e.breachId) : undefined;
  if (!th || th.bp || e.breachTile === undefined || w.mainGrid[e.breachTile] !== th.id) {
    const b = pickBreach(e, w, goal);
    if (!b) {
      e.breachId = undefined;
      return false;
    }
    th = b.th;
    e.breachId = th.id;
    e.breachTile = b.i;
  }
  const [tx, ty] = w.xy(e.breachTile!);
  if (Math.max(Math.abs(tx - e.x), Math.abs(ty - e.y)) <= 1) {
    e.path = [];
    if (e.cooldown <= 0) hitThing(w, e, th, tx, ty);
    return true;
  }
  const p = w.path(w.idx(e.x, e.y), e.breachTile!, true, false);
  if (!p) {
    e.breachId = undefined;
    return false;
  }
  e.path = p.slice(0, 6);
  return true;
}

/** 扉・壁を殴る（武器の威力そのまま。外れない） */
function hitThing(w: World, e: Enemy, th: Thing, tx: number, ty: number): void {
  const s = statsOf(e);
  e.cooldown = s.cooldown;
  const dmg = Math.max(1, Math.round(s.damage * (0.8 + w.rng.next() * 0.4)));
  w.effects.push({ x1: e.x, y1: e.y, x2: tx, y2: ty, kind: 'melee', until: w.tick + 12 });
  if (w.damageThing(th, dmg, e.name)) e.breachId = undefined;
}
