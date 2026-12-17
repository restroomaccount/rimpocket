import { ryujinMelee, scaleArmor } from './ryujin';
import { overlordDmg } from './majin';
import { shoreAcc, shoreDmg, wetGuard } from './moyo';
import { speciesBody } from '../data/species';
import { wolfMelee, wolfStrike } from './inu';
import { aimMult, nightShot, usagiAcc, usagiCd, usagiRange, usagiSureHit } from './usagi';
import { FISTS, GEAR_BY_KEY, gearOf, type GearDef, type Role } from '../data/gear';
import { quality } from '../data/quality';
import { ENEMY_BY_KEY } from '../data/enemies';
import type { Aim, Colonist, Thing } from './types';
import type { Enemy } from './enemies';
import type { World } from './world';
import { gainXp } from './colonist';
import { hurtAnimal, type Animal } from './animals';
import { ANIMAL_BY_KEY } from '../data/animals';
import { SKY_BY_KEY } from '../data/weather';
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { boostOf } from './magic';
import { powerMult, quickCooldown, quickMove } from './enchant';
import { hasTrait, traitMagicMult, traitMoveMult } from './traits';
import { curseAcc, curseDmg, curseMove } from './necro';
import { blastMove } from './blast';
import { enhanceCd, imbueStrike } from './sword';
import { PART_BY_KEY, armMult, eyeMult, hpPct, legMult, partName, type WoundKind } from './health';

import { parried } from './paladin';
import { shadeAcc } from './shadow';
export type Unit = Colonist | Enemy;

/** 攻撃の間隔の倍率（戦闘をゆっくりにする。魔法の詠唱・守りの魔晶は別） */
export const COMBAT_CD_MULT = 1.2;
/** 命中率の倍率 */
export const COMBAT_ACC_MULT = 0.7;
/** 照準の長さ（攻撃の間隔に対する割合） */
export const AIM_SHARE = 1 / 3;
/** これより長く狙い続けなかったら（動いた・別のことをした）照準をやり直す */
const AIM_GAP = 30;

/**
 * 照準: 攻撃できる（クールダウンが明けた・届く）ときに毎 tick 呼ぶ。はじめて呼ばれたら狙い始め、
 * 攻撃の間隔×AIM_SHARE たったら true（そこで攻撃する）。相手が変わったり、しばらく狙い続けなかったらやり直し
 */
export function aimed(w: World, u: { aim?: Aim }, target: { id: number; x: number; y: number }, cooldown: number): boolean {
  const a = u.aim;
  if (!a || a.id !== target.id || w.tick - a.seen > AIM_GAP) {
    const t = Math.max(1, Math.round(cooldown * AIM_SHARE * aimMult(u as never))); // 月の叡智: 狙う時間−30%
    u.aim = { id: target.id, until: w.tick + t, seen: w.tick, x: target.x, y: target.y };
    return false;
  }
  a.seen = w.tick;
  a.x = target.x;
  a.y = target.y;
  if (w.tick < a.until) return false;
  u.aim = undefined;
  return true;
}
/** 狙っている最中か（絵・移動の判断） */
export function aiming(w: World, u: { aim?: Aim }): boolean {
  return !!u.aim && w.tick - u.aim.seen <= AIM_GAP;
}
export const isColonist = (u: Unit): u is Colonist => 'needs' in u;

export interface CombatStats {
  role: Role;
  weaponName: string;
  damage: number;
  range: number;
  cooldown: number;
  accuracy: number;
  armor: number;
  evasion: number;
  moveMult: number;
  /** 与える怪我の種類（住人が受けるとき） */
  wound: WoundKind;
}

/** 武器・攻撃の種類から怪我の種類を決める（魔法=やけど、鈍器・素手・体当たり=打撲、刃物・矢・牙=切り傷） */
function woundOf(role: Role, weapon: string | null, def?: string): WoundKind {
  if (role === 'magic') return 'burn';
  if (weapon) return (weapon === 'fists' ? FISTS : GEAR_BY_KEY[weapon])?.dmgType === 'blunt' ? 'bruise' : 'cut';
  return def === 'slime' ? 'burn' : def === 'ogre' ? 'bruise' : 'cut';
}

/** 防具の守りの上限（ダメージを減らす割合。品質の良いアダマンの鎧でもこれ以上は減らない） */
export const ARMOR_CAP = 0.85;
const ROLE_SKILL = { melee: 'melee', ranged: 'shooting', magic: 'magic' } as const;

/** 装備とスキルから戦闘能力を計算 */
export function statsOf(u: Unit): CombatStats {
  if (isColonist(u)) {
    const wq = u.gear.weapon;
    const wd: GearDef = wq ? gearOf(wq) : FISTS;
    const ad = u.gear.armor ? gearOf(u.gear.armor) : null;
    const xd = u.gear.accessory ? GEAR_BY_KEY[u.gear.accessory.def] : null;
    const role = wd.role ?? 'melee';
    const lv = u.skills[ROLE_SKILL[role]].level;
    const wp = quality(wq?.q).weapon;
    const hd = u.gear.head ? gearOf(u.gear.head) : null;
    const magic = role === 'magic' ? (xd?.magicMult ?? 1) * (hd?.magicMult ?? 1) : 1;
    const h = u.health;
    // 特性: 魔力感受性・格闘家・慎重な射手・早撃ち・身軽・足の速さ
    const tMagic = role === 'magic' ? traitMagicMult(u) : 1;
    let tAcc = 1, tCd = 1;
    if (role === 'melee' && hasTrait(u, 'brawler')) tAcc = 1.15;
    if (role === 'ranged' && hasTrait(u, 'carefulShooter')) (tAcc = 1.15), (tCd = 1.25);
    if (role === 'ranged' && hasTrait(u, 'triggerHappy')) (tAcc = 0.85), (tCd = 0.75);
    const boost = boostOf(u); // 身体強化
    return {
      role,
      weaponName: wd.name,
      damage: wd.damage! * wp * (0.9 + lv * 0.02) * magic * tMagic * armMult(h) * (boost && role === 'melee' ? 1 + boost.melee : 1) * (role === 'melee' ? (speciesBody(u).melee ?? 1) * ryujinMelee(u) * wolfMelee(u) : 1) * powerMult(u) * curseDmg(u),
      range: wd.range! + (role === 'ranged' ? usagiRange(u) : 0), // 月の叡智・月光の眼
      cooldown: Math.round(wd.cooldown! * tCd * quickCooldown(u) * (role === 'melee' ? enhanceCd(u) : 1) * (role === 'ranged' ? usagiCd(u) : 1) * COMBAT_CD_MULT),
      accuracy: Math.min(0.98, wd.accuracy! * (0.75 + lv * 0.025) * tAcc * (role === 'ranged' ? (speciesBody(u).rangedAcc ?? 1) * usagiAcc(u) : 1)) * eyeMult(h) * curseAcc(u) * COMBAT_ACC_MULT,
      armor: Math.min(ARMOR_CAP, scaleArmor(u, (ad?.armor ?? 0) * quality(u.gear.armor?.q).armor)), // 鱗の天然の防具（竜の血）
      evasion: xd?.evasion ?? 0,
      moveMult: (ad?.moveMult ?? 1) * (xd?.moveMult ?? 1) * legMult(h) * traitMoveMult(u) * (1 + (boost?.move ?? 0)) * quickMove(u) * curseMove(u) * blastMove(u),
      wound: woundOf(role, wq?.def ?? 'fists'),
    };
  }
  const d = ENEMY_BY_KEY[u.def];
  const wd = u.weapon ? gearOf({ def: u.weapon, stuff: u.weaponStuff }) : null;
  // 武器も素の攻撃もない人型（武器を落とした襲撃者など）は素手
  const atk = wd ? { damage: wd.damage!, range: wd.range!, cooldown: wd.cooldown!, accuracy: wd.accuracy! * 0.85 } : d.attack ?? { damage: FISTS.damage!, range: FISTS.range!, cooldown: FISTS.cooldown!, accuracy: FISTS.accuracy! * 0.85 };
  const boost = boostOf(u);
  const erole = wd?.role ?? 'melee';
  return {
    role: erole,
    weaponName: wd?.name ?? 'きば・体当たり',
    ...atk,
    range: atk.range + (erole === 'ranged' ? usagiRange(u) : 0),
    damage: atk.damage * (boost && erole === 'melee' ? 1 + boost.melee : 1) * (erole === 'melee' ? wolfMelee(u) : 1) * powerMult(u) * curseDmg(u),
    accuracy: atk.accuracy * (erole === 'ranged' ? usagiAcc(u) : 1) * curseAcc(u) * COMBAT_ACC_MULT,
    cooldown: Math.round(atk.cooldown * quickCooldown(u) * (erole === 'melee' ? enhanceCd(u) : 1) * (erole === 'ranged' ? usagiCd(u) : 1) * COMBAT_CD_MULT),
    armor: u.armor ? gearOf({ def: u.armor, stuff: u.armorStuff }).armor ?? 0 : 0,
    evasion: 0,
    moveMult: (1 + (boost?.move ?? 0)) * quickMove(u) * curseMove(u) * blastMove(u),
    wound: woundOf(wd?.role ?? 'melee', u.weapon, u.def),
  };
}

export function hpOf(u: Unit): number {
  return isColonist(u) ? u.needs.hp : hpPct(u.health);
}
export function maxHpOf(_u: Unit): number {
  return 100;
}
export function isDown(u: Unit): boolean {
  return isColonist(u) ? u.downed : u.state === 'downed' || u.state === 'prisoner';
}
export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 射線をさえぎるマスか（壁・扉・自然の岩壁。家具・木・水はさえぎらない） */
export function blocksSight(w: World, i: number): boolean {
  if (TERRAINS[w.map.tiles[i]].hp) return true;
  const m = w.mainGrid[i];
  if (!m) return false;
  const th = w.things.get(m);
  if (!th || th.bp) return false;
  const d = THING_BY_KEY[th.def];
  return d.category === 'structure' && (d.blocks || th.def === 'door');
}

/**
 * 射線が通っているか: マスの中心どうしを結ぶ直線（Bresenham）の途中のマスに、さえぎる物がないか。
 * となり（射程1.5以内）は常に通る。撃つ側・撃たれる側のマスは見ない
 */
export function hasLOS(w: World, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y);
  if (dx <= 1 && -dy <= 1) return true;
  const sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    const e2 = 2 * err;
    if (e2 >= dy) (err += dy), (x += sx);
    if (e2 <= dx) (err += dx), (y += sy);
    if (x === b.x && y === b.y) return true;
    if (blocksSight(w, w.idx(x, y))) return false;
  }
}

/** 射程内で、射線も通っているか */
export function inReach(w: World, a: { x: number; y: number }, b: { x: number; y: number }, range: number): boolean {
  return dist(a, b) <= range && hasLOS(w, a, b);
}

/** 遠距離（射撃・魔法）の命中の天気による倍率。近接は変わらない */
export function rangedSky(w: World, role: string): number {
  return role === 'melee' ? 1 : skyAccuracy(w);
}
/**
 * 暗さによる遠距離の命中の倍率（ユーザー決定: 攻撃する側ではなく、狙われる側のまわりの明るさで決まる）。
 * 明るさ DARK_ACC_FULL 以上で1、真っ暗で DARK_ACC_MIN。近接は下がらない。夜目の種族（ミャオ）と月の叡智 Lv30 は下がらない
 */
export const DARK_ACC_MIN = 0.6;
export const DARK_ACC_FULL = 0.5;
export function darkAcc(w: World, a: Unit | null, t: { x: number; y: number }, role: string): number {
  if (role === 'melee') return 1;
  if (a && ((isColonist(a) && speciesBody(a).nightVision) || nightShot(a))) return 1;
  const l = w.lightAt(w.idx(t.x, t.y));
  return l >= DARK_ACC_FULL ? 1 : DARK_ACC_MIN + (1 - DARK_ACC_MIN) * (l / DARK_ACC_FULL);
}
export function skyAccuracy(w: World): number {
  return SKY_BY_KEY[w.sky.kind].accuracy;
}

/** 攻撃1回。命中判定 → ダメージ → HP0でダウン */
export function attack(w: World, a: Unit, t: Unit): void {
  const sa = statsOf(a), st = statsOf(t);
  a.cooldown = sa.cooldown;
  if (isColonist(t)) (t.hitBy = a.id), (t.hitAt = w.tick); // 無関心の住人の反撃
  w.effects.push({ x1: a.x, y1: a.y, x2: t.x, y2: t.y, kind: sa.role, until: w.tick + 14 });
  if (isColonist(a)) {
    const sk = ROLE_SKILL[sa.role];
    gainXp(a, w, sk, 100); // 敵への攻撃1回
  }
  const nimble = sa.role === 'melee' && isColonist(t) && hasTrait(t, 'nimble') ? 0.15 : 0; // 身軽
  const shade = sa.role === 'melee' ? 1 : shadeAcc(w, a, t); // シェイドスワンプ（潜影兵）
  // 暗さ（狙われる側のまわりの明るさ）・望月（ほぼ必中）
  const hitP = sa.accuracy * shoreAcc(w, a) * rangedSky(w, sa.role) * darkAcc(w, a, t, sa.role) * shade * (1 - st.evasion) * (1 - nimble);
  if (w.rng.next() > (sa.role === 'ranged' ? Math.max(hitP, usagiSureHit(a, w.tick)) : hitP)) {
    t.emote = { text: 'ミス', until: w.tick + 40 };
    return;
  }
  if (sa.role !== 'magic' && parried(w, t, sa.role === 'ranged')) return; // パリィ（聖騎士）
  const armor = sa.role === 'magic' ? st.armor * 0.5 : st.armor;
  const sens = sa.role === 'magic' && isColonist(t) ? traitMagicMult(t) : 1; // 魔力感受性
  const dmg = Math.max(1, Math.round(sa.damage * wolfStrike(w, a, t, sa.role === 'melee') * shoreDmg(w, a) * wetGuard(w, t) * overlordDmg(a) * (1 - armor) * sens * (0.8 + w.rng.next() * 0.4))); // 群れ・夜の牙・群れ狩り
  t.emote = { text: `-${dmg}`, until: w.tick + 40 };
  if (isColonist(t)) {
    const r = w.hurtColonist(t, dmg, sa.wound);
    if (r.lost) t.emote = { text: `-${dmg} ${PART_BY_KEY[r.part].name}を失った`, until: w.tick + 120 };
  } else {
    const r = w.hurtEnemy(t, dmg, sa.wound);
    if (r.lost && !r.fatal) t.emote = { text: `-${dmg} ${partName(t.health, r.part)}`, until: w.tick + 120 };
  }
  imbueStrike(w, a, t, sa); // エンチャント（魔剣士）
}

/** 住人・敵が動物を攻撃する（狩猟・反撃してきた動物との戦い）。小さい動物は少し当たりにくい */
export function attackAnimal(w: World, u: Unit, a: Animal, xp = 30): void {
  const s = statsOf(u);
  u.cooldown = s.cooldown;
  w.effects.push({ x1: u.x, y1: u.y, x2: a.x, y2: a.y, kind: s.role, until: w.tick + 14 });
  if (isColonist(u)) gainXp(u, w, ROLE_SKILL[s.role], xp);
  const small = ANIMAL_BY_KEY[a.def].size < 0.25 ? 0.8 : 1;
  if (w.rng.next() > s.accuracy * shoreAcc(w, u) * rangedSky(w, s.role) * darkAcc(w, u, a, s.role) * small) {
    a.emote = { text: 'ミス', until: w.tick + 40 };
    if (!a.tame && (a.angryUntil ?? 0) <= w.tick) a.fleeUntil = w.tick + 300;
    return;
  }
  hurtAnimal(w, a, Math.max(1, Math.round(s.damage * wolfStrike(w, u, a, s.role === 'melee') * shoreDmg(w, u) * overlordDmg(u) * (0.8 + w.rng.next() * 0.4))), u, s.wound);
  imbueStrike(w, u, a, s); // エンチャント（魔剣士）
}

/** 守りの魔晶の一撃（魔法なので防具は半分だけ効く） */
export const GUARD_SHOT = { damage: 18, accuracy: 0.8 };
export function guardShot(w: World, th: Thing, t: Enemy): void {
  w.effects.push({ x1: th.x, y1: th.y - 0.3, x2: t.x, y2: t.y, kind: 'guard', until: w.tick + 16 });
  if (w.rng.next() > GUARD_SHOT.accuracy * skyAccuracy(w) * darkAcc(w, null, t, 'magic')) {
    t.emote = { text: 'ミス', until: w.tick + 40 };
    return;
  }
  const armor = statsOf(t).armor * 0.5;
  const dmg = Math.max(1, Math.round(GUARD_SHOT.damage * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
  t.emote = { text: `-${dmg}`, until: w.tick + 40 };
  w.hurtEnemy(t, dmg, 'burn');
}
