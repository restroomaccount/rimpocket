import { AREA_BUILD, AREA_REMOVE, ROOF_BUILT, ROOF_NONE, ROOF_THIN, ROOF_WORK, THIN_UNROOF_WORK, UNROOF_WORK, roofSafeToRemove, roofSupported, setRoof } from './roof';
import { ryujinCarry } from './ryujin';
import { affinityWork, tickAffinity } from './majin';
import { blessingQuality, elfHealMult, elfTend, elfWork, elfYield, tickElf } from './elf';
import { shallowStep, tickWet, tideHealMult, tideMove } from './moyo';
import { addJobXp, boostOf, cancelCast, cannotUseMagicItem, isMagicItem, perkMult, tickCast, tickMagic, useMagicItem } from './magic';
import { nightFangMove } from './inu';
import { gothicQuality, haulMove, nezumiWork, thousandCarry } from './nezumi';
import { usagiWork } from './usagi';
import { qualityBonus, rallyUp } from './human';
import { inspCraft, inspLearn, inspWork, tickInspiration } from './inspiration';
import { catpawWork, fukuQuality, nineLivesSave } from './miao';
import { exhaustWork } from './blast';
import { fortuneWork } from './astro';
import { orderWork } from './command';
import { buffPower } from './buffs';
import { deathlessHeal } from './necro';
import { autorepairMult } from './heavy';
import { gravityMult } from './nature';
import { powerCarry, restless } from './enchant';
import { autoSpellRange, slowed, stepCastOrder, tryCombatSpell } from './spellcast';
import { SLOW_MULT, SPELL_BY_KEY } from '../data/spells';
import { OBLIVION, SCROLLS, SCROLL_READ_TICKS, SKILL_TO_JOB_XP, magicItemIcon } from '../data/jobs';
import { addOpinion, friendsOf, rivalsOf, tickSocial } from './social';
import { isRaider, recruitPrisoner } from './enemies';
import { CARRY_KG, ITEM_BY_KEY, corpseStage, hasQuality, humanVariant, itemName } from '../data/items';
import { quality, rollQuality } from '../data/quality';
import { FILTHS, impressiveTier } from './roomStats';
import { CROP_BY_KEY, CROP_HARVEST_WORK, SOW_WORK, WEED_EYE_SHARE, cropThingKey, cropYieldMult, harvestYieldMult, weedEyeApplies } from '../data/crops';
import { RECIPE_BY_KEY, benchSkill, productOf, recipeLabel } from '../data/recipes';
import { BURY_WORK, CREMATE_WORK, THING_BY_KEY, bedHead, buildTicks, fuelSpec, fuelsOf, joyOf, stuffOf } from '../data/things';
import { stuffRatio } from '../data/stuff';
import { billFinished } from './bills';
import type { Thing, ThingKeep } from './types';
import { invAdd, invOf, invRoom, invTake, isKitFood } from './inventory';
import { haulStep, unloadStep } from './haul';
import { BASE_MOOD, ROOM_THOUGHT_MOOD, THOUGHT_BY_KEY, beautyThought, painThought, roomThoughtLabel, spaceThought } from '../data/thoughts';
import { passionMult } from './bio';
import { applyTraitThoughts, hasTrait, traitHungerMult, traitBuildMult, traitLearnMult, traitMagicMult, traitPoisonMult, traitRestMult, traitWorkMult } from './traits';
import { MAX_SKILL, SKILLS, skillSpeed, WORK_TYPES, WORK_UNIT, WORK_XP, xpToNext, DAILY_XP_SOFTCAP, OVER_CAP_MULT, type ScheduleKind, type SkillKey } from '../data/work';
import { SPECIES_BY_KEY, speciesBody } from '../data/species';
import { TERRAINS } from '../data/terrain';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { WORK_FINDERS, lyingBedId, needsBedRest, assignBed, canClaimBed, findBed, findClaimBed, findFoodKit, findUnload, findExtinguish, findFood, findJoy, findPet, findProsthetic, findSeat, makeJob } from './jobs';
import { ANIMAL_BY_KEY, FEED_VALUE, MANA_FEED, MEAT_FEED, TAME_INTERVAL_HOURS, TRAINS, TRAIN_INTERVAL_DAYS, TRAIN_MAX, TROUGH_CAPACITY, tameChance, trainChance, type TrainKey } from '../data/animals';
import { isHostileAnimal, killAnimal, produceCount, syncGrowth, tameAnimal, type Animal } from './animals';
import type { Enemy } from './enemies';
/** トドメを刺すのにかかる時間 */
const FINISH_TICKS = 90;
import { GEAR_BY_KEY, canWear } from '../data/gear';
import { comfortRange, gearKeep, humanLeatherWorn, putOn, wearsFancy } from './apparel';
import { aimed, attack, attackAnimal, dist, hasLOS, inReach, statsOf, type Unit } from './combat';
import type { Colonist, HostileResponse, Job } from './types';
import { freeStopNear, stopTaken } from './stand';
import { DECON_DESIGNATIONS } from './types';
import { BEAT_TICKS, beatFire } from './fire';
import { DARK_LIGHT, RESEARCH_PER_TICK, type World } from './world';
import { armMult, bleedRate, canGetUp, healthTick, missingParts, pain, PART_BY_KEY, shouldDown, tendAll, tendHealth, untended, type PartKey } from './health';

const TICKS_PER_TILE = 18;
const FOOD_PER_TICK = 1 / (0.9 * TICKS_PER_DAY);
const REST_DRAIN = 1 / (0.75 * TICKS_PER_DAY);
const REST_GAIN_BED = 1 / (8 * TICKS_PER_HOUR); // 標準のベッドで8時間眠ると0→100%（品質で増減）
const REST_GAIN_GROUND = REST_GAIN_BED * 0.7;
const MOOD_RATE = 1 / (3 * TICKS_PER_HOUR);
const JOY_DRAIN = 1 / (1.6 * TICKS_PER_DAY); // 起きている間に減る
const JOY_IDLE_PER_HOUR = 0.08; // 家具なしで景色を眺めているとき
const RELAX_MAX = 3 * TICKS_PER_HOUR; // 1回の娯楽の最長

const isNight = (w: World) => {
  const h = Math.floor((w.tick % TICKS_PER_DAY) / TICKS_PER_HOUR);
  return h >= 22 || h < 6;
};

/** いまの時間の生活リズム */
export function scheduleNow(c: Colonist, w: World): ScheduleKind {
  return c.schedule?.[Math.floor((w.tick % TICKS_PER_DAY) / TICKS_PER_HOUR)] ?? 'any';
}
/** 生活リズムで切り上げてよい仕事（食事・睡眠・手当てなど身の回りのことは除く） */
/** 休息で横になっているときの眠気の取れ方（ベッドで眠るときの割合） */
const BEDREST_REST_SHARE = 0.2;
const SCHEDULE_BREAKABLE = new Set<string>(['wander', 'idle', 'relax', 'pet']);

export function emote(c: Colonist, w: World, text: string, ticks = 150): void {
  c.emote = { text, until: w.tick + ticks };
}

/** 人革の心情が重なる品数の上限 */
export const HUMAN_LEATHER_MAX = 3;

export function addThought(c: Colonist, w: World, key: string, override: { label?: string; mood?: number; count?: number } = {}): void {
  const d = THOUGHT_BY_KEY[key];
  c.thoughts = c.thoughts.filter((t) => t.key !== key);
  c.thoughts.push({ key, until: w.tick + (d?.days ?? 1) * TICKS_PER_DAY, ...override });
}

export interface ActiveThought {
  key: string;
  label: string;
  mood: number;
}

/** 今の状況から出る「思い」を含めた一覧 */
export function activeThoughts(c: Colonist, w?: World): ActiveThought[] {
  const list: ActiveThought[] = c.thoughts.map((t) => ({
    key: t.key,
    label: t.label ?? THOUGHT_BY_KEY[t.key]?.label ?? t.key,
    mood: t.mood ?? THOUGHT_BY_KEY[t.key]?.mood ?? 0,
  }));
  const add = (k: string) => list.push({ key: k, label: THOUGHT_BY_KEY[k].label, mood: THOUGHT_BY_KEY[k].mood });
  if (c.needs.food < 0.05) add('starving');
  else if (c.needs.food < 0.25) add('hungry');
  if (c.needs.rest < 0.2) add('tired');
  if (c.needs.joy < 0.15) add('bored');
  else if (c.needs.joy < 0.35) add('lowJoy');
  else if (c.needs.joy > 0.85) add('joyful');
  const pt = painThought(pain(c.health));
  if (pt) list.push({ key: 'injured', ...pt });
  if (c.poisonUntil) add('foodPoison');
  if (c.partner) add('partner');
  if (wearsFancy(c)) add('fancyClothes');
  const hl = hasTrait(c, 'psychopath') || hasTrait(c, 'cannibal') ? 0 : Math.min(HUMAN_LEATHER_MAX, humanLeatherWorn(c));
  if (hl) list.push({ key: 'humanLeather', label: hl > 1 ? `人革を身につけている（${hl}品）` : THOUGHT_BY_KEY.humanLeather.label, mood: THOUGHT_BY_KEY.humanLeather.mood * hl });
  const others = w?.colonists;
  const fr = friendsOf(c, others), rv = rivalsOf(c, others);
  if (fr) list.push({ key: 'friends', label: `友だちがいる（${fr}人）`, mood: THOUGHT_BY_KEY.friends.mood * Math.min(fr, 3) });
  if (rv) list.push({ key: 'rival', label: `いやなやつがいる（${rv}人）`, mood: THOUGHT_BY_KEY.rival.mood * Math.min(rv, 2) });
  const bt = beautyThought(c.needs.beauty ?? 0.5);
  if (bt) list.push({ key: 'beauty', ...bt });
  const st = spaceThought(c.needs.space ?? 0.5, !!c.env?.indoor);
  // 狭い部屋を気にしない種族（ラットル）は窮屈の思いが出ない
  if (st && !(st.mood < 0 && speciesBody(c).noCramped)) list.push({ key: 'space', ...st });
  if (c.env) {
    const t = c.env.temp;
    if (c.env.dark && !c.asleep) add('dark');
    const [lo, hi] = comfortRange(c);
    if (t < lo - FREEZE_MARGIN) add('freezing');
    else if (t < lo) add('cold');
    else if (t > hi + FREEZE_MARGIN) add('scorching');
    else if (t > hi) add('hot');
    else if (c.env.indoor && t >= 18 && t <= 24) add('comfyRoom');
  }
  return applyTraitThoughts(c, list, w ? { hour: Math.floor((w.tick % TICKS_PER_DAY) / TICKS_PER_HOUR), pop: w.colonists.length } : {});
}

/** 快適温度からこれだけ外れると「こごえる」「うだるように暑い」 */
export const FREEZE_MARGIN = 10;

export function moodTarget(c: Colonist, w?: World): number {
  let m = BASE_MOOD;
  for (const t of activeThoughts(c, w)) m += t.mood;
  return Math.min(1, Math.max(0, m));
}

/** 作業速度倍率（気分 0.8〜1.2 × スキル） */
export function workSpeed(c: Colonist, skill: SkillKey | null): number {
  const mood = 0.8 + c.needs.mood * 0.4;
  const food = c.needs.food < 0.05 ? 0.7 : 1;
  const dark = c.env?.dark && !speciesBody(c).nightVision ? 0.85 : 1; // 夜に明かりがないと少し遅い（夜目の種族は落ちない）
  const sick = c.poisonUntil ? 0.6 : 1; // 食中毒
  const trait = traitWorkMult(c) * (speciesBody(c).work ?? 1) * (skill === 'magic' ? traitMagicMult(c) : 1);
  return mood * food * dark * sick * trait * exhaustWork(c) * fortuneWork(c) * orderWork(c) * rallyUp(c) * perkMult(c.magic, 'work') * inspWork(c) * catpawWork(c) * usagiWork(c, skill) * nezumiWork(c, skill) * elfWork(c, skill) * affinityWork(c) * armMult(c.health) * (skill ? skillSpeed(c.skills[skill].level, skill) : 1);
}

/** 品質のある物を作る・建てるときのスキルの上乗せ（霊長者・工夫・福招き・創作のひらめき）。use なら創作のひらめきを使う */
export function qualitySkillBonus(c: Colonist, w: World, use: boolean): number {
  return qualityBonus(c.magic) + fukuQuality(w) + inspCraft(c, use);
}

export function gainXp(c: Colonist, w: World, skill: SkillKey, amount: number): void {
  const s = c.skills[skill];
  // 1日の上限を超えた分は2割だけ（RimWorld と同じ）
  const day = Math.floor(w.tick / TICKS_PER_DAY);
  if (s.day !== day) (s.day = day), (s.today = 0);
  let got = amount * passionMult(c, skill) * traitLearnMult(c) * (speciesBody(c).xp?.[skill] ?? 1) * (speciesBody(c).xpAll ?? 1) * perkMult(c.magic, 'xpAll') * inspLearn(c); // 霊長者・学びのひらめき
  if ((s.today ?? 0) >= DAILY_XP_SOFTCAP) got *= OVER_CAP_MULT;
  if (c.magic) addJobXp(c, w, got * SKILL_TO_JOB_XP); // ジョブにも1割（スキルが最大でも入る）
  if (s.level >= MAX_SKILL) return;
  s.today = (s.today ?? 0) + got;
  s.xp += got;
  while (s.level < MAX_SKILL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level);
    s.level++;
    w.onLog(`${c.name}の${SKILLS.find((k) => k.key === skill)?.name}スキルが Lv${s.level} に上がった！`);
    emote(c, w, '✨', 200);
  }
  if (s.level >= MAX_SKILL) s.xp = 0;
}

/** 義肢を取り付ける（失った部位の傷もふさがる） */
export function installProsthetic(c: Colonist, w: World, part: PartKey): void {
  c.health.lost[part] = 'prosthetic';
  c.health.injuries = c.health.injuries.filter((i) => i.part !== part);
  if (!untended(c.health)) c.tended = true;
  c.thoughts = c.thoughts.filter((t) => t.key !== 'lostPart');
  addThought(c, w, 'gotProsthetic');
  emote(c, w, '動く！', 200);
  w.onLog(`${c.name}の${PART_BY_KEY[part].name}に魔導義肢を取り付けた`);
}

// ---------- メイン ----------
const ENGAGE_RANGE = 12;
const FLEE_HP = 35;
/** 攻撃されてからこの tick のあいだは、無関心の住人も反撃する */
const REVENGE_TICKS = 600;
/** 隠れている所にこれより近づかれたら隠れ場所を変える */
const HIDE_DANGER = 4;
/** 満腹度がこれより低いと、隠れていても食べに出る */
const HIDE_HUNGER = 0.12;
const NEIGHBORS4 = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
export const HOSTILE_RESPONSES: { key: HostileResponse; name: string; desc: string }[] = [
  { key: 'ignore', name: '無関心', desc: '攻撃されるまで無視して仕事を続ける（攻撃されたら反撃）' },
  { key: 'flee', name: '逃走', desc: '敵を見つけたら離れて、屋内に隠れて縮こまる' },
  { key: 'fight', name: '戦闘', desc: '敵を積極的に攻撃する（体力が減っても逃げない）' },
];


/** 薬草軟膏で手当てしたときの手当ての質の上乗せ */
const SALVE_TQ = 0.3;
/** 体の状態を更新する間隔 */
const HEALTH_INTERVAL = 60;

/**
 * 手が空いている（魔法を自動で使ってよい）: 何も作業をしていない（仕事なし・おさんぽ・ぼーっとしている・娯楽）か、命令モードの待機中。
 * 戦闘中の攻撃魔法は別（fightStep・tickDrafted の tryCombatSpell）
 */
export function handsFree(c: Colonist): boolean {
  if (c.drafted) return !c.order;
  return !c.job || c.job.kind === 'wander' || c.job.kind === 'idle' || c.job.kind === 'relax';
}

export function tickColonist(c: Colonist, w: World): void {
  if (c.downed) {
    if (c.magic) tickMagic(c, w, { awake: false, canAct: false });
    return tickDowned(c, w);
  }
  updateNeeds(c, w);
  if (c.downed || !w.colonists.includes(c)) return; // 出血でダウン・死亡した
  if (c.magic) tickMagic(c, w, { awake: !c.asleep, canAct: true, support: !c.asleep, idle: handsFree(c) });
  tickInspiration(c, w);
  tickSocial(c, w);
  if (c.cooldown > 0) c.cooldown--;
  syncCarried(c, w);

  // 敵が近づいたら自分の判断で戦う/逃げる（命令モード中はプレイヤーの指示）
  if (!c.drafted && w.enemies.length && w.tick % 30 === c.id % 30) {
    const r = combatReaction(c, w);
    if (r) {
      releaseJob(c, w);
      c.job = r;
    }
  }

  // コロニーゾーンの火事は消しに行く
  if (!c.drafted && w.fires.map.size && w.tick % 60 === (c.id * 7) % 60) fireReaction(c, w);

  if (c.moveProgress < 1) {
    const sp = (SPECIES_BY_KEY[c.species]?.moveSpeed ?? 1) * statsOf(c).moveMult * (c.poisonUntil ? 0.8 : 1) * (slowed(c, w.tick) ? SLOW_MULT : 1) * gravityMult(w, c.x, c.y) * nightFangMove(w, c) * haulMove(c) * tideMove(w, c); // 水域・夜の牙・物を持って歩く（齧歯奉公）
    c.moveProgress = Math.min(1, c.moveProgress + sp / c.stepTicks);
    return;
  }
  // 詠唱中は動かない（仕事も止まる）
  if (c.magic?.cast) return tickCast(c, w);
  if (c.path.length) {
    const next = c.path[0];
    if (!w.walkable(next)) {
      c.path = [];
      if (c.job) c.job.fails++;
    } else {
      c.path.shift();
      const [nx, ny] = w.xy(next);
      const diag = nx !== c.x && ny !== c.y ? Math.SQRT2 : 1;
      c.stepTicks = TICKS_PER_TILE * diag * w.cost(next) * shallowStep(w, c, next); // ネレイドは浅瀬で遅くならない
      c.fromX = c.x;
      c.fromY = c.y;
      c.x = nx;
      c.y = ny;
      c.moveProgress = 0;
      syncCarried(c, w);
      trackFilth(c, w, next);
      return;
    }
  }
  if (c.order?.kind === 'move') c.order = null;
  if (c.drafted) return tickDrafted(c, w);

  // 緊急の欲求で仕事を中断（定期チェック）
  if (c.job && w.tick % 120 === c.id % 120 && shouldInterrupt(c, w)) releaseJob(c, w);

  if (c.job) {
    const animalJob = ['tame', 'gather', 'pet', 'trade', 'train'].includes(c.job.kind); // 動く相手は何度か追い直す
    if (c.job.fails > (c.job.kind === 'hunt' ? 150 : animalJob ? 40 : 3)) return releaseJob(c, w);
    const r = runJob(c, w, c.job);
    if (r !== 'continue') releaseJob(c, w);
    return;
  }

  if (c.thinkCooldown > 0) {
    c.thinkCooldown--;
    return;
  }
  c.job = think(c, w);
  if (!c.job) c.thinkCooldown = 40 + w.rng.int(40);
}

// ---------- 戦闘・ダウン ----------
type Foe = Enemy | Animal;
const isEnemy = (f: Foe): f is Enemy => 'state' in f;
/** 近くの敵（襲撃中の敵・怒って反撃してくる動物） */
function nearestRaider(c: Colonist, w: World, range: number, sight = false): Foe | null {
  let best: Foe | null = null, bestD = range;
  for (const e of w.enemies) {
    if (!isRaider(e)) continue;
    const d = dist(c, e);
    if (d <= bestD && (!sight || hasLOS(w, c, e))) (bestD = d), (best = e);
  }
  for (const a of w.animals) {
    if (!isHostileAnimal(w, a)) continue;
    const d = dist(c, a);
    if (d <= bestD && (!sight || hasLOS(w, c, a))) (bestD = d), (best = a);
  }
  return best;
}
function strike(c: Colonist, w: World, f: Foe): void {
  if (isEnemy(f)) attack(w, c, f);
  else attackAnimal(w, c, f, isHostileAnimal(w, f) ? 100 : 30);
}

/** 敵を見つけたときの対応（命令モード以外）。設定 c.hostile（無関心・逃走・戦闘）に従う */
function combatReaction(c: Colonist, w: World): Job | null {
  const k = c.job?.kind;
  if (k === 'fight' || k === 'flee' || k === 'rescue' || k === 'tend') return null;
  const mode = c.hostile ?? 'flee';
  if (mode === 'ignore') {
    // 攻撃されたら、その相手にだけ反撃する（倒したら仕事に戻る）
    if (!c.hitBy || w.tick - (c.hitAt ?? 0) > REVENGE_TICKS) return null;
    const f = foeById(w, c.hitBy);
    if (!f) return null;
    emote(c, w, 'むっ！');
    return makeJob('fight', w.idx(f.x, f.y), { targetId: f.id, stage: 1 });
  }
  const e = nearestRaider(c, w, ENGAGE_RANGE);
  if (!e) return null;
  if (mode === 'flee') {
    if (c.needs.food < HIDE_HUNGER && k === 'eat') return null; // おなかぺこぺこなら隠れずに食べる
    const spot = hideSpot(c, w);
    if (spot === null) return null;
    emote(c, w, 'こわい！');
    return makeJob('flee', spot);
  }
  emote(c, w, '！');
  return makeJob('fight', w.idx(e.x, e.y), { targetId: e.id });
}
function foeById(w: World, id: number): Foe | null {
  return w.enemies.find((x) => x.id === id && isRaider(x)) ?? w.animals.find((a) => a.id === id && !a.gone && !a.downed && isHostileAnimal(w, a)) ?? null;
}
/** いちばん近い敵までの距離 */
function foeDist(w: World, x: number, y: number): number {
  let d = Infinity;
  for (const e of w.enemies) if (isRaider(e)) d = Math.min(d, Math.hypot(e.x - x, e.y - y));
  for (const a of w.animals) if (isHostileAnimal(w, a)) d = Math.min(d, Math.hypot(a.x - x, a.y - y));
  return d;
}
/**
 * 逃げる先: 歩いて行ける近くの屋内（敵から HIDE_DANGER マスより遠い）。屋内がなければ、
 * 近くで敵からいちばん離れられるマス。いまの場所より安全な所がなければ null
 */
function hideSpot(c: Colonist, w: World): number | null {
  const start = w.idx(c.x, c.y);
  const seen = new Uint8Array(w.width * w.height);
  const queue = [start];
  seen[start] = 1;
  let best = -1, bestScore = -Infinity;
  for (let h = 0; h < queue.length && h < 3000; h++) {
    const i = queue[h];
    const [x, y] = w.xy(i);
    const fd = foeDist(w, x, y);
    if (fd > HIDE_DANGER && w.roomAt(i) !== 0 && !stopTaken(w, i, c.id)) return i;
    const score = Math.min(fd, ENGAGE_RANGE + 2) - h * 0.002; // 十分離れたら近い所でよい
    if (score > bestScore && !stopTaken(w, i, c.id)) (bestScore = score), (best = i);
    for (const [dx, dy] of NEIGHBORS4) {
      const nx = x + dx, ny = y + dy;
      if (!w.inBounds(nx, ny)) continue;
      const n = w.idx(nx, ny);
      if (seen[n] || !w.canStep(n)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return best >= 0 && best !== start ? best : null;
}

/** 敵へ近づき、射程に入ったら攻撃。倒したら近くの次の敵へ。命令なら、怒っていない動物も攻撃できる */
function fightStep(c: Colonist, w: World, targetId: number, retarget: boolean, ordered = false): number | null {
  let e: Foe | undefined = w.enemies.find((x) => x.id === targetId && isRaider(x));
  if (!e) e = w.animals.find((a) => a.id === targetId && !a.gone && !a.downed && (ordered || isHostileAnimal(w, a)));
  if (!e && retarget) e = nearestRaider(c, w, ENGAGE_RANGE) ?? undefined;
  if (!e) return null;
  // 攻撃魔法（自動）
  if (isEnemy(e) && c.magic && w.tick % 10 === c.id % 10 && tryCombatSpell(c, w, e)) {
    c.path = [];
    return e.id;
  }
  const s = statsOf(c);
  if (inReach(w, c, e, s.range)) {
    c.path = [];
    if (c.cooldown <= 0 && aimed(w, c, e, s.cooldown)) strike(c, w, e);
    return e.id;
  }
  const p = w.path(w.idx(c.x, c.y), w.idx(e.x, e.y), true);
  if (!p) return null;
  c.path = p.slice(0, 3);
  return e.id;
}

function tickDrafted(c: Colonist, w: World): void {
  const o = c.order;
  if (o?.kind === 'attack') {
    const id = fightStep(c, w, o.id, false, true);
    if (id === null) c.order = null;
    return;
  }
  if (o?.kind === 'cast') {
    if (stepCastOrder(c, w, o) === 'done') c.order = null;
    return;
  }
  // 待機中は射程内の敵に攻撃魔法（自動）
  if (c.magic && w.tick % 10 === c.id % 10) {
    const r = autoSpellRange(c);
    const f = r ? nearestRaider(c, w, r, true) : null;
    if (f && isEnemy(f) && tryCombatSpell(c, w, f)) return;
  }
  // 待機中は射程内の敵を自動で攻撃
  const e = nearestRaider(c, w, statsOf(c).range, true); // 射線の通る相手だけ
  if (e) {
    if (c.cooldown <= 0 && aimed(w, c, e, statsOf(c).cooldown)) strike(c, w, e);
    return;
  }
  // 敵がいなければ、自分のマスと周囲8マスの火を叩いて消す（コロニーゾーンの外でも）
  if (c.cooldown <= 0 && w.fires.map.size) {
    let best = -1, bs = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!w.inBounds(c.x + dx, c.y + dy)) continue;
      const i = w.idx(c.x + dx, c.y + dy);
      const f = w.fires.map.get(i);
      if (f && f.size > bs) (bs = f.size), (best = i);
    }
    if (best < 0) return;
    c.cooldown = BEAT_TICKS;
    const [fx, fy] = w.xy(best);
    w.effects.push({ x1: c.x, y1: c.y, x2: fx, y2: fy, kind: 'melee', until: w.tick + 12 });
    beatFire(w, best);
  }
}

function tickDowned(c: Colonist, w: World): void {
  const n = c.needs;
  n.food = Math.max(0, n.food - FOOD_PER_TICK * 0.5);
  if (c.emote && c.emote.until <= w.tick) c.emote = null;
  if (w.tick % HEALTH_INTERVAL === c.id % HEALTH_INTERVAL) {
    if (!c.carriedBy) dropBlood(c, w);
    if (healthTick(c, HEALTH_INTERVAL, healRate(c, w)) === 'bled') return void (nineLivesSave(c, w) || w.killColonist(c, '血を流しすぎて'));
  }
  if (c.carriedBy) return;
  const bed = c.bedId ? w.things.get(c.bedId) : undefined;
  if (bed) n.rest = Math.min(1, n.rest + REST_GAIN_BED);
  if (canGetUp(c)) {
    c.downed = false;
    c.bedId = 0;
    c.moveProgress = 1;
    emote(c, w, 'もう平気！', 200);
    w.onLog(`${c.name}が回復して起き上がった`);
  }
}

/** けがの治りやすさ（ベッドで寝ると早く、癒しの魔晶でさらに早い） */
function healRate(c: Colonist, w: World): number {
  const inBed = inBedNow(c, w);
  const regen = buffPower(c, 'regen', w.tick, 1) * deathlessHeal(c) * autorepairMult(c, w.tick) * tideHealMult(w, c) * elfHealMult(w, c); // 森の中・世界樹（大地の智慧）・ 水辺（暗海の闘士）・ リジェネレート・デスレスナイト・オートリペア
  if (!inBed) return (c.asleep || c.downed ? 1.1 : 1) * regen;
  return (w.nearMagic('heal', c.x, c.y) ? BED_HEAL_MAGIC : BED_HEAL) * regen;
}
/** ベッドで横になっているときの傷の治り・食中毒の治りの倍率（癒しの魔晶のそばは BED_HEAL_MAGIC） */
export const BED_HEAL = 2.5;
export const BED_HEAL_MAGIC = 3;
/** 今ベッドの上で横になっているか */
export function inBedNow(c: Colonist, w: World): boolean {
  const bedId = lyingBedId(c);
  return !!bedId && w.mainAt(w.idx(c.x, c.y))?.id === bedId;
}

/** 運んでいる相手を自分の位置に合わせる */
function syncCarried(c: Colonist, w: World): void {
  const j = c.job;
  if (!j || (j.kind !== 'rescue' && j.kind !== 'capture') || j.stage !== 1) return;
  const u = findUnit(w, j.targetId!);
  if (!u || u.carriedBy !== c.id) return;
  u.x = c.x;
  u.y = c.y;
  u.fromX = c.fromX;
  u.fromY = c.fromY;
  u.moveProgress = c.moveProgress;
}

function findUnit(w: World, id: number): Unit | undefined {
  return w.colonists.find((o) => o.id === id) ?? w.enemies.find((e) => e.id === id);
}

/** 命令モードでの移動指示 */
export function orderMove(c: Colonist, w: World, x: number, y: number): boolean {
  // ほかのポーンが止まっている（止まる予定の）マスなら、いちばん近い空いたマスに止まる
  let to = w.idx(x, y);
  if (stopTaken(w, to, c.id)) {
    const f = freeStopNear(w, x, y, c.id);
    if (f >= 0) to = f;
  }
  const here = w.idx(c.x, c.y);
  const p = to === here ? [] : w.path(here, to, false);
  if (!p) return false;
  c.path = p;
  c.order = { kind: 'move', target: to };
  return true;
}

export function setDrafted(c: Colonist, w: World, on: boolean): void {
  if (c.downed) return;
  releaseJob(c, w);
  cancelCast(c);
  c.drafted = on;
  c.order = null;
  emote(c, w, on ? '了解！' : 'ふぅ');
}

/** 落ちているアイテムの禁止を切り替える。取りに行こうとしていた住人の仕事は取りやめる */
export function setItemForbid(w: World, i: number, on: boolean): void {
  const s = w.items.get(i);
  if (!s) return;
  if (on) s.forbid = true;
  else delete s.forbid;
  w.version++;
  if (on) for (const c of w.colonists) if (c.job?.reserve.includes(`item:${i}`) && !c.carry) releaseJob(c, w);
}
/** 生産設備・ドアの禁止を切り替える。使っていた住人・ドアを通ろうとしていた住人は仕事を取りやめる */
export function setThingForbid(w: World, th: Thing, on: boolean): void {
  if (!w.canForbid(th)) return;
  if (on) th.forbid = true;
  else delete th.forbid;
  w.version++;
  if (!on) return;
  const tiles = new Set(w.tilesOf(th));
  for (const c of w.colonists) {
    if (c.job?.reserve.includes(`thing:${th.id}`) || (th.def === 'door' && c.path.some((i) => tiles.has(i)))) {
      releaseJob(c, w);
      c.path = [];
    }
  }
}

/** アイテムを拾ってインベントリに入れる（プレイヤーの指示。備蓄所へは下ろさず、手動で下ろすまで持つ） */
export function orderPickup(c: Colonist, w: World, itemIdx: number): string | null {
  const s = w.items.get(itemIdx);
  if (!s) return 'アイテムがありません';
  if (c.downed) return 'ダウン中です';
  if (s.forbid) return '禁止されています';
  if (w.isReserved(`item:${itemIdx}`, c.id)) return 'ほかの住人が使おうとしています';
  if (invRoom(c, s.def, carryKg(c)) <= 0) return '重くてこれ以上持てません';
  releaseJob(c, w);
  c.drafted = false;
  c.order = null;
  c.job = makeJob('pickup', itemIdx, { def: s.def, pinned: true, reserve: [`item:${itemIdx}`] });
  w.reservations.set(`item:${itemIdx}`, c.id);
  return null;
}

/** 装備を取りに行く（プレイヤーの指示） */
export function orderEquip(c: Colonist, w: World, itemIdx: number): void {
  const s = w.items.get(itemIdx);
  if (!s || !GEAR_BY_KEY[s.def] || s.forbid || c.downed) return;
  releaseJob(c, w);
  c.drafted = false;
  c.job = makeJob('equip', itemIdx, { def: s.def, reserve: [`item:${itemIdx}`] });
  w.reservations.set(`item:${itemIdx}`, c.id);
}

/** 目覚めの種を飲んでからジョブを得るまでの tick */
export const AWAKEN_TICKS = 500;

/** 魔法のアイテム（目覚めの種・天職の書・魔法の巻物・忘却の雫）を使う時間（巻物は知識のレベルで短くなる） */
export function magicItemTicks(c: Colonist, def: string): number {
  return SCROLLS[def] ? Math.round(SCROLL_READ_TICKS / (1 + (c.skills.intellect?.level ?? 0) / 10) / perkMult(c.magic, 'scrollSpeed')) : AWAKEN_TICKS; // 霊長者: ×2
}

/** 魔法のアイテムを取りに行って使う（プレイヤーの指示） */
export function orderAwaken(c: Colonist, w: World, itemIdx: number): string | null {
  const s = w.items.get(itemIdx);
  if (!s || !isMagicItem(s.def)) return 'アイテムがありません';
  if (c.downed) return 'ダウン中です';
  const why = cannotUseMagicItem(c, s.def);
  if (why) return why;
  if (s.forbid) return '禁止されています';
  if (w.isReserved(`item:${itemIdx}`, c.id)) return 'ほかの住人が使おうとしています';
  releaseJob(c, w);
  c.drafted = false;
  c.job = makeJob('awaken', itemIdx, { def: s.def, reserve: [`item:${itemIdx}`] });
  w.reservations.set(`item:${itemIdx}`, c.id);
  return null;
}

export function unequip(c: Colonist, w: World, slot: keyof Colonist['gear']): void {
  const g = c.gear[slot];
  if (!g) return;
  c.gear[slot] = null;
  w.dropItem(c.x, c.y, g.def, 1, g.q, 0, gearKeep(g));
}

/** 出血していると足元に血のあと */
function dropBlood(c: Colonist, w: World): void {
  if (bleedRate(c.health) > 0 && w.rng.next() < 0.4) w.addFilth(w.idx(c.x, c.y), 'blood');
}

const SENSE_INTERVAL = 150;
/** 美しさ: まわりの美しさの平均 → 欲求の目標（RimWorld: −4で0%、−3.5で15%、−0.5で35%、2.5で65%、4.5で85%、6で100%） */
const BEAUTY_CURVE: [number, number][] = [[-4, 0], [-3.5, 0.15], [-0.5, 0.35], [2.5, 0.65], [4.5, 0.85], [6, 1]];
/** 広さ: 半径7マスで歩けるマス数 → 欲求の目標（3以下0%・10で29%・40で69%・99以上100%） */
const SPACE_CURVE: [number, number][] = [[3, 0], [10, 0.29], [40, 0.69], [99, 1]];
/** 欲求の上がり方・下がり方（150tickごと。上がるのは約1時間、下がるのは約6時間で端から端まで） */
const SENSE_RISE = 0.06, SENSE_FALL = 0.01;

function lerpCurve(pts: [number, number][], x: number): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) {
    const [x1, y1] = pts[k];
    if (x <= x1) {
      const [x0, y0] = pts[k - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}
function approach(v: number, target: number): number {
  return v < target ? Math.min(target, v + SENSE_RISE) : Math.max(target, v - SENSE_FALL);
}

/** 見えている範囲（同じ部屋の半径8マス）の美しさの平均 */
export function perceivedBeauty(w: World, x: number, y: number): number {
  const room = w.roomAt(w.idx(x, y));
  let sum = 0, n = 0;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    if (dx * dx + dy * dy > 64.5 || !w.inBounds(x + dx, y + dy)) continue;
    const i = w.idx(x + dx, y + dy);
    if (w.roomAt(i) !== room) continue;
    sum += w.beautyAt(i);
    n++;
  }
  return n ? sum / n : 0;
}

/** 半径7マスで歩いて行けるマスの数（屋外なら null = 満たされる） */
export function reachableSpace(w: World, x: number, y: number): number | null {
  const start = w.idx(x, y);
  const room = w.roomAt(start);
  if (!room) return null;
  const seen = new Set<number>([start]);
  const q = [start];
  while (q.length) {
    const i = q.pop()!;
    const [ix, iy] = w.xy(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx, ny = iy + dy;
      if ((nx - x) ** 2 + (ny - y) ** 2 > 49.5 || !w.inBounds(nx, ny)) continue;
      const n = w.idx(nx, ny);
      if (seen.has(n) || w.roomAt(n) !== room || !w.walkable(n)) continue;
      seen.add(n);
      q.push(n);
    }
  }
  return seen.size;
}

function senseSurroundings(c: Colonist, w: World): void {
  const n = c.needs;
  n.beauty = approach(n.beauty ?? 0.5, lerpCurve(BEAUTY_CURVE, perceivedBeauty(w, c.x, c.y)));
  const sp = reachableSpace(w, c.x, c.y);
  n.space = approach(n.space ?? 0.5, sp === null ? 1 : lerpCurve(SPACE_CURVE, sp));
  observeCorpses(c, w);
}

/** 死体が見える距離（同じ部屋か、どちらも屋外のとき） */
export const CORPSE_SIGHT = 5;
const SAW_KEY = { fresh: 'sawCorpse', rotten: 'sawRottenCorpse', bones: 'sawBones' } as const;
/** 何体も見たときの重なり（1体目を1として、2体目から半分ずつ。5体まで） */
const SAW_STACK = 5;
/** 近くに転がっている人の死体を見て気分が沈む（動物の死体は気にしない） */
export function observeCorpses(c: Colonist, w: World): void {
  const room = w.roomAt(w.idx(c.x, c.y));
  const seen = { fresh: 0, rotten: 0, bones: 0 };
  for (let y = c.y - CORPSE_SIGHT; y <= c.y + CORPSE_SIGHT; y++) {
    for (let x = c.x - CORPSE_SIGHT; x <= c.x + CORPSE_SIGHT; x++) {
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      const s = w.items.get(i);
      const k = s?.keep?.corpse;
      if (!k || ITEM_BY_KEY[s!.def].corpse?.kind !== 'human' || w.roomAt(i) !== room) continue;
      seen[corpseStage(k.rot)]++;
    }
  }
  for (const st of ['fresh', 'rotten', 'bones'] as const) {
    const n = Math.min(SAW_STACK, seen[st]);
    if (!n) continue;
    const key = SAW_KEY[st];
    const d = THOUGHT_BY_KEY[key];
    const old = c.thoughts.find((t) => t.key === key);
    // 前に見た数のほうが多ければ、数はそのままで時間だけ延ばす
    const m = Math.max(n, old?.count ?? 1);
    addThought(c, w, key, m > 1 ? { label: `${d.label} ×${m}`, mood: d.mood * (1 + 0.5 * (m - 1)), count: m } : {});
  }
}

/** 部屋の豪華さの思い（段階で見出しと気分が決まる。気分0なら付けない） */
function roomThought(c: Colonist, w: World, key: keyof typeof ROOM_THOUGHT_MOOD, i: number): void {
  const st = w.roomStatsAt(i);
  if (!st) return;
  const tier = impressiveTier(st.impressiveness);
  const mood = ROOM_THOUGHT_MOOD[key][tier];
  if (mood) addThought(c, w, key, { label: roomThoughtLabel(key, tier), mood: mood / 100 });
}

/** 寝て起きたときの思い: 寝室/宿舎の豪華さ・外で寝た・地べた・寝室の温度（16℃未満/26℃超） */
function wakeThoughts(c: Colonist, w: World, inBed: boolean): void {
  const i = w.idx(c.x, c.y);
  const st = w.roomStatsAt(i);
  if (!inBed) addThought(c, w, 'sleptOnGround');
  if (!st) addThought(c, w, 'sleptOutside');
  else if (inBed && st.role === 'bedroom') roomThought(c, w, 'roomBedroom', i);
  else if (inBed && st.role === 'barracks') roomThought(c, w, 'roomBarracks', i);
  const t = w.tempAt(i);
  if (t < SLEEP_COLD) addThought(c, w, 'sleptCold');
  else if (t > SLEEP_HOT) addThought(c, w, 'sleptHot');
}
/** 寝る部屋の快適な温度（服は関係ない） */
export const SLEEP_COLD = 16, SLEEP_HOT = 26;

function updateEnv(c: Colonist, w: World): void {
  const i = w.idx(c.x, c.y);
  c.env = { temp: w.tempAt(i), indoor: w.roomAt(i) !== 0, dark: w.lightAt(i) < DARK_LIGHT };
  tickWet(c, w); // 濡れ
  tickElf(c, w); // 森の空気・世界樹の加護
}

function updateNeeds(c: Colonist, w: World): void {
  const n = c.needs;
  // けがは時間で治る（ベッドで寝ると早い）。切り傷を放っておくと出血する
  if (w.tick % HEALTH_INTERVAL === c.id % HEALTH_INTERVAL && (c.health.injuries.length || c.health.blood < 1)) {
    dropBlood(c, w);
    if (healthTick(c, HEALTH_INTERVAL, healRate(c, w)) === 'bled') return void (nineLivesSave(c, w) || w.killColonist(c, '血を流しすぎて'));
    if (shouldDown(c)) return w.downColonist(c);
  }
  if (!c.env || w.tick % 60 === c.id % 60) updateEnv(c, w);
  if (c.joinedAt === undefined || w.tick % 600 === c.id % 600) tickAffinity(c, w); // 加わった日・マナの親和
  if (w.tick % SENSE_INTERVAL === c.id % SENSE_INTERVAL && !c.asleep) senseSurroundings(c, w);
  const keep = restless(c); // レストレス: 睡眠・娯楽・食事が減らない
  if (!keep) n.food = Math.max(0, n.food - FOOD_PER_TICK * (c.asleep ? 0.5 : 1) * traitHungerMult(c) * (speciesBody(c).hunger ?? 1));
  if (!c.asleep && !keep) n.rest = Math.max(0, n.rest - REST_DRAIN);
  if (!c.asleep && !keep && c.job?.kind !== 'relax') n.joy = Math.max(0, n.joy - JOY_DRAIN);
  const target = moodTarget(c, w);
  n.mood += Math.sign(target - n.mood) * Math.min(Math.abs(target - n.mood), MOOD_RATE);

  if (w.tick % 600 === c.id % 600) c.thoughts = c.thoughts.filter((t) => t.until > w.tick);
  if (c.poisonUntil) {
    // ベッドで横になっていると早く治る（BED_HEAL 倍）
    if (w.tick % 60 === c.id % 60 && inBedNow(c, w)) c.poisonUntil -= Math.round(60 * (BED_HEAL - 1));
    if (w.tick >= c.poisonUntil) {
      delete c.poisonUntil;
      w.onLog(`${c.name}の食中毒が治った`);
    } else if (!c.emote && w.rng.next() < 1 / 1500) emote(c, w, 'うっ…おなかが…', 200);
  } else if (w.tick % 600 === c.id % 600 && hasTrait(c, 'sickly') && w.rng.next() < SICKLY_CHANCE) {
    // 病弱: ときどき体調を崩す（10日に1回くらい）
    c.poisonUntil = w.tick + FOOD_POISON_TICKS;
    w.onLog(`🤒 ${c.name}は体調を崩した（病弱）`);
  }
  if (c.emote && c.emote.until <= w.tick) c.emote = null;
  // ご機嫌なときの仕草
  if (!c.asleep && !c.emote && n.mood > 0.7 && w.rng.next() < 1 / 2500) emote(c, w, w.rng.pick(['♪', '♡', '〜♪']));
}

/** おやつ（デザート）で増える娯楽 */
export const DESSERT_JOY = 0.25;

function shouldInterrupt(c: Colonist, w: World): boolean {
  const k = c.job!.kind;
  if (k === 'eat') return false;
  const s = scheduleNow(c, w);
  if (k === 'bedrest') {
    if (c.needs.food < 0.12 && hasFood(w)) return true;
    // 睡眠の時間になったら眠る（休息は起きて横になっているだけ）
    return c.needs.rest < 0.08 || (s === 'sleep' && c.needs.rest < 0.95);
  }
  if (k === 'sleep') {
    // 睡眠の時間が終わったら、ある程度休めていれば起きる
    return c.asleep && s !== 'sleep' && s !== 'any' && c.needs.rest >= 0.6;
  }
  if (c.needs.food < 0.12 && hasFood(w)) return true;
  if (c.needs.rest < 0.08) return true;
  // 生活リズムが切り替わったら、その時間の行動へ（運搬・建設などの途中の仕事は区切りまで続ける）
  if (s === 'sleep' && c.needs.rest < 0.95 && (SCHEDULE_BREAKABLE.has(k) || isWorkJob(k))) return true;
  if (s === 'joy' && c.needs.joy < 0.95 && (k === 'wander' || k === 'idle' || isWorkJob(k))) return true;
  if (s === 'work' && (k === 'wander' || k === 'idle' || k === 'relax' || k === 'pet')) return true;
  return false;
}

/** 仕事の優先度で選ばれる種類の仕事か（区切りのよい所で切り上げられるもの） */
function isWorkJob(k: string): boolean {
  return ['build', 'cut', 'harvest', 'mine', 'sow', 'research', 'cook', 'hunt'].includes(k);
}

function hasFood(w: World): boolean {
  for (const s of w.items.values()) if (ITEM_BY_KEY[s.def].nutrition) return true;
  return false;
}

function think(c: Colonist, w: World): Job | null {
  const n = c.needs;
  const s = scheduleNow(c, w);
  if (n.food < 0.3) {
    const j = findFood(c, w);
    if (j) return j;
  }
  // 眠気: 睡眠の時間なら休み足りなければ寝る。仕事の時間はぎりぎりまで起きている
  if (n.rest < (s === 'work' ? 0.12 : 0.25) || (s === 'sleep' && n.rest < 0.95)) {
    return findBed(c, w) ?? makeJob('sleep', w.idx(c.x, c.y));
  }
  // けがの手当て（出血しているか痛みが強いときは自分で）
  const h = c.health;
  if (untended(h) && (bleedRate(h) > 0 || pain(h) >= 15)) return makeJob('tend', w.idx(c.x, c.y), { targetId: c.id });
  // 失った部位があり、魔導義肢があれば取り付けに行く
  if (missingParts(h).length) {
    const j = findProsthetic(c, w);
    if (j) return j;
  }
  // 運んできた荷物・作った物を備蓄所へ下ろす
  const unload = findUnload(c, w);
  if (unload) return unload;
  // 娯楽の時間は遊ぶ。仕事の時間は遊びに行かない（娯楽が尽きかけていれば別）
  if (s === 'joy' && n.joy < 0.98) return findJoy(c, w);
  if (n.joy < (s === 'work' ? 0.1 : 0.35) && w.rng.next() < 0.6) return findJoy(c, w);
  // 気分が低いとたまにサボる（軽め）
  if (s !== 'work' && n.mood < 0.3 && w.rng.next() < 0.25) {
    emote(c, w, '…');
    return makeJob('idle', w.idx(c.x, c.y));
  }
  // 自分のベッドがなければ、空いているベッドを自分のものにしに行く
  const claim = findClaimBed(c, w);
  if (claim) return claim;
  for (let p = 1; p <= 4; p++) {
    for (const wt of WORK_TYPES) {
      if (c.priorities[wt.key] !== p) continue;
      const j = WORK_FINDERS[wt.key](c, w);
      if (j) return j;
    }
  }
  // 持ち歩く食料がなければ料理を拾っておく
  const kit = findFoodKit(c, w);
  if (kit) return kit;
  if (w.rng.next() < 0.15) {
    const pet = findPet(c, w);
    if (pet) return pet;
  }
  // 仕事がなければ遊ぶ（仕事の時間はぶらぶらして次の仕事を待つ）
  if (s !== 'work' && n.joy < 0.9 && w.rng.next() < 0.4) return findJoy(c, w);
  return wanderJob(c, w);
}

function wanderJob(c: Colonist, w: World): Job | null {
  for (let k = 0; k < 6; k++) {
    const x = c.x + w.rng.int(9) - 4, y = c.y + w.rng.int(9) - 4;
    if (!w.inBounds(x, y)) continue;
    const i = w.idx(x, y);
    if (!w.walkable(i)) continue;
    const p = w.path(w.idx(c.x, c.y), i, false);
    if (!p) continue;
    c.path = p;
    return makeJob('wander', i);
  }
  return makeJob('idle', w.idx(c.x, c.y), { work: 200 });
}

/** 仕事を終える（予約解除・持ち物を置く） */
export function releaseJob(c: Colonist, w: World): void {
  if (c.job) for (const r of c.job.reserve) if (w.reservations.get(r) === c.id) w.reservations.delete(r);
  // 運んでいた相手はその場に降ろす
  if (c.job && (c.job.kind === 'rescue' || c.job.kind === 'capture')) {
    const u = findUnit(w, c.job.targetId!);
    if (u && u.carriedBy === c.id) {
      u.carriedBy = 0;
      u.x = u.fromX = c.x;
      u.y = u.fromY = c.y;
      u.moveProgress = 1;
    }
  }
  // 手に持っていた物はインベントリにしまう（あとで荷下ろしで備蓄所へ）
  if (c.carry) {
    invAdd(c, c.carry);
    c.carry = null;
  }
  if (c.asleep) c.asleep = false;
  c.job = null;
  c.path = [];
  c.thinkCooldown = 0;
}

type Status = 'continue' | 'done' | 'fail';

/** 目的地へ。到着したら true。経路がなければ fail */
function goto(c: Colonist, w: World, job: Job, target: number, adjacent: boolean): boolean | 'fail' {
  const p = w.path(w.idx(c.x, c.y), target, adjacent);
  if (!p) return 'fail';
  if (p.length === 0) return true;
  c.path = p;
  job.fails++;
  return false;
}

/** 作業を進める。speedSkill: 速さに効くスキル（芸術の彫刻は経験値だけでスキルは速さに効かない） */
function work(c: Colonist, w: World, job: Job, amount: number, skill: SkillKey | null, speedSkill: SkillKey | null = skill, bench?: Thing): boolean {
  if (job.kind !== 'clean' && skill !== 'medicine' && tidyUp(c, w, job)) return false;
  job.workTotal = amount;
  job.work += workSpeed(c, speedSkill) * (bench ? w.benchEnergy(bench) : 1);
  if (skill) gainXp(c, w, skill, WORK_XP[skill] ?? 0.1);
  return job.work >= amount;
}

/** 修理の速さ（作業速度100%で1tickあたりの耐久度。木の壁200 ≒ 13分） */
export const REPAIR_PER_TICK = 0.5;

function runJob(c: Colonist, w: World, job: Job): Status {
  switch (job.kind) {
    case 'wander':
      if (job.stage === 0) {
        job.stage = 1;
        job.work = 0;
        return 'continue';
      }
      return ++job.work > 60 + (c.id * 37) % 120 ? 'done' : 'continue';

    case 'idle':
      return ++job.work > 300 ? 'done' : 'continue';

    case 'claimBed': {
      if (!canClaimBed(w, w.things.get(job.targetId!), c)) return 'fail';
      const g = goto(c, w, job, job.target, false);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      assignBed(w, w.things.get(job.targetId!)!, c.id);
      emote(c, w, 'ここで寝よう');
      return 'done';
    }

    case 'clean': {
      // 汚れのマスに立って厚み1つずつ落とす。終わったら近くの同じ部屋の汚れを続けて片づける（最大12マス）
      const f = w.filth.get(job.target);
      if (!f) return nextFilth(c, w, job) ? 'continue' : 'done';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = 0;
      }
      if (!work(c, w, job, FILTHS[f.kind].cleanTicks, null)) return 'continue';
      job.work = 0;
      if (!w.cleanFilth(job.target)) return 'continue';
      return nextFilth(c, w, job) ? 'continue' : 'done';
    }

    case 'eat': {
      if (job.stage === 0 && job.fromInv) {
        // 持ち歩いている食料を出して食べる
        const k = invOf(c).findIndex((it) => isKitFood(it.def));
        if (k < 0) return 'fail';
        c.carry = invTake(c, k, 1);
      } else if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (!s || !ITEM_BY_KEY[s.def].nutrition) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        const def = ITEM_BY_KEY[s.def];
        const n = Math.max(1, Math.ceil((0.98 - c.needs.food) / def.nutrition!));
        c.carry = w.takeItem(job.target, def.mealMood || job.def === 'snack' ? 1 : n);
        w.reservations.delete(`item:${job.target}`);
      }
      if (job.stage === 0) {
        job.fails = 0;
        // テーブルの隣の椅子があれば持って行って座って食べる
        const seat = findSeat(c, w);
        if (seat) {
          job.targetId = seat.id;
          job.reserve.push(`thing:${seat.id}`);
          w.reservations.set(`thing:${seat.id}`, c.id);
          job.stage = 1;
        } else job.stage = 2;
      }
      if (!c.carry) return 'fail';
      if (job.stage === 1) {
        const seat = w.things.get(job.targetId!);
        if (!seat || !w.isSeat(seat)) job.stage = 2;
        else {
          const g = goto(c, w, job, w.idx(seat.x, seat.y), false);
          if (g === 'fail') job.stage = 2;
          else if (!g) return 'continue';
          else job.stage = 3;
        }
      }
      if (++job.work < 90) return 'continue';
      const got = c.carry;
      c.carry = null;
      const def = ITEM_BY_KEY[got.def];
      const snack = def.mealTier === 'dessert';
      // おやつは立ったままでも気にしない
      if (job.stage !== 3) {
        if (!snack) addThought(c, w, 'ateStanding');
      } else {
        roomThought(c, w, 'roomDining', w.idx(c.x, c.y));
        // ソファなど座り心地のよい席で食べた
        const seat = w.things.get(job.targetId!);
        if (seat && !snack && (THING_BY_KEY[seat.def].comfort ?? 1) > 1) addThought(c, w, 'comfySeat');
      }
      {
        c.needs.food = Math.min(1, c.needs.food + got.count * def.nutrition!);
        if (snack) {
          // おやつ: 気分（1日）と娯楽が上がる
          addThought(c, w, 'dessert', { label: `おやつに${itemName(got.def)}を食べた`, mood: def.mealMood });
          c.needs.joy = Math.min(1, c.needs.joy + DESSERT_JOY);
          emote(c, w, 'あま〜い♡', 200);
        } else if (def.mealMood) {
          addThought(c, w, 'meal', { label: `${itemName(got.def)}を食べた`, mood: def.mealMood });
          emote(c, w, def.mealMood >= 0.12 ? 'おいしい〜！' : 'おいしい♪', 200);
        } else {
          if (def.eatThought) addThought(c, w, def.eatThought);
          emote(c, w, 'もぐもぐ');
        }
        // 生肉はときどき食中毒になる
        if (def.rawMeat && w.rng.next() < FOOD_POISON_CHANCE * traitPoisonMult(c)) {
          c.poisonUntil = Math.max(c.poisonUntil ?? 0, w.tick + FOOD_POISON_TICKS);
          w.onLog(`🤢 ${c.name}は生肉で食中毒になった（1日ほど作業と移動が遅くなる）`);
        }
        // 人肉・人肉入りの料理を食べてしまった
        if (def.human && hasTrait(c, 'cannibal')) {
          addThought(c, w, 'ateHumanMeatCannibal');
          emote(c, w, 'じゅるり…♡', 250);
        } else if (def.human) {
          addThought(c, w, 'ateHumanMeat');
          emote(c, w, 'うぅ…なんてことを…', 250);
          w.onLog(`${c.name}は人肉を口にしてしまった…`);
        }
      }
      return 'done';
    }

    case 'bedrest': {
      // ベッドで横になって休む（起きている）。治ったら・1時間ごとに区切って見直す
      const bed = w.things.get(job.targetId!);
      if (!bed || bed.bp) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = 0;
      }
      // 横になっていると少しだけ眠気も取れる
      c.needs.rest = Math.min(1, c.needs.rest + REST_GAIN_BED * BEDREST_REST_SHARE);
      if (!needsBedRest(c, w)) {
        emote(c, w, 'よし！');
        return 'done';
      }
      if (w.tick % 600 === c.id % 600 && !c.emote) emote(c, w, '…', 150);
      return ++job.work >= TICKS_PER_HOUR ? 'done' : 'continue';
    }

    case 'sleep': {
      if (job.stage === 0) {
        if (job.targetId) {
          const bed = w.things.get(job.targetId);
          if (!bed || bed.bp) return 'fail';
          const g = goto(c, w, job, job.target, false);
          if (g === 'fail') return 'fail';
          if (!g) return 'continue';
        }
        job.stage = 1;
      }
      if (job.stage === 1) {
        if (tidyUp(c, w, job)) return 'continue';
        job.stage = 2;
        c.asleep = true;
      }
      const inBed = !!job.targetId && w.mainAt(w.idx(c.x, c.y))?.id === job.targetId;
      const healed = inBed && w.nearMagic('heal', c.x, c.y);
      const bedQ = inBed ? quality(w.things.get(job.targetId!)?.q).rest : 1;
      c.needs.rest = Math.min(1, c.needs.rest + (inBed ? REST_GAIN_BED * bedQ : REST_GAIN_GROUND) * (healed ? 1.3 : 1) * traitRestMult(c) * perkMult(c.magic, 'shortSleep')); // 招き猫人: 短い眠り
      if (w.tick % 300 === 0 && !c.emote) emote(c, w, 'Zz', 200);
      const wake = c.needs.rest >= 1 || (c.needs.food < 0.08 && hasFood(w));
      if (!wake) return 'continue';
      wakeThoughts(c, w, inBed);
      if (inBed && w.nearMagic('heal', c.x, c.y)) addThought(c, w, 'healingLight');
      emote(c, w, 'ふぁ〜');
      return 'done';
    }

    case 'cut':
    case 'harvest': {
      const th = w.things.get(job.targetId!);
      if (!th) return 'fail';
      const d = THING_BY_KEY[th.def];
      if (job.kind === 'harvest' && (th.growth ?? 0) < 1) return 'fail';
      const isCrop = !!d.crop;
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      const crop = d.crop ? CROP_BY_KEY[d.crop] : undefined;
      if (!work(c, w, job, crop ? crop.harvestWork ?? CROP_HARVEST_WORK : d.cutTicks ?? 100, 'plants')) return 'continue';
      // 植物スキルで収穫量アップ（作物・ベリーの収穫は大きく、木材は控えめ：Lv0 0.8倍〜Lv20 1.4倍）
      const cut = job.kind === 'cut';
      const lv = c.skills.plants.level;
      let bonus = cut || crop?.wood ? 0.8 + lv * 0.03 : harvestYieldMult(lv);
      // 肥沃度が収穫量に効く作物（米）
      if (crop) bonus *= cropYieldMult(crop, w.cropFertilityAt(crop.key, w.idx(th.x, th.y)));
      if (!cut) bonus *= elfYield(c); // 実り（大地の智慧）
      for (const [k, n] of Object.entries(d.yields ?? {})) {
        // 木は伐採で木材。茂み・作物を伐採した場合は何も出ない（収穫は採集で）
        if (cut && (d.regrowDays || (isCrop && !crop?.wood))) continue;
        // 育ちきっていない木は育ち具合に応じて少ない（若木は何も出ない）
        const m = crop?.wood ? th.growth ?? 1 : th.mature ?? 1; // 植林した木は育ち具合
        const got = Math.round(n * bonus * m);
        if (m < 1 ? got >= 1 : true) w.dropItem(th.x, th.y, k, Math.max(1, got));
        // 雑草の目利き: 作物の収穫で、収穫量の半分の牧草も取れる
        if (!cut && crop && weedEyeApplies(crop) && w.isResearched('weedeye')) {
          const hay = Math.round(Math.max(1, got) * WEED_EYE_SHARE);
          if (hay > 0) w.dropItem(th.x, th.y, 'hay', hay);
        }
      }
      if (cut || isCrop) w.removeThing(th.id);
      else {
        th.growth = 0;
        w.version++;
      }
      return 'done';
    }

    case 'mine': {
      if (!TERRAINS[w.map.tiles[job.target]].minable) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      if (!work(c, w, job, 520 * (TERRAINS[w.map.tiles[job.target]].mineMult ?? 1), 'mining')) return 'continue';
      w.mineTile(job.target);
      return 'done';
    }

    case 'roof':
    case 'unroof': {
      const build = job.kind === 'roof';
      if (!w.roofTodo.has(job.target) || w.roofArea[job.target] !== (build ? AREA_BUILD : AREA_REMOVE)) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      const amount = (build ? ROOF_WORK : w.roof[job.target] === ROOF_THIN ? THIN_UNROOF_WORK : UNROOF_WORK) * WORK_UNIT;
      if (!work(c, w, job, amount, 'construction')) return 'continue';
      if (build ? !roofSupported(w, job.target) : !roofSafeToRemove(w, job.target)) return 'fail';
      setRoof(w, job.target, build ? ROOF_BUILT : ROOF_NONE);
      return 'done';
    }

    case 'deliver': {
      const th = w.things.get(job.targetId!);
      const box = th?.bp?.delivered ?? th?.craft?.delivered;
      if (!th || !box) return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (!s || !w.fitsFor(th, job.def!, s)) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        c.carry = w.takeItem(job.target, Math.min(job.count!, canCarry(c, s.def)));
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      if (job.stage === 1) {
        const g = goto(c, w, job, w.idx(th.x, th.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        if (c.carry) {
          const need = w.materialNeeds(th).find(([k]) => w.fitsFor(th, k, c.carry!))?.[1] ?? 0;
          const n = Math.min(need, c.carry.count);
          box[c.carry.def] = (box[c.carry.def] ?? 0) + n;
          // 解体する死体は情報ごと預ける
          if (n > 0 && th.craft && ITEM_BY_KEY[c.carry.def].corpse) th.craft.corpse = { ...c.carry, count: 1 };
          if (th.bp?.pack && n > 0 && (c.carry.keep || c.carry.q)) th.bp.keep = { ...c.carry.keep, ...(c.carry.q ? { q: c.carry.q } : {}) };
          c.carry.count -= n;
          if (c.carry.count <= 0) c.carry = null;
          w.version++;
        }
      }
      return 'done';
    }

    case 'reinstall': {
      // 0: 元の家具へ 1: 取り外し 2: 行き先へ 3: 据え付け
      const bp = w.things.get(job.targetId!);
      if (!bp?.bp?.from) return 'fail';
      const half = buildTicks(bp.def, 0.4, stuffOf(bp)); // 取り外しは建設の4割
      if (job.stage === 0 && bp.bp.held) job.stage = 2;
      if (job.stage <= 1) {
        const orig = w.things.get(bp.bp.from);
        if (!orig) return 'fail';
        if (job.stage === 0) {
          const g = goto(c, w, job, w.idx(orig.x, orig.y), true);
          if (g === 'fail') return 'fail';
          if (!g) return 'continue';
          job.stage = 1;
          job.work = 0;
        }
        if (!work(c, w, job, half, 'construction')) return 'continue';
        w.uninstall(bp);
        w.reservations.delete(`thing:${orig.id}`);
        job.stage = 2;
        job.work = 0;
        job.fails = 0;
      }
      if (job.stage === 2) {
        const g = goto(c, w, job, w.idx(bp.x, bp.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 3;
        job.work = 0;
      }
      // 据え付けは手間なし（運んできたらすぐ置ける）
      w.finishReinstall(bp);
      return 'done';
    }

    case 'build': {
      const th = w.things.get(job.targetId!);
      if (!th?.bp) return 'fail';
      const need = th.bp.pack ? 0 : buildTicks(th.def, 1, stuffOf(th)); // 梱包品の据え付けは手間なし
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = (th.bp.progress ?? 0) * need; // 途中まで建てた分から続ける
      }
      if (!work(c, w, job, need, 'construction')) {
        th.bp.progress = job.work / need;
        return 'continue';
      }
      w.finishBlueprint(th, c.skills.construction.level + qualitySkillBonus(c, w, !!THING_BY_KEY[th.def]?.quality) + gothicQuality(c, false, th.def)); // ゴシックの職人・ 霊長者・工夫・福招き・創作のひらめき
      return 'done';
    }

    case 'sow': {
      const crop = w.cropAt(job.target);
      if (w.mainAt(job.target) || !crop || cropThingKey(crop) !== job.def || w.zoneAt(job.target)?.noSow || !w.canSow(crop, job.target)) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      if (!work(c, w, job, SOW_WORK, 'plants')) return 'continue';
      if (w.mainAt(job.target)) return 'fail';
      const [x, y] = w.xy(job.target);
      w.addThing(job.def!, x, y, { growth: 0 });
      return 'done';
    }

    case 'cook': {
      const th = w.things.get(job.targetId!);
      if (!th?.craft || w.materialNeeds(th).length) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, !w.workSpotOf(th!) || job.target !== w.workSpotOf(th!));
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = (th.craft.progress ?? 0) * craftWork(th) * WORK_UNIT; // 途中から続ける
      }
      const r = RECIPE_BY_KEY[th.craft.recipe];
      const bench = THING_BY_KEY[th.def].workbench;
      const skill: SkillKey = benchSkill(bench);
      const need = craftWork(th) * WORK_UNIT;
      if (!work(c, w, job, need, skill, bench === 'art' ? null : skill, th)) {
        th.craft.progress = job.work / need;
        return 'continue';
      }
      // 解体: 死体からお肉と革（料理スキルで量が増える。Lv0 75%・Lv10 100%・Lv20 125%）。まわりに血のあとが0〜2個
      if (r.butcher) {
        const cd = th.craft.corpse ? ITEM_BY_KEY[th.craft.corpse.def].corpse : undefined;
        billFinished(w, th.craft.bill);
        th.craft = undefined;
        const skill = 0.75 + c.skills.cooking.level * 0.025;
        if (cd) stashProduct(c, w, th.x, th.y, cd.item, Math.max(1, Math.round(cd.meat * BUTCHER_MEAT_MULT * skill)));
        if (cd?.leather && cd.leatherCount > 0) stashProduct(c, w, th.x, th.y, cd.leather, Math.max(1, Math.round(cd.leatherCount * BUTCHER_MEAT_MULT * skill)));
        butcherBlood(c, w);
        emote(c, w, '♪');
        return 'done';
      }
      // 材料に人肉が入ると人肉入りの料理になる
      const human = Object.entries(th.craft.delivered).some(([k, n]) => n > 0 && ITEM_BY_KEY[k]?.human);
      const product = human ? humanVariant(productOf(r)) ?? productOf(r) : productOf(r);
      // 料理には品質なし。装備などは製作スキルで7段階の品質
      const artBonus = skill === 'art' && hasTrait(c, 'torturedArtist') ? 3 : 0; // 苦悩する芸術家
      const q = hasQuality(product) ? rollQuality(w.rng, c.skills[skill].level + artBonus + qualitySkillBonus(c, w, true) + gothicQuality(c, skill === 'art') + blessingQuality(c)) : 0; // ゴシックの職人・ 霊長者・工夫・福招き・創作のひらめき
      const stuff = th.craft.stuff;
      billFinished(w, th.craft.bill);
      th.craft = undefined;
      stashProduct(c, w, th.x, th.y, product, r.count ?? 1, q, stuff && !r.plain ? { stuff } : undefined);
      if (q >= 3) w.onLog(`${c.name}が${itemName(product, q, stuff)}を作った！`);
      emote(c, w, q >= 1 ? '✨' : q < 0 ? '…' : '♪');
      return 'done';
    }

    case 'fight': {
      // stage 1: 無関心の反撃（その相手だけ。倒したら仕事に戻る）。戦闘中は体力が減っても逃げない
      const id = fightStep(c, w, job.targetId!, job.stage !== 1);
      if (id === null) return 'done';
      job.targetId = id;
      return 'continue';
    }

    case 'flee': {
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1; // 着いたら縮こまる
      }
      // 敵がいなくなるまで縮こまって隠れている。近づかれたら隠れ場所を変える（次の判断で）
      if (foeDist(w, c.x, c.y) <= HIDE_DANGER || c.needs.food < HIDE_HUNGER) return 'done';
      if (w.tick % 180 === c.id % 180) emote(c, w, 'ぶるぶる…');
      return nearestRaider(c, w, ENGAGE_RANGE + 4) && ++job.work < 4000 ? 'continue' : 'done';
    }

    case 'rescue':
    case 'capture': {
      const u = findUnit(w, job.targetId!);
      const bed = w.things.get(job.dest!);
      if (!u || !bed || bed.bp) return 'fail';
      if (job.stage === 0) {
        const ok = job.kind === 'rescue' ? 'needs' in u && u.downed : !('needs' in u) && u.state === 'downed';
        if (!ok || u.carriedBy) return 'fail';
        const g = goto(c, w, job, w.idx(u.x, u.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        u.carriedBy = c.id;
        job.stage = 1;
        job.fails = 0;
      }
      const [bx, by] = bedHead(bed);
      const g = goto(c, w, job, w.idx(bx, by), false);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      u.carriedBy = 0;
      u.x = u.fromX = bx;
      u.y = u.fromY = by;
      u.moveProgress = 1;
      u.bedId = bed.id;
      if ('needs' in u) {
        emote(c, w, '大丈夫？');
      } else {
        u.state = 'prisoner';
        u.captureWanted = false;
        u.pmode ??= 'recruit';
        u.food ??= 0.5;
        u.resistance ??= 15 + w.rng.int(20);
        u.nextChatAt = w.tick + 0.25 * TICKS_PER_DAY;
        w.onLog(`${c.name}が${u.name}を捕縛した（捕虜をタップで勧誘・解放を選べます）`);
      }
      w.version++;
      return 'done';
    }

    case 'tend': {
      const u = findUnit(w, job.targetId!);
      if (!u || u.tended || u.carriedBy) return 'fail';
      const self = u === c;
      if ('needs' in u ? !u.downed && !self : u.state !== 'prisoner') return 'fail';
      if (job.stage === 0 && !self) {
        const g = goto(c, w, job, w.idx(u.x, u.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      if (!work(c, w, job, 180, 'medicine')) return 'continue';
      u.tended = true;
      if ('needs' in u) {
        // 薬草軟膏があれば使う（備蓄所の外にあるものも可）。自分での手当ては質が落ちる
        const salve = w.removeFree('salve', 1, undefined, false) > 0;
        const tq = Math.min(1, (0.3 + c.skills.medicine.level * 0.035 + (salve ? SALVE_TQ : 0) + elfTend(c)) * (self ? 0.7 : 1)); // 薬草の知恵（大地の智慧）
        tendAll(u, tq);
        if (salve) emote(c, w, '軟膏で手当て');
        if (!self) {
          addThought(u, w, 'rescued');
          addOpinion(u, c.id, 10);
        }
      } else {
        tendHealth(u.health, Math.min(1, 0.3 + c.skills.medicine.level * 0.035 + elfTend(c)));
      }
      if (!c.emote || c.emote.until <= w.tick) emote(c, w, '手当てした');
      return 'done';
    }

    case 'feedPrisoner': {
      const e = w.enemies.find((x) => x.id === job.targetId);
      if (!e || e.state !== 'prisoner') return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        const d = s && ITEM_BY_KEY[s.def];
        if (!s || !d?.nutrition) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        const need = Math.max(1, Math.ceil((0.9 - (e.food ?? 0)) / d.nutrition));
        c.carry = w.takeItem(job.target, Math.min(need, s.count, canCarry(c, s.def)));
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      const g = goto(c, w, job, w.idx(e.x, e.y), true);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      if (c.carry) {
        const d = ITEM_BY_KEY[c.carry.def];
        e.food = Math.min(1, (e.food ?? 0) + (d.nutrition ?? 0) * c.carry.count);
        // 料理をもらうと少し心を開く
        if (d.mealMood) e.resistance = Math.max(0, (e.resistance ?? 0) - 1);
        c.carry = null;
      }
      e.emote = { text: 'もぐもぐ', until: w.tick + 200 };
      return 'done';
    }

    case 'recruit': {
      const e = w.enemies.find((x) => x.id === job.targetId);
      if (!e || e.state !== 'prisoner' || (e.pmode ?? 'recruit') !== 'recruit') return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, w.idx(e.x, e.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        emote(c, w, 'ねえ、ここで暮らさない？', 250);
      }
      if (!work(c, w, job, 300, 'social')) return 'continue';
      const social = c.skills.social.level;
      const down = (3 + social * 0.8) * (0.7 + c.needs.mood * 0.6);
      e.resistance = Math.max(0, (e.resistance ?? 0) - down);
      e.nextChatAt = w.tick + 0.35 * TICKS_PER_DAY;
      gainXp(c, w, 'social', 30); // 勧誘の会話1回ぶん
      if (e.resistance <= 0) {
        if (w.rng.next() < 0.45 + social * 0.05) {
          recruitPrisoner(w, e, c);
          return 'done';
        }
        e.emote = { text: 'もう少し考えさせて…', until: w.tick + 250 };
      } else {
        e.emote = { text: w.rng.pick(['ふん…', 'うーん', '…']), until: w.tick + 200 };
      }
      return 'done';
    }

    case 'trade': {
      // 行商人のところへ行き、取引の画面が閉じられるまでそばにいる
      const v = w.visitors.find((x) => x.id === job.targetId);
      if (!v || v.state === 'leave' || v.negotiator !== c.id) return 'fail';
      if (!v.negotiating) {
        const g = goto(c, w, job, w.idx(v.x, v.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        if (Math.max(Math.abs(v.x - c.x), Math.abs(v.y - c.y)) > 1) return 'continue';
        v.negotiating = true;
        v.path = [];
        job.fails = 0;
        emote(c, w, 'こんにちは！');
        w.onTradeReady(v.id);
        w.version++;
      }
      return 'continue';
    }

    case 'relax': {
      const th = job.targetId ? w.things.get(job.targetId) : undefined;
      if (job.targetId && (!th || th.bp)) return 'fail';
      const d = th ? { ...THING_BY_KEY[th.def], joy: joyOf(th.def, w.isSeat(th)) } : undefined;
      if (th && !d?.joy) return 'fail';
      if (job.stage === 0) {
        if (th) {
          const g = goto(c, w, job, job.target, !!d?.blocks);
          if (g === 'fail') return 'fail';
          if (!g) return 'continue';
        }
        job.stage = 1;
        if (th) roomThought(c, w, 'roomRec', w.idx(c.x, c.y));
        emote(c, w, d?.joy ? `${d.joy.label}♪` : isNight(w) ? '星がきれい' : 'のんびり', 200);
      }
      c.needs.joy = Math.min(1, c.needs.joy + ((d?.joy?.perHour ?? JOY_IDLE_PER_HOUR) * (th ? quality(th.q).joy : 1)) / TICKS_PER_HOUR);
      if (d?.joy?.skill) gainXp(c, w, d.joy.skill, 0.02);
      // 家具なしは短めに切り上げて、空いた家具があればそちらへ
      if (++job.work < (th ? RELAX_MAX : TICKS_PER_HOUR) && c.needs.joy < 0.98) return 'continue';
      if (d?.joy?.thought) addThought(c, w, d.joy.thought);
      return 'done';
    }

    case 'equip': {
      const s = w.items.get(job.target);
      if (!s || s.def !== job.def) return 'fail';
      const g = goto(c, w, job, job.target, false);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      const got = w.takeItem(job.target, 1)!;
      const d = GEAR_BY_KEY[got.def];
      if (!canWear(d, c.gender)) {
        w.dropItem(c.x, c.y, got.def, 1, got.q, 0, got.keep);
        return 'fail';
      }
      for (const old of putOn(c, { def: got.def, q: got.q ?? 0, ...(got.keep?.stuff ? { stuff: got.keep.stuff } : {}) })) w.dropItem(c.x, c.y, old.def, 1, old.q, 0, gearKeep(old));
      emote(c, w, d.slot === 'weapon' || d.slot === 'armor' ? '装備した！' : '着替えた！');
      return 'done';
    }

    case 'awaken': {
      const def = job.def ?? '';
      if (!isMagicItem(def) || cannotUseMagicItem(c, def)) return 'fail';
      const s = w.items.get(job.target);
      if (!s || s.def !== def) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        emote(c, w, magicItemIcon(def), 200);
      }
      // 手に取って、しばらく瞑想する（巻物は読む）。中断されたらアイテムは残る
      const total = magicItemTicks(c, def);
      job.workTotal = total;
      job.work++;
      if (job.work < total) return 'continue';
      w.takeItem(job.target, 1);
      w.notice(useMagicItem(c, w, def));
      w.effects.push({ x1: c.x, y1: c.y, x2: c.x, y2: c.y, kind: 'spell', until: w.tick + 60, r: 1.2 });
      emote(c, w, def === OBLIVION ? '💧' : '✨', 240);
      return 'done';
    }

    case 'prosthetic': {
      const part = missingParts(c.health)[0];
      if (!part) return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (!s || s.def !== 'prosthetic') return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        w.takeItem(job.target, 1);
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
      }
      if (!work(c, w, job, 400, 'medicine')) return 'continue';
      installProsthetic(c, w, part);
      return 'done';
    }

    case 'research': {
      const th = w.things.get(job.targetId!);
      if (!th || th.bp || !w.research.current) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, !w.workSpotOf(th!) || job.target !== w.workSpotOf(th!));
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      w.addResearch(workSpeed(c, 'intellect') * w.benchEnergy(th) * RESEARCH_PER_TICK); // 知識Lv4で100%
      gainXp(c, w, 'intellect', WORK_XP.intellect!);
      // 1時間ごとに区切って欲求を見直す
      return ++job.work >= TICKS_PER_HOUR ? 'done' : 'continue';
    }

    case 'refuel': {
      const th = w.things.get(job.targetId!);
      const m = th && fuelSpec(THING_BY_KEY[th.def]);
      if (!th || !m || th.bp) return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (!s || !fuelsOf(THING_BY_KEY[th.def]).includes(s.def)) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        c.carry = w.takeItem(job.target, Math.min(Math.ceil(m.max - (th.fuel ?? 0)), canCarry(c, s.def)));
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      const g = goto(c, w, job, w.idx(th.x, th.y), true);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      if (c.carry) {
        const n = Math.min(c.carry.count, Math.ceil(m.max - (th.fuel ?? 0)));
        th.fuel = Math.min(m.max, (th.fuel ?? 0) + n);
        c.carry.count -= n;
        if (c.carry.count <= 0) c.carry = null;
        w.version++;
      }
      return 'done';
    }

    case 'fillTrough': {
      const th = w.things.get(job.targetId!);
      if (!th || th.bp) return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (!s || s.def !== job.def) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        c.carry = w.takeItem(job.target, Math.min(job.count!, canCarry(c, s.def)));
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      const g = goto(c, w, job, w.idx(th.x, th.y), true);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      if (c.carry) {
        const v = FEED_VALUE[c.carry.def] ?? 0;
        const k = MEAT_FEED.has(c.carry.def) ? 'meatFeed' : MANA_FEED.has(c.carry.def) ? 'manaFeed' : 'feed';
        const n = Math.min(c.carry.count, Math.floor((TROUGH_CAPACITY - (th[k] ?? 0)) / v + 1e-9));
        th[k] = (th[k] ?? 0) + n * v;
        c.carry.count -= n;
        if (c.carry.count <= 0) c.carry = null;
        w.version++;
        gainXp(c, w, 'animals', 10);
      }
      return 'done';
    }

    case 'tame':
    case 'train': {
      // 0: 餌を取りに行く 1: 動物を追いかける 2: 手なずけ・調教を試す（失敗しても餌は使う）
      const a = w.animals.find((x) => x.id === job.targetId);
      if (!a || a.gone) return 'fail';
      if (job.kind === 'tame' ? a.tame || !a.tameWanted || (a.tameRetryAt ?? 0) > w.tick : !a.tame || a.downed || a.asleep || !a.trainOn?.[job.train as TrainKey] || (a.trainAt?.[job.train as TrainKey] ?? 0) > w.tick) return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (!s || s.def !== job.def || s.count < job.count!) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        c.carry = w.takeItem(job.target, job.count!);
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      if (!c.carry || c.carry.def !== job.def || c.carry.count < job.count!) return 'fail';
      if (job.stage === 1) {
        if (Math.max(Math.abs(a.x - c.x), Math.abs(a.y - c.y)) > 1) {
          const p = w.path(w.idx(c.x, c.y), w.idx(a.x, a.y), true);
          if (!p) return 'fail';
          c.path = p.slice(0, 4);
          job.fails++;
          return 'continue';
        }
        a.heldBy = c.id;
        a.path = [];
        job.stage = 2;
      }
      return animalWork(c, w, job, a);
    }

    case 'finish': {
      // ダウンした敵・野生動物にトドメを刺す（すぐに死体になる）
      const e = job.def === 'enemy' ? w.enemies.find((x) => x.id === job.targetId) : undefined;
      const a = job.def === 'animal' ? w.animals.find((x) => x.id === job.targetId) : undefined;
      const u = e ?? a;
      if (!u || u.gone) return 'done';
      if (e ? e.state !== 'downed' || !e.finishWanted || e.carriedBy : !a!.downed || !a!.finishWanted || a!.tame) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, w.idx(u.x, u.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      job.workTotal = FINISH_TICKS;
      if (++job.work < FINISH_TICKS) return 'continue';
      w.effects.push({ x1: c.x, y1: c.y, x2: u.x, y2: u.y, kind: 'melee', until: w.tick + 14 });
      if (e) w.killEnemy(e, `${c.name}が${e.name}にトドメを刺した`);
      else killAnimal(w, a!, `${c.name}が${ANIMAL_BY_KEY[a!.def].name}にトドメを刺した`);
      return 'done';
    }

    case 'gather':
    case 'pet': {
      const a = w.animals.find((x) => x.id === job.targetId);
      if (!a || a.gone || a.downed || (job.kind !== 'pet' && (!a.tame || a.asleep))) return 'fail';
      if (job.kind === 'gather' && a.produce < 1) return 'fail';
      if (job.stage === 0) {
        // 動く相手なので、着くたびに今の位置へ経路を引き直す
        if (Math.max(Math.abs(a.x - c.x), Math.abs(a.y - c.y)) > 1) {
          const p = w.path(w.idx(c.x, c.y), w.idx(a.x, a.y), true);
          if (!p) return 'fail';
          c.path = p.slice(0, 4);
          job.fails++;
          return 'continue';
        }
        a.heldBy = c.id;
        a.path = [];
        job.stage = 1;
      }
      return animalWork(c, w, job, a);
    }

    case 'extinguish': {
      // 火のそばで叩いて勢いを削る（勢いが強いと何度か）。消えたら近くの火へ続ける
      if (!w.fires.map.has(job.target)) return nextFire(c, w, job) ? 'continue' : 'done';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
        job.work = 0;
        job.fails = 0;
      }
      job.workTotal = BEAT_TICKS;
      if (++job.work < BEAT_TICKS) return 'continue';
      job.work = 0;
      const [fx, fy] = w.xy(job.target);
      w.effects.push({ x1: c.x, y1: c.y, x2: fx, y2: fy, kind: 'melee', until: w.tick + 12 });
      if (!beatFire(w, job.target)) return 'continue';
      return nextFire(c, w, job) ? 'continue' : 'done';
    }

    case 'repair': {
      // 傷ついた物のそばで耐久度を戻す（材料はいらない）。コロニーゾーンの外になったらやめる
      const th = w.things.get(job.targetId!);
      if (!th || !w.isDamaged(th)) return 'done';
      if (!w.inHome(job.target)) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      gainXp(c, w, 'construction', WORK_XP.construction ?? 0.1);
      return w.repairThing(th, REPAIR_PER_TICK * workSpeed(c, 'construction')) ? 'done' : 'continue';
    }

    case 'deconstruct':
    case 'uninstall': {
      const th = w.things.get(job.targetId!);
      const des = w.designations.get(job.target);
      if (!th || th.bp || !des || (job.kind === 'uninstall' ? des !== 'uninstall' : !DECON_DESIGNATIONS.includes(des))) return 'fail';
      if (job.stage === 0) {
        const g = goto(c, w, job, job.target, true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 1;
      }
      if (!work(c, w, job, buildTicks(th.def, 0.4, stuffOf(th)), 'construction')) return 'continue'; // 撤去・解体は建設の4割
      if (job.kind === 'uninstall') w.uninstallToItem(th);
      else w.deconstruct(th);
      return 'done';
    }

    case 'hunt': {
      const a = w.animals.find((x) => x.id === job.targetId);
      if (!a || a.gone) return 'done';
      if (a.tame || !a.huntWanted) return 'fail';
      const st = statsOf(c);
      const d = Math.hypot(a.x - c.x, a.y - c.y);
      // 射程に入ったら立ち止まって撃つ・殴る（逃げられたら追いかける）。近接武器や素手でも狩れる
      if (d <= (st.range >= 2 ? st.range * 0.9 : st.range) && hasLOS(w, c, a)) {
        c.path = [];
        if (c.cooldown <= 0 && aimed(w, c, a, st.cooldown)) shootAnimal(c, w, a);
        return 'continue';
      }
      const p = w.path(w.idx(c.x, c.y), w.idx(a.x, a.y), true);
      if (!p) return 'fail';
      c.path = p.slice(0, 4);
      job.fails++;
      return 'continue';
    }

    case 'bury':
    case 'cremate': {
      // 0: 死体を取りに行く 1: お墓・火葬場へ運ぶ 2: 埋める・燃やす
      const dest = w.things.get(job.targetId!);
      if (!dest || dest.bp || (job.kind === 'bury' && dest.buried)) return 'fail';
      if (job.stage === 0) {
        const s = w.items.get(job.target);
        if (s?.keep?.corpse?.order !== job.kind) return 'fail';
        const g = goto(c, w, job, job.target, false);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        c.carry = w.takeItem(job.target, 1);
        w.reservations.delete(`item:${job.target}`);
        job.stage = 1;
        job.fails = 0;
      }
      if (!c.carry?.keep?.corpse) return 'fail';
      if (job.stage === 1) {
        const g = goto(c, w, job, w.idx(dest.x, dest.y), true);
        if (g === 'fail') return 'fail';
        if (!g) return 'continue';
        job.stage = 2;
        job.work = 0;
      }
      if (!work(c, w, job, (job.kind === 'bury' ? BURY_WORK : CREMATE_WORK) * WORK_UNIT, null)) return 'continue';
      const name = corpseName(c.carry.def, c.carry.keep.corpse.name);
      if (job.kind === 'bury') {
        dest.buried = { name, def: c.carry.def, at: w.tick };
        w.onLog(`⚰ ${c.name}が${name}を埋葬した`);
      } else w.onLog(`🔥 ${c.name}が${name}を火葬した`);
      c.carry = null;
      w.version++;
      return 'done';
    }

    case 'haul':
      return haulStep(w, c, job, carryKg(c), (i) => goto(c, w, job, i, false), () => (c.path = []));

    case 'unload':
      return unloadStep(w, c, job, (i) => goto(c, w, job, i, false), () => (c.path = []), true);

    case 'pickup': {
      const s = w.items.get(job.target);
      if (!s || s.forbid || (job.def && s.def !== job.def)) return 'fail';
      const g = goto(c, w, job, job.target, false);
      if (g === 'fail') return 'fail';
      if (!g) return 'continue';
      const n = Math.min(job.count ?? s.count, s.count, invRoom(c, s.def, carryKg(c)));
      if (n <= 0) {
        if (job.pinned) emote(c, w, '重くて持てない…');
        return 'fail';
      }
      const got = w.takeItem(job.target, n)!;
      invAdd(c, job.pinned ? { ...got, pinned: true } : got);
      return 'done';
    }
  }
}

/**
 * 作業でできた物をインベントリに入れる（このあと荷下ろしで備蓄所へ運ぶ）。入りきらない分は (x,y) に置く
 */
function stashProduct(c: Colonist, w: World, x: number, y: number, def: string, count: number, q = 0, keep?: ThingKeep): void {
  const n = Math.min(count, invRoom(c, def, carryKg(c)));
  if (n > 0) invAdd(c, { ...(q && hasQuality(def) ? { def, count: n, q } : { def, count: n }), ...(keep ? { keep } : {}) });
  if (count > n) w.dropItem(x, y, def, count - n, q, 0, keep);
  w.version++;
}

/** 生肉で食中毒になる確率と、治るまでの時間（1日） */
export const FOOD_POISON_CHANCE = 0.1;
export const FOOD_POISON_TICKS = TICKS_PER_DAY;
/** 病弱: 600tickごとに体調を崩す確率（10日に1回くらい） */
export const SICKLY_CHANCE = 1 / 1000;

/** 死体の呼び名（名前があれば名前、動物なら種類） */
export function corpseName(def: string, name?: string): string {
  return name ?? ITEM_BY_KEY[def].name.replace(/の死体$/, '');
}

/** 作業台で今作っているものの工数（解体は死体ごと） */
export function craftWork(th: Thing): number {
  const r = RECIPE_BY_KEY[th.craft!.recipe];
  if (!r.butcher) return r.work * stuffRatio('makeWork', th.craft!.stuff, r.stuff);
  return (th.craft!.corpse ? ITEM_BY_KEY[th.craft!.corpse.def].corpse?.work : undefined) ?? 20;
}

/** 狩猟の一撃 */
function shootAnimal(c: Colonist, w: World, a: Animal): void {
  attackAnimal(w, c, a);
  if (a.gone) emote(c, w, '仕留めた！', 200);
}

/** 住人が一度に運べる重さ（腕を痛めていると減る） */
/** 住人の体格（人間は1。特性の小柄・大柄で ×0.8・×1.2） */
export function colonistBuild(c: Colonist): number {
  return traitBuildMult(c);
}
export function carryKg(c: Colonist): number {
  return Math.round((CARRY_KG * colonistBuild(c) * (speciesBody(c).carry ?? 1) + (boostOf(c)?.carry ?? 0) + powerCarry(c)) * thousandCarry(c) * ryujinCarry(c) * armMult(c.health) * 10) / 10;
}
/** その品物を一度に運べる個数 */
function canCarry(c: Colonist, def: string): number {
  // 手に持つ物もインベントリの重さの上限に入る（何も持てなくても1つは手に持てる）
  return Math.max(1, invRoom(c, def, carryKg(c)));
}

function animalWork(c: Colonist, w: World, job: Job, a: Animal): Status {
  const d = ANIMAL_BY_KEY[a.def];
  if (job.kind === 'pet') {
    job.workTotal = 150;
    if (++job.work < 150) return 'continue';
    addThought(c, w, 'petted');
    emote(c, w, '♡');
    return 'done';
  }
  const amount = job.kind === 'tame' ? 250 : 200;
  if (!work(c, w, job, amount, 'animals')) return 'continue';
  if (job.kind === 'gather') {
    if (!d.produce) return 'fail';
    const n = produceCount(w, a, d.produce.count * (0.8 + c.skills.animals.level * 0.03));
    stashProduct(c, w, a.x, a.y, d.produce.item, n);
    a.produce = 0;
    emote(c, w, '♪');
    return 'done';
  }
  // 餌は成功しても失敗しても使う
  if (c.carry) {
    c.carry.count -= job.count ?? 0;
    if (c.carry.count <= 0) c.carry = null;
  }
  if (job.kind === 'train') return trainResult(c, w, a, job.train as TrainKey);
  const chance = tameChance(c.skills.animals.level, d.tameLevel);
  if (w.rng.next() < chance) {
    tameAnimal(w, a);
    w.onLog(`${c.name}が${d.name}を手なずけた！ 名前は「${a.name}」`);
    emote(c, w, '♡', 240);
  } else {
    emote(c, w, 'むむ…');
    a.tameRetryAt = w.tick + TAME_INTERVAL_HOURS * TICKS_PER_HOUR;
  }
  return 'done';
}

/** 調教の結果: 成功で段階+1。どちらでも半日あける */
function trainResult(c: Colonist, w: World, a: Animal, k: TrainKey): Status {
  const d = ANIMAL_BY_KEY[a.def];
  if (!a.train) return 'fail';
  (a.trainAt ??= {})[k] = w.tick + TRAIN_INTERVAL_DAYS * TICKS_PER_DAY;
  const chance = trainChance(c.skills.animals.level, d.tameLevel);
  if (w.rng.next() < chance) {
    if (a.train[k] < TRAIN_MAX) {
      a.train[k]++;
      if (k === 'growth') syncGrowth(a);
      w.onLog(`${c.name}が${a.name}の${TRAINS[k].name}の調教に成功した（${TRAINS[k].name} ${a.train[k]}）`);
    }
    emote(c, w, '♪');
    a.emote = { text: '♡', until: w.tick + 120 };
  } else emote(c, w, 'むむ…');
  return 'done';
}

/** 消火の続き: 近くのコロニーゾーンの火へ（予約を付け替える） */
function nextFire(c: Colonist, w: World, job: Job): boolean {
  if (++job.count! > 40 || c.needs.hp < FLEE_HP) return false;
  let best = -1, bd = Infinity;
  for (const i of w.fires.map.keys()) {
    if (!w.inHome(i) || w.isReserved(`fire:${i}`, c.id)) continue;
    const [fx, fy] = w.xy(i);
    const d = Math.max(Math.abs(fx - c.x), Math.abs(fy - c.y));
    if (d <= 8 && d < bd) (bd = d), (best = i);
  }
  if (best < 0) return false;
  for (const r of job.reserve) if (w.reservations.get(r) === c.id) w.reservations.delete(r);
  job.reserve = [`fire:${best}`];
  w.reservations.set(job.reserve[0], c.id);
  job.target = best;
  job.stage = 0;
  return true;
}

/** 火事に気づいたら今の仕事をやめて消火に向かう（寝ている・戦っている・手当てなどのときは向かわない） */
const NO_FIRE_BREAK = new Set(['awaken', 'extinguish', 'fight', 'flee', 'rescue', 'tend', 'capture', 'eat', 'prosthetic', 'trade', 'reinstall', 'bury', 'cremate', 'finish']);
function fireReaction(c: Colonist, w: World): void {
  if (c.asleep || (c.job && NO_FIRE_BREAK.has(c.job.kind)) || c.needs.hp < FLEE_HP || c.needs.food < 0.08) return;
  const keep = c.path;
  const j = findExtinguish(c, w);
  if (!j) {
    c.path = keep;
    return;
  }
  const p = c.path;
  if (c.job) releaseJob(c, w);
  c.job = j;
  c.path = p;
  emote(c, w, '火事！');
}

/** 解体のお肉の倍率 */
export const BUTCHER_MEAT_MULT = 2;

/** 解体の血しぶき: 作業している住人のまわり（3×3、同じ部屋・歩けるマス）に0〜2個 */
function butcherBlood(c: Colonist, w: World): void {
  const n = w.rng.int(3);
  const here = w.idx(c.x, c.y);
  const room = w.roomAt(here);
  for (let k = 0; k < n; k++) {
    for (let t = 0; t < 4; t++) {
      const x = c.x + w.rng.int(3) - 1, y = c.y + w.rng.int(3) - 1;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      if (!w.walkable(i) || w.roomAt(i) !== room) continue;
      w.addFilth(i, 'blood');
      break;
    }
  }
}

/** 軽い掃除の範囲（自分を中心に5×5マス）と、1回で落とす厚みの上限 */
export const TIDY_RANGE = 2;
export const TIDY_MAX = 6;

/**
 * 作業・就寝の前の軽い掃除: その場から、自分を中心に5×5マスの汚れを落とす。
 * 屋内で、自分と同じ部屋の汚れだけ（壁越しは無効）。掃除を無効にしている住人はしない。続けるなら true
 */
export function tidyUp(c: Colonist, w: World, job: Job): boolean {
  if (job.tidy === -1) return false;
  if (job.tidy === undefined || !w.filth.has(job.tidy)) {
    const t = job.tidyLeft === 0 ? -1 : tidyTarget(c, w);
    if (t < 0) {
      job.tidy = -1;
      delete job.tidyWork;
      delete job.tidyLeft;
      return false;
    }
    job.tidy = t;
    job.tidyWork = 0;
    job.tidyLeft ??= TIDY_MAX;
  }
  const f = w.filth.get(job.tidy)!;
  job.tidyWork = (job.tidyWork ?? 0) + workSpeed(c, null);
  if (job.tidyWork < FILTHS[f.kind].cleanTicks) return true;
  job.tidyWork = 0;
  job.tidyLeft = (job.tidyLeft ?? TIDY_MAX) - 1;
  if (w.cleanFilth(job.tidy)) job.tidy = undefined;
  return true;
}

function tidyTarget(c: Colonist, w: World): number {
  if (!c.priorities.cleaning) return -1;
  const here = w.idx(c.x, c.y);
  const room = w.roomAt(here);
  if (!room) return -1;
  let best = -1, bd = Infinity;
  for (let dy = -TIDY_RANGE; dy <= TIDY_RANGE; dy++) {
    for (let dx = -TIDY_RANGE; dx <= TIDY_RANGE; dx++) {
      const x = c.x + dx, y = c.y + dy;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      if (!w.filth.has(i) || w.roomAt(i) !== room || w.isReserved(`filth:${i}`, c.id)) continue;
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < bd) (bd = d), (best = i);
    }
  }
  return best;
}

/** 掃除の続き: 近くの同じ部屋の汚れへ（予約を付け替える） */
function nextFilth(c: Colonist, w: World, job: Job): boolean {
  if (++job.count! > 12 || c.needs.food < 0.25 || c.needs.rest < 0.2) return false;
  const room = w.roomAt(job.target);
  const [x, y] = w.xy(job.target);
  let best = -1, bd = Infinity;
  for (const i of w.filth.keys()) {
    // 同じ部屋（屋外なら屋外）で、コロニーゾーンの中の汚れ
    if (w.roomAt(i) !== room || !w.inHome(i) || !w.walkable(i) || w.isReserved(`filth:${i}`, c.id)) continue;
    const [fx, fy] = w.xy(i);
    const d = Math.max(Math.abs(fx - x), Math.abs(fy - y));
    if (d <= 6 && d < bd) (bd = d), (best = i);
  }
  if (best < 0) return false;
  for (const r of job.reserve) if (w.reservations.get(r) === c.id) w.reservations.delete(r);
  job.reserve = [`filth:${best}`];
  w.reservations.set(job.reserve[0], c.id);
  job.target = best;
  job.stage = 0;
  return true;
}

/** 泥のついた足で床を1歩歩いたとき、泥よごれを落とす確率 */
export const FEET_DROP_CHANCE = 0.04;
/**
 * 泥の持ち込み（RimWorld と同じ考え方）: 土・草などを歩くと足に泥がつき（最大3）、
 * 床や岩の地面を歩くとときどき落ちて「泥よごれ」になる
 */
function trackFilth(c: Colonist, w: World, i: number): void {
  const fl = w.floorAt(i);
  const natural = (!fl || !!fl.bp) && (TERRAINS[w.map.tiles[i]].cleanliness ?? 0) < 0;
  if (natural) {
    if ((c.feet ?? 0) < 3 && w.rng.next() < 0.25) c.feet = (c.feet ?? 0) + 1;
  } else if (c.feet && w.rng.next() < FEET_DROP_CHANCE) {
    c.feet--;
    if (!c.feet) delete c.feet;
    w.addFilth(i, 'dirt');
  }
}

/** UI表示用: 今していること */
export function activityLabel(c: Colonist, w?: World): string {
  if (c.downed) return c.carriedBy ? '運ばれている' : c.tended ? (c.bedId ? 'ベッドで療養中' : '手当て済み・療養中') : bleedRate(c.health) > 0 ? 'ダウン（出血中）' : 'ダウン（手当て待ち）';
  if (c.magic?.cast) return `詠唱中: ${SPELL_BY_KEY[c.magic.cast.key]?.name ?? '魔法'}`;
  if (c.drafted) return c.order?.kind === 'attack' ? '命令: 攻撃' : c.order?.kind === 'move' ? '命令: 移動' : c.order?.kind === 'cast' ? `命令: ${SPELL_BY_KEY[c.order.key]?.name ?? '魔法'}` : '命令モード待機';
  if (!c.job) return 'ひと休み';
  if ((c.job.tidy ?? -1) >= 0) return '軽くお掃除中';
  const base = { wander: 'おさんぽ中', clean: '掃除中', idle: 'ぼーっとしている', eat: '食事中', sleep: c.asleep ? '睡眠中' : '寝床へ移動',
    cut: '伐採中', harvest: '収穫中', mine: '採掘中', build: '建設中', deliver: '資材運び中',
    deconstruct: '解体中', haul: '運搬中', sow: '種まき中', cook: '料理中',
    research: '研究中', refuel: '燃料補充中', tame: '手なずけ中', gather: '家畜の世話中', pet: 'もふもふ中',
    fillTrough: '餌やり中', train: '調教中', fight: '戦闘中', flee: '避難中', rescue: '救助中', tend: '手当て中', capture: '捕縛中',
    equip: '装備を取りに行く', feedPrisoner: '捕虜に食事を運ぶ', recruit: '捕虜と話す', trade: '行商人と取引', relax: '娯楽中', prosthetic: '義肢の取り付け', awaken: '魔法のアイテムを使う（瞑想中）', claimBed: '自分のベッドを決めに行く', bedrest: c.job.stage >= 1 ? 'ベッドで休息中' : 'ベッドへ休みに行く', pickup: '拾いに行く', unload: '荷物を備蓄所へ下ろす', reinstall: '', uninstall: '撤去中（梱包）',
    hunt: '狩猟中', finish: 'トドメを刺しに行く', extinguish: '消火中', bury: c.job.stage === 2 ? '埋葬中' : '死体を運んでいる', cremate: c.job.stage === 2 ? '火葬中' : '死体を運んでいる', repair: '修理中', roof: '屋根を張っている', unroof: '屋根を外している' }[c.job.kind];
  if (c.job.kind === 'relax' && w) {
    const th = c.job.targetId ? w.things.get(c.job.targetId) : undefined;
    const j = th ? joyOf(th.def, w.isSeat(th)) : undefined;
    return j ? `${j.label}中` : 'のんびり中';
  }
  if (c.job.kind === 'reinstall') {
    const name = w ? THING_BY_KEY[w.things.get(c.job.targetId ?? -1)?.def ?? '']?.name ?? '家具' : '家具';
    return c.job.stage <= 1 ? `${name}を取り外し中` : c.job.stage === 2 ? `${name}を運んでいる` : `${name}を据え付け中`;
  }
  if (c.job.kind === 'cook' && w) {
    // 調理台なら料理、工作台なら製作
    const th = w.things.get(c.job.targetId ?? -1);
    if (th) {
      const r = th.craft ? RECIPE_BY_KEY[th.craft.recipe] : undefined;
      const b = THING_BY_KEY[th.def].workbench;
      if (b === 'butcher') return th.craft?.corpse ? `${corpseName(th.craft.corpse.def, th.craft.corpse.keep?.corpse?.name)}を解体中` : '解体中';
      const what = r ? `${ITEM_BY_KEY[productOf(r)]?.name ?? recipeLabel(r)}を` : '';
      return b === 'craft' || b === 'sew' || b === 'magitech' ? `${what}製作中` : b === 'art' ? `${what}彫刻中` : b === 'mill' ? '小麦を挽いている' : `${what}料理中`;
    }
  }
  return base;
}
