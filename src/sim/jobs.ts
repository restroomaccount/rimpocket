import { THING_BY_KEY, bedHead, fuelSpec, fuelsOf, joyOf, type Bench } from '../data/things';
import { ITEM_BY_KEY } from '../data/items';
import { hasTrait } from './traits';
import { TERRAINS } from '../data/terrain';
import type { WorkType } from '../data/work';
import { cropThingKey } from '../data/crops';
import { RECIPE_BY_KEY, recipeSkill } from '../data/recipes';
import { allowOf, billOf, billWanted, pickBill } from './bills';
import { ANIMAL_BY_KEY, FEED_VALUE, MANA_FEED, MEAT_FEED, PREFERRED_FEED, TAME_FEED, TRAIN_KEYS, TRAIN_MAX, TROUGH_CAPACITY, eatsFeed, tameChance, trainChance, type TrainKey } from '../data/animals';
import type { Colonist, CorpseInfo, ItemStack, Job, JobKind, Thing } from './types';
import { DECON_DESIGNATIONS } from './types';
import type { Animal } from './animals';
import type { World } from './world';
import { AREA_BUILD, roofSafeToRemoveCached, roofSupportedCached } from './roof';
import { FOOD_KIT, cargoIndex, invOf, isKitFood, kitCount, type HasInv } from './inventory';
import { FILTHS } from './roomStats';
import { RESEARCH_BY_KEY } from '../data/research';

export const JOB_LABEL: Record<JobKind, string> = {
  wander: 'おさんぽ', clean: '掃除', idle: 'ぼーっとしている', eat: '食事', sleep: '睡眠',
  cut: '伐採', harvest: '採集', mine: '採掘', build: '建設', deliver: '資材運び',
  deconstruct: '解体', haul: '運搬', sow: '種まき', cook: '料理',
  research: '研究', refuel: '燃料補充', tame: '手なずけ', gather: '家畜の世話', pet: 'もふもふ', fillTrough: '餌やり', train: '調教',
  fight: '戦闘', flee: '避難', rescue: '救助', tend: '手当て', capture: '捕縛', equip: '装備',
  feedPrisoner: '捕虜に食事', recruit: '捕虜の勧誘', trade: '取引', relax: '娯楽', prosthetic: '義肢の取り付け', awaken: '魔法のアイテム', claimBed: 'ベッドを決める', bedrest: '休息', pickup: '拾う', unload: '荷下ろし', reinstall: '再設置', uninstall: '撤去',
  hunt: '狩猟', bury: '埋葬', cremate: '火葬', finish: 'トドメ', repair: '修理', extinguish: '消火', roof: '屋根を張る', unroof: '屋根を外す',
};

export function makeJob(kind: JobKind, target: number, extra: Partial<Job> = {}): Job {
  return { kind, stage: 0, target, work: 0, reserve: [], fails: 0, ...extra };
}

/** 自動採集をやめる食料備蓄の目安（1人あたり満腹度。約2日分） */
export const FOOD_STOCK_PER_COLONIST = 2.5;

interface Candidate {
  i: number; // 目標タイル
  adjacent: boolean;
  make: () => Job | null;
  bonus?: number; // 距離から差し引く優先度（マス換算）
}

function octile(w: World, a: number, b: number): number {
  const [ax, ay] = w.xy(a), [bx, by] = w.xy(b);
  const dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
  return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
}

/** 仕事を探す者（住人・召喚獣）。予約は id で持つ */
export interface Worker {
  id: number;
  x: number;
  y: number;
  path: number[];
}

/** 近い順に数件だけ経路を試し、到達できる最初の候補を仕事にする */
function pickReachable(c: Worker, w: World, cands: Candidate[], tries = 6): Job | null {
  if (!cands.length) return null;
  const from = w.idx(c.x, c.y);
  cands.sort((a, b) => octile(w, from, a.i) - (a.bonus ?? 0) - (octile(w, from, b.i) - (b.bonus ?? 0)));
  for (let k = 0; k < Math.min(tries, cands.length); k++) {
    const cd = cands[k];
    const p = w.path(from, cd.i, cd.adjacent);
    if (!p) continue;
    const job = cd.make();
    if (!job) continue;
    if (!job.reserve.every((r) => w.reserve(r, c.id))) {
      job.reserve.forEach((r) => w.reservations.get(r) === c.id && w.reservations.delete(r));
      continue;
    }
    c.path = p;
    return job;
  }
  return null;
}

// ---------- 仕事ごとの探索 ----------
/** 材料が足りない Thing（設計図・作業台）への運び込み候補 */
function deliveryCandidate(c: Colonist, w: World, th: Thing, stacks: [number, ItemStack][]): Candidate | null {
  const ti = w.idx(th.x, th.y);
  for (const [def, need] of w.materialNeeds(th)) {
    let best = -1, bestD = Infinity;
    for (const [si, s] of stacks) {
      if (!w.fitsFor(th, def, s) || w.isReserved(`item:${si}`, c.id)) continue;
      const dd = octile(w, si, ti);
      if (dd < bestD) (bestD = dd), (best = si);
    }
    if (best < 0) continue;
    const si = best;
    return {
      i: si, adjacent: false,
      make: () => makeJob('deliver', si, { targetId: th.id, def, count: need, reserve: [`item:${si}`, `thing:${th.id}`] }),
    };
  }
  return null;
}

function findConstruct(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  const stacks = [...w.items.entries()];
  for (const th of w.things.values()) {
    if (!th.bp || w.isReserved(`thing:${th.id}`, c.id)) continue;
    const ti = w.idx(th.x, th.y);
    // 家具の再設置: 元の家具を取り外して行き先へ（取り外し済みなら行き先で据え付けるだけ）
    if (th.bp.from) {
      const bp = th;
      if (bp.bp!.held) {
        cands.push({ i: ti, adjacent: true, make: () => makeJob('reinstall', ti, { targetId: bp.id, stage: 2, reserve: [`thing:${bp.id}`] }) });
        continue;
      }
      const orig = w.things.get(bp.bp!.from!);
      if (!orig || w.isReserved(`thing:${orig.id}`, c.id)) continue;
      const oi = w.idx(orig.x, orig.y);
      cands.push({ i: oi, adjacent: true, make: () => makeJob('reinstall', oi, { targetId: bp.id, reserve: [`thing:${bp.id}`, `thing:${orig.id}`] }) });
      continue;
    }
    if (w.materialNeeds(th).length === 0) {
      // 建てるのは建設スキルが足りる住人だけ（材料運びと梱包品の据え付けは誰でも）
      if (th.bp.pack || canBuildSkill(c, th.def)) cands.push({ i: ti, adjacent: true, make: () => makeJob('build', ti, { targetId: th.id, reserve: [`thing:${th.id}`] }) });
      continue;
    }
    const d = deliveryCandidate(c, w, th, stacks);
    if (d) cands.push(d);
  }
  // コロニーゾーンの中の傷ついた物を修理する（襲撃中の敵がそばにいる物は後回し）
  for (const th of w.things.values()) {
    if (!w.isDamaged(th) || th.expireAt !== undefined || w.isReserved(`thing:${th.id}`, c.id)) continue;
    const ti = w.idx(th.x, th.y);
    if (!w.inHome(ti) || w.enemies.some((e) => e.state === 'raid' && Math.abs(e.x - th.x) <= 6 && Math.abs(e.y - th.y) <= 6)) continue;
    cands.push({ i: ti, adjacent: true, make: () => makeJob('repair', ti, { targetId: th.id, reserve: [`thing:${th.id}`] }) });
  }
  for (const [i, t] of w.designations) {
    if ((t !== 'uninstall' && !DECON_DESIGNATIONS.includes(t)) || w.isReserved(`tile:${i}`, c.id)) continue;
    // 指定は物の左上のマス。そこが左上の物（家具 → 絨毯 → 魔導線の順。魔導線解体・床を剥がすはその層だけ）
    const [dx, dy] = w.xy(i);
    const layers = t === 'deconduit' ? [w.conduitAt(i)] : t === 'unfloor' ? [w.floorAt(i)] : t === 'uninstall' ? [w.mainAt(i), w.rugAt(i)] : [w.mainAt(i), w.rugAt(i), w.conduitAt(i)];
    const th = layers.find((t) => t && t.x === dx && t.y === dy) ?? layers.find((t) => t);
    if (!th || th.bp) continue;
    cands.push({ i, adjacent: true, make: () => makeJob(t === 'uninstall' ? 'uninstall' : 'deconstruct', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
  }
  // 屋根ゾーンに屋根を張る（支えとつながるマスだけ）・取り外しゾーンの屋根を外す（崩落が起きないマスだけ）
  for (const i of w.roofTodo) {
    if (w.isReserved(`roof:${i}`, c.id)) continue;
    const build = w.roofArea[i] === AREA_BUILD;
    if (build ? !roofSupportedCached(w, i) : !roofSafeToRemoveCached(w, i)) continue; // 支えとつながったマスだけ張る・崩落が起きるなら外さない
    cands.push({ i, adjacent: true, make: () => makeJob(build ? 'roof' : 'unroof', i, { reserve: [`roof:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

function findPlants(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const [i, t] of w.designations) {
    if (t !== 'cut' || w.isReserved(`tile:${i}`, c.id)) continue;
    const th = w.mainAt(i);
    if (!th) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('cut', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
  }
  // 実ったベリーは自動で採集（元手なし・序盤の食料）。食料が十分あれば採りすぎない
  const enough = w.totalNutrition() >= w.colonists.length * FOOD_STOCK_PER_COLONIST;
  for (const th of w.things.values()) {
    if (enough) break;
    if (th.def !== 'bush' || (th.growth ?? 0) < 1) continue;
    const i = w.idx(th.x, th.y);
    if (w.isReserved(`tile:${i}`, c.id) || w.designations.has(i)) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('harvest', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

export function findMining(c: Worker, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const [i, t] of w.designations) {
    if (t !== 'mine' || w.isReserved(`tile:${i}`, c.id)) continue;
    if (!TERRAINS[w.map.tiles[i]].minable) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('mine', i, { reserve: [`tile:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

/** 優先したい材料（牧草）の候補に付ける距離の割引（マス換算。マップより十分大きい） */
const PREFER_BONUS = 10000;

/** 燃料で動く設備に燃料（液化マナ・木材）を補充（運搬の仕事。半分を切ったら） */
function findRefuel(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  const fuels = new Map<string, [number, ItemStack][]>();
  const fuelItems = (def: string) => {
    let l = fuels.get(def);
    if (!l) fuels.set(def, (l = [...w.items.entries()].filter(([i, s]) => s.def === def && !w.isReserved(`item:${i}`, c.id))));
    return l;
  };
  for (const th of w.things.values()) {
    const m = fuelSpec(THING_BY_KEY[th.def]);
    if (!m || th.bp || (th.fuel ?? 0) > m.max * 0.5 || w.isReserved(`thing:${th.id}`, c.id)) continue;
    const ti = w.idx(th.x, th.y);
    const need = Math.ceil(m.max - (th.fuel ?? 0));
    // 代わりの燃料（牧草など）を先に使う: 近い山を燃料の種類ごとに1つ、優先度の高いものほど距離を割り引く
    const opts = fuelsOf(THING_BY_KEY[th.def]);
    opts.forEach((fuel, k) => {
      let best = -1, bestD = Infinity;
      for (const [si] of fuelItems(fuel)) {
        const d = octile(w, si, ti);
        if (d < bestD) (bestD = d), (best = si);
      }
      if (best < 0) return;
      const si = best;
      cands.push({
        i: si, adjacent: false, bonus: (opts.length - 1 - k) * PREFER_BONUS,
        make: () => makeJob('refuel', si, { targetId: th.id, def: fuel, count: need, reserve: [`item:${si}`, `thing:${th.id}`] }),
      });
    });
  }
  return pickReachable(c, w, cands);
}

/**
 * 運搬: 備蓄所の外のもの・置けない備蓄所にあるもの・もっと優先度の高い備蓄所に置けるものを運ぶ。
 * 置き先は 優先度の高い備蓄所 → 同じ種類の山 → 近い順
 */
function findHauling(c: Colonist, w: World): Job | null {
  return findRefuel(c, w) ?? findStoreHaul(c, w);
}
/**
 * 備蓄所の見立て（運搬の探索ごとに作る）。
 * need: そのマスの山を運ぶべき数（0 = 運ばない）。よりよい備蓄所に置けるもの、
 * または備蓄所の中で同じ物の大きい山（優先度が同じか上）にまとめられるもの。
 * dest: 置き先（優先度の高い備蓄所 → 同じ種類の大きい山 → 近い順）
 */
export function storePlanner(w: World, cid: number, carried: ItemStack[] = []) {
  // もう持っている同じ物（まとめ拾いの途中）: 大きい山の空きから引く
  const held = (def: string, q: number) => carried.reduce((n, s) => (s.def === def && (s.q ?? 0) === q ? n + s.count : n), 0);
  const stores = [...w.zones.values()].filter((z) => z.kind === 'stockpile');
  const free = (z: number) => !w.isReserved(`drop:${z}`, cid);
  const bestCache = new Map<string, number>();
  const bestPri = (def: string, q: number): number => {
    const key = `${def}:${q}`;
    let b = bestCache.get(key);
    if (b === undefined) {
      b = -1;
      for (const z of stores) {
        const p = z.priority ?? 0;
        if (p > b && z.tiles.some((t) => free(t) && w.stockpileRoom(t, def, q) > 0)) b = p;
      }
      bestCache.set(key, b);
    }
    return b;
  };
  // 備蓄所にある山（同じ物ごと）: まとめ先を探す
  let piles: Map<string, [number, ItemStack][]> | null = null;
  const pilesOf = (key: string) => {
    if (!piles) {
      piles = new Map();
      for (const [i, st] of w.items) {
        if (st.keep || st.forbid || w.storePriority(i, st.def) < 0) continue;
        const k = `${st.def}:${st.q ?? 0}`;
        let l = piles.get(k);
        if (!l) piles.set(k, (l = []));
        l.push([i, st]);
      }
    }
    return piles.get(key) ?? [];
  };
  const need = (i: number, st: ItemStack): number => {
    if (!stores.length || w.isReserved(`item:${i}`, cid)) return 0;
    const q = st.q ?? 0;
    const cur = w.storePriority(i, st.def);
    if (bestPri(st.def, q) > cur) return st.count;
    // 同じ物の山をまとめる（小さい山を大きい山へ。同じ大きさなら番号の大きい方から）
    const max = ITEM_BY_KEY[st.def].stackMax;
    if (cur < 0 || st.keep || st.count >= max) return 0;
    const h = held(st.def, q);
    for (const [j, o] of pilesOf(`${st.def}:${q}`)) {
      if (j === i || o.count + h >= max || (o.count < st.count || (o.count === st.count && j > i))) continue;
      if (w.storePriority(j, o.def) < cur || !free(j) || w.isReserved(`item:${j}`, cid)) continue;
      return Math.min(st.count, max - o.count - h);
    }
    return 0;
  };
  const dest = (from: number, def: string, q: number, exclude = -1): number => {
    const target = bestPri(def, q);
    if (target < 0) return -1;
    // 同じ物の山があればそこへ（大きい山から。小さい山へ戻すと、まとめ運搬が拾っては戻すのを繰り返す）→ 近い順
    let best = -1, bestSame = -1, bestDist = Infinity;
    for (const z of stores) {
      if ((z.priority ?? 0) !== target) continue;
      for (const t of z.tiles) {
        if (t === exclude || !free(t) || w.stockpileRoom(t, def, q) <= 0) continue;
        const o = w.items.get(t);
        const same = o?.def === def ? o.count : -1;
        const d = octile(w, from, t);
        if (same > bestSame || (same === bestSame && d < bestDist)) (bestSame = same), (bestDist = d), (best = t);
      }
    }
    return best;
  };
  return { need, dest };
}

/** 備蓄所への運搬（よりよい備蓄所へ移す・同じ物の山をまとめる） */
export function findStoreHaul(c: Worker, w: World): Job | null {
  const plan = storePlanner(w, c.id);
  const cands: Candidate[] = [];
  for (const [i, s] of w.items) {
    const n = plan.need(i, s);
    if (n <= 0) continue;
    cands.push({
      i, adjacent: false,
      make: () => {
        // 置き先を1つ押さえる（召喚獣はここへ運ぶ。住人は拾ったあと荷下ろしで選び直す）
        const best = plan.dest(i, s.def, s.q ?? 0, i);
        if (best < 0) return null;
        return makeJob('haul', i, { dest: best, def: s.def, count: n, origin: i, picks: 0, reserve: [`item:${i}`, `drop:${best}`] });
      },
    });
  }
  return pickReachable(c, w, cands);
}

/** まとめ拾い: 最初に拾ったマスからこの距離までの物を一緒に拾う */
export const GATHER_RADIUS = 8;
/** まとめ拾いで拾うマスの数の上限 */
export const GATHER_MAX = 8;
/** まとめ拾い: 近くでほかに運ぶべき物（重さの残り room(def) が1以上入るもの）。近い順に1つ */
export function nextGather(c: { id: number; x: number; y: number } & HasInv, w: World, origin: number, room: (def: string) => number): { i: number; def: string; count: number } | null {
  const plan = storePlanner(w, c.id, invOf(c));
  const [ox, oy] = w.xy(origin);
  const here = w.idx(c.x, c.y);
  let best: { i: number; def: string; count: number } | null = null, bd = Infinity;
  for (let y = oy - GATHER_RADIUS; y <= oy + GATHER_RADIUS; y++) {
    for (let x = ox - GATHER_RADIUS; x <= ox + GATHER_RADIUS; x++) {
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      const s = w.items.get(i);
      if (!s) continue;
      const n = Math.min(plan.need(i, s), room(s.def));
      if (n <= 0) continue;
      const d = octile(w, here, i);
      if (d < bd) (bd = d), (best = { i, def: s.def, count: n });
    }
  }
  return best;
}

/** 荷下ろし: インベントリの荷物（運搬した物・作った物）を備蓄所へ */
export function findUnload(c: Colonist, w: World): Job | null {
  return cargoIndex(c) >= 0 ? makeJob('unload', w.idx(c.x, c.y)) : null;
}

/** 持ち歩く食料（料理）がなければ、近くの料理を2食まで拾う */
export const KIT_PICK_RANGE = 40;
export function findFoodKit(c: Colonist, w: World): Job | null {
  if (kitCount(c) > 0) return null;
  const cands: Candidate[] = [];
  for (const [i, s] of w.items) {
    if (!isKitFood(s.def) || w.isReserved(`item:${i}`, c.id)) continue;
    const [x, y] = w.xy(i);
    if (Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) > KIT_PICK_RANGE) continue;
    cands.push({ i, adjacent: false, make: () => makeJob('pickup', i, { def: s.def, count: FOOD_KIT, reserve: [`item:${i}`] }) });
  }
  return pickReachable(c, w, cands, 3);
}

function findGrowing(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const z of w.zones.values()) {
    if (z.kind !== 'farm') continue;
    for (const i of z.tiles) {
      if (w.isReserved(`tile:${i}`, c.id)) continue;
      const th = w.mainAt(i);
      if (th) {
        // 実った作物を収穫（作物を変えたゾーンでも、今あるものは収穫する）
        if (THING_BY_KEY[th.def].crop && (th.growth ?? 0) >= 1) {
          cands.push({ i, adjacent: true, make: () => makeJob('harvest', i, { targetId: th.id, reserve: [`tile:${i}`] }) });
        }
        continue;
      }
      if (!z.crop || !w.canSow(z.crop, i) || !w.walkable(i) || z.noSow) continue;
      const crop = z.crop;
      cands.push({ i, adjacent: true, make: () => makeJob('sow', i, { def: cropThingKey(crop), reserve: [`tile:${i}`] }) });
    }
  }
  return pickReachable(c, w, cands);
}

/** 「N個まで」で数える数（src/sim/bills.ts） */
export { productCount } from './bills';

/** 建設スキルが足りるか */
export function canBuildSkill(c: Colonist, def: string): boolean {
  return c.skills.construction.level >= (THING_BY_KEY[def]?.skill ?? 0);
}
/** このレシピを作れるスキルがあるか */
export function canMakeSkill(c: Colonist, recipe: string): boolean {
  const r = RECIPE_BY_KEY[recipe];
  if (!r) return false;
  const { skill, level } = recipeSkill(r);
  return c.skills[skill].level >= level;
}

function findBenchWork(c: Colonist, w: World, bench: Bench): Job | null {
  const cands: Candidate[] = [];
  const stacks = [...w.items.entries()];
  for (const th of w.things.values()) {
    if (th.bp || THING_BY_KEY[th.def].workbench !== bench || w.isReserved(`thing:${th.id}`, c.id)) continue;
    // 材料をまだ何も運んでいないのに、もう材料がそろわない（死体が腐った・食べられた）なら選び直す
    // 注文が消えた・一時停止した・もう足りている注文も、材料を運び込む前なら選び直す
    if (th.craft && !Object.values(th.craft.delivered).some((n) => n > 0) && !th.craft.corpse) {
      const b = billOf(w, th);
      if (!b || !billWanted(w, b, th) || !w.canMake(Object.fromEntries(w.materialNeeds(th)), allowOf(w, b))) {
        th.craft = undefined;
        w.version++;
      }
    }
    if (!th.craft) {
      const b = pickBill(w, bench, (r) => canMakeSkill(c, r));
      if (!b) continue;
      // 素材グループの材料は、ここで使う素材を1つに決める
      const stuff = w.pickStuff(RECIPE_BY_KEY[b.recipe].ingredients, allowOf(w, b));
      th.craft = { recipe: b.recipe, bill: b.id, delivered: {}, progress: 0, ...(stuff ? { stuff } : {}) };
      w.version++;
    }
    // スキルが足りない注文の作業台はほかの住人にまかせる（材料も運ばない）
    if (!canMakeSkill(c, th.craft.recipe)) continue;
    if (w.materialNeeds(th).length === 0) {
      const sp = w.benchSpot(th);
      cands.push({ i: sp.i, adjacent: sp.adjacent, make: () => makeJob('cook', sp.i, { targetId: th.id, reserve: [`thing:${th.id}`] }) });
      continue;
    }
    const d = deliveryCandidate(c, w, th, stacks);
    if (d) cands.push(d);
  }
  return pickReachable(c, w, cands);
}

/** 掃除: コロニーゾーンの中の汚れ。近くの汚れは続けて片づける（colonist.ts） */
export function findCleaning(c: Worker, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const i of w.filth.keys()) {
    if (!w.inHome(i) || w.isReserved(`filth:${i}`, c.id) || !w.walkable(i)) continue;
    cands.push({ i, adjacent: false, make: () => makeJob('clean', i, { count: 0, reserve: [`filth:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

function findResearch(c: Colonist, w: World): Job | null {
  if (!w.research.current) return null;
  const cands: Candidate[] = [];
  for (const th of w.things.values()) {
    if (th.bp || !THING_BY_KEY[th.def].researchBench || w.isReserved(`thing:${th.id}`, c.id)) continue;
    const sp = w.benchSpot(th);
    cands.push({ i: sp.i, adjacent: sp.adjacent, make: () => makeJob('research', sp.i, { targetId: th.id, reserve: [`thing:${th.id}`] }) });
  }
  return pickReachable(c, w, cands);
}

/** 手なずけ1回に使う餌の個数 */
export function tameFeedCount(item: string): number {
  return Math.ceil(TAME_FEED / FEED_VALUE[item] - 1e-9);
}
/** その動物の手なずけに使える餌の山（近い順ではない） */
function tameFeeds(c: Colonist, w: World, a: Animal): [number, ItemStack][] {
  const diet = ANIMAL_BY_KEY[a.def].diet;
  return [...w.items.entries()].filter(([i, s]) => eatsFeed(diet, s.def) && s.count >= tameFeedCount(s.def) && !w.isReserved(`item:${i}`, c.id));
}
/** 手なずけを試せる住人か（動物スキルが必要レベル以上） */
export function canTame(c: Colonist, a: Animal): boolean {
  return tameChance(c.skills.animals.level, ANIMAL_BY_KEY[a.def].tameLevel) > 0;
}

/** 飼育: 手なずけ指定・乳しぼり/毛刈り・餌箱の補充 */
function findAnimals(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  // 餌箱が半分を切ったら補充（野菜: 小麦・じゃがいも・ベリー。肉: 肉食の家畜がいるときだけ）
  const carnivore = w.animals.some((a) => a.tame && !a.gone && ANIMAL_BY_KEY[a.def].diet === 'carnivore');
  const monster = w.animals.some((a) => a.tame && !a.gone && ANIMAL_BY_KEY[a.def].diet === 'mana'); // 使役した魔物（魔物の餌）
  const feeds = [...w.items.entries()].filter(([i, s]) => FEED_VALUE[s.def] && !w.isReserved(`item:${i}`, c.id));
  for (const th of w.things.values()) {
    if (th.bp || !THING_BY_KEY[th.def].trough || w.isReserved(`thing:${th.id}`, c.id)) continue;
    const ti = w.idx(th.x, th.y);
    for (const slot of ['feed', 'meatFeed', 'manaFeed'] as const) {
      const meat = slot === 'meatFeed', mana = slot === 'manaFeed';
      const have = th[slot] ?? 0;
      if (have > TROUGH_CAPACITY / 2 || (meat && !carnivore) || (mana && !monster)) continue;
      // 野菜の餌は牧草を優先（牧草の近い山と、それ以外の近い山を1つずつ候補に）
      for (const pref of meat || mana ? [false] : [true, false]) {
        let best = -1, bestD = Infinity;
        for (const [si, s] of feeds) {
          if (MEAT_FEED.has(s.def) !== meat || MANA_FEED.has(s.def) !== mana || (ITEM_BY_KEY[s.def].human && !meat)) continue;
          if (!meat && (s.def === PREFERRED_FEED) !== pref) continue;
          const d = octile(w, si, ti);
          if (d < bestD) (bestD = d), (best = si);
        }
        if (best < 0) continue;
        const si = best, def = w.items.get(si)!.def;
        const count = Math.ceil((TROUGH_CAPACITY - have) / FEED_VALUE[def]);
        cands.push({
          i: si, adjacent: false, bonus: pref ? PREFER_BONUS : 0,
          make: () => makeJob('fillTrough', si, { targetId: th.id, def, count, reserve: [`item:${si}`, `thing:${th.id}`] }),
        });
      }
    }
  }
  for (const a of w.animals) {
    if (a.gone || a.summon || w.isReserved(`animal:${a.id}`, c.id)) continue;
    const i = w.idx(a.x, a.y);
    const d = ANIMAL_BY_KEY[a.def];
    if (!a.tame && a.tameWanted) {
      if ((a.tameRetryAt ?? 0) > w.tick) continue; // 失敗してから2時間は休む
      // 手なずけ: 動物スキルが足りれば、食性に合った餌を持って試しにいく（失敗しても餌は使う）
      if (!canTame(c, a)) continue;
      let best = -1, bestD = Infinity;
      for (const [si] of tameFeeds(c, w, a)) {
        const dd = octile(w, si, i);
        if (dd < bestD) (bestD = dd), (best = si);
      }
      if (best < 0) continue;
      const si = best, def = w.items.get(si)!.def;
      cands.push({ i: si, adjacent: false, make: () => makeJob('tame', si, { targetId: a.id, def, count: tameFeedCount(def), reserve: [`animal:${a.id}`, `item:${si}`] }) });
    } else if (a.tame && !a.downed && !a.asleep && d.produce?.mode === 'gather' && a.produce >= 1) {
      cands.push({ i, adjacent: true, make: () => makeJob('gather', i, { targetId: a.id, reserve: [`animal:${a.id}`] }) });
    } else if (a.tame && !a.downed && !a.asleep) {
      // 調教: 項目ごとに半日おき。成功率が0なら試さない
      // 1回ごとに手なずけと同じだけ餌を使う（食性に合った近くの餌を持っていく）
      const k = dueTraining(w, a);
      if (k && trainChance(c.skills.animals.level, d.tameLevel) > 0) {
        let best = -1, bestD = Infinity;
        for (const [si] of tameFeeds(c, w, a)) {
          const dd = octile(w, si, i);
          if (dd < bestD) (bestD = dd), (best = si);
        }
        if (best >= 0) {
          const si = best, def = w.items.get(si)!.def;
          cands.push({ i: si, adjacent: false, make: () => makeJob('train', si, { targetId: a.id, def, count: tameFeedCount(def), train: k, reserve: [`animal:${a.id}`, `item:${si}`] }) });
        }
      }
    }
  }
  return pickReachable(c, w, cands);
}

/** いま調教できる項目（オンで、間隔があいていて、まだ伸ばせるもの） */
export function dueTraining(w: World, a: Animal): TrainKey | null {
  if (!a.tame || !a.train || !a.trainOn) return null;
  for (const k of TRAIN_KEYS) {
    if (!a.trainOn[k] || (a.trainAt?.[k] ?? 0) > w.tick) continue;
    if (a.train[k] >= TRAIN_MAX) continue;
    return k;
  }
  return null;
}

/** ひまなときに近くの家畜をなでる */
export function findPet(c: Colonist, w: World): Job | null {
  const near = w.animals.filter((a) => a.tame && !a.gone && !a.summon && !a.downed && !a.asleep && Math.hypot(a.x - c.x, a.y - c.y) < 10 && !w.isReserved(`animal:${a.id}`, c.id));
  if (!near.length) return null;
  const a = w.rng.pick(near);
  const i = w.idx(a.x, a.y);
  return pickReachable(c, w, [{ i, adjacent: true, make: () => makeJob('pet', i, { targetId: a.id, reserve: [`animal:${a.id}`] }) }]);
}

/** 医療: ダウンした仲間をベッドへ運ぶ・手当てする（捕虜の手当ても） */
function findDoctor(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const p of w.colonists) {
    if (p === c || !p.downed || p.carriedBy || w.isReserved(`pawn:${p.id}`, c.id)) continue;
    const i = w.idx(p.x, p.y);
    if (!p.bedId) {
      const bed = w.freeBed(false, p.id);
      if (bed) {
        cands.push({ i, adjacent: true, bonus: 20, make: () => makeJob('rescue', i, { targetId: p.id, dest: bed.id, reserve: [`pawn:${p.id}`, `thing:${bed.id}`] }) });
        continue;
      }
    }
    if (!p.tended) cands.push({ i, adjacent: true, bonus: 30, make: () => makeJob('tend', i, { targetId: p.id, reserve: [`pawn:${p.id}`] }) });
  }
  for (const e of w.enemies) {
    if (e.state !== 'prisoner' || e.tended || w.isReserved(`pawn:${e.id}`, c.id)) continue;
    const i = w.idx(e.x, e.y);
    cands.push({ i, adjacent: true, make: () => makeJob('tend', i, { targetId: e.id, reserve: [`pawn:${e.id}`] }) });
  }
  return pickReachable(c, w, cands);
}

/** トドメ: ダウンした敵・野生動物でトドメの指定があるもの */
function findFinish(c: Colonist, w: World, kind: 'enemy' | 'animal'): Job | null {
  const cands: Candidate[] = [];
  if (kind === 'enemy') {
    for (const e of w.enemies) {
      if (e.gone || e.state !== 'downed' || !e.finishWanted || e.carriedBy || w.isReserved(`pawn:${e.id}`, c.id)) continue;
      const i = w.idx(e.x, e.y);
      cands.push({ i, adjacent: true, bonus: 10, make: () => makeJob('finish', i, { targetId: e.id, def: 'enemy', reserve: [`pawn:${e.id}`] }) });
    }
  } else {
    for (const a of w.animals) {
      if (a.gone || a.tame || !a.downed || !a.finishWanted || w.isReserved(`animal:${a.id}`, c.id)) continue;
      const i = w.idx(a.x, a.y);
      cands.push({ i, adjacent: true, bonus: 10, make: () => makeJob('finish', i, { targetId: a.id, def: 'animal', reserve: [`animal:${a.id}`] }) });
    }
  }
  return pickReachable(c, w, cands);
}

/** 看守: トドメの指定・捕縛指定された敵を捕虜用ベッドへ */
function findWarden(c: Colonist, w: World): Job | null {
  const fin = findFinish(c, w, 'enemy');
  if (fin) return fin;
  const cands: Candidate[] = [];
  for (const e of w.enemies) {
    if (e.state !== 'downed' || !e.captureWanted || e.carriedBy || w.isReserved(`pawn:${e.id}`, c.id)) continue;
    const bed = w.freeBed(true, e.id);
    if (!bed) continue;
    const i = w.idx(e.x, e.y);
    cands.push({ i, adjacent: true, make: () => makeJob('capture', i, { targetId: e.id, dest: bed.id, reserve: [`pawn:${e.id}`, `thing:${bed.id}`] }) });
  }
  for (const e of w.enemies) {
    if (e.state !== 'prisoner' || e.carriedBy) continue;
    const i = w.idx(e.x, e.y);
    // 食事を運ぶ（料理を優先）
    if ((e.food ?? 1) < 0.35 && !w.isReserved(`feed:${e.id}`, c.id)) {
      let best = -1, bestScore = -Infinity;
      for (const [fi, s] of w.items) {
        const d = ITEM_BY_KEY[s.def];
        if (!d.nutrition || w.isReserved(`item:${fi}`, c.id)) continue;
        const [fx, fy] = w.xy(fi);
        const score = (d.mealMood ? 30 : 0) - (d.rawMeat ? 20 : 0) - (d.human ? 500 : 0) - Math.hypot(fx - c.x, fy - c.y);
        if (score > bestScore) (bestScore = score), (best = fi);
      }
      if (best >= 0) {
        const fi = best;
        cands.push({ i: fi, adjacent: false, bonus: 25, make: () => makeJob('feedPrisoner', fi, { targetId: e.id, reserve: [`item:${fi}`, `feed:${e.id}`] }) });
      }
    }
    // 勧誘のおしゃべり
    if ((e.pmode ?? 'recruit') === 'recruit' && !e.asleep && w.tick >= (e.nextChatAt ?? 0) && !w.isReserved(`chat:${e.id}`, c.id)) {
      cands.push({ i, adjacent: true, bonus: 10, make: () => makeJob('recruit', i, { targetId: e.id, reserve: [`chat:${e.id}`] }) });
    }
  }
  return pickReachable(c, w, cands);
}

/** 狩猟: 狩猟指定された野生の動物を、射程のある武器（弓・杖など）で仕留める */
/** 狩猟できるか（弓・杖なら離れて撃ち、近接武器や素手なら近づいて殴る） */
export function canHunt(c: Colonist): boolean {
  return !c.downed;
}
function findHunting(c: Colonist, w: World): Job | null {
  const fin = findFinish(c, w, 'animal');
  if (fin || !canHunt(c)) return fin;
  const cands: Candidate[] = [];
  for (const a of w.animals) {
    if (a.gone || a.tame || !a.huntWanted || w.isReserved(`animal:${a.id}`, c.id)) continue;
    const i = w.idx(a.x, a.y);
    cands.push({ i, adjacent: true, make: () => makeJob('hunt', i, { targetId: a.id, reserve: [`animal:${a.id}`] }) });
  }
  return pickReachable(c, w, cands);
}

/** 指示された死体（火葬・埋葬）。order: 指示の種類 */
function orderedCorpses(c: Colonist, w: World, order: 'cremate' | 'bury'): [number, CorpseInfo][] {
  const out: [number, CorpseInfo][] = [];
  for (const [i, s] of w.items) {
    const k = s.keep?.corpse;
    if (k?.order === order && !w.isReserved(`item:${i}`, c.id)) out.push([i, k]);
  }
  return out;
}
/** 空いているお墓（埋葬済み・予約済み・ほかの死体の行き先になっているものを除く） */
export function freeGraves(w: World, cid?: number): Thing[] {
  const taken = new Set<number>();
  for (const s of w.items.values()) if (s.keep?.corpse?.grave) taken.add(s.keep.corpse.grave);
  for (const o of w.colonists) if (o.carry?.keep?.corpse?.grave) taken.add(o.carry.keep.corpse.grave);
  return [...w.things.values()].filter((th) => THING_BY_KEY[th.def].grave && !th.bp && !th.buried && !taken.has(th.id) && !w.isReserved(`thing:${th.id}`, cid));
}
/** 運搬: 埋葬の指示がある死体をお墓へ運んで埋める */
function findBurial(c: Colonist, w: World): Job | null {
  const list = orderedCorpses(c, w, 'bury');
  if (!list.length) return null;
  const free = freeGraves(w, c.id);
  const cands: Candidate[] = [];
  for (const [i, k] of list) {
    let grave = k.grave ? w.things.get(k.grave) : undefined;
    if (grave && (grave.buried || grave.bp || w.isReserved(`thing:${grave.id}`, c.id))) continue;
    if (!grave) {
      const [x, y] = w.xy(i);
      grave = free.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    }
    if (!grave) continue;
    const g = grave;
    cands.push({ i, adjacent: false, make: () => makeJob('bury', i, { targetId: g.id, reserve: [`item:${i}`, `thing:${g.id}`] }) });
  }
  return pickReachable(c, w, cands);
}
/** 製作: 火葬の指示がある死体を火葬場へ運んで燃やす */
function findCremation(c: Colonist, w: World): Job | null {
  const list = orderedCorpses(c, w, 'cremate');
  if (!list.length) return null;
  const crems = [...w.things.values()].filter((th) => THING_BY_KEY[th.def].crematorium && !th.bp && !w.isReserved(`thing:${th.id}`, c.id));
  if (!crems.length) return null;
  const cands: Candidate[] = [];
  for (const [i] of list) {
    const [x, y] = w.xy(i);
    const cr = crems.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    cands.push({ i, adjacent: false, make: () => makeJob('cremate', i, { targetId: cr.id, reserve: [`item:${i}`, `thing:${cr.id}`] }) });
  }
  return pickReachable(c, w, cands);
}

export const WORK_FINDERS: Record<WorkType, (c: Colonist, w: World) => Job | null> = {
  doctor: findDoctor,
  warden: findWarden,
  crafting: (c, w) => findBenchWork(c, w, 'magitech') ?? findBenchWork(c, w, 'craft') ?? findBenchWork(c, w, 'sew') ?? findCremation(c, w),
  art: (c, w) => findBenchWork(c, w, 'art'),
  cleaning: findCleaning,
  // 料理係は解体場での解体もする
  cooking: (c, w) => findBenchWork(c, w, 'stove') ?? findBenchWork(c, w, 'butcher') ?? findBenchWork(c, w, 'mill'),
  hunting: findHunting,
  animals: findAnimals,
  research: findResearch,
  growing: findGrowing,
  construct: findConstruct,
  plants: findPlants,
  mining: findMining,
  hauling: (c, w) => findBurial(c, w) ?? findHauling(c, w),
  rest: findBedRest,
};

/** 休息を始めるけがの重さ（傷のダメージの合計） */
export const BEDREST_MIN_DMG = 4;
/** けが（傷の合計が BEDREST_MIN_DMG 以上）か病気（食中毒）で、ベッドで休んだほうがいいか */
export function needsBedRest(c: Colonist, w: World): boolean {
  if (c.downed) return false;
  if (c.poisonUntil && c.poisonUntil > w.tick) return true;
  let dmg = 0;
  for (const i of c.health.injuries) dmg += i.dmg;
  return dmg >= BEDREST_MIN_DMG;
}
/** 休息: けがや病気のとき、自分のベッド（なければ空いているベッド）で横になる。ベッドがなければ休まない */
export function findBedRest(c: Colonist, w: World): Job | null {
  if (!needsBedRest(c, w)) return null;
  const j = findBed(c, w);
  if (!j?.targetId) return null;
  j.kind = 'bedrest';
  return j;
}
/** ベッドで横になっているならそのベッドの ID（ダウンして運ばれた・眠っている・休息している） */
export function lyingBedId(c: Colonist): number {
  if (c.downed) return c.bedId ?? 0;
  if (c.asleep && c.job?.kind === 'sleep') return c.job.targetId ?? 0;
  if (c.job?.kind === 'bedrest' && c.job.stage >= 1) return c.job.targetId ?? 0;
  return 0;
}

// ---------- 消火 ----------
/** コロニーゾーンの中の火事を消しに行く（ほかの住人が向かっている火は後回し） */
export function findExtinguish(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const i of w.fires.map.keys()) {
    if (!w.inHome(i) || w.isReserved(`fire:${i}`, c.id)) continue;
    cands.push({ i, adjacent: true, make: () => makeJob('extinguish', i, { reserve: [`fire:${i}`], count: 0 }) });
  }
  return pickReachable(c, w, cands, 4);
}

// ---------- 欲求 ----------
export function findFood(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  // 人肉（と人肉の料理）はおなかがぺこぺこで、ほかに食べる物がないときだけ
  const starving = c.needs.food < 0.12;
  for (const [i, s] of w.items) {
    if (!ITEM_BY_KEY[s.def].nutrition || w.isReserved(`item:${i}`, c.id)) continue;
    const d = ITEM_BY_KEY[s.def];
    if (d.human && !starving) continue;
    // デザートはおやつ（娯楽のとき）に食べる。おなかがぺこぺこなら食事にもする
    if (d.mealTier === 'dessert' && !starving) continue;
    // 料理 > ベリー > 生の野菜 > 生肉 > 人肉。料理なら多少遠くても取りに行く
    const bonus = (d.mealMood ? 40 + d.mealMood * 100 : d.rawMeat ? -40 : d.eatThought === 'ateRaw' ? -10 : 5) - (d.human ? 300 : 0);
    cands.push({ i, adjacent: false, bonus, make: () => makeJob('eat', i, { reserve: [`item:${i}`] }) });
  }
  // 持ち歩いている食料: 食べ物が遠い・届かないときに食べる
  if (kitCount(c) > 0) {
    const here = w.idx(c.x, c.y);
    const near = cands.some((cd) => octile(w, here, cd.i) <= KIT_EAT_RANGE);
    const j = near ? pickReachable(c, w, cands) : null;
    return j ?? makeJob('eat', here, { fromInv: true });
  }
  return pickReachable(c, w, cands);
}
/** これより遠い食べ物しかなければ、持ち歩いている食料を食べる */
export const KIT_EAT_RANGE = 30;

/** 住人用のベッドの持ち主（生きている住人。いなければ undefined） */
export function bedOwner(w: World, th: Thing): Colonist | undefined {
  return th.ownerId === undefined ? undefined : w.colonists.find((o) => o.id === th.ownerId);
}
/** 住人が持っているベッド */
export function ownedBed(w: World, cid: number): Thing | undefined {
  for (const th of w.things.values()) if (th.def === 'bed' && !th.bp && !th.prisoner && th.ownerId === cid) return th;
  return undefined;
}
/** ベッドの持ち主を決める（その住人のほかのベッドは持ち主なしに。cid undefined で持ち主なし） */
export function assignBed(w: World, th: Thing, cid: number | undefined): void {
  if (cid !== undefined) for (const b of w.things.values()) if (b !== th && b.def === 'bed' && b.ownerId === cid) b.ownerId = undefined;
  th.ownerId = cid;
  w.version++;
}
/** 持ち主のいない住人用のベッド（だれも寝ていない） */
function unclaimedBed(w: World, th: Thing, cid: number): boolean {
  if (th.def !== 'bed' || th.bp || th.prisoner || bedOwner(w, th)) return false;
  return !w.colonists.some((o) => o.id !== cid && o.bedId === th.id) && !w.enemies.some((e) => e.bedId === th.id);
}
/** 自分のベッドがなければ、空いているベッドへ行って自分のものにする */
export function findClaimBed(c: Colonist, w: World): Job | null {
  if (ownedBed(w, c.id)) return null;
  const cands: Candidate[] = [];
  for (const th of w.things.values()) {
    if (!unclaimedBed(w, th, c.id) || w.isReserved(`claim:${th.id}`, c.id)) continue;
    const i = w.idx(...bedHead(th));
    cands.push({ i, adjacent: false, make: () => makeJob('claimBed', i, { targetId: th.id, reserve: [`claim:${th.id}`] }) });
  }
  return pickReachable(c, w, cands);
}
/** ベッドを自分のものにできるか（着いたときにもう一度確かめる） */
export function canClaimBed(w: World, th: Thing | undefined, c: Colonist): th is Thing {
  return !!th && unclaimedBed(w, th, c.id) && !ownedBed(w, c.id);
}

export function findBed(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const th of w.things.values()) {
    if (th.def !== 'bed' || th.bp || th.prisoner) continue;
    if (w.colonists.some((o) => o.bedId === th.id) || w.enemies.some((e) => e.bedId === th.id)) continue;
    if (th.ownerId !== undefined && th.ownerId !== c.id && w.colonists.some((o) => o.id === th.ownerId)) continue;
    const i = w.idx(...bedHead(th));
    const mine = th.ownerId === c.id;
    cands.push({
      i: i, adjacent: false,
      make: () => {
        // 自分のベッドがあればそちらを使う
        if (!mine && ownedBed(w, c.id)) return null;
        if (!mine) assignBed(w, th, c.id);
        return makeJob('sleep', i, { targetId: th.id, reserve: [`thing:${th.id}`] });
      },
    });
  }
  // 自分のベッドを最優先
  cands.sort((a, b) => Number(w.mainAt(b.i)?.ownerId === c.id) - Number(w.mainAt(a.i)?.ownerId === c.id));
  const own = cands.filter((cd) => w.mainAt(cd.i)?.ownerId === c.id);
  return pickReachable(c, w, own.length ? own : cands);
}

/** 魔導義肢を取りに行って自分に取り付ける */
export function findProsthetic(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const [i, s] of w.items) {
    if (s.def !== 'prosthetic' || w.isReserved(`item:${i}`, c.id)) continue;
    cands.push({ i, adjacent: false, make: () => makeJob('prosthetic', i, { reserve: [`item:${i}`] }) });
  }
  return pickReachable(c, w, cands);
}

/** 食事の席: 近くの空いている椅子（テーブルの隣）。届かなければ null */
export function findSeat(c: Colonist, w: World): Thing | null {
  const seats: Thing[] = [];
  for (const th of w.things.values()) if (w.isSeat(th) && !w.isReserved(`thing:${th.id}`, c.id) && !w.colonists.some((o) => o !== c && o.x === th.x && o.y === th.y && o.job?.targetId === th.id)) seats.push(th);
  seats.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
  for (const th of seats.slice(0, 4)) {
    if (Math.hypot(th.x - c.x, th.y - c.y) > 60) break;
    if (w.path(w.idx(c.x, c.y), w.idx(th.x, th.y), false)) return th;
  }
  return null;
}

/** 娯楽: 近くの空いている娯楽家具へ。なければその場でひと休み（のんびり眺める） */
export function findJoy(c: Colonist, w: World): Job | null {
  const cands: Candidate[] = [];
  for (const th of w.things.values()) {
    const j = joyOf(th.def, w.isSeat(th));
    if (!j || th.bp) continue;
    // 温泉は大きいので、空いているマスごとに何人でも入れる
    if (th.def === 'hotspring') {
      for (const i of w.tilesOf(th)) {
        if (w.isReserved(`bath:${i}`, c.id)) continue;
        cands.push({ i, adjacent: false, bonus: j.perHour * 20, make: () => makeJob('relax', i, { targetId: th.id, reserve: [`bath:${i}`] }) });
      }
      continue;
    }
    if (w.isReserved(`thing:${th.id}`, c.id)) continue;
    const i = w.idx(th.x, th.y);
    const blocks = THING_BY_KEY[th.def].blocks;
    // 楽しい家具ほど少し遠くても行く
    cands.push({ i, adjacent: blocks, bonus: j.perHour * 20, make: () => makeJob('relax', i, { targetId: th.id, reserve: [`thing:${th.id}`] }) });
  }
  // おやつ: 今日まだ食べていなければ、デザートを食べに行く（いちばんの楽しみ）
  if (!c.thoughts.some((t) => t.key === 'dessert')) {
    for (const [i, s] of w.items) {
      const d = ITEM_BY_KEY[s.def];
      if (d.mealTier !== 'dessert' || (d.human && !hasTrait(c, 'cannibal')) || w.isReserved(`item:${i}`, c.id)) continue;
      cands.push({ i, adjacent: false, bonus: 80, make: () => makeJob('eat', i, { def: 'snack', reserve: [`item:${i}`] }) });
    }
  }
  return pickReachable(c, w, cands) ?? makeJob('relax', w.idx(c.x, c.y));
}

/**
 * マス上の作業の進捗ゲージ（表示用）: 作業しているマスと進み具合 0..1。作業中でなければ null。
 * 隣のマスで作業していればそのマス、離れた相手（動物など）なら作業している本人のマスに出す。
 * 建築は設計図の進捗バーがあるので出さない。研究は研究テーマ全体の進み具合
 */
export function workGauge(w: World, x: number, y: number, job: Job | null | undefined): { x: number; y: number; f: number } | null {
  if (!job) return null;
  const at = (i: number, f: number) => {
    const [tx, ty] = w.xy(i);
    const near = Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= 1;
    return { x: near ? tx : x, y: near ? ty : y, f: Math.max(0, Math.min(1, f)) };
  };
  if ((job.tidy ?? -1) >= 0 && job.tidyWork) {
    const f = w.filth.get(job.tidy!);
    return f ? at(job.tidy!, job.tidyWork / FILTHS[f.kind].cleanTicks) : null;
  }
  if (job.kind === 'build') return null;
  if (job.kind === 'research') {
    const k = w.research.current;
    if (!k || job.stage < 1) return null;
    return at(job.target, (w.research.progress[k] ?? 0) / RESEARCH_BY_KEY[k].cost);
  }
  if (!job.workTotal || job.work <= 0) return null;
  return at(job.target, job.work / job.workTotal);
}
