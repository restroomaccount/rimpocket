import { hasPerk, rollOutsiderMagic, type MagicState } from './magic';
import { bindTradeInsp, endTradeInsp, inspTrade, useLuckInsp } from './inspiration';
import { PERK } from '../data/jobs';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { FACTION_BY_KEY, STOCK_CHANCE, itemValue } from '../data/factions';
import { ITEM_BY_KEY, itemName, itemStuff } from '../data/items';
import { rollQuality } from '../data/quality';
import { GIVEN_NAMES } from '../data/species';
import type { Colonist, ItemStack } from './types';
import { ANIMAL_BY_KEY } from '../data/animals';
import { newCaravanAnimal, type Animal } from './animals';
import { carryOfBuild, dropAllInv, invAdd, invMass, invOf, invTake, type HasInv } from './inventory';
import { releaseJob } from './colonist';
import { gainXp } from './colonist';
import { makeJob } from './jobs';
import type { World } from './world';
import { EAT_TICKS, HUNGRY_AT, dayRest, STARVE_MOVE, STARVING, eatFromInv, edibleIndex, idRand, nightTime, tickOutsiderNeeds, wakeTime, type OutsiderNeeds } from './outsider';
import { genderFromSeed, rollLook } from './looks';

/** 訪問者（行商人）。マップの端から来て、しばらく滞在して帰る。満腹・睡眠は OutsiderNeeds（SAVE_VERSION 53） */
export interface Visitor extends OutsiderNeeds {
  /** インベントリ（持ち物。src/sim/inventory.ts） */
  inv?: ItemStack[];
  id: number;
  kind: 'trader';
  faction: string;
  name: string;
  species: string;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  moveProgress: number;
  stepTicks: number;
  path: number[];
  state: 'arrive' | 'stay' | 'leave';
  leaveAt: number;
  /** 隊商の連れ: 先頭の行商人（取引する人）の ID。省略 = 先頭の行商人 */
  leaderId?: number;
  traded: number; // 取引した総額（友好度に反映）
  gifted: number; // 贈り物で上がった友好度（1回の滞在の上限用）
  emote: { text: string; until: number } | null;
  gone?: boolean;
  /** 魔法・ジョブ（まれに持つ。表示だけ） */
  magic?: MagicState;
  /** 交渉役の住人ID（向かっている途中も含む）と、交渉中か */
  negotiator?: number;
  negotiating?: boolean;
  /** 次にうろうろするまでの tick */
  idle?: number;
  /** 滞在する場所（マス。コロニーゾーンの真ん中あたりの屋外。省略 = 来たときに決める） */
  camp?: number;
}

const TICKS_PER_TILE = 20;
const STAY_TICKS = TICKS_PER_DAY * 0.75;
const EXTRA_NAMES = ['トト', 'ミナ', 'シロ', 'ココ', 'ラン', 'テン', 'キキ', 'サク', 'ヒナ', 'マメ'];

export function traderPresent(w: World): Visitor | undefined {
  return w.visitors.find((v) => v.kind === 'trader' && !v.leaderId && !v.gone && v.state !== 'leave');
}

// ---------- 隊商（行商人たちと駄載獣） ----------
/** 駄載獣になる動物 */
export const PACK_ANIMALS = ['alpaca', 'camel'];
/** 行商人1人の体格（持てる重さ 40kg） */
const TRADER_BUILD = 1;
/** 持ち歩く食料（売り物ではない） */
const PROVISION = 'onigiri';

/** 隊商の先頭の行商人 */
export function leaderOf(w: World, v: Visitor): Visitor {
  return (v.leaderId && w.visitors.find((o) => o.id === v.leaderId)) || v;
}
/** 隊商の荷物を持つ者（行商人たちと駄載獣）と、それぞれの持てる重さ */
export function caravanHolders(w: World, v: Visitor): { u: Visitor | Animal; kg: number }[] {
  const L = leaderOf(w, v);
  const people = w.visitors.filter((o) => !o.gone && (o === L || o.leaderId === L.id));
  const animals = w.animals.filter((a) => !a.gone && a.caravan === L.id);
  return [
    ...people.map((u) => ({ u, kg: carryOfBuild(TRADER_BUILD) })),
    ...animals.map((u) => ({ u, kg: carryOfBuild(ANIMAL_BY_KEY[u.def].build) })),
  ];
}
/** 売り物の一覧（隊商みんなのインベントリから。銀貨と持ち歩く食料は除く） */
export function tradeStock(w: World, v: Visitor): ItemStack[] {
  const m = new Map<string, ItemStack>();
  for (const { u } of caravanHolders(w, v)) {
    for (const s of invOf(u)) {
      if (s.pinned || s.def === 'silver') continue;
      const st = itemStuff(s);
      const k = `${s.def}:${s.q ?? 0}:${st ?? ''}`;
      const e = m.get(k);
      if (e) e.count += s.count;
      else m.set(k, { def: s.def, count: s.count, ...(s.q ? { q: s.q } : {}), ...(s.keep?.stuff ? { keep: { stuff: s.keep.stuff } } : {}) });
    }
  }
  return [...m.values()];
}
/** 行商人たちの銀貨 */
export function traderSilver(w: World, v: Visitor): number {
  let n = 0;
  for (const { u } of caravanHolders(w, v)) for (const s of invOf(u)) if (s.def === 'silver' && !s.pinned) n += s.count;
  return n;
}
/** 隊商の荷物から取り出す（取り出せた数） */
function takeFromCaravan(w: World, v: Visitor, def: string, q: number, n: number, stuff?: string): number {
  let left = n;
  for (const { u } of caravanHolders(w, v)) {
    const inv = invOf(u);
    for (let k = inv.length - 1; k >= 0 && left > 0; k--) {
      const s = inv[k];
      if (s.pinned || s.def !== def || (s.q ?? 0) !== q || itemStuff(s) !== stuff) continue;
      left -= invTake(u, k, left)?.count ?? 0;
    }
  }
  return n - left;
}
/** 隊商に積む（空きの多い者から。入りきらなければ空きのいちばん多い者に積む） */
export function loadCaravan(w: World, v: Visitor, s: ItemStack): void {
  const hs = caravanHolders(w, v);
  if (!hs.length) return;
  let left = s.count;
  const mass = ITEM_BY_KEY[s.def].mass;
  const free = (h: { u: HasInv; kg: number }) => h.kg - invMass(h.u);
  for (const h of [...hs].sort((a, b) => free(b) - free(a))) {
    if (left <= 0) break;
    const n = Math.min(left, Math.floor(free(h) / mass + 1e-9));
    if (n <= 0) continue;
    invAdd(h.u, { ...s, count: n });
    left -= n;
  }
  if (left > 0) invAdd(hs.reduce((a, b) => (free(b) > free(a) ? b : a)).u, { ...s, count: left });
}

/**
 * 行商人が来る。big は大きな商隊の倍率（品ぞろえと銀貨。招き猫人の千客万来・招福のひらめき）。
 * 大きな商隊は人数も多いが、仲間になりたい旅人は連れてこない（旅人は全滅後だけ。ユーザー決定）
 */
export function spawnTrader(w: World, factionKey: string, big = 1): Visitor | null {
  const f = FACTION_BY_KEY[factionKey];
  if (!f?.trades || traderPresent(w)) return null;
  const entry = w.edgeTile(w.rng.int(4));
  if (entry === null) return null;
  if (big <= 1 && useLuckInsp(w)) big = 2;
  const [x, y] = w.xy(entry);
  const used = new Set([...w.colonists.map((c) => c.name), ...w.visitors.map((v) => v.name)]);
  const pool = [...EXTRA_NAMES, ...GIVEN_NAMES].filter((n) => !used.has(n));
  const stock: ItemStack[] = [];
  for (const [key, max] of f.stock ?? []) {
    const [def, stuff] = key.split(':'); // 「キー:材質」（sword:wood）
    if (w.rng.next() < (STOCK_CHANCE[def] ?? (ITEM_BY_KEY[def].group === 'gear' ? 0.45 : 0.8))) {
      const n = max === 1 ? Math.max(1, Math.floor(big)) : Math.ceil(max * big * (0.4 + w.rng.next() * 0.6));
      const q = ITEM_BY_KEY[def].group === 'gear' ? rollQuality(w.rng, 6) : 0;
      // 標準品質は q を持たない（ロード後と同じ形に）
      stock.push({ def, count: n, ...(q ? { q } : {}), ...(stuff ? { keep: { stuff } } : {}) });
    }
  }
  const silver = Math.round((300 + w.rng.int(300)) * big);
  // 行商人は2〜3人で来る（先頭の1人と取引する）。大きな商隊は2人多い
  const size = 2 + w.rng.int(2) + (big > 1 ? 2 : 0);
  const people: Visitor[] = [];
  for (let k = 0; k < size; k++) {
    const name = pool.length ? pool.splice(w.rng.int(pool.length), 1)[0] : '行商人';
    const v: Visitor = {
      id: w.nextId++, kind: 'trader', faction: f.key, name,
      species: w.rng.pick(f.species), x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
      state: 'arrive', leaveAt: w.tick + STAY_TICKS + TICKS_PER_DAY * 0.5,
      traded: 0, gifted: 0, emote: null,
      inv: [{ def: PROVISION, count: 2, pinned: true }], // 道中の食料（売り物ではない）
    };
    // 満腹・睡眠はばらばら（乱数を消費しないよう ID から決める）
    v.food = 0.55 + 0.45 * idRand(w, v.id, 'food');
    v.rest = dayRest(w, v.id);
    if (k > 0) v.leaderId = people[0].id;
    const magic = rollOutsiderMagic(w.rng, v.species);
    if (magic) v.magic = magic;
    people.push(v);
    w.visitors.push(v);
  }
  const leader = people[0];
  // 駄載獣: 荷物の重さに合わせて1〜4頭
  const packDef = ANIMAL_BY_KEY[w.rng.pick(PACK_ANIMALS)];
  const goodsKg = stock.reduce((n, s) => n + ITEM_BY_KEY[s.def].mass * s.count, 0) + ITEM_BY_KEY.silver.mass * silver;
  const peopleKg = size * (carryOfBuild(TRADER_BUILD) - ITEM_BY_KEY[PROVISION].mass * 2);
  const packs = Math.max(1, Math.min(big > 1 ? 8 : 4, Math.ceil((goodsKg - peopleKg * 0.5) / carryOfBuild(packDef.build))));
  for (let k = 0; k < packs; k++) w.animals.push(newCaravanAnimal(w, packDef, x, y, leader.id));
  for (const s of stock) loadCaravan(w, leader, s);
  loadCaravan(w, leader, { def: 'silver', count: silver });
  w.notice(`🛒 ${f.name}の行商人${leader.name}たち（${size}人・${packDef.name}${packs}頭）がやってきた！`);
  return leader;
}

function step(v: Visitor, w: World): boolean {
  if (v.moveProgress < 1) {
    v.moveProgress = Math.min(1, v.moveProgress + 1 / v.stepTicks);
    return true;
  }
  if (!v.path.length) return false;
  const next = v.path[0];
  if (!w.walkable(next)) {
    v.path = [];
    return false;
  }
  v.path.shift();
  const [nx, ny] = w.xy(next);
  v.stepTicks = TICKS_PER_TILE * (nx !== v.x && ny !== v.y ? Math.SQRT2 : 1) * w.cost(next) / ((v.food ?? 1) <= STARVING ? STARVE_MOVE : 1);
  v.fromX = v.x;
  v.fromY = v.y;
  v.x = nx;
  v.y = ny;
  v.moveProgress = 0;
  return true;
}

/** 滞在中にうろうろする広さ（拠点の中心から・マス） */
const WANDER_R = 8;
/** 連れが先頭の行商人のまわりをうろうろする広さ */
const FOLLOW_R = 3;

/** 行商人が滞在する場所: コロニーゾーンの真ん中に近い、歩ける屋外のマス（なければ最初の住人のそば。乱数は使わない） */
export function campSpot(w: World): number {
  let sx = 0, sy = 0, n = 0;
  for (let i = 0; i < w.homeArea.length; i++) {
    if (!w.homeArea[i]) continue;
    const [x, y] = w.xy(i);
    sx += x;
    sy += y;
    n++;
  }
  const [cx, cy] = n ? [Math.round(sx / n), Math.round(sy / n)] : w.home();
  for (let r = 0; r <= 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!w.inBounds(x, y)) continue;
        const i = w.idx(x, y);
        if (w.walkable(i) && w.roomAt(i) === 0) return i;
      }
    }
  }
  return w.idx(...w.home());
}

export function tickVisitor(v: Visitor, w: World): void {
  if (v.emote && v.emote.until <= w.tick) v.emote = null;
  if (tickOutsiderNeeds(v)) return starveVisitor(v, w);
  if (sleepOrEat(v, w)) return;
  if (step(v, w)) return;
  if (seekRest(v, w)) return;
  // 隊商の連れ: 先頭の行商人について歩き、先頭が帰るときは一緒に帰る
  if (v.leaderId && v.state !== 'leave') {
    const L = w.visitors.find((o) => o.id === v.leaderId);
    if (!L || L.gone || L.state === 'leave') {
      v.state = 'leave';
      v.path = [];
    } else {
      v.state = L.state;
      const d = Math.max(Math.abs(L.x - v.x), Math.abs(L.y - v.y));
      // 滞在中は先頭のまわりをうろうろする
      if (L.state === 'stay' && d <= FOLLOW_R + 2) return wander(v, w, L.x, L.y, FOLLOW_R);
      if (d > 2 && w.tick % 30 === v.id % 30) {
        const p = w.path(w.idx(v.x, v.y), w.idx(L.x, L.y), true);
        v.path = p ? p.slice(0, 6) : [];
      }
      return;
    }
  }
  if (v.state === 'arrive') {
    const [hx, hy] = w.xy((v.camp ??= campSpot(w)));
    if (Math.hypot(v.x - hx, v.y - hy) <= 4) {
      v.state = 'stay';
      v.leaveAt = Math.min(v.leaveAt, w.tick + STAY_TICKS);
      v.emote = { text: 'いらっしゃい！', until: w.tick + 300 };
      v.idle = 120;
      return;
    }
    if (w.tick >= v.leaveAt) return leave(v, w);
    const p = w.path(w.idx(v.x, v.y), w.idx(hx, hy), true);
    if (p) v.path = p.slice(0, Math.max(1, p.length - 3));
    else leave(v, w);
    return;
  }
  if (v.state === 'stay') {
    if (w.tick >= v.leaveAt) return leave(v, w);
    // 交渉役が別のこと（戦闘など）を始めたら取引は中断
    if (v.negotiator) {
      const c = negotiatorOf(w, v);
      if (!c || c.job?.kind !== 'trade' || c.job.targetId !== v.id) endTrade(v);
    }
    // 拠点のまわりをうろうろする（交渉役が来るとき・取引中は待っている）
    if (!v.negotiator) {
      const [hx, hy] = w.xy((v.camp ??= campSpot(w)));
      wander(v, w, hx, hy, WANDER_R);
    }
    return;
  }
  // leave
  if (v.x === 0 || v.y === 0 || v.x === w.width - 1 || v.y === w.height - 1) {
    v.gone = true;
    return;
  }
  const exit = w.nearestEdge(v.x, v.y);
  const p = exit !== null ? w.path(w.idx(v.x, v.y), exit, false) : null;
  if (p) v.path = p;
  else v.gone = true;
}

/** (cx, cy) のまわり r マスの屋外の空いたマスへ、ときどき歩いていく */
function wander(v: Visitor, w: World, cx: number, cy: number, r: number): void {
  if ((v.idle ?? 0) > 0) {
    v.idle = (v.idle ?? 0) - 1;
    return;
  }
  v.idle = 150 + w.rng.int(330);
  for (let k = 0; k < 4; k++) {
    const x = cx + w.rng.int(r * 2 + 1) - r, y = cy + w.rng.int(r * 2 + 1) - r;
    if (!w.inBounds(x, y)) continue;
    const i = w.idx(x, y);
    if (!w.walkable(i) || w.roomAt(i) !== 0 || i === w.idx(v.x, v.y)) continue;
    const p = w.path(w.idx(v.x, v.y), i, false);
    if (p && p.length && p.length <= r * 3) {
      v.path = p;
      return;
    }
  }
}

/** 眠っている・食べている間は true（ほかの行動をしない） */
function sleepOrEat(v: Visitor, w: World): boolean {
  if (v.asleep) {
    // 帰る時間・取引の相手が来た・ぐっすり眠れた・朝になったら起きる
    if (wakeTime(v, w) || (v.negotiator && !v.leaderId)) {
      v.asleep = false;
      v.emote = { text: 'ふぁ…', until: w.tick + 120 };
      return false;
    }
    if (!v.emote && w.tick % 200 === v.id % 200) v.emote = { text: 'z', until: w.tick + 120 };
    return true;
  }
  if (v.eatUntil !== undefined) {
    if (w.tick < v.eatUntil) return true;
    v.eatUntil = undefined;
    // 持ち歩く食料がなければ、売り物の食べ物を食べる
    if (!eatFromInv(v, true)) eatFromInv(v);
    return false;
  }
  return false;
}

/** おなかがすいたら食べ、夜（滞在中）・眠気の限界で眠る。始めたら true */
function seekRest(v: Visitor, w: World): boolean {
  if (v.negotiating) return false;
  if ((v.food ?? 1) < HUNGRY_AT && edibleIndex(v.inv) >= 0) {
    v.eatUntil = w.tick + EAT_TICKS;
    v.path = [];
    v.emote = { text: 'もぐもぐ', until: w.tick + EAT_TICKS };
    return true;
  }
  const r = v.rest ?? 1;
  const staying = v.state === 'stay' && !v.negotiator;
  if ((staying && nightTime(w) && r < 0.9) || (v.state !== 'leave' && r < 0.1) || r <= 0) {
    v.asleep = true;
    v.path = [];
    v.emote = { text: 'z', until: w.tick + 120 };
    return true;
  }
  return false;
}

/** 飢えて力尽きた（死体と持ち物をその場に残す） */
function starveVisitor(v: Visitor, w: World): void {
  v.gone = true;
  w.dropCorpse(v.x, v.y, 'corpse_human', v.name, 0, { look: rollLook(w.seed, v.id, v.species, genderFromSeed(w.seed, v.id)), species: v.species });
  dropAllInv(w, v);
  w.notice(`${FACTION_BY_KEY[v.faction].name}の行商人${v.name}は飢えて力尽きた…`);
  w.version++;
}

function leave(v: Visitor, w: World): void {
  if (v.state === 'leave') return;
  v.state = 'leave';
  v.path = [];
  v.negotiator = undefined;
  v.negotiating = false;
  const f = FACTION_BY_KEY[v.faction];
  const bonus = Math.min(6, Math.floor(v.traded / 150));
  if (bonus) w.addGoodwill(v.faction, bonus, '取引');
  endTradeInsp(w, v.id);
  w.onLog(`${f.name}の行商人${v.name}が帰っていった`);
}

// ---------- 取引 ----------
/** 交渉役（取引は住人が行商人のところへ行って行う） */
export function negotiatorOf(w: World, v: Visitor): Colonist | undefined {
  return v.negotiator ? w.colonists.find((c) => c.id === v.negotiator && !c.downed) : undefined;
}
/** 交渉役の社交Lvによる値段の補正（Lv5で±0、1Lvごとに1.5%） */
export function haggle(w: World, v: Visitor): number {
  const c = negotiatorOf(w, v);
  const lv = c?.skills.social.level ?? 0;
  // 招き猫人（商売上手）と交渉のひらめき
  return (lv - 5) * 0.015 + (hasPerk(c?.magic, 'tradePrice') ? PERK.tradePrice : 0) + inspTrade(c, v.id);
}

/** 1個あたりの値段。友好度が高いほど、交渉役の社交が高いほど、安く買えて高く売れる */
export function buyPrice(w: World, v: Visitor, def: string, q = 0, stuff?: string): number {
  const g = w.goodwill(v.faction);
  return Math.max(1, Math.round(itemValue(def, q, stuff) * (1.5 - g * 0.003) * (1 - haggle(w, v)) * 10) / 10);
}
export function sellPrice(w: World, v: Visitor, def: string, q = 0, stuff?: string): number {
  const g = w.goodwill(v.faction);
  const p = itemValue(def, q, stuff) * (0.6 + g * 0.002) * (1 + haggle(w, v));
  // 買値より高くは売れない（転売で稼げないように）
  const cap = itemValue(def, q, stuff) * (1.5 - g * 0.003) * (1 - haggle(w, v)) * 0.85;
  return Math.round(Math.min(p, cap) * 10) / 10;
}

/** 交渉役に任せる: 住人が行商人のところへ歩いて行き、着いたら取引できる */
export function sendNegotiator(w: World, v: Visitor, c: Colonist): void {
  const old = negotiatorOf(w, v);
  if (old && old !== c && old.job?.kind === 'trade') releaseJob(old, w);
  v.negotiator = c.id;
  v.negotiating = false;
  releaseJob(c, w);
  c.drafted = false;
  c.order = null;
  c.job = makeJob('trade', w.idx(v.x, v.y), { targetId: v.id });
}
/** 取引の画面を閉じた: 交渉役は仕事に戻る */
export function endTrade(v: Visitor): void {
  v.negotiator = undefined;
  v.negotiating = false;
}
function tradeXp(w: World, v: Visitor, amount: number): void {
  const c = negotiatorOf(w, v);
  if (!c) return;
  gainXp(c, w, 'social', Math.min(400, amount * 2));
}

export function silverAvailable(w: World): number {
  return w.countFree((d) => d === 'silver', false);
}

/** 行商人から買う。代金は銀貨（マップ上のどこにあってもよい）。品物は隊商の荷物から出して行商人の足元に置かれる */
export function buy(w: World, v: Visitor, def: string, q: number, n: number, stuff?: string): string | null {
  const L = leaderOf(w, v);
  const s = tradeStock(w, L).find((x) => x.def === def && (x.q ?? 0) === q && itemStuff(x) === stuff);
  if (!s) return '品切れ';
  n = Math.min(n, s.count);
  const cost = Math.ceil(buyPrice(w, L, def, q, stuff) * n);
  if (silverAvailable(w) < cost) return '銀貨が足りません';
  w.removeFree('silver', cost, undefined, false);
  loadCaravan(w, L, { def: 'silver', count: cost });
  L.traded += cost;
  bindTradeInsp(negotiatorOf(w, L), L.id);
  const got = takeFromCaravan(w, L, def, q, n, stuff);
  w.dropItem(L.x, L.y, def, got, q, 0, s.keep);
  tradeXp(w, L, cost);
  w.onLog(`${itemName(def, q, stuff)}×${got} を銀貨${cost}で買った`);
  return null;
}

/** 行商人に売る（備蓄所にあるものだけ）。品物は隊商に積まれ、代金の銀貨は行商人の足元に置かれる */
export function sell(w: World, v: Visitor, def: string, q: number, n: number, stuff?: string): string | null {
  if (def === 'silver') return '銀貨は売れません';
  const L = leaderOf(w, v);
  const have = w.countFree((d) => d === def, true, q, { stuff });
  n = Math.min(n, have);
  if (n <= 0) return '備蓄所にありません';
  const gain = Math.floor(sellPrice(w, L, def, q, stuff) * n);
  if (gain <= 0) return 'この数では値段がつきません（まとめて売ってください）';
  if (traderSilver(w, L) < gain) return '行商人の銀貨が足りません';
  w.removeFree(def, n, q, true, { stuff });
  takeFromCaravan(w, L, 'silver', 0, gain);
  L.traded += gain;
  bindTradeInsp(negotiatorOf(w, L), L.id);
  w.dropItem(L.x, L.y, 'silver', gain);
  tradeXp(w, L, gain);
  loadCaravan(w, L, { def, count: n, ...(q ? { q } : {}), ...(stuff ? { keep: { stuff } } : {}) });
  w.onLog(`${itemName(def, q, stuff)}×${n} を銀貨${gain}で売った`);
  return null;
}

/** 1回の滞在で贈り物で上がる友好度の上限 */
export const GIFT_CAP = 15;
/** n 個贈ったときに上がる友好度（上限まで） */
export function giftGain(v: Visitor, def: string, q: number, n: number, stuff?: string): number {
  const likes = v.faction === 'tsukimi' && ITEM_BY_KEY[def].group === 'meal' ? 1.5 : 1;
  return Math.max(0, Math.min(GIFT_CAP - v.gifted, Math.round((itemValue(def, q, stuff) * n * likes) / 12)));
}
/** 贈り物（備蓄所から）。1回の滞在で友好度は最大 +15 まで */
export function gift(w: World, v: Visitor, def: string, q: number, n: number, stuff?: string): string | null {
  const have = w.countFree((d) => d === def, true, q, { stuff });
  n = Math.min(n, have);
  if (n <= 0) return '備蓄所にありません';
  if (v.gifted >= GIFT_CAP) return 'これ以上は受け取ってもらえません';
  const gain = giftGain(v, def, q, n, stuff);
  if (gain <= 0) return 'もう少し量が必要です';
  w.removeFree(def, n, q, true, { stuff });
  v.gifted += gain;
  w.addGoodwill(v.faction, gain, '贈り物');
  v.emote = { text: 'ありがとう！', until: w.tick + 300 };
  return null;
}

/** 行商人を呼ぶ（友好度25以上・3日に1回）。友好度を5使う */
export function canCallTrader(w: World, key: string): string | null {
  const f = FACTION_BY_KEY[key];
  if (!f.trades) return '行商をしていません';
  if (w.goodwill(key) < 25) return '友好度25以上で呼べます';
  if (traderPresent(w)) return 'いま別の行商人が来ています';
  const ready = w.factions[key].callReadyAt;
  if (w.tick < ready) return `あと${Math.ceil((ready - w.tick) / TICKS_PER_HOUR)}時間で呼べます`;
  return null;
}
export function callTrader(w: World, key: string): boolean {
  if (canCallTrader(w, key)) return false;
  w.factions[key].callReadyAt = w.tick + 3 * TICKS_PER_DAY;
  w.addGoodwill(key, -5, '行商人を呼んだ');
  return !!spawnTrader(w, key);
}
