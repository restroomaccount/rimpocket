import { TICKS_PER_DAY } from '../core/time';
import type { Colonist } from './types';
import type { World } from './world';
import { addThought, emote, gainXp } from './colonist';
import { canRomance } from './bio';
import { hasTrait, traitOpinion } from './traits';

/** 好感度のしきい値 */
export const FRIEND = 40;
export const RIVAL = -40;
const SOCIAL_INTERVAL = 2500;
const TALK_RANGE = 7;

/** 相性 -1..1（2人のIDから決まる。乱数を使わない）。同じ種族だと少し良い */
export function compat(a: Colonist, b: Colonist): number {
  const lo = Math.min(a.id, b.id), hi = Math.max(a.id, b.id);
  let h = Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  const r = ((h >>> 0) % 1000) / 1000; // 0..1
  return Math.max(-1, Math.min(1, (r * 2 - 1) * 0.8 + (a.species === b.species ? 0.25 : 0)));
}

/** a から b への好感度（積み重ねた好感度 + 特性による分。-100..100） */
export function opinion(a: Colonist, b: Colonist): number {
  return Math.max(-100, Math.min(100, (a.rel[b.id] ?? 0) + traitOpinion(a, b)));
}

export function addOpinion(a: Colonist, bId: number, d: number): void {
  if (a.id === bId) return;
  a.rel[bId] = Math.max(-100, Math.min(100, Math.round(((a.rel[bId] ?? 0) + d) * 10) / 10));
}

export function relationLabel(c: Colonist, o: Colonist): { label: string; cls: string } {
  if (c.partner === o.id) return { label: '恋人', cls: 'rel-love' };
  const v = opinion(c, o);
  if (v >= FRIEND) return { label: '友だち', cls: 'rel-friend' };
  if (v <= RIVAL) return { label: 'ライバル', cls: 'rel-rival' };
  if (v <= -15) return { label: '苦手', cls: 'rel-bad' };
  if (v >= 15) return { label: '仲良し', cls: 'rel-good' };
  return { label: '知り合い', cls: '' };
}

/** 好感度の一覧（others があれば特性による分も含める） */
function opinions(c: Colonist, others?: Colonist[]): [number, number][] {
  if (!others) return Object.entries(c.rel).map(([id, v]) => [+id, v]);
  return others.filter((o) => o !== c).map((o) => [o.id, opinion(c, o)]);
}
export function friendsOf(c: Colonist, others?: Colonist[]): number {
  return opinions(c, others).filter(([id, v]) => v >= FRIEND && id !== c.partner).length;
}
export function rivalsOf(c: Colonist, others?: Colonist[]): number {
  return opinions(c, others).filter(([, v]) => v <= RIVAL).length;
}

function canTalk(c: Colonist): boolean {
  return !c.asleep && !c.downed && !c.drafted && !c.carriedBy;
}

/** 近くの住人と雑談する（一定間隔）。好感度や恋人関係が変わる */
export function tickSocial(c: Colonist, w: World): void {
  if (w.tick % SOCIAL_INTERVAL !== (c.id * 37) % SOCIAL_INTERVAL || !canTalk(c)) return;
  const near = w.colonists.filter((o) => o !== c && canTalk(o) && Math.hypot(o.x - c.x, o.y - c.y) <= TALK_RANGE);
  if (!near.length) return;
  const o = w.rng.pick(near);
  const k = compat(c, o);
  const social = c.skills.social.level;
  // 親切は悪口を言わない・辛辣は2倍
  const insultChance = hasTrait(c, 'kind') ? 0 : Math.max(0.02, 0.14 - k * 0.18 - social * 0.006) * (hasTrait(c, 'abrasive') ? 2 : 1);
  const r = w.rng.next();
  gainXp(c, w, "social", 8);

  if (r < insultChance) {
    addOpinion(o, c.id, -10);
    addOpinion(c, o.id, -3);
    addThought(o, w, 'insulted');
    emote(c, w, 'ふん', 200);
    emote(o, w, 'むっ', 200);
  } else if (hasTrait(c, 'kind') && r < 0.12) {
    // 親切: 相手を励ます
    addOpinion(o, c.id, 5);
    addThought(o, w, 'kindWords');
    emote(c, w, 'がんばってるね', 200);
    emote(o, w, 'えへへ', 200);
  } else if (opinion(c, o) >= 20 && r < insultChance + 0.3) {
    const d = 7 + k * 4 + social * 0.3;
    addOpinion(c, o.id, d);
    addOpinion(o, c.id, d);
    addThought(c, w, 'deepTalk');
    addThought(o, w, 'deepTalk');
    emote(c, w, 'うんうん', 200);
    emote(o, w, 'わかる〜', 200);
  } else {
    const d = Math.max(0.5, 3 + k * 3 + social * 0.2);
    addOpinion(c, o.id, d);
    addOpinion(o, c.id, d);
    emote(c, w, w.rng.pick(['♪', 'ねえねえ', 'あはは']), 150);
  }

  // 恋: お互い好感度が高く、相手がいなければ
  if (!c.partner && !o.partner && canRomance(c, o) && opinion(c, o) >= 60 && opinion(o, c) >= 60 && w.rng.next() < 0.12) {
    c.partner = o.id;
    o.partner = c.id;
    addThought(c, w, 'newLover');
    addThought(o, w, 'newLover');
    emote(c, w, '♡♡', 300);
    emote(o, w, '♡♡', 300);
    w.onLog(`💕 ${c.name}と${o.name}が恋人になった！`);
  }
  // 別れ
  if (c.partner === o.id && (opinion(c, o) < 10 || opinion(o, c) < 10)) {
    c.partner = 0;
    o.partner = 0;
    addThought(c, w, 'brokeUp');
    addThought(o, w, 'brokeUp');
    w.onLog(`💔 ${c.name}と${o.name}は別れてしまった…`);
  }
}

/** 住人が亡くなったとき: 恋人・友だち・それ以外で受け止め方が違う */
export function onColonistDied(dead: Colonist, w: World): void {
  for (const o of w.colonists) {
    if (o.partner === dead.id) {
      o.partner = 0;
      addThought(o, w, 'lostPartner');
    } else if (opinion(o, dead) >= FRIEND) addThought(o, w, 'lostFriend');
    else if (opinion(o, dead) > RIVAL) addThought(o, w, 'colonistDied');
    delete o.rel[dead.id];
  }
}

/** 好感度は何もしないとゆっくり 0 に戻る（1日あたり） */
export function decayOpinions(w: World): void {
  const step = 0.3;
  for (const c of w.colonists)
    for (const id of Object.keys(c.rel)) {
      const v = c.rel[+id];
      c.rel[+id] = Math.abs(v) <= step ? 0 : Math.round((v - Math.sign(v) * step) * 10) / 10;
    }
}

export const SOCIAL_DAY = TICKS_PER_DAY;
