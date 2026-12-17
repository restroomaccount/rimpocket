/**
 * 付与術士の魔法（パワー・ガード・クイック・レストレス・インビンシブル）。効果は状態効果（buffs）として持たせ、
 * Buff.power には熟練度を入れて、効く量は data/spells の効果関数で決める。
 * - 範囲の魔法は使う人の側の味方だけ（住人側: 住人と家畜 / 襲撃者側: 襲撃者）
 * - レストレス・インビンシブルは誰にでも（ally 対象）
 * - 状態効果の切れたものは tickHealing が毎秒掃除するので、ここでは tick を見ずに読む
 * - 自動使用（ユーザー決定: 使えるときはいつでも味方に）: かかっていない味方がいれば使う。インビンシブルは近くに敵がいる味方だけ
 */
import { overlordMove } from './majin';
import { wolfCd, wolfMove } from './inu';
import { TICKS_PER_HOUR } from '../core/time';
import {
  AURA_SPELLS, TICKS_PER_SEC, auraEffect, guardEffect, invincibleEffect, powerEffect, quickEffect, restlessEffect, spellRange,
} from '../data/spells';
import type { Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { dist, hasLOS } from './combat';
import { isRaider, type Enemy } from './enemies';
import { anyPawn, type HealPawn } from './healing';
import { beginCast, cannotCast, profOf, type Mage } from './magic';
import type { Colonist } from './types';
import { deathlessTaken } from './necro';
import { armoredMult } from './heavy';
import { fortuneCarry, fortuneDmg, fortuneMove } from './astro';
import type { World } from './world';
import { possessCd, possessMove } from './blade';
import { orderCooldown, orderDmg, orderMove, orderTaken } from './command';
import { rallyTaken, rallyUp } from './human';
import { inspFight, type Inspiration } from './inspiration';

/** 効いている付与の熟練度（なければ undefined。切れたものは毎秒掃除される） */
function enchantP(u: Buffed, key: string): number | undefined {
  return u.buffs?.find((b) => b.key === key)?.power;
}
/** 与ダメージの倍率（パワー） */
export function powerMult(u: Buffed): number {
  const p = enchantP(u, 'power');
  return (p === undefined ? 1 : 1 + powerEffect(p).dmg) * fortuneDmg(u) * orderDmg(u) * rallyUp(u) * inspFight(u as { insp?: Inspiration }); // 闘志のひらめき・不屈の奮起・ 占い（勝負運）・アタックオーダーも重ねて効く
}
/** 運搬の上乗せ（kg） */
export function powerCarry(u: Buffed): number {
  const p = enchantP(u, 'power');
  return (p === undefined ? 0 : powerEffect(p).carry) + fortuneCarry(u); // 占い（金運）
}
/** 受けるダメージの倍率（ガード・インビンシブル） */
export function guardMult(u: Buffed): number {
  if (enchantP(u, 'invincible') !== undefined || u.buffs?.some((b) => b.key === 'stop')) return 0; // ストップ中は時間の外
  const p = enchantP(u, 'guard');
  return (p === undefined ? 1 : 1 - guardEffect(p).cut) * deathlessTaken(u) * armoredMult(u as { magic?: import('./magic').MagicState }) * orderTaken(u) * rallyTaken(u); // 不屈の奮起・ デスレスナイト・アームド・ディフェンスオーダーも重ねて効く
}
/** 移動の倍率・攻撃の間隔の倍率（クイック） */
export function quickMove(u: Buffed): number {
  const p = enchantP(u, 'quick');
  return (p === undefined ? 1 : 1 + quickEffect(p).move) * fortuneMove(u) * orderMove(u) * possessMove(u) * rallyUp(u) * wolfMove(u as never) * overlordMove(u); // 魔王の威光・ // 群狼（移動+・疾走・遠吠え・狼化）・不屈の奮起・ 占い（吉）・ワークオーダー・ライトポゼッション
}
export function quickCooldown(u: Buffed): number {
  const p = enchantP(u, 'quick');
  return (p === undefined ? 1 : 1 - quickEffect(p).atk) * orderCooldown(u) * possessCd(u) * wolfCd(u); // 遠吠え・狼化・アタックオーダー・ライトポゼッション
}
/** 欲求が減らない（レストレス） */
export function restless(u: Buffed): boolean {
  return enchantP(u, 'restless') !== undefined;
}
export function invincible(u: Buffed): boolean {
  return enchantP(u, 'invincible') !== undefined;
}

const isEnemyP = (u: HealPawn): u is Enemy => 'state' in u && 'group' in u;

/** 使う人の側の味方（範囲の魔法・自動使用の相手） */
function sideAllies(w: World, u: Mage): HealPawn[] {
  if ('needs' in u) return [...w.colonists, ...w.animals.filter((a: Animal) => a.tame && !a.gone)];
  return w.enemies.filter((e) => !e.gone && e.state === 'raid' && isRaider(e));
}

/** 付与術士の魔法の効果（applySpell から）。かけられなければ false */
export function applyEnchantSpell(u: Mage, w: World, key: string, p: number, t: { id?: number; x: number; y: number }): boolean {
  if (AURA_SPELLS.includes(key)) {
    const a = auraEffect(p);
    for (const f of sideAllies(w, u)) {
      if (Math.abs(f.x - t.x) > a.radius || Math.abs(f.y - t.y) > a.radius) continue;
      addBuff(f, key, w.tick, Math.round(a.hours * TICKS_PER_HOUR), p);
    }
    w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'spell', until: w.tick + 40, r: a.radius });
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
    return true;
  }
  const f = anyPawn(w, t.id);
  if (!f) return false;
  if (key === 'restless') addBuff(f, 'restless', w.tick, Math.round(restlessEffect(p).hours * TICKS_PER_HOUR), p);
  else if (key === 'invincible') addBuff(f, 'invincible', w.tick, Math.round(invincibleEffect(p).secs * TICKS_PER_SEC), p);
  else return false;
  f.emote = { text: key === 'restless' ? '☕元気いっぱい' : '🌟無敵', until: w.tick + 90 };
  w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'spell', until: w.tick + 40, r: 0.6 });
  return true;
}

/** その味方の近くに敵がいるか（インビンシブルの自動使用） */
function inDanger(w: World, f: HealPawn, side: boolean): boolean {
  const foes: { x: number; y: number }[] = side ? w.enemies.filter((e) => !e.gone && e.state === 'raid') : w.colonists.filter((c) => !c.downed);
  return foes.some((e) => Math.abs(e.x - f.x) <= 8 && Math.abs(e.y - f.y) <= 8);
}

/** 付与術士の魔法の自動使用。始めたら true */
export function tryAutoEnchant(u: Mage, w: World): boolean {
  const m = u.magic;
  if (!m) return false;
  const colony = 'needs' in u;
  const allies = sideAllies(w, u).filter((f) => !(f as { downed?: boolean }).downed && !(isEnemyP(f) && f.state !== 'raid'));
  for (const key of ['invincible', 'quick', 'guard', 'power', 'restless']) {
    if (!m.spells[key]?.auto || cannotCast(u, w, key)) continue;
    const range = spellRange(key, profOf(m, key));
    const ok = (f: HealPawn) => !f.buffs?.some((b) => b.key === key) && (f === (u as unknown) || (dist(u, f) <= range && hasLOS(w, u, f)));
    let pick: HealPawn | undefined;
    if (key === 'invincible') pick = allies.find((f) => ok(f) && inDanger(w, f, colony));
    else if (key === 'restless') {
      // 欲求のある住人だけ。いちばん減っている人から
      const cs = allies.filter((f): f is Colonist => 'needs' in f && ok(f) && !f.asleep);
      cs.sort((a, b) => Math.min(a.needs.food, a.needs.rest, a.needs.joy) - Math.min(b.needs.food, b.needs.rest, b.needs.joy));
      pick = cs[0];
    } else pick = ok(u as unknown as HealPawn) ? (u as unknown as HealPawn) : allies.find(ok); // 自分が中心だと周りもかかる
    if (pick && beginCast(u, w, key, { id: pick.id, x: pick.x, y: pick.y })) return true;
  }
  return false;
}
