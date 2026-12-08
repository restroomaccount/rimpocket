/**
 * 潜影兵の魔法（シャドウワープ・シャドウスラッシュ・シェイドスワンプ・ヒドゥンハンド・アサシンスラスト）。
 * - シャドウワープ: 範囲の誰か（誰でも）の背後へ移る。見えていなくてよい・移るだけ（ユーザー決定）
 * - シャドウスラッシュ: マナスラッシュと同じ形の闇の斬撃（壁で止まり、味方は素通り）
 * - シェイドスワンプ: 重力の場（World.gravityZones）に shade を付けたもの。中は全員遅く（ユーザー決定）、真っ暗（lightAt）、
 *   射撃・魔法の武器が当たりにくい（combat.ts の attack から shadeAcc）
 * - ヒドゥンハンド: 範囲の敵の武器を足もとに落とさせ、気絶（状態効果 'stun'。world.ts で tick を飛ばす。土台C）。
 *   気絶が解けた敵は落とした武器（Enemy.dropped）を拾いに行く（enemies.ts）
 * - アサシンスラスト: となりの敵へ物理の強い一撃＋確率で即死（襲撃者と動物だけ）
 */
import { TICKS_PER_SEC, assassinEffect, handEffect, shadowslashEffect, swampEffect } from '../data/spells';
import { hurtAnimal, killAnimal, type Animal } from './animals';
import { addBuff } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { gainXp } from './colonist';
import type { Enemy } from './enemies';
import { anyPawn } from './healing';
import { beginCast, cancelCast, cannotCast, profOf, type Mage } from './magic';
import { inShade } from './nature';
import { foesAll } from './necro';
import { lineTiles, spellHit, type SpellTarget } from './spellcast';
import { meleeBase, physHit } from './sword';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o && !('state' in o && 'group' in o);
const isEnemy = (o: unknown): o is Enemy => typeof o === 'object' && o !== null && 'state' in o && 'group' in o;
const gone = (o: object) => !!(o as { gone?: boolean }).gone;

/** シェイドスワンプ: 射撃・魔法の武器の命中の倍率（撃つ側か狙われた側が沼の中なら下がる） */
export function shadeAcc(w: World, a: { x: number; y: number }, t: { x: number; y: number }): number {
  if (!w.gravityZones.length) return 1;
  return inShade(w, a.x, a.y) || inShade(w, t.x, t.y) ? swampEffect(0).acc : 1;
}

/** そのマスに立てるか（歩けて、人がいない） */
function freeTile(w: World, x: number, y: number, skip: unknown): boolean {
  if (!w.inBounds(x, y) || !w.walkable(w.idx(x, y))) return false;
  const on = (o: { x: number; y: number; gone?: boolean }) => o !== skip && !o.gone && o.x === x && o.y === y;
  return !w.colonists.some(on) && !w.enemies.some(on) && !w.animals.some(on) && !w.visitors.some(on);
}

/** シャドウワープの行き先: 相手の向こう側（自分から見て）。ふさがっていれば相手のまわりで、自分からいちばん遠い空いたマス */
export function behindTile(w: World, u: { x: number; y: number }, t: { x: number; y: number }): [number, number] | null {
  const dx = Math.sign(t.x - u.x), dy = Math.sign(t.y - u.y);
  if ((dx || dy) && freeTile(w, t.x + dx, t.y + dy, u)) return [t.x + dx, t.y + dy];
  let best: [number, number] | null = null, bd = -1;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const x = t.x + ox, y = t.y + oy;
      if ((!ox && !oy) || !freeTile(w, x, y, u)) continue;
      const d = dist({ x, y }, u);
      if (d > bd) (bd = d), (best = [x, y]);
    }
  }
  return best;
}

/** 潜影兵の狙う魔法の、相手・場所の問題（なければ null） */
export function shadowProblem(w: World, u: Unit, key: string, t: SpellTarget): string | null {
  if (key !== 'shadowwarp') return null;
  const f = anyPawn(w, t.id);
  if (!f) return '相手がいません';
  if (f === (u as unknown)) return '自分には使えません';
  return behindTile(w, u, f) ? null : '背後に空きがありません';
}

/** 潜影兵の狙う魔法（applySpell から）。使えなければ false */
export function applyShadowSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  switch (key) {
    case 'shadowwarp': {
      const f = anyPawn(w, t.id);
      if (!f || f === (u as unknown)) return false;
      const to = behindTile(w, u, f);
      if (!to) return false;
      w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'shadow', until: w.tick + 30, r: 0.6 });
      u.x = u.fromX = to[0];
      u.y = u.fromY = to[1];
      u.moveProgress = 1;
      u.path = [];
      w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'shadow', until: w.tick + 30, r: 0.6 });
      return true;
    }
    case 'shadowslash': {
      const e = shadowslashEffect(p);
      const tiles = lineTiles(w, u, t.x, t.y, e.length);
      if (!tiles.length) return false;
      const [ex, ey] = tiles[tiles.length - 1];
      w.effects.push({ x1: u.x, y1: u.y, x2: ex, y2: ey, kind: 'shadowslash', until: w.tick + 24 });
      const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
      for (const f of foesAll(w, u)) {
        if (!on.has(w.idx(f.x, f.y)) || gone(f)) continue;
        if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'cut');
        else spellHit(w, u, f, e.dmg, 'cut');
      }
      if (isColonist(u)) gainXp(u, w, 'magic', 100);
      return true;
    }
    case 'shadeswamp': {
      const e = swampEffect(p);
      w.gravityZones.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.secs * TICKS_PER_SEC), mult: e.mult, shade: true });
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      return true;
    }
    case 'hiddenhand': {
      const e = handEffect(p);
      const ticks = Math.round(e.stunSec * TICKS_PER_SEC);
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      for (const f of foesAll(w, u)) {
        if (gone(f) || Math.abs(f.x - t.x) > e.radius || Math.abs(f.y - t.y) > e.radius) continue;
        if (isEnemy(f) && f.weapon) {
          w.dropItem(f.x, f.y, f.weapon, 1, 0, 0, f.weaponStuff ? { stuff: f.weaponStuff } : undefined);
          f.dropped = f.weapon;
          f.weapon = null;
          w.onLog(`🖐 ${f.name}の武器が影の手にはたき落とされた`);
        }
        addBuff(f, 'stun', w.tick, ticks, p);
        f.path = [];
        if ('magic' in f && f.magic) cancelCast(f as Mage);
        f.emote = { text: '💫', until: w.tick + ticks };
        w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'hand', until: w.tick + 36, r: 0.6 });
      }
      return true;
    }
    case 'assassin': {
      const e = assassinEffect(p);
      const f = foesAll(w, u).find((o) => o.id === t.id && !gone(o));
      if (!f || dist(u, f) > e.range + 0.01) return false;
      w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'assassin', until: w.tick + 30 });
      if (isColonist(u)) gainXp(u, w, 'melee', 150);
      // 即死（襲撃者と動物だけ）
      if (!isColonist(f as Unit) && w.rng.next() < e.kill) {
        f.emote = { text: '☠', until: w.tick + 90 };
        if (isAnimal(f)) killAnimal(w, f, `🩸 ${f.name || '動物'}は${u.name}のアサシンスラストで息絶えた`);
        else w.killEnemy(f as Enemy, `🩸 ${f.name}は${u.name}のアサシンスラストで息絶えた`);
        return true;
      }
      const { dmg, wound } = meleeBase(u);
      physHit(w, u, f, dmg * e.mult, wound);
      return true;
    }
  }
  return false;
}

/** 戦闘中の自動使用（tryCombatSpell から）: アサシンスラスト（となり）→ ヒドゥンハンド（武器を持った敵）。始めたら true */
export function tryShadowInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  const d = dist(u, foe);
  if (m.spells.assassin?.auto && d <= assassinEffect(0).range && !cannotCast(u, w, 'assassin') && beginCast(u, w, 'assassin', { id: foe.id, x: foe.x, y: foe.y })) return true;
  if (m.spells.hiddenhand?.auto && isEnemy(foe) && foe.weapon && !cannotCast(u, w, 'hiddenhand')) {
    if (d <= handEffect(profOf(m, 'hiddenhand')).range && hasLOS(w, u, foe) && beginCast(u, w, 'hiddenhand', { x: foe.x, y: foe.y })) return true;
  }
  return false;
}
/** 自動で使う潜影兵の魔法の射程（ヒドゥンハンド） */
export function shadowAutoRange(u: Unit): number {
  const m = u.magic;
  return m?.spells.hiddenhand?.auto ? handEffect(profOf(m, 'hiddenhand')).range : 0;
}
