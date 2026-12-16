/**
 * 種族職「月の叡智」（ウサリア）: 自分を高めて遠くから射抜く。常に効く力は hasPerk で読む。
 * - 月光の眼: 切り替え式。遠距離武器（弓・銃。role 'ranged'）の命中と射程が上がり、最大マナが減る（ユーザー決定）
 * - 跳躍: 見えている近くの場所へ跳ぶ（ユーザー決定: ブリンクと同じく見える場所だけ。違いは自動で間合いを取ること）
 * - 思考加速: 状態効果 'think'（作業と遠距離攻撃の間隔）
 * - 月影の矢: 直線上の敵すべてを貫く、防具を無視する一撃
 * - 望月: 状態効果 'mochizuki'。使ったときの月の満ち欠けで長さが変わる（新月×1〜満月×2。ユーザー決定）
 * - 夜の射撃（常に効く力）: 暗い所で射撃の命中+15%（ユーザー決定: 夜は射撃だけ）
 */
import { TICKS_PER_SEC, hopEffect, mochizukiEffect, moonArrowEffect, moonEyeEffect, thinkEffect } from '../data/spells';
import { PERK } from '../data/jobs';
import { GEAR_BY_KEY } from '../data/gear';
import { moonFullness } from '../core/time';
import { addBuff, buffOf, type Buffed } from './buffs';
import { dist, hasLOS, type Unit } from './combat';
import { beginCast, cannotCast, hasPerk, profOf, type Mage, type MagicState } from './magic';
import { foesOf, lineTiles, spellHit, type SpellTarget } from './spellcast';
import { DARK_LIGHT, type World } from './world';

export const USAGI_SPELLS = ['moonEye', 'hop', 'thinkAccel', 'moonArrow', 'mochizuki'];
type U = Buffed & { magic?: MagicState };

// ---------- 遠距離武器への効き目（statsOf・attack・aimed から） ----------
/** 射程の上乗せ（マス） */
export function usagiRange(u: U): number {
  const m = u.magic;
  if (!m) return 0;
  return (hasPerk(m, 'rangeUp') ? PERK.rangeUp : 0) + (m.spells.moonEye?.on ? moonEyeEffect(profOf(m, 'moonEye')).range : 0);
}
/** 命中の倍率 */
export function usagiAcc(u: U): number {
  const m = u.magic;
  return m?.spells.moonEye?.on ? moonEyeEffect(profOf(m, 'moonEye')).acc : 1;
}
/** 攻撃の間隔の倍率（思考加速・望月） */
export function usagiCd(u: U): number {
  // statsOf は時刻を持たないので、切れた状態効果は毎秒の掃除（pruneBuffs）に任せる（加速の魔法などと同じ）
  if (!u.buffs?.length) return 1;
  const t = u.buffs.find((b) => b.key === 'think');
  return (t ? thinkEffect(t.power).cd : 1) * (u.buffs.some((b) => b.key === 'mochizuki') ? mochizukiEffect(0).cd : 1);
}
/** 命中の下限（望月。なければ 0） */
export function usagiSureHit(u: U, tick: number): number {
  return buffOf(u, 'mochizuki', tick) ? mochizukiEffect(0).acc : 0;
}
/** 狙う時間の倍率 */
export function aimMult(u: U): number {
  return hasPerk(u.magic, 'aimFast') ? PERK.aimFast : 1;
}
/** 暗い所での射撃の命中の倍率 */
export function nightShotMult(w: World, u: U & { x: number; y: number }): number {
  if (!hasPerk(u.magic, 'nightShot')) return 1;
  return w.lightAt(w.idx(u.x, u.y)) < DARK_LIGHT ? PERK.nightShot : 1;
}
/** 作業速度の倍率（知識・医術の常に効く力と思考加速） */
export function usagiWork(u: U, skill: string | null): number {
  const t = u.buffs?.find((b) => b.key === 'think'); // 切れたものは毎秒の掃除に任せる
  const study = (skill === 'intellect' || skill === 'medicine') && hasPerk(u.magic, 'studyMed') ? PERK.studyMed : 1;
  return study * (t ? 1 + thinkEffect(t.power).work : 1);
}

// ---------- 魔法 ----------
/** 跳躍の着地点の問題（なければ null） */
export function hopProblem(w: World, key: string, x: number, y: number): string | null {
  if (key !== 'hop') return null;
  return w.walkable(w.idx(x, y)) ? null : '跳べない場所です';
}

/** 狙う魔法（applySpell から）: 跳躍・月影の矢 */
export function applyUsagiSpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  if (key === 'hop') {
    w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'hop', until: w.tick + 24 });
    u.x = u.fromX = t.x;
    u.y = u.fromY = t.y;
    u.moveProgress = 1;
    u.path = [];
    return true;
  }
  if (key === 'moonArrow') {
    const e = moonArrowEffect(p);
    const tiles = lineTiles(w, u, t.x, t.y, e.length);
    if (!tiles.length) return false;
    const [ex, ey] = tiles[tiles.length - 1];
    w.effects.push({ x1: u.x, y1: u.y, x2: ex, y2: ey, kind: 'moonarrow', until: w.tick + 30 });
    const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
    for (const f of foesOf(w, u)) if (on.has(w.idx(f.x, f.y))) spellHit(w, u, f, e.dmg, 'cut', true);
    return true;
  }
  return false;
}

/** 自分にかける魔法（castSpell から）: 思考加速・望月 */
export function castUsagiSelf(u: Mage, w: World, key: string, p: number): void {
  if (key === 'thinkAccel') {
    addBuff(u as Buffed, 'think', w.tick, Math.round(thinkEffect(p).secs * TICKS_PER_SEC), p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 40, r: 0.6 });
  } else if (key === 'mochizuki') {
    const full = moonFullness(w.tick);
    addBuff(u as Buffed, 'mochizuki', w.tick, Math.round(mochizukiEffect(p).secs * (1 + full) * TICKS_PER_SEC), p);
    w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'moon', until: w.tick + 90, r: 1.5 });
  }
}

/** 跳躍の自動: 敵から離れる方で、いちばん遠くなる見えている場所（なければ null） */
export function hopAway(w: World, u: Unit, range: number): { x: number; y: number } | null {
  const foes = foesOf(w, u).filter((f) => dist(u, f) <= range + 8);
  const near = (x: number, y: number) => Math.min(...foes.map((f) => Math.hypot(f.x - x, f.y - y)));
  const r = Math.floor(range);
  let best: { x: number; y: number } | null = null, bs = near(u.x, u.y) + 1.5; // 少しでも離れられる所だけ
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = u.x + dx, y = u.y + dy;
      if (Math.hypot(dx, dy) > range || !w.inBounds(x, y) || !w.walkable(w.idx(x, y))) continue;
      const s = near(x, y);
      if (s <= bs || !hasLOS(w, u, { x, y })) continue;
      (bs = s), (best = { x, y });
    }
  }
  return best;
}

/** 跳躍で間合いを取る近さ・思考加速/望月を使う近さ */
const HOP_NEAR = 2;
const BUFF_NEAR = 12;

/** 月の叡智の自動の攻撃魔法の、いちばん長い射程 */
export function usagiAutoRange(u: Unit): number {
  const m = u.magic;
  if (!m) return 0;
  let r = 0;
  if (m.spells.hop?.auto) r = HOP_NEAR;
  if (m.spells.thinkAccel?.auto || m.spells.mochizuki?.auto) r = Math.max(r, BUFF_NEAR);
  if (m.spells.moonArrow?.auto) r = Math.max(r, moonArrowEffect(profOf(m, 'moonArrow')).length);
  return r;
}

/** 戦闘中の自動使用（tryCombatSpell から）。始めたら true */
export function tryUsagiInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic!;
  if (!USAGI_SPELLS.some((k) => m.spells[k])) return false;
  const d = dist(u, foe);
  const ready = (k: string) => !!m.spells[k]?.auto && !cannotCast(u, w, k);
  const ranged = rangedOf(u);
  // 跳躍: 遠距離武器で、敵がすぐそば
  if (ranged && d <= HOP_NEAR && ready('hop')) {
    const to = hopAway(w, u, hopEffect(profOf(m, 'hop')).range);
    if (to && beginCast(u, w, 'hop', to)) return true;
  }
  if (d <= BUFF_NEAR && ready('mochizuki') && !buffOf(u, 'mochizuki', w.tick) && foesOf(w, u).filter((f) => dist(u, f) <= BUFF_NEAR).length >= 2 && beginCast(u, w, 'mochizuki')) return true;
  if (d <= BUFF_NEAR && ready('thinkAccel') && !buffOf(u, 'think', w.tick) && beginCast(u, w, 'thinkAccel')) return true;
  if (ready('moonArrow') && d <= moonArrowEffect(profOf(m, 'moonArrow')).length && hasLOS(w, u, foe) && beginCast(u, w, 'moonArrow', { x: foe.x, y: foe.y })) return true;
  return false;
}
/** 遠距離武器（弓・銃）を持っているか（住人は装備、敵は武器） */
function rangedOf(u: Unit): boolean {
  const def = 'gear' in u ? u.gear.weapon?.def : u.weapon;
  return !!def && GEAR_BY_KEY[def]?.role === 'ranged';
}
