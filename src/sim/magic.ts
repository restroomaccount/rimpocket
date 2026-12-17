import { RYUJIN_SELF, castRyujinSelf, ryujinProblem } from './ryujin';
/**
 * 魔法とジョブ（src/data/jobs.ts・src/data/spells.ts）。住人・襲撃者・訪問者が持てる（MagicState）。
 * - マナ: 最大値と回復速度はジョブから（ジョブがなければ 0）。回復の単位は「ゲーム内の1分あたり」
 * - ジョブ経験値: スキル経験値（gainXp で実際に入った量）と、魔法を使ったとき（固定＋消費マナ×係数）
 * - 習得した魔法は MagicState.spells に残り、ジョブを外しても忘れない
 */
import { MAJIN_SELF, affinityMana, castMajinSelf, majinProblem } from './majin';
import { castInuSelf } from './inu';
import { castUsagiSelf } from './usagi';
import { moonEyeEffect } from '../data/spells';
import { castOnibi } from './kitsune';
import { NEZUMI_SELF, castNezumiSelf } from './nezumi';
import { ELF_SELF, castElfSelf } from './elf';
import { castMiaoSelf, miaoProblem, tryAutoCatpaw } from './miao';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import type { Rng } from '../core/rng';
import {
  AWAKEN_SEED, CAST_XP_BASE, CAST_XP_PER_MANA, SUSTAIN_XP_HOURS, JOB_BY_KEY, JOB_LEVEL_GROWTH, JOB_SEEDS, MAX_JOB_LEVEL, OBLIVION, OUTSIDER_CALLINGS, OUTSIDER_CALLING_CHANCE,
  OUTSIDER_JOB_LEVEL, OUTSIDER_RACE_CHANCE, SCROLLS, isRaceJob, jobXpToNext, raceJobFor,
} from '../data/jobs';
import { ITEM_BY_KEY } from '../data/items';
import { GENERIC_SPELLS, PERK, TAIL_MANA, TAIL_REGEN, tailsAt, type PerkKey } from '../data/jobs';
import { MAX_PROF, ORDER_SPELLS, SPELL_BY_KEY, ingenuityEffect, orderEffect, armoredEffect, parryEffect, boostEffect, dryadEffect, imbueEffect, overdriveEffect, castTicks, cleanEffect, focusEffect, hyperEffect, spellCooldownTicks } from '../data/spells';
import type { World } from './world';
import { applySpell, type SpellTarget } from './spellcast';
import { tryAutoHeal } from './healing';
import { tryAutoEnchant } from './enchant';
import { summonsOf } from './summon';
import { buffOf, type Buffed } from './buffs';
import { castDeathless } from './necro';
import { castBlastSelf, chantCut } from './blast';
import { castDistortion, tryAutoAstro } from './astro';
import { castSwordSelf } from './sword';
import { castHeavySelf, tryAutoHeavy } from './heavy';
import { castPaladinSelf, tryAutoPaladin } from './paladin';
import { castBladeSelf } from './blade';
import { castRedSelf, memorizeProblem } from './redmage';
import { castIndomitable, tryAutoFirstaid } from './human';
import { castCommanderSelf, orderOn, tickOrders, tryAutoCommand } from './command';

export interface SpellState {
  /** 累計の使用回数（熟練度のもと） */
  uses: number;
  /** 次に使える tick（切り替え式: 次にオンにしたとき経験値・使用回数が入る tick） */
  ready: number;
  /** 自動で使う */
  auto: boolean;
  /** 切り替え式の魔法がオンか */
  on?: boolean;
  /** オンのまま続いた tick（6時間ごとに使用回数+1） */
  onTicks?: number;
  /** メモライズ（赤魔道士）で覚えた（天職を忘れると一緒に消える） */
  memo?: boolean;
}

export interface MagicState {
  mana: number;
  /** マナの親和の段階（マギウス。Colonist.affinity の写し。最大マナと回復に効く） */
  affinity?: number;
  /** 今のジョブ（種族職と天職を1つずつまで。どちらかは JobDef.race で見分ける） */
  jobs: string[];
  /** ジョブのレベル（忘却の雫で忘れた天職は消える） */
  levels: Record<string, { level: number; xp: number }>;
  /** 習得した魔法 */
  spells: Record<string, SpellState>;
  /** 集中持続: 効果が切れる tick と回復の上乗せ */
  focusUntil?: number;
  focusBonus?: number;
  /** 超集中: 効果が切れる tick と待ち時間の減り（0..1） */
  hyperUntil?: number;
  hyperCut?: number;
  /** 詠唱中の魔法（until に効果が出る。詠唱中は動かない） */
  cast?: CastState;
  /** 招き猫人の九つの命: 次に使える tick（SAVE_VERSION 55） */
  nineUntil?: number;
}

export interface CastState {
  key: string;
  /** 効果が出る tick */
  until: number;
  /** 詠唱の長さ（tick。表示用） */
  total: number;
  /** 相手の id、または場所 */
  id?: number;
  x?: number;
  y?: number;
  /** ワープの送り先 */
  x2?: number;
  y2?: number;
}

/** 魔法を持てる者（住人・襲撃者・訪問者） */
export interface Mage {
  id: number;
  name: string;
  x: number;
  y: number;
  magic?: MagicState;
  emote: { text: string; until: number } | null;
  /** 種族（目覚めの種で就く種族職を決める） */
  species?: string;
}

/** 1分あたり → 1tick あたり */
export const PER_MIN_TO_TICK = 1440 / TICKS_PER_DAY;
/** 身体強化をオンのまま、この時間ごとに使用回数+1 */
export const BOOST_USE_TICKS = TICKS_PER_HOUR * 6;
/** マナの更新間隔（tick） */
const MAGIC_TICK = 60;
/** クリーニングを自動で使う汚れのマス数 */
export const AUTO_CLEAN_MIN = 3;

export function emptyMagic(): MagicState {
  return { mana: 0, jobs: [], levels: {}, spells: {} };
}

/** 熟練度（0..MAX_PROF） */
export function profOf(m: MagicState | undefined, key: string): number {
  const s = m?.spells[key];
  if (!s) return 0;
  const need = SPELL_BY_KEY[key].profUses;
  let p = 0;
  while (p < MAX_PROF && s.uses >= need[p]) p++;
  return p;
}
/** 次の熟練度までの使用回数（最大なら null） */
export function nextProfUses(m: MagicState, key: string): number | null {
  const p = profOf(m, key);
  return p >= MAX_PROF ? null : SPELL_BY_KEY[key].profUses[p];
}

function jobScale(level: number): number {
  return 1 + JOB_LEVEL_GROWTH * (level - 1);
}
/** ジョブから来る最大マナ（身体強化の減少を引く前） */
export function baseMaxMana(m: MagicState | undefined): number {
  if (!m) return 0;
  let s = 0;
  for (const j of m.jobs) s += JOB_BY_KEY[j].mana * jobScale(m.levels[j]?.level ?? 1);
  return s * perkMult(m, 'foxMana') * perkMult(m, 'demonMana') * affinityMana(m) + (tailsOf(m) - 1) * TAIL_MANA; // 狐火: 最大マナ+15%・尻尾・天魔の器・マナの親和
}
/** 狐火の尻尾の本数（尻尾の力がなければ 1） */
export function tailsOf(m: MagicState | undefined): number {
  return hasPerk(m, 'tails') ? tailsAt(m!.levels.r_kitsune?.level ?? 1) : 1;
}
export function maxMana(m: MagicState | undefined): number {
  if (!m) return 0;
  // オン/オフの魔法の代償（身体強化・ドライアディケーション）
  const b = (boostOn(m) ? boostEffect(profOf(m, 'boost')).manaPenalty : 0) + (m.spells.dryad?.on ? dryadEffect(profOf(m, 'dryad')).manaPenalty : 0)
    + (m.spells.overdrive?.on ? overdriveEffect(profOf(m, 'overdrive')).manaPenalty : 0)
    + (m.spells.armored?.on ? armoredEffect(profOf(m, 'armored')).manaPenalty : 0) // 超強化・アームド
    + (m.spells.ingenuity?.on ? ingenuityEffect(profOf(m, 'ingenuity')).manaPenalty : 0) // 工夫
    + (m.spells.moonEye?.on ? moonEyeEffect(profOf(m, 'moonEye')).manaPenalty : 0) // 月光の眼
    + ((o) => (o ? orderEffect(profOf(m, o)).manaPenalty : 0))(orderOn(m)); // 指揮官のオーダー（1つだけ）
  return Math.max(0, baseMaxMana(m) - b);
}
/** マナ回復（1分あたり。集中持続を含む） */
export function manaRegen(m: MagicState | undefined, tick: number): number {
  if (!m) return 0;
  let s = 0;
  for (const j of m.jobs) s += JOB_BY_KEY[j].regen * jobScale(m.levels[j]?.level ?? 1);
  s *= affinityMana(m); // マナの親和
  s += (tailsOf(m) - 1) * TAIL_REGEN; // 狐火の尻尾
  if ((m.focusUntil ?? 0) > tick) s += m.focusBonus ?? 0;
  // オン/オフの魔法の代償（エンチャント・超強化・パリィ）
  if (m.spells.imbue?.on) s *= 1 - imbueEffect(profOf(m, 'imbue')).regenCut;
  if (m.spells.overdrive?.on) s *= 1 - overdriveEffect(profOf(m, 'overdrive')).regenCut;
  if (m.spells.parry?.on) s *= 1 - parryEffect(profOf(m, 'parry')).regenCut; // パリィ
  return s;
}

export function boostOn(m: MagicState | undefined): boolean {
  return !!m?.spells.boost?.on;
}
export interface BoostStats { guard: number; melee: number; carry: number; move: number }
/** 身体強化と超強化（魔剣士）を合わせた効果（どちらもオフなら null）。そのまま足す（上限なし。最大でも 45%+30%=75%） */
export function boostOf(u: { magic?: MagicState }): BoostStats | null {
  const m = u.magic;
  const b = boostOn(m) ? boostEffect(profOf(m, 'boost')) : null;
  const o = m?.spells.overdrive?.on ? overdriveEffect(profOf(m, 'overdrive')) : null;
  if (!b && !o) return null;
  if (!o) return b;
  if (!b) return o;
  return { guard: b.guard + o.guard, melee: b.melee + o.melee, carry: b.carry + o.carry, move: b.move + o.move };
}

// ---------- ジョブ ----------

/** 常に効く力が効いているか（今のジョブのどれかで、そのレベルに達している） */
export function hasPerk(m: MagicState | undefined, key: PerkKey): boolean {
  if (!m) return false;
  for (const j of m.jobs) {
    const lv = m.levels[j]?.level ?? 1;
    if (JOB_BY_KEY[j]?.perks?.some((k) => k.key === key && k.lv <= lv)) return true;
  }
  return false;
}
/** 常に効く力の倍率（効いていなければ 1。品質は上乗せのレベル、効いていなければ 0） */
export function perkMult(m: MagicState | undefined, key: Exclude<PerkKey, 'quality' | 'tradePrice' | 'nineLives' | 'tails'>): number {
  return hasPerk(m, key) ? PERK[key] : 1;
}

/** 種族職（目覚めていなければ undefined） */
export function raceJobIn(m: MagicState | undefined): string | undefined {
  return m?.jobs.find(isRaceJob);
}
/** 天職（なければ undefined） */
export function callingIn(m: MagicState | undefined): string | undefined {
  return m?.jobs.find((j) => !isRaceJob(j));
}

/** ジョブに就けない理由（就けるなら null）。種族職と天職を1つずつまで */
export function cannotTakeJob(u: Mage, job: string): string | null {
  if (!JOB_BY_KEY[job]) return '不明なジョブです';
  const m = u.magic;
  if (m?.jobs.includes(job)) return `すでに「${JOB_BY_KEY[job].name}」に就いています`;
  if (isRaceJob(job) && raceJobIn(m)) return 'すでに目覚めています';
  const cl = callingIn(m);
  if (!isRaceJob(job) && cl) return `天職「${JOB_BY_KEY[cl].name}」を持っています（忘却の雫で忘れられます）`;
  return null;
}

/** ジョブに就く（記録にレベルがあればそこから）。そのレベルまでの魔法を覚える。種族職が先に並ぶ */
export function takeJob(u: Mage, w: World | null, job: string): boolean {
  if (cannotTakeJob(u, job)) return false;
  const m = (u.magic ??= emptyMagic());
  if (isRaceJob(job)) m.jobs.unshift(job);
  else m.jobs.push(job);
  m.levels[job] ??= { level: 1, xp: 0 };
  learnUpTo(u, w, job);
  return true;
}

/** 魔法のアイテム（目覚めの種・天職の書・魔法の巻物・忘却の雫） */
export function isMagicItem(def: string): boolean {
  return def === AWAKEN_SEED || def === OBLIVION || !!JOB_SEEDS[def] || !!SCROLLS[def];
}
/** アイテムで就くジョブ（目覚めの種はその種族の種族職） */
export function jobOfItem(u: Mage, def: string): string | undefined {
  return def === AWAKEN_SEED ? raceJobFor(u.species) : JOB_SEEDS[def];
}
/** 魔法のアイテムを使えない理由（使えるなら null） */
export function cannotUseMagicItem(u: Mage, def: string): string | null {
  const m = u.magic;
  if (def === AWAKEN_SEED) return raceJobIn(m) ? 'すでに目覚めています' : null;
  if (!isMagicItem(def)) return 'このアイテムは使えません';
  if (!raceJobIn(m)) return '目覚めの種で魔法に目覚めてからでないと使えません';
  if (def === OBLIVION) return callingIn(m) ? null : '忘れる天職がありません';
  const sp = SCROLLS[def];
  if (sp) return m!.spells[sp] ? `すでに「${SPELL_BY_KEY[sp].name}」を覚えています` : null;
  return cannotTakeJob(u, JOB_SEEDS[def]);
}
/** 魔法のアイテムの効果（使える前提）。お知らせの文を返す */
export function useMagicItem(u: Mage, w: World | null, def: string): string {
  if (def === OBLIVION) {
    const cl = callingIn(u.magic)!;
    forgetCalling(u, w);
    return `💧 ${u.name}は天職「${JOB_BY_KEY[cl].name}」を忘れた`;
  }
  const sp = SCROLLS[def];
  if (sp) {
    const d = SPELL_BY_KEY[sp];
    u.magic!.spells[sp] = { uses: 0, ready: 0, auto: d.autoDefault };
    w?.onLog(`✨ ${u.name}は魔法「${d.name}」を習得した！`);
    return `📜 ${u.name}は${ITEM_BY_KEY[def].name}を読み、魔法「${d.name}」を覚えた！`;
  }
  const job = jobOfItem(u, def)!;
  const first = !u.magic?.jobs.length;
  takeJob(u, w, job);
  if (first) u.magic!.mana = maxMana(u.magic);
  return def === AWAKEN_SEED
    ? `✨ ${u.name}は魔法に目覚めた！（種族職「${JOB_BY_KEY[job].name}」）`
    : `✨ ${u.name}は天職「${JOB_BY_KEY[job].name}」に就いた！`;
}

/** 天職をレベルごと忘れる。その天職で覚えた魔法（メモライズで覚えた魔法も）と熟練度も消える */
export function forgetCalling(u: Mage, w: World | null): void {
  const m = u.magic;
  const job = callingIn(m);
  if (!m || !job) return;
  const keep = new Set(Object.values(JOB_BY_KEY[raceJobIn(m) ?? '']?.spells ?? {}));
  const drop = new Set(Object.values(JOB_BY_KEY[job].spells));
  for (const [k, s] of Object.entries(m.spells)) if (s.memo) drop.add(k);
  for (const k of drop) {
    if (keep.has(k) || !m.spells[k]) continue;
    if (m.spells[k].on) toggleSpell(u, w, k, false);
    delete m.spells[k];
  }
  if (m.cast && !m.spells[m.cast.key]) delete m.cast;
  m.jobs = m.jobs.filter((j) => j !== job);
  delete m.levels[job];
  m.mana = Math.min(m.mana, maxMana(m));
}

function learnUpTo(u: Mage, w: World | null, job: string): void {
  const m = u.magic!;
  const lv = m.levels[job].level;
  for (const [l, key] of Object.entries(JOB_BY_KEY[job].spells)) {
    if (Number(l) > lv || m.spells[key]) continue;
    const d = SPELL_BY_KEY[key];
    m.spells[key] = { uses: 0, ready: 0, auto: d.autoDefault };
    w?.onLog(`✨ ${u.name}は魔法「${d.name}」を習得した！`);
  }
}

/** 今のジョブすべてに経験値を入れる（レベルアップと魔法の習得も） */
export function addJobXp(u: Mage, w: World | null, amount: number): void {
  const m = u.magic;
  if (!m || !m.jobs.length || amount <= 0) return;
  const callingMult = perkMult(m, 'callingXp'); // 霊長者: 天職の経験値+25%
  for (const j of m.jobs) {
    const st = (m.levels[j] ??= { level: 1, xp: 0 });
    if (st.level >= MAX_JOB_LEVEL) continue;
    st.xp += isRaceJob(j) ? amount : amount * callingMult;
    let up = false;
    while (st.level < MAX_JOB_LEVEL && st.xp >= jobXpToNext(st.level)) {
      st.xp -= jobXpToNext(st.level);
      st.level++;
      up = true;
    }
    if (st.level >= MAX_JOB_LEVEL) st.xp = 0;
    if (up) {
      w?.onLog(`${u.name}のジョブ「${JOB_BY_KEY[j].name}」が Lv${st.level} に上がった！`);
      learnUpTo(u, w, j);
    }
  }
}

// ---------- 魔法 ----------

/** 消費マナ（詠唱で減る。エクスプロージョンは最低限のマナ） */
export function spellCost(u: Mage, key: string): number {
  return SPELL_BY_KEY[key].cost * (1 - chantCut(u as Buffed)) * (GENERIC_SPELLS.includes(key) ? perkMult(u.magic, 'genericCost') : 1); // 霊長者: 汎用魔法の消費マナ−20%
}

/** 魔法を使えない理由（使えるなら null） */
export function cannotCast(u: Mage, w: World, key: string): string | null {
  const m = u.magic;
  const s = m?.spells[key];
  const d = SPELL_BY_KEY[key];
  if (!m || !s || !d) return '習得していません';
  if (m.cast) return '詠唱中';
  if (w && buffOf(u as Buffed, 'seal', w.tick)) return '魔法を封じられている';
  if (w && buffOf(u as Buffed, 'stop', w.tick)) return '時間が止まっている';
  if (w && buffOf(u as Buffed, 'stun', w.tick)) return '気絶している';
  if (d.kind === 'toggle') return null;
  if (s.ready > w.tick) return `あと${fmtHours((s.ready - w.tick) / TICKS_PER_HOUR)}`;
  if (key === 'memorize') { const why = memorizeProblem(m); if (why) return why; }
  { const why = miaoProblem(u, w, key) ?? majinProblem(u, w, key) ?? ryujinProblem(u, w, key); if (why) return why; }
  if (m.mana + 1e-6 < spellCost(u, key)) return 'マナが足りません';
  return null;
}

export function fmtHours(h: number): string {
  if (h < 1) return `${Math.max(1, Math.ceil(h * 60))}分`;
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return mm ? `${hh}時間${mm}分` : `${hh}時間`;
}

/** 使用回数を足し、熟練度が上がったらログ */
function countUse(u: Mage, w: World | null, key: string): void {
  const m = u.magic!;
  const before = profOf(m, key);
  m.spells[key].uses += GENERIC_SPELLS.includes(key) ? perkMult(m, 'genericProf') : 1; // 霊長者: 汎用魔法の熟練度の伸び×1.5
  const after = profOf(m, key);
  if (after > before) w?.onLog(`🌟 ${u.name}の「${SPELL_BY_KEY[key].name}」の熟練度が ${after} に上がった！`);
}

/** 魔法1回ぶんのジョブ経験値（固定＋消費マナ×係数） */
export function castXp(key: string): number {
  return CAST_XP_BASE + SPELL_BY_KEY[key].cost * CAST_XP_PER_MANA;
}

export function hyperOn(m: MagicState | undefined, tick: number): boolean {
  return (m?.hyperUntil ?? 0) > tick;
}
/** 使ったあとの待ち時間（tick）。超集中の間は短くなる（集中持続と超集中そのものは別） */
export function cooldownOf(m: MagicState, key: string, tick: number): number {
  const base = spellCooldownTicks(key, profOf(m, key));
  const cut = key !== 'focus' && key !== 'hyper' && hyperOn(m, tick) ? m.hyperCut ?? 0 : 0;
  return Math.round(base * (1 - cut));
}

/**
 * 魔法の詠唱を始める（詠唱が終わると効果が出る）。切り替え式のオフはすぐ。始められたら true。
 * 狙う魔法は target（相手の id か場所）が要る
 */
export function beginCast(u: Mage, w: World, key: string, target?: SpellTarget): boolean {
  if (cannotCast(u, w, key)) return false;
  const m = u.magic!;
  const d = SPELL_BY_KEY[key];
  if (d.kind === 'toggle' && m.spells[key].on) return toggleSpell(u, w, key, false);
  if (d.target !== 'self' && !target) return false;
  const total = Math.max(1, castTicks(key, profOf(m, key)));
  m.cast = { key, until: w.tick + total, total, ...(target ?? {}) };
  u.emote = { text: `${d.icon}詠唱中…`, until: w.tick + total };
  w.version++;
  return true;
}

/** 詠唱をやめる（マナは減らない） */
export function cancelCast(u: Mage): void {
  if (u.magic?.cast) delete u.magic.cast;
}

/** 詠唱中の処理（毎tick）。終わったら効果を出す */
export function tickCast(u: Mage, w: World): void {
  const c = u.magic?.cast;
  if (!c || w.tick < c.until) return;
  delete u.magic!.cast;
  const target = c.x !== undefined ? { id: c.id, x: c.x, y: c.y!, x2: c.x2, y2: c.y2 } : undefined;
  if (!castSpell(u, w, c.key, target)) u.emote = { text: '魔法が外れた…', until: w.tick + 60 };
}

/** 魔法の効果をすぐ出す（詠唱なし。詠唱の終わり・テスト・デバッグ用）。使えたら true */
export function castSpell(u: Mage, w: World, key: string, target?: SpellTarget): boolean {
  if (cannotCast(u, w, key)) return false;
  const m = u.magic!;
  const d = SPELL_BY_KEY[key];
  const s = m.spells[key];
  if (d.kind === 'toggle') return toggleSpell(u, w, key, !s.on);
  const p = profOf(m, key);
  if (d.target !== 'self') {
    if (!target || !applySpell(u, w, key, p, target)) return false; // 相手がいない・届かない
  }
  if (key === 'explosion') m.mana = 0; // 残りのマナをすべて使う
  else m.mana -= spellCost(u, key);
  s.ready = w.tick + cooldownOf(m, key, w.tick);
  let xpMult = 1;
  if (key === 'hyper') {
    const e = hyperEffect(p);
    m.hyperUntil = w.tick + Math.round(e.hours * TICKS_PER_HOUR);
    m.hyperCut = e.cut;
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 40, r: 0.8 });
  } else if (key === 'whisper' || key === 'pray' || key === 'chant') {
    castBlastSelf(u, w, key, p);
  } else if (key === 'deathless') {
    castDeathless(u, w, p);
  } else if (key === 'enhance') {
    castSwordSelf(u, w, key, p);
  } else if (key === 'shell' || key === 'autorepair') {
    castHeavySelf(u, w, key, p);
  } else if (key === 'selfheal' || key === 'knockaway') {
    castPaladinSelf(u, w, key, p);
  } else if (key === 'luminous' || key === 'possess') {
    castBladeSelf(u, w, key, p);
  } else if (key === 'memorize') {
    castRedSelf(u, w, key);
  } else if (key === 'indomitable') {
    castIndomitable(u, w, p);
  } else if (key === 'sprint' || key === 'howl' || key === 'packhunt' || key === 'wolfform') {
    castInuSelf(u, w, key, p);
  } else if (MAJIN_SELF.includes(key)) {
    castMajinSelf(u, w, key, p);
  } else if (NEZUMI_SELF.includes(key)) {
    castNezumiSelf(u, w, key, p);
  } else if (RYUJIN_SELF.includes(key)) {
    castRyujinSelf(u, w, key, p);
  } else if (ELF_SELF.includes(key)) {
    castElfSelf(u, w, key, p);
  } else if (key === 'thinkAccel' || key === 'mochizuki') {
    castUsagiSelf(u, w, key, p);
  } else if (key === 'onibi') {
    castOnibi(u, w, p);
  } else if (key === 'beckon' || key === 'fukumaneki' || key === 'senkyaku') {
    castMiaoSelf(u, w, key, p);
  } else if (key === 'exhaustion') {
    castCommanderSelf(u, w, key, p);
  } else if (key === 'distortion') {
    castDistortion(u, w, p);
  } else if (key === 'focus') {
    const e = focusEffect(p);
    xpMult = e.hours / SUSTAIN_XP_HOURS; // 長く続くほど多く
    m.focusUntil = w.tick + Math.round(e.hours * TICKS_PER_HOUR);
    m.focusBonus = e.bonus;
  } else if (key === 'clean') {
    const r = cleanEffect(p).radius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = u.x + dx, y = u.y + dy;
        if (x < 0 || y < 0 || x >= w.map.width || y >= w.map.height) continue;
        const i = w.idx(x, y);
        while (w.filth.has(i)) w.cleanFilth(i);
      }
    }
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 40, r });
  }
  u.emote = { text: `${d.icon}${d.name}`, until: w.tick + 120 };
  addJobXp(u, w, castXp(key) * xpMult);
  countUse(u, w, key);
  w.version++;
  return true;
}

/** 切り替え式の魔法のオン/オフ */
export function toggleSpell(u: Mage, w: World | null, key: string, on: boolean): boolean {
  const m = u.magic;
  const s = m?.spells[key];
  if (!m || !s || SPELL_BY_KEY[key]?.kind !== 'toggle' || !!s.on === on) return false;
  // 指揮官のオーダーは同時に1つだけ（ユーザー決定）: ほかのオーダーをオフに
  if (on && ORDER_SPELLS.includes(key)) for (const k of ORDER_SPELLS) if (k !== key && m.spells[k]?.on) (m.spells[k].on = false), (m.spells[k].onTicks = 0);
  s.on = on;
  s.onTicks = 0;
  m.mana = Math.min(m.mana, maxMana(m));
  if (on) {
    const d = SPELL_BY_KEY[key];
    if (w) {
      u.emote = { text: `${d.icon}${d.name}`, until: w.tick + 120 };
      w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 30, r: 0.6 });
    }
    // 付け外しの連打で稼げないよう、経験値と使用回数はオンにして6時間に1回まで
    const now = w?.tick ?? 0;
    if (!w || s.ready <= now) {
      s.ready = now + BOOST_USE_TICKS;
      addJobXp(u, w, castXp(key));
      countUse(u, w, key);
    }
  }
  if (w) w.version++;
  return true;
}

/** まわりの汚れのマス数（クリーニングの自動使用の判断） */
function filthAround(w: World, x: number, y: number, r: number): number {
  let n = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w.map.width || yy >= w.map.height) continue;
      if (w.filth.has(w.idx(xx, yy))) n++;
    }
  }
  return n;
}

/**
 * マナの回復・身体強化の継続回数・自動使用（MAGIC_TICK ごと）。
 * awake: 起きていて動ける（クリーニングの自動使用の条件）・support: ヒールの自動使用をしてよい・
 * idle: 手が空いている（false なら自動使用をしない。住人は何も作業をしていないか、命令モードの待機中）
 */
export function tickMagic(u: Mage, w: World, opts: { awake: boolean; canAct: boolean; support?: boolean; idle?: boolean }): void {
  const m = u.magic;
  if (!m || (w.tick + u.id) % MAGIC_TICK !== 0) return;
  const max = maxMana(m);
  m.mana = Math.min(max, m.mana + manaRegen(m, w.tick) * PER_MIN_TO_TICK * MAGIC_TICK);
  if (m.focusUntil !== undefined && m.focusUntil <= w.tick) delete m.focusUntil, delete m.focusBonus;
  if (m.hyperUntil !== undefined && m.hyperUntil <= w.tick) delete m.hyperUntil, delete m.hyperCut;
  for (const [key, s] of Object.entries(m.spells)) {
    if (!s.on) continue;
    s.onTicks = (s.onTicks ?? 0) + MAGIC_TICK;
    if (s.onTicks >= BOOST_USE_TICKS) {
      s.onTicks -= BOOST_USE_TICKS;
      addJobXp(u, w, castXp(key) * (BOOST_USE_TICKS / TICKS_PER_HOUR / SUSTAIN_XP_HOURS)); // 続けた時間ぶんの経験値
      countUse(u, w, key);
    }
  }
  if (!opts.canAct) return cancelCast(u);
  tickOrders(u, w); // 指揮官のオーダー（オーラ）
  if (m.cast) return;
  // 自動使用は手が空いているときだけ（ユーザー決定: 住人は何も作業をしていないか、命令モードの待機中。相手は射程内だけで、近づいてまでは使わない）
  if (opts.idle === false) return;
  const focus = m.spells.focus;
  if (focus?.auto && !((m.focusUntil ?? 0) > w.tick) && !cannotCast(u, w, 'focus')) return void beginCast(u, w, 'focus');
  // ヒール: ダウン・出血中・重いけがの味方がいたら（support = 起きていて手が空いている）
  if (opts.support && tryAutoHeal(u, w)) return;
  // 応急手当: 出血しているかダウンしている味方がいたら
  if (opts.support && tryAutoFirstaid(u, w)) return;
  // 猫の手: 射程内で仕事をしている住人に
  if (opts.support && tryAutoCatpaw(u, w)) return;
  // 付与術士の魔法（かかっていない味方がいれば）
  if (opts.support && tryAutoEnchant(u, w)) return;
  // レスキューオーダー（手当てされていないけがの味方がいれば）
  if (opts.support && tryAutoCommand(u, w)) return;
  // 占星術士の魔法（ディストーション・占い）
  if (opts.support && tryAutoAstro(u, w)) return;
  // オートリペア（けがをしていたら）
  if (opts.awake && tryAutoHeavy(u, w)) return;
  // セルフヒール（けがをしていたら）
  if (opts.awake && tryAutoPaladin(u, w)) return;
  // サモンフェアリー: 自分のフェアリーがいなければ呼ぶ（住人だけ）
  const fairy = m.spells.summonFairy;
  if (fairy?.auto && opts.support && 'needs' in u && !cannotCast(u, w, 'summonFairy') && !summonsOf(w, u.id, 'fairy').length && w.walkable(w.idx(u.x, u.y))) return void beginCast(u, w, 'summonFairy', { x: u.x, y: u.y });
  const clean = m.spells.clean;
  if (clean?.auto && opts.awake && w.inHome(w.idx(u.x, u.y)) && !cannotCast(u, w, 'clean')) {
    if (filthAround(w, u.x, u.y, cleanEffect(profOf(m, 'clean')).radius) >= AUTO_CLEAN_MIN) beginCast(u, w, 'clean');
  }
}

/** 襲撃者・訪問者・旅人: まれに種族職に目覚めている（さらにまれに天職も）。レベルとそのレベルまでの魔法つき。マナは満タン */
export function rollOutsiderMagic(rng: Rng, species: string | undefined, raceChance = OUTSIDER_RACE_CHANCE, callingChance = OUTSIDER_CALLING_CHANCE): MagicState | undefined {
  const r = rng.next();
  if (r >= raceChance + callingChance) return undefined;
  const u: Mage = { id: 0, name: '', x: 0, y: 0, emote: null, species };
  const [lo, hi] = OUTSIDER_JOB_LEVEL;
  const add = (job: string) => {
    takeJob(u, null, job);
    u.magic!.levels[job].level = lo + rng.int(hi - lo + 1);
    learnUpTo(u, null, job);
  };
  add(raceJobFor(species));
  if (r < callingChance) {
    const total = OUTSIDER_CALLINGS.reduce((t, [, n]) => t + n, 0);
    let x = rng.next() * total;
    const job = OUTSIDER_CALLINGS.find(([, n]) => (x -= n) < 0)?.[0] ?? OUTSIDER_CALLINGS[0][0];
    add(job);
  }
  u.magic!.mana = maxMana(u.magic);
  return u.magic;
}

/**
 * v53以前のセーブ: ジョブの組み替え（ユーザー決定の手順）。
 * 1つ目のジョブを同じレベルの種族職に置き換え、2つ目はそのまま天職に。見習いは消す（2つ目が見習いならその枠は空）。
 * 見習いで覚えた魔法は汎用魔法として残る（spells はそのまま）
 */
export function migrateRaceJobs(m: MagicState, species: string | undefined): void {
  const levels = (m.levels ??= {});
  const [first, second] = m.jobs ?? [];
  const jobs: string[] = [];
  if (first) {
    const race = raceJobFor(species);
    levels[race] = { ...(levels[first] ?? { level: 1, xp: 0 }) };
    if (first !== race) delete levels[first];
    jobs.push(race);
  }
  if (second && second !== 'apprentice' && JOB_BY_KEY[second] && !isRaceJob(second)) jobs.push(second);
  delete levels.apprentice;
  m.jobs = jobs;
  m.mana = Math.min(m.mana ?? 0, maxMana(m));
}

/** ロード時に欠けた項目を補う */
export function normalizeMagic(m: MagicState | undefined): MagicState | undefined {
  if (!m) return undefined;
  m.mana ??= 0;
  m.jobs ??= [];
  m.levels ??= {};
  m.spells ??= {};
  m.jobs = m.jobs.filter((j) => JOB_BY_KEY[j]);
  for (const j of m.jobs) {
    m.levels[j] ??= { level: 1, xp: 0 };
    // 後から足された魔法（例: 癒術士 Lv40 のリザレクション）を、レベルが届いていれば覚える
    for (const [l, key] of Object.entries(JOB_BY_KEY[j]?.spells ?? {})) {
      if (Number(l) <= m.levels[j].level && !m.spells[key] && SPELL_BY_KEY[key]) m.spells[key] = { uses: 0, ready: 0, auto: SPELL_BY_KEY[key].autoDefault };
    }
  }
  return m;
}
