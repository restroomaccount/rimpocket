import { BANDIT_NAMES, ENEMY_BY_KEY, RAID_TYPES } from '../data/enemies';
import { TICKS_PER_DAY } from '../core/time';
import { attack, dist, statsOf } from './combat';
import type { World } from './world';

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
  hp: number;
  maxHp: number;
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
  carriedBy: number;
  bedId: number;
  leaveAt: number;
  emote: { text: string; until: number } | null;
  gone?: boolean;
}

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
  for (let k = 0; k < n; k++) {
    const entry = w.edgeTile(side);
    if (entry === null) continue;
    const def = ENEMY_BY_KEY[type.members[k % type.members.length]];
    const [x, y] = w.xy(entry);
    const name = def.humanoid ? BANDIT_NAMES.find((nm) => !used.has(nm)) ?? `${def.name}${k + 1}` : def.name;
    used.add(name);
    w.enemies.push({
      id: w.nextId++, def: def.key, name, x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
      hp: def.hp, maxHp: def.hp,
      weapon: def.weapons ? w.rng.pick(def.weapons) : null,
      armor: def.armorChance && w.rng.next() < def.armorChance ? 'woolcoat' : null,
      state: 'raid', group, targetId: 0, cooldown: 60, bleedAt: 0, recoverAt: 0, tended: false,
      captureWanted: false, carriedBy: 0, bedId: 0, leaveAt: w.tick + TICKS_PER_DAY, emote: null,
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

function step(e: Enemy, w: World): boolean {
  if (e.moveProgress < 1) {
    e.moveProgress = Math.min(1, e.moveProgress + ENEMY_BY_KEY[e.def].speed / e.stepTicks);
    return true;
  }
  if (!e.path.length) return false;
  const next = e.path[0];
  if (!w.walkable(next)) {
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
  return true;
}

export function tickEnemy(e: Enemy, w: World): void {
  if (e.emote && e.emote.until <= w.tick) e.emote = null;
  if (e.carriedBy) return;
  if (e.state === 'prisoner' || e.state === 'downed') {
    if (!e.tended && w.tick >= e.bleedAt) {
      e.gone = true;
      w.onLog(`${e.name}は力尽きた…`);
      return;
    }
    if (e.state === 'prisoner') {
      if (e.tended) e.hp = Math.min(e.maxHp, e.hp + 60 / TICKS_PER_DAY);
      return;
    }
    // 捕縛されずに放置された敵は、そのうち起き上がって逃げる
    if (w.tick >= e.recoverAt) {
      e.state = 'flee';
      e.hp = Math.max(e.hp, Math.round(e.maxHp * 0.25));
      e.captureWanted = false;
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
    const p = exit !== null ? w.path(w.idx(e.x, e.y), exit, false) : null;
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
    if (e.cooldown <= 0) attack(w, e, target);
    return;
  }
  if (step(e, w)) return;
  if (target) {
    const p = w.path(w.idx(e.x, e.y), w.idx(target.x, target.y), true);
    if (p) e.path = p.slice(0, 3);
    else e.state = 'flee';
  } else {
    const [hx, hy] = w.home();
    const p = w.path(w.idx(e.x, e.y), w.idx(hx, hy), true);
    if (p) e.path = p.slice(0, 6);
  }
}
