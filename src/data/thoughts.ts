/** 気分に影響する「思い」。ポジティブ寄り・軽めの数値 */
export interface ThoughtDef {
  key: string;
  label: string;
  mood: number; // 気分への加算 (-1..1)
  days?: number; // 持続日数（状況系は undefined）
}

export const THOUGHTS: ThoughtDef[] = [
  { key: 'sleptOnGround', label: '地べたで寝た', mood: -0.04, days: 1 },
  { key: 'sleptOutside', label: '外で寝た', mood: -0.04, days: 1 },
  { key: 'sleptCold', label: '寒い中で寝た', mood: -0.04, days: 1 },
  { key: 'sleptHot', label: '暑い中で寝た', mood: -0.04, days: 1 },
  // 部屋の豪華さ（見出しと気分は段階で決まる。roomThoughtMood）
  { key: 'roomBedroom', label: '寝室', mood: 0, days: 1 },
  { key: 'roomBarracks', label: '宿舎', mood: 0, days: 1 },
  { key: 'roomDining', label: '食堂', mood: 0, days: 1 },
  { key: 'roomRec', label: '娯楽室', mood: 0, days: 1 },
  { key: 'ateBerry', label: 'ベリーおいしい', mood: 0.03, days: 0.5 },
  { key: 'ateHoney', label: 'はちみつ甘い', mood: 0.04, days: 0.5 },
  // おやつ（デザート）: 1日1回。見出しと気分は食べたデザートで決まる
  { key: 'dessert', label: 'おやつを食べた', mood: 0.1, days: 1 },
  { key: 'ateStanding', label: '地べたで食事をした', mood: -0.03, days: 1 },
  { key: 'ateRaw', label: '生のまま食べた', mood: -0.04, days: 0.5 },
  { key: 'ateRawMeat', label: '生肉を食べた', mood: -0.07, days: 1 },
  { key: 'ateHumanMeat', label: '人肉を食べた', mood: -0.3, days: 10 },
  { key: 'ateHumanMeatCannibal', label: '人肉を食べた（おいしい）', mood: 0.15, days: 3 },
  { key: 'kindWords', label: 'やさしい言葉をかけてもらった', mood: 0.05, days: 1 },
  // 人の死体を見た（近く・同じ部屋。何体も見ると重なる。腐乱・白骨はより重い）
  { key: 'sawCorpse', label: '死体を見た', mood: -0.04, days: 0.5 },
  { key: 'sawRottenCorpse', label: '腐乱死体を見た', mood: -0.07, days: 0.5 },
  { key: 'sawBones', label: '白骨死体を見た', mood: -0.07, days: 0.5 },
  { key: 'birthday', label: '誕生日！', mood: 0.08, days: 1 },
  { key: 'newColony', label: '新天地にわくわく', mood: 0.1, days: 3 },
  { key: 'petted', label: 'もふもふした', mood: 0.05, days: 0.5 },
  { key: 'healingLight', label: '癒しの光でぐっすり', mood: 0.05, days: 1 },
  { key: 'lostFriend', label: '仲間を失った…', mood: -0.2, days: 5 },
  { key: 'victory', label: '襲撃を撃退した！', mood: 0.08, days: 1 },
  { key: 'rescued', label: '助けてもらった', mood: 0.05, days: 2 },
  // 人間関係・イベント（M4b）
  { key: 'colonistDied', label: '仲間が亡くなった', mood: -0.08, days: 3 },
  { key: 'friendRevived', label: '仲間が生き返った！', mood: 0.12, days: 3 },
  { key: 'revived', label: '生き返った', mood: 0.1, days: 3 },
  { key: 'defiledFriend', label: '仲間の亡骸がアンデッドに…', mood: -0.12, days: 4 },
  { key: 'lostPartner', label: '恋人を失った…', mood: -0.3, days: 8 },
  { key: 'insulted', label: '悪口を言われた', mood: -0.06, days: 1 },
  { key: 'deepTalk', label: 'じっくり話せた', mood: 0.04, days: 1 },
  { key: 'newLover', label: '恋が実った！', mood: 0.15, days: 4 },
  { key: 'brokeUp', label: '別れてしまった', mood: -0.12, days: 4 },
  { key: 'joinedColony', label: '新しい居場所ができた', mood: 0.1, days: 3 },
  { key: 'newMember', label: '仲間が増えた', mood: 0.04, days: 2 },
  { key: 'shopping', label: 'お買い物した', mood: 0.04, days: 1 },
  { key: 'gotGift', label: '贈り物が届いた', mood: 0.05, days: 1 },
  // 占星術士の占い（恋愛運・凶）。見出しと気分・続く時間は占いのときに決める
  { key: 'fortune', label: '占い', mood: 0, days: 0.5 },
  { key: 'hotspring', label: 'あったか温泉でほっこり', mood: 0.06, days: 1 },
  // 状況系
  { key: 'partner', label: '恋人がいる', mood: 0.06 },
  { key: 'friends', label: '友だちがいる', mood: 0.03 },
  { key: 'rival', label: 'いやなやつがいる', mood: -0.04 },
  // 痛み（強さで段階。painThought）
  { key: 'injured', label: '痛い', mood: -0.06 },
  { key: 'foodPoison', label: '食中毒でぐったり', mood: -0.1 },
  { key: 'lostPart', label: '体の一部を失った', mood: -0.12, days: 8 },
  { key: 'gotProsthetic', label: '義肢で動けるようになった', mood: 0.06, days: 3 },
  { key: 'cold', label: 'さむい', mood: -0.07 },
  // 濡れ（src/sim/moyo.ts。浅瀬・水・水域・屋外の雨で、4時間）。ネレイドは心地いい
  { key: 'wet', label: '体が濡れている', mood: -0.03, days: 4 / 24 },
  { key: 'wetNereid', label: '濡れて心地いい', mood: 0.04, days: 4 / 24 },
  { key: 'elfForest', label: '森の空気', mood: 0.05, days: 3 / 24 },
  // 世界樹の加護: 気分と見出しは段階で決まる（src/sim/elf.ts の WORLDTREE_MOOD）
  { key: 'worldtree', label: '世界樹の加護', mood: 0.05, days: 2 / 24 },
  { key: 'dark', label: '暗い', mood: -0.05 },
  { key: 'freezing', label: 'こごえる', mood: -0.15 },
  { key: 'hot', label: 'あつい', mood: -0.07 },
  { key: 'scorching', label: 'うだるように暑い', mood: -0.15 },
  { key: 'comfySeat', label: 'ソファでゆったり食事した', mood: 0.03, days: 0.5 },
  { key: 'fancyClothes', label: 'ハレの日の服を着ている', mood: 0.04 },
  // 人革の品を身につけている（1品ごと、3品まで重なる。サイコパス・人食いは平気）
  { key: 'humanLeather', label: '人革を身につけている', mood: -0.05 },
  { key: 'comfyRoom', label: 'ちょうどいい室温', mood: 0.04 },
  { key: 'hungry', label: 'おなかすいた', mood: -0.12 },
  { key: 'starving', label: 'おなかぺこぺこ', mood: -0.25 },
  { key: 'tired', label: 'ねむい', mood: -0.08 },
  { key: 'bored', label: 'たいくつ…', mood: -0.12 },
  { key: 'lowJoy', label: 'ちょっとたいくつ', mood: -0.05 },
  { key: 'joyful', label: '毎日たのしい', mood: 0.05 },
  // 美しさ・広さ（RimWorld の美しさ・広さの欲求。見出しと気分は段階で決まる）
  { key: 'beauty', label: '美しい環境', mood: 0 },
  { key: 'space', label: '広さ', mood: 0 },
];

/**
 * 部屋の豪華さ（見栄えの段階 0..9: 極度に悪い〜驚くほど印象的）による思い。RimWorld と同じ値（1 = 気分 0.01）
 */
export const ROOM_THOUGHT_MOOD: Record<'roomBedroom' | 'roomBarracks' | 'roomDining' | 'roomRec', number[]> = {
  roomBedroom: [-2, 0, 1, 2, 3, 4, 5, 6, 7, 8],
  roomBarracks: [-7, -5, -4, -3, -2, -1, 1, 2, 3, 4],
  roomDining: [0, 0, 0, 2, 3, 4, 5, 6, 7, 8],
  roomRec: [0, 0, 0, 2, 3, 4, 5, 6, 7, 8],
};
const ROOM_ADJ = ['ひどい', 'さえない', '平凡な', '悪くない', 'わずかに豪華な', '豪華な', 'とても豪華な', '極めて豪華な', '信じられないほど豪華な', '驚くほど豪華な'];
export function roomThoughtLabel(key: keyof typeof ROOM_THOUGHT_MOOD, tier: number): string {
  const a = ROOM_ADJ[tier];
  return key === 'roomBedroom' ? `${a}寝室` : key === 'roomBarracks' ? `${a}宿舎` : key === 'roomDining' ? `${a}食堂で食事した` : `${a}娯楽室で遊んだ`;
}

/** 美しさの欲求（0..1）→ 思い。RimWorld: 100% +15 / 85%〜 +10 / 65%〜 +5 / 35〜65% なし / 15%〜 −5 / 1%〜 −10 / 0% −15 */
export function beautyThought(level: number): { label: string; mood: number } | null {
  if (level >= 0.99) return { label: 'すばらしく美しい環境', mood: 0.15 };
  if (level >= 0.85) return { label: '美しい環境', mood: 0.1 };
  if (level >= 0.65) return { label: 'きれいな環境', mood: 0.05 };
  if (level >= 0.35) return null;
  if (level >= 0.15) return { label: '見苦しい環境', mood: -0.05 };
  if (level >= 0.01) return { label: '醜い環境', mood: -0.1 };
  return { label: 'ひどく醜い環境', mood: -0.15 };
}

/** 広さの欲求（0..1）→ 思い。RimWorld: 0% 閉じ込められた −10 / 30%未満 窮屈 −5 / 70%以上 広々 +5（屋内だけ） */
export function spaceThought(level: number, indoor: boolean): { label: string; mood: number } | null {
  if (level < 0.01) return { label: '閉じ込められた室内', mood: -0.1 };
  if (level < 0.3) return { label: '窮屈な室内', mood: -0.05 };
  if (level >= 0.7 && indoor) return { label: '広々とした室内', mood: 0.05 };
  return null;
}

export const THOUGHT_BY_KEY = Object.fromEntries(THOUGHTS.map((t) => [t.key, t])) as Record<string, ThoughtDef>;
export const BASE_MOOD = 0.5;

/** 痛みの強さ → 思い（痛み5未満は何もない） */
export const PAIN_THOUGHTS: [number, string, number][] = [
  [60, '激痛', -0.18],
  [40, 'ひどい痛み', -0.12],
  [20, '痛い', -0.07],
  [5, 'ちょっと痛い', -0.03],
];
export function painThought(pain: number): { label: string; mood: number } | undefined {
  for (const [min, label, mood] of PAIN_THOUGHTS) if (pain >= min) return { label, mood };
  return undefined;
}
