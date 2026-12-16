/**
 * ひらめき（気分が高い住人に、まれに起きる一時的な恩恵。同時に1つだけ）。
 * - 起き方: 気分 INSP_MOOD_MIN を超えると起き始め、1日あたりの確率は気分に比例して INSP_DAY_MAX まで（1時間ごとに判定）
 * - once: 効果を出したら消える（創作・交渉・招福）。それ以外は hours のあいだ続く
 * - miao: 招き猫人（常に効く力「ひらめきが起きやすい」）の住人にだけ起きる
 */
export interface InspDef {
  key: string;
  name: string;
  icon: string;
  /** 続く時間（once は使わなければこの時間で切れる） */
  hours: number;
  once?: boolean;
  miao?: boolean;
  desc: string;
}

export const INSPIRATIONS: InspDef[] = [
  { key: 'work', name: '作業のひらめき', icon: '⚒', hours: 24, desc: '作業速度+40%' },
  { key: 'learn', name: '学びのひらめき', icon: '📚', hours: 24, desc: 'スキルの経験値×2' },
  { key: 'craft', name: '創作のひらめき', icon: '🎨', hours: 72, once: true, desc: '次に作るか建てる品質のある物がスキル+6相当（使うと消える）' },
  { key: 'trade', name: '交渉のひらめき', icon: '🤝', hours: 72, once: true, desc: '次の取引で値段がとても良くなる（その行商人が帰ると消える）' },
  { key: 'fight', name: '闘志のひらめき', icon: '🔥', hours: 24, desc: '与えるダメージ+25%' },
  { key: 'luck', name: '招福のひらめき', icon: '🐾', hours: 240, once: true, miao: true, desc: '次に来る行商人が、ふつうの倍の品ぞろえと銀貨で来る（来たら消える）' },
];
export const INSP_BY_KEY = Object.fromEntries(INSPIRATIONS.map((d) => [d.key, d])) as Record<string, InspDef>;

/** ひらめきが起き始める気分 */
export const INSP_MOOD_MIN = 0.6;
/** 気分100%のときの1日あたりの確率 */
export const INSP_DAY_MAX = 0.05;
/** 効き目 */
export const INSP_WORK = 1.4;
export const INSP_LEARN = 2;
export const INSP_CRAFT = 6;
export const INSP_TRADE = 0.15;
export const INSP_FIGHT = 1.25;
