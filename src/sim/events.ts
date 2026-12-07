import { rollOutsiderMagic } from './magic';
import { distortWeight } from './astro';
import { TICKS_PER_DAY } from '../core/time';
import { FACTIONS, FACTION_BY_KEY } from '../data/factions';
import { ITEM_BY_KEY } from '../data/items';
import { JOB_BOOKS } from '../data/jobs';
import { GIVEN_NAMES, SPECIES, SPECIES_BY_KEY } from '../data/species';
import { CROP_BY_KEY } from '../data/crops';
import { THING_BY_KEY } from '../data/things';
import { spawnStray } from './animals';
import { ANIMAL_BY_KEY } from '../data/animals';
import { addThought } from './colonist';
import { spawnTrader, traderPresent } from './visitors';
import type { World } from './world';
import { newColonist } from './world';
import { spawnRaid } from './enemies';
import { threatPoints } from './wealth';
import { raidCandidates } from '../data/enemies';

/** プレイヤーの判断を待つ出来事 */
export interface PendingChoice {
  id: number;
  kind: 'wanderer' | 'request';
  title: string;
  text: string;
  accept: string;
  decline: string;
  expiresAt: number;
  name?: string;
  species?: string;
  faction?: string;
  need?: number; // 頼まれた料理の数
  /** お礼にもらえるアイテム（頼みごと） */
  reward?: string;
}

export interface Weather {
  kind: 'cold' | 'heat';
  offset: number;
  until: number;
}

const EXTRA_NAMES = ['ノア', 'イヅナ', 'カエデ', 'シズク', 'ツバキ', 'ヒバリ', 'ミオ', 'レン', 'アオ', 'スズ', 'チャコ', 'ポポ'];

function season(w: World): number {
  return Math.floor((w.tick / TICKS_PER_DAY / 15) % 4); // 0春 1夏 2秋 3冬
}

function mealsStored(w: World): number {
  return w.countFree((d) => ITEM_BY_KEY[d].group === 'meal', true);
}

/**
 * 出来事の定義。cat で語り部（storyteller.ts）のどの流れから起きるかが決まる:
 * - threat: 脅威（襲撃など）。数日おきの「脅威の番」に重みで抽選
 * - misc: それ以外（恵み・ちょっとした困りごと）。1.5〜3.5日おきに重みで抽選
 */
export type EventCat = 'threat' | 'misc';
/**
 * mood: 良い出来事（good）・悪い出来事（bad）。ディストーション（占星術士）が効いている間は重みが変わる（astro.ts の distortWeight）。
 * どちらでもない出来事（頼みごと）と脅威は変わらない
 */
export type EventDef = { key: string; cat: EventCat; mood?: 'good' | 'bad'; weight: (w: World) => number; fire: (w: World) => boolean };

export const EVENTS: EventDef[] = [
  // ---- 脅威 ----
  { key: 'raid', cat: 'threat', weight: () => 1, fire: (w) => {
    // 規模は脅威ポイント（資産・住人数・適応）を ±15% ゆらしたもの。強い種類はポイントが大きいと来る。
    // 盗賊団は黒爪団と敵対しているときだけ来る
    const points = threatPoints(w).total * (0.85 + w.rng.next() * 0.3);
    const types = raidCandidates(points, w.goodwill('kurozume') < 0);
    return types.length > 0 && spawnRaid(w, w.rng.pick(types).key, undefined, points) > 0;
  } },
  // ---- その他 ----
  { key: 'wanderer', cat: 'misc', mood: 'good', weight: (w) => (w.colonists.length < 8 ? 2 : 0.3), fire: wanderer },
  { key: 'trader', cat: 'misc', mood: 'good', weight: (w) => (traderPresent(w) ? 0 : 2.5), fire: (w) => {
    const fs = FACTIONS.filter((f) => f.trades && w.goodwill(f.key) >= -25);
    return fs.length > 0 && !!spawnTrader(w, w.rng.pick(fs).key);
  } },
  { key: 'cargo', cat: 'misc', mood: 'good', weight: () => 1.5, fire: cargo },
  { key: 'meteor', cat: 'misc', mood: 'good', weight: () => 1, fire: meteor },
  { key: 'blight', cat: 'misc', mood: 'bad', weight: (w) => (cropCount(w) >= 6 ? 1 : 0), fire: blight },
  { key: 'weather', cat: 'misc', mood: 'bad', weight: (w) => (w.weather ? 0 : 1), fire: weatherEvent },
  { key: 'request', cat: 'misc', weight: (w) => (w.tick > 5 * TICKS_PER_DAY ? 1 : 0), fire: request },
  { key: 'allyGift', cat: 'misc', mood: 'good', weight: (w) => (FACTIONS.some((f) => w.goodwill(f.key) >= 60 && !f.raids) ? 1 : 0), fire: allyGift },
  { key: 'stray', cat: 'misc', mood: 'good', weight: (w) => (w.animals.filter((a) => !a.tame && !!ANIMAL_BY_KEY[a.def].produce).length < 2 ? 0.6 : 0), fire: (w) => {
    const a = spawnStray(w);
    if (a) w.notice(`🐾 はぐれた${ANIMAL_BY_KEY[a.def].name}が拠点に近づいてきた`);
    return !!a;
  } },
];

/** 判断待ちの期限切れ・寒波熱波の終わり（語り部が毎回呼ぶ） */
export function tickEventState(w: World): void {
  for (const p of w.pendingEvents) if (w.tick >= p.expiresAt) resolveChoice(w, p.id, false, true);
  if (w.weather && w.tick >= w.weather.until) {
    w.onLog(w.weather.kind === 'cold' ? '寒波が去った' : '熱波がおさまった');
    w.weather = null;
  }
}

/** 出来事をひとつ起こす。key を指定すればそれを、なければ cat の中から重みで抽選（起こせなければ引き直す） */
export function fireRandomEvent(w: World, key?: string, cat: EventCat = 'misc'): boolean {
  const wt = (e: EventDef) => (key ? 1 : e.weight(w) * distortWeight(w, e.mood));
  const list = key ? EVENTS.filter((e) => e.key === key) : EVENTS.filter((e) => e.cat === cat && wt(e) > 0);
  for (let tries = 0; tries < 4 && list.length; tries++) {
    const total = list.reduce((s, e) => s + wt(e), 0);
    let r = w.rng.next() * total;
    const ev = list.find((e) => (r -= wt(e)) < 0) ?? list[list.length - 1];
    if (ev.fire(w)) return true;
    list.splice(list.indexOf(ev), 1);
  }
  return false;
}

// ---------- 判断が必要な出来事 ----------
function wanderer(w: World): boolean {
  const used = new Set(w.colonists.map((c) => c.name));
  const pool = [...GIVEN_NAMES, ...EXTRA_NAMES].filter((n) => !used.has(n));
  if (!pool.length) return false;
  const name = w.rng.pick(pool);
  const sp = w.rng.pick(SPECIES).key;
  push(w, {
    kind: 'wanderer', title: '旅人がやってきた',
    text: `旅の${SPECIES_BY_KEY[sp].name}「${name}」が、ここで一緒に暮らしたいと言っている。`,
    accept: '迎え入れる', decline: '断る', name, species: sp,
  });
  return true;
}

/** 頼みごとのお礼が魔導士の書になる確率 */
export const REQUEST_BOOK_CHANCE = 0.25;

function request(w: World): boolean {
  const fs = FACTIONS.filter((f) => f.trades && w.goodwill(f.key) >= -25);
  if (!fs.length) return false;
  const f = w.rng.pick(fs);
  // ときどき、お礼にジョブの書（魔導士・癒術士・自然術士が同じ割合）をくれる（そのぶん頼む量が多い）。乱数は1回だけ使う
  const r = w.rng.next();
  const book = r < REQUEST_BOOK_CHANCE ? JOB_BOOKS[Math.min(JOB_BOOKS.length - 1, Math.floor((r / REQUEST_BOOK_CHANCE) * JOB_BOOKS.length))] : null;
  const bookName = book ? ITEM_BY_KEY[book].name : '';
  const need = book ? 10 + w.rng.int(6) : 4 + w.rng.int(4);
  push(w, {
    kind: 'request', title: `${f.name}からの頼みごと`,
    text: book
      ? `「冬越しの蓄えが足りません。料理を${need}食ほど分けてもらえませんか？ お礼に、里に伝わる『${bookName}』をお渡しします」（応じると友好度+12・${bookName}・備蓄所の料理を使います）`
      : `「不作で困っています。料理を${need}食ほど分けてもらえませんか？」（応じると友好度+12・備蓄所の料理を使います）`,
    accept: `料理を${need}食わたす`, decline: '断る（友好度-3）', faction: f.key, need, ...(book ? { reward: book } : {}),
  });
  return true;
}

function push(w: World, p: Omit<PendingChoice, 'id' | 'expiresAt'>): void {
  w.pendingEvents.push({ ...p, id: w.nextId++, expiresAt: w.tick + TICKS_PER_DAY });
  w.notice(`✉ ${p.title}（判断を待っています）`);
}

export function canAccept(w: World, p: PendingChoice): string | null {
  if (p.kind === 'request' && mealsStored(w) < (p.need ?? 0)) return `備蓄所の料理が足りません（${mealsStored(w)}/${p.need}）`;
  return null;
}

export function resolveChoice(w: World, id: number, accept: boolean, expired = false): void {
  const p = w.pendingEvents.find((e) => e.id === id);
  if (!p) return;
  if (accept && canAccept(w, p)) return;
  w.pendingEvents = w.pendingEvents.filter((e) => e !== p);
  if (p.kind === 'wanderer') {
    if (!accept) return w.onLog(expired ? `${p.name}は返事を待たずに去っていった` : `${p.name}の申し出を断った`);
    const entry = w.edgeTile(w.rng.int(4));
    const [x, y] = entry !== null ? w.xy(entry) : w.findWalkableNear(...w.home());
    const c = newColonist(w, p.name!, p.species!, x, y);
    c.gear.weapon = null;
    c.inv = [{ def: 'soup', count: 1 + (c.id % 2) }]; // 旅の食料 1〜2食
    const magic = rollOutsiderMagic(w.rng); // まれにジョブを持っている
    if (magic) c.magic = magic;
    w.colonists.push(c);
    addThought(c, w, 'joinedColony');
    for (const o of w.colonists) if (o !== c) addThought(o, w, 'newMember');
    w.notice(`🎉 ${p.name}が仲間になった！`);
    w.version++;
  } else if (p.kind === 'request') {
    const f = FACTION_BY_KEY[p.faction!];
    if (!accept) {
      w.addGoodwill(f.key, -3, expired ? '頼みに返事をしなかった' : '頼みを断った');
      return;
    }
    let left = p.need!;
    for (const meal of Object.values(ITEM_BY_KEY).filter((d) => d.group === 'meal')) {
      if (left <= 0) break;
      left -= w.removeFree(meal.key, left, undefined, true);
    }
    w.addGoodwill(f.key, 12, '料理を分けた');
    if (p.reward) {
      const [x, y] = w.findWalkableNear(...w.home());
      w.dropItem(x, y, p.reward, 1);
      w.notice(`🎁 お礼に「${ITEM_BY_KEY[p.reward].name}」をもらった！`);
    }
  }
}

// ---------- すぐ起きる出来事 ----------
function cargo(w: World): boolean {
  const [hx, hy] = w.home();
  const loot: [string, number][] = [['wood', 30], ['stone', 25], ['potato', 20], ['silver', 60], ['manastone', 8], ['wool', 12], ['herb', 15]];
  const picks = [w.rng.pick(loot), w.rng.pick(loot)];
  const [x, y] = w.findWalkableNear(hx + w.rng.int(11) - 5, hy + w.rng.int(11) - 5);
  for (const [def, n] of picks) w.dropItem(x, y, def, Math.ceil(n * (0.7 + w.rng.next() * 0.6)));
  w.notice(`🎁 近くで壊れた荷車を見つけた！（${picks.map(([d]) => ITEM_BY_KEY[d].name).join('・')}）`);
  return true;
}

function meteor(w: World): boolean {
  const [hx, hy] = w.home();
  const [x, y] = w.findWalkableNear(hx + w.rng.int(21) - 10, hy + w.rng.int(21) - 10);
  w.dropItem(x, y, 'manastone', 12 + w.rng.int(12));
  w.notice('☄ 魔石の流れ星が近くに落ちた！');
  return true;
}

function cropCount(w: World): number {
  let n = 0;
  for (const t of w.things.values()) if (THING_BY_KEY[t.def].crop && !t.bp) n++;
  return n;
}

function blight(w: World): boolean {
  let n = 0;
  for (const t of [...w.things.values()]) {
    const d = THING_BY_KEY[t.def];
    if (!d.crop || t.bp || !CROP_BY_KEY[d.crop] || CROP_BY_KEY[d.crop].wood) continue; // 植林した木は枯れない
    if (w.rng.next() < 0.35) {
      w.removeThing(t.id);
      n++;
    }
  }
  if (!n) return false;
  w.notice(`🥀 畑に枯れ病が出た…（${n}株が枯れた）`);
  w.version++;
  return true;
}

function weatherEvent(w: World): boolean {
  const s = season(w);
  const cold = s === 3 || (s !== 1 && w.rng.next() < 0.5);
  w.weather = { kind: cold ? 'cold' : 'heat', offset: cold ? -12 : 10, until: w.tick + (1.5 + w.rng.next()) * TICKS_PER_DAY };
  w.notice(cold ? '❄ 寒波がやってきた！ 数日のあいだ冷え込みます' : '☀ 熱波がやってきた！ 数日のあいだ暑くなります');
  return true;
}

function allyGift(w: World): boolean {
  const fs = FACTIONS.filter((f) => w.goodwill(f.key) >= 60 && !f.raids);
  if (!fs.length) return false;
  const f = w.rng.pick(fs);
  const [hx, hy] = w.home();
  const [x, y] = w.findWalkableNear(hx + 3, hy + 3);
  const gifts: [string, number][] = f.key === 'tsukimi' ? [['bread', 6], ['herb', 20]] : [['silver', 120], ['manastone', 10]];
  for (const [d, n] of gifts) w.dropItem(x, y, d, n);
  for (const c of w.colonists) addThought(c, w, 'gotGift');
  w.notice(`💝 ${f.name}から贈り物が届いた！`);
  return true;
}
