/** 気分に影響する「思い」。ポジティブ寄り・軽めの数値 */
export interface ThoughtDef {
  key: string;
  label: string;
  mood: number; // 気分への加算 (-1..1)
  days?: number; // 持続日数（状況系は undefined）
}

export const THOUGHTS: ThoughtDef[] = [
  { key: 'sleptInBed', label: 'ベッドでぐっすり', mood: 0.08, days: 1 },
  { key: 'sleptOnGround', label: '地べたで寝た', mood: -0.05, days: 1 },
  { key: 'ateBerry', label: 'ベリーおいしい', mood: 0.03, days: 0.5 },
  { key: 'ateStanding', label: '地べたで食事をした', mood: -0.04, days: 0.5 },
  { key: 'ateAtTable', label: 'テーブルで食事した', mood: 0.02, days: 0.5 },
  { key: 'ateRaw', label: '生のまま食べた', mood: -0.04, days: 0.5 },
  { key: 'newColony', label: '新天地にわくわく', mood: 0.1, days: 3 },
  { key: 'petted', label: 'もふもふした', mood: 0.05, days: 0.5 },
  { key: 'healingLight', label: '癒しの光でぐっすり', mood: 0.05, days: 1 },
  { key: 'lostFriend', label: '仲間を失った…', mood: -0.2, days: 5 },
  { key: 'victory', label: '襲撃を撃退した！', mood: 0.08, days: 1 },
  { key: 'rescued', label: '助けてもらった', mood: 0.05, days: 2 },
  // 人間関係・イベント（M4b）
  { key: 'colonistDied', label: '仲間が亡くなった', mood: -0.08, days: 3 },
  { key: 'lostPartner', label: '恋人を失った…', mood: -0.3, days: 8 },
  { key: 'insulted', label: '悪口を言われた', mood: -0.06, days: 1 },
  { key: 'deepTalk', label: 'じっくり話せた', mood: 0.04, days: 1 },
  { key: 'newLover', label: '恋が実った！', mood: 0.15, days: 4 },
  { key: 'brokeUp', label: '別れてしまった', mood: -0.12, days: 4 },
  { key: 'joinedColony', label: '新しい居場所ができた', mood: 0.1, days: 3 },
  { key: 'newMember', label: '仲間が増えた', mood: 0.04, days: 2 },
  { key: 'shopping', label: 'お買い物した', mood: 0.04, days: 1 },
  { key: 'gotGift', label: '贈り物が届いた', mood: 0.05, days: 1 },
  { key: 'hotspring', label: 'あったか温泉でほっこり', mood: 0.06, days: 1 },
  // 状況系
  { key: 'partner', label: '恋人がいる', mood: 0.06 },
  { key: 'friends', label: '友だちがいる', mood: 0.03 },
  { key: 'rival', label: 'いやなやつがいる', mood: -0.04 },
  { key: 'injured', label: 'けがが痛い', mood: -0.06 },
  { key: 'lostPart', label: '体の一部を失った', mood: -0.12, days: 8 },
  { key: 'gotProsthetic', label: '義肢で動けるようになった', mood: 0.06, days: 3 },
  { key: 'cold', label: 'さむい', mood: -0.07 },
  { key: 'dark', label: '暗い', mood: -0.05 },
  { key: 'freezing', label: 'こごえる', mood: -0.15 },
  { key: 'hot', label: 'あつい', mood: -0.07 },
  { key: 'comfyRoom', label: 'ちょうどいい室温', mood: 0.04 },
  { key: 'hungry', label: 'おなかすいた', mood: -0.12 },
  { key: 'starving', label: 'おなかぺこぺこ', mood: -0.25 },
  { key: 'tired', label: 'ねむい', mood: -0.08 },
  { key: 'bored', label: 'たいくつ…', mood: -0.12 },
  { key: 'lowJoy', label: 'ちょっとたいくつ', mood: -0.05 },
  { key: 'joyful', label: '毎日たのしい', mood: 0.05 },
];

export const THOUGHT_BY_KEY = Object.fromEntries(THOUGHTS.map((t) => [t.key, t])) as Record<string, ThoughtDef>;
export const BASE_MOOD = 0.5;
