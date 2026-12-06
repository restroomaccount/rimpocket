/**
 * 召喚士の魔法（サモン・サモンフェアリー/ゴーレム/デビル/ドラゴン）と召喚獣のふるまい。
 * 召喚獣は住人側の家畜（Animal.summon）として現れ、時間で消える。資産0・食べない・眠らない・繁殖しない・死体を残さない。
 * - フェアリー: コロニーゾーンの掃除と運搬。戦いはからきし
 * - ゴーレム: 採掘と運搬。とても硬く、襲撃者に狙われやすい囮
 * - デビル・ドラゴン: 召喚士に付き従い、近くの敵と戦う（ドラゴンは炎の息も）
 * 召喚士が徴兵（命令モード）中は、フェアリーとゴーレムも仕事をやめて付き従い、近くの敵と戦う。
 */
import { ANIMAL_BY_KEY } from '../data/animals';
import { carryLimit, ITEM_BY_KEY } from '../data/items';
import { BREATH_RADIUS, BREATH_RANGE, SUMMON_SPELLS, breathCooldown, pullEffect, summonEffect } from '../data/spells';
import { TERRAINS } from '../data/terrain';
import { FILTHS } from './roomStats';
import { TICKS_PER_HOUR } from '../core/time';
import { buffPower } from './buffs';
import { gravityMult } from './nature';
import { quickMove } from './enchant';
import { healthDown, newHealth, tickHealth } from './health';
import { chaseAndAttack, findTarget, hurtAnimal, isHostileAnimal, TICKS_PER_TILE, type Animal } from './animals';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { findCleaning, findMining, findStoreHaul, type Worker } from './jobs';
import type { Mage } from './magic';
import type { SpellTarget } from './spellcast';
import type { Colonist, ItemStack, Job } from './types';
import { deathlessHeal, undeadCombat, undeadStats, type UndeadState } from './necro';
import type { World } from './world';

/** 召喚獣の状態（Animal.summon。セーブに入る） */
export interface SummonState {
  /** 呼んだ住人の id */
  by: number;
  /** 消える tick */
  until: number;
  /** 呼んだときの熟練度（強さ） */
  p: number;
  /** 呼んだ時刻（残り時間の表示用） */
  at: number;
  /** している仕事（フェアリー・ゴーレム） */
  job?: Job;
  /** 運んでいる物 */
  carry?: ItemStack;
  /** 炎の息の待ち（ドラゴン） */
  breath?: number;
  /** アンデッド（闇魔導士のイニシエーション。src/sim/necro.ts）。時間では消えない（until は使わない） */
  undead?: UndeadState;
}

/** ゴーレムが襲撃者の狙いを引きつける強さ（距離をこのマスぶん近く見せる） */
export const GOLEM_TAUNT = 5;
/** 戦う相手を探す範囲（召喚士か自分から） */
const ENGAGE = 8;
/** 召喚士から離れていたら寄っていく距離 */
const FOLLOW = 2;

const isWorker = (a: Animal) => a.def === 'fairy' || a.def === 'golem';
export const isSummon = (a: Animal): boolean => !!a.summon;
/** 召喚獣の強さ */
export const summonStats = (a: Animal) => summonEffect(a.def, a.summon?.p ?? 0);
/** 召喚獣の与えるダメージの倍率・受けるダメージの倍率 */
export const summonDealt = (a: Animal) => (a.summon?.undead ? undeadStats(a).dmg : summonStats(a).dmg);
export const summonTaken = (a: Animal) => (a.summon?.undead ? undeadStats(a).taken : summonStats(a).taken);
/** 呼んだ住人 */
export function summonerOf(w: World, a: Animal): Colonist | undefined {
  return a.summon ? w.colonists.find((c) => c.id === a.summon!.by) : undefined;
}
/** 住人が呼んだ、まだいる召喚獣 */
export function summonsOf(w: World, cid: number, def?: string): Animal[] {
  return w.animals.filter((a) => !a.gone && a.summon?.by === cid && !a.summon.undead && (!def || a.def === def));
}

// ---------------------------------------------------------------------------
// 魔法の効果
// ---------------------------------------------------------------------------
/** (x,y) のまわりの、空いていて歩けるマス（近い順。taken は使用済み） */
function freeTilesNear(w: World, x: number, y: number, n: number, taken: Set<number>, maxR = 4): number[] {
  const out: number[] = [];
  const occupied = new Set<number>();
  for (const u of [...w.colonists, ...w.enemies, ...w.animals]) if (!(u as { gone?: boolean }).gone) occupied.add(w.idx(u.x, u.y));
  for (let r = 0; r <= maxR && out.length < n; r++) {
    const ring: number[] = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = x + dx, ty = y + dy;
        if (!w.inBounds(tx, ty)) continue;
        const i = w.idx(tx, ty);
        if (taken.has(i) || occupied.has(i) || !w.walkable(i)) continue;
        if (!hasLOS(w, { x, y }, { x: tx, y: ty })) continue;
        ring.push(i);
      }
    }
    ring.sort((a, b) => dist({ x, y }, { x: w.xy(a)[0], y: w.xy(a)[1] }) - dist({ x, y }, { x: w.xy(b)[0], y: w.xy(b)[1] }));
    for (const i of ring) if (out.length < n) out.push(i);
  }
  for (const i of out) taken.add(i);
  return out;
}

/** 位置を移す（移動の途中・経路は捨てる） */
function teleport(u: { x: number; y: number; fromX: number; fromY: number; moveProgress: number; path: number[] }, x: number, y: number): void {
  u.x = u.fromX = x;
  u.y = u.fromY = y;
  u.moveProgress = 1;
  u.path = [];
}

/** サモン: 範囲の中の者を自分のそばへ（眠っている人・ベッドの人・捕虜・運ばれている人は動かさない） */
function pull(u: Unit, w: World, p: number, t: SpellTarget): boolean {
  const r = pullEffect(p).radius;
  const inArea = (o: { x: number; y: number }) => Math.abs(o.x - t.x) <= r && Math.abs(o.y - t.y) <= r;
  type Movable = { id: number; x: number; y: number; fromX: number; fromY: number; moveProgress: number; path: number[] };
  const who: Movable[] = [];
  for (const c of w.colonists) if (c !== u && inArea(c) && !c.carriedBy && !c.asleep && !c.bedId) who.push(c);
  for (const e of w.enemies) if (e !== u && !e.gone && inArea(e) && !e.carriedBy && e.state !== 'prisoner' && !e.bedId) who.push(e);
  for (const a of w.animals) if (!a.gone && inArea(a) && !a.asleep) who.push(a);
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'pull', until: w.tick + 36, r });
  if (!who.length) return true; // 誰もいなくてもマナは使う（狙いは外れていない）
  // 近い者から、自分のまわりの空いたマスへ
  who.sort((a, b) => dist(a, u) - dist(b, u));
  const taken = new Set<number>([w.idx(u.x, u.y)]);
  const spots = freeTilesNear(w, u.x, u.y, who.length, taken);
  who.forEach((o, k) => {
    const i = spots[k];
    if (i === undefined) return;
    const [x, y] = w.xy(i);
    if (dist(o, u) <= dist({ x, y }, u)) return; // もう近い
    w.effects.push({ x1: o.x, y1: o.y, x2: x, y2: y, kind: 'blink', until: w.tick + 30 });
    teleport(o, x, y);
    const a = o as Animal;
    if ('heldBy' in a) a.heldBy = 0;
  });
  w.version++;
  return true;
}

/** 召喚獣を呼ぶ */
export function spawnSummons(w: World, by: Colonist, def: string, p: number, x: number, y: number): Animal[] {
  const d = ANIMAL_BY_KEY[def];
  const e = summonEffect(def, p);
  const spots = freeTilesNear(w, x, y, e.count, new Set(), 3);
  const out: Animal[] = [];
  for (const i of spots) {
    const [sx, sy] = w.xy(i);
    const a: Animal = {
      id: w.nextId++, def, name: d.name, x: sx, y: sy, fromX: sx, fromY: sy, moveProgress: 1, stepTicks: 1, path: [],
      tame: true, food: 1, produce: 0, idle: 30, leaveAt: Infinity, exit: i, heldBy: 0, tameWanted: false,
      health: newHealth(d.body, d.bodySize * e.size),
      summon: { by: by.id, until: w.tick + Math.round(e.hours * TICKS_PER_HOUR), p, at: w.tick },
    };
    w.animals.push(a);
    w.effects.push({ x1: sx, y1: sy, x2: sx, y2: sy, kind: 'summon', until: w.tick + 50, r: d.size * 1.6 });
    out.push(a);
  }
  if (out.length) w.onLog(`${by.name}が${d.name}${out.length > 1 ? `を${out.length}体` : 'を'}呼び出した`);
  w.version++;
  return out;
}

/** 召喚士の魔法の効果（applySpell から）。住人だけが使える */
export function applySummonSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'summon') return pull(u, w, p, t);
  if (!isColonist(u)) return false;
  return spawnSummons(w, u, SUMMON_SPELLS[key], p, t.x, t.y).length > 0;
}

/** 狙った場所に呼べるか */
export function summonSpotProblem(w: World, key: string, x: number, y: number): string | null {
  if (!SUMMON_SPELLS[key]) return null;
  return w.walkable(w.idx(x, y)) ? null : '呼び出せない場所です';
}

// ---------------------------------------------------------------------------
// 召喚獣のふるまい
// ---------------------------------------------------------------------------
/** 消える（運んでいた物はその場に落とす。予約も外す） */
export function vanishSummon(w: World, a: Animal, msg: string): void {
  if (a.gone) return;
  const s = a.summon!;
  if (s.carry) w.dropItem(a.x, a.y, s.carry.def, s.carry.count, s.carry.q ?? 0, s.carry.age ?? 0, s.carry.keep);
  s.carry = undefined;
  releaseSummonJob(w, a);
  a.gone = true;
  w.effects.push({ x1: a.x, y1: a.y, x2: a.x, y2: a.y, kind: s.undead ? 'necro' : 'summon', until: w.tick + 30, r: ANIMAL_BY_KEY[a.def].size * 1.2 });
  // アンデッドは崩れて土に還る（死体は残らない）
  if (s.undead && (!msg || msg.endsWith('力尽きて消えてしまった'))) msg = `${a.name}は崩れて土に還った`;
  w.onLog(msg);
  w.version++;
}

function releaseSummonJob(w: World, a: Animal): void {
  const job = a.summon?.job;
  if (job) for (const r of job.reserve) if (w.reservations.get(r) === a.id) w.reservations.delete(r);
  if (a.summon) a.summon.job = undefined;
}

/** 毎 tick（tickAnimal から） */
export function tickSummon(a: Animal, w: World): void {
  const s = a.summon!;
  const name = a.name;
  if (s.undead) {
    // アンデッド: 時間では消えない。血は流れず、傷はある程度自然に治る
    if (w.tick % 60 === a.id % 60) {
      a.health.blood = 1;
      if (a.health.injuries.length) tickHealth(a.health, 60, undeadStats(a).heal * buffPower(a, 'regen', w.tick, 1) * deathlessHeal(a));
      a.health.blood = 1;
      if (healthDown(a.health)) return vanishSummon(w, a, '');
    }
  } else {
    if (w.tick >= s.until) return vanishSummon(w, a, `${name}は時間が来て還っていった`);
    if (w.tick % 60 === a.id % 60 && (a.health.injuries.length || a.health.blood < 1)) {
      if (tickHealth(a.health, 60, buffPower(a, 'regen', w.tick, 1) * deathlessHeal(a)) === 'bled' || healthDown(a.health)) return vanishSummon(w, a, `${name}は力尽きて消えてしまった`);
    }
  }
  if (a.downed) return vanishSummon(w, a, `${name}は力尽きて消えてしまった`);
  if (a.cooldown) a.cooldown--;
  if (s.breath) s.breath--;
  if (a.moveProgress < 1) {
    a.moveProgress = Math.min(1, a.moveProgress + (ANIMAL_BY_KEY[a.def].moveSpeed * gravityMult(w, a.x, a.y) * quickMove(a)) / a.stepTicks);
    return;
  }
  const fighting = s.undead ? undeadCombat(w, a) : summonCombat(w, a);
  if (a.path.length) {
    const next = a.path[0];
    if (!w.canStep(next, true)) {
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
  if (fighting) return;
  if (s.undead) return idleNear(w, a);
  if (isWorker(a) && summonWork(w, a)) return;
  idleNear(w, a);
}

/** 戦う相手を探して戦う。召喚士に付き従っている間も true（ふだんの行動をしない） */
function summonCombat(w: World, a: Animal): boolean {
  const m = summonerOf(w, a);
  const master = m && !m.downed && !m.carriedBy ? m : undefined;
  // フェアリー・ゴーレムは召喚士の徴兵中だけ付き従う。ふだんは自分のまわりの敵だけ相手にする
  const follows = !!master && (!isWorker(a) || master.drafted);
  const anchor = follows ? master! : a;
  if (a.fightId) {
    const t = findTarget(w, a.fightId);
    if (t && dist(t.u, anchor) <= ENGAGE + 2 && chaseAndAttack(w, a, a.fightId)) {
      breathe(w, a, t.u);
      return true;
    }
    a.fightId = undefined;
  }
  if (w.tick % 20 === a.id % 20) {
    let near: { id: number; x: number; y: number } | null = null, nd = ENGAGE;
    for (const e of w.enemies) {
      if (e.state !== 'raid') continue;
      const d = dist(e, anchor);
      if (d < nd) (nd = d), (near = e);
    }
    for (const o of w.animals) {
      if (!isHostileAnimal(w, o)) continue;
      const d = dist(o, anchor);
      if (d < nd) (nd = d), (near = o);
    }
    if (near) {
      if (isWorker(a)) releaseSummonJob(w, a);
      a.fightId = near.id;
      a.emote = { text: '！', until: w.tick + 100 };
      return chaseAndAttack(w, a, near.id);
    }
  }
  if (!follows) return false;
  if (isWorker(a)) releaseSummonJob(w, a);
  // 召喚士のそばへ
  if (Math.max(Math.abs(master!.x - a.x), Math.abs(master!.y - a.y)) > FOLLOW) {
    if (!a.path.length || w.tick % 30 === a.id % 30) {
      const p = w.path(w.idx(a.x, a.y), w.idx(master!.x, master!.y), true, true);
      a.path = p ? p.slice(0, 4) : [];
    }
  } else if (a.path.length > 1 && w.tick % 30 === a.id % 30) a.path = a.path.slice(0, 1);
  return true;
}

/** ドラゴンの炎の息: 相手のまわりの敵をまとめて焼く（地形には火をつけない） */
function breathe(w: World, a: Animal, t: { x: number; y: number }): void {
  const s = a.summon!;
  if (a.def !== 'dragon' || (s.breath ?? 0) > 0) return;
  if (dist(a, t) > BREATH_RANGE || !hasLOS(w, a, t)) return;
  const dmg = summonStats(a).breath;
  s.breath = breathCooldown(s.p);
  a.cooldown = Math.max(a.cooldown ?? 0, 40);
  w.effects.push({ x1: a.x, y1: a.y, x2: t.x, y2: t.y, kind: 'breath', until: w.tick + 40 });
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'fire', until: w.tick + 40, r: BREATH_RADIUS });
  const inArea = (o: { x: number; y: number }) => Math.abs(o.x - t.x) <= BREATH_RADIUS && Math.abs(o.y - t.y) <= BREATH_RADIUS;
  const roll = () => Math.max(1, Math.round(dmg * (0.8 + w.rng.next() * 0.4)));
  for (const e of [...w.enemies]) {
    if (e.state !== 'raid' || !inArea(e)) continue;
    const n = roll();
    e.emote = { text: `-${n}`, until: w.tick + 40 };
    w.hurtEnemy(e, n, 'burn');
  }
  for (const o of [...w.animals]) if (isHostileAnimal(w, o) && inArea(o)) hurtAnimal(w, o, roll(), a, 'burn');
  a.emote = { text: '🔥', until: w.tick + 60 };
}

/** 手が空いたら召喚士（いなければ拠点）のそばをうろうろする */
function idleNear(w: World, a: Animal): void {
  if (a.idle > 0) {
    a.idle--;
    return;
  }
  a.idle = 90 + w.rng.int(200);
  const m = summonerOf(w, a);
  const [hx, hy] = m && !m.downed ? [m.x, m.y] : w.home();
  const x = hx + w.rng.int(7) - 3, y = hy + w.rng.int(7) - 3;
  if (!w.inBounds(x, y) || !w.walkable(w.idx(x, y))) return;
  const p = w.path(w.idx(a.x, a.y), w.idx(x, y), false, true);
  if (p) a.path = p.slice(0, 12);
}

// ---- 仕事（フェアリー: 掃除・運搬 / ゴーレム: 採掘・運搬） ----
/** 仕事をしていれば true */
function summonWork(w: World, a: Animal): boolean {
  const s = a.summon!;
  if (!s.job) {
    if (s.carry) {
      // 運び先がなくなった物を持っている: その場に置く
      w.dropItem(a.x, a.y, s.carry.def, s.carry.count, s.carry.q ?? 0, s.carry.age ?? 0, s.carry.keep);
      s.carry = undefined;
    }
    if (w.tick % 60 !== a.id % 60) return false;
    const worker: Worker = { id: a.id, x: a.x, y: a.y, path: [] };
    const job = a.def === 'fairy' ? findCleaning(worker, w) ?? findStoreHaul(worker, w) : findMining(worker, w) ?? findStoreHaul(worker, w);
    if (!job) return false;
    s.job = job;
    a.path = worker.path;
  }
  const r = runJob(w, a, s.job!);
  if (r !== 'continue') releaseSummonJob(w, a);
  return true;
}

type Status = 'continue' | 'done' | 'fail';

/** そこへ行く（着いていれば true）。行けなければ 'fail' */
function goTo(w: World, a: Animal, job: Job, i: number, adjacent: boolean): boolean | 'fail' {
  const [tx, ty] = w.xy(i);
  const d = Math.max(Math.abs(tx - a.x), Math.abs(ty - a.y));
  if (adjacent ? d <= 1 : d === 0) return true;
  if (!a.path.length) {
    const p = w.path(w.idx(a.x, a.y), i, adjacent, true);
    if (!p || !p.length || ++job.fails > 20) return 'fail';
    a.path = p;
  }
  return false;
}

function runJob(w: World, a: Animal, job: Job): Status {
  const s = a.summon!;
  const speed = summonStats(a).work;
  switch (job.kind) {
    case 'clean': {
      const f = w.filth.get(job.target);
      if (!f) return 'done';
      if (job.stage === 0) {
        const g = goTo(w, a, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = 0;
      }
      job.work += speed;
      if (job.work < FILTHS[f.kind].cleanTicks) return 'continue';
      job.work = 0;
      return w.cleanFilth(job.target) ? 'done' : 'continue';
    }
    case 'mine': {
      if (!TERRAINS[w.map.tiles[job.target]].minable || w.designations.get(job.target) !== 'mine') return 'fail';
      if (job.stage === 0) {
        const g = goTo(w, a, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = 0;
      }
      job.work += speed;
      if (w.tick % 40 === a.id % 40) w.effects.push({ x1: a.x, y1: a.y, x2: w.xy(job.target)[0], y2: w.xy(job.target)[1], kind: 'melee', until: w.tick + 10 });
      if (job.work < MINE_WORK) return 'continue';
      w.mineTile(job.target);
      return 'done';
    }
    case 'haul': {
      if (job.stage === 0) {
        const st = w.items.get(job.target);
        if (!st || st.def !== job.def) return 'fail';
        const g = goTo(w, a, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        const room = w.stockpileRoom(job.dest!, st.def, st.q ?? 0);
        if (room <= 0) return 'fail';
        const n = Math.min(room, carryLimit(st.def, summonStats(a).carry));
        if (n <= 0) return 'fail';
        s.carry = w.takeItem(job.target, n) ?? undefined;
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      const g = goTo(w, a, job, job.dest!, false);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      if (s.carry) {
        const left = w.addItemAt(job.dest!, s.carry.def, s.carry.count, s.carry.q ?? 0, s.carry.age ?? 0, s.carry.keep);
        if (left > 0) w.dropItem(a.x, a.y, s.carry.def, left, s.carry.q ?? 0, s.carry.age ?? 0, s.carry.keep);
        s.carry = undefined;
      }
      return 'done';
    }
  }
  return 'fail';
}
/** ゴーレムが岩1マスを掘る工数（住人の採掘と同じ 520 tick を速さ1で） */
const MINE_WORK = 520;

/** 残り時間（時間） */
export function summonHoursLeft(w: World, a: Animal): number {
  return Math.max(0, (a.summon!.until - w.tick) / TICKS_PER_HOUR);
}
/** 今していること（UI 用） */
export function summonStatus(w: World, a: Animal): string {
  const s = a.summon!;
  if (a.fightId) return '戦っている';
  const m = summonerOf(w, a);
  if (m && !m.downed && (!isWorker(a) || m.drafted)) return `${m.name}に付き従っている`;
  if (s.job) {
    if (s.job.kind === 'clean') return '掃除している';
    if (s.job.kind === 'mine') return '採掘している';
    if (s.job.kind === 'haul') return s.carry ? `${ITEM_BY_KEY[s.carry.def].name}を運んでいる` : '運搬に向かっている';
  }
  return 'ひと休み';
}
