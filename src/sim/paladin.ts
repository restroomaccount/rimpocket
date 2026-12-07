/**
 * 聖騎士の魔法（セルフヒール・セイントガード・ノックアウェイ・パリィ・ホーリーチャージ）。
 * - セルフヒール: 自分の傷を治す（healing.ts の healPawn）
 * - セイントガード: 1人（誰にでも。ユーザー決定）に吸収のシールド（状態効果 'shield' の amt。祈り・シェルと共通）
 * - ノックアウェイ: まわりのポーンを弾き飛ばす（味方も。ユーザー決定）。ダメージは敵だけ。ぶつかると追加ダメージとよろめき（slowUntil）
 * - パリィ: オン/オフ。当たるはずの攻撃をはじく（近接・動物。射撃は半分の確率。魔法は無理）。代償はマナ回復（magic.ts の manaRegen）
 * - ホーリーチャージ: 見えている空いた場所へ跳ぶ（壁も越える。ユーザー決定）→ 着地点のまわりの敵に聖なる爆発
 */
import { TICKS_PER_SEC, holyEffect, knockEffect, parryEffect, saintguardEffect, selfhealEffect } from '../data/spells';
import { hurtAnimal, type Animal } from './animals';
import { buffOf, type Buffed } from './buffs';
import { dist, hasLOS, isColonist, statsOf, type Unit } from './combat';
import { gainXp } from './colonist';
import { anyPawn, healPawn, hurt } from './healing';
import { beginCast, cannotCast, profOf, type Mage, type MagicState } from './magic';
import { foesAll } from './necro';
import { spellHit, type SpellTarget } from './spellcast';
import type { World } from './world';

const isAnimal = (o: unknown): o is Animal => typeof o === 'object' && o !== null && 'tame' in o && 'def' in o && !('state' in o);
type Pawn = Unit | Animal;
interface Movable { x: number; y: number; fromX: number; fromY: number; moveProgress: number; path: number[]; gone?: boolean; downed?: boolean }

/** パリィがオンか */
export function parryOn(m: MagicState | undefined): boolean {
  return !!m?.spells.parry?.on;
}
/** パリィ: 当たるはずの攻撃をはじいたら true（ranged = 射撃。魔法では呼ばない） */
export function parried(w: World, t: { x: number; y: number; magic?: MagicState; emote?: { text: string; until: number } | null }, ranged: boolean): boolean {
  if (!parryOn(t.magic)) return false;
  const c = parryEffect(profOf(t.magic, 'parry')).chance * (ranged ? 0.5 : 1);
  if (w.rng.next() >= c) return false;
  t.emote = { text: '⚔パリィ', until: w.tick + 40 };
  w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'parry', until: w.tick + 18 });
  return true;
}

/** 自分にかける聖騎士の魔法（castSpell から） */
export function castPaladinSelf(u: Mage, w: World, key: string, p: number): void {
  const me = u as unknown as Unit;
  if (key === 'selfheal') {
    const e = selfhealEffect(p);
    healPawn(me, e.amount, e.blood, 0.3 + 0.04 * p);
    me.emote = { text: `💛+${Math.round(e.amount)}`, until: w.tick + 60 };
    w.effects.push({ x1: me.x, y1: me.y, x2: me.x, y2: me.y, kind: 'heal', until: w.tick + 40, r: 0.6 });
  } else if (key === 'knockaway') knockAway(me, w, p);
}

/** そのマスにいる（立っている）ポーン */
function pawnAt(w: World, x: number, y: number, skip: unknown): boolean {
  const on = (o: { x: number; y: number; gone?: boolean }) => o !== skip && !o.gone && o.x === x && o.y === y;
  return w.colonists.some(on) || w.enemies.some(on) || w.animals.some(on) || w.visitors.some(on);
}

/** ノックアウェイ: まわりを弾き飛ばす（外側の者から動かす） */
function knockAway(u: Unit, w: World, p: number): void {
  const e = knockEffect(p);
  const foes = new Set<unknown>(foesAll(w, u));
  const near = (o: Movable) => o !== (u as unknown) && !o.gone && !o.downed && Math.abs(o.x - u.x) <= e.radius && Math.abs(o.y - u.y) <= e.radius;
  const list = ([...w.colonists, ...w.enemies, ...w.animals, ...w.visitors] as unknown as Movable[])
    .filter(near)
    .sort((a, b) => dist(b, u) - dist(a, u));
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'knock', until: w.tick + 30, r: e.radius });
  for (const o of list) {
    let dx = Math.sign(o.x - u.x), dy = Math.sign(o.y - u.y);
    if (!dx && !dy) dx = w.rng.next() < 0.5 ? -1 : 1; // 同じマス（まれ）
    const [sx, sy] = [o.x, o.y];
    let hit = false;
    for (let k = 0; k < e.push; k++) {
      const nx = o.x + dx, ny = o.y + dy;
      if (!w.inBounds(nx, ny) || !w.walkable(w.idx(nx, ny)) || pawnAt(w, nx, ny, o)) {
        hit = true;
        break;
      }
      o.x = nx;
      o.y = ny;
    }
    if (o.x !== sx || o.y !== sy) {
      o.fromX = o.x;
      o.fromY = o.y;
      o.moveProgress = 1;
      o.path = [];
      w.effects.push({ x1: sx, y1: sy, x2: o.x, y2: o.y, kind: 'pull', until: w.tick + 16 });
    }
    if (!foes.has(o)) continue; // 味方は飛ぶだけ
    const dmg = e.dmg + (hit ? e.wallDmg : 0);
    const f = o as unknown as Pawn;
    if (isAnimal(f)) hurtAnimal(w, f, Math.max(1, Math.round(dmg * (0.8 + w.rng.next() * 0.4))), u, 'bruise');
    else {
      spellHit(w, u, f, dmg, 'bruise');
      if (hit) f.slowUntil = Math.max(f.slowUntil ?? 0, w.tick + Math.round(e.staggerSec * TICKS_PER_SEC));
    }
  }
  if (isColonist(u)) gainXp(u, w, 'melee', 100);
}

/** ホーリーチャージの着地点に使えるか（使えるなら null） */
export function holySpotProblem(w: World, u: unknown, x: number, y: number): string | null {
  if (!w.walkable(w.idx(x, y))) return '降りられない場所です';
  if (pawnAt(w, x, y, u)) return '人がいます';
  return null;
}

/** 聖騎士の狙う魔法（applySpell から）。使えなければ false */
export function applyPaladinSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'saintguard') {
    const e = saintguardEffect(p);
    const f = anyPawn(w, t.id) as (Buffed & { x: number; y: number; emote?: unknown }) | undefined;
    if (!f) return false;
    f.buffs = (f.buffs ?? []).filter((b) => b.key !== 'shield' && b.until > w.tick);
    f.buffs.push({ key: 'shield', until: w.tick + Math.round(e.secs * TICKS_PER_SEC), power: p, amt: e.shield });
    if (f !== (u as unknown)) w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'magic', until: w.tick + 12 });
    w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'shield', until: w.tick + 40, r: 0.8 });
    return true;
  }
  if (key === 'holycharge') {
    if (holySpotProblem(w, u, t.x, t.y)) return false;
    const e = holyEffect(p);
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'leap', until: w.tick + 20 });
    u.x = u.fromX = t.x;
    u.y = u.fromY = t.y;
    u.moveProgress = 1;
    u.path = [];
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'holy', until: w.tick + 40, r: e.radius });
    for (const f of foesAll(w, u)) {
      if ((f as { gone?: boolean }).gone || Math.abs(f.x - t.x) > e.radius || Math.abs(f.y - t.y) > e.radius) continue;
      if (isAnimal(f)) {
        if (!f.downed) hurtAnimal(w, f, Math.max(1, Math.round(e.dmg * (0.8 + w.rng.next() * 0.4))), u, 'burn');
      } else spellHit(w, u, f, e.dmg, 'burn');
    }
    if (isColonist(u)) gainXp(u, w, 'melee', 100);
    return true;
  }
  return false;
}

/** けがの重さ（傷の合計） */
const isDown = (o: object) => !!(o as { downed?: boolean }).downed || ('state' in o && (o as { state: string }).state !== 'raid' && 'group' in o);
const woundSum = (u: { health: { injuries: { dmg: number }[] } }) => u.health.injuries.reduce((s, i) => s + i.dmg, 0);

/**
 * 戦闘中の自動使用（tryCombatSpell から）: セルフヒール（けががあれば）→ セイントガード（敵にいちばん近い味方）
 * → ノックアウェイ（まわりに敵2人以上・住人なし）→ ホーリーチャージ（少し離れた敵のとなりへ。近接で戦う者だけ）。始めたら true
 */
export function tryPaladinInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  const d = dist(u, foe);
  if (m.spells.selfheal?.auto && woundSum(u) >= 10 && !cannotCast(u, w, 'selfheal') && beginCast(u, w, 'selfheal')) return true;
  if (m.spells.saintguard?.auto && !cannotCast(u, w, 'saintguard')) {
    const range = saintguardEffect(profOf(m, 'saintguard')).range;
    const mine = isColonist(u);
    const pool: (Unit | Animal)[] = mine ? [...w.colonists, ...w.animals.filter((a) => a.tame && !a.gone)] : w.enemies.filter((e) => e.state === 'raid' && !e.gone);
    const pick = pool
      .filter((o) => !isDown(o) && !buffOf(o as Buffed, 'shield', w.tick) && dist(o, foe) <= 4 && (o === (u as unknown) || (dist(u, o) <= range && hasLOS(w, u, o))))
      .sort((a, b) => dist(a, foe) - dist(b, foe))[0];
    if (pick && beginCast(u, w, 'saintguard', { id: pick.id, x: pick.x, y: pick.y })) return true;
  }
  if (m.spells.knockaway?.auto && !cannotCast(u, w, 'knockaway')) {
    const r = knockEffect(profOf(m, 'knockaway')).radius;
    const inR = (o: { x: number; y: number }) => Math.abs(o.x - u.x) <= r && Math.abs(o.y - u.y) <= r;
    const foes = foesAll(w, u).filter((f) => !(f as { gone?: boolean }).gone && !isDown(f) && inR(f)).length;
    const friends = (isColonist(u) ? w.colonists : w.enemies.filter((e) => e.state === 'raid')).some((o) => o !== u && !isDown(o) && inR(o));
    if (foes >= 2 && !friends && beginCast(u, w, 'knockaway')) return true;
  }
  if (m.spells.holycharge?.auto && !cannotCast(u, w, 'holycharge') && statsOf(u).role === 'melee') {
    const range = holyEffect(profOf(m, 'holycharge')).range;
    if (d > 3 && d <= range + 1) {
      let best: [number, number] | null = null, bd = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = foe.x + dx, y = foe.y + dy;
          if ((!dx && !dy) || !w.inBounds(x, y) || holySpotProblem(w, u, x, y)) continue;
          const s = { x, y };
          const dd = dist(u, s);
          if (dd > range || !hasLOS(w, u, s) || dd >= bd) continue;
          (bd = dd), (best = [x, y]);
        }
      }
      if (best && beginCast(u, w, 'holycharge', { x: best[0], y: best[1] })) return true;
    }
  }
  return false;
}
/** 自動で使う聖騎士の魔法の射程（ホーリーチャージ。近接で戦う者だけ） */
export function paladinAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m?.spells.holycharge?.auto || statsOf(u).role !== 'melee') return 0;
  return holyEffect(profOf(m, 'holycharge')).range;
}
/** 戦闘でないときの自動使用: セルフヒール（けがをしていれば）。始めたら true */
export function tryAutoPaladin(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m?.spells.selfheal?.auto) return false;
  const me = u as unknown as Unit;
  if (!hurt(me.health) || !me.health.injuries.length) return false;
  return !cannotCast(u, w, 'selfheal') && beginCast(u, w, 'selfheal');
}
