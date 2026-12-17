import { RYUJIN_TARGETED, applyRyujinSpell, ryujinAutoRange, ryujinSpotProblem, tryRyujinInCombat } from './ryujin';
/**
 * 狙う魔法の効果（マナバレット・ブリンク・イグナイト・フリーズ・ライトニング・チェインボルト・プリズムランス）と、
 * 戦闘中の自動使用。ダメージは敵だけに当たる（住人の魔法なら襲撃者、襲撃者の魔法なら住人）。
 */
import { MAJIN_TARGETED, applyMajinSpell, majinAutoRange, majinPawnProblem, majinSpellMult, tryMajinInCombat } from './majin';
import { MOYO_SPELLS, applyMoyoSpell, moyoAutoRange, tryMoyoInCombat } from './moyo';
import { applyInuSpell, inuAutoRange, tryInuInCombat } from './inu';
import { applyUsagiSpell, hopProblem, tryUsagiInCombat, usagiAutoRange } from './usagi';
import { applyHoard } from './nezumi';
import { ELF_TARGETED, applyElfSpell, elfSpotProblem } from './elf';
import { FOX_SPELLS, applyFoxSpell, foxAutoRange, foxSpotProblem, tryFoxInCombat } from './kitsune';
import { gearOf } from '../data/gear';
import {
  SPELL_BY_KEY, SUMMON_SPELLS, TICKS_PER_SEC, bulletEffect, chainEffect, freezeEffect, igniteEffect, lightningEffect, prismEffect, spellRadius, spellRange,
} from '../data/spells';
import { blocksSight, dist, hasLOS, isColonist, statsOf, type Unit } from './combat';
import { gainXp } from './colonist';
import { isRaider } from './enemies';
import { ignite } from './fire';
import { PART_BY_KEY, partName, type WoundKind } from './health';
import { beginCast, cannotCast, hyperOn, profOf, type Mage } from './magic';
import { applyCatpaw } from './miao';
import { allyProblem, anyPawn, applyHealSpell } from './healing';
import { applyFirstaid, tryHumanInCombat } from './human';
import { applyNatureSpell } from './nature';

const NATURE_SPELLS = new Set(['bumpsand', 'growup', 'improve', 'gravity']);
const ENCHANT_SPELLS = new Set(['power', 'guard', 'quick', 'restless', 'invincible']);
import { applyEnchantSpell } from './enchant';
import { applySummonSpell, summonSpotProblem, summonsOf } from './summon';
import { applyNecroSpell, necroAutoRange, necroSpotProblem, tryNecroInCombat } from './necro';
const NECRO_TARGETED = new Set(['initiation', 'curse', 'necroburst', 'spellseal']);
import { applyChronoSpell, chronoSpotProblem, warpDestProblem } from './chrono';
import { applyBlastSpell, blastAutoRange, tryBlastInCombat, whisperMult } from './blast';
import { applyAstroSpell, astroAutoRange, astroSpotProblem, tryAstroInCombat } from './astro';
import { applySwordSpell, swordAutoRange, tryBladeInCombat } from './sword';
import { applyHeavySpell, heavyAutoRange, tryHeavyInCombat } from './heavy';
import { applyPaladinSpell, holySpotProblem, paladinAutoRange, tryPaladinInCombat } from './paladin';
import { SHADOW_SPELLS } from '../data/spells';
import { applyShadowSpell, shadowAutoRange, shadowProblem, tryShadowInCombat } from './shadow';
import { applyCommanderSpell, tryCommandInCombat } from './command';
import { applyBladeSpell, bladeArtAutoRange, skipProblem, tryBladeArtInCombat } from './blade';
import { applyRedSpell, redProblem, tryRedInCombat } from './redmage';
const ASTRO_TARGETED = new Set(['fortune', 'starray', 'stellar', 'meteor']);
/** 視線の要らない魔法（空から落とす） */
const NO_SIGHT = new Set(['starray', 'meteor', 'lightskip', 'flight', 'skyfall']);
const CHRONO_SPELLS = new Set(['resurrect', 'airwall', 'warp', 'stop', 'accel', 'timeleap']);
import { traitMagicMult } from './traits';
import { snowable } from './weather';
import type { World } from './world';

/** 魔法の狙い（相手の id か場所） */
export interface SpellTarget {
  id?: number;
  x: number;
  y: number;
  /** ワープの送り先 */
  x2?: number;
  y2?: number;
}

/** 詠唱のあいだに相手が動くぶんの射程の余裕 */
const RANGE_SLACK = 1.5;
/** フリーズで積もる雪 */
const FREEZE_SNOW = 60;

/** 魔法の敵（住人なら襲撃中の敵、敵なら倒れていない住人） */
export function foesOf(w: World, u: Unit): Unit[] {
  if (isColonist(u)) return w.enemies.filter((e) => !e.gone && !e.carriedBy && isRaider(e));
  return w.colonists.filter((c) => !c.downed && !c.carriedBy);
}
function alliesOf(w: World, u: Unit): Unit[] {
  if (isColonist(u)) return w.colonists;
  return w.enemies.filter((e) => !e.gone && isRaider(e));
}

/** 魔法の威力の倍率（住人: 魔法スキル・装備・特性） */
export function spellPower(u: Unit): number {
  if (!isColonist(u)) return 1;
  const lv = u.skills.magic.level;
  const xd = u.gear.accessory ? gearOf(u.gear.accessory) : null;
  const hd = u.gear.head ? gearOf(u.gear.head) : null;
  return (0.9 + lv * 0.02) * (xd?.magicMult ?? 1) * (hd?.magicMult ?? 1) * traitMagicMult(u);
}

/** 魔法のダメージ1回（かならず当たる）。pierce = 防具を無視 */
export function spellHit(w: World, a: Unit, t: Unit, base: number, kind: WoundKind, pierce = false): void {
  const armor = pierce ? 0 : statsOf(t).armor * 0.5;
  const sens = isColonist(t) ? traitMagicMult(t) : 1; // 魔力感受性
  const dmg = Math.max(1, Math.round(base * spellPower(a) * majinSpellMult(a) * whisperMult(a) * (1 - armor) * sens * (0.8 + w.rng.next() * 0.4)));
  t.emote = { text: `-${dmg}`, until: w.tick + 40 };
  if (isColonist(t)) {
    const r = w.hurtColonist(t, dmg, kind);
    if (r.lost) t.emote = { text: `-${dmg} ${PART_BY_KEY[r.part].name}を失った`, until: w.tick + 120 };
  } else {
    const r = w.hurtEnemy(t, dmg, kind);
    if (r.lost && !r.fatal) t.emote = { text: `-${dmg} ${partName(t.health, r.part)}`, until: w.tick + 120 };
  }
}

/** 範囲（中心と半径）の中の敵 */
function foesInArea(w: World, u: Unit, x: number, y: number, r: number): Unit[] {
  return foesOf(w, u).filter((f) => Math.abs(f.x - x) <= r && Math.abs(f.y - y) <= r);
}

/** 直線のマス（u から (tx,ty) の方向へ length マス。さえぎる物の手前で止まる） */
export function lineTiles(w: World, u: { x: number; y: number }, tx: number, ty: number, length: number): [number, number][] {
  const dx = tx - u.x, dy = ty - u.y;
  const len = Math.hypot(dx, dy);
  if (!len) return [];
  const out: [number, number][] = [];
  const seen = new Set<number>();
  for (let s = 0.5; s <= length; s += 0.5) {
    const x = Math.round(u.x + (dx / len) * s), y = Math.round(u.y + (dy / len) * s);
    if (!w.inBounds(x, y)) break;
    const i = w.idx(x, y);
    if (seen.has(i) || (x === u.x && y === u.y)) continue;
    if (blocksSight(w, i)) break;
    seen.add(i);
    out.push([x, y]);
  }
  return out;
}

/** 狙う魔法の相手（id で探す。いなければ undefined） */
function foeById(w: World, u: Unit, id: number | undefined): Unit | undefined {
  return id === undefined ? undefined : foesOf(w, u).find((f) => f.id === id);
}

/** その相手・場所に今使えるか（射程と射線）。使えないなら理由 */
export function targetProblem(w: World, u: Unit, key: string, t: SpellTarget, slack = 0): string | null {
  const d = SPELL_BY_KEY[key];
  const p = profOf(u.magic, key);
  const range = spellRange(key, p) + slack;
  if (d.target === 'pawn') {
    const f = foeById(w, u, t.id);
    if (!f) return '相手がいません';
    if (dist(u, f) > range) return '遠すぎます';
    if (!hasLOS(w, u, f)) return '見えません';
    return majinPawnProblem(w, u, key, f); // 隷属の刻印
  }
  if (d.target === 'ally') {
    const f = anyPawn(w, t.id);
    if (!f) return '相手がいません';
    if (f !== (u as unknown) && dist(u, f) > range) return '遠すぎます';
    if (f !== (u as unknown) && key !== 'shadowwarp' && key !== 'return' && !hasLOS(w, u, f)) return '見えません'; // シャドウワープ・リターンは見えなくてよい
    return allyProblem(w, key, f) ?? shadowProblem(w, u, key, t) ?? redProblem(w, u, key, t);
  }
  if (d.target === 'line') return t.x === u.x && t.y === u.y ? '方向を指定してください' : null;
  if (!w.inBounds(t.x, t.y)) return 'マップの外です';
  if (dist(u, t) > range) return '遠すぎます';
  if (!NO_SIGHT.has(key) && (!hasLOS(w, u, t) || blocksSight(w, w.idx(t.x, t.y)))) return '見えません';
  if (key === 'blink' && !w.walkable(w.idx(t.x, t.y))) return '移れない場所です';
  if (key === 'holycharge') return holySpotProblem(w, u, t.x, t.y);
  if (key === 'chaos') return redProblem(w, u, key, t);
  if (key === 'lightskip') return skipProblem(w, u, t.x, t.y);
  if (d.target === 'warp') {
    if (t.x2 === undefined || t.y2 === undefined) return '送り先を指定してください';
    return warpDestProblem(w, u, p, t.x2, t.y2);
  }
  return summonSpotProblem(w, key, t.x, t.y) ?? necroSpotProblem(w, u, key, t.x, t.y) ?? chronoSpotProblem(w, u, key, t) ?? astroSpotProblem(w, key, t.x, t.y) ?? foxSpotProblem(w, key, t.x, t.y) ?? hopProblem(w, key, t.x, t.y) ?? elfSpotProblem(w, key, t.x, t.y) ?? ryujinSpotProblem(w, u, key, t.x, t.y);
}

/** 狙う魔法の効果を出す（詠唱の終わり）。相手がいない・届かないなら false（マナは減らない） */
export function applySpell(mage: Mage, w: World, key: string, p: number, t: SpellTarget): boolean {
  const u = mage as Unit;
  const tg = SPELL_BY_KEY[key].target;
  const slack = tg === 'pawn' || tg === 'ally' ? RANGE_SLACK : 0;
  if (targetProblem(w, u, key, t, slack)) return false;
  if (ENCHANT_SPELLS.has(key)) return applyEnchantSpell(mage, w, key, p, t);
  if (ASTRO_TARGETED.has(key)) return applyAstroSpell(mage, w, key, p, t);
  if (key === 'charge' || key === 'manaslash') return applySwordSpell(mage, w, key, p, t);
  if (key === 'fortress' || key === 'cannon') return applyHeavySpell(mage, w, key, p, t);
  if (key === 'saintguard' || key === 'holycharge') return applyPaladinSpell(mage, w, key, p, t);
  if (SHADOW_SPELLS.includes(key)) return applyShadowSpell(mage, w, key, p, t);
  if (key === 'rescue') return applyCommanderSpell(mage, w, key, p, t);
  if (key === 'lightskip' || key === 'flashedge' || key === 'raythrust') return applyBladeSpell(mage, w, key, p, t);
  if (key === 'return' || key === 'iceflare' || key === 'drain' || key === 'chaos') return applyRedSpell(mage, w, key, p, t);
  if (key === 'firstaid') return applyFirstaid(mage, w, p, t);
  if (key === 'catpaw') return applyCatpaw(mage, w, p, t);
  if (FOX_SPELLS.includes(key)) return applyFoxSpell(mage, w, key, p, t);
  if (key === 'hop' || key === 'moonArrow') return applyUsagiSpell(mage, w, key, p, t);
  if (key === 'pounce') return applyInuSpell(mage, w, key, p, t);
  if (key === 'hoard') return applyHoard(mage, w, p, t);
  if (ELF_TARGETED.includes(key)) return applyElfSpell(mage, w, key, p, t);
  if (RYUJIN_TARGETED.includes(key)) return applyRyujinSpell(mage, w, key, p, t);
  if (MOYO_SPELLS.includes(key)) return applyMoyoSpell(mage, w, key, p, t);
  if (MAJIN_TARGETED.includes(key)) return applyMajinSpell(mage, w, key, p, t);
  if (tg === 'ally' || key === 'healcircle') return applyHealSpell(mage, w, key, p, t);
  if (NATURE_SPELLS.has(key)) return applyNatureSpell(mage, w, key, p, t);
  if (key === 'summon' || SUMMON_SPELLS[key]) return applySummonSpell(mage, w, key, p, t);
  if (NECRO_TARGETED.has(key)) return applyNecroSpell(mage, w, key, p, t);
  if (CHRONO_SPELLS.has(key)) return applyChronoSpell(mage, w, key, p, t);
  if (key === 'bind' || key === 'explosion') return applyBlastSpell(mage, w, key, p, t);
  const fx = (kind: 'fire' | 'frost' | 'bolt' | 'beam' | 'blink' | 'magic', x1: number, y1: number, x2: number, y2: number, ticks: number, r?: number) =>
    w.effects.push({ x1, y1, x2, y2, kind, until: w.tick + ticks, r });
  switch (key) {
    case 'bullet': {
      const f = foeById(w, u, t.id)!;
      fx('magic', u.x, u.y, f.x, f.y, 14);
      spellHit(w, u, f, bulletEffect(p).dmg, 'bruise');
      break;
    }
    case 'lightning': {
      const f = foeById(w, u, t.id)!;
      fx('bolt', f.x, f.y - 6, f.x, f.y, 30, 1);
      spellHit(w, u, f, lightningEffect(p).dmg, 'burn');
      break;
    }
    case 'chain': {
      const e = chainEffect(p);
      let cur = foeById(w, u, t.id)!;
      fx('bolt', u.x, u.y, cur.x, cur.y, 24);
      const hit = new Set<number>();
      for (let n = 0; ; n++) {
        hit.add(cur.id);
        spellHit(w, u, cur, e.dmg, 'burn');
        if (n >= e.jumps) break;
        let next: Unit | undefined, bd = e.hop + 0.01;
        for (const f of foesOf(w, u)) {
          if (hit.has(f.id)) continue;
          const d = dist(cur, f);
          if (d < bd && hasLOS(w, cur, f)) (bd = d), (next = f);
        }
        if (!next) break;
        fx('bolt', cur.x, cur.y, next.x, next.y, 24);
        cur = next;
      }
      break;
    }
    case 'ignite':
    case 'freeze': {
      const r = spellRadius(key, p);
      const allies = alliesOf(w, u);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = t.x + dx, y = t.y + dy;
          if (!w.inBounds(x, y)) continue;
          const i = w.idx(x, y);
          if (key === 'ignite') {
            if (!allies.some((a) => a.x === x && a.y === y)) ignite(w, i, 0.5, true); // 味方のいるマスにはつけない
          } else {
            if (w.fires.map.delete(i)) w.fires.version++;
            if (snowable(w, i)) w.setSnow(i, Math.max(w.snow[i], FREEZE_SNOW));
          }
        }
      }
      const e = key === 'ignite' ? igniteEffect(p) : freezeEffect(p);
      fx(key === 'ignite' ? 'fire' : 'frost', t.x, t.y, t.x, t.y, 40, r);
      fx('magic', u.x, u.y, t.x, t.y, 12);
      for (const f of foesInArea(w, u, t.x, t.y, r)) {
        spellHit(w, u, f, e.dmg, key === 'ignite' ? 'burn' : 'frost');
        if (key === 'freeze') f.slowUntil = Math.max(f.slowUntil ?? 0, w.tick + Math.round(freezeEffect(p).slowSec * TICKS_PER_SEC));
      }
      break;
    }
    case 'prism': {
      const e = prismEffect(p);
      const tiles = lineTiles(w, u, t.x, t.y, e.length);
      if (!tiles.length) return false;
      const [ex, ey] = tiles[tiles.length - 1];
      fx('beam', u.x, u.y, ex, ey, 36);
      const on = new Set(tiles.map(([x, y]) => w.idx(x, y)));
      for (const f of foesOf(w, u)) if (on.has(w.idx(f.x, f.y))) spellHit(w, u, f, e.dmg, 'burn', true);
      break;
    }
    case 'blink': {
      fx('blink', u.x, u.y, t.x, t.y, 30);
      u.x = u.fromX = t.x;
      u.y = u.fromY = t.y;
      u.moveProgress = 1;
      u.path = [];
      break;
    }
    default:
      return false;
  }
  if (isColonist(u) && SPELL_BY_KEY[key].combat) gainXp(u, w, 'magic', 100);
  return true;
}

/** 範囲の魔法を住人が自動で使ってよいか（イグナイトはコロニーゾーンと味方の近くでは使わない） */
function areaSafe(w: World, u: Unit, key: string, x: number, y: number, r: number): boolean {
  if (key !== 'ignite') return true;
  if (!isColonist(u)) return true;
  if (w.inHome(w.idx(x, y))) return false;
  return !w.colonists.some((c) => Math.abs(c.x - x) <= r + 1 && Math.abs(c.y - y) <= r + 1);
}

/** 自動で使う順（強いもの・高いものから） */
const AUTO_ORDER = ['hyper', 'prism', 'lightning', 'chain', 'manaslash', 'shadowslash', 'raythrust', 'iceflare', 'freeze', 'ignite', 'bullet'];

/** 自動で使う攻撃魔法の、いちばん長い射程（使える魔法がなければ 0） */
export function autoSpellRange(u: Unit): number {
  const m = u.magic;
  if (!m || m.cast) return 0;
  let r = Math.max(necroAutoRange(u), blastAutoRange(u), astroAutoRange(u), swordAutoRange(u), heavyAutoRange(u), paladinAutoRange(u), shadowAutoRange(u), bladeArtAutoRange(u), foxAutoRange(u), usagiAutoRange(u), inuAutoRange(u), moyoAutoRange(u), majinAutoRange(u), ryujinAutoRange(u));
  for (const k of AUTO_ORDER) {
    const s = m.spells[k];
    if (s?.auto && SPELL_BY_KEY[k].combat) r = Math.max(r, spellRange(k, profOf(m, k)));
  }
  return r;
}

/**
 * 戦闘中の自動使用: 相手 foe に使える攻撃魔法があれば詠唱を始める。始めたら true。
 * 超集中は敵が近いときに先に使う
 */
export function tryCombatSpell(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic;
  if (!m || m.cast || !Object.keys(m.spells).length) return false;
  if (trySummonInCombat(u, w, foe)) return true;
  if (tryNecroInCombat(u, w, foe)) return true;
  if (tryBlastInCombat(u, w, foe)) return true;
  if (tryAstroInCombat(u, w, foe)) return true;
  if (tryBladeInCombat(u, w, foe)) return true;
  if (tryHeavyInCombat(u, w, foe)) return true;
  if (tryPaladinInCombat(u, w, foe)) return true;
  if (tryShadowInCombat(u, w, foe)) return true;
  if (tryCommandInCombat(u, w, foe)) return true;
  if (tryRedInCombat(u, w, foe)) return true;
  if (tryBladeArtInCombat(u, w, foe)) return true;
  if (tryHumanInCombat(u, w, foe)) return true;
  if (tryFoxInCombat(u, w, foe)) return true;
  if (tryUsagiInCombat(u, w, foe)) return true;
  if (tryInuInCombat(u, w, foe)) return true;
  if (tryMoyoInCombat(u, w, foe)) return true;
  if (tryMajinInCombat(u, w, foe)) return true;
  if (tryRyujinInCombat(u, w, foe)) return true;
  for (const k of AUTO_ORDER) {
    const s = m.spells[k];
    if (!s?.auto || cannotCast(u, w, k)) continue;
    const d = SPELL_BY_KEY[k];
    const p = profOf(m, k);
    if (k === 'hyper') {
      if (!hyperOn(m, w.tick) && dist(u, foe) <= 10 && beginCast(u, w, k)) return true;
      continue;
    }
    if (!d.combat) continue;
    const range = spellRange(k, p);
    if (dist(u, foe) > range || !hasLOS(w, u, foe)) continue;
    if (d.target === 'pawn') {
      if (k === 'chain' && !foesOf(w, u).some((f) => f !== foe && dist(f, foe) <= chainEffect(p).hop)) continue; // 1人ならほかの魔法で
      if (beginCast(u, w, k, { id: foe.id, x: foe.x, y: foe.y })) return true;
    } else if (d.target === 'tile') {
      const r = spellRadius(k, p);
      if (!areaSafe(w, u, k, foe.x, foe.y, r)) continue;
      if (beginCast(u, w, k, { x: foe.x, y: foe.y })) return true;
    } else if (d.target === 'line') {
      if (beginCast(u, w, k, { x: foe.x, y: foe.y })) return true;
    }
  }
  return false;
}

/** 戦闘で自動で呼ぶ召喚獣（強いものから）。敵が10マス以内で、自分の呼んだその召喚獣がいなければ、自分の足もとに呼ぶ */
const AUTO_SUMMONS = ['summonDragon', 'summonDevil', 'summonGolem'];
function trySummonInCombat(u: Unit, w: World, foe: Unit): boolean {
  if (!isColonist(u)) return false;
  const m = u.magic!;
  if (dist(u, foe) > 10) return false;
  for (const k of AUTO_SUMMONS) {
    if (!m.spells[k]?.auto || cannotCast(u, w, k)) continue;
    if (summonsOf(w, u.id, SUMMON_SPELLS[k]).length) continue;
    if (beginCast(u, w, k, { x: u.x, y: u.y })) return true;
  }
  return false;
}

/** 詠唱の進み（0..1。詠唱していなければ null） */
export function castProgress(u: Mage, tick: number): number | null {
  const c = u.magic?.cast;
  if (!c) return null;
  return Math.max(0, Math.min(1, 1 - (c.until - tick) / c.total));
}

/** 鈍足中か */
export function slowed(u: { slowUntil?: number }, tick: number): boolean {
  return (u.slowUntil ?? 0) > tick;
}

/** 命令: 魔法を使う。射程の外なら近づき、届けば詠唱を始める。終わったら 'done' */
export function stepCastOrder(u: Unit, w: World, o: { key: string; id?: number; x: number; y: number; x2?: number; y2?: number }): 'done' | 'continue' {
  if (cannotCast(u, w, o.key)) return 'done';
  const d = SPELL_BY_KEY[o.key];
  let t: SpellTarget = { id: o.id, x: o.x, y: o.y, x2: o.x2, y2: o.y2 };
  if (d.target === 'pawn' || d.target === 'ally') {
    const f = d.target === 'pawn' ? foeById(w, u, o.id) : anyPawn(w, o.id);
    if (!f) return 'done';
    t = { id: f.id, x: f.x, y: f.y };
  }
  const why = targetProblem(w, u, o.key, t);
  if (!why) {
    u.path = [];
    beginCast(u, w, o.key, t);
    return 'done';
  }
  if (d.target === 'line' || why === 'マップの外です' || why === '移れない場所です' || why === '呼び出せない場所です' || why === 'けががありません' || why === '病気ではありません' || why === '死体がありません' || why === '死体かアンデッドがありません' || why === '生き返らせられる住人の死体がありません' || why === '送り先を指定してください' || why === 'マップの外へは送れません' || why === '送れない場所です' || why === '置けない場所です' || why === '住人か家畜を選んでください' || why === 'そばに空きがありません' || why === '自分には使えません' || why === '開けない場所です' || why === '屋根の下からは飛べません' || why === '屋根の下には降りられません' || why === '降りられない場所です' || why === '人がいます') return 'done';
  // 近づく
  if (u.path.length) return 'continue';
  const goal = d.target === 'pawn' || d.target === 'ally' ? w.idx(t.x, t.y) : w.idx(o.x, o.y);
  const p = w.path(w.idx(u.x, u.y), goal, true);
  if (!p || !p.length) return 'done';
  u.path = p.slice(0, 3);
  return 'continue';
}
