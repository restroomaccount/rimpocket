/**
 * 時空術士の魔法（エアウォール・ワープ・ストップ・アクセラレーション・タイムリープ）と、癒術士のリザレクション。
 * - エアウォール: 見えない壁 Thing 'airwall'（通れず射線もさえぎる。expireAt で消える。土台F）
 * - ワープ: 範囲の者と物を送り先へ（相対位置を保つ。マップの外へは送れない。土台H）
 * - ストップ: 状態効果 'stop'（範囲の全員。動けず魔法も使えないが、ダメージを受けない。土台C）
 * - アクセラレーション / タイムリープ: 年齢・植物の成長・食べ物の傷みを進める/戻す（土台P）。
 *   タイムリープは熟練度5でけがと失った部位、熟練度10で住人の死体（土台L）も戻す
 */
import { ITEM_BY_KEY } from '../data/items';
import { THING_BY_KEY } from '../data/things';
import {
  SPELL_BY_KEY, TICKS_PER_SEC, YEAR_GROWTH, YEAR_SPOIL, accelEffect, airwallEffect, leapEffect, resurrectEffect, stopEffect, warpEffect,
} from '../data/spells';
import type { Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { cancelCast, type Mage } from './magic';
import { bumpTiles, isPlant, wallFree } from './nature';
import { reviveColonist, revivableNear } from './revive';
import { syncHp } from './health';
import { hasLOS, dist } from './combat';
import type { Colonist } from './types';
import type { Enemy } from './enemies';
import type { World } from './world';

/** 時間が止まっている（ストップ） */
export const stopped = (u: Buffed): boolean => !!u.buffs?.some((b) => b.key === 'stop');
/** ストップ・気絶（ヒドゥンハンド）: その間は何もしない（tick を飛ばす） */
export const frozen = (u: Buffed): boolean => !!u.buffs?.some((b) => b.key === 'stop' || b.key === 'stun');

/** 年齢の下限・上限 */
const MIN_AGE = 15;
const MAX_AGE = 120;

type Pawn = { id: number; x: number; y: number; fromX: number; fromY: number; moveProgress: number; path: number[]; gone?: boolean; buffs?: Buffed['buffs'] };
const inSquare = (o: { x: number; y: number }, x: number, y: number, r: number) => Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r;

/** 範囲の中のポーン全員（住人・敵・動物。捕虜や運ばれている人も） */
function pawnsIn(w: World, x: number, y: number, r: number): (Colonist | Enemy | Animal)[] {
  const out: (Colonist | Enemy | Animal)[] = [];
  for (const c of w.colonists) if (inSquare(c, x, y, r)) out.push(c);
  for (const e of w.enemies) if (!e.gone && inSquare(e, x, y, r)) out.push(e);
  for (const a of w.animals) if (!a.gone && inSquare(a, x, y, r)) out.push(a);
  return out;
}

/** 狙った場所に使えるか（リザレクション・ワープの送り先）。使えるなら null */
export function chronoSpotProblem(w: World, u: { x: number; y: number }, key: string, t: { x: number; y: number; x2?: number; y2?: number }): string | null {
  if (key === 'resurrect') return revivableNear(w, t.x, t.y) === null ? '生き返らせられる住人の死体がありません' : null;
  return null;
}

/** 時空術士の魔法・リザレクションの効果（applySpell から）。使えなければ false */
export function applyChronoSpell(u: Mage, w: World, key: string, p: number, t: { x: number; y: number; x2?: number; y2?: number }): boolean {
  switch (key) {
    case 'resurrect': {
      const i = revivableNear(w, t.x, t.y);
      if (i === null) return false;
      return !!reviveColonist(w, i, resurrectEffect(p).blood);
    }
    case 'airwall': {
      const e = airwallEffect(p);
      const m = u.magic!;
      const cost = SPELL_BY_KEY.airwall.cost;
      const can = Math.min(e.length, Math.floor((m.mana + 1e-6) / cost)); // マナが足りるぶんだけ
      const tiles = bumpTiles(w, u, t.x, t.y, e.length).filter(([x, y]) => wallFree(w, x, y)).slice(0, can);
      if (!tiles.length) return false;
      const until = w.tick + Math.round(e.secs * TICKS_PER_SEC);
      for (const [x, y] of tiles) {
        w.addThing('airwall', x, y, { expireAt: until });
        w.displaceFrom(w.idx(x, y));
        w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'time', until: w.tick + 30, r: 0.5 });
      }
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      m.mana -= (tiles.length - 1) * cost; // 1マスぶんは castSpell が引く
      return true;
    }
    case 'warp':
      return warp(u, w, p, t);
    case 'stop': {
      const e = stopEffect(p);
      const ticks = Math.round(e.secs * TICKS_PER_SEC);
      for (const o of pawnsIn(w, t.x, t.y, e.radius)) {
        addBuff(o, 'stop', w.tick, ticks, p);
        o.path = [];
        o.moveProgress = 1;
        o.fromX = o.x;
        o.fromY = o.y;
        if ('magic' in o && o.magic) cancelCast(o as Mage);
      }
      w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'time', until: w.tick + 50, r: e.radius });
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      return true;
    }
    case 'accel':
    case 'timeleap':
      return shiftTime(u, w, key === 'accel' ? 1 : -1, p, t);
  }
  return false;
}

/** 範囲の時間を進める（dir=1）/ 戻す（dir=-1） */
function shiftTime(u: Mage, w: World, dir: 1 | -1, p: number, t: { x: number; y: number }): boolean {
  const e = dir > 0 ? accelEffect(p) : leapEffect(p);
  const years = e.years * dir;
  const r = e.radius;
  // 年齢（住人・敵。止まっている者は時間の外）
  for (const o of pawnsIn(w, t.x, t.y, r)) {
    if (stopped(o)) continue;
    if ('age' in o && typeof o.age === 'number') o.age = Math.max(MIN_AGE, Math.min(MAX_AGE, o.age + years));
    // タイムリープ（熟練度5〜）: けがと失った部位を戻す
    if (dir < 0 && leapEffect(p).wounds) {
      o.health.injuries = [];
      o.health.blood = 1;
      for (const k of Object.keys(o.health.lost)) if (o.health.lost[k as keyof typeof o.health.lost] === 'lost') delete o.health.lost[k as keyof typeof o.health.lost];
      if ('needs' in o) syncHp(o as Colonist);
    }
  }
  // 植物
  for (const th of w.things.values()) {
    if (!isPlant(th) || !inSquare(th, t.x, t.y, r)) continue;
    const d = THING_BY_KEY[th.def];
    const amt = YEAR_GROWTH * years;
    if (d.crop) th.growth = Math.max(0, Math.min(1, (th.growth ?? 0) + amt));
    else if (th.mature !== undefined || amt < 0) {
      const m = Math.max(0.05, Math.min(1, (th.mature ?? 1) + amt));
      th.mature = m >= 1 ? undefined : m;
    } else if (d.regrowDays && th.growth !== undefined) th.growth = Math.max(0, Math.min(1, th.growth + amt));
  }
  // 落ちている食べ物の傷み
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (!w.inBounds(t.x + dx, t.y + dy)) continue;
      const i = w.idx(t.x + dx, t.y + dy);
      const s = w.items.get(i);
      if (!s || !ITEM_BY_KEY[s.def].spoilDays) continue;
      s.age = Math.max(0, (s.age ?? 0) + YEAR_SPOIL * years);
      if (s.age >= 1) {
        w.items.delete(i);
        w.onLog(`${ITEM_BY_KEY[s.def].name}×${s.count}が一瞬で腐ってしまった`);
      }
    }
  }
  // タイムリープ（熟練度10）: 住人の死体を生き返らせる
  if (dir < 0 && leapEffect(p).death) {
    for (;;) {
      const i = revivableNear(w, t.x, t.y, r);
      if (i === null || !reviveColonist(w, i)) break;
    }
  }
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'time', until: w.tick + 60, r });
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
  w.version++;
  return true;
}

/** (x,y) のまわりの、歩けて空いているマス（近い順。taken は使用済み） */
function freeNear(w: World, x: number, y: number, taken: Set<number>): number | null {
  for (let r = 0; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!w.inBounds(x + dx, y + dy)) continue;
        const i = w.idx(x + dx, y + dy);
        if (!taken.has(i) && w.walkable(i)) return i;
      }
    }
  }
  return null;
}

/** ワープ: 送る範囲 t.(x,y) の者と物を、送り先 t.(x2,y2) へ（相対位置を保つ） */
function warp(u: Mage, w: World, p: number, t: { x: number; y: number; x2?: number; y2?: number }): boolean {
  if (t.x2 === undefined || t.y2 === undefined) return false;
  const e = warpEffect(p);
  if (!w.inBounds(t.x2, t.y2) || !w.walkable(w.idx(t.x2, t.y2))) return false;
  if (dist(u, { x: t.x2, y: t.y2 }) > e.range + 0.01) return false;
  const ox = t.x2 - t.x, oy = t.y2 - t.y;
  const taken = new Set<number>();
  // ポーン（止まっている者・運ばれている者は動かない）
  for (const o of pawnsIn(w, t.x, t.y, e.radius) as Pawn[]) {
    if (stopped(o) || (o as { carriedBy?: number }).carriedBy) continue;
    const i = freeNear(w, o.x + ox, o.y + oy, taken);
    if (i === null) continue;
    taken.add(i);
    const [nx, ny] = w.xy(i);
    w.effects.push({ x1: o.x, y1: o.y, x2: nx, y2: ny, kind: 'blink', until: w.tick + 30 });
    o.x = o.fromX = nx;
    o.y = o.fromY = ny;
    o.moveProgress = 1;
    o.path = [];
    if ('heldBy' in o) (o as unknown as Animal).heldBy = 0;
    const c = o as unknown as Colonist;
    if ('needs' in c && c.job) c.job.fails = 0;
  }
  // 落ちている物
  for (let dy = -e.radius; dy <= e.radius; dy++) {
    for (let dx = -e.radius; dx <= e.radius; dx++) {
      const sx = t.x + dx, sy = t.y + dy, nx = sx + ox, ny = sy + oy;
      if (!w.inBounds(sx, sy) || !w.inBounds(nx, ny)) continue;
      const si = w.idx(sx, sy);
      const s = w.items.get(si);
      if (!s) continue;
      w.items.delete(si);
      w.reservations.delete(`item:${si}`);
      w.dropItem(nx, ny, s.def, s.count, s.q ?? 0, s.age ?? 0, s.keep);
    }
  }
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x2, y2: t.y2, kind: 'warp', until: w.tick + 40, r: e.radius });
  w.version++;
  return true;
}

/** ワープの送り先が見えているか（射程と射線。UI と命令用） */
export function warpDestProblem(w: World, u: { x: number; y: number }, p: number, x2: number, y2: number): string | null {
  if (!w.inBounds(x2, y2)) return 'マップの外へは送れません';
  if (!w.walkable(w.idx(x2, y2))) return '送れない場所です';
  if (dist(u, { x: x2, y: y2 }) > warpEffect(p).range) return '送り先が遠すぎます';
  if (!hasLOS(w, u, { x: x2, y: y2 })) return '送り先が見えません';
  return null;
}
