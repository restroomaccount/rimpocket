/**
 * 一人ひとりの見た目を決める。ワールドの乱数は使わず、シードとIDのハッシュで決める
 * （ロード時の補完や敵・行商人の見た目で乱数を消費しないため）。
 */
import { BANGS, EYE_COLORS, EYE_STYLES, HAIR_STYLES, MOUTHS, OUTFIT_STYLES, SKIN_TONES, ACCENTS, type PartDef, type PawnLook } from '../data/looks';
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
  const fem = !!sp.femaleOnly || gender === 'female' || (gender === 'none' && r() < 0.5);
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const tip = sp.earTips?.find(([, p]) => r() < p);
  return {
    fem,
    skin: pick(sp.skinTones ?? SKIN_TONES),
    hair: pickPart(r, HAIR_STYLES, fem),
    bangs: pickPart(r, BANGS, fem),
    ahoge: r() < 0.22,
    hairColor: pick(sp.hairColors),
    ear: weighted(r, sp.ears),
    earSize: [0.85, 1, 1, 1.15][Math.floor(r() * 4)],
    ...(tip ? { earTip: tip[0] } : {}),
    eyes: pickPart(r, EYE_STYLES, fem),
    eyeColor: pick(sp.eyeColors ?? EYE_COLORS),
    height: weighted(r, [[-1, 1], [0, 2], [1, 1]]),
    build: weighted(r, [[-1, 1], [0, 2], [1, 1]]),
    accent: pick(ACCENTS),
    // ここから下は v25 で追加（前の項目の決まり方を変えないよう、後ろに足す）
    mouth: pickPart(r, MOUTHS, fem),
    outfit: pickPart(r, OUTFIT_STYLES, fem),
    // 翼のある種族だけ（ほかの種族は乱数を使わないので見た目が変わらない）
    ...(sp.art?.wings ? { wing: weighted(r, sp.art.wings) } : {}),
  };
}

/** 敵・行商人など、所属の決まった人型の性別（IDから） */
export function genderFromSeed(worldSeed: number, id: number): Gender {
  return seedOf(worldSeed, id, 99) % 2 ? 'male' : 'female';
}

/** v24 の肌色（同じ順で SKIN_TONES に対応） */
const OLD_SKINS = [0xfde6d4, 0xf8d8c0, 0xf2c8a8, 0xe6b48e, 0xcf9a74];

/** 古いセーブや壊れた見た目を直す（足りない項目はハッシュで補う） */
export function fixLook(l: Partial<PawnLook> | undefined, worldSeed: number, id: number, species: string, gender: Gender): PawnLook {
  const base = rollLook(worldSeed, id, species, gender);
  if (!l || typeof l !== 'object') return base;
  const out = { ...base, ...l };
  // v24 の肌色・差し色は新しいパレットに置き換える
  const oldSkin = OLD_SKINS.indexOf(out.skin);
  if (oldSkin >= 0) out.skin = SKIN_TONES[oldSkin];
  if (!ACCENTS.includes(out.accent)) out.accent = base.accent;
  // 性別の候補にない服（性別が変わったときなど）は決め直す
  if (!OUTFIT_STYLES.some((o) => o.key === out.outfit && o.w[out.fem ? 0 : 1] > 0)) out.outfit = rollLook(worldSeed, id, species, out.fem ? 'female' : 'male').outfit;
  return out;
}
