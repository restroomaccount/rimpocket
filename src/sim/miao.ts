/**
 * 種族職「招き猫人」（ミャオ）の魔法: 猫の手・手招き・福招き・千客万来。常に効く力は hasPerk（magic.ts）で読む。
 * - 猫の手は住人だけ（ユーザー決定）。自動は手が空いているとき、射程内で仕事をしている住人に
 * - 手招き・千客万来は行商人を呼ぶ（いるときは使えない）。千客万来は大きな商隊（仲間になりたい旅人は来ない。ユーザー決定）
 * - 福招き: World.fuku（セーブに入る）。良い出来事の重みと、住人が作る物・建てる物の品質
 */
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { FACTIONS } from '../data/factions';
import { catpawEffect, fukuEffect, senkyakuEffect } from '../data/spells';
import { addBuff, type Buffed } from './buffs';
import { dist, hasLOS } from './combat';
import { handsFree } from './colonist';
import { anyPawn, healPawn } from './healing';
import type { Health } from './health';
import { PERK } from '../data/jobs';
import { hasPerk } from './magic';
import { beginCast, cannotCast, profOf, type Mage } from './magic';
import type { Colonist } from './types';
import { spawnTrader, traderPresent } from './visitors';
import type { World } from './world';

/** 福招きの状態（World.fuku） */
export interface Fuku {
  until: number;
  p: number;
}

const isCol = (u: unknown): u is Colonist => !!u && typeof u === 'object' && 'needs' in u;

/** 猫の手の効果（applySpell から）。住人にしかかけられない */
export function applyCatpaw(u: Mage, w: World, p: number, t: { id?: number }): boolean {
  const f = anyPawn(w, t.id);
  if (!isCol(f)) return false;
  const e = catpawEffect(p);
  addBuff(f, 'catpaw', w.tick, Math.round(e.hours * TICKS_PER_HOUR), p);
  if (f !== (u as unknown)) w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'magic', until: w.tick + 12 });
  w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'spell', until: w.tick + 40, r: 0.6 });
  f.emote = { text: '🐾猫の手', until: w.tick + 90 };
  return true;
}
/** 猫の手: 作業速度の倍率 */
export function catpawWork(u: Buffed): number {
  const p = u.buffs?.find((b) => b.key === 'catpaw')?.power;
  return p === undefined ? 1 : 1 + catpawEffect(p).work;
}
/** 猫の手の自動使用: 射程内で見えている、仕事中でかかっていない住人に（近い順）。始めたら true */
export function tryAutoCatpaw(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m?.spells.catpaw?.auto || !('needs' in u) || cannotCast(u, w, 'catpaw')) return false;
  const range = catpawEffect(profOf(m, 'catpaw')).range;
  let best: Colonist | undefined, bd = Infinity;
  for (const c of w.colonists) {
    if (c.downed || c.asleep || handsFree(c) || c.buffs?.some((b) => b.key === 'catpaw')) continue;
    const d = dist(u, c);
    if (d > range || d >= bd || (c !== (u as unknown) && !hasLOS(w, u, c))) continue;
    (bd = d), (best = c);
  }
  return !!best && beginCast(u, w, 'catpaw', { id: best.id, x: best.x, y: best.y });
}

/** 招き猫人の魔法を使えない理由（使えるなら null） */
export function miaoProblem(u: Mage, w: World, key: string): string | null {
  if (key !== 'beckon' && key !== 'senkyaku') return null;
  if (!('needs' in u)) return '住人だけが使える';
  if (traderPresent(w)) return '行商人が来ている';
  if (!tradingFactions(w).length) return '取引してくれる勢力がない';
  return null;
}
function tradingFactions(w: World) {
  return FACTIONS.filter((f) => f.trades && w.goodwill(f.key) >= -25);
}

/** 自分にかける招き猫人の魔法（castSpell から） */
export function castMiaoSelf(u: Mage, w: World, key: string, p: number): void {
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 60, r: 1.2 });
  if (key === 'beckon' || key === 'senkyaku') {
    const fs = tradingFactions(w);
    if (!fs.length) return;
    const big = key === 'senkyaku' ? senkyakuEffect(p).mult : 1;
    if (spawnTrader(w, w.rng.pick(fs).key, big)) w.onLog(key === 'senkyaku' ? `🏮 ${u.name}の千客万来で、大きな商隊がやってくる！` : `👋 ${u.name}の手招きで、行商人がやってくる`);
  } else if (key === 'fukumaneki') {
    const e = fukuEffect(p);
    const old = fukuOn(w);
    w.fuku = { until: Math.max(old?.until ?? 0, w.tick + Math.round(e.days * TICKS_PER_DAY)), p: Math.max(old?.p ?? 0, p) };
    w.notice(`🎐 ${u.name}の福招き: しばらく良いことが起きやすい`);
  }
}

export function fukuOn(w: World): Fuku | undefined {
  return w.fuku && w.fuku.until > w.tick ? w.fuku : undefined;
}
/** 福招きの出来事の重み */
export function fukuWeight(w: World, mood: 'good' | 'bad' | undefined): number {
  const f = fukuOn(w);
  if (!f || !mood) return 1;
  const e = fukuEffect(f.p);
  return mood === 'good' ? e.good : e.bad;
}
/** 福招きの品質の上乗せ（スキルのレベル） */
export function fukuQuality(w: World): number {
  const f = fukuOn(w);
  return f ? fukuEffect(f.p).quality : 0;
}

/** 九つの命が使えるか（招き猫人 Lv40。60日に1回） */
export function nineLivesReady(c: Colonist, tick: number): boolean {
  return hasPerk(c.magic, 'nineLives') && (c.magic!.nineUntil ?? 0) <= tick;
}
/**
 * 九つの命: 死ぬはずだったのを一度だけまぬがれてダウンする。
 * before があれば（致命傷）そのけがを負う前に戻す。なければ（失血）傷口をふさいで血を少し戻す
 */
export function nineLivesSave(c: Colonist, w: World, before?: Health): boolean {
  if (!nineLivesReady(c, w.tick)) return false;
  c.magic!.nineUntil = w.tick + PERK.nineLives * TICKS_PER_DAY;
  if (before) c.health = before;
  healPawn(c, 0, Math.max(0, NINE_BLOOD - c.health.blood), 0.3);
  w.notice(`🐈 ${c.name}は九つの命のひとつを使って、死をまぬがれた！`);
  w.effects.push({ x1: c.x, y1: c.y, x2: c.x, y2: c.y, kind: 'heal', until: w.tick + 60 });
  if (!c.downed) w.downColonist(c);
  return true;
}
/** 九つの命で戻る血の量 */
const NINE_BLOOD = 0.35;
