import { wakeNear } from './outsider';
import { THING_BY_KEY, stuffOf, thingCost, thingName } from '../data/things';
import { STUFF_BY_KEY } from '../data/stuff';
import { ITEM_BY_KEY, storeCat } from '../data/items';
import { TERRAINS } from '../data/terrain';
import { SKY_BY_KEY } from '../data/weather';
import { CORPSE_BONES_DAYS } from '../data/items';
import { hurtAnimal } from './animals';
import { emote } from './colonist';
import type { Thing } from './types';
import { setSky } from './weather';
import type { World } from './world';

/**
 * 火事。マスごとに火があり、勢い size（0..1）を持つ。
 * - 燃える物（植物・作物・木や布の建物/家具/床・燃えるアイテム）があると勢いが増し、なければ弱まって消える。
 * - 燃えている物の耐久度を削る（植物・床は燃え尽きるまでの量 burn をためる）。
 * - 周囲8マスの燃える物へ飛び火する。
 * - 雨（雨・霧雨・暴風雨・雷雨）のあいだは勢いが増さず、マップ全体で少しずつ弱まる。
 * - 住人は消火（叩いて勢いを削る。勢いが強いと何度か叩く必要がある）。
 */
export interface Fire {
  size: number;
  /** 耐久度のない物（植物・作物・床）が燃え尽きるまでの蓄積 */
  burn?: number;
}

/** 火の更新間隔（tick） */
export const FIRE_STEP = 30;
/** 燃える物があるときの勢いの増え方（1回ごと） */
export const FIRE_GROW = 0.05;
/** 燃える物がないときの弱まり方 */
export const FIRE_FADE = 0.08;
/** 勢い1のときの1回あたりのダメージ（耐久度） */
export const FIRE_DAMAGE = 8;
/** 勢い1のときの1回あたりの飛び火の確率 */
export const FIRE_SPREAD = 0.08;
/** 飛び火・着火したばかりの勢い */
export const FIRE_START = 0.15;
/** 消火: 1回叩くと減る勢い・叩く間隔（tick） */
export const BEAT_POWER = 0.35;
export const BEAT_TICKS = 45;
/** 火の数の上限（重くならないように） */
export const MAX_FIRES = 1500;
/** 大火事の救済: マップのこの割合のマスが燃えたら雨を降らせる */
export const RELIEF_FIRE_SHARE = 0.08;
/** 救済の雨の「マップの8%」を数える広さの上限（広いマップで燃え広がりすぎないように。120×120 相当で約1150マス。火の数の上限より少なく） */
export const RELIEF_AREA_CAP = 120 * 120;

/** 燃える素材（材質の燃えやすさ 0.5 以上） */
const flammableMaterial = (k: string) => (STUFF_BY_KEY[k]?.flammability ?? 0) >= 0.5;

/** 燃える設置物か（植物・作物、木や布でできた物。材質で変わる） */
export function thingFlammable(def: string, stuff?: string): boolean {
  const d = THING_BY_KEY[def];
  if (!d) return false;
  if (d.category === 'plant' || d.category === 'crop') return true;
  const cost = Object.entries(thingCost(def, stuff));
  const total = cost.reduce((a, [, n]) => a + n, 0);
  if (!total) return false;
  const fl = cost.reduce((a, [k, n]) => a + (flammableMaterial(k) ? n : 0), 0);
  return fl / total >= 0.3;
}

/** 燃えるアイテムか（鉱石・金属・銀貨・武器・医療用の義肢は燃えない） */
export function itemFlammable(def: string): boolean {
  const it = ITEM_BY_KEY[def];
  if (!it || def === 'prosthetic') return false;
  const cat = storeCat(def);
  return cat !== 'mineral' && cat !== 'silver' && cat !== 'weapon';
}

/** 耐久度のない物が燃え尽きるまでの量 */
function burnHp(def: string): number {
  const d = THING_BY_KEY[def];
  if (d.category === 'plant') return def === 'tree' ? 100 : 40;
  if (d.category === 'crop') return 25;
  return 60; // 床
}

function liveThing(w: World, id: number): Thing | undefined {
  const th = id ? w.things.get(id) : undefined;
  return th && !th.bp ? th : undefined;
}

/** マスに燃える物があるか */
export function hasFuel(w: World, i: number): boolean {
  const m = liveThing(w, w.mainGrid[i]);
  if (m && thingFlammable(m.def, stuffOf(m))) return true;
  const r = liveThing(w, w.rugGrid[i]);
  if (r && thingFlammable(r.def, stuffOf(r))) return true;
  const f = liveThing(w, w.floorGrid[i]);
  if (f && thingFlammable(f.def, stuffOf(f))) return true;
  const s = w.items.get(i);
  return !!s && itemFlammable(s.def);
}

/** 火をつける。force: 燃える物がなくてもつける（落雷）。ついたら true */
export function ignite(w: World, i: number, size = FIRE_START, force = false): boolean {
  if (i < 0 || i >= w.fires.capacity) return false;
  const t = TERRAINS[w.map.tiles[i]];
  if (t.key === 'water' || t.key === 'shallow') return false;
  const f = w.fires.map.get(i);
  if (f) {
    f.size = Math.max(f.size, size);
    return true;
  }
  if (!force && !hasFuel(w, i)) return false;
  if (w.fires.map.size >= MAX_FIRES) return false;
  w.fires.map.set(i, { size: Math.min(1, size) });
  w.fires.version++;
  if (w.snow[i]) w.setSnow(i, 0);
  return true;
}

/** 消火（叩く）。消えたら true */
export function beatFire(w: World, i: number, power = BEAT_POWER): boolean {
  const f = w.fires.map.get(i);
  if (!f) return true;
  f.size -= power;
  if (f.size > 0) return false;
  w.fires.map.delete(i);
  w.fires.version++;
  return true;
}

/** 燃えている物を傷める（耐久度0で燃え落ちる。素材は残らない） */
function burnThing(w: World, th: Thing, f: Fire, dmg: number): void {
  const m = w.thingMaxHp(th);
  if (m) {
    const before = w.thingHp(th);
    th.hp = Math.max(0, before - dmg);
    if (Math.ceil(th.hp / 5) !== Math.ceil(before / 5)) w.version++;
    if (th.hp > 0) return;
  } else {
    f.burn = (f.burn ?? 0) + dmg;
    if (f.burn < burnHp(th.def)) return;
    f.burn = 0;
  }
  const d = THING_BY_KEY[th.def];
  w.removeThing(th.id);
  w.dropCraftContents(th);
  if (th.buried) w.dropCorpse(th.x, th.y, th.buried.def, th.buried.name, CORPSE_BONES_DAYS);
  if (d.category !== 'plant' && d.category !== 'crop') w.onLog(`🔥 ${thingName(th)}が燃え落ちた`);
}

/** マスの上の住人・敵・動物がやけどする */
function burnPawns(w: World, i: number, size: number): void {
  const [x, y] = w.xy(i);
  const roll = () => w.rng.next() < size * 0.4;
  const dmg = () => 2 + w.rng.int(4);
  for (const c of w.colonists) {
    if (c.x !== x || c.y !== y || c.carriedBy || !roll()) continue;
    w.hurtColonist(c, dmg(), 'burn');
    if (!c.downed) emote(c, w, 'あちち！', 60);
  }
  for (const e of w.enemies) {
    if (e.x !== x || e.y !== y || e.gone || e.carriedBy || !roll()) continue;
    w.hurtEnemy(e, dmg(), 'burn');
  }
  for (const a of w.animals) {
    if (a.x !== x || a.y !== y || a.gone || !roll()) continue;
    hurtAnimal(w, a, dmg(), undefined, 'burn');
  }
}

const NEIGHBORS: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** 火の更新（FIRE_STEP ごと） */
export function tickFires(w: World): void {
  const fires = w.fires.map;
  if (!fires.size) {
    w.fires.alerted = false;
    return;
  }
  const sky = SKY_BY_KEY[w.sky.kind];
  const rainy = sky.douse > 0;
  const spread: number[] = [];
  let inHome = false;
  for (const [i, f] of fires) {
    const fuel = hasFuel(w, i);
    const wet = rainy && !w.roofed(i); // 屋根の下は雨が当たらない
    if (fuel && !wet) f.size = Math.min(1, f.size + FIRE_GROW);
    if (!fuel) f.size -= FIRE_FADE;
    if (wet) f.size -= sky.douse;
    if (f.size <= 0) {
      fires.delete(i);
      w.fires.version++;
      continue;
    }
    if (w.inHome(i)) inHome = true;
    if (fuel) {
      const dmg = FIRE_DAMAGE * f.size;
      const m = liveThing(w, w.mainGrid[i]);
      if (m && thingFlammable(m.def, stuffOf(m))) burnThing(w, m, f, dmg);
      else {
        const rg = liveThing(w, w.rugGrid[i]);
        const fl = rg && thingFlammable(rg.def, stuffOf(rg)) ? rg : liveThing(w, w.floorGrid[i]);
        if (fl && thingFlammable(fl.def, stuffOf(fl))) burnThing(w, fl, f, dmg);
      }
      const s = w.items.get(i);
      if (s && ITEM_BY_KEY[s.def].explosive) manaBlast(w, i, s.count);
      else if (s && itemFlammable(s.def)) {
        const corpse = !!ITEM_BY_KEY[s.def].corpse;
        if (w.rng.next() < f.size * (corpse ? 0.08 : s.count > 1 ? 0.6 : 0.25)) w.takeItem(i, Math.max(1, Math.round(s.count * 0.15)));
      }
    }
    burnPawns(w, i, f.size);
    // 飛び火（周囲8マスの燃える物）
    if (w.rng.next() < f.size * FIRE_SPREAD * (rainy ? 0.4 : 1)) {
      const [x, y] = w.xy(i);
      const cand: number[] = [];
      for (const [dx, dy] of NEIGHBORS) {
        const nx = x + dx, ny = y + dy;
        if (!w.inBounds(nx, ny)) continue;
        const j = w.idx(nx, ny);
        if (!fires.has(j) && hasFuel(w, j)) cand.push(j);
      }
      if (cand.length) spread.push(cand[w.rng.int(cand.length)]);
    }
  }
  for (const j of spread) ignite(w, j);
  // 大火事（マップの8%が燃えている）なら救済の雨（寒くても雪にならない）
  if (fires.size >= RELIEF_FIRE_SHARE * Math.min(w.width * w.height, RELIEF_AREA_CAP) && !rainy) {
    setSky(w, 'rain');
    w.sky.relief = true;
    w.notice('🌧 大火事を鎮めるように雨が降りだした');
  }
  if (inHome && !w.fires.alerted) {
    w.fires.alerted = true;
    w.notice('🔥 火事だ！ 住人が消火に向かう');
  } else if (!inHome) w.fires.alerted = false;
}

/** 液化マナの爆発の半径（量が多いほど広い）とダメージ */
export function manaBlastSize(count: number): { r: number; dmg: number } {
  return { r: count >= 400 ? 3 : count >= 100 ? 2 : 1, dmg: 8 + Math.min(30, count * 0.06) };
}

/** 液化マナに火がついて爆発する（山はなくなる。周りの人・物を傷つけ、燃える物に火をつける。隣の液化マナにも引火） */
export function manaBlast(w: World, i: number, count: number): void {
  w.items.delete(i);
  w.version++;
  const [x, y] = w.xy(i);
  const { r, dmg } = manaBlastSize(count);
  wakeNear(w, x, y, r);
  const near = (p: { x: number; y: number }) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
  const hit = (d: number) => Math.max(1, Math.round(dmg * (1 - (0.5 * d) / (r + 1))));
  for (const c of [...w.colonists]) {
    const d = near(c);
    if (d <= r && !c.carriedBy) w.hurtColonist(c, hit(d), 'burn');
  }
  for (const e of [...w.enemies]) {
    const d = near(e);
    if (d <= r && !e.gone && !e.carriedBy) w.hurtEnemy(e, hit(d), 'burn');
  }
  for (const a of [...w.animals]) {
    const d = near(a);
    if (d <= r && !a.gone) hurtAnimal(w, a, hit(d), undefined, 'burn');
  }
  for (const th of [...w.things.values()]) {
    if (th.bp || !w.things.has(th.id) || near(th) > r) continue;
    if (w.thingMaxHp(th)) w.damageThing(th, hit(near(th)) * 3);
  }
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (!w.inBounds(x + dx, y + dy)) continue;
    const j = w.idx(x + dx, y + dy);
    const s = w.items.get(j);
    if (s && ITEM_BY_KEY[s.def].explosive) ignite(w, j, 1);
    else if (w.rng.next() < 0.6) ignite(w, j, 0.5);
  }
  w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'explosion', until: w.tick + 60, r });
  w.notice(`💥 液化マナ${count}個に火がついて爆発した！`);
}

/** マップの火の状態（World.fires） */
export class FireState {
  map = new Map<number, Fire>();
  /** 描画用の変更カウンタ */
  version = 0;
  /** コロニーゾーンの火事をお知らせ済み */
  alerted = false;
  constructor(public capacity: number) {}
}
