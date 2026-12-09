import { hashString } from '../core/rng';
import { TICKS_PER_DAY, TICKS_PER_HOUR, toCalendar } from '../core/time';
import { ANIMAL_SLEEP_HOURS } from '../data/animals';
import { ITEM_BY_KEY } from '../data/items';
import type { ItemStack } from './types';
import type { World } from './world';

/**
 * よそ者（行商人・敵・捕虜・野生動物）の満腹と睡眠。
 * 住人と同じ速さでおなかがすき・眠くなる。満腹が0のまま STARVE_DAYS 日たつと力尽きる。
 * 野生動物・家畜は src/sim/animals.ts（満腹 food・睡眠 rest は動物の定義の速さ）で、飢えだけここの定数を使う。
 */
export interface OutsiderNeeds {
  /** 満腹度 0..1 */
  food?: number;
  /** 睡眠 0..1 */
  rest?: number;
  /** 眠っている */
  asleep?: boolean;
  /** 満腹0が続いた日数（STARVE_DAYS で力尽きる） */
  starve?: number;
  /** 食べ終わる tick（食べている間は立ち止まる） */
  eatUntil?: number;
}

export const OUT_FOOD_PER_TICK = 1 / (0.9 * TICKS_PER_DAY);
export const OUT_REST_DRAIN = 1 / (0.75 * TICKS_PER_DAY);
/** 地面で眠ったときの回復（住人の地べたと同じ） */
export const OUT_REST_GAIN = 0.7 / (8 * TICKS_PER_HOUR);
/** 満腹0のまま、この日数で力尽きる */
export const STARVE_DAYS = 3;
/** これ以下は「飢えている」（草を少しずつ食む動物が0と行き来するので少し余裕をもつ） */
export const STARVING = 0.02;
/** これ未満で食事をとる */
export const HUNGRY_AT = 0.3;
/** 食べるのにかかる tick */
export const EAT_TICKS = 90;
/** 飢えているときの移動の速さ */
export const STARVE_MOVE = 0.8;

/** ID とシードから決まる 0..1（ワールドの乱数を消費しない） */
export function idRand(w: World, id: number, salt: string): number {
  return hashString(`${salt}:${w.seed}:${id}`) / 4294967296;
}

/** 前の晩に眠った人の、いまの時刻の睡眠（朝6時に満タンで、起きてから18時間で0。±0.1 のばらつき） */
export function dayRest(w: World, id: number): number {
  const awake = (toCalendar(w.tick).hour - ANIMAL_SLEEP_HOURS[1] + 24) % 24;
  return Math.max(0.1, Math.min(1, 1 - awake / 18 + (idRand(w, id, 'rest') - 0.5) * 0.2));
}

/** 夜（眠る時間帯）か */
export function nightTime(w: World): boolean {
  const h = toCalendar(w.tick).hour;
  const [from, to] = ANIMAL_SLEEP_HOURS;
  return h >= from || h < to;
}

/** 1tick 分の満腹・睡眠・飢え。resting = 横になっている（ダウン中など。眠っているのと同じに回復）。飢えて力尽きたら true */
export function tickOutsiderNeeds(u: OutsiderNeeds, resting = false): boolean {
  const lying = u.asleep || resting;
  u.food = Math.max(0, (u.food ?? 0.8) - OUT_FOOD_PER_TICK * (lying ? 0.5 : 1));
  u.rest = lying ? Math.min(1, (u.rest ?? 1) + OUT_REST_GAIN) : Math.max(0, (u.rest ?? 1) - OUT_REST_DRAIN);
  return tickStarve(u);
}
/** 飢えの進み（満腹が STARVING 以下で進み、食べると戻る）。力尽きたら true */
export function tickStarve(u: { food?: number; starve?: number }): boolean {
  if ((u.food ?? 1) <= STARVING) {
    u.starve = (u.starve ?? 0) + 1 / TICKS_PER_DAY;
    return u.starve >= STARVE_DAYS;
  }
  if (u.starve) {
    u.starve = Math.max(0, u.starve - 1 / TICKS_PER_DAY);
    if (!u.starve) delete u.starve;
  }
  return false;
}

/** 自然に目が覚めるか（ぐっすり眠れた・朝になって十分休めた） */
export function wakeTime(u: OutsiderNeeds, w: World): boolean {
  const r = u.rest ?? 1;
  return r >= 1 || (!nightTime(w) && r >= 0.6);
}

/** 持ち物のうち食べられる物の位置（持ち歩く食料 pinned を先に。死体・売り物の銀貨などは除く）。なければ -1 */
export function edibleIndex(inv: ItemStack[] | undefined, pinnedOnly = false): number {
  if (!inv) return -1;
  let best = -1;
  for (let k = 0; k < inv.length; k++) {
    const s = inv[k];
    const d = ITEM_BY_KEY[s.def];
    if (!d?.nutrition || d.group === 'corpse' || d.human || s.count <= 0) continue;
    if (s.pinned) return k;
    if (!pinnedOnly && best < 0) best = k;
  }
  return best;
}
/** 持ち物から1個食べる（満腹が増える）。食べられたら true */
export function eatFromInv(u: OutsiderNeeds & { inv?: ItemStack[] }, pinnedOnly = false): boolean {
  const k = edibleIndex(u.inv, pinnedOnly);
  if (k < 0 || !u.inv) return false;
  const s = u.inv[k];
  u.food = Math.min(1, (u.food ?? 0) + (ITEM_BY_KEY[s.def].nutrition ?? 0));
  s.count--;
  if (s.count <= 0) u.inv.splice(k, 1);
  return true;
}

/** 状態のひとこと（情報パネル用） */
export function needsNote(u: OutsiderNeeds): string {
  if (u.asleep) return '眠っている';
  if (u.eatUntil) return '食事中';
  if ((u.food ?? 1) <= STARVING) return '飢えて弱っている';
  if ((u.food ?? 1) < HUNGRY_AT) return 'おなかをすかせている';
  if ((u.rest ?? 1) < 0.15) return '眠そう';
  return '';
}

/** 大きな音（爆発）で、まわりで眠っている敵・訪問者・動物が目を覚ます */
export function wakeNear(w: World, x: number, y: number, r: number): void {
  const near = (u: { x: number; y: number }) => Math.hypot(u.x - x, u.y - y) <= r + 4;
  const wake = (u: { asleep?: boolean; emote?: { text: string; until: number } | null; x: number; y: number }) => {
    if (!u.asleep || !near(u)) return;
    u.asleep = false;
    u.emote = { text: '！？', until: w.tick + 120 };
  };
  for (const e of w.enemies) if (!e.gone) wake(e);
  for (const v of w.visitors) if (!v.gone) wake(v);
  for (const a of w.animals) if (!a.gone) wake(a);
}
