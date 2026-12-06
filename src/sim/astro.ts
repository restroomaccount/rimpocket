/**
 * 占星術士の魔法（占い・ディストーション・スターレイ・ステラタレット・メテオ）。
 * - 占い: 状態効果 'fortune'（Buff.kind = 結果の key、power = 熟練度）。誰にでも。効果は data/spells の FORTUNES。
 *   作業（colonist.ts の workSpeed）・移動/与ダメ/運搬（enchant.ts の quickMove・powerMult・powerCarry）から読む。
 *   恋愛運・凶は「思い」（気分）、健康運はリジェネレートと同じ 'regen' も一緒にかける
 * - ディストーション: World.distortion（土台O）。出来事（events.ts）に良い/悪いの分類を持たせ、重みを変える。使うと次の脅威も延びる
 * - スターレイ: 視線の要らない、ごく狭い範囲の光線（敵だけ）
 * - ステラタレット: Thing 'starturret'（expireAt で消える・耐久あり。土台F）。近くの敵をレーザーで撃ち、襲撃者は近くのタレットを壊しに来る
 * - メテオ: 範囲の敵に大ダメージ（敵だけ）。範囲の物（建物・家具・床・木）はすべてつぶれ、岩山と鉱脈が降り積もる（土台N・Q）
 */
import {
  DAIKYO_SHARE, FORTUNES, FORTUNE_BY_KEY, TICKS_PER_SEC, distortionEffect, fortuneEffect, meteorEffect, starrayEffect, stellarEffect, type FortuneDef,
} from '../data/spells';
import { TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, type Buff, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, statsOf, type Unit } from './combat';
import { anyPawn } from './healing';
import { beginCast, cannotCast, profOf, type Mage } from './magic';
import { foesAll } from './necro';
import { spellHit, type SpellTarget } from './spellcast';
import { whisperMult } from './blast';
import { clearZoneTiles } from './zones';
import type { Enemy } from './enemies';
import type { Colonist, Thing } from './types';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o;
const inSquare = (o: { x: number; y: number }, x: number, y: number, r: number) => Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r;

// ---------------------------------------------------------------------------
// 占い
// ---------------------------------------------------------------------------
/** 効いている占いの結果と量（なければ undefined。切れたものは tickHealing が毎秒掃除する） */
export function fortuneOf(u: Buffed): { def: FortuneDef; v: number; buff: Buff } | undefined {
  const b = u.buffs?.find((x) => x.key === 'fortune');
  const def = b?.kind ? FORTUNE_BY_KEY[b.kind] : undefined;
  return b && def ? { def, v: def.value(b.power), buff: b } : undefined;
}
function fortuneVal(u: Buffed, ...keys: string[]): number {
  if (!u.buffs) return 0;
  const f = fortuneOf(u);
  return f && keys.includes(f.def.key) ? f.v : 0;
}
/** 作業速度の倍率（大吉・大凶） */
export const fortuneWork = (u: Buffed): number => 1 + fortuneVal(u, 'daikichi', 'daikyo');
/** 移動の倍率（吉） */
export const fortuneMove = (u: Buffed): number => 1 + fortuneVal(u, 'kichi');
/** 与ダメージの倍率（勝負運） */
export const fortuneDmg = (u: Buffed): number => 1 + fortuneVal(u, 'fight');
/** 運べる量の上乗せ kg（金運） */
export const fortuneCarry = (u: Buffed): number => fortuneVal(u, 'money');

/** 占いの結果を引く（悪い結果は熟練度で出にくくなる） */
export function rollFortune(w: World, p: number): FortuneDef {
  const bad = w.rng.next() < fortuneEffect(p).bad;
  if (bad) return FORTUNE_BY_KEY[w.rng.next() < DAIKYO_SHARE ? 'daikyo' : 'kyo'];
  return w.rng.pick(FORTUNES.filter((f) => f.good));
}

/** 占いの効果をかける（結果を指定できるのはテスト用） */
export function giveFortune(w: World, f: Buffed & { id: number; x: number; y: number; emote?: { text: string; until: number } | null }, p: number, def: FortuneDef): void {
  const e = fortuneEffect(p);
  const ticks = Math.round(e.hours * TICKS_PER_HOUR);
  f.buffs = (f.buffs ?? []).filter((b) => b.key !== 'fortune' && b.until > w.tick);
  f.buffs.push({ key: 'fortune', until: w.tick + ticks, power: p, kind: def.key });
  const v = def.value(p);
  const col = w.colonists.find((c) => c.id === f.id);
  if (col) {
    col.thoughts = col.thoughts.filter((t) => t.key !== 'fortune');
    if (def.key === 'love' || def.key === 'kyo') col.thoughts.push({ key: 'fortune', until: w.tick + ticks, label: `占い: ${def.name}`, mood: v });
    w.onLog(`🔮 ${col.name}の運勢は「${def.name}」（${def.text(v)}）`);
  }
  if (def.key === 'health') addBuff(f, 'regen', w.tick, ticks, v);
  f.emote = { text: `${def.icon}${def.name}${def.good ? '！' : '…'}`, until: w.tick + 150 };
  w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'star', until: w.tick + 50, r: def.good ? 0.7 : -0.7 });
}

// ---------------------------------------------------------------------------
// ディストーション（土台O: 出来事の良し悪し）
// ---------------------------------------------------------------------------
/** ディストーションの状態（World.distortion。セーブに入る） */
export interface Distortion {
  until: number;
  /** 使ったときの熟練度（強さ） */
  p: number;
}
/** 効いているディストーション（なければ undefined） */
export function distortionOn(w: World): Distortion | undefined {
  return w.distortion && w.distortion.until > w.tick ? w.distortion : undefined;
}
/** 出来事の重みの倍率（良い出来事↑・悪い出来事↓。どちらでもなければ 1） */
export function distortWeight(w: World, mood: 'good' | 'bad' | undefined): number {
  const d = distortionOn(w);
  if (!d || !mood) return 1;
  const e = distortionEffect(d.p);
  return mood === 'good' ? e.good : e.bad;
}
/** ディストーションを使う（住人側だけ。castSpell から） */
export function castDistortion(u: Mage, w: World, p: number): void {
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'distortion', until: w.tick + 90, r: 3 });
  if (!('needs' in u)) return;
  const e = distortionEffect(p);
  const old = distortionOn(w);
  w.distortion = { until: Math.max(old?.until ?? 0, w.tick + Math.round(e.days * TICKS_PER_DAY)), p: Math.max(old?.p ?? 0, p) };
  if (!w.activeRaid()) w.nextThreatAt += Math.round(e.delayHours * TICKS_PER_HOUR);
  w.onLog(`🌌 ${u.name}が星の巡りをゆがめた。しばらく良いことが起きやすい`);
}

// ---------------------------------------------------------------------------
// 狙う魔法
// ---------------------------------------------------------------------------
/** ステラタレットを置けない理由（置けるなら null） */
export function astroSpotProblem(w: World, key: string, x: number, y: number): string | null {
  if (key !== 'stellar') return null;
  const i = w.idx(x, y);
  if (!w.walkable(i) || w.mainAt(i)) return '置けない場所です';
  if ([...w.colonists, ...w.enemies, ...w.animals].some((o) => !(o as { gone?: boolean }).gone && o.x === x && o.y === y)) return '置けない場所です';
  return null;
}

/** 占星術士の狙う魔法（applySpell から）。使えなければ false */
export function applyAstroSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'fortune') {
    const f = anyPawn(w, t.id);
    if (!f) return false;
    giveFortune(w, f, p, rollFortune(w, p));
    return true;
  }
  if (key === 'starray') {
    const e = starrayEffect(p);
    for (const f of foesAll(w, u)) if (inSquare(f, t.x, t.y, e.radius)) hitFoe(w, u, f, e.dmg, 'burn');
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'starray', until: w.tick + 36, r: e.radius });
    return true;
  }
  if (key === 'stellar') {
    if (!isColonist(u) || astroSpotProblem(w, key, t.x, t.y)) return false;
    const e = stellarEffect(p);
    const th = w.addThing('starturret', t.x, t.y, { expireAt: w.tick + Math.round(e.secs * TICKS_PER_SEC), p, cool: w.tick + 30 });
    turretsOf(w).push(th.id);
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'star', until: w.tick + 50, r: 1 });
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
    return true;
  }
  if (key === 'meteor') return meteor(u, w, p, t);
  return false;
}

/** 敵1人にダメージ（動物なら hurtAnimal） */
function hitFoe(w: World, u: Unit, f: Unit | Animal, dmg: number, kind: 'burn' | 'bruise'): void {
  if (isAnimal(f)) {
    if (!f.gone) hurtAnimal(w, f, Math.max(1, Math.round(dmg * whisperMult(u) * (0.8 + w.rng.next() * 0.4))), u, kind);
    return;
  }
  if ((f as { gone?: boolean }).gone || !(isColonist(f) ? w.colonists.includes(f) : w.enemies.includes(f as Enemy))) return;
  spellHit(w, u, f as Unit, dmg, kind);
}

/** メテオ: 範囲の敵にダメージ → 物をつぶす → 岩山と鉱脈を降らせる */
function meteor(u: Unit, w: World, p: number, t: SpellTarget): boolean {
  const e = meteorEffect(p);
  const r = e.radius;
  for (const f of foesAll(w, u)) {
    if (!inSquare(f, t.x, t.y, r)) continue;
    const d = Math.max(Math.abs(f.x - t.x), Math.abs(f.y - t.y));
    const dmg = e.dmg * (1 - 0.4 * (d / Math.max(1, r)));
    // 体の部位に散らすため3回に分ける（打撲2・やけど1）
    for (let k = 0; k < 3; k++) hitFoe(w, u, f, dmg / 3, k < 2 ? 'bruise' : 'burn');
  }
  // 範囲の物（建物・家具・床・木・設計図）はすべてつぶれる
  let things = 0;
  for (const th of [...w.things.values()]) {
    if (!inSquare(th, t.x, t.y, r) || !w.things.has(th.id)) continue;
    w.removeThing(th.id);
    if (!th.bp) {
      w.dropCraftContents(th);
      if (th.buried) w.dropCorpse(th.x, th.y, th.buried.def, th.buried.name, 20);
      const cat = THING_BY_KEY[th.def].category;
      if (cat !== 'plant' && cat !== 'crop') things++;
    }
  }
  // 岩山と鉱脈が降り積もる（中心ほど多い）。人・動物・物のあるマスと水には積もらない
  const occupied = new Set<number>();
  for (const o of [...w.colonists, ...w.enemies, ...w.animals, ...w.visitors]) if (!(o as { gone?: boolean }).gone) occupied.add(w.idx(o.x, o.y));
  const rock = TERRAIN_BY_KEY.rock.id, iron = TERRAIN_BY_KEY.ironvein.id, mana = TERRAIN_BY_KEY.manavein.id;
  let rocks = 0, ores = 0;
  const changed: number[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = t.x + dx, y = t.y + dy;
      if (!w.inBounds(x, y) || x === 0 || y === 0 || x === w.width - 1 || y === w.height - 1) continue; // 端は通り道に残す
      const i = w.idx(x, y);
      const ter = TERRAINS[w.map.tiles[i]];
      if (!ter.passable || ter.key === 'shallow' || occupied.has(i) || w.items.has(i)) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (w.rng.next() >= e.rock * (1.3 - 0.6 * (d / Math.max(1, r)))) continue;
      const ore = w.rng.next() < e.ore;
      w.map.tiles[i] = ore ? (w.rng.next() < 2 / 3 ? iron : mana) : rock;
      w.rockHp.delete(i);
      w.designations.delete(i);
      if (w.snow[i]) w.setSnow(i, 0);
      if (w.fires.map.delete(i)) w.fires.version++;
      while (w.filth.has(i)) w.cleanFilth(i);
      changed.push(i);
      rocks++;
      if (ore) ores++;
    }
  }
  if (changed.length) clearZoneTiles(w, changed);
  w.structureVersion++;
  w.terrainVersion++;
  w.decorVersion++;
  w.version++;
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'meteor', until: w.tick + 100, r });
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 20 });
  w.onLog(`☄ メテオ！${things ? `建物・家具${things}個がつぶれ、` : ''}${rocks ? `岩山${rocks}マス${ores ? `（鉱脈${ores}）` : ''}が降り積もった` : '大地が揺れた'}`);
  return true;
}

// ---------------------------------------------------------------------------
// ステラタレット
// ---------------------------------------------------------------------------
/** 置かれているタレットの id（セーブには入れず、ときどき数え直す） */
const turretIds = new WeakMap<World, number[]>();
function turretsOf(w: World): number[] {
  let l = turretIds.get(w);
  if (!l) turretIds.set(w, (l = []));
  return l;
}
/** 今あるタレット */
export function turrets(w: World): Thing[] {
  const out: Thing[] = [];
  for (const id of turretsOf(w)) {
    const th = w.things.get(id);
    if (th && th.def === 'starturret') out.push(th);
  }
  return out;
}

/** タレットが撃つ（10tick ごと）。消えたタレットを数え直すのは1秒ごと */
export function tickTurrets(w: World): void {
  if (w.tick % 60 === 15) {
    const ids: number[] = [];
    for (const th of w.things.values()) if (th.def === 'starturret') ids.push(th.id);
    turretIds.set(w, ids);
  }
  if (w.tick % 10 !== 5) return;
  for (const th of turrets(w)) {
    if ((th.cool ?? 0) > w.tick) continue;
    const e = stellarEffect(th.p ?? 0);
    let best: Enemy | Animal | null = null, bd = Infinity;
    for (const f of w.enemies) {
      if (f.gone || f.carriedBy || f.state !== 'raid') continue;
      const d = dist(th, f);
      if (d <= e.reach && d < bd && hasLOS(w, th, f)) (best = f), (bd = d);
    }
    for (const a of w.animals) {
      if (a.gone || a.tame || !((a.angryUntil ?? 0) > w.tick)) continue;
      const d = dist(th, a);
      if (d <= e.reach && d < bd && hasLOS(w, th, a)) (best = a), (bd = d);
    }
    if (!best) continue;
    th.cool = w.tick + Math.round(e.shotSec * TICKS_PER_SEC);
    w.effects.push({ x1: th.x, y1: th.y - 0.4, x2: best.x, y2: best.y, kind: 'laser', until: w.tick + 14 });
    if (isAnimal(best)) hurtAnimal(w, best, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), undefined, 'burn');
    else {
      const armor = statsOf(best).armor * 0.5; // 魔法なので防具は半分だけ効く
      const dmg = Math.max(1, Math.round(e.dmg * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
      best.emote = { text: `-${dmg}`, until: w.tick + 40 };
      w.hurtEnemy(best, dmg, 'burn');
    }
  }
}

/** 襲撃者が先に壊しに行く、近くのタレット（maxD より近いもの） */
export function turretNear(w: World, e: { x: number; y: number }, maxD: number): Thing | undefined {
  let best: Thing | undefined, bd = maxD;
  for (const th of turrets(w)) {
    const d = dist(th, e);
    if (d < bd) (bd = d), (best = th);
  }
  return best;
}

// ---------------------------------------------------------------------------
// 自動使用
// ---------------------------------------------------------------------------
/** 戦闘中の自動使用（tryCombatSpell から）: ステラタレット（自分のそば）→ スターレイ（見えなくても）。始めたら true */
export function tryAstroInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  const near = dist(u, foe);
  if (m.spells.stellar?.auto && isColonist(u) && near <= 12 && !cannotCast(u, w, 'stellar') && !turrets(w).some((th) => dist(th, u) <= 4)) {
    const spot = turretSpot(w, u, foe);
    if (spot && beginCast(u, w, 'stellar', spot)) return true;
  }
  if (m.spells.starray?.auto && !cannotCast(u, w, 'starray')) {
    const e = starrayEffect(profOf(m, 'starray'));
    if (near <= e.range && beginCast(u, w, 'starray', { x: foe.x, y: foe.y })) return true;
  }
  return false;
}
/** タレットを置く場所: 自分のまわりの空いたマスで、敵に近く見通しのよいところ */
function turretSpot(w: World, u: Unit, foe: Unit): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bs = Infinity;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (!dx && !dy) continue;
      const x = u.x + dx, y = u.y + dy;
      if (!w.inBounds(x, y) || astroSpotProblem(w, 'stellar', x, y)) continue;
      const s = dist({ x, y }, foe) + (hasLOS(w, { x, y }, foe) ? 0 : 20) + (w.isDoor(w.idx(x, y)) ? 50 : 0);
      if (s < bs) (bs = s), (best = { x, y });
    }
  }
  return best;
}
/** 自動で使う占星術士の攻撃魔法の射程（スターレイ） */
export function astroAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m?.spells.starray?.auto) return 0;
  return starrayEffect(profOf(m, 'starray')).range;
}

/** 戦闘でないときの自動使用（tickMagic から。住人だけ）: ディストーション（効いていなければ）→ 占い（かかっていない住人に）。始めたら true */
export function tryAutoAstro(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m || !('needs' in u)) return false;
  if (m.spells.distortion?.auto && !distortionOn(w) && !cannotCast(u, w, 'distortion') && beginCast(u, w, 'distortion')) return true;
  if (m.spells.fortune?.auto && !cannotCast(u, w, 'fortune')) {
    const range = fortuneEffect(profOf(m, 'fortune')).range;
    const me = u as unknown as Colonist;
    const ok = (c: Colonist) => !c.downed && !c.buffs?.some((b) => b.key === 'fortune' && b.until > w.tick) && (c === me || (dist(me, c) <= range && hasLOS(w, me, c)));
    const pick = ok(me) ? me : w.colonists.filter(ok).sort((a, b) => dist(me, a) - dist(me, b))[0];
    if (pick && beginCast(u, w, 'fortune', { id: pick.id, x: pick.x, y: pick.y })) return true;
  }
  return false;
}
