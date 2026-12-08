/**
 * 衣服のルール: 着る・脱ぐ・快適温度・はじめの服。
 */
import { APPAREL } from '../data/apparel';
import { CLOTHES_SLOTS, GEAR_BY_KEY, gearOf, gearStuff, canWear, slotsOf, type Slot } from '../data/gear';
import { Rng, hashString } from '../core/rng';
import { quality } from '../data/quality';
import { SPECIES_BY_KEY } from '../data/species';
import type { Colonist, Gear, ThingKeep } from './types';

/** 何も着ていないときの快適温度（種族の定義がないとき） */
export const BARE_COMFORT: [number, number] = [12, 30];

/** 装備をアイテムに戻すときの keep（材質） */
export function gearKeep(g: Gear): ThingKeep | undefined {
  return g.stuff ? { stuff: g.stuff } : undefined;
}

/** 快適温度 [下限, 上限]（種族の素の範囲 ＋ 着ている衣服の耐寒・耐暑） */
export function comfortRange(c: Colonist): [number, number] {
  let [lo, hi] = SPECIES_BY_KEY[c.species]?.comfort ?? BARE_COMFORT;
  for (const s of CLOTHES_SLOTS) {
    const g = c.gear[s];
    const d = g && gearOf(g);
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

/** 身につけている人革の品の数（衣服・防具・装飾品） */
export function humanLeatherWorn(c: Colonist): number {
  let n = 0;
  for (const g of Object.values(c.gear)) if (g && gearStuff(g) === 'humanleather') n++;
  return n;
}

/**
 * はじめの服を着せる: 簡素な衣類からランダム（下着＋上下、またはワンピースなどの上下服。ときどき帽子）。
 * ワールドの乱数は使わず、シードとIDのハッシュで決める（ロード時の移行でも同じ結果）。武器・防具・装飾品はそのまま
 */
export function dressStarter(c: Colonist, worldSeed: number): void {
  for (const s of ['head', 'top', 'bottom', 'under'] as const) c.gear[s] = null;
  const r = new Rng(hashString(`dress:${worldSeed}:${c.id}`));
  const fem = c.gender === 'female' || (c.gender === 'none' && c.look.fem);
  const gender = fem ? 'female' : 'male';
  const simple = (slot: Slot, whole = false) => APPAREL.filter((a) => a.tier === 'simple' && a.slot === slot && !!a.covers === whole && canWear(a, gender)).map((a) => a.key);
  const list = [fem ? 'underF' : 'underM'];
  const whole = simple('top', true);
  if (whole.length && r.next() < (fem ? 0.4 : 0.15)) list.push(r.pick(whole));
  else list.push(r.pick(simple('top')), r.pick(simple('bottom')));
  if (r.next() < 0.25) list.push(r.pick(simple('head')));
  for (const k of list) putOn(c, { def: k, q: 0 });
}

export function emptyGear(): Colonist['gear'] {
  return { weapon: null, armor: null, head: null, top: null, bottom: null, under: null, accessory: null };
}
