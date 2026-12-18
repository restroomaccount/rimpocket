/**
 * ネレイドと種族職「暗海の闘士」: 濡れ・水辺・水域と、魔法 潮の癒し・水域化・渦潮・慈雨・大海嘯。
 * - 濡れ（ユーザー決定: 心情の一部）: 浅瀬・水・水域の中、屋外の雨で、数時間「濡れた体」の軽い心情デバフ。ネレイドは種族特性で心情プラスになる
 * - 水辺: 水か浅瀬の2マス以内、または水域の中。常に効く力（傷の治り・与ダメと命中）が効く
 * - 水域（World.tideZones。セーブに入る）: 地形は変えずに重ねる。中ではだれでも濡れて動きが鈍る（ネレイドは鈍らず少し速い。ユーザー決定: すべてのポーンに）
 * - 浅瀬（体質。ユーザー決定）: ネレイドは浅瀬で遅くならず、少し速い
 * - 癒しは住人・家畜・捕虜（ユーザー決定）
 */
import { TICKS_PER_HOUR } from '../core/time';
import { PERK, SHORE_ACC } from '../data/jobs';
import { TICKS_PER_SEC, jiuEffect, tidalEffect, tidezoneEffect, tsunamiEffect, whirlpoolEffect } from '../data/spells';
import { TERRAINS } from '../data/terrain';
import { THOUGHT_BY_KEY } from '../data/thoughts';
import { addBuff, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { beatFire } from './fire';
import { anyPawn, healPawn, hurt } from './healing';
import { hasPerk, perkMult, profOf, beginCast, cannotCast, type Mage } from './magic';
import { foesAll } from './necro';
import { foesOf, spellHit, type SpellTarget } from './spellcast';
import { hurtAnimal, type Animal } from './animals';
import type { Colonist } from './types';
import type { World } from './world';

/** 水域（World.tideZones） */
export interface TideZone {
  x: number;
  y: number;
  r: number;
  until: number;
}

export const MOYO_SPELLS = ['tidal', 'tidezone', 'whirlpool', 'jiu', 'tsunami'];
/** 水域の中の動き（ネレイド以外） */
export const TIDE_SLOW = 0.6;
/** ネレイドの水の中（浅瀬・水域）の動き。陸の −5% は打ち消す */
export const NEREID_SWIM = 1.1;
/** 水辺とみなす距離（水・浅瀬から） */
export const SHORE_RANGE = 2;
/** 濡れが続く時間（thoughts の days） */
export const WET_HOURS = 4;

const WATER_IDS = new Set(TERRAINS.filter((t) => t.key === 'water' || t.key === 'shallow').map((t) => t.id));
const SHALLOW_ID = TERRAINS.find((t) => t.key === 'shallow')!.id;
const RAINY = new Set(['rain', 'drizzle', 'rainstorm', 'thunder']);

type Pos = { x: number; y: number };
const isNereid = (u: unknown) => (u as { species?: string }).species === 'moyo';

/** 水域の中か */
export function inTide(w: World, x: number, y: number): boolean {
  for (const z of w.tideZones) if (z.until > w.tick && Math.abs(x - z.x) <= z.r && Math.abs(y - z.y) <= z.r) return true;
  return false;
}
/** 水辺か（水・浅瀬の SHORE_RANGE マス以内、または水域の中） */
export function nearWater(w: World, x: number, y: number): boolean {
  if (w.tideZones.length && inTide(w, x, y)) return true;
  const r = SHORE_RANGE;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (w.inBounds(nx, ny) && WATER_IDS.has(w.map.tiles[w.idx(nx, ny)])) return true;
    }
  }
  return false;
}
/** 濡れる場所か（水・浅瀬・水域の中、屋外の雨） */
function wetSpot(w: World, c: Colonist): boolean {
  const i = w.idx(c.x, c.y);
  return WATER_IDS.has(w.map.tiles[i]) || (w.tideZones.length > 0 && inTide(w, c.x, c.y)) || (RAINY.has(w.sky.kind) && !w.roofed(w.idx(c.x, c.y)));
}

/** 濡らす（ネレイドは心地いい、ほかは濡れた体） */
export function wetColonist(c: Colonist, w: World): void {
  const key = isNereid(c) ? 'wetNereid' : 'wet';
  c.thoughts = c.thoughts.filter((t) => t.key !== 'wet' && t.key !== 'wetNereid');
  c.thoughts.push({ key, until: w.tick + Math.round((THOUGHT_BY_KEY[key]?.days ?? WET_HOURS / 24) * 24 * TICKS_PER_HOUR) });
}
/** 濡れているか */
export function isWet(c: { thoughts?: { key: string; until: number }[] }, tick: number): boolean {
  return !!c.thoughts?.some((t) => (t.key === 'wet' || t.key === 'wetNereid') && t.until > tick);
}
/** 濡れの確かめ（updateEnv から、1秒ごと） */
export function tickWet(c: Colonist, w: World): void {
  if (wetSpot(w, c)) wetColonist(c, w);
}

/** 移動の倍率（水域の中。ネレイドは鈍らず少し速い） */
export function tideMove(w: World, u: Pos): number {
  if (!w.tideZones.length || !inTide(w, u.x, u.y)) return 1;
  return isNereid(u) ? NEREID_SWIM / 0.95 : TIDE_SLOW;
}
/** ネレイドが浅瀬へ1歩進むときの、歩く時間の倍率（遅くならず少し速い） */
export function shallowStep(w: World, u: unknown, next: number): number {
  if (!isNereid(u) || w.map.tiles[next] !== SHALLOW_ID) return 1;
  return 0.95 / (TERRAINS[SHALLOW_ID].moveCost * NEREID_SWIM);
}

/** 水辺で傷の治りが速い（tideHeal） */
export function tideHealMult(w: World, c: Colonist): number {
  return hasPerk(c.magic, 'tideHeal') && nearWater(w, c.x, c.y) ? PERK.tideHeal : 1;
}
/** 水辺で戦う: 与ダメ（shoreFight） */
export function shoreDmg(w: World, a: Unit): number {
  return hasPerk(a.magic, 'shoreFight') && nearWater(w, a.x, a.y) ? PERK.shoreFight : 1;
}
/** 水辺で戦う: 命中（shoreFight） */
export function shoreAcc(w: World, a: Unit): number {
  return hasPerk(a.magic, 'shoreFight') && nearWater(w, a.x, a.y) ? SHORE_ACC : 1;
}
/** 濡れている間の受けるダメージ（wetGuard） */
export function wetGuard(w: World, t: Unit): number {
  return isColonist(t) && isWet(t, w.tick) ? perkMult(t.magic, 'wetGuard') : 1;
}

const inSq = (o: Pos, x: number, y: number, r: number) => Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r;

/** 火を消す（範囲） */
function douse(w: World, x: number, y: number, r: number): void {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (w.inBounds(x + dx, y + dy)) beatFire(w, w.idx(x + dx, y + dy), 99);
}

/** マスに人がいるか */
function occupied(w: World, x: number, y: number, skip: unknown): boolean {
  const on = (o: { x: number; y: number; gone?: boolean }) => o !== skip && !o.gone && o.x === x && o.y === y;
  return w.colonists.some(on) || w.enemies.some(on) || w.animals.some(on) || w.visitors.some(on);
}
/** (dx, dy) の向きへ n マスまで動かす。動いたら true */
export function shove(w: World, o: Pos & { fromX: number; fromY: number; moveProgress: number; path: number[] }, dx: number, dy: number, n: number): boolean {
  const sx = o.x, sy = o.y;
  for (let k = 0; k < n; k++) {
    const nx = o.x + dx, ny = o.y + dy;
    if (!w.inBounds(nx, ny) || !w.walkable(w.idx(nx, ny)) || occupied(w, nx, ny, o)) break;
    o.x = nx;
    o.y = ny;
  }
  if (o.x === sx && o.y === sy) return false;
  o.fromX = o.x;
  o.fromY = o.y;
  o.moveProgress = 1;
  o.path = [];
  w.effects.push({ x1: sx, y1: sy, x2: o.x, y2: o.y, kind: 'pull', until: w.tick + 16 });
  return true;
}

/** 敵を傷つける（動物は hurtAnimal） */
export function hitFoe(w: World, u: Unit, f: Unit | Animal, dmg: number): void {
  if ('state' in f || 'needs' in f) spellHit(w, u, f as Unit, dmg, 'bruise');
  else hurtAnimal(w, f as Animal, Math.max(1, Math.round(dmg * (0.8 + w.rng.next() * 0.4))), u, 'bruise');
}

/** 狙う暗海の闘士の魔法（applySpell から） */
export function applyMoyoSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'tidal') {
    const f = anyPawn(w, t.id);
    if (!f || !hurt(f.health)) return false;
    const e = tidalEffect(p);
    const k = nearWater(w, u.x, u.y) || nearWater(w, f.x, f.y) ? e.water : 1;
    healPawn(f, e.amount * k, e.blood * k, 0.3 + 0.04 * p);
    if (f !== (u as unknown)) w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'magic', until: w.tick + 12 });
    w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'tide', until: w.tick + 40, r: 0.6 });
    f.emote = { text: `🌊+${Math.round(e.amount * k)}`, until: w.tick + 60 };
    return true;
  }
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
  if (key === 'tidezone') {
    const e = tidezoneEffect(p);
    w.tideZones.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.secs * TICKS_PER_SEC) });
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'tide', until: w.tick + 50, r: e.radius });
    return true;
  }
  if (key === 'whirlpool') {
    const e = whirlpoolEffect(p);
    const list = foesAll(w, u).filter((f) => !('gone' in f && f.gone) && inSq(f, t.x, t.y, e.radius)).sort((a, b) => dist(a, t) - dist(b, t));
    for (const f of list) {
      shove(w, f as never, Math.sign(t.x - f.x), Math.sign(t.y - f.y), e.radius); // 近い者から中へ
      hitFoe(w, u, f, e.dmg);
      (f as { slowUntil?: number }).slowUntil = Math.max((f as { slowUntil?: number }).slowUntil ?? 0, w.tick + Math.round(e.slowSec * TICKS_PER_SEC));
    }
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'whirl', until: w.tick + 60, r: e.radius });
    return true;
  }
  if (key === 'jiu') {
    const e = jiuEffect(p);
    douse(w, t.x, t.y, e.radius);
    for (const c of w.colonists) if (inSq(c, t.x, t.y, e.radius)) wetColonist(c, w);
    w.healZones.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.secs * TICKS_PER_SEC), perSec: e.perSec, side: 'colony' });
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'rain', until: w.tick + 120, r: e.radius });
    return true;
  }
  if (key === 'tsunami') {
    const e = tsunamiEffect(p);
    douse(w, t.x, t.y, e.radius);
    const list = foesAll(w, u).filter((f) => !('gone' in f && f.gone) && inSq(f, t.x, t.y, e.radius)).sort((a, b) => dist(b, u) - dist(a, u)); // 遠い者から流す
    for (const f of list) {
      let dx = Math.sign(f.x - u.x), dy = Math.sign(f.y - u.y);
      if (!dx && !dy) dx = 1;
      shove(w, f as never, dx, dy, e.push);
      hitFoe(w, u, f, e.dmg);
      addBuff(f as Buffed, 'stun', w.tick, Math.round(e.stunSec * TICKS_PER_SEC), p);
    }
    for (const c of w.colonists) if (inSq(c, t.x, t.y, e.radius)) wetColonist(c, w);
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'wave', until: w.tick + 60, r: e.radius });
    if (isColonist(u)) w.onLog(`🌊 ${u.name}の大海嘯！`);
    return true;
  }
  return false;
}

/** 切れた水域を消す（毎秒） */
export function pruneTide(w: World): void {
  if (w.tideZones.length && w.tideZones.some((z) => z.until <= w.tick)) w.tideZones = w.tideZones.filter((z) => z.until > w.tick);
}

/** 自動で使う範囲の魔法と、範囲に要る敵の数 */
const AREA_AUTO: [string, number][] = [['tsunami', 3], ['whirlpool', 2]];
const rangeOf = (k: string, p: number) => (k === 'tsunami' ? tsunamiEffect(p) : k === 'whirlpool' ? whirlpoolEffect(p) : tidezoneEffect(p)).range;
const radiusOf = (k: string, p: number) => (k === 'tsunami' ? tsunamiEffect(p) : whirlpoolEffect(p)).radius;
/** 水域化を自動で使う、敵との近さ */
const TIDE_NEAR = 8;

/** 暗海の闘士の自動の魔法の、いちばん長い射程 */
export function moyoAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m) return 0;
  let r = m.spells.tidezone?.auto ? TIDE_NEAR : 0;
  for (const [k] of AREA_AUTO) if (m.spells[k]?.auto) r = Math.max(r, rangeOf(k, profOf(m, k)));
  return r;
}

/** 戦闘中の自動使用（tryCombatSpell から）。始めたら true */
export function tryMoyoInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!MOYO_SPELLS.some((k) => m.spells[k])) return false;
  const foes = foesOf(w, u);
  for (const [k, need] of AREA_AUTO) {
    if (!m.spells[k]?.auto || cannotCast(u, w, k)) continue;
    const p = profOf(m, k);
    if (dist(u, foe) > rangeOf(k, p) || !hasLOS(w, u, foe)) continue;
    const r = radiusOf(k, p);
    if (foes.filter((f) => !('gone' in f && (f as { gone?: boolean }).gone) && inSq(f, foe.x, foe.y, r)).length < need) continue;
    if (beginCast(u, w, k, { x: foe.x, y: foe.y })) return true;
  }
  // 水域化: 敵が近く、自分が水辺にいないとき、足もとに
  if (m.spells.tidezone?.auto && dist(u, foe) <= TIDE_NEAR && !nearWater(w, u.x, u.y) && !cannotCast(u, w, 'tidezone') && beginCast(u, w, 'tidezone', { x: u.x, y: u.y })) return true;
  return false;
}
