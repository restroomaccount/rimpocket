/**
 * 種族職「狐火」（フォクシー）の魔法。狐火は燃え移らない青い火で、建物・作物・地面を焼かない（敵だけに当たる）。
 * - 狐火灯: 燃料のいらない明かり（World.foxLamps。セーブに入る）。数日で消え、1人が灯せる数に上限（ユーザー決定）
 * - 狐火・狐火の雨・九尾の業火: 範囲の敵にやけど＋「狐火で燃えている」状態効果 'foxburn'（毎秒やけど。tickAblaze in redmage.ts）
 * - 鬼火の輪: 時間制（ユーザー決定）。状態効果 'onibi' のあいだ、となりの敵を毎秒焼く（tickFoxfire）
 * - 化かし: 状態効果 'bewitch' のあいだ、敵は攻撃せずその場をうろうろする（ユーザー決定。tickEnemy）。襲撃者は使わない
 * - 尻尾（常に効く力）: Lv10ごとに1本、九尾まで。最大マナと回復が上がる（tailsOf in magic.ts）。九尾の業火に九尾の条件はない（ユーザー決定）
 */
import { TICKS_PER_DAY } from '../core/time';
import { PERK } from '../data/jobs';
import { SPELL_BY_KEY, TICKS_PER_SEC, bewitchEffect, foxfireEffect, foxlampEffect, foxrainEffect, kyubiEffect, onibiEffect, spellRadius } from '../data/spells';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import type { Enemy } from './enemies';
import { beginCast, cannotCast, hasPerk, profOf, type Mage } from './magic';
import { foesAll } from './necro';
import { foesOf, spellHit, type SpellTarget } from './spellcast';
import type { World } from './world';

/** 狐火灯（World.foxLamps） */
export interface FoxLamp {
  x: number;
  y: number;
  /** 消える tick */
  until: number;
  /** 灯した者の id（数の上限を数える） */
  owner: number;
  /** 明かりの半径 */
  r: number;
}

export const FOX_SPELLS = ['foxlamp', 'foxfire', 'onibi', 'foxrain', 'bewitch', 'kyubi'];
/** 狐火で燃えるもの（敵の魔法・範囲） */
const FOX_BURNS = new Set(['foxfire', 'foxrain', 'kyubi']);

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o && !('state' in o && 'group' in o);
const gone = (o: object) => !!(o as { gone?: boolean }).gone || !!(o as { downed?: boolean }).downed || (o as { state?: string }).state === 'downed';
const inSquare = (o: { x: number; y: number }, x: number, y: number, r: number) => Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r;

/** 狐火灯を置けない理由（置けるなら null） */
export function foxSpotProblem(w: World, key: string, x: number, y: number): string | null {
  if (key !== 'foxlamp') return null;
  if (!w.walkable(w.idx(x, y))) return '灯せない場所です';
  if (w.foxLamps.some((l) => l.x === x && l.y === y && l.until > w.tick)) return 'もう灯っています';
  return null;
}

/** 狙う狐火の魔法（applySpell から） */
export function applyFoxSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
  if (key === 'foxlamp') {
    const e = foxlampEffect(p);
    w.foxLamps.push({ x: t.x, y: t.y, until: w.tick + Math.round(e.days * TICKS_PER_DAY), owner: u.id, r: e.radius });
    const mine = w.foxLamps.filter((l) => l.owner === u.id);
    for (let k = 0; k < mine.length - e.max; k++) w.foxLamps.splice(w.foxLamps.indexOf(mine[k]), 1); // 古いものから消える
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'foxfire', until: w.tick + 30, r: 0 });
    return true;
  }
  if (key === 'bewitch') {
    const e = bewitchEffect(p);
    const ticks = Math.round(e.secs * TICKS_PER_SEC);
    for (const f of foesOf(w, u)) {
      if (gone(f) || !inSquare(f, t.x, t.y, e.radius)) continue;
      addBuff(f as Buffed, 'bewitch', w.tick, ticks, p);
      f.emote = { text: '🍃？', until: w.tick + 90 };
    }
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'bewitch', until: w.tick + 50, r: e.radius });
    return true;
  }
  if (!FOX_BURNS.has(key)) return false;
  const e = key === 'foxfire' ? foxfireEffect(p) : key === 'foxrain' ? foxrainEffect(p) : kyubiEffect(p);
  const burn = hasPerk(u.magic, 'foxBurn') ? PERK.foxBurn : 1;
  const ticks = Math.round(e.burnSec * burn * TICKS_PER_SEC);
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'foxfire', until: w.tick + (key === 'kyubi' ? 70 : 40), r: e.radius });
  for (const f of foesAll(w, u)) {
    if (gone(f) || !inSquare(f, t.x, t.y, e.radius)) continue;
    if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'burn');
    else spellHit(w, u, f as Unit, e.dmg, 'burn');
    if (gone(f)) continue;
    addBuff(f as Buffed, 'foxburn', w.tick, ticks, e.burnDps);
  }
  return true;
}

/** 鬼火の輪（castSpell から） */
export function castOnibi(u: Mage, w: World, p: number): void {
  addBuff(u as Buffed, 'onibi', w.tick, Math.round(onibiEffect(p).secs * TICKS_PER_SEC), p);
}

/** 化かされているか */
export function bewitched(u: Buffed, tick: number): boolean {
  return !!buffOf(u, 'bewitch', tick);
}

/** 毎秒（world.ts から）: 鬼火の輪で焼く・消えた狐火灯を片づける */
export function tickFoxfire(w: World): void {
  if (w.foxLamps.length && w.foxLamps.some((l) => l.until <= w.tick)) w.foxLamps = w.foxLamps.filter((l) => l.until > w.tick);
  const ring = (u: Unit) => {
    const b = u.buffs?.find((x) => x.key === 'onibi' && x.until > w.tick);
    if (!b || gone(u) || buffOf(u, 'stop', w.tick)) return;
    const e = onibiEffect(b.power);
    for (const f of foesAll(w, u)) {
      if (gone(f) || dist(u, f) > e.reach) continue;
      if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(e.dps * (0.8 + w.rng.next() * 0.4))), u, 'burn');
      else spellHit(w, u, f as Unit, e.dps, 'burn');
    }
  };
  for (const c of [...w.colonists]) if (c.buffs) ring(c);
  for (const e of [...w.enemies] as Enemy[]) if (e.buffs) ring(e);
}

/** 自動で使う範囲の魔法と、範囲にいてほしい敵の数 */
const AREA_AUTO: [string, number][] = [['kyubi', 3], ['bewitch', 2], ['foxrain', 2], ['foxfire', 1]];

/** 狐火の自動の攻撃魔法の、いちばん長い射程 */
export function foxAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m) return 0;
  let r = 0;
  for (const [k] of AREA_AUTO) if (m.spells[k]?.auto) r = Math.max(r, rangeOf(k, profOf(m, k)));
  if (m.spells.onibi?.auto) r = Math.max(r, ONIBI_NEAR);
  return r;
}
const rangeOf = (k: string, p: number) => (k === 'kyubi' ? kyubiEffect(p) : k === 'bewitch' ? bewitchEffect(p) : k === 'foxrain' ? foxrainEffect(p) : foxfireEffect(p)).range;
/** 鬼火の輪を自動で使う、敵との近さ */
const ONIBI_NEAR = 4;

/** 戦闘中の自動使用（tryCombatSpell から）。始めたら true */
export function tryFoxInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!FOX_SPELLS.some((k) => m.spells[k])) return false;
  if (m.spells.onibi?.auto && dist(u, foe) <= ONIBI_NEAR && !buffOf(u, 'onibi', w.tick) && !cannotCast(u, w, 'onibi')) return beginCast(u, w, 'onibi');
  const foes = foesOf(w, u);
  for (const [k, need] of AREA_AUTO) {
    if (!m.spells[k]?.auto || !SPELL_BY_KEY[k] || cannotCast(u, w, k)) continue;
    if (k === 'bewitch' && !isColonist(u)) continue; // 襲撃者は化かしを使わない
    const p = profOf(m, k);
    if (dist(u, foe) > rangeOf(k, p) || !hasLOS(w, u, foe)) continue;
    const r = spellRadius(k, p);
    const hit = foes.filter((f) => !gone(f) && inSquare(f, foe.x, foe.y, r) && (k !== 'bewitch' || !bewitched(f, w.tick)));
    if (hit.length < need) continue;
    if (beginCast(u, w, k, { x: foe.x, y: foe.y })) return true;
  }
  return false;
}
