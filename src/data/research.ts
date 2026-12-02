/** 研究ツリー（シンプル）。cost は研究作業量（知識Lv5の住人で約1tick=1） */
export interface ResearchDef {
  key: string;
  name: string;
  cost: number;
  requires: string[];
  desc: string;
}

export const RESEARCH: ResearchDef[] = [
  { key: 'manastone', name: '魔石学', cost: 6000, requires: [], desc: '魔石の扱い方。魔法灯が作れる' },
  { key: 'husbandry', name: '牧畜', cost: 7000, requires: [], desc: '野良家畜を手なずけ、放牧地を作れる' },
  { key: 'masonry', name: '石工', cost: 7000, requires: [], desc: '石の壁・石畳が作れる' },
  { key: 'climate', name: '温調の魔晶', cost: 10000, requires: ['manastone'], desc: '部屋の温度を快適に保つ' },
  { key: 'growth', name: '豊穣の魔晶', cost: 12000, requires: ['manastone'], desc: '周りの作物の成長が1.5倍' },
  { key: 'healing', name: '癒しの魔晶', cost: 12000, requires: ['manastone'], desc: '周りのベッドでの眠りが深くなる' },
  { key: 'gourmet', name: '高度な料理', cost: 9000, requires: ['husbandry'], desc: 'ごちそうプレートが作れる' },
];

export const RESEARCH_BY_KEY = Object.fromEntries(RESEARCH.map((r) => [r.key, r])) as Record<string, ResearchDef>;
