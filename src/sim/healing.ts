import { inForest } from './elf';
/**
 * 癒術士の魔法の中身（ヒール・メディファイ・ヒーリングサークル・リジェネレート）と、ヒールの自動使用。
 * - ヒール・メディファイ・リジェネレートは誰にでもかけられる（住人・敵・動物）
 * - ヒーリングサークルは置いた側の味方だけ治す（住人側: 住人・家畜・捕虜 / 襲撃者側: 襲撃者）
 * - 狙う相手は id で探す（anyPawn）。効果の入口は spellcast.ts の applySpell
 */
import { TICKS_PER_HOUR } from '../core/time';
import { SPELL_BY_KEY, TICKS_PER_SEC, circleEffect, healEffect, medifyEffect, regenEffect } from '../data/spells';
import type { Animal } from './animals';
import { addBuff, pruneBuffs } from './buffs';
import { dist, hasLOS } from './combat';
import { isRaider, type Enemy } from './enemies';
import { WOUNDS, bleedRate, pain, syncHp, untended, type Health } from './health';
import { beginCast, cannotCast, profOf, type Mage } from './magic';
import type { Colonist } from './types';
import type { World } from './world';

/** 回復魔法をかけられる相手 */
export type HealPawn = Colonist | Enemy | Animal;

/** 置いた回復の輪（セーブに入る） */
export interface HealZone {
  x: number;
  y: number;
  /** 半径（マス。正方形の範囲） */
  r: number;
  /** 消える tick */
  until: number;
  /** 1秒に治す量 */
  perSec: number;
  /** 治す側（colony = 住人・家畜・捕虜 / raid = 襲撃者） */
  side: 'colony' | 'raid';
  /** 森の癒し（大地の智慧）: 森の中の相手への倍率 */
  forest?: number;
}

const isCol = (u: HealPawn): u is Colonist => 'needs' in u;
const isEnemyP = (u: HealPawn): u is Enemy => 'state' in u && 'group' in u;

/** id から相手を探す（住人・敵・動物。いなくなった者は除く） */
export function anyPawn(w: World, id: number | undefined): HealPawn | undefined {
  if (id === undefined) return undefined;
  return w.colonists.find((c) => c.id === id) ?? w.enemies.find((e) => e.id === id && !e.gone) ?? w.animals.find((a) => a.id === id && !a.gone);
}

/** 魔法を使う側が住人側か（住人と、住人側の誰か） */
function colonySide(u: Mage): boolean {
  return 'needs' in u;
}

/** 回復が要るか（傷か血の不足） */
export function hurt(h: Health): boolean {
  return h.injuries.length > 0 || h.blood < 1;
}

/** その相手に、その魔法をかけられない理由（かけられるなら null） */
export function allyProblem(w: World, key: string, t: HealPawn): string | null {
  if ((key === 'heal' || key === 'firstaid') && !hurt(t.health)) return 'けががありません';
  if (key === 'medify' && !(isCol(t) && t.poisonUntil && t.poisonUntil > w.tick)) return '病気ではありません';
  if (key === 'catpaw' && !isCol(t)) return '住人だけにかけられる';
  return null;
}

/**
 * 傷を治す: amount ぶんを重い傷（痛みの大きいもの）から減らし、残った傷口は手当て済み（質 tq）にして出血を止める。
 * 血も blood ぶん戻す。失った部位は戻らない
 */
export function healPawn(t: HealPawn, amount: number, blood: number, tq: number): void {
  const h = t.health;
  let left = amount;
  const order = [...h.injuries].sort((a, b) => b.dmg * WOUNDS[b.kind].pain - a.dmg * WOUNDS[a.kind].pain);
  for (const i of order) {
    if (left <= 0) break;
    const d = Math.min(left, i.dmg);
    i.dmg -= d;
    left -= d;
  }
  h.injuries = h.injuries.filter((i) => i.dmg > 0.05);
  for (const i of h.injuries) if (i.tq === undefined) i.tq = tq;
  h.blood = Math.min(1, h.blood + blood);
  if (isCol(t)) {
    t.tended = !untended(h);
    syncHp(t);
  } else if (isEnemyP(t)) t.tended = !untended(h);
}

/** 癒術士の魔法の効果（applySpell から）。かけられなければ false */
export function applyHealSpell(u: Mage, w: World, key: string, p: number, t: { id?: number; x: number; y: number }): boolean {
  const fx = (kind: 'heal' | 'magic', x1: number, y1: number, x2: number, y2: number, ticks: number, r?: number) =>
    w.effects.push({ x1, y1, x2, y2, kind, until: w.tick + ticks, r });
  if (key === 'healcircle') {
    const e = circleEffect(p);
    w.healZones.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + e.secs * TICKS_PER_SEC, perSec: e.perSec, side: colonySide(u) ? 'colony' : 'raid' });
    fx('magic', u.x, u.y, t.x, t.y, 12);
    fx('heal', t.x, t.y, t.x, t.y, 50, e.radius);
    return true;
  }
  const f = anyPawn(w, t.id);
  if (!f || allyProblem(w, key, f)) return false;
  if (f !== (u as unknown)) fx('magic', u.x, u.y, f.x, f.y, 12);
  fx('heal', f.x, f.y, f.x, f.y, 40, 0.6);
  if (key === 'heal') {
    const e = healEffect(p);
    healPawn(f, e.amount, e.blood, 0.3 + 0.04 * p);
    f.emote = { text: `💚+${Math.round(e.amount)}`, until: w.tick + 60 };
  } else if (key === 'medify') {
    const c = f as Colonist;
    const e = medifyEffect(p);
    const rest = c.poisonUntil! - w.tick;
    if (e.cure >= 1 || rest * (1 - e.cure) < TICKS_PER_HOUR / 4) {
      delete c.poisonUntil;
      w.onLog(`💊 ${c.name}の食中毒が魔法で治った`);
    } else c.poisonUntil = w.tick + Math.round(rest * (1 - e.cure));
    c.emote = { text: '💊すっきり', until: w.tick + 90 };
  } else if (key === 'regen') {
    const e = regenEffect(p);
    addBuff(f, 'regen', w.tick, Math.round(e.hours * TICKS_PER_HOUR), e.mult);
    f.emote = { text: '🌿リジェネ', until: w.tick + 90 };
    if (u !== (f as unknown) && 'needs' in u) w.onLog(`🌿 ${u.name}が${f.name}にリジェネレートをかけた`);
  } else return false;
  return true;
}

/** その輪で治る相手か */
function zoneAlly(z: HealZone, u: HealPawn): boolean {
  if (isCol(u)) return z.side === 'colony';
  if (isEnemyP(u)) return z.side === 'colony' ? u.state === 'prisoner' : u.state !== 'prisoner' && isRaider(u);
  return z.side === 'colony' && (u as Animal).tame;
}

/** 回復の輪と状態効果の掃除（60tick = 1秒ごと） */
export function tickHealing(w: World): void {
  if (w.healZones.length) {
    w.healZones = w.healZones.filter((z) => z.until > w.tick);
    for (const z of w.healZones) {
      const inside = (u: HealPawn) => Math.abs(u.x - z.x) <= z.r && Math.abs(u.y - z.y) <= z.r && hurt(u.health) && zoneAlly(z, u);
      for (const u of [...w.colonists, ...w.enemies, ...w.animals] as HealPawn[]) {
        if ((u as { gone?: boolean }).gone || !inside(u)) continue;
        healPawn(u, z.perSec * (z.forest && inForest(w, u.x, u.y) ? z.forest : 1), 0.01, 0.2);
      }
    }
  }
  for (const u of [...w.colonists, ...w.enemies, ...w.animals] as HealPawn[]) pruneBuffs(u, w.tick);
}

/** 自動のヒールを使う相手か（ダウン・出血中・重いけが） */
function needsHeal(u: HealPawn): boolean {
  const h = u.health;
  return !!(u as { downed?: boolean }).downed || (isEnemyP(u) && u.state === 'downed') || bleedRate(h) > 0 || pain(h) / (h.size ?? 1) >= 25 || h.blood < 0.7;
}
/** 急ぎの順（ダウン → 出血 → 痛み） */
function urgency(u: HealPawn): number {
  const h = u.health;
  const down = !!(u as { downed?: boolean }).downed || (isEnemyP(u) && u.state === 'downed');
  return (down ? 1000 : 0) + bleedRate(h) * 100 + pain(h);
}

/**
 * ヒールの自動使用（自動がオンのとき）: 射程内で見えている、手当てが要る味方に詠唱を始める。始めたら true。
 * 住人側は住人と家畜、襲撃者側は戦っている襲撃者
 */
export function tryAutoHeal(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m?.spells.heal?.auto || cannotCast(u, w, 'heal')) return false;
  const range = healEffect(profOf(m, 'heal')).range;
  const cands: HealPawn[] = colonySide(u)
    ? [...w.colonists, ...w.animals.filter((a) => a.tame && !a.gone)]
    : w.enemies.filter((e) => !e.gone && e.state === 'raid');
  let best: HealPawn | undefined, bu = 0;
  for (const c of cands) {
    if (!needsHeal(c) || dist(u, c) > range || (c !== (u as unknown) && !hasLOS(w, u, c))) continue;
    const g = urgency(c);
    if (g > bu) (bu = g), (best = c);
  }
  if (!best) return false;
  return beginCast(u, w, 'heal', { id: best.id, x: best.x, y: best.y });
}

/** 魔法がヒール系（相手を ally で選ぶ）か */
export function isAllySpell(key: string): boolean {
  return SPELL_BY_KEY[key]?.target === 'ally';
}
