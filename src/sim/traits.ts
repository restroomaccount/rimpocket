/**
 * 特性の生成と効果。定義は src/data/traits.ts。
 * - 生まれるときの特性は、シードと住人IDから作った専用の乱数で決める（ワールドの乱数を消費しない。古いセーブの補完も同じ）
 * - 気分への効果は activeThoughts の最後に applyTraitThoughts でまとめて足し引きする
 */
import { Rng } from '../core/rng';
import { BAD_THOUGHT_KEYS, TRAITS, TRAIT_BY_KEY, TRAIT_COUNT_ODDS, type TraitDef } from '../data/traits';
import { GEAR_BY_KEY } from '../data/gear';
import type { Colonist } from './types';

export function hasTrait(c: Pick<Colonist, 'traits'>, key: string): boolean {
  return !!c.traits?.includes(key);
}

function traitDefs(c: Pick<Colonist, 'traits'>): TraitDef[] {
  return (c.traits ?? []).map((k) => TRAIT_BY_KEY[k]).filter(Boolean);
}

function product(c: Pick<Colonist, 'traits'>, f: (d: TraitDef) => number | undefined): number {
  let m = 1;
  for (const d of traitDefs(c)) m *= f(d) ?? 1;
  return m;
}

/** 2つの特性が同時に持てないか（同じ系統・反対の特性） */
export function traitsClash(a: string, b: string): boolean {
  if (a === b) return true;
  const da = TRAIT_BY_KEY[a], db = TRAIT_BY_KEY[b];
  if (!da || !db) return false;
  if (da.group && da.group === db.group) return true;
  return !!(da.conflicts?.includes(b) || db.conflicts?.includes(a));
}

function hash(seed: number, id: number): number {
  let h = Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(id + 11, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return h >>> 0;
}

/** 特性の数（2〜6。3か4が多い） */
export function rollTraitCount(rng: Rng): number {
  let r = rng.next();
  for (const [n, p] of TRAIT_COUNT_ODDS) if ((r -= p) < 0) return n;
  return TRAIT_COUNT_ODDS[TRAIT_COUNT_ODDS.length - 1][0];
}

/** 特性を選ぶ（重み付き・同じ系統や反対の特性は避ける） */
export function rollTraitsWith(rng: Rng): string[] {
  const n = rollTraitCount(rng);
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const pool = TRAITS.filter((t) => !out.some((o) => traitsClash(o, t.key)));
    if (!pool.length) break;
    let r = rng.next() * pool.reduce((a, t) => a + t.weight, 0);
    let j = 0;
    while (j < pool.length - 1 && (r -= pool[j].weight) >= 0) j++;
    out.push(pool[j].key);
  }
  return out;
}

/** 住人の特性（シードとIDで決まる。ワールドの乱数は使わない） */
export function rollTraits(seed: number, id: number): string[] {
  return rollTraitsWith(new Rng(hash(seed, id)));
}

/** 特性を足す（同じ系統・反対の特性は外す）。数の上限はない */
export function addTrait(c: Colonist, key: string): void {
  if (!TRAIT_BY_KEY[key]) return;
  c.traits = [...(c.traits ?? []).filter((k) => !traitsClash(k, key)), key];
}
export function removeTrait(c: Colonist, key: string): void {
  c.traits = (c.traits ?? []).filter((k) => k !== key);
}

// ---------- 効果 ----------
export const traitWorkMult = (c: Colonist) => product(c, (d) => d.work);
export const traitMoveMult = (c: Colonist) => product(c, (d) => d.move);
export const traitLearnMult = (c: Colonist) => product(c, (d) => d.learn);
/** 体格の倍率（小柄 ×0.8・大柄 ×1.2） */
export const traitBuildMult = (c: { traits?: string[] }) => product({ traits: c.traits ?? [] }, (d) => d.build);
export const traitMagicMult = (c: Colonist) => product(c, (d) => d.magic);
export const traitBadThoughtMult = (c: Colonist) => product(c, (d) => d.badThoughts);
export const traitHungerMult = (c: Colonist) => (hasTrait(c, 'gourmand') ? 1.25 : 1);
export const traitRestMult = (c: Colonist) => (hasTrait(c, 'quickSleeper') ? 1.5 : 1);
export const traitDamageTakenMult = (c: Colonist) => (hasTrait(c, 'tough') ? 0.5 : 1);
/** 痛みでダウンするしきい値（ひ弱は低い） */
export const WIMP_DOWN_PAIN = 40;

/** a から見た b への特性による好感度（容姿・不快な声・男嫌い/女嫌い） */
export function traitOpinion(a: Colonist, b: Colonist): number {
  let v = 0;
  for (const d of traitDefs(b)) v += d.opinion ?? 0;
  if (hasTrait(a, 'misandrist') && b.gender === 'male') v -= 25;
  if (hasTrait(a, 'misogynist') && b.gender === 'female') v -= 25;
  return v;
}

/** 恋人になれるか（特性がなければ異性） */
export function romanceOk(a: Colonist, b: Colonist): boolean {
  const ok = (x: Colonist, y: Colonist) => {
    if (hasTrait(x, 'asexual')) return false;
    if (hasTrait(x, 'bisexual')) return true;
    if (hasTrait(x, 'gay')) return x.gender === y.gender;
    return x.gender !== y.gender;
  };
  return ok(a, b) && ok(b, a);
}

/** 食中毒のかかりやすさ */
export function traitPoisonMult(c: Colonist): number {
  if (hasTrait(c, 'superImmune')) return 0;
  return hasTrait(c, 'sickly') ? 2 : 1;
}

export interface MoodLine {
  key: string;
  label: string;
  mood: number;
}

/** 状況（時刻・住人の数）。UI から呼ぶときに無ければ時間・人数による思いは出さない */
export interface TraitCtx {
  hour?: number;
  pop?: number;
}

const ROOM_KEYS = new Set(['roomBedroom', 'roomBarracks', 'roomDining', 'roomRec', 'sleptOnGround', 'sleptOutside', 'ateStanding']);
const DEATH_KEYS = new Set(['colonistDied', 'lostFriend', 'lostPartner', 'sawCorpse', 'sawRottenCorpse', 'sawBones', 'ateHumanMeat']);
const CORPSE_KEYS = new Set(['sawCorpse', 'sawRottenCorpse', 'sawBones']);

/** 思いの一覧に特性の効果を反映する（消す・強める・特性そのものの思いを足す） */
export function applyTraitThoughts(c: Colonist, list: MoodLine[], ctx: TraitCtx = {}): MoodLine[] {
  if (!c.traits?.length) return list;
  const has = (k: string) => hasTrait(c, k);
  const bad = traitBadThoughtMult(c);
  const out: MoodLine[] = [];
  for (const t of list) {
    const k = t.key;
    if (has('psychopath') && DEATH_KEYS.has(k)) continue;
    if (has('bloodlust') && CORPSE_KEYS.has(k)) continue;
    if (has('ascetic') && (ROOM_KEYS.has(k) || (k === 'meal' && t.mood > 0))) continue;
    if (has('undergrounder') && (k === 'dark' || (k === 'space' && t.mood < 0))) continue;
    if (has('bodyPurist') && k === 'gotProsthetic') continue;
    let mood = t.mood;
    let label = t.label;
    if (has('masochist') && k === 'injured') (mood = Math.abs(mood) * 0.8), (label = `${label}（心地いい）`);
    if (has('bloodlust') && k === 'victory') mood *= 1.5;
    if (has('gourmand') && k === 'meal' && mood > 0) mood *= 1.5;
    if (has('animalLover') && k === 'petted') mood *= 2;
    if (has('bodyModder') && k === 'gotProsthetic') mood *= 2;
    if (BAD_THOUGHT_KEYS.has(k) && mood < 0) mood *= bad;
    out.push(mood === t.mood && label === t.label ? t : { ...t, mood, label });
  }
  const add = (key: string, label: string, mood: number) => out.push({ key: `trait:${key}`, label, mood });
  for (const d of traitDefs(c)) if (d.mood) add(d.key, d.name, d.mood);
  if (has('torturedArtist')) add('torturedArtist', '苦悩する芸術家', -0.08);
  if (has('brawler') && c.gear?.weapon && !isMelee(c)) add('brawler', '格闘家なのに飛び道具を持たされた', -0.1);
  const prost = Object.values(c.health?.lost ?? {}).filter((v) => v === 'prosthetic').length;
  if (has('bodyModder')) prost ? add('bodyModder', `体を改造している（${prost}）`, 0.04 * Math.min(3, prost)) : add('bodyModder', '体を改造したい', -0.03);
  if (has('bodyPurist') && prost) add('bodyPurist', `体が自然じゃない（${prost}）`, -0.06 * prost);
  if (has('cannibal') && !c.thoughts.some((t) => t.key === 'ateHumanMeatCannibal')) add('cannibal', '人肉が恋しい', -0.03);
  if (has('nightOwl') && ctx.hour !== undefined && !c.asleep) {
    const h = ctx.hour;
    if (h >= 23 || h < 6) add('nightOwl', '夜型：夜は調子がいい', 0.06);
    else if (h >= 10 && h < 18) add('nightOwl', '夜型：昼はつらい', -0.06);
  }
  if (has('loner') && ctx.pop !== undefined) {
    const p = ctx.pop;
    const m = p <= 1 ? 0.12 : p <= 3 ? 0.06 : p <= 6 ? 0 : p <= 9 ? -0.04 : -0.08;
    if (m) add('loner', m > 0 ? `一匹狼：静かでいい（${p}人）` : `一匹狼：人が多すぎる（${p}人）`, m);
  }
  return out;
}

/** 近接武器か（素手も近接） */
function isMelee(c: Colonist): boolean {
  const w = c.gear.weapon;
  return !w || (GEAR_BY_KEY[w.def]?.role ?? 'melee') === 'melee';
}
