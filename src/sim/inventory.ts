import { ITEM_BY_KEY } from '../data/items';
import type { ItemStack } from './types';
import type { World } from './world';

/**
 * インベントリ（持ち物）。住人・敵・動物・行商人・召喚獣が持つ。
 * 住人は運搬した物（下ろすまで）・持ち歩く食料・手で拾わせた物を入れる。重さの上限は運べる重さ（carryKg）。
 */
export interface HasInv {
  inv?: ItemStack[];
  /** 手に持っている物（住人。インベントリの一部として重さに数える） */
  carry?: ItemStack | null;
}

/** 体格1あたりの持てる重さ（kg）。人間の体格は1（特性で ×0.8〜1.2）、動物は 0.5〜8 */
export const KG_PER_BUILD = 40;
export const carryOfBuild = (build: number) => KG_PER_BUILD * build;

/** 持ち歩く食料の数（料理。1〜2食） */
export const FOOD_KIT = 2;

export function invOf(u: HasInv): ItemStack[] {
  return u.inv ?? [];
}

/** 持ち物の重さ（kg） */
export function invMass(u: HasInv): number {
  let kg = 0;
  for (const s of invOf(u)) kg += ITEM_BY_KEY[s.def].mass * s.count;
  if (u.carry) kg += ITEM_BY_KEY[u.carry.def].mass * u.carry.count;
  return kg;
}

/** あと何個入るか（重さの上限 kg）。少なくとも1つは持てる（何も持っていなければ） */
export function invRoom(u: HasInv, def: string, kg: number): number {
  const free = kg - invMass(u);
  const n = Math.floor(free / ITEM_BY_KEY[def].mass + 1e-9);
  return invOf(u).length || u.carry ? Math.max(0, n) : Math.max(1, n);
}

const sameStack = (a: ItemStack, b: ItemStack) =>
  a.def === b.def && (a.q ?? 0) === (b.q ?? 0) && !a.keep && !b.keep && !!a.pinned === !!b.pinned;

/** 持ち物に入れる（同じ物はまとめる。傷み具合は個数で平均） */
export function invAdd(u: HasInv, s: ItemStack): void {
  if (s.count <= 0) return;
  const inv = (u.inv ??= []);
  const add: ItemStack = { ...s };
  delete add.forbid;
  const same = inv.find((o) => sameStack(o, add));
  if (!same) {
    inv.push(add);
    return;
  }
  if (add.age || same.age) same.age = ((same.age ?? 0) * same.count + (add.age ?? 0) * add.count) / (same.count + add.count);
  same.count += add.count;
}

/** 持ち物から n 個取り出す */
export function invTake(u: HasInv, k: number, n: number): ItemStack | null {
  const inv = invOf(u);
  const s = inv[k];
  if (!s) return null;
  const m = Math.min(n, s.count);
  const out: ItemStack = { ...s, count: m };
  delete out.pinned;
  s.count -= m;
  if (s.count <= 0) inv.splice(k, 1);
  if (!inv.length) delete u.inv;
  return out;
}

/** 持ち物を1つ（k 番目）足元に下ろす */
export function invDrop(w: World, u: HasInv & { x: number; y: number }, k: number): void {
  const s = invTake(u, k, Infinity);
  if (s) w.dropItem(u.x, u.y, s.def, s.count, s.q ?? 0, s.age ?? 0, s.keep);
}

/** 持ち物を全部足元に落とす（倒れた・亡くなった） */
export function dropAllInv(w: World, u: HasInv & { x: number; y: number }): void {
  while (invOf(u).length) invDrop(w, u, 0);
}

/** 持ち歩く食料になる物（料理。デザート・人肉入りは除く） */
export function isKitFood(def: string): boolean {
  const d = ITEM_BY_KEY[def];
  return !!d.mealMood && d.mealTier !== 'dessert' && !d.human;
}

/** 持ち歩いている食料の数 */
export function kitCount(u: HasInv): number {
  let n = 0;
  for (const s of invOf(u)) if (isKitFood(s.def)) n += s.count;
  return n;
}

/**
 * 備蓄所へ下ろす物（運搬した荷物）の番号。手で拾わせた物と、持ち歩く食料（料理2食まで）は除く
 */
export function cargoIndex(u: HasInv, keepFood = true): number {
  const inv = invOf(u);
  let food = 0;
  for (let k = 0; k < inv.length; k++) {
    const s = inv[k];
    if (s.pinned) continue;
    if (keepFood && isKitFood(s.def) && food + s.count <= FOOD_KIT) {
      food += s.count;
      continue;
    }
    return k;
  }
  return -1;
}
/** 下ろす荷物のうち、持ち歩く食料として残す個数（k 番目のスタック） */
export function cargoKeep(u: HasInv, k: number): number {
  const inv = invOf(u);
  if (!isKitFood(inv[k].def)) return 0;
  let food = 0;
  for (let j = 0; j < k; j++) if (!inv[j].pinned && isKitFood(inv[j].def)) food += inv[j].count;
  return Math.max(0, FOOD_KIT - food);
}
