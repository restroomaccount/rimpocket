/**
 * 衣服のルール: 着る・脱ぐ・快適温度・はじめの服。
 */
import { CLOTHES_SLOTS, GEAR_BY_KEY, slotsOf, type Slot } from '../data/gear';
import { quality } from '../data/quality';
import { SPECIES_BY_KEY } from '../data/species';
import type { Colonist, Gear } from './types';

/** 何も着ていないときの快適温度（種族の定義がないとき） */
export const BARE_COMFORT: [number, number] = [12, 30];

/** 快適温度 [下限, 上限]（種族の素の範囲 ＋ 着ている衣服の耐寒・耐暑） */
export function comfortRange(c: Colonist): [number, number] {
  let [lo, hi] = SPECIES_BY_KEY[c.species]?.comfort ?? BARE_COMFORT;
  for (const s of CLOTHES_SLOTS) {
    const g = c.gear[s];
    const d = g && GEAR_BY_KEY[g.def];
    if (!d) continue;
    const k = quality(g.q).insul;
    // マイナス（暑い服の耐暑−）は品質で軽くなる
    const adj = (v = 0) => (v >= 0 ? v * k : v / k);
    lo -= adj(d.cold);
    hi += adj(d.heat);
  }
  return [Math.round(lo), Math.round(hi)];
}

/** 衣服の枠で、ほかの衣服にふさがれていればその枠（ワンピースの下 → 上） */
export function coveredBy(c: Colonist, slot: Slot): Slot | null {
  for (const s of CLOTHES_SLOTS) {
    const g = c.gear[s];
    if (s !== slot && g && GEAR_BY_KEY[g.def]?.covers?.includes(slot)) return s;
  }
  return null;
}

/** 着る。ふさがる枠に着ていたものを外して返す */
export function putOn(c: Colonist, g: Gear): Gear[] {
  const d = GEAR_BY_KEY[g.def];
  const need = slotsOf(d);
  const off: Gear[] = [];
  for (const s of Object.keys(c.gear) as Slot[]) {
    const o = c.gear[s];
    if (o && slotsOf(GEAR_BY_KEY[o.def]).some((x) => need.includes(x))) {
      off.push(o);
      c.gear[s] = null;
    }
  }
  c.gear[d.slot] = g;
  return off;
}

/** ハレの日の服を着ている */
export function wearsFancy(c: Colonist): boolean {
  return CLOTHES_SLOTS.some((s) => {
    const g = c.gear[s];
    return !!g && !!GEAR_BY_KEY[g.def]?.fancy;
  });
}

/** 見た目のふだん着 → はじめに着ている服 */
const STARTER: Record<string, string[]> = {
  gothic: ['gothicdress'],
  lolita: ['blouse', 'jumperskirt', 'headdress'],
  witch: ['witchdress'],
  vest: ['vestshirt', 'shorts'],
  coat: ['longcoat', 'pants'],
};

/** はじめの服を着せる（look.outfit から。乱数は使わない）。武器・防具はそのまま */
export function dressStarter(c: Colonist): void {
  for (const s of ['head', 'top', 'bottom', 'under'] as const) c.gear[s] = null;
  const fem = c.gender === 'female' || (c.gender === 'none' && c.look.fem);
  const list = [fem ? 'underF' : 'underM', ...(STARTER[c.look.outfit] ?? (fem ? ['onepiece'] : ['dressshirt', 'pants']))];
  for (const k of list) {
    const d = GEAR_BY_KEY[k];
    if (d && !(d.slot === 'accessory' && c.gear.accessory)) putOn(c, { def: k, q: 0 });
  }
}

export function emptyGear(): Colonist['gear'] {
  return { weapon: null, armor: null, head: null, top: null, bottom: null, under: null, accessory: null };
}
