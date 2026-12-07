import { rollOutsiderMagic, type MagicState } from './magic';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { FACTION_BY_KEY, STOCK_CHANCE, itemValue } from '../data/factions';
import { ITEM_BY_KEY, itemName } from '../data/items';
import { rollQuality } from '../data/quality';
import { GIVEN_NAMES } from '../data/species';
import type { Colonist, ItemStack } from './types';
import { releaseJob } from './colonist';
import { gainXp } from './colonist';
import { makeJob } from './jobs';
import type { World } from './world';

/** 訪問者（行商人）。マップの端から来て、しばらく滞在して帰る */
export interface Visitor {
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
  stock: ItemStack[];
  silver: number;
  traded: number; // 取引した総額（友好度に反映）
  gifted: number; // 贈り物で上がった友好度（1回の滞在の上限用）
  emote: { text: string; until: number } | null;
  gone?: boolean;
  /** 魔法・ジョブ（まれに持つ。表示だけ） */
  magic?: MagicState;
  /** 交渉役の住人ID（向かっている途中も含む）と、交渉中か */
  negotiator?: number;
  negotiating?: boolean;
}

const TICKS_PER_TILE = 20;
const STAY_TICKS = TICKS_PER_DAY * 0.75;
const EXTRA_NAMES = ['トト', 'ミナ', 'シロ', 'ココ', 'ラン', 'テン', 'キキ', 'サク', 'ヒナ', 'マメ'];

export function traderPresent(w: World): Visitor | undefined {
  return w.visitors.find((v) => v.kind === 'trader' && !v.gone && v.state !== 'leave');
}

export function spawnTrader(w: World, factionKey: string): Visitor | null {
  const f = FACTION_BY_KEY[factionKey];
  if (!f?.trades || traderPresent(w)) return null;
  const entry = w.edgeTile(w.rng.int(4));
  if (entry === null) return null;
  const [x, y] = w.xy(entry);
  const used = new Set([...w.colonists.map((c) => c.name), ...w.visitors.map((v) => v.name)]);
  const pool = [...EXTRA_NAMES, ...GIVEN_NAMES].filter((n) => !used.has(n));
  const stock: ItemStack[] = [];
  for (const [def, max] of f.stock ?? []) {
    if (w.rng.next() < (STOCK_CHANCE[def] ?? (ITEM_BY_KEY[def].group === 'gear' ? 0.45 : 0.8))) {
      const n = max === 1 ? 1 : Math.ceil(max * (0.4 + w.rng.next() * 0.6));
      const q = ITEM_BY_KEY[def].group === 'gear' ? rollQuality(w.rng, 6) : 0;
      stock.push(q ? { def, count: n, q } : { def, count: n }); // 標準品質は q を持たない（ロード後と同じ形に）
    }
  }
  const v: Visitor = {
    id: w.nextId++, kind: 'trader', faction: f.key, name: pool.length ? w.rng.pick(pool) : '行商人',
    species: w.rng.pick(f.species), x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    state: 'arrive', leaveAt: w.tick + STAY_TICKS + TICKS_PER_DAY * 0.5, stock, silver: 300 + w.rng.int(300),
    traded: 0, gifted: 0, emote: null,
  };
  const magic = rollOutsiderMagic(w.rng);
  if (magic) v.magic = magic;
  w.visitors.push(v);
  w.notice(`🛒 ${f.name}の行商人${v.name}がやってきた！`);
  return v;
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
  v.stepTicks = TICKS_PER_TILE * (nx !== v.x && ny !== v.y ? Math.SQRT2 : 1) * w.cost(next);
  v.fromX = v.x;
  v.fromY = v.y;
  v.x = nx;
  v.y = ny;
  v.moveProgress = 0;
  return true;
}

export function tickVisitor(v: Visitor, w: World): void {
  if (v.emote && v.emote.until <= w.tick) v.emote = null;
  if (step(v, w)) return;
  if (v.state === 'arrive') {
    const [hx, hy] = w.home();
    if (Math.hypot(v.x - hx, v.y - hy) <= 4) {
      v.state = 'stay';
      v.leaveAt = Math.min(v.leaveAt, w.tick + STAY_TICKS);
      v.emote = { text: 'いらっしゃい！', until: w.tick + 300 };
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
    // たまに少しうろうろする（交渉役が来るときは待っている）
    if (!v.negotiator && w.rng.next() < 1 / 900) {
      const [hx, hy] = w.home();
      const x = hx + w.rng.int(7) - 3, y = hy + w.rng.int(7) - 3;
      if (w.inBounds(x, y) && w.walkable(w.idx(x, y))) {
        const p = w.path(w.idx(v.x, v.y), w.idx(x, y), false);
        if (p && p.length < 10) v.path = p;
      }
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

function leave(v: Visitor, w: World): void {
  if (v.state === 'leave') return;
  v.state = 'leave';
  v.path = [];
  v.negotiator = undefined;
  v.negotiating = false;
  const f = FACTION_BY_KEY[v.faction];
  const bonus = Math.min(6, Math.floor(v.traded / 150));
  if (bonus) w.addGoodwill(v.faction, bonus, '取引');
  w.onLog(`${f.name}の行商人${v.name}が帰っていった`);
}

// ---------- 取引 ----------
/** 交渉役（取引は住人が行商人のところへ行って行う） */
export function negotiatorOf(w: World, v: Visitor): Colonist | undefined {
  return v.negotiator ? w.colonists.find((c) => c.id === v.negotiator && !c.downed) : undefined;
}
/** 交渉役の社交Lvによる値段の補正（Lv5で±0、1Lvごとに1.5%） */
export function haggle(w: World, v: Visitor): number {
  const lv = negotiatorOf(w, v)?.skills.social.level ?? 0;
  return (lv - 5) * 0.015;
}

/** 1個あたりの値段。友好度が高いほど、交渉役の社交が高いほど、安く買えて高く売れる */
export function buyPrice(w: World, v: Visitor, def: string, q = 0): number {
  const g = w.goodwill(v.faction);
  return Math.max(1, Math.round(itemValue(def, q) * (1.5 - g * 0.003) * (1 - haggle(w, v)) * 10) / 10);
}
export function sellPrice(w: World, v: Visitor, def: string, q = 0): number {
  const g = w.goodwill(v.faction);
  const p = itemValue(def, q) * (0.6 + g * 0.002) * (1 + haggle(w, v));
  // 買値より高くは売れない（転売で稼げないように）
  const cap = itemValue(def, q) * (1.5 - g * 0.003) * (1 - haggle(w, v)) * 0.85;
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

/** 行商人から買う。代金は銀貨（マップ上のどこにあってもよい）。品物は行商人の足元に置かれる */
export function buy(w: World, v: Visitor, stockIdx: number, n: number): string | null {
  const s = v.stock[stockIdx];
  if (!s) return '品切れ';
  n = Math.min(n, s.count);
  const cost = Math.ceil(buyPrice(w, v, s.def, s.q) * n);
  if (silverAvailable(w) < cost) return '銀貨が足りません';
  w.removeFree('silver', cost, undefined, false);
  v.silver += cost;
  v.traded += cost;
  s.count -= n;
  if (s.count <= 0) v.stock.splice(stockIdx, 1);
  w.dropItem(v.x, v.y, s.def, n, s.q ?? 0);
  tradeXp(w, v, cost);
  w.onLog(`${itemName(s.def, s.q)}×${n} を銀貨${cost}で買った`);
  return null;
}

/** 行商人に売る（備蓄所にあるものだけ）。代金の銀貨は行商人の足元に置かれる */
export function sell(w: World, v: Visitor, def: string, q: number, n: number): string | null {
  if (def === 'silver') return '銀貨は売れません';
  const have = w.countFree((d) => d === def, true, q);
  n = Math.min(n, have);
  if (n <= 0) return '備蓄所にありません';
  const gain = Math.floor(sellPrice(w, v, def, q) * n);
  if (gain <= 0) return 'この数では値段がつきません（まとめて売ってください）';
  if (v.silver < gain) return '行商人の銀貨が足りません';
  w.removeFree(def, n, q, true);
  v.silver -= gain;
  v.traded += gain;
  if (gain > 0) w.dropItem(v.x, v.y, 'silver', gain);
  tradeXp(w, v, gain);
  const st = v.stock.find((x) => x.def === def && (x.q ?? 0) === q);
  if (st) st.count += n;
  else v.stock.push(q ? { def, count: n, q } : { def, count: n });
  w.onLog(`${itemName(def, q)}×${n} を銀貨${gain}で売った`);
  return null;
}

/** 贈り物（備蓄所から）。1回の滞在で友好度は最大 +15 まで */
export function gift(w: World, v: Visitor, def: string, q: number, n: number): string | null {
  const have = w.countFree((d) => d === def, true, q);
  n = Math.min(n, have);
  if (n <= 0) return '備蓄所にありません';
  if (v.gifted >= 15) return 'これ以上は受け取ってもらえません';
  const f = FACTION_BY_KEY[v.faction];
  const likes = f.key === 'tsukimi' && ITEM_BY_KEY[def].group === 'meal' ? 1.5 : 1;
  const gain = Math.min(15 - v.gifted, Math.round((itemValue(def, q) * n * likes) / 12));
  if (gain <= 0) return 'もう少し量が必要です';
  w.removeFree(def, n, q, true);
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
