/**
 * マギウスと種族職「天魔の器」: マナの親和（体質）・使い魔・使役した魔物と、魔法 魔弾・隷属の刻印・魔炎・魔王の威光。
 * - マナの親和（体質。ユーザー決定）: コロニーに加わった日（Colonist.joinedAt）から60日ごとに1段階、Lv1〜5。
 *   1段階ごとに最大マナと回復+4%・作業速度+2%・受けるダメージ−2%（部位の耐久）。目覚める前から効く
 * - 使い魔（Animal.summon.familiar）: ずっと連れる。灯りになり、手が空けば運搬。倒されたらしばらく呼び直せない（ユーザー決定: 運搬と灯り）
 * - 使役した魔物（Animal.bound = 主の住人ID）: 弱った襲撃の魔物に刻印。家畜と同じく眠り、空腹になり、魔物の餌だけを食べる（ユーザー決定）。
 *   服従は下がらず、主の徴兵中は共に戦う。主が天魔の器でなくなると（死亡・ジョブをやめた）野生に戻って去る（ユーザー決定）
 */
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { ANIMAL_BY_KEY, MONSTER_BOUND, TRAIN_KEYS, TRAIN_MAX } from '../data/animals';
import { BOUND_BASE, PERK } from '../data/jobs';
import { TICKS_PER_SEC, demonboltEffect, demonfireEffect, enslaveEffect, familiarEffect, overlordEffect, summonEffect } from '../data/spells';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS, hpOf, isColonist, type Unit } from './combat';
import { goWild, hurtAnimal, initTame, type Animal } from './animals';
import { newHealth } from './health';
import { beginCast, cannotCast, hasPerk, profOf, type Mage } from './magic';
import { foesAll } from './necro';
import { foesOf, spellHit, type SpellTarget } from './spellcast';
import type { Colonist } from './types';
import type { Enemy } from './enemies';
import type { World } from './world';

export const MAJIN_SELF = ['familiar', 'overlord'];
export const MAJIN_TARGETED = ['demonbolt', 'enslave', 'demonfire'];
const MAJIN_SPELLS = [...MAJIN_SELF, ...MAJIN_TARGETED];

// ---------------------------------------------------------------------------
// マナの親和（体質）
// ---------------------------------------------------------------------------
/** 1段階に要る日数・段階の上限 */
export const AFFINITY_DAYS = 60;
export const AFFINITY_MAX = 5;
/** 1段階ごとの: 最大マナと回復の上がり・作業速度の上がり・受けるダメージの減り */
export const AFF_MANA = 0.04, AFF_WORK = 0.02, AFF_TAKEN = 0.02;

/** 加わった日を記録し、マナの親和の段階を更新する（住人の tick から。10秒ごと） */
export function tickAffinity(c: Colonist, w: World): void {
  c.joinedAt ??= w.tick;
  const lv = c.species === 'majin' ? Math.min(AFFINITY_MAX, 1 + Math.floor((w.tick - c.joinedAt) / (AFFINITY_DAYS * TICKS_PER_DAY))) : 0;
  if (lv) c.affinity = lv;
  else delete c.affinity;
  if (c.magic) {
    if (lv) c.magic.affinity = lv;
    else delete c.magic.affinity;
  }
}
/** 最大マナと回復の倍率（MagicState から） */
export function affinityMana(m: { affinity?: number } | undefined): number {
  return 1 + AFF_MANA * (m?.affinity ?? 0);
}
/** 作業速度の倍率 */
export function affinityWork(c: Colonist): number {
  return 1 + AFF_WORK * (c.affinity ?? 0);
}
/** 受けるダメージの倍率 */
export function affinityTaken(c: Colonist): number {
  return 1 - AFF_TAKEN * (c.affinity ?? 0);
}

// ---------------------------------------------------------------------------
// 使い魔・使役した魔物
// ---------------------------------------------------------------------------
/** 天魔の器の住人か */
function isMajinMage(w: World, id: number): Colonist | undefined {
  const c = w.colonists.find((o) => o.id === id);
  return c && c.magic?.jobs.includes('r_majin') ? c : undefined;
}
/** 住人の使い魔（いなければ undefined） */
export function familiarOf(w: World, cid: number): Animal | undefined {
  return w.animals.find((a) => !a.gone && a.summon?.familiar && a.summon.by === cid);
}
/** 使い魔がまだ主に仕えているか（tickSummon から） */
export function familiarKept(w: World, a: Animal): boolean {
  return !!isMajinMage(w, a.summon!.by);
}
/** 使い魔が倒された・消えた: しばらく呼び直せない */
export function familiarLost(w: World, a: Animal): void {
  const c = w.colonists.find((o) => o.id === a.summon!.by);
  const s = c?.magic?.spells.familiar;
  if (s) s.ready = Math.max(s.ready, w.tick + Math.round(familiarEffect(a.summon!.p).recallHours * TICKS_PER_HOUR));
}
/** 使い魔の灯り（lightAt・lightGrid から） */
export function familiarLights(w: World): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = [];
  for (const a of w.animals) if (!a.gone && a.summon?.familiar) out.push({ x: a.x, y: a.y, r: familiarEffect(a.summon.p).light });
  return out;
}

/** 住人が使役している魔物 */
export function boundOf(w: World, cid: number): Animal[] {
  return w.animals.filter((a) => !a.gone && a.bound === cid);
}
/** 使役できる魔物の数 */
export function boundLimit(m: Mage['magic']): number {
  return BOUND_BASE + (hasPerk(m, 'moreBound') ? PERK.moreBound : 0);
}
/** 使役した魔物の見張り（家畜の tick から、1秒ごと）。主がいなくなったら野生に戻って去る */
export function tickBound(w: World, a: Animal): void {
  if (a.bound === undefined || w.tick % 60 !== a.id % 60 || isMajinMage(w, a.bound)) return;
  const name = a.name;
  a.bound = undefined;
  goWild(w, a);
  a.leaveAt = w.tick; // すぐに去る
  w.notice(`⛓ 主を失った${name}の刻印が消え、野生に戻って去っていく…`);
}

/** 天魔の器の魔法を使えない理由（cannotCast から。使えるなら null） */
export function majinProblem(u: Mage, w: World, key: string): string | null {
  if (!MAJIN_SPELLS.includes(key)) return null;
  if ((key === 'familiar' || key === 'enslave') && !isColonist(u as Unit)) return '住人だけが使える';
  if (key === 'familiar' && familiarOf(w, u.id)) return 'もう使い魔を連れている';
  if (key === 'enslave' && boundOf(w, u.id).length >= boundLimit(u.magic)) return `使役できるのは${boundLimit(u.magic)}体まで`;
  return null;
}
/** 狙う相手の問題（targetProblem から） */
export function majinPawnProblem(w: World, u: Unit, key: string, f: Unit): string | null {
  if (key !== 'enslave') return null;
  const e = f as Enemy;
  if (!('state' in e) || e.state !== 'raid' || !MONSTER_BOUND[e.def]) return '刻印できるのは襲撃の魔物だけ';
  if (hpOf(e) > enslaveEffect(profOf(u.magic, 'enslave')).hp) return 'まだ弱っていない';
  return null;
}

/** 使い魔を呼ぶ */
function castFamiliar(u: Colonist, w: World, p: number): void {
  const d = ANIMAL_BY_KEY.familiar;
  const e = summonEffect('familiar', p);
  const a: Animal = {
    id: w.nextId++, def: 'familiar', name: d.name, x: u.x, y: u.y, fromX: u.x, fromY: u.y, moveProgress: 1, stepTicks: 1, path: [],
    tame: true, food: 1, produce: 0, idle: 30, leaveAt: Number.MAX_SAFE_INTEGER, exit: w.idx(u.x, u.y), heldBy: 0, tameWanted: false,
    health: newHealth(d.body, d.bodySize * e.size),
    summon: { by: u.id, until: Number.MAX_SAFE_INTEGER, p, at: w.tick, familiar: true },
  };
  w.animals.push(a);
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'summon', until: w.tick + 50, r: 0.6 });
  w.onLog(`🦇 ${u.name}が使い魔を呼んだ`);
  w.version++;
}

/** 隷属の刻印: 襲撃の魔物を使役した魔物（家畜）にする */
function enslave(u: Colonist, w: World, e: Enemy): Animal {
  const def = MONSTER_BOUND[e.def];
  const d = ANIMAL_BY_KEY[def];
  const a: Animal = {
    id: w.nextId++, def, name: d.name, x: e.x, y: e.y, fromX: e.x, fromY: e.y, moveProgress: 1, stepTicks: 1, path: [],
    tame: true, food: Math.max(0.5, e.food ?? 0.7), produce: 0, idle: 60, leaveAt: Number.MAX_SAFE_INTEGER, exit: w.idx(e.x, e.y), heldBy: 0, tameWanted: false,
    health: { injuries: e.health.injuries.map((i) => ({ ...i })), blood: e.health.blood, lost: { ...e.health.lost }, ...(e.health.size ? { size: e.health.size } : {}) },
    master: u.id, bound: u.id, zone: 'none',
  };
  initTame(a);
  a.train!.obedience = TRAIN_MAX;
  a.train!.combat = TRAIN_MAX;
  a.trainOn = Object.fromEntries(TRAIN_KEYS.map((k) => [k, false])) as Animal['trainOn'];
  e.gone = true;
  e.bedId = 0;
  delete e.inv;
  w.animals.push(a);
  w.effects.push({ x1: a.x, y1: a.y, x2: a.x, y2: a.y, kind: 'demon', until: w.tick + 50, r: 1 });
  a.emote = { text: '⛓', until: w.tick + 120 };
  w.onLog(`⛓ ${u.name}が${d.name}に隷属の刻印を刻んだ。${d.name}はこれから仕える`);
  w.version++;
  return a;
}

/** 魔王の威光の倍率（与ダメ・受けるダメージ・移動）。かかっていなければ1 */
export function overlordDmg(u: Buffed): number {
  const p = u.buffs?.find((b) => b.key === 'overlord')?.power;
  return p === undefined ? 1 : overlordEffect(p).dmg;
}
export function overlordTaken(u: Buffed): number {
  const p = u.buffs?.find((b) => b.key === 'overlord')?.power;
  return p === undefined ? 1 : overlordEffect(p).taken;
}
export function overlordMove(u: Buffed): number {
  const p = u.buffs?.find((b) => b.key === 'overlord')?.power;
  return p === undefined ? 1 : overlordEffect(p).move;
}
/** 攻撃の魔法の威力（spellHit から）: 天魔の器の威力+と魔王の威光 */
export function majinSpellMult(u: Unit): number {
  return (hasPerk(u.magic, 'spellUp') ? PERK.spellUp : 1) * overlordDmg(u as Buffed);
}

/** 自分にかける天魔の器の魔法（castSpell から） */
export function castMajinSelf(u: Mage, w: World, key: string, p: number): void {
  if (key === 'familiar' && isColonist(u as Unit)) castFamiliar(u as Colonist, w, p);
  else if (key === 'overlord') {
    const ticks = Math.round(overlordEffect(p).secs * TICKS_PER_SEC);
    const who: Buffed[] = [u as Buffed, ...boundOf(w, u.id)];
    const f = familiarOf(w, u.id);
    if (f) who.push(f);
    for (const o of who) addBuff(o, 'overlord', w.tick, ticks, p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'demon', until: w.tick + 60, r: 2.5 });
    if (isColonist(u as Unit)) w.onLog(`👑 ${u.name}の魔王の威光！`);
  }
}

/** 狙う天魔の器の魔法（applySpell から） */
export function applyMajinSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'demonbolt' || key === 'enslave') {
    const f = foesOf(w, u).find((o) => o.id === t.id);
    if (!f) return false;
    if (key === 'enslave') {
      if (!isColonist(u) || majinPawnProblem(w, u, key, f)) return false;
      w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'demon', until: w.tick + 20 });
      enslave(u, w, f as Enemy);
      return true;
    }
    w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'demon', until: w.tick + 16 });
    spellHit(w, u, f, demonboltEffect(p).dmg, 'bruise');
    return true;
  }
  if (key === 'demonfire') {
    const e = demonfireEffect(p);
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'demonfire', until: w.tick + 45, r: e.radius });
    for (const f of foesAll(w, u)) {
      if ((f as { gone?: boolean }).gone || Math.abs(f.x - t.x) > e.radius || Math.abs(f.y - t.y) > e.radius) continue;
      if ('state' in f || 'needs' in f) spellHit(w, u, f as Unit, e.dmg, 'burn');
      else hurtAnimal(w, f as Animal, Math.max(1, Math.round(e.dmg * majinSpellMult(u) * (0.8 + w.rng.next() * 0.4))), u, 'burn');
    }
    return true;
  }
  return false;
}

/** 戦闘で使う近さ */
const NEAR = 10;
/** 天魔の器の自動の魔法の、いちばん長い射程 */
export function majinAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m) return 0;
  let r = m.spells.overlord?.auto ? NEAR : 0;
  if (m.spells.demonbolt?.auto) r = Math.max(r, demonboltEffect(profOf(m, 'demonbolt')).range);
  if (m.spells.demonfire?.auto) r = Math.max(r, demonfireEffect(profOf(m, 'demonfire')).range);
  return r;
}
/** 戦闘中の自動使用（tryCombatSpell から）。始めたら true */
export function tryMajinInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!MAJIN_SPELLS.some((k) => m.spells[k])) return false;
  const ready = (k: string) => !!m.spells[k]?.auto && !cannotCast(u, w, k);
  const d = dist(u, foe);
  if (d <= NEAR && ready('overlord') && !buffOf(u, 'overlord', w.tick) && beginCast(u, w, 'overlord')) return true;
  if (!hasLOS(w, u, foe)) return false;
  if (ready('demonfire')) {
    const e = demonfireEffect(profOf(m, 'demonfire'));
    const n = foesOf(w, u).filter((f) => !(f as { gone?: boolean }).gone && Math.abs(f.x - foe.x) <= e.radius && Math.abs(f.y - foe.y) <= e.radius).length;
    if (d <= e.range && n >= 2 && beginCast(u, w, 'demonfire', { x: foe.x, y: foe.y })) return true;
  }
  if (ready('demonbolt') && d <= demonboltEffect(profOf(m, 'demonbolt')).range && beginCast(u, w, 'demonbolt', { id: foe.id, x: foe.x, y: foe.y })) return true;
  return false;
}
