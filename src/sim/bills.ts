/**
 * 生産管理（注文のキュー）。目標数の代わり。
 * 注文 = レシピ・使ってよい材料・方式（N回 / N個まで / 無制限）。作業台はキューの上から、作れる注文を選ぶ。
 */
import { ITEM_BY_KEY, humanVariant } from '../data/items';
import { RECIPE_BY_KEY, ingredientChoices, productOf, type RecipeDef } from '../data/recipes';
import type { Bench } from '../data/things';
import { isStuffGroup } from '../data/stuff';
import type { Thing } from './types';
import type { World } from './world';

export type BillMode = 'count' | 'until' | 'forever';
export const BILL_MODE_NAME: Record<BillMode, string> = { count: '回', until: '個まで', forever: '無制限' };

export interface Bill {
  id: number;
  recipe: string;
  mode: BillMode;
  /** N回 / N個まで の N */
  n: number;
  /** N回: 作り終えた回数 */
  done: number;
  /** 材料ごとに使ってよいアイテム（省略した材料は既定: 人肉以外すべて） */
  allow?: Record<string, string[]>;
  paused?: boolean;
}

/** 既定で使ってよい材料か（人肉は使わない） */
export function defaultAllowed(item: string): boolean {
  return !ITEM_BY_KEY[item]?.human;
}
/** 注文がこの材料（k の枠に item）を使ってよいか */
export function billAllows(b: Bill | undefined, k: string, item: string): boolean {
  const list = b?.allow?.[k];
  return list ? list.includes(item) : defaultAllowed(item);
}
/** 素材の研究がすんでいるか（スチールの剣は鍛冶） */
export function stuffUnlocked(w: World, r: RecipeDef | undefined, item: string): boolean {
  const res = r?.stuffResearch?.[item];
  return !res || w.isResearched(res);
}
/** 注文で使ってよい材料の判定（注文の許可＋素材の研究） */
export const allowOf = (w: World, b: Bill | undefined) => {
  const r = b && RECIPE_BY_KEY[b.recipe];
  return (k: string, item: string) => billAllows(b, k, item) && (!isStuffGroup(k) || stuffUnlocked(w, r, item));
};

/** 作業台の作りかけの注文 */
export function billOf(w: World, th: Thing): Bill | undefined {
  const id = th.craft?.bill;
  return id ? w.bills.find((b) => b.id === id) : undefined;
}

/** この注文の作りかけ（作業台で準備中・作業中）の数（exclude は数えない） */
function pendingOf(w: World, b: Bill, exclude?: Thing): number {
  let n = 0;
  for (const th of w.things.values()) {
    if (th === exclude || !th.craft) continue;
    if (b.mode === 'count' ? th.craft.bill === b.id : th.craft.recipe === b.recipe) n += RECIPE_BY_KEY[th.craft.recipe].count ?? 1;
  }
  return n;
}
/** 「N個まで」で数える数（人肉入りの同じ料理も含む。マップに置いてある分だけ。材質は問わない） */
export function productCount(w: World, product: string): number {
  // 持ち運んでいる分（インベントリ・手に持っている物）は数えない
  const h = humanVariant(product);
  return w.countOnMap(product) + (h ? w.countOnMap(h) : 0);
}
/** まだ作る必要があるか（exclude: その作業台の作りかけは数えない） */
export function billWanted(w: World, b: Bill, exclude?: Thing): boolean {
  if (b.paused) return false;
  const r = RECIPE_BY_KEY[b.recipe];
  if (!r || !w.isResearched(r.research)) return false;
  if (b.mode === 'forever') return true;
  if (b.mode === 'count') return b.done + pendingOf(w, b, exclude) / (r.count ?? 1) < b.n;
  return productCount(w, productOf(r)) + pendingOf(w, b, exclude) < b.n;
}

/** この作業台で今作る注文（キューの上から、作る必要があって材料がそろうもの） */
export function pickBill(w: World, bench: Bench, can?: (recipe: string) => boolean): Bill | null {
  for (const b of w.bills) {
    const r = RECIPE_BY_KEY[b.recipe];
    if (!r || (r.bench ?? 'stove') !== bench || !billWanted(w, b) || (can && !can(b.recipe))) continue;
    if (w.canMake(r.ingredients, allowOf(w, b))) return b;
  }
  return null;
}

/** 作り終えた: N回の注文を進め、終わったらキューから外す */
export function billFinished(w: World, id: number | undefined): void {
  const b = id ? w.bills.find((x) => x.id === id) : undefined;
  if (!b || b.mode !== 'count') return;
  b.done++;
  if (b.done >= b.n) w.bills = w.bills.filter((x) => x !== b);
}

/** 注文を足す（キューの最後に） */
export function addBill(w: World, recipe: string, mode: BillMode, n = 1, allow?: Record<string, string[]>): Bill {
  const b: Bill = { id: w.nextBillId++, recipe, mode, n: Math.max(1, n), done: 0, ...(allow ? { allow } : {}) };
  w.bills.push(b);
  w.version++;
  return b;
}
export function removeBill(w: World, b: Bill): void {
  w.bills = w.bills.filter((x) => x !== b);
  // 材料を運び込む前の作りかけは取りやめる（運び込んだ後は作り切る）
  for (const th of w.things.values()) if (th.craft?.bill === b.id && !Object.values(th.craft.delivered).some((n) => n > 0)) th.craft = undefined;
  w.version++;
}
/** キューの中で動かす（-1 で上へ・+1 で下へ） */
export function moveBill(w: World, b: Bill, d: number): void {
  const i = w.bills.indexOf(b), j = i + d;
  if (i < 0 || j < 0 || j >= w.bills.length) return;
  [w.bills[i], w.bills[j]] = [w.bills[j], w.bills[i]];
  w.version++;
}

/** 古いセーブの目標数 → 注文（数のある目標を先に、無制限を後に。一時停止はそのまま） */
export function billsFromTargets(targets: Record<string, number>, paused: string[], humanMeat: boolean, recipes: RecipeDef[]): Omit<Bill, 'id'>[] {
  const out: Omit<Bill, 'id'>[] = [];
  for (const unlimited of [false, true]) {
    for (const r of recipes) {
      const t = targets[r.key] ?? 0;
      if (!t || (t < 0) !== unlimited) continue;
      const b: Omit<Bill, 'id'> = { recipe: r.key, mode: t < 0 ? 'forever' : 'until', n: Math.max(1, t), done: 0 };
      if (paused.includes(r.key)) b.paused = true;
      // 人肉を使う設定だったなら、お肉の枠に人肉も許す
      if (humanMeat) for (const k of Object.keys(r.ingredients)) if (k === 'meat' || k === '@meat') b.allow = { ...b.allow, [k]: ingredientChoices(k) };
      out.push(b);
    }
  }
  return out;
}
