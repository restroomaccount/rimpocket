/**
 * 種族職「齧歯奉公」（ラットル）: 常に効く力と、魔法 蓄え・総出・巣作り・千の手。
 * - 蓄え: 範囲の床に数日、食べ物が腐りにくい（World.hoards。セーブに入る）。1人がかけられる数に上限（ユーザー決定: 範囲の床に数日）
 * - 総出: まわりの住人の作業速度。ラットルは大きく、ほかの種族は少し（ユーザー決定）
 * - 巣作り: まわりの住人に建設の速さのバフ（ユーザー決定: 人にかける）
 * - 千の手: 1日、住人全員の作業速度と運べる量（ユーザー決定: 1日・1週間に1回）
 * 統計の関数は tick を持たないので、バフは buffs の一覧をそのまま読む（切れたものは毎秒消える）
 */
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { PERK } from '../data/jobs';
import type { SkillKey } from '../data/work';
import { THING_BY_KEY } from '../data/things';
import { allhandsEffect, hoardEffect, nestEffect, thousandEffect } from '../data/spells';
import { addBuff, type Buffed } from './buffs';
import { hasPerk, perkMult, type Mage } from './magic';
import type { Colonist } from './types';
import type { World } from './world';

/** 蓄え（World.hoards） */
export interface Hoard {
  x: number;
  y: number;
  /** 範囲（半径マス。正方形） */
  r: number;
  until: number;
  /** 腐る速さの倍率 */
  spoil: number;
  owner: number;
}

export const NEZUMI_SELF = ['allhands', 'nest', 'thousand'];

const power = (u: Buffed, key: string) => u.buffs?.find((b) => b.key === key)?.power;

/** 作業速度の倍率（workSpeed から）: 製作・採掘と伐採・掃除の常に効く力と、総出・巣作り・千の手 */
export function nezumiWork(c: Colonist, skill: SkillKey | null): number {
  let k = 1;
  if (skill === 'crafting') k *= perkMult(c.magic, 'craftFast');
  const kind = c.job?.kind;
  if (kind === 'mine' || kind === 'cut') k *= perkMult(c.magic, 'gnaw');
  if (kind === 'clean') k *= perkMult(c.magic, 'tidy');
  if (!c.buffs) return k;
  const a = power(c, 'allhands');
  if (a !== undefined) {
    const e = allhandsEffect(a);
    k *= 1 + (c.species === 'nezumi' ? e.rat : e.other);
  }
  const n = power(c, 'nest');
  if (n !== undefined && skill === 'construction') k *= 1 + nestEffect(n).build;
  const t = power(c, 'thousand');
  if (t !== undefined) k *= 1 + thousandEffect(t).work;
  return k;
}

/** 物を持って歩く速さの倍率 */
export function haulMove(c: Colonist): number {
  return c.carry ? perkMult(c.magic, 'haulFast') : 1;
}

/** 運べる量の倍率（千の手） */
export function thousandCarry(c: Colonist): number {
  const t = power(c, 'thousand');
  return t === undefined ? 1 : thousandEffect(t).carry;
}

/** ゴシックの職人: 芸術品（芸術スキルで作る物）と飾りの家具（美しさのある建物）の品質の上乗せ */
export function gothicQuality(c: Colonist, art: boolean, thingDef?: string): number {
  if (!hasPerk(c.magic, 'gothic')) return 0;
  const decor = !!thingDef && (THING_BY_KEY[thingDef]?.beauty ?? 0) > 0;
  return art || decor ? PERK.gothic : 0;
}

/** 蓄えのマスの腐る速さの倍率（かかっていなければ1） */
export function hoardSpoil(w: World, x: number, y: number): number {
  let k = 1;
  for (const h of w.hoards) if (h.until > w.tick && Math.abs(x - h.x) <= h.r && Math.abs(y - h.y) <= h.r) k = Math.min(k, h.spoil);
  return k;
}

/** 蓄え（applySpell から） */
export function applyHoard(u: Mage, w: World, p: number, t: { x: number; y: number }): boolean {
  const e = hoardEffect(p);
  w.hoards.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.days * TICKS_PER_DAY), spoil: e.spoil, owner: u.id });
  const mine = w.hoards.filter((h) => h.owner === u.id);
  for (let k = 0; k < mine.length - e.max; k++) w.hoards.splice(w.hoards.indexOf(mine[k]), 1); // 古いものから消える
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 14 });
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'spell', until: w.tick + 50, r: e.radius });
  return true;
}

/** 切れた蓄えを消す（毎秒） */
export function pruneHoards(w: World): void {
  if (w.hoards.length && w.hoards.some((h) => h.until <= w.tick)) w.hoards = w.hoards.filter((h) => h.until > w.tick);
}

/** 自分にかける齧歯奉公の魔法（castSpell から） */
export function castNezumiSelf(u: Mage, w: World, key: string, p: number): void {
  if (key === 'allhands' || key === 'nest') {
    const e = key === 'allhands' ? allhandsEffect(p) : nestEffect(p);
    const ticks = Math.round(e.hours * TICKS_PER_HOUR);
    for (const c of w.colonists) {
      if (c.downed || Math.hypot(c.x - u.x, c.y - u.y) > e.radius) continue;
      addBuff(c, key, w.tick, ticks, p);
      c.emote = { text: key === 'allhands' ? '📣総出' : '🪺巣作り', until: w.tick + 90 };
    }
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 60, r: e.radius });
  } else if (key === 'thousand') {
    const ticks = Math.round(thousandEffect(p).days * TICKS_PER_DAY);
    for (const c of w.colonists) {
      addBuff(c, 'thousand', w.tick, ticks, p);
      w.effects.push({ x1: c.x, y1: c.y, x2: c.x, y2: c.y, kind: 'spell', until: w.tick + 50, r: 0.8 });
    }
    w.onLog(`🐭 ${u.name}の千の手！ コロニー総出で働く1日がはじまる`);
  }
}
