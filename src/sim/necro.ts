/**
 * 闇魔導士の魔法（イニシエーション・カース・ネクロバースト・スペルシール・デスレスナイト）とアンデッド。
 *
 * アンデッドは召喚獣と同じく住人側の家畜（Animal.summon。資産0・食べない・眠らない・死体を残さない）で、
 * SummonState.undead を持つ。時間では消えず、ダウンすると崩れて消える。傷はある程度自然に治り、血は流れない。
 * - 人の死体 → 元の見た目のアンデッド（白骨ならスケルトン）。動物・魔物の死体 → その動物のアンデッド
 * - 強さは死体の状態（新鮮1・腐乱0.8・白骨0.6）と熟練度で決まる
 * - 常に命令モード: 選んで敵をタップ＝攻撃、地面をタップ＝そこで待機。命令がなければ闇魔導士に付き従い、近くの敵と戦う
 * - 同時に動かせる数は熟練度で決まり、超えると古いものから崩れる
 * - 住人の死体を使うと、住人みんなの気分が下がる
 *
 * カース・スペルシール・デスレスナイトは状態効果（buffs。power = 熟練度）。効く量は data/spells の効果関数で決める。
 */
import { ANIMAL_BY_KEY, MONSTER_UNDEAD } from '../data/animals';
import { corpseStage, ITEM_BY_KEY, type CorpseStage } from '../data/items';
import type { PawnLook } from '../data/looks';
import {
  TICKS_PER_SEC, UNDEAD_STAGE_MULT, burstEffect, curseEffect, deathlessEffect, initiationEffect, sealEffect, spellRange,
} from '../data/spells';
import { hashString } from '../core/rng';
import { chaseAndAttack, findTarget, hurtAnimal, isHostileAnimal, type Animal } from './animals';
import { addBuff, type Buffed } from './buffs';
import { addThought } from './colonist';
import { dist, hasLOS, isColonist, type Unit } from './combat';
import { newHealth } from './health';
import { genderFromSeed, rollLook } from './looks';
import { beginCast, cancelCast, cannotCast, profOf, type Mage } from './magic';
import { foesOf, spellHit } from './spellcast';
import { summonerOf, vanishSummon } from './summon';
import type { Colonist } from './types';
import type { World } from './world';

/** アンデッドの状態（SummonState.undead。セーブに入る） */
export interface UndeadState {
  /** 元の死体: 人 / 動物・魔物 */
  kind: 'human' | 'animal';
  /** 起こしたときの死体の状態（強さ） */
  stage: CorpseStage;
  /** 人: 元の名前・見た目・種族 */
  orig?: string;
  look?: PawnLook;
  species?: string;
  /** 住人の死体から */
  colonist?: boolean;
  /** 命令: このマスで待機する（なければ闇魔導士に付き従う） */
  hold?: number;
  /** 命令: この相手を攻撃する */
  attack?: number;
}

/** 戦う相手を探す範囲（闇魔導士か待機の場所から） */
const ENGAGE = 8;
/** 闇魔導士から離れていたら寄っていく距離 */
const FOLLOW = 2;
/** 死体を探す範囲（狙ったマスから） */
const CORPSE_PICK = 1;

// ---------------------------------------------------------------------------
// 状態効果
// ---------------------------------------------------------------------------
const pOf = (u: Buffed, key: string): number | undefined => u.buffs?.find((b) => b.key === key)?.power;
/** カースの移動・与ダメージ・命中の倍率 */
export function curseMove(u: Buffed): number {
  const p = pOf(u, 'curse');
  return p === undefined ? 1 : 1 - curseEffect(p).move;
}
export function curseDmg(u: Buffed): number {
  const p = pOf(u, 'curse');
  return p === undefined ? 1 : 1 - curseEffect(p).dmg;
}
export function curseAcc(u: Buffed): number {
  const p = pOf(u, 'curse');
  return p === undefined ? 1 : 1 - curseEffect(p).acc;
}
export const cursed = (u: Buffed): boolean => pOf(u, 'curse') !== undefined;
/** 魔法を封じられている（スペルシール） */
export const sealed = (u: Buffed): boolean => pOf(u, 'seal') !== undefined;
/** デスレスナイト: 受けるダメージの倍率・傷の治る速さの倍率 */
export function deathlessTaken(u: Buffed): number {
  const p = pOf(u, 'deathless');
  return p === undefined ? 1 : 1 - deathlessEffect(p).cut;
}
export function deathlessHeal(u: Buffed): number {
  const p = pOf(u, 'deathless');
  return p === undefined ? 1 : deathlessEffect(p).heal;
}

// ---------------------------------------------------------------------------
// アンデッド
// ---------------------------------------------------------------------------
export const isUndead = (a: Animal): boolean => !!a.summon?.undead;
/** 住人が起こした、まだいるアンデッド（古い順） */
export function undeadOf(w: World, cid: number): Animal[] {
  return w.animals.filter((a) => !a.gone && a.summon?.by === cid && a.summon.undead).sort((a, b) => a.summon!.at - b.summon!.at);
}
/** アンデッドの強さ */
export function undeadStats(a: Animal) {
  const s = a.summon!;
  const e = initiationEffect(s.p);
  const m = UNDEAD_STAGE_MULT[s.undead!.stage];
  return { dmg: e.dmg * m, size: e.size * m, taken: e.taken, heal: e.heal };
}

/** 死体のアイテム → アンデッドの動物の定義（なれないなら null） */
export function undeadDefOf(corpseDef: string, stage: CorpseStage): string | null {
  const d = ITEM_BY_KEY[corpseDef];
  if (!d?.corpse) return null;
  if (d.corpse.kind === 'human') return stage === 'bones' ? 'skeleton' : 'undead';
  const k = corpseDef.slice('corpse_'.length);
  const key = MONSTER_UNDEAD[k] ?? k;
  return ANIMAL_BY_KEY[key] ? key : null;
}

/** (x,y) のまわり r マスの死体のマス（近い順の最初。なければ null） */
export function corpseNear(w: World, x: number, y: number, r = CORPSE_PICK, filter?: (i: number) => boolean): number | null {
  let best: number | null = null, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const tx = x + dx, ty = y + dy;
      if (!w.inBounds(tx, ty)) continue;
      const i = w.idx(tx, ty);
      const st = w.items.get(i);
      if (!st || !st.keep?.corpse || !ITEM_BY_KEY[st.def]?.corpse) continue;
      if (filter && !filter(i)) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) (bd = d), (best = i);
    }
  }
  return best;
}
/** (x,y) の近くにいる、住人 cid のアンデッド */
function undeadNear(w: World, cid: number, x: number, y: number): Animal | undefined {
  let best: Animal | undefined, bd = 1.6;
  for (const a of undeadOf(w, cid)) {
    const d = dist(a, { x, y });
    if (d < bd) (bd = d), (best = a);
  }
  return best;
}

/** 死体をアンデッドにする（死体のマス i）。起こしたアンデッド（できなければ null） */
export function raiseUndead(w: World, by: Colonist, i: number, p: number): Animal | null {
  const st = w.items.get(i);
  const info = st?.keep?.corpse;
  if (!st || !info) return null;
  const stage = corpseStage(info.rot);
  const def = undeadDefOf(st.def, stage);
  if (!def) return null;
  const d = ANIMAL_BY_KEY[def];
  const human = ITEM_BY_KEY[st.def].corpse!.kind === 'human';
  const [x, y] = w.xy(i);
  w.takeItem(i, 1);
  w.reservations.delete(`item:${i}`);
  // 上限を超えるぶんは古いものから崩れる
  const max = initiationEffect(p).max;
  const mine = undeadOf(w, by.id);
  while (mine.length >= max) vanishSummon(w, mine.shift()!, '');
  const undead: UndeadState = { kind: human ? 'human' : 'animal', stage };
  if (human) {
    undead.orig = info.name;
    const seedId = hashString(info.name ?? `undead${i}`);
    undead.species = info.species ?? 'inu';
    undead.look = info.look ?? rollLook(w.seed, seedId, undead.species, genderFromSeed(w.seed, seedId));
    if (info.colonist) undead.colonist = true;
  }
  const e = initiationEffect(p);
  const m = UNDEAD_STAGE_MULT[stage];
  const name = human ? (stage === 'bones' ? `${info.name ?? '名なし'}の骨` : info.name ?? 'アンデッド') : `${d.name}の屍`;
  const a: Animal = {
    id: w.nextId++, def, name, x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    tame: true, food: 1, produce: 0, idle: 30, leaveAt: Infinity, exit: i, heldBy: 0, tameWanted: false,
    health: newHealth(d.body, d.bodySize * e.size * m),
    summon: { by: by.id, until: 0, p, at: w.tick, undead },
  };
  w.animals.push(a);
  w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'necro', until: w.tick + 60, r: d.size * 1.6 });
  a.emote = { text: '💀', until: w.tick + 120 };
  w.onLog(`💀 ${by.name}が${human ? `${info.name ?? '名もない者'}の亡骸` : `${d.name}の死体`}をアンデッドとして起こした`);
  if (info.colonist) {
    for (const c of w.colonists) addThought(c, w, 'defiledFriend');
    w.notice(`💀 ${info.name ?? '仲間'}の亡骸がアンデッドに…みんなの気分が下がった`);
  }
  w.version++;
  return a;
}

/** 命令: 相手を攻撃する */
export function orderUndeadAttack(a: Animal, id: number): void {
  const u = a.summon?.undead;
  if (!u) return;
  u.attack = id;
  a.fightId = id;
  a.path = [];
}
/** 命令: そのマスで待機する */
export function orderUndeadHold(w: World, a: Animal, x: number, y: number): void {
  const u = a.summon?.undead;
  if (!u) return;
  u.hold = w.idx(x, y);
  u.attack = a.fightId = undefined;
  const p = w.path(w.idx(a.x, a.y), u.hold, false, true);
  a.path = p ?? [];
}
/** 命令を解いて闇魔導士に付き従わせる */
export function freeUndead(a: Animal): void {
  const u = a.summon?.undead;
  if (!u) return;
  u.hold = u.attack = a.fightId = undefined;
  a.path = [];
}

/** 戦う（命令の相手・近くの敵）。戦っているか、付き従っている・待機の場所へ向かっている間は true */
export function undeadCombat(w: World, a: Animal): boolean {
  const u = a.summon!.undead!;
  if (u.attack !== undefined) {
    if (chaseAndAttack(w, a, u.attack)) {
      a.fightId = u.attack;
      return true;
    }
    u.attack = a.fightId = undefined;
  }
  const m = summonerOf(w, a);
  const master = m && !m.downed && !m.carriedBy ? m : undefined;
  const anchor = u.hold !== undefined ? { x: w.xy(u.hold)[0], y: w.xy(u.hold)[1] } : master ?? a;
  if (a.fightId) {
    const t = findTarget(w, a.fightId);
    if (t && dist(t.u, anchor) <= ENGAGE + 2 && chaseAndAttack(w, a, a.fightId)) return true;
    a.fightId = undefined;
  }
  if (w.tick % 20 === a.id % 20) {
    let near: { id: number } | null = null, nd = ENGAGE;
    for (const e of w.enemies) {
      if (e.state !== 'raid' || e.gone) continue;
      const d = dist(e, anchor);
      if (d < nd) (nd = d), (near = e);
    }
    for (const o of w.animals) {
      if (!isHostileAnimal(w, o)) continue;
      const d = dist(o, anchor);
      if (d < nd) (nd = d), (near = o);
    }
    if (near) {
      a.fightId = near.id;
      a.emote = { text: '！', until: w.tick + 100 };
      return chaseAndAttack(w, a, near.id);
    }
  }
  // 待機の場所へ戻る / 闇魔導士のそばへ
  const goal = u.hold !== undefined ? anchor : master;
  if (!goal) return false;
  const far = Math.max(Math.abs(goal.x - a.x), Math.abs(goal.y - a.y)) > (u.hold !== undefined ? 0 : FOLLOW);
  if (far) {
    if (!a.path.length || w.tick % 30 === a.id % 30) {
      const p = w.path(w.idx(a.x, a.y), w.idx(goal.x, goal.y), u.hold === undefined, true);
      a.path = p ? p.slice(0, u.hold !== undefined ? 6 : 4) : [];
    }
  } else if (a.path.length > 1 && w.tick % 30 === a.id % 30) a.path = a.path.slice(0, 1);
  return true;
}

/** 今していること（UI 用） */
export function undeadStatus(w: World, a: Animal): string {
  const u = a.summon!.undead!;
  if (u.attack !== undefined) {
    const t = findTarget(w, u.attack);
    return `命令: ${t && 'name' in t.u ? t.u.name : '相手'}を攻撃`;
  }
  if (a.fightId) return '戦っている';
  if (u.hold !== undefined) return '命令: 待機';
  const m = summonerOf(w, a);
  return m && !m.downed ? `${m.name}に付き従っている` : 'さまよっている';
}

// ---------------------------------------------------------------------------
// 魔法の効果
// ---------------------------------------------------------------------------
/** 敵（襲撃者）と、住人に怒っている動物（住人の魔法のとき） */
export function foesAll(w: World, u: Unit): (Unit | Animal)[] {
  const out: (Unit | Animal)[] = foesOf(w, u);
  if (isColonist(u)) for (const o of w.animals) if (isHostileAnimal(w, o)) out.push(o);
  return out;
}
const inSquare = (o: { x: number; y: number }, x: number, y: number, r: number) => Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r;

/** 狙った場所に使えるか（イニシエーション・ネクロバースト）。使えるなら null */
export function necroSpotProblem(w: World, u: Unit, key: string, x: number, y: number): string | null {
  if (key === 'initiation') {
    const i = corpseNear(w, x, y, CORPSE_PICK, (i) => !!undeadDefOf(w.items.get(i)!.def, corpseStage(w.items.get(i)!.keep!.corpse!.rot)));
    return i === null ? '死体がありません' : null;
  }
  if (key === 'necroburst') {
    if (isColonist(u) && undeadNear(w, u.id, x, y)) return null;
    return corpseNear(w, x, y) === null ? '死体かアンデッドがありません' : null;
  }
  return null;
}

/** 闇魔導士の魔法の効果（applySpell から）。使えなければ false */
export function applyNecroSpell(mage: Mage, w: World, key: string, p: number, t: { id?: number; x: number; y: number }): boolean {
  const u = mage as Unit;
  switch (key) {
    case 'initiation': {
      if (!isColonist(u)) return false;
      const i = corpseNear(w, t.x, t.y, CORPSE_PICK, (i) => !!undeadDefOf(w.items.get(i)!.def, corpseStage(w.items.get(i)!.keep!.corpse!.rot)));
      if (i === null) return false;
      w.effects.push({ x1: u.x, y1: u.y, x2: w.xy(i)[0], y2: w.xy(i)[1], kind: 'magic', until: w.tick + 12 });
      return !!raiseUndead(w, u, i, p);
    }
    case 'curse': {
      const e = curseEffect(p);
      for (const f of foesAll(w, u)) {
        if (!inSquare(f, t.x, t.y, e.radius)) continue;
        addBuff(f, 'curse', w.tick, Math.round(e.secs * TICKS_PER_SEC), p);
        f.emote = { text: '🕸呪い', until: w.tick + 90 };
      }
      w.effects.push({ x1: t.x, y1: t.y, x2: t.x, y2: t.y, kind: 'curse', until: w.tick + 50, r: e.radius });
      w.effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, kind: 'magic', until: w.tick + 12 });
      return true;
    }
    case 'necroburst': {
      const e = burstEffect(p);
      // 狙ったマスにより近いほう（同じならアンデッドを残して死体を使う）
      const ud = isColonist(u) ? undeadNear(w, u.id, t.x, t.y) : undefined;
      const ci = corpseNear(w, t.x, t.y);
      let at: { x: number; y: number }, mult = 1;
      if (ci !== null && (!ud || dist({ x: w.xy(ci)[0], y: w.xy(ci)[1] }, t) <= dist(ud, t))) {
        const [cx, cy] = w.xy(ci);
        at = { x: cx, y: cy };
        w.takeItem(ci, 1);
        w.reservations.delete(`item:${ci}`);
      } else if (ud) {
        at = { x: ud.x, y: ud.y };
        mult = e.undead;
        ud.summon!.undead!.attack = undefined;
        vanishSummon(w, ud, `💥 ${ud.name}が爆ぜた`);
      } else return false;
      w.effects.push({ x1: at.x, y1: at.y, x2: at.x, y2: at.y, kind: 'burst', until: w.tick + 40, r: e.radius });
      w.effects.push({ x1: u.x, y1: u.y, x2: at.x, y2: at.y, kind: 'magic', until: w.tick + 12 });
      for (const f of foesAll(w, u)) {
        if (!inSquare(f, at.x, at.y, e.radius)) continue;
        if ('def' in f && 'tame' in f) hurtAnimal(w, f as Animal, Math.max(1, Math.round(e.dmg * mult * (0.8 + w.rng.next() * 0.4))), u, 'burn');
        else spellHit(w, u, f as Unit, e.dmg * mult, 'burn');
      }
      w.version++;
      return true;
    }
    case 'spellseal': {
      const f = foesOf(w, u).find((o) => o.id === t.id);
      if (!f) return false;
      addBuff(f, 'seal', w.tick, Math.round(sealEffect(p).secs * TICKS_PER_SEC), p);
      cancelCast(f);
      f.emote = { text: '🔇封印', until: w.tick + 120 };
      w.effects.push({ x1: f.x, y1: f.y, x2: f.x, y2: f.y, kind: 'seal', until: w.tick + 50, r: 0.6 });
      w.effects.push({ x1: u.x, y1: u.y, x2: f.x, y2: f.y, kind: 'magic', until: w.tick + 12 });
      return true;
    }
  }
  return false;
}

/** デスレスナイト（自分にかける。castSpell から） */
export function castDeathless(u: Mage, w: World, p: number): void {
  addBuff(u as Buffed, 'deathless', w.tick, Math.round(deathlessEffect(p).secs * TICKS_PER_SEC), p);
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'deathless', until: w.tick + 60, r: 0.8 });
}

// ---------------------------------------------------------------------------
// 自動使用（戦闘中。tryCombatSpell から）
// ---------------------------------------------------------------------------
const autoOn = (u: Mage, w: World, key: string) => !!u.magic?.spells[key]?.auto && !cannotCast(u, w, key);
/** 住人以外の死体 */
const strangerCorpse = (w: World) => (i: number) => !w.items.get(i)?.keep?.corpse?.colonist;

/** 闇魔導士の魔法を戦闘中に自動で使う。始めたら true */
export function tryNecroInCombat(u: Unit, w: World, foe: Unit): boolean {
  const m = u.magic;
  if (!m) return false;
  // デスレスナイト: 敵が近くて、傷を負っているとき
  if (autoOn(u, w, 'deathless') && dist(u, foe) <= 8 && u.health.injuries.length && !pOf(u, 'deathless') && beginCast(u, w, 'deathless')) return true;
  // スペルシール: 魔法を使える敵に
  if (autoOn(u, w, 'spellseal')) {
    const range = spellRange('spellseal', profOf(m, 'spellseal'));
    const f = foesOf(w, u).find((o) => o.magic && Object.keys(o.magic.spells).length && !sealed(o) && dist(u, o) <= range && hasLOS(w, u, o));
    if (f && beginCast(u, w, 'spellseal', { id: f.id, x: f.x, y: f.y })) return true;
  }
  // イニシエーション: 近くの（住人以外の）死体を、上限まで起こす
  if (isColonist(u) && autoOn(u, w, 'initiation')) {
    const p = profOf(m, 'initiation');
    if (undeadOf(w, u.id).length < initiationEffect(p).max) {
      const r = Math.floor(spellRange('initiation', p));
      const ok = strangerCorpse(w);
      const i = corpseNear(w, u.x, u.y, r, (i) => {
        const [x, y] = w.xy(i);
        const st = w.items.get(i)!;
        return ok(i) && !!undeadDefOf(st.def, corpseStage(st.keep!.corpse!.rot)) && dist(u, { x, y }) <= r && hasLOS(w, u, { x, y });
      });
      if (i !== null && beginCast(u, w, 'initiation', { x: w.xy(i)[0], y: w.xy(i)[1] })) return true;
    }
  }
  // カース: まだ呪われていない敵に
  if (autoOn(u, w, 'curse') && !cursed(foe)) {
    const range = spellRange('curse', profOf(m, 'curse'));
    if (dist(u, foe) <= range && hasLOS(w, u, foe) && beginCast(u, w, 'curse', { x: foe.x, y: foe.y })) return true;
  }
  // ネクロバースト: 敵のそばの（住人以外の）死体
  if (autoOn(u, w, 'necroburst')) {
    const p = profOf(m, 'necroburst');
    const e = burstEffect(p);
    const range = Math.floor(e.range);
    const foes = foesOf(w, u);
    const ok = strangerCorpse(w);
    let best: number | null = null, bn = 0;
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const x = u.x + dx, y = u.y + dy;
        if (!w.inBounds(x, y)) continue;
        const i = w.idx(x, y);
        if (!w.items.get(i)?.keep?.corpse || !ok(i)) continue;
        if (dist(u, { x, y }) > e.range || !hasLOS(w, u, { x, y })) continue;
        const n = foes.filter((f) => inSquare(f, x, y, e.radius)).length;
        if (n > bn) (bn = n), (best = i);
      }
    }
    if (best !== null && beginCast(u, w, 'necroburst', { x: w.xy(best)[0], y: w.xy(best)[1] })) return true;
  }
  return false;
}

/** 自動で使う闇魔導士の魔法のいちばん長い射程（autoSpellRange 用） */
export function necroAutoRange(u: Mage): number {
  const m = u.magic;
  if (!m) return 0;
  let r = 0;
  for (const k of ['curse', 'spellseal', 'necroburst', 'initiation']) if (m.spells[k]?.auto) r = Math.max(r, spellRange(k, profOf(m, k)));
  return r;
}
