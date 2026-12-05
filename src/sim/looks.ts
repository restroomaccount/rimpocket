/**
 * 一人ひとりの見た目を決める。ワールドの乱数は使わず、シードとIDのハッシュで決める
 * （ロード時の補完や敵・行商人の見た目で乱数を消費しないため）。
 */
import { BANGS, EYE_COLORS, EYE_STYLES, HAIR_STYLES, SKIN_TONES, ACCENTS, type PartDef, type PawnLook } from '../data/looks';
import { SPECIES, SPECIES_BY_KEY } from '../data/species';
import type { Gender } from './types';

function prng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(worldSeed: number, id: number, salt: number): number {
  let h = Math.imul(worldSeed ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(id + 1, 0x85ebca6b) ^ Math.imul(salt + 11, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

function weighted<T>(r: () => number, items: [T, number][]): T {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[items.length - 1][0];
}

const pickPart = (r: () => number, parts: PartDef[], fem: boolean) =>
  weighted(r, parts.map((p) => [p.key, p.w[fem ? 0 : 1]] as [string, number]).filter(([, w]) => w > 0));

/** 見た目を決める（同じ引数なら必ず同じ見た目） */
export function rollLook(worldSeed: number, id: number, species: string, gender: Gender, salt = 0): PawnLook {
  const r = prng(seedOf(worldSeed, id, salt));
  const sp = SPECIES_BY_KEY[species] ?? SPECIES[0];
  const fem = gender === 'female' || (gender === 'none' && r() < 0.5);
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const tip = sp.earTips?.find(([, p]) => r() < p);
  return {
    fem,
    skin: pick(SKIN_TONES),
    hair: pickPart(r, HAIR_STYLES, fem),
    bangs: pickPart(r, BANGS, fem),
    ahoge: r() < 0.22,
    hairColor: pick(sp.hairColors),
    ear: weighted(r, sp.ears),
    earSize: [0.85, 1, 1, 1.15][Math.floor(r() * 4)],
    ...(tip ? { earTip: tip[0] } : {}),
    eyes: pickPart(r, EYE_STYLES, fem),
    eyeColor: pick(EYE_COLORS),
    height: weighted(r, [[-1, 1], [0, 2], [1, 1]]),
    build: weighted(r, [[-1, 1], [0, 2], [1, 1]]),
    accent: pick(ACCENTS),
  };
}

/** 敵・行商人など、所属の決まった人型の性別（IDから） */
export function genderFromSeed(worldSeed: number, id: number): Gender {
  return seedOf(worldSeed, id, 99) % 2 ? 'male' : 'female';
}

/** 古いセーブや壊れた見た目を直す（足りない項目はハッシュで補う） */
export function fixLook(l: Partial<PawnLook> | undefined, worldSeed: number, id: number, species: string, gender: Gender): PawnLook {
  const base = rollLook(worldSeed, id, species, gender);
  if (!l || typeof l !== 'object') return base;
  return { ...base, ...l };
}
