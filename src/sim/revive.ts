/**
 * 死者の復活（土台L）。住人が死ぬと、死体（CorpseInfo.pawn）に住人のデータを残す。
 * 装備と衣服は死んだ場所に落ちるので、残すデータは裸。仕事・運搬・命令・魔法の詠唱は消す。
 * 生き返らせられるのは住人の死体で、新鮮か腐ったもの（白骨・埋葬・火葬・解体したものは不可）。
 * 使うのは時空術士のタイムリープ（熟練度10）と癒術士のリザレクション。
 */
import { corpseStage } from '../data/items';
import { addThought } from './colonist';
import type { Colonist } from './types';
import { normalizeColonist, type World } from './world';
import { emptyGear } from './apparel';

/** 死体に残す住人のデータ（装備・仕事を外した写し） */
export function corpsePawn(c: Colonist): Colonist {
  const p = structuredClone({ ...c, job: null, carry: null, path: [], order: null, emote: null }) as Colonist;
  p.gear = emptyGear();
  p.drafted = false;
  p.downed = false;
  p.asleep = false;
  p.bedId = 0;
  p.carriedBy = 0;
  if (p.magic) delete p.magic.cast;
  delete p.buffs;
  return p;
}

/** そのマスの死体が生き返らせられる住人の死体か。だめなら理由 */
export function reviveProblem(w: World, i: number): string | null {
  const info = w.items.get(i)?.keep?.corpse;
  if (!info?.colonist) return '住人の死体がありません';
  if (!info.pawn) return '古い死体で、生き返らせられません';
  if (corpseStage(info.rot) === 'bones') return '白骨は生き返らせられません';
  return null;
}

/** (x,y) のまわり r マスの、生き返らせられる住人の死体のマス（近い順の最初。なければ null） */
export function revivableNear(w: World, x: number, y: number, r = 1): number | null {
  let best: number | null = null, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (!w.inBounds(x + dx, y + dy)) continue;
      const i = w.idx(x + dx, y + dy);
      if (reviveProblem(w, i)) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) (bd = d), (best = i);
    }
  }
  return best;
}

/** 死体のマス i の住人を生き返らせる。体の傷は消え（失った部位はそのまま。命に関わる部位は戻る）、血は blood まで */
export function reviveColonist(w: World, i: number, blood = 1): Colonist | null {
  if (reviveProblem(w, i)) return null;
  const info = w.items.get(i)!.keep!.corpse!;
  const [x, y] = w.xy(i);
  const c = normalizeColonist({ ...structuredClone(info.pawn!), x, y, fromX: x, fromY: y, moveProgress: 1, path: [] });
  c.health.injuries = [];
  c.health.blood = Math.max(0.3, Math.min(1, blood));
  delete c.health.lost.head;
  delete c.health.lost.torso;
  c.needs.food = Math.max(c.needs.food, 0.5);
  c.needs.rest = Math.max(c.needs.rest, 0.5);
  c.cooldown = 0;
  w.takeItem(i, 1);
  w.reservations.delete(`item:${i}`);
  w.colonists.push(c);
  // 好感度と恋人を元に戻し、弔いの思いを消して喜ぶ
  for (const o of w.colonists) {
    if (o === c) continue;
    o.rel[c.id] = c.rel[o.id] ?? 0;
    if (c.partner === o.id && !o.partner) o.partner = c.id;
    o.thoughts = o.thoughts.filter((t) => t.key !== 'lostFriend' && t.key !== 'colonistDied' && t.key !== 'lostPartner' && t.key !== 'defiledFriend');
    addThought(o, w, 'friendRevived');
  }
  if (c.partner && !w.colonists.some((o) => o.id === c.partner && o.partner === c.id)) c.partner = 0;
  addThought(c, w, 'revived');
  w.effects.push({ x1: x, y1: y, x2: x, y2: y, kind: 'heal', until: w.tick + 60, r: 1 });
  w.notice(`✨ ${c.name}が生き返った！`);
  w.version++;
  return c;
}
