/**
 * コロニーの資産価値と、襲撃の強さ（脅威ポイント）。RimWorld の考え方をこのゲームの値打ちの規模（約1/10）に合わせたもの。
 * - 資産価値 = マップ上の品物 + 建物・床 + 住人の装備と衣服（運んでいる物も） + 家畜。住人そのものは数えない
 * - 脅威ポイント = 資産ぶん（増えるほど伸びが鈍る） + 住人1人ぶん × 人数、に「適応」を掛ける
 * - 適応: 住人が死んだり全員ダウンして物資を奪われたりすると、しばらく脅威ポイントが下がる（日ごとに戻る）
 * 襲撃の編成は、敵のコスト（素の強さ + 武器・防具の値打ちの2割）で予算を使い切るように選ぶ（spawnRaid）。
 */
import { ANIMAL_BY_KEY } from '../data/animals';
import { ENEMY_BY_KEY, GEAR_POINTS_PER_VALUE } from '../data/enemies';
import { itemValue, thingValue } from '../data/factions';
import { ITEM_BY_KEY, itemStuff } from '../data/items';
import { stuffOf } from '../data/things';
import { TICKS_PER_DAY } from '../core/time';
import type { World } from './world';

export interface Wealth {
  items: number;
  buildings: number;
  gear: number;
  animals: number;
  total: number;
}

/** 家畜の値打ち: お肉の量・手なずけの難しさ・産物があるか */
export function animalValue(def: string): number {
  const d = ANIMAL_BY_KEY[def];
  if (!d) return 0;
  return Math.round(20 + d.meat * 1.5 + d.tameLevel * 15 + (d.produce ? 40 : 0));
}

/** コロニーの資産価値（内訳つき） */
export function colonyWealth(w: World): Wealth {
  let items = 0, buildings = 0, gear = 0, animals = 0;
  for (const s of w.items.values()) if (ITEM_BY_KEY[s.def]?.group !== 'corpse') items += itemValue(s.def, s.q ?? 0, itemStuff(s)) * s.count;
  for (const t of w.things.values()) if (!t.bp) buildings += thingValue(t.def, t.q ?? 0, stuffOf(t));
  for (const c of w.colonists) {
    for (const g of Object.values(c.gear)) if (g) gear += itemValue(g.def, g.q ?? 0);
    if (c.carry) items += itemValue(c.carry.def, c.carry.q ?? 0, itemStuff(c.carry)) * c.carry.count;
    for (const st of c.inv ?? []) items += itemValue(st.def, st.q ?? 0, itemStuff(st)) * st.count;
  }
  for (const a of w.animals) if (a.tame && !a.gone && !a.summon) animals += animalValue(a.def);
  return { items, buildings, gear, animals, total: items + buildings + gear + animals };
}

/** 資産 → ポイント（折れ線。資産が増えるほど伸びが鈍る） */
const WEALTH_CURVE: [number, number][] = [[0, 0], [1000, 30], [5000, 120], [15000, 280], [40000, 550], [100000, 900], [300000, 1600]];
export function wealthPoints(wealth: number): number {
  const c = WEALTH_CURVE;
  if (wealth <= 0) return 0;
  for (let k = 1; k < c.length; k++) {
    const [x0, y0] = c[k - 1], [x1, y1] = c[k];
    if (wealth <= x1) return y0 + ((wealth - x0) / (x1 - x0)) * (y1 - y0);
  }
  const [xa, ya] = c[c.length - 2], [xb, yb] = c[c.length - 1];
  return yb + ((wealth - xb) / (xb - xa)) * (yb - ya);
}

/** 住人1人ぶんのポイント */
export const POINTS_PER_COLONIST = 15;
/** 脅威ポイントの下限（どんなに貧しくても敵1体ぶん） */
export const MIN_THREAT_POINTS = 35;
/** 適応: 住人が死んだとき・全員倒れて物資を奪われたときに増える量と上限、1日に戻る量 */
export const ADAPT_ON_DEATH = 0.2;
export const ADAPT_ON_WIPE = 0.25;
export const ADAPT_MAX = 0.6;
export const ADAPT_RECOVER_PER_DAY = 0.015;

export interface ThreatPoints {
  wealth: number;
  fromWealth: number;
  fromColonists: number;
  /** 適応で下げる割合 0..ADAPT_MAX */
  adapt: number;
  total: number;
}

/** いまの脅威ポイント（乱数は使わない） */
export function threatPoints(w: World): ThreatPoints {
  const wealth = colonyWealth(w).total;
  const fromWealth = wealthPoints(wealth);
  const fromColonists = POINTS_PER_COLONIST * w.colonists.length;
  const adapt = Math.max(0, Math.min(ADAPT_MAX, w.adaptation));
  const total = Math.max(MIN_THREAT_POINTS, (fromWealth + fromColonists) * (1 - adapt));
  return { wealth, fromWealth, fromColonists, adapt, total };
}

/** 適応を増やす（大きな被害を受けた） */
export function addAdaptation(w: World, v: number): void {
  w.adaptation = Math.min(ADAPT_MAX, w.adaptation + v);
}
/** 適応を時間で戻す（dt tick ぶん） */
export function recoverAdaptation(w: World, dt: number): void {
  if (w.adaptation > 0) w.adaptation = Math.max(0, w.adaptation - (ADAPT_RECOVER_PER_DAY * dt) / TICKS_PER_DAY);
}

/** 敵1体のコスト（素の強さ + 武器・防具の値打ちの2割） */
export function enemyPoints(def: string, weapon: string | null, armor: string | null, weaponStuff?: string, armorStuff?: string): number {
  const d = ENEMY_BY_KEY[def];
  return d.points + ((weapon ? itemValue(weapon, 0, weaponStuff) : 0) + (armor ? itemValue(armor, 0, armorStuff) : 0)) * GEAR_POINTS_PER_VALUE;
}
