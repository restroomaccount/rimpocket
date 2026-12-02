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
  { key: 'ateRaw', label: '生のまま食べた', mood: -0.04, days: 0.5 },
  { key: 'newColony', label: '新天地にわくわく', mood: 0.1, days: 3 },
  { key: 'petted', label: 'もふもふした', mood: 0.05, days: 0.5 },
  { key: 'healingLight', label: '癒しの光でぐっすり', mood: 0.05, days: 1 },
  { key: 'lostFriend', label: '仲間を失った…', mood: -0.2, days: 5 },
  { key: 'victory', label: '襲撃を撃退した！', mood: 0.08, days: 1 },
  { key: 'rescued', label: '助けてもらった', mood: 0.05, days: 2 },
  // 状況系
  { key: 'injured', label: 'けがが痛い', mood: -0.06 },
  { key: 'cold', label: 'さむい', mood: -0.07 },
  { key: 'freezing', label: 'こごえる', mood: -0.15 },
  { key: 'hot', label: 'あつい', mood: -0.07 },
  { key: 'comfyRoom', label: 'ちょうどいい室温', mood: 0.04 },
  { key: 'hungry', label: 'おなかすいた', mood: -0.12 },
  { key: 'starving', label: 'おなかぺこぺこ', mood: -0.25 },
  { key: 'tired', label: 'ねむい', mood: -0.08 },
];

export const THOUGHT_BY_KEY = Object.fromEntries(THOUGHTS.map((t) => [t.key, t])) as Record<string, ThoughtDef>;
export const BASE_MOOD = 0.5;
