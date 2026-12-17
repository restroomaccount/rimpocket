import { tideMove } from './moyo';
import { boostOf, rollOutsiderMagic, tickCast, tickMagic, toggleSpell, cancelCast, type MagicState } from './magic';
import { bewitched } from './kitsune';
import { slowed, tryCombatSpell } from './spellcast';
import { buffPower, type Buff } from './buffs';
import { gravityMult } from './nature';
import { quickMove } from './enchant';
import { curseMove, deathlessHeal } from './necro';
import { autorepairMult } from './heavy';
import { blastMove } from './blast';
import { turretNear } from './astro';
import { GOLEM_TAUNT } from './summon';
import { SLOW_MULT } from '../data/spells';
import { genderFromSeed, rollLook } from './looks';
import { Rng, hashString } from '../core/rng';
import { SKILLS } from '../data/work';
import { rollBio } from './bio';
import { rollTraitsWith } from './traits';
import { dressStarter } from './apparel';
import { BANDIT_NAMES, ENEMY_BY_KEY, RAID_TYPES } from '../data/enemies';
import { THING_BY_KEY, maxHp } from '../data/things';
import { findPath, type PathGrid } from './pathfind';
import type { Aim, ItemStack, Thing } from './types';
import { TICKS_PER_DAY } from '../core/time';
import { aimed, attack, attackAnimal, dist, inReach, statsOf } from './combat';
import type { World } from './world';
import { newColonist } from './world';
import type { Colonist } from './types';
import type { Animal } from './animals';
import { addThought } from './colonist';
import { addOpinion } from './social';
import { FACTION_BY_KEY, itemValue } from '../data/factions';
import { ITEM_BY_KEY } from '../data/items';
import { corpseKey } from '../data/items';
import { enemyPoints, threatPoints } from './wealth';
import { DOWN_PAIN, painBonus, easeHealth, healthDown, hpPct, newHealth, tickHealth, type Health } from './health';
import { carryOfBuild, invAdd, invDrop, invMass } from './inventory';
import { EAT_TICKS, HUNGRY_AT, STARVE_MOVE, STARVING, eatFromInv, edibleIndex, idRand, nightTime, tickOutsiderNeeds, wakeTime } from './outsider';
import { grazeRate } from './animals';
import { TERRAINS } from '../data/terrain';

/** 敵が死んだら死体を残す（人型は人の死体、魔物は魔物の死体。スライムは残らない） */
export function enemyCorpse(w: World, e: Enemy): void {
  const d = ENEMY_BY_KEY[e.def];
  if (!d.humanoid) return w.dropCorpse(e.x, e.y, corpseKey(e.def));
  const species = e.species ?? 'inu';
  w.dropCorpse(e.x, e.y, 'corpse_human', e.name, 0, { look: rollLook(w.seed, e.id, species, genderFromSeed(w.seed, e.id)), species });
}

export type EnemyState = 'raid' | 'downed' | 'flee' | 'prisoner';

export interface Enemy {
  /** 重ならないようにずらされて歩いている（src/sim/stand.ts） */
  nudge?: boolean;
  /** 攻撃の照準（src/sim/combat.ts の aimed） */
  aim?: Aim;
  /** インベントリ（持ち物。src/sim/inventory.ts） */
  inv?: ItemStack[];
  id: number;
  def: string;
  name: string;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  moveProgress: number;
  stepTicks: number;
  path: number[];
  /** 体（部位ごとの怪我・出血） */
  health: Health;
  /** 魔法・ジョブ（まれに持つ。src/sim/magic.ts） */
  magic?: MagicState;
  /** 鈍足（フリーズ）が切れる tick */
  slowUntil?: number;
  /** 時間つきの状態効果（src/sim/buffs.ts） */
  buffs?: Buff[];
  /** 壁破り: 壊しに行く物（扉・壁・家具）と、そのマス */
  breachId?: number;
  breachTile?: number;
  /** 飢えている日数（3日で力尽きる。src/sim/outsider.ts） */
  starve?: number;
  weapon: string | null;
  /** 武器・防具の材質（省略は既定の材質） */
  weaponStuff?: string;
  armorStuff?: string;
  /** ヒドゥンハンドで落とした武器（拾いに行く） */
  dropped?: string;
  armor: string | null;
  state: EnemyState;
  group: number;
  targetId: number;
  cooldown: number;
  bleedAt: number;
  recoverAt: number;
  tended: boolean;
  captureWanted: boolean;
  /** トドメを刺す指定（ダウン中） */
  finishWanted?: boolean;
  carriedBy: number;
  bedId: number;
  leaveAt: number;
  emote: { text: string; until: number } | null;
  gone?: boolean;
  looted?: boolean; // 魔石を落とし済み
  /** 住人も家畜も全員倒れたので、物資を奪って帰る（人型の襲撃者のみ） */
  steal?: boolean;
  /** 奪いに行くアイテムのマス */
  lootTile?: number;
  // ---- M4b: 所属・捕虜 ----
  species?: string;
  faction?: string;
  resistance?: number; // 勧誘への抵抗（0で勧誘できる）
  pmode?: PrisonerMode;
  nextChatAt?: number;
  // ---- 満腹・睡眠（src/sim/outsider.ts。SAVE_VERSION 53。v52 までの捕虜の満腹 pfood は food に） ----
  /** 満腹度 0..1 */
  food?: number;
  /** 睡眠 0..1（0になるとその場で眠り込む） */
  rest?: number;
  /** 眠っている（攻撃される・近くの爆発で目を覚ます） */
  asleep?: boolean;
  /** 食べ終わる tick */
  eatUntil?: number;
  /** 食べに向かっている死体のマス（肉を食べる魔物） */
  mealTile?: number;
}

export type PrisonerMode = 'recruit' | 'hold' | 'release';

export interface RaidGroup {
  name: string;
  total: number;
  active: boolean;
  /** 全員倒れて物資を奪われた */
  stole?: boolean;
}

const TICKS_PER_TILE = 20;

/** 1回の襲撃の敵の数の上限（重さのため） */
export const MAX_RAIDERS = 24;

/**
 * 襲撃を起こす。points（脅威ポイント）を予算に、種類の顔ぶれを順に、武器・防具込みのコストで使い切るまで加える
 * （予算の1割までははみ出してよい。最低1体）。省略時はいまの脅威ポイント。
 * size を指定すると、ポイントではなく「体分」（強い敵は weight ぶん）で数える（デバッグ・テスト用）
 */
export function spawnRaid(w: World, typeKey?: string, size?: number, points?: number): number {
  const type = typeKey ? RAID_TYPES.find((r) => r.key === typeKey)! : w.rng.pick(RAID_TYPES);
  const budget = size ?? points ?? threatPoints(w).total;
  const side = w.rng.int(4);
  const group = w.nextId++;
  let spawned = 0;
  const used = new Set(w.enemies.map((e) => e.name));
  for (let k = 0, spent = 0; spent < budget && k < MAX_RAIDERS * 2 && spawned < MAX_RAIDERS; k++) {
    const def = ENEMY_BY_KEY[type.members[k % type.members.length]];
    // 定義の武器・防具は「キー:材質」と書ける（sword:iron）
    const [weapon = null, weaponStuff] = def.weapons ? w.rng.pick(def.weapons).split(':') : [];
    const [armor = null, armorStuff] = def.armorChance && w.rng.next() < def.armorChance ? (def.armors ? w.rng.pick(def.armors) : 'coat').split(':') : [];
    const cost = size !== undefined ? def.weight ?? 1 : enemyPoints(def.key, weapon, armor, weaponStuff, armorStuff);
    if (size === undefined && spawned > 0 && spent + cost > budget * 1.1) break;
    spent += cost;
    const entry = w.edgeTile(side);
    if (entry === null) continue;
    const [x, y] = w.xy(entry);
    const name = def.humanoid ? BANDIT_NAMES.find((nm) => !used.has(nm)) ?? `${def.name}${k + 1}` : def.name;
    const faction = def.humanoid ? 'kurozume' : undefined;
    used.add(name);
    w.enemies.push({
      id: w.nextId++, def: def.key, name, x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
      health: newHealth(def.body, def.bodySize),
      weapon, armor,
      ...(weaponStuff ? { weaponStuff } : {}),
      ...(armorStuff ? { armorStuff } : {}),
      state: 'raid', group, targetId: 0, cooldown: 60, bleedAt: 0, recoverAt: 0, tended: false,
      captureWanted: false, carriedBy: 0, bedId: 0, leaveAt: w.tick + TICKS_PER_DAY, emote: null,
      ...(faction ? { faction, species: w.rng.pick(FACTION_BY_KEY[faction].species) } : {}),
    });
    // 満腹・睡眠はばらばら（乱数を消費しないよう ID から決める）
    const ne = w.enemies[w.enemies.length - 1];
    ne.food = 0.45 + 0.5 * idRand(w, ne.id, 'food');
    ne.rest = 0.3 + 0.7 * idRand(w, ne.id, 'rest');
    // 人型はまれにジョブを持つ（身体強化を覚えていれば最初からオン）
    if (def.humanoid) {
      const e = ne;
      invAdd(e, { def: RAIDER_FOOD, count: 1 + (e.id % 2) }); // 道中の食料 1〜2食（倒せば落とす）
      const magic = rollOutsiderMagic(w.rng, e.species);
      if (magic) {
        e.magic = magic;
        if (magic.spells.boost) toggleSpell(e, null, 'boost', true);
      }
    }
    spawned++;
  }
  if (spawned) {
    w.raidGroups[group] = { name: type.name, total: spawned, active: true };
    const msg = `⚔ ${type.name}が襲ってきた！（${spawned}体）`;
    w.onLog(msg);
    w.onRaid(msg);
  }
  return spawned;
}

function tickPrisoner(e: Enemy, w: World): void {
  // 夜はベッドで眠る
  if (!e.asleep && nightTime(w) && (e.rest ?? 1) < 0.9) e.asleep = true;
  else if (e.asleep && wakeTime(e, w)) e.asleep = false;
  // 解放: 歩けるくらい回復したら自分で帰っていく
  if (e.pmode === 'release' && hpPct(e.health) >= 30) {
    e.state = 'flee';
    e.bedId = 0;
    e.pmode = undefined;
    w.onLog(`捕虜の${e.name}を解放した`);
    if (e.faction) w.addGoodwill(e.faction, 15, '捕虜を解放した');
    w.version++;
  }
}

/** 人型の敵の素性（年齢・性別・誕生日・スキルと情熱・特性）。捕縛の判断に見せ、仲間になったらそのまま使う。
 * ワールドの乱数は使わず、シードと ID から毎回同じものを作る（保存しない） */
export interface Profile {
  gender: Colonist['gender'];
  age: number;
  birthday: number;
  skills: Colonist['skills'];
  traits: string[];
}
export function enemyProfile(w: World, e: Enemy): Profile {
  const rng = new Rng(hashString(`raider:${w.seed}:${e.id}`));
  const skills = {} as Colonist['skills'];
  for (const s of SKILLS) skills[s.key] = { level: rng.int(9), xp: 0 };
  const bio = rollBio(rng, { skills });
  return { ...bio, gender: genderFromSeed(w.seed, e.id), skills, traits: rollTraitsWith(rng) };
}

/** 捕虜が仲間になる */
export function recruitPrisoner(w: World, e: Enemy, by?: Colonist): Colonist {
  const c = newColonist(w, e.name, e.species ?? 'inu', e.x, e.y);
  // 見た目・素性（性別・年齢・スキル・特性）は捕虜のときのまま
  Object.assign(c, enemyProfile(w, e));
  c.look = rollLook(w.seed, e.id, c.species, c.gender);
  c.gear.weapon = null;
  if (e.magic) c.magic = structuredClone(e.magic); // ジョブと魔法はそのまま
  dressStarter(c, w.seed);
  // 怪我はそのまま引き継ぐ（住人の体の大きさは1）
  const size = e.health.size ?? 1;
  c.health = { injuries: e.health.injuries.map((i) => ({ ...i, dmg: i.dmg / size })), blood: e.health.blood, lost: { ...e.health.lost } };
  c.tended = !e.health.injuries.some((i) => i.tq === undefined);
  c.needs.hp = Math.max(1, Math.round(hpPct(c.health)));
  c.needs.food = Math.max(0.3, e.food ?? 0.5);
  c.needs.rest = Math.max(0.3, e.rest ?? 1);
  w.colonists.push(c);
  e.gone = true;
  e.bedId = 0;
  addThought(c, w, 'joinedColony');
  for (const o of w.colonists) if (o !== c) addThought(o, w, 'newMember');
  if (by) {
    addOpinion(c, by.id, 15);
    addOpinion(by, c.id, 10);
  }
  w.notice(`🎉 捕虜だった${e.name}が仲間になった！`);
  w.version++;
  return c;
}

/** ヒドゥンハンドで落とした武器を拾いに行く（6マス以内になければあきらめる）。動いた・拾ったら true */
function pickupWeapon(e: Enemy, w: World): boolean {
  const def = e.dropped!;
  if (e.weapon) return void delete e.dropped, false;
  let best = -1, bd = Infinity;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const x = e.x + dx, y = e.y + dy;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      if (w.items.get(i)?.def !== def) continue;
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < bd) (bd = d), (best = i);
    }
  }
  if (best < 0) return void delete e.dropped, false;
  if (best === w.idx(e.x, e.y) && e.moveProgress >= 1) {
    const got = w.takeItem(best, 1);
    e.weapon = def;
    if (got?.keep?.stuff) e.weaponStuff = got.keep.stuff;
    else delete e.weaponStuff;
    delete e.dropped;
    e.emote = { text: '🗡', until: w.tick + 60 };
    return true;
  }
  if (step(e, w)) return true;
  const p = w.path(w.idx(e.x, e.y), best, false, false);
  if (!p) return void delete e.dropped, false;
  e.path = p;
  return true;
}

/** 化かされた敵: となりのマスへふらふら歩く（攻撃しない） */
function bewitchedStep(e: Enemy, w: World): void {
  if (step(e, w)) return;
  const x = e.x + w.rng.int(3) - 1, y = e.y + w.rng.int(3) - 1;
  if ((x !== e.x || y !== e.y) && w.inBounds(x, y) && w.walkable(w.idx(x, y)) && w.rng.next() < 0.3) e.path = [w.idx(x, y)];
}

function step(e: Enemy, w: World): boolean {
  if (e.moveProgress < 1) {
    e.moveProgress = Math.min(1, e.moveProgress + (ENEMY_BY_KEY[e.def].speed * (1 + (boostOf(e)?.move ?? 0)) * (slowed(e, w.tick) ? SLOW_MULT : 1) * gravityMult(w, e.x, e.y) * tideMove(w, e) * quickMove(e) * curseMove(e) * blastMove(e) * ((e.food ?? 1) <= STARVING ? STARVE_MOVE : 1)) / e.stepTicks);
    return true;
  }
  if (!e.path.length || (e.buffs && blastMove(e) === 0)) return false; // 念じるで動けない
  const next = e.path[0];
  if (!w.canStep(next, false)) {
    e.path = [];
    return false;
  }
  e.path.shift();
  const [nx, ny] = w.xy(next);
  e.stepTicks = TICKS_PER_TILE * (nx !== e.x && ny !== e.y ? Math.SQRT2 : 1) * w.cost(next);
  e.fromX = e.x;
  e.fromY = e.y;
  e.x = nx;
  e.y = ny;
  e.moveProgress = 0;
  if (e.state === 'raid') springTrap(e, w, next);
  return true;
}

/** 罠を踏んだ */
function springTrap(e: Enemy, w: World, i: number): void {
  const th = w.mainAt(i);
  const trap = th && !th.bp ? THING_BY_KEY[th.def].trap : undefined;
  if (!th || !trap || (th.cool ?? 0) > w.tick) return;
  th.cool = w.tick + trap.rearm;
  const armor = e.armor ? statsOf(e).armor * 0.5 : 0;
  const dmg = Math.max(1, Math.round(trap.damage * (1 - armor) * (0.8 + w.rng.next() * 0.4)));
  e.emote = { text: `罠 -${dmg}`, until: w.tick + 50 };
  w.effects.push({ x1: e.x, y1: e.y, x2: e.x, y2: e.y, kind: 'trap', until: w.tick + 20 });
  w.version++;
  w.hurtEnemy(e, dmg, 'cut');
}

/** マップの外へ去る（奪った物があれば持ち去られる） */
function leaveMap(e: Enemy, w: World): void {
  e.gone = true;
  const loot = e.inv?.find((s) => s.stolen);
  if (loot) w.onLog(`${e.name}が${ITEM_BY_KEY[loot.def].name}×${loot.count}を持ち去った…`);
  delete e.inv;
}

/** 住人に倒されるなどして、奪った物をその場に落とす（ほかの持ち物は死んだときに落とす） */
export function dropStolen(e: Enemy, w: World): void {
  const inv = e.inv ?? [];
  for (let k = inv.length - 1; k >= 0; k--) if (inv[k].stolen) invDrop(w, e, k);
}
/** 奪った物を持っているか */
export function hasLoot(e: Enemy): boolean {
  return !!e.inv?.some((s) => s.stolen);
}

/** 住人が戦う相手か（襲撃中、または奪った物を持って逃げている） */
export function isRaider(e: Enemy): boolean {
  return e.state === 'raid' || (e.state === 'flee' && hasLoot(e));
}

/** 住人も家畜もみんな倒れているか（そもそも誰もいないときも） */
export function allDefendersDown(w: World): boolean {
  return w.colonists.every((c) => c.downed) && w.animals.every((a) => !a.tame || a.gone || a.downed);
}

/** 人型の襲撃者が持っている食料 */
export const RAIDER_FOOD = 'bread';
/** 一度に運べる重さ（kg）= 40×体格 */
const stealKg = (e: Enemy) => carryOfBuild(ENEMY_BY_KEY[e.def].build);
function stealCount(e: Enemy, def: string, count: number): number {
  return Math.min(count, Math.max(1, Math.floor((stealKg(e) - invMass(e)) / ITEM_BY_KEY[def].mass)));
}
function canSteal(w: World, i: number): boolean {
  const st = w.items.get(i);
  return !!st && ITEM_BY_KEY[st.def].group !== 'corpse';
}
/** 奪いに行く物を選ぶ（運べる分の値打ちが高く、近いもの。仲間と同じ物は狙わない） */
function pickLoot(e: Enemy, w: World): number | null {
  const taken = new Set(w.enemies.filter((o) => o !== e && o.steal && o.lootTile !== undefined).map((o) => o.lootTile!));
  let best: number | null = null, bs = 0;
  for (const [i, st] of w.items) {
    if (taken.has(i) || !canSteal(w, i)) continue;
    const [x, y] = w.xy(i);
    const v = itemValue(st.def, st.q ?? 0) * stealCount(e, st.def, st.count);
    const sc = v / (10 + Math.hypot(x - e.x, y - e.y));
    if (sc > bs) (bs = sc), (best = i);
  }
  return best;
}
/** 物資を奪う: いちばん良さそうな物のところへ行って拾い、マップの外へ持ち去る */
function stealStep(e: Enemy, w: World): void {
  if (hasLoot(e)) {
    e.state = 'flee';
    e.path = [];
    return;
  }
  if (step(e, w)) return;
  if (e.lootTile === undefined || !canSteal(w, e.lootTile)) {
    const i = pickLoot(e, w);
    if (i === null) {
      e.state = 'flee'; // もう奪う物がない
      e.lootTile = undefined;
      return;
    }
    e.lootTile = i;
    e.path = [];
  }
  const [tx, ty] = w.xy(e.lootTile);
  if (Math.max(Math.abs(tx - e.x), Math.abs(ty - e.y)) <= 1) {
    const st = w.items.get(e.lootTile)!;
    const got = w.takeItem(e.lootTile, stealCount(e, st.def, st.count));
    e.lootTile = undefined;
    if (got) {
      invAdd(e, { ...got, stolen: true });
      e.emote = { text: `${ITEM_BY_KEY[got.def].name}をいただき！`, until: w.tick + 150 };
      e.state = 'flee';
      e.path = [];
    }
    return;
  }
  const p = w.path(w.idx(e.x, e.y), e.lootTile, true, false);
  if (!p) {
    e.lootTile = undefined;
    e.state = 'flee'; // 取りに行けない（壁の中）。あきらめて帰る
    return;
  }
  e.path = p.slice(0, 8);
}

/** 襲撃者が狙っている相手（倒れていない住人・家畜。prey なら野生の動物も） */
function raidTargetById(w: World, id: number, prey = false): Colonist | Animal | undefined {
  if (!id) return undefined;
  const c = w.colonists.find((c) => c.id === id);
  if (c) return c.downed || c.carriedBy ? undefined : c;
  const a = w.animals.find((a) => a.id === id);
  return a && (a.tame || prey) && !a.downed && !a.gone ? a : undefined;
}

// ---------- 満腹・睡眠（src/sim/outsider.ts） ----------
/** おなかをすかせた肉食の魔物が動物を狙うときの、距離の割引（マス） */
const PREY_BIAS = 5;
/** 死体を探す広さ（マス） */
const MEAL_R = 7;
/** 肉食の魔物が死体を食べる時間 */
const CORPSE_EAT_TICKS = EAT_TICKS * 3;

/** おなかをすかせた肉食の魔物（動物も狙う） */
function preysOn(e: Enemy): boolean {
  return ENEMY_BY_KEY[e.def].diet === 'meat' && (e.food ?? 1) < HUNGRY_AT;
}

/** 満腹・睡眠・飢え（毎tick）。飢えて力尽きたら true */
function enemyNeeds(e: Enemy, w: World): boolean {
  const resting = e.state === 'downed' || !!e.carriedBy;
  if (resting) e.asleep = false;
  if (tickOutsiderNeeds(e, resting)) {
    const prisoner = e.state === 'prisoner';
    w.killEnemy(e, prisoner ? `捕虜の${e.name}は飢えで力尽きた…` : `${e.name}は飢えで力尽きた…`);
    if (prisoner && e.faction) w.addGoodwill(e.faction, -10, '捕虜が亡くなった');
    return true;
  }
  // スライムは肥えた地面で養分をとる
  if (ENEMY_BY_KEY[e.def].diet === 'graze' && w.tick % 30 === e.id % 30 && e.state !== 'prisoner') {
    if ((TERRAINS[w.map.tiles[w.idx(e.x, e.y)]].fertility ?? 0) > 0) e.food = Math.min(1, (e.food ?? 0) + grazeRate(w) * 30 * 1.5);
  }
  return false;
}

/** 襲撃中・逃走中: 眠っている（眠気が尽きたら眠り込む）・食べている間は true（ほかの行動をしない） */
function sleepOrEat(e: Enemy, w: World): boolean {
  if (e.asleep) {
    if (wakeTime(e, w)) {
      e.asleep = false;
      e.emote = { text: 'ふぁ…', until: w.tick + 120 };
      return false;
    }
    if (!e.emote && w.tick % 200 === e.id % 200) e.emote = { text: 'z', until: w.tick + 120 };
    return true;
  }
  if (e.moveProgress >= 1 && (e.rest ?? 1) <= 0) {
    e.asleep = true;
    e.path = [];
    e.eatUntil = undefined;
    cancelCast(e);
    e.emote = { text: 'Zzz…', until: w.tick + 150 };
    w.onLog(`${e.name}は疲れ果てて眠り込んでしまった`);
    w.version++;
    return true;
  }
  if (e.eatUntil !== undefined) {
    if (w.tick < e.eatUntil) return true;
    e.eatUntil = undefined;
    if (e.mealTile !== undefined) {
      // 死体を食べ終わった
      const st = w.items.get(e.mealTile);
      if (st && ITEM_BY_KEY[st.def].group === 'corpse' && w.takeItem(e.mealTile, 1)) e.food = 1;
      e.mealTile = undefined;
    } else eatFromInv(e);
    return false;
  }
  return false;
}

/** おなかがすいたら食べはじめる・死体へ向かう。動きを決めたら true */
function seekFood(e: Enemy, w: World): boolean {
  const food = e.food ?? 1;
  if (food >= HUNGRY_AT) return false;
  const d = ENEMY_BY_KEY[e.def];
  if (d.humanoid) {
    if (e.moveProgress < 1 || edibleIndex(e.inv) < 0) return false;
    // 住人がそばにいるときは、よほどおなかがすいていないと食べない
    if (food > 0.1 && w.colonists.some((c) => !c.downed && dist(c, e) < 8)) return false;
    e.eatUntil = w.tick + EAT_TICKS;
    e.path = [];
    e.emote = { text: 'もぐもぐ', until: w.tick + EAT_TICKS };
    return true;
  }
  if (d.diet !== 'meat' || e.mealTile !== undefined || w.tick % 30 !== e.id % 30) return false;
  if (w.colonists.some((c) => !c.downed && dist(c, e) < 3)) return false;
  let best = -1, bd = Infinity;
  for (let dy = -MEAL_R; dy <= MEAL_R; dy++) {
    for (let dx = -MEAL_R; dx <= MEAL_R; dx++) {
      const x = e.x + dx, y = e.y + dy;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      const st = w.items.get(i);
      if (!st || ITEM_BY_KEY[st.def].corpse?.kind !== 'animal') continue;
      const dd = Math.abs(dx) + Math.abs(dy);
      if (dd < bd) (bd = dd), (best = i);
    }
  }
  if (best < 0) return false;
  e.mealTile = best;
  return goEat(e, w);
}

/** 死体のところへ行って食べはじめる。続けられないなら false */
function goEat(e: Enemy, w: World): boolean {
  const i = e.mealTile!;
  const st = w.items.get(i);
  if (!st || ITEM_BY_KEY[st.def].group !== 'corpse') return void (e.mealTile = undefined), false;
  const [tx, ty] = w.xy(i);
  if (Math.max(Math.abs(tx - e.x), Math.abs(ty - e.y)) <= 1) {
    e.path = [];
    if (e.moveProgress < 1) return step(e, w), true; // 歩き切ってから
    e.eatUntil = w.tick + CORPSE_EAT_TICKS;
    e.emote = { text: 'がつがつ', until: w.tick + CORPSE_EAT_TICKS };
    return true;
  }
  if (step(e, w)) return true;
  const p = w.path(w.idx(e.x, e.y), i, true, false);
  if (!p) return void (e.mealTile = undefined), false;
  e.path = p.slice(0, 6);
  return true;
}

const HEALTH_INTERVAL = 60;
export function tickEnemy(e: Enemy, w: World): void {
  if (e.emote && e.emote.until <= w.tick) e.emote = null;
  // 出血・傷の治り（手当てされた捕虜はよく治る）
  if (w.tick % HEALTH_INTERVAL === e.id % HEALTH_INTERVAL && (e.health.injuries.length || e.health.blood < 1)) {
    const rate = (e.state === 'prisoner' ? (e.tended ? 1.5 : 0.5) : 0.5) * buffPower(e, 'regen', w.tick, 1) * deathlessHeal(e) * autorepairMult(e, w.tick);
    if (tickHealth(e.health, HEALTH_INTERVAL, rate) === 'bled') return w.killEnemy(e, `${e.name}は血を流しすぎて力尽きた…`);
    if (e.state === 'raid' || e.state === 'flee') {
      if (healthDown(e.health, DOWN_PAIN + painBonus(e))) return w.downEnemy(e);
    }
  }
  if (enemyNeeds(e, w)) return;
  if (e.carriedBy) return;
  if (e.state === 'prisoner' || e.state === 'downed') {
    if (!e.tended && w.tick >= e.bleedAt) return w.killEnemy(e, `${e.name}は力尽きた…`);
    if (e.state === 'prisoner') return tickPrisoner(e, w);
    // 捕縛されずに放置された敵は、そのうち起き上がって逃げる
    if (w.tick >= e.recoverAt) {
      e.state = 'flee';
      easeHealth(e.health, 0.6);
      e.captureWanted = false;
      e.finishWanted = false;
      w.onLog(`${e.name}が起き上がって逃げ出した`);
    }
    return;
  }
  if (e.cooldown > 0) e.cooldown--;
  // 眠っている・食べている間は何もしない
  if (sleepOrEat(e, w)) return;
  const fooled = bewitched(e, w.tick); // 化かされている（狐火）: 魔法も使わない
  if (e.magic) tickMagic(e, w, { awake: false, canAct: e.state === 'raid' && !e.steal && !fooled, support: e.state === 'raid' && !e.steal && !fooled });
  // 詠唱中は動かない
  if (e.magic?.cast) {
    if (e.moveProgress < 1) step(e, w);
    else tickCast(e, w);
    return;
  }

  if (e.state === 'flee') {
    if (step(e, w)) return;
    if (e.x === 0 || e.y === 0 || e.x === w.width - 1 || e.y === w.height - 1) return leaveMap(e, w);
    const exit = w.nearestEdge(e.x, e.y);
    const p = exit !== null ? w.path(w.idx(e.x, e.y), exit, false, false) : null;
    if (!p) leaveMap(e, w);
    else e.path = p;
    return;
  }

  // ---- raid ----
  if (w.tick >= e.leaveAt) {
    e.state = 'flee';
    return;
  }
  // ほかのポーンと重ならないようにずらされた: 歩き切る（src/sim/stand.ts）
  if (e.nudge) {
    if (step(e, w)) return;
    e.nudge = undefined;
  }
  // 化かされている: 攻撃せず、その場をうろうろする（ユーザー決定）
  if (fooled) return bewitchedStep(e, w);
  if (e.steal) return stealStep(e, w);
  if (e.dropped && pickupWeapon(e, w)) return;
  const s = statsOf(e);
  // 襲いかかってくる動物（戦う家畜・怒った野生の動物）がそばにいれば先に相手をする
  let beast = null, bd = 3;
  for (const a of w.animals) {
    if (a.downed || a.gone || (a.fightId !== e.id && a.angryAt !== e.id)) continue;
    const d = dist(a, e);
    if (d < bd) (bd = d), (beast = a);
  }
  if (beast) {
    if (inReach(w, e, beast, s.range) && e.moveProgress >= 1) {
      e.path = [];
      if (e.cooldown <= 0 && aimed(w, e, beast, s.cooldown)) attackAnimal(w, e, beast);
      return;
    }
    if (step(e, w)) return;
    const p = w.path(w.idx(e.x, e.y), w.idx(beast.x, beast.y), true, false);
    if (p) return void (e.path = p.slice(0, 2));
  }
  // おなかがすいた: 人型は持ち物の食料を食べ、肉を食べる魔物は近くの死体へ
  if ((e.food ?? 1) < HUNGRY_AT && seekFood(e, w)) return;
  if (e.mealTile !== undefined) {
    if (goEat(e, w)) return;
  }
  // 狙う相手: 住人と家畜（いちばん近いもの）。おなかをすかせた肉食の魔物は野生の動物も狙う
  let target: Colonist | Animal | undefined = raidTargetById(w, e.targetId, preysOn(e));
  if (!target || w.tick % 30 === e.id % 30) {
    let best: Colonist | Animal | null = null, bestD = Infinity;
    for (const c of w.colonists) {
      if (c.downed || c.carriedBy) continue;
      const d = dist(c, e);
      if (d < bestD) (bestD = d), (best = c);
    }
    const prey = preysOn(e);
    for (const a of w.animals) {
      if ((!a.tame && !prey) || a.caravan !== undefined || a.downed || a.gone) continue;
      const d = dist(a, e) - (a.summon && a.def === 'golem' ? GOLEM_TAUNT : 0) - (prey ? PREY_BIAS : 0); // ゴーレムは囮（狙われやすい）
      if (d < bestD) (bestD = d), (best = a);
    }
    target = best ?? undefined;
    e.targetId = target?.id ?? 0;
  }
  // 攻撃魔法（覚えていれば自動で）
  if (target && e.magic && 'needs' in target && e.moveProgress >= 1 && w.tick % 10 === e.id % 10 && tryCombatSpell(e, w, target)) {
    e.path = [];
    return;
  }
  // 近くのステラタレット（狙う相手より近ければ）を先に壊す
  const tur = turretNear(w, e, Math.min(8, target ? dist(target, e) : 8));
  if (tur) {
    if (inReach(w, e, tur, Math.max(1.5, s.range)) && e.moveProgress >= 1) {
      e.path = [];
      e.breachId = undefined;
      if (e.cooldown <= 0 && aimed(w, e, tur, s.cooldown)) {
        e.cooldown = s.cooldown;
        w.effects.push({ x1: e.x, y1: e.y, x2: tur.x, y2: tur.y, kind: s.role, until: w.tick + 12 });
        w.damageThing(tur, Math.max(1, Math.round(s.damage * (0.8 + w.rng.next() * 0.4))), e.name);
      }
      return;
    }
    if (step(e, w)) return;
    const p = w.path(w.idx(e.x, e.y), w.idx(tur.x, tur.y), true, false);
    if (p) return void (e.path = p.slice(0, 3));
  }
  if (target && inReach(w, e, target, s.range) && e.moveProgress >= 1) {
    e.path = [];
    e.breachId = undefined;
    if (e.cooldown <= 0 && aimed(w, e, target, s.cooldown)) {
      if ('needs' in target) attack(w, e, target);
      else attackAnimal(w, e, target);
    }
    return;
  }
  if (step(e, w)) return;
  const from = w.idx(e.x, e.y);
  const goal = target ? w.idx(target.x, target.y) : w.idx(...w.home());
  // 壁破りの途中: ときどきだけ、ふつうに歩いて行けるようになったか確かめる（経路探索は重いので）
  const breaching = !!e.breachId && w.things.has(e.breachId);
  if (!breaching || w.tick % 120 === e.id % 120) {
    const p = w.path(from, goal, true, false);
    if (p) {
      e.breachId = undefined;
      e.path = p.slice(0, target ? 3 : 6);
      return;
    }
  }
  // 行けない（扉や壁の向こう）: じゃまな扉・壁を壊して入ってくる
  if (breach(e, w, goal)) return;
  if (target) e.state = 'flee';
}

/** 壁破りの経路で、扉・壁・家具のマスにかかるコスト（固いほど避ける。扉が通りやすい） */
const BREACH_BASE = 8;
function breachGrid(w: World): PathGrid {
  return {
    width: w.width,
    height: w.height,
    cost: (i: number) => {
      const c = w.cost(i);
      if (c > 0 && !w.isDoor(i)) return c;
      const th = w.mainAt(i);
      if (!th || th.bp || !maxHp(th.def)) return 0; // 自然の壁・水は通れない
      return BREACH_BASE + w.thingHp(th) / 25;
    },
  };
}

/** 経路の上でいちばん手前の、壊さないと通れない物 */
function pickBreach(e: Enemy, w: World, goal: number): { th: Thing; i: number } | null {
  const p = findPath(breachGrid(w), w.idx(e.x, e.y), goal, true);
  if (!p) return null;
  for (const i of p) {
    if (w.canStep(i, false)) continue;
    const th = w.mainAt(i);
    return th ? { th, i } : null;
  }
  return null;
}

/** 壁破り: 決めた物のそばまで行って殴る。続けられないなら false */
function breach(e: Enemy, w: World, goal: number): boolean {
  let th = e.breachId ? w.things.get(e.breachId) : undefined;
  if (!th || th.bp || e.breachTile === undefined || w.mainGrid[e.breachTile] !== th.id) {
    const b = pickBreach(e, w, goal);
    if (!b) {
      e.breachId = undefined;
      return false;
    }
    th = b.th;
    e.breachId = th.id;
    e.breachTile = b.i;
  }
  const [tx, ty] = w.xy(e.breachTile!);
  if (Math.max(Math.abs(tx - e.x), Math.abs(ty - e.y)) <= 1) {
    e.path = [];
    if (e.cooldown <= 0 && aimed(w, e, th, statsOf(e).cooldown)) hitThing(w, e, th, tx, ty);
    return true;
  }
  const p = w.path(w.idx(e.x, e.y), e.breachTile!, true, false);
  if (!p) {
    e.breachId = undefined;
    return false;
  }
  e.path = p.slice(0, 6);
  return true;
}

/** 扉・壁を殴る（武器の威力そのまま。外れない） */
function hitThing(w: World, e: Enemy, th: Thing, tx: number, ty: number): void {
  const s = statsOf(e);
  e.cooldown = s.cooldown;
  const dmg = Math.max(1, Math.round(s.damage * (0.8 + w.rng.next() * 0.4)));
  w.effects.push({ x1: e.x, y1: e.y, x2: tx, y2: ty, kind: 'melee', until: w.tick + 12 });
  if (w.damageThing(th, dmg, e.name)) e.breachId = undefined;
}
