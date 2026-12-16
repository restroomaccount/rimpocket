/** 研究ツリー（シンプル）。cost は研究ポイント（知識Lv4の住人が研究机で1時間作業して約36pt。1Lvごとに+15%。RESEARCH_PER_TICK in world.ts） */
export interface ResearchDef {
  key: string;
  name: string;
  cost: number;
  requires: string[];
  desc: string;
}

export const RESEARCH: ResearchDef[] = [
  { key: 'manastone', name: '魔石学', cost: 600, requires: [], desc: '魔石の扱い方。液化マナの精製（魔石・マナベリーから）と、エーテル網（低出力魔力炉・魔導線）、魔法灯が作れる' },
  { key: 'husbandry', name: '牧畜', cost: 700, requires: [], desc: '放牧地・餌箱・家畜のベッドを作れる' },
  { key: 'masonry', name: '石工', cost: 700, requires: [], desc: '石の壁・石畳が作れる' },
  { key: 'climate', name: '温調の魔晶', cost: 1000, requires: ['manastone'], desc: '部屋の温度を快適に保つ' },
  { key: 'growth', name: '豊穣の魔晶', cost: 1200, requires: ['manastone'], desc: '周りの作物の成長が1.5倍' },
  { key: 'healing', name: '癒しの魔晶', cost: 1200, requires: ['manastone'], desc: '周りのベッドでの眠りが深くなる' },
  { key: 'gourmet', name: '高度な料理', cost: 900, requires: ['husbandry'], desc: '豪華な食事（ごちそうプレート・シュラスコ・カレーライスなど）が作れる' },
  { key: 'smithing', name: '鍛冶', cost: 900, requires: ['masonry'], desc: 'スチール・ミスリル・ゴールド・アダマンで武器や鎧が作れ、スチールの弩も作れる（鉱石は岩山の鉱脈から）' },
  { key: 'defense', name: '防衛術', cost: 800, requires: ['masonry'], desc: '敵だけがかかるトゲ罠が作れる' },
  { key: 'warding', name: '守護の魔晶', cost: 1400, requires: ['manastone', 'defense'], desc: '近づいた敵を魔法で撃つ「守りの魔晶」が作れる' },
  { key: 'manawell', name: '魔力の泉', cost: 1100, requires: ['manastone'], desc: '毎日少しずつ液化マナが湧く「魔力の泉」が作れる（魔石の鉱脈の近くほど多く湧く）' },
  { key: 'magitech', name: '魔工学', cost: 2400, requires: ['manawell'], desc: '魔法の工学。作業台「魔工学台」で、高度な魔法設備の部品「魔法回路」（スチール10・魔石1）と、液化マナを織り込んだ布「マナウィーブ」が作れる' },
  { key: 'effreactor', name: '効率的な魔力炉', cost: 2000, requires: ['magitech'], desc: '2400Etを供給する「安定魔力炉」（2×2・据え付け式）が作れる。低出力魔力炉より液化マナの燃費が4割ほど良い' },
  { key: 'massmana', name: '魔石の大量生産', cost: 1600, requires: ['manawell'], desc: '5日ごとに魔石30個を生む「魔石錬成釜」（2×2・エーテル300Et）と、隣に置くと生産間隔を0.5日縮める「マナ収集アンテナ」が作れる' },
  { key: 'manause', name: '魔石利用', cost: 1500, requires: ['manastone', 'smithing'], desc: '魔石の力で作業が速くなる上位の作業台が作れる（魔石調理台+50%・魔石工作台+75%・魔石裁縫台+75%・魔石研究机+100%。エーテルが来ている間だけ速い。来ていなければふつうの速さ）' },
  { key: 'cooling', name: '冷気の魔晶', cost: 800, requires: ['manastone'], desc: '部屋を冷やす「冷蔵の魔晶」「冷凍の魔晶」が作れる（5℃以下で食べ物の傷みが半分、0℃以下で傷まない）' },
  { key: 'medicine', name: '薬学', cost: 700, requires: [], desc: '薬草を畑で育てられ、薬草軟膏が作れる。手当てに使うとけがの治りがぐっと早くなる' },
  { key: 'cacao', name: 'カカオ栽培', cost: 800, requires: [], desc: 'カカオを畑で育てられる。チョコレート・チョコケーキが作れる' },
  { key: 'manacrop', name: 'マナの栽培', cost: 1000, requires: ['manastone'], desc: 'マナベリーを畑で育てられる（魔法やお薬の材料）' },
  { key: 'awakening', name: '魔力の目覚め', cost: 1500, requires: ['manacrop'], desc: 'マナベリー200個を凝縮した「目覚めの種」が作れる（工作台）。住人が使うと魔法に目覚め、その種族の種族職に就いてマナを得る。目覚めた住人は、天職の書（1人1つ）や魔法の巻物も使える' },
  { key: 'scribing', name: '魔導書写', cost: 1200, requires: ['awakening'], desc: '布10と液化マナ30で、初級の魔法の巻物（集中持続・クリーニング）が作れる（工作台）。目覚めた住人が読むと、その魔法を覚える' },
  { key: 'forestry', name: '植林', cost: 700, requires: [], desc: '木を畑で育てられる（20日で育ち、伐採すると木材35）' },
  { key: 'weedeye', name: '雑草の目利き', cost: 1200, requires: ['forestry'], desc: '作物を収穫するとき、収穫量の半分の牧草もいっしょに取れる（木と牧草は除く）' },
  { key: 'cotton', name: '綿花栽培', cost: 600, requires: [], desc: '綿花を畑で育てられる（15日で25個。服の材料）' },
  { key: 'sewing', name: '縫製技術', cost: 700, requires: ['cotton'], desc: '裁縫台（2×1の作業台）が建てられる' },
  { key: 'apparel1', name: '簡素な衣類', cost: 600, requires: ['sewing'], desc: 'ワイシャツ・ズボン・スカート・ワンピース・パーカー・下着などが作れる（裁縫台）' },
  { key: 'apparel2', name: '複雑な衣類', cost: 1000, requires: ['apparel1'], desc: 'セーター・コート・ドレス・袴・水着・マフラー・日傘などが作れる' },
  { key: 'apparel3', name: '特別な衣類', cost: 1400, requires: ['apparel2'], desc: '着物・ウェディングドレス・メイド服・執事服など、ハレの日の衣装が作れる' },
  { key: 'prosthetics', name: '魔導義肢', cost: 1200, requires: ['medicine', 'smithing'], desc: '失った腕・脚・目を補う魔導義肢が作れる（工作台）' },
];

export const RESEARCH_BY_KEY = Object.fromEntries(RESEARCH.map((r) => [r.key, r])) as Record<string, ResearchDef>;
