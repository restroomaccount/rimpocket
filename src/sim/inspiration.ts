/**
 * ひらめき（src/data/inspirations.ts）。住人は Colonist.insp に1つだけ持つ（セーブに入る）。
 * 判定は1時間ごと、乱数はワールドのものを使わずシードと ID と時刻のハッシュで決める（ほかの出来事の流れを変えない）。
 */
import { TICKS_PER_HOUR } from '../core/time';
import { hashString } from '../core/rng';
import { INSPIRATIONS, INSP_BY_KEY, INSP_CRAFT, INSP_DAY_MAX, INSP_FIGHT, INSP_LEARN, INSP_MOOD_MIN, INSP_TRADE, INSP_WORK } from '../data/inspirations';
import { hasPerk, perkMult } from './magic';
import type { Colonist } from './types';
import type { World } from './world';

export interface Inspiration {
  key: string;
  /** 切れる tick */
  until: number;
  /** 交渉のひらめき: 取引を始めた行商人（その行商人が帰ると消える） */
  on?: number;
}

type Insp = { insp?: Inspiration };
const active = (u: Insp, key: string): Inspiration | undefined => (u.insp?.key === key ? u.insp : undefined);

/** 1日あたりの確率（気分と、招き猫人の「ひらめきが起きやすい」） */
export function inspDayChance(c: Colonist): number {
  const m = c.needs.mood;
  if (m <= INSP_MOOD_MIN) return 0;
  return ((m - INSP_MOOD_MIN) / (1 - INSP_MOOD_MIN)) * INSP_DAY_MAX * perkMult(c.magic, 'inspire');
}

/** 起こりうるひらめき */
export function inspChoices(c: Colonist): string[] {
  const miao = hasPerk(c.magic, 'inspire');
  return INSPIRATIONS.filter((d) => !d.miao || miao).map((d) => d.key);
}

/** ひらめきを得る */
export function inspire(c: Colonist, w: World, key: string): void {
  const d = INSP_BY_KEY[key];
  c.insp = { key, until: w.tick + d.hours * TICKS_PER_HOUR };
  c.emote = { text: `💡${d.name}`, until: w.tick + 240 };
  w.notice(`💡 ${c.name}は「${d.name}」を得た！（${d.desc}）`);
}

/** 1時間ごと（tickColonist から）: 切れたものを消し、なければ判定 */
export function tickInspiration(c: Colonist, w: World): void {
  if ((w.tick + c.id) % TICKS_PER_HOUR !== 0) return;
  if (c.insp && c.insp.until <= w.tick) delete c.insp;
  if (c.insp || c.downed) return;
  const p = inspDayChance(c) / 24;
  if (p <= 0) return;
  const hour = Math.floor(w.tick / TICKS_PER_HOUR);
  const r = hashString(`insp:${w.seed}:${c.id}:${hour}`) / 4294967296;
  if (r >= p) return;
  const list = inspChoices(c);
  inspire(c, w, list[Math.floor((r / p) * list.length) % list.length]);
}

/** 作業速度の倍率 */
export function inspWork(u: Insp): number {
  return active(u, 'work') ? INSP_WORK : 1;
}
/** スキル経験値の倍率 */
export function inspLearn(u: Insp): number {
  return active(u, 'learn') ? INSP_LEARN : 1;
}
/** 与ダメージの倍率 */
export function inspFight(u: Insp): number {
  return active(u, 'fight') ? INSP_FIGHT : 1;
}
/** 品質の上乗せ（創作のひらめき）。use なら使って消す */
export function inspCraft(u: Insp, use: boolean): number {
  if (!active(u, 'craft')) return 0;
  if (use) delete u.insp;
  return INSP_CRAFT;
}
/** 交渉のひらめき: その行商人との取引の値段の補正（交渉役の社交と同じ向き） */
export function inspTrade(u: Insp | undefined, traderId: number): number {
  const i = u && active(u, 'trade');
  return i && (i.on === undefined || i.on === traderId) ? INSP_TRADE : 0;
}
/** 交渉のひらめきを、その行商人との取引に使う */
export function bindTradeInsp(u: Insp | undefined, traderId: number): void {
  const i = u && active(u, 'trade');
  if (i && i.on === undefined) i.on = traderId;
}
/** 行商人が帰った: その行商人に使った交渉のひらめきを消す */
export function endTradeInsp(w: World, traderId: number): void {
  for (const c of w.colonists) if (c.insp?.key === 'trade' && c.insp.on === traderId) delete c.insp;
}
/** 招福のひらめき: 持っている住人がいれば使って true（次の行商人が大きな商隊になる） */
export function useLuckInsp(w: World): boolean {
  const c = w.colonists.find((x) => x.insp?.key === 'luck' && x.insp.until > w.tick);
  if (!c) return false;
  delete c.insp;
  w.onLog(`🐾 ${c.name}の招福のひらめきで、大きな商隊がやってきた！`);
  return true;
}

