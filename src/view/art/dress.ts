/**
 * 住人が装備している衣服 → 絵（pawn2）に渡す服のキー。
 * - 何も着ていなければ空（素体のまま）。防具は徴兵中だけ「キー:材質」で
 */
import { CLOTHES_SLOTS } from '../../data/gear';
import type { Colonist } from '../../sim/types';

/** 住人の着ている服のキー（drafted なら防具も「キー:材質」で） */
export function colonistWear(c: Colonist): string[] {
  const out: string[] = [];
  for (const s of CLOTHES_SLOTS) {
    const g = c.gear[s];
    if (g) out.push(g.def);
  }
  if (c.drafted && c.gear.armor) out.push(c.gear.armor.stuff ? `${c.gear.armor.def}:${c.gear.armor.stuff}` : c.gear.armor.def);
  return out;
}

/** 見た目が変わったかを調べるキー */
export function apparelSig(c: Colonist): string {
  let s = c.drafted && c.gear.armor ? `${c.gear.armor.def}@${c.gear.armor.stuff ?? ''}` : '';
  for (const k of CLOTHES_SLOTS) s += `|${c.gear[k]?.def ?? ''}`;
  return s;
}
