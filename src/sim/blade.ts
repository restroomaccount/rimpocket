/**
 * 閃刀鬼の魔法（ライトスキップ・フラッシュエッジ・ルミナスブレイク・レイスラスト・ライトポゼッション）。
 * - ライトスキップ: 光になって空を飛ぶ長い瞬間移動。壁も越え、見えなくてよいが、屋根のない場所（部屋の外。roomAt=0）から
 *   屋根のない場所へだけ（ユーザー決定）。自動では少し離れた敵のとなりへ（近接で戦う者だけ）
 * - フラッシュエッジ: となりの敵へ物理の連撃（土台G の連撃）
 * - ルミナスブレイク: まわりの敵にやけど（魔法）。ひるみ（状態効果 'stun'）はまわりの全員に（ユーザー決定: 味方も）
 * - レイスラスト: 扇の形に光の斬撃を複数（3→5本）。壁で止まり味方は素通り、同じ敵には1回だけ
 * - ライトポゼッション: 状態効果 'possess'。移動（enchant.ts の quickMove）と攻撃の間隔（quickCooldown）
 */
import { TICKS_PER_SEC, flashEffect, luminousEffect, possessEffect, rayEffect, skipEffect } from '../data/spells';
import { hurtAnimal, type Animal } from './animals';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, isColonist, statsOf, type Unit } from './combat';
import { gainXp } from './colonist';
import { beginCast, cancelCast, cannotCast, profOf, type Mage } from './magic';
import { foesAll } from './necro';
import { lineTiles, spellHit, type SpellTarget } from './spellcast';
import { meleeBase, physHit } from './sword';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o && !('state' in o && 'group' in o);
const gone = (o: object) => !!(o as { gone?: boolean }).gone;
const isDown = (o: object) => !!(o as { downed?: boolean }).downed || ('group' in o && (o as unknown as { state: string }).state !== 'raid');

/** ライトポゼッション: 移動の倍率・攻撃の間隔の倍率 */
export function possessMove(u: Buffed): number {
  const p = u.buffs?.find((b) => b.key === 'possess')?.power;
  return p === undefined ? 1 : 1 + possessEffect(p).move;
}
export function possessCd(u: Buffed): number {
  const p = u.buffs?.find((b) => b.key === 'possess')?.power;
  return p === undefined ? 1 : possessEffect(p).cd;
}

/** そこに立っている者がいるか */
function pawnAt(w: World, x: number, y: number, skip: unknown): boolean {
  const on = (o: { x: number; y: number; gone?: boolean }) => o !== skip && !o.gone && o.x === x && o.y === y;
  return w.colonists.some(on) || w.enemies.some(on) || w.animals.some(on) || w.visitors.some(on);
}

/** ライトスキップで飛べるか（飛べるなら null） */
export function skipProblem(w: World, u: { x: number; y: number }, x: number, y: number): string | null {
  if (w.roomAt(w.idx(u.x, u.y)) !== 0) return '屋根の下からは飛べません';
  const i = w.idx(x, y);
  if (!w.walkable(i)) return '降りられない場所です';
  if (w.roomAt(i) !== 0) return '屋根の下には降りられません';
  if (pawnAt(w, x, y, u)) return '人がいます';
  return null;
}

/** 自分にかける閃刀鬼の魔法（castSpell から）: ルミナスブレイク・ライトポゼッション */
export function castBladeSelf(mage: Mage, w: World, key: string, p: number): void {
  const u = mage as Unit;
  if (key === 'possess') {
    addBuff(u, 'possess', w.tick, Math.round(possessEffect(p).secs * TICKS_PER_SEC), p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'luminous', until: w.tick + 30, r: 0.6 });
    return;
  }
  if (key !== 'luminous') return;
  const e = luminousEffect(p);
  const inR = (o: { x: number; y: number }) => Math.abs(o.x - u.x) <= e.radius && Math.abs(o.y - u.y) <= e.radius;
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'luminous', until: w.tick + 36, r: e.radius });
  for (const f of foesAll(w, u)) {
    if (gone(f) || !inR(f)) continue;
    if (isAnimal(f)) {
      if (!f.downed) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'burn');
    } else spellHit(w, u, f, e.dmg, 'burn');
  }
  // ひるみはまわりの全員（味方も）
  const ticks = Math.round(e.stunSec * TICKS_PER_SEC);
  for (const o of [...w.colonists, ...w.enemies, ...w.animals, ...w.visitors] as (Buffed & Unit)[]) {
    if (o === u || gone(o) || !inR(o)) continue;
    addBuff(o, 'stun', w.tick, ticks, p);
    o.path = [];
    if (o.magic) cancelCast(o as Mage);
  }
  if (isColonist(u)) gainXp(u, w, 'magic', 100);
}

/** 閃刀鬼の狙う魔法（applySpell から）。使えなければ false */
export function applyBladeSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  switch (key) {
    case 'lightskip': {
      if (skipProblem(w, u, t.x, t.y)) return false;
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'skip', until: w.tick + 24 });
      u.x = u.fromX = t.x;
      u.y = u.fromY = t.y;
      u.moveProgress = 1;
      u.path = [];
      return true;
    }
    case 'flashedge': {
      const e = flashEffect(p);
      const f = foesAll(w, u).find((o) => o.id === t.id && !gone(o));
      if (!f || dist(u, f) > e.range + 0.01) return false;
      const { dmg, wound } = meleeBase(u);
      for (let k = 0; k < e.hits && !gone(f) && !isDown(f); k++) physHit(w, u, f, dmg * e.mult, wound);
      w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'flash', until: w.tick + 30, r: e.hits });
      if (isColonist(u)) gainXp(u, w, 'melee', 150);
      return true;
    }
    case 'raythrust': {
      const e = rayEffect(p);
      const base = Math.atan2(t.y - u.y, t.x - u.x);
      const hit = new Set<unknown>();
      const foes = foesAll(w, u);
      for (let k = 0; k < e.rays; k++) {
        const a = base + (k - (e.rays - 1) / 2) * e.spread;
        const tiles = lineTiles(w, u, u.x + Math.cos(a) * 20, u.y + Math.sin(a) * 20, e.length);
        if (!tiles.length) continue;
        const [ex, ey] = tiles[tiles.length - 1];
        w.effects.push({ x1: u.x, y1: u.y, x2: ex, y2: ey, kind: 'ray', until: w.tick + 24 });
        const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
        for (const f of foes) {
          if (hit.has(f) || gone(f) || !on.has(w.idx(f.x, f.y))) continue;
          hit.add(f);
          if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'cut');
          else spellHit(w, u, f, e.dmg, 'cut');
        }
      }
      if (isColonist(u)) gainXp(u, w, 'magic', 100);
      return true;
    }
  }
  return false;
}

/**
 * 戦闘中の自動使用（tryCombatSpell から）: ライトポゼッション（効いていなければ）→ フラッシュエッジ（となり）
 * → ルミナスブレイク（まわりに敵2人以上・味方なし）→ ライトスキップ（少し離れた敵のとなりへ。近接で戦う者だけ）。始めたら true
 */
export function tryBladeArtInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  const d = dist(u, foe);
  const ok = (k: string) => m.spells[k]?.auto && !cannotCast(u, w, k);
  if (ok('possess') && d <= 8 && !buffOf(u, 'possess', w.tick) && beginCast(u, w, 'possess')) return true;
  if (ok('flashedge') && d <= flashEffect(0).range && beginCast(u, w, 'flashedge', { id: foe.id, x: foe.x, y: foe.y })) return true;
  if (ok('luminous')) {
    const r = luminousEffect(profOf(m, 'luminous')).radius;
    const inR = (o: { x: number; y: number }) => Math.abs(o.x - u.x) <= r && Math.abs(o.y - u.y) <= r;
    const foes = foesAll(w, u).filter((f) => !gone(f) && !isDown(f) && inR(f)).length;
    const friends = (isColonist(u) ? w.colonists : w.enemies.filter((e) => e.state === 'raid')).some((o) => o !== u && !isDown(o) && inR(o));
    if (foes >= 2 && !friends && beginCast(u, w, 'luminous')) return true;
  }
  if (ok('lightskip') && statsOf(u).role === 'melee' && d > 3) {
    const range = skipEffect(profOf(m, 'lightskip')).range;
    if (d <= range + 1) {
      let best: [number, number] | null = null, bd = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = foe.x + dx, y = foe.y + dy;
          if ((!dx && !dy) || !w.inBounds(x, y) || skipProblem(w, u, x, y)) continue;
          const dd = dist(u, { x, y });
          if (dd <= range && dd < bd) (bd = dd), (best = [x, y]);
        }
      }
      if (best && beginCast(u, w, 'lightskip', { x: best[0], y: best[1] })) return true;
    }
  }
  return false;
}
/** 自動で使う閃刀鬼の魔法の射程（ライトスキップ。近接で戦う者だけ） */
export function bladeArtAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m?.spells.lightskip?.auto || statsOf(u).role !== 'melee') return 0;
  return skipEffect(profOf(m, 'lightskip')).range;
}
