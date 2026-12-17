/**
 * ドラリアと種族職「竜の血」: 竜の体質の強化・鱗の防具・火への強さと、魔法 テイルアタック・飛翔・竜の息吹・竜鱗・天墜。
 * - 体質の強化（ユーザー決定: Lv10ごとに少しずつ）: 耐久・格闘のダメージ・運べる量が Lv10ごとに+5%（Lv60で+30%）
 * - 飛翔（ユーザー決定）: 見えていなくても、壁や水を越えて選んだ場所へ移る。戦闘の自動使用はない
 * - 竜の息吹（ユーザー決定）: 扇形の敵を焼き、地面の草木にも燃え移ることがある（火事になりうる）
 * - 天墜（ユーザー決定）: 範囲の物（自分のコロニーの建物・家具も）・岩山と鉱脈をすべて壊す。ダメージは敵だけ
 */
import { PERK, dragonBodyAt } from '../data/jobs';
import { TICKS_PER_SEC, breathEffect, dragonscaleEffect, skyfallEffect, tailattackEffect } from '../data/spells';
import { TERRAINS } from '../data/terrain';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { ignite } from './fire';
import { hurtAnimal, type Animal } from './animals';
import { beginCast, cannotCast, hasPerk, profOf, type Mage } from './magic';
import { shove } from './moyo';
import { foesAll } from './necro';
import { spellHit, type SpellTarget } from './spellcast';
import type { WoundKind } from './health';
import type { World } from './world';

export const RYUJIN_SELF = ['tailattack', 'dragonscale'];
export const RYUJIN_TARGETED = ['flight', 'dragonbreath', 'skyfall'];
const RYUJIN_SPELLS = [...RYUJIN_SELF, ...RYUJIN_TARGETED];
/** ドラリアの体質（species.ts の body と同じ値。耐久+50%・格闘+30%・運べる量+50%） */
const BASE_TOUGH = 1.5, BASE_MELEE = 1.3, BASE_CARRY = 1.5;
/** 竜鱗を自動で使う敵との近さ */
const NEAR = 6;

type M = { magic?: Mage['magic'] };
const gone = (f: unknown) => !!(f as { gone?: boolean }).gone;
const isAnimal = (f: unknown): f is Animal => !('state' in (f as object)) && !('needs' in (f as object));

// ---------------------------------------------------------------------------
// 常に効く力
// ---------------------------------------------------------------------------
/** 体質の強化の上がり（0〜0.3） */
export function dragonBody(u: M): number {
  return hasPerk(u.magic, 'dragonBody') ? dragonBodyAt(u.magic!.levels.r_ryujin?.level ?? 1) : 0;
}
/** 格闘のダメージの倍率（体質の +30% に足す） */
export function ryujinMelee(u: M): number {
  const b = dragonBody(u);
  return b ? (BASE_MELEE + b) / BASE_MELEE : 1;
}
/** 運べる量の倍率 */
export function ryujinCarry(u: M): number {
  const b = dragonBody(u);
  return b ? (BASE_CARRY + b) / BASE_CARRY : 1;
}
/** 鱗の天然の防具（防具の値に重ねる） */
export function scaleArmor(u: M, armor: number): number {
  return hasPerk(u.magic, 'scaleArmor') ? 1 - (1 - armor) * (1 - PERK.scaleArmor) : armor;
}
/** 炎を無効にするか */
export function fireImmune(u: M): boolean {
  return hasPerk(u.magic, 'fireImmune');
}
/** 受けるダメージの倍率（体質の耐久・火に強い・竜鱗） */
export function ryujinTaken(u: M & Buffed, kind: WoundKind): number {
  let k = 1;
  const b = dragonBody(u);
  if (b) k *= BASE_TOUGH / (BASE_TOUGH + b);
  if (kind === 'burn' && hasPerk(u.magic, 'fireResist')) k *= PERK.fireResist;
  const s = u.buffs?.find((x) => x.key === 'dragonscale')?.power;
  if (s !== undefined) k *= dragonscaleEffect(s).taken;
  return k;
}

// ---------------------------------------------------------------------------
// 魔法
// ---------------------------------------------------------------------------
/** 敵（動物も）を傷つける */
function hit(w: World, u: Unit, f: Unit | Animal, dmg: number, kind: WoundKind): void {
  if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(dmg * (0.8 + w.rng.next() * 0.4))), u, kind);
  else spellHit(w, u, f as Unit, dmg, kind);
}
/** 人・動物のいるマスか */
function occupied(w: World, x: number, y: number, skip: unknown): boolean {
  const on = (o: { x: number; y: number; gone?: boolean }) => o !== skip && !o.gone && o.x === x && o.y === y;
  return w.colonists.some(on) || w.enemies.some(on) || w.animals.some(on) || w.visitors.some(on);
}

/** 飛翔の降りる場所の問題（targetProblem から） */
export function ryujinSpotProblem(w: World, u: Unit, key: string, x: number, y: number): string | null {
  if (key !== 'flight') return null;
  if (!w.walkable(w.idx(x, y))) return '降りられない場所です';
  if (occupied(w, x, y, u)) return 'だれかがいます';
  return null;
}

/** 竜の息吹の扇のマス（使う人から見て t の向き。見えるマスだけ） */
export function breathTiles(w: World, u: { x: number; y: number }, t: { x: number; y: number }, length: number, angle: number): [number, number][] {
  const dx = t.x - u.x, dy = t.y - u.y;
  const len = Math.hypot(dx, dy);
  if (!len) return [];
  const cos = Math.cos((angle * Math.PI) / 180);
  const out: [number, number][] = [];
  for (let y = u.y - length; y <= u.y + length; y++) {
    for (let x = u.x - length; x <= u.x + length; x++) {
      const vx = x - u.x, vy = y - u.y;
      const d = Math.hypot(vx, vy);
      if (!d || d > length + 0.3 || !w.inBounds(x, y)) continue;
      if ((vx * dx + vy * dy) / (d * len) < cos) continue;
      if (!hasLOS(w, u, { x, y })) continue;
      out.push([x, y]);
    }
  }
  return out;
}

/** 狙う竜の血の魔法（applySpell から） */
export function applyRyujinSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'flight') {
    if (ryujinSpotProblem(w, u, key, t.x, t.y)) return false;
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'flight', until: w.tick + 30 });
    u.x = u.fromX = t.x;
    u.y = u.fromY = t.y;
    u.moveProgress = 1;
    u.path = [];
    return true;
  }
  if (key === 'dragonbreath') {
    const e = breathEffect(p);
    const tiles = breathTiles(w, u, t, e.length, e.angle);
    if (!tiles.length) return false;
    const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
    const ticks = Math.round(e.burnSec * TICKS_PER_SEC);
    for (const f of foesAll(w, u)) {
      if (gone(f) || !on.has(w.idx(f.x, f.y))) continue;
      hit(w, u, f as Unit | Animal, e.dmg, 'burn');
      if (!gone(f)) addBuff(f as Buffed, 'foxburn', w.tick, ticks, e.burnDps); // 燃える（狐火と同じ燃え方）
    }
    for (const i of on) if (w.rng.next() < e.ignite) ignite(w, i); // 草木に燃え移る（燃える物のないマスは燃えない）
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'flame', until: w.tick + 40, r: e.length });
    return true;
  }
  if (key === 'skyfall') return skyfall(u, w, p, t);
  return false;
}

/** 天墜: 範囲の敵に大ダメージとひるみ → 物と岩山を壊す → 落ちた場所に降り立つ */
function skyfall(u: Unit, w: World, p: number, t: SpellTarget): boolean {
  const e = skyfallEffect(p);
  const r = e.radius;
  const inSq = (o: { x: number; y: number }) => Math.abs(o.x - t.x) <= r && Math.abs(o.y - t.y) <= r;
  const stun = Math.round(e.stunSec * TICKS_PER_SEC);
  for (const f of foesAll(w, u)) {
    if (gone(f) || !inSq(f)) continue;
    const d = Math.max(Math.abs(f.x - t.x), Math.abs(f.y - t.y));
    const dmg = e.dmg * (1 - 0.4 * (d / Math.max(1, r)));
    for (let k = 0; k < 2; k++) hit(w, u, f as Unit | Animal, dmg / 2, 'bruise'); // 部位に散らす
    if (!gone(f)) addBuff(f as Buffed, 'stun', w.tick, stun, p);
  }
  // 範囲の物（建物・家具・床・木・設計図。自分のコロニーの物も）はすべて壊れる
  let things = 0;
  for (const th of [...w.things.values()]) {
    if (!inSq(th) || !w.things.has(th.id)) continue;
    if (th.bp || !w.thingMaxHp(th)) {
      w.removeThing(th.id);
      continue;
    }
    w.destroyThing(th);
    things++;
  }
  // 岩山と鉱脈も砕ける（素材の1割を落とす）
  let rocks = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = t.x + dx, y = t.y + dy;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      if (TERRAINS[w.map.tiles[i]].hp && w.damageRock(i, 1e9)) rocks++;
    }
  }
  w.structureVersion++;
  w.terrainVersion++;
  w.decorVersion++;
  w.version++;
  // 落ちた場所に降り立つ（中心がふさがっていれば近くの歩ける所）
  const [lx, ly] = w.walkable(w.idx(t.x, t.y)) && !occupied(w, t.x, t.y, u) ? [t.x, t.y] : w.findWalkableNear(t.x, t.y);
  w.effects.push({ x1: u.x, y1: u.y, x2: lx, y2: ly, kind: 'flight', until: w.tick + 30 });
  u.x = u.fromX = lx;
  u.y = u.fromY = ly;
  u.moveProgress = 1;
  u.path = [];
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'skyfall', until: w.tick + 90, r });
  if (isColonist(u)) w.onLog(`☄ ${u.name}の天墜！${things ? `建物・家具${things}個` : ''}${things && rocks ? 'と' : ''}${rocks ? `岩山${rocks}マス` : ''}${things || rocks ? 'が砕けた' : '大地が揺れた'}`);
  return true;
}

/** 自分にかける竜の血の魔法（castSpell から） */
export function castRyujinSelf(u: Mage, w: World, key: string, p: number): void {
  if (key === 'dragonscale') {
    addBuff(u as Buffed, 'dragonscale', w.tick, Math.round(dragonscaleEffect(p).secs * TICKS_PER_SEC), p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 40, r: 0.7 });
    return;
  }
  if (key !== 'tailattack') return;
  const e = tailattackEffect(p);
  const me = u as Unit;
  const stun = Math.round(e.stunSec * TICKS_PER_SEC);
  for (const f of foesAll(w, me)) {
    if (gone(f) || Math.max(Math.abs(f.x - u.x), Math.abs(f.y - u.y)) > e.radius) continue;
    let dx = Math.sign(f.x - u.x), dy = Math.sign(f.y - u.y);
    if (!dx && !dy) dx = 1;
    hit(w, me, f as Unit | Animal, e.dmg, 'bruise');
    if (gone(f)) continue;
    shove(w, f as never, dx, dy, e.push);
    addBuff(f as Buffed, 'stun', w.tick, stun, p);
  }
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'tail', until: w.tick + 24, r: e.radius + 0.5 });
}

/** 使えない理由（cannotCast から。使えるなら null） */
export function ryujinProblem(u: Mage, w: World, key: string): string | null {
  if (!RYUJIN_SPELLS.includes(key)) return null;
  if (key === 'dragonscale' && buffOf(u as Buffed, 'dragonscale', w.tick)) return 'もう竜鱗をまとっている';
  return null;
}

/** 竜の血の自動の魔法の、いちばん長い射程 */
export function ryujinAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m) return 0;
  let r = 0;
  if (m.spells.tailattack?.auto) r = Math.max(r, 1.5);
  if (m.spells.dragonscale?.auto) r = Math.max(r, NEAR);
  if (m.spells.dragonbreath?.auto) r = Math.max(r, breathEffect(profOf(m, 'dragonbreath')).length);
  return r;
}

/** 戦闘中の自動使用（tryCombatSpell から）。始めたら true */
export function tryRyujinInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!RYUJIN_SPELLS.some((k) => m.spells[k])) return false;
  const ready = (k: string) => !!m.spells[k]?.auto && !cannotCast(u, w, k);
  const d = dist(u, foe);
  const foes = foesAll(w, u).filter((f) => !gone(f));
  if (d <= NEAR && ready('dragonscale') && beginCast(u, w, 'dragonscale')) return true;
  if (ready('tailattack')) {
    const r = tailattackEffect(profOf(m, 'tailattack')).radius;
    if (foes.some((f) => Math.max(Math.abs(f.x - u.x), Math.abs(f.y - u.y)) <= r) && beginCast(u, w, 'tailattack')) return true;
  }
  if (ready('dragonbreath') && d <= breathEffect(profOf(m, 'dragonbreath')).length && hasLOS(w, u, foe)) {
    const e = breathEffect(profOf(m, 'dragonbreath'));
    const on = new Set(breathTiles(w, u, foe, e.length, e.angle).map(([x, y]) => w.idx(x, y)));
    if (foes.filter((f) => on.has(w.idx(f.x, f.y))).length >= 2 && beginCast(u, w, 'dragonbreath', { x: foe.x, y: foe.y })) return true;
  }
  return false;
}
