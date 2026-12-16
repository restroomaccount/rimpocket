import { wakeNear } from './outsider';
import { hasPerk } from './magic';
import { PERK } from '../data/jobs';
import { fukuWeight } from './miao';
import { rollOutsiderMagic } from './magic';
import { distortWeight } from './astro';
import { TICKS_PER_DAY } from '../core/time';
import { FACTIONS, FACTION_BY_KEY } from '../data/factions';
import { ITEM_BY_KEY } from '../data/items';
import { JOB_BOOKS } from '../data/jobs';
import { GIVEN_NAMES, SPECIES, SPECIES_BY_KEY } from '../data/species';
import { CROP_BY_KEY } from '../data/crops';
import { THING_BY_KEY } from '../data/things';
import { TERRAINS, TERRAIN_BY_KEY, fallenOre } from '../data/terrain';
import { clearZoneTiles } from './zones';
import { hurtAnimal, spawnStray } from './animals';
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
  /** お礼にもらえるアイテム（頼みごと）と数（省略は1） */
  reward?: string;
  rewardCount?: number;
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

/** 全滅後の旅人の重み（ほかの出来事よりずっと来やすい） */
export const WANDERER_ALONE_WEIGHT = 30;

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
  // 仲間になりたい旅人は、住人がいなくなった（全滅した）ときだけ来る（ユーザー決定）
  { key: 'wanderer', cat: 'misc', mood: 'good', weight: (w) => (w.colonists.length === 0 ? WANDERER_ALONE_WEIGHT : 0), fire: wanderer },
  // 招き猫人（千客を招く）がいると来やすい
  { key: 'trader', cat: 'misc', mood: 'good', weight: (w) => (traderPresent(w) ? 0 : 2.5 * (w.colonists.some((c) => hasPerk(c.magic, 'traderCome')) ? PERK.traderCome : 1)), fire: (w) => {
    const fs = FACTIONS.filter((f) => f.trades && w.goodwill(f.key) >= -25);
    return fs.length > 0 && !!spawnTrader(w, w.rng.pick(fs).key);
  } },
  { key: 'cargo', cat: 'misc', mood: 'good', weight: () => 1.5, fire: cargo },
  { key: 'meteor', cat: 'misc', mood: 'good', weight: () => 1, fire: meteor },
  { key: 'meteorite', cat: 'misc', weight: (w) => (w.tick > 10 * TICKS_PER_DAY ? METEORITE_WEIGHT : 0), fire: meteorite },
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
  const wt = (e: EventDef) => (key ? 1 : e.weight(w) * distortWeight(w, e.mood) * fukuWeight(w, e.mood));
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
/** 頼みごとのお礼が珍しい布になる確率と数（ムーンシルク・エーテルクロス。どちらも作れない） */
export const REQUEST_CLOTH: [item: string, chance: number, count: number][] = [['moonsilk', 0.12, 25], ['aethercloth', 0.03, 8]];
/** 頼みごとのお礼が魔法の品（中級・上級の巻物・忘却の雫）になる確率（布の続きで決める） */
export const REQUEST_MAGIC: [item: string, chance: number, count: number][] = [['scroll_boost', 0.03, 1], ['scroll_bullet', 0.03, 1], ['scroll_blink', 0.03, 1], ['oblivion', 0.02, 1], ['scroll_hyper', 0.01, 1]];

function request(w: World): boolean {
  const fs = FACTIONS.filter((f) => f.trades && w.goodwill(f.key) >= -25);
  if (!fs.length) return false;
  const f = w.rng.pick(fs);
  // ときどき、お礼にジョブの書（魔導士・癒術士・自然術士が同じ割合）をくれる（そのぶん頼む量が多い）。乱数は1回だけ使う
  const r = w.rng.next();
  const book = r < REQUEST_BOOK_CHANCE ? JOB_BOOKS[Math.min(JOB_BOOKS.length - 1, Math.floor((r / REQUEST_BOOK_CHANCE) * JOB_BOOKS.length))] : null;
  // 本でなければ、ときどき珍しい布（同じ乱数の続きで決める）
  let cloth: (typeof REQUEST_CLOTH)[number] | undefined;
  if (!book) {
    let u = r - REQUEST_BOOK_CHANCE;
    for (const c of [...REQUEST_CLOTH, ...REQUEST_MAGIC]) {
      if (u < c[1]) {
        cloth = c;
        break;
      }
      u -= c[1];
    }
  }
  const bookName = book ? ITEM_BY_KEY[book].name : '';
  const need = book ? 10 + w.rng.int(6) : cloth ? 8 + w.rng.int(5) : 4 + w.rng.int(4);
  const clothName = cloth ? `${ITEM_BY_KEY[cloth[0]].name}${cloth[2] > 1 ? cloth[2] : ''}` : '';
  push(w, {
    kind: 'request', title: `${f.name}からの頼みごと`,
    text: book
      ? `「冬越しの蓄えが足りません。料理を${need}食ほど分けてもらえませんか？ お礼に、里に伝わる『${bookName}』をお渡しします」（応じると友好度+12・${bookName}・備蓄所の料理を使います）`
      : cloth
        ? `「長旅の食料が足りません。料理を${need}食ほど分けてもらえませんか？ お礼に、大切にしていた${clothName}をお渡しします」（応じると友好度+12・${clothName}・備蓄所の料理を使います）`
        : `「不作で困っています。料理を${need}食ほど分けてもらえませんか？」（応じると友好度+12・備蓄所の料理を使います）`,
    accept: `料理を${need}食わたす`, decline: '断る（友好度-3）', faction: f.key, need,
    ...(book ? { reward: book } : cloth ? { reward: cloth[0], rewardCount: cloth[2] } : {}),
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
    const magic = rollOutsiderMagic(w.rng, c.species); // まれに種族職に目覚めている（天職も）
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
      const n = p.rewardCount ?? 1;
      w.dropItem(x, y, p.reward, n);
      w.notice(`🎁 お礼に「${ITEM_BY_KEY[p.reward].name}」${n > 1 ? `×${n}` : ''}をもらった！`);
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

/** 隕石の重み（ほかの出来事は合わせて10前後・1.5〜3.5日おき → 年（60日）に1回くらい） */
export const METEORITE_WEIGHT = 0.45;
/** 隕石の爆発のダメージ（体の部位に散らすため3回に分ける。直撃は×1.5） */
export const METEORITE_DMG = 18;
/** 隕石に鉱脈が混じる確率 */
export const METEORITE_ORE_CHANCE = 0.25;

/** 隕石の形: 2×2〜3×3 の歪な塊（中心からのずれのマス） */
function meteoriteShape(w: World): [number, number][] {
  const big = w.rng.next() < 0.5;
  const cells: [number, number][] = [];
  if (big) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx && dy && w.rng.next() < 0.5) continue; // 角を欠く
      cells.push([dx, dy]);
    }
  } else {
    for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) cells.push([dx, dy]);
    // 1〜2マスはみ出す
    const bumps: [number, number][] = [[-1, 0], [-1, 1], [2, 0], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]];
    for (let k = 1 + w.rng.int(2); k > 0; k--) {
      const b = bumps.splice(w.rng.int(bumps.length), 1)[0];
      cells.push(b);
    }
  }
  return cells;
}

/**
 * 隕石: 建物のない場所に 2×2〜3×3 の歪な岩の塊が降る。まわり1マスまで爆発のダメージ（敵味方・動物）、
 * 塊のマスの物（木・作物）はつぶれて岩山に。ときどきスチールや魔石（まれに珍しい鉱石）の鉱脈が混じる
 */
export function meteorite(w: World, at?: [number, number]): boolean {
  const shape = meteoriteShape(w);
  const at2 = (i: number) => [w.mainAt(i), w.rugAt(i), w.floorAt(i)].filter((t): t is NonNullable<typeof t> => !!t);
  const built = (i: number) => {
    return at2(i).some((t) => {
      const c = THING_BY_KEY[t.def].category;
      return c !== 'plant' && c !== 'crop';
    });
  };
  const fits = (cx: number, cy: number) => {
    for (const [dx, dy] of shape) {
      const x = cx + dx, y = cy + dy;
      if (x < 2 || y < 2 || x >= w.width - 2 || y >= w.height - 2) return false;
      const i = w.idx(x, y);
      const ter = TERRAINS[w.map.tiles[i]];
      if (!ter.passable || ter.key === 'shallow' || w.items.has(i)) return false;
    }
    // 塊とまわり1マスに建物（壁・床・家具・設計図）がない
    for (const [dx, dy] of shape) for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) {
      const x = cx + dx + ex, y = cy + dy + ey;
      if (w.inBounds(x, y) && built(w.idx(x, y))) return false;
    }
    return true;
  };
  let spot: [number, number] | null = null;
  if (at) spot = fits(at[0], at[1]) ? at : null;
  else for (let k = 0; k < 80 && !spot; k++) {
    const x = 2 + w.rng.int(w.width - 4), y = 2 + w.rng.int(w.height - 4);
    if (fits(x, y)) spot = [x, y];
  }
  if (!spot) return false;
  const [cx, cy] = spot;
  const tiles = shape.map(([dx, dy]) => w.idx(cx + dx, cy + dy));
  const inBlob = new Set(tiles);
  const nearBlob = (x: number, y: number) => shape.some(([dx, dy]) => Math.abs(cx + dx - x) <= 1 && Math.abs(cy + dy - y) <= 1);
  wakeNear(w, cx, cy, 3);
  // 爆発のダメージ（打撲2・やけど1）
  const hits = (x: number, y: number) => (inBlob.has(w.idx(x, y)) ? 1.5 : 1);
  const part = (base: number) => Math.max(1, Math.round((base / 3) * (0.8 + w.rng.next() * 0.4)));
  let hurt = 0;
  for (const c of [...w.colonists]) {
    if (!nearBlob(c.x, c.y)) continue;
    hurt++;
    for (let k = 0; k < 3 && w.colonists.includes(c); k++) w.hurtColonist(c, part(METEORITE_DMG * hits(c.x, c.y)), k < 2 ? 'bruise' : 'burn');
  }
  for (const e of [...w.enemies]) {
    if (!nearBlob(e.x, e.y)) continue;
    for (let k = 0; k < 3 && w.enemies.includes(e); k++) w.hurtEnemy(e, part(METEORITE_DMG * hits(e.x, e.y)), k < 2 ? 'bruise' : 'burn');
  }
  for (const a of [...w.animals]) {
    if (a.gone || !nearBlob(a.x, a.y)) continue;
    for (let k = 0; k < 3 && !a.gone; k++) hurtAnimal(w, a, part(METEORITE_DMG * hits(a.x, a.y)), undefined, k < 2 ? 'bruise' : 'burn');
  }
  // 塊のマスの木・作物はつぶれる
  for (const i of tiles) for (const th of at2(i)) w.removeThing(th.id);
  // 岩山になる（ときどき1〜2マスが鉱脈）
  const rock = TERRAIN_BY_KEY.rock.id;
  let ores = 0;
  if (w.rng.next() < METEORITE_ORE_CHANCE) ores = 1 + w.rng.int(2);
  const oreKind = fallenOre(w.rng.next());
  const order = [...tiles];
  for (const i of tiles) {
    w.map.tiles[i] = rock;
    w.rockHp.delete(i);
    w.designations.delete(i);
    if (w.snow[i]) w.setSnow(i, 0);
    if (w.fires.map.delete(i)) w.fires.version++;
    while (w.filth.has(i)) w.cleanFilth(i);
  }
  for (let k = 0; k < ores && order.length; k++) w.map.tiles[order.splice(w.rng.int(order.length), 1)[0]] = oreKind;
  clearZoneTiles(w, tiles);
  w.structureVersion++;
  w.terrainVersion++;
  w.decorVersion++;
  w.version++;
  // 埋まった者は近くへはじき出す
  for (const u of [...w.colonists, ...w.enemies, ...w.animals, ...w.visitors]) {
    if (!inBlob.has(w.idx(u.x, u.y))) continue;
    const [nx, ny] = w.findWalkableNear(u.x, u.y);
    u.x = nx;
    u.y = ny;
    u.path = [];
  }
  w.effects.push({ x1: cx, y1: cy, x2: cx, y2: cy, kind: 'meteor', until: w.tick + 100, r: 1 });
  const ore = ores ? `（${TERRAINS[oreKind].name}まじり）` : '';
  w.notice(`☄ 隕石が落ちてきた！ 岩の塊${tiles.length}マス${ore}${hurt ? `・${hurt}人が巻き込まれた` : ''}`);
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
  // 月見の里はムーンシルク、ほかはときどきエーテルクロスも
  const gifts: [string, number][] = f.key === 'tsukimi' ? [['bread', 6], ['herb', 20], ['moonsilk', 12]] : [['silver', 120], ['manastone', 10], ['aethercloth', 3]];
  for (const [d, n] of gifts) w.dropItem(x, y, d, n);
  for (const c of w.colonists) addThought(c, w, 'gotGift');
  w.notice(`💝 ${f.name}から贈り物が届いた！`);
  return true;
}
