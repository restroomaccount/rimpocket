/**
 * 住人のプロフィール: 性別・年齢・誕生日・情熱（得意なスキル）。
 * - 1年 = DAYS_PER_YEAR 日。誕生日（年のうちの何日目か）を迎えると1歳とる
 * - 恋人になれるのは性別が違う者どうし（男性・女性・無性）。無性はふつうには生まれない（今後の種族などのための設定）
 * - 情熱: スキルごとに 0 なし / 1 情熱 / 2 燃える情熱。経験値の入りが ×1 / ×1.35 / ×2
 */
import { DAYS_PER_YEAR, SEASONS, DAYS_PER_SEASON, TICKS_PER_DAY } from '../core/time';
import { SKILLS, type SkillKey } from '../data/work';
import type { Rng } from '../core/rng';
import type { Colonist, Gender } from './types';
import type { World } from './world';
import { romanceOk } from './traits';

export const GENDER_NAME: Record<Gender, string> = { male: '男性', female: '女性', none: '無性' };
export const GENDER_MARK: Record<Gender, string> = { male: '♂', female: '♀', none: '◇' };
/** 情熱による経験値倍率（RimWorld と同じ: なし35%・小100%・大150%） */
export const PASSION_MULT = [0.35, 1, 1.5] as const;
export const PASSION_NAME = ['', '情熱', '燃える情熱'] as const;
export const PASSION_MARK = ['', '🔥', '🔥🔥'] as const;

export const MIN_AGE = 16;
export const MAX_START_AGE = 45;

export function passionMult(c: Colonist, skill: SkillKey): number {
  return PASSION_MULT[c.skills[skill].passion ?? 0];
}

/** 恋人になれるか（特性がなければ異性どうし。同性愛・両性愛・無性愛で変わる） */
export function canRomance(a: Colonist, b: Colonist): boolean {
  return romanceOk(a, b);
}

/** 誕生日の表示（例: 春3日） */
export function birthdayLabel(day: number): string {
  return `${SEASONS[Math.floor(day / DAYS_PER_SEASON) % SEASONS.length]}${(day % DAYS_PER_SEASON) + 1}日`;
}

/** 新しい住人のプロフィールを乱数で決める */
export function rollBio(rng: Rng, c: Pick<Colonist, 'skills'>): Pick<Colonist, 'gender' | 'age' | 'birthday'> {
  const gender: Gender = rng.next() < 0.5 ? 'male' : 'female';
  const age = MIN_AGE + rng.int(MAX_START_AGE - MIN_AGE + 1);
  const birthday = rng.int(DAYS_PER_YEAR);
  // 情熱は1〜3個。レベルの高いスキルほど選ばれやすい
  const n = 1 + rng.int(3);
  const pool = SKILLS.map((s) => s.key as SkillKey);
  for (let k = 0; k < n && pool.length; k++) {
    const weights = pool.map((s) => 1 + c.skills[s].level);
    let r = rng.next() * weights.reduce((a, b) => a + b, 0);
    let j = 0;
    while (j < pool.length - 1 && (r -= weights[j]) >= 0) j++;
    const s = pool.splice(j, 1)[0];
    c.skills[s].passion = rng.next() < 0.3 ? 2 : 1;
  }
  return { gender, age, birthday };
}

function hash(id: number, salt: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return h >>> 0;
}

/** v19以前のセーブ: 芸術スキル（あとから足した）のレベルをIDから決める（0〜8） */
export function artLevelFromId(id: number): number {
  return hash(id, 8) % 9;
}

export function hashGender(id: number): Gender {
  return hash(id, 2) % 2 ? 'male' : 'female';
}

/** 古いセーブ（v17以前）: 乱数を使わずIDから決める */
export function bioFromId(c: Colonist): void {
  c.gender ??= hashGender(c.id);
  c.age ??= MIN_AGE + (hash(c.id, 3) % (MAX_START_AGE - MIN_AGE + 1));
  c.birthday ??= hash(c.id, 4) % DAYS_PER_YEAR;
  if (SKILLS.some((s) => c.skills[s.key as SkillKey].passion !== undefined)) return;
  // いちばん高いスキル（同じならハッシュ順）に情熱
  const sorted = SKILLS.map((s) => s.key as SkillKey).sort((a, b) => c.skills[b].level - c.skills[a].level);
  const n = 1 + (hash(c.id, 5) % 3);
  sorted.slice(0, n).forEach((s, k) => (c.skills[s].passion = k === 0 && hash(c.id, 6) % 3 === 0 ? 2 : 1));
}

/** 古いセーブで同性の恋人どうしになっていたら、IDの大きい方の性別を変える */
export function fixPartnerGenders(w: World): void {
  for (const c of w.colonists) {
    const p = w.colonists.find((o) => o.id === c.partner);
    if (!p || p.gender !== c.gender || p.id < c.id) continue;
    p.gender = c.gender === 'male' ? 'female' : 'male';
  }
}

/** 日が変わったとき: 誕生日の住人が1歳とる */
export function tickBirthdays(w: World): void {
  if (w.tick % TICKS_PER_DAY !== 0) return;
  const day = Math.floor(w.tick / TICKS_PER_DAY) % DAYS_PER_YEAR;
  for (const c of w.colonists) {
    if (c.birthday !== day) continue;
    c.age++;
    w.onLog(`🎂 ${c.name}の誕生日！ ${c.age}歳になった`);
    c.thoughts = c.thoughts.filter((t) => t.key !== 'birthday');
    c.thoughts.push({ key: 'birthday', until: w.tick + TICKS_PER_DAY });
    c.emote = { text: '🎂', until: w.tick + 300 };
  }
}
