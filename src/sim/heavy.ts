/**
 * 魔導重装の魔法（シェル・アームド・フォートレス・ヘビーキャノン・オートリペア）。
 * - シェル: 祈りと同じ吸収のシールド（状態効果 'shield' の amt。blast.ts の shieldAbsorb で吸う）
 * - アームド: オン/オフ。受けるダメージ減（enchant.ts の guardMult から armoredMult）。代償は最大マナ（magic.ts の maxMana）
 * - フォートレス: 自分のまわり8マスにマナの壁 Thing 'manawall'（狙った方向の1マスは空ける。expireAt で消える。耐久は熟練度 Thing.p）
 * - ヘビーキャノン: 幅3の直線。敵にダメージ、壁や物（味方の建物も）を貫いて壊す（ユーザー決定）。味方は無傷
 * - オートリペア: 状態効果 'autorepair'（傷の治る速さ。colonist.ts の healRate・enemies.ts から autorepairMult）
 */
import { TICKS_PER_HOUR } from '../core/time';
import { TICKS_PER_SEC, armoredEffect, autorepairEffect, cannonEffect, fortressEffect, shellEffect } from '../data/spells';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { gainXp } from './colonist';
import { beginCast, cannotCast, profOf, type Mage, type MagicState } from './magic';
import { foesAll } from './necro';
import { wallFree } from './nature';
import { spellHit, type SpellTarget } from './spellcast';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o;

/** アームドがオンか */
export function armoredOn(m: MagicState | undefined): boolean {
  return !!m?.spells.armored?.on;
}
/** アームド: 受けるダメージの倍率 */
export function armoredMult(u: { magic?: MagicState }): number {
  return armoredOn(u.magic) ? 1 - armoredEffect(profOf(u.magic, 'armored')).cut : 1;
}
/** オートリペア: 傷の治る速さの倍率 */
export function autorepairMult(u: Buffed, tick: number): number {
  const b = buffOf(u, 'autorepair', tick);
  return b ? autorepairEffect(b.power).heal : 1;
}

/** 自分にかける魔導重装の魔法（castSpell から） */
export function castHeavySelf(u: Mage, w: World, key: string, p: number): void {
  const pawn = u as unknown as Buffed & { x: number; y: number };
  if (key === 'shell') {
    const e = shellEffect(p);
    pawn.buffs = (pawn.buffs ?? []).filter((b) => b.key !== 'shield' && b.until > w.tick);
    pawn.buffs.push({ key: 'shield', until: w.tick + Math.round(e.secs * TICKS_PER_SEC), power: p, amt: e.shield });
  } else if (key === 'autorepair') addBuff(pawn, 'autorepair', w.tick, Math.round(autorepairEffect(p).hours * TICKS_PER_HOUR), p);
  w.effects.push({ x1: pawn.x, y1: pawn.y, x2: pawn.x, y2: pawn.y, kind: key === 'shell' ? 'shield' : 'spell', until: w.tick + 40, r: 0.8 });
}

/** フォートレスの壁のマス（まわり8マスから、狙った方向にいちばん近い1マスを除く。立てられるマスだけ） */
export function fortressTiles(w: World, u: { x: number; y: number }, tx: number, ty: number): [number, number][] {
  const dx = tx - u.x, dy = ty - u.y;
  const len = Math.hypot(dx, dy) || 1;
  let open = -1, best = -Infinity;
  const ring: [number, number][] = [];
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const dot = (ox * dx + oy * dy) / (len * Math.hypot(ox, oy));
      if (dot > best) (best = dot), (open = ring.length);
      ring.push([u.x + ox, u.y + oy]);
    }
  }
  return ring.filter((_, k) => k !== open).filter(([x, y]) => wallFree(w, x, y));
}

/** ヘビーキャノンのマス（幅3。壁や物を貫く。自分のマスとマップの外は除く） */
export function cannonTiles(w: World, u: { x: number; y: number }, tx: number, ty: number, length: number): [number, number][] {
  const dx = tx - u.x, dy = ty - u.y;
  const len = Math.hypot(dx, dy);
  if (!len) return [];
  const ux = dx / len, uy = dy / len;
  const out: [number, number][] = [];
  const seen = new Set<number>();
  for (let s = 0.5; s <= length; s += 0.5) {
    for (const off of [-1, 0, 1]) {
      const x = Math.round(u.x + ux * s - uy * off), y = Math.round(u.y + uy * s + ux * off);
      if (!w.inBounds(x, y) || (x === u.x && y === u.y)) continue;
      const i = w.idx(x, y);
      if (seen.has(i)) continue;
      seen.add(i);
      out.push([x, y]);
    }
  }
  return out;
}
/** ヘビーキャノンが壊してしまう物（耐久のある物） */
function cannonThings(w: World, tiles: [number, number][]) {
  return tiles.map(([x, y]) => w.mainAt(w.idx(x, y))).filter((th) => !!th && !th.bp && w.thingMaxHp(th) > 0);
}

/** 魔導重装の狙う魔法（applySpell から）。使えなければ false */
export function applyHeavySpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'fortress') {
    const e = fortressEffect(p);
    const tiles = fortressTiles(w, u, t.x, t.y);
    if (!tiles.length) return false;
    const until = w.tick + Math.round(e.secs * TICKS_PER_SEC);
    for (const [x, y] of tiles) {
      w.addThing('manawall', x, y, { expireAt: until, p });
      w.displaceFrom(w.idx(x, y));
      w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'shield', until: w.tick + 30, r: 0.5 });
    }
    return true;
  }
  if (key === 'cannon') {
    const e = cannonEffect(p);
    const tiles = cannonTiles(w, u, t.x, t.y, e.length);
    if (!tiles.length) return false;
    const len = Math.hypot(t.x - u.x, t.y - u.y);
    const ex = u.x + ((t.x - u.x) / len) * e.length, ey = u.y + ((t.y - u.y) / len) * e.length;
    w.effects.push({ x1: u.x, y1: u.y, x2: ex, y2: ey, kind: 'cannon', until: w.tick + 45 });
    const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
    for (const f of foesAll(w, u)) {
      if (!on.has(w.idx(f.x, f.y)) || (f as { gone?: boolean }).gone) continue;
      if (isAnimal(f)) {
        if (!f.downed) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'bruise');
      } else spellHit(w, u, f, e.dmg, 'bruise');
    }
    for (const th of cannonThings(w, tiles)) w.damageThing(th!, e.thingDmg, `${u.name}のヘビーキャノン`);
    if (isColonist(u)) gainXp(u, w, 'magic', 150);
    return true;
  }
  return false;
}

/** 戦闘中の自動使用（tryCombatSpell から）: シェル（かかっていなければ）→ ヘビーキャノン（壁や物を壊さないときだけ）。始めたら true */
export function tryHeavyInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  const d = dist(u, foe);
  if (m.spells.shell?.auto && d <= 10 && !buffOf(u, 'shield', w.tick) && !cannotCast(u, w, 'shell') && beginCast(u, w, 'shell')) return true;
  if (m.spells.cannon?.auto && !cannotCast(u, w, 'cannon')) {
    const e = cannonEffect(profOf(m, 'cannon'));
    if (d <= e.length && hasLOS(w, u, foe) && !cannonThings(w, cannonTiles(w, u, foe.x, foe.y, e.length)).length && beginCast(u, w, 'cannon', { x: foe.x, y: foe.y })) return true;
  }
  return false;
}
/** 自動で使う魔導重装の攻撃魔法の射程（ヘビーキャノン） */
export function heavyAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m?.spells.cannon?.auto) return 0;
  return cannonEffect(profOf(m, 'cannon')).length;
}
/** 戦闘でないときの自動使用: オートリペア（けがをしていて、かかっていなければ）。始めたら true */
export function tryAutoHeavy(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m?.spells.autorepair?.auto) return false;
  const pawn = u as unknown as Buffed & { health?: { injuries: unknown[] } };
  if (!pawn.health?.injuries.length || buffOf(pawn, 'autorepair', w.tick)) return false;
  return !cannotCast(u, w, 'autorepair') && beginCast(u, w, 'autorepair');
}
