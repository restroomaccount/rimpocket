/**
 * 素材（材質）。建築物・家具・装備は「グループ材料」（`@solid` など）を材料に持ち、
 * 置くとき・作るときにグループの中から1種類の素材を選ぶ。選んだ素材が材質になり、係数で性能が変わる。
 *
 * 係数は スチール（キーは iron）= 1.0 が基準（RimWorld の statFactors / statOffsets / StuffPower にならう）。
 * 定義（things.ts）の数値は「既定の材質」で作ったときの値で、ほかの材質では 係数(材質) / 係数(既定) 倍になる。
 */

export interface StuffProps {
  key: string;
  /** 名前の前に付ける短い名前（「石の椅子」） */
  short: string;
  /** 材質の色（絵の塗り分け）: [基本色, 影, ハイライト] */
  color: [string, string, string];
  /** 耐久度 */
  hp: number;
  /** 美しさの倍率と加算（加算は美しさのある家具だけ） */
  beauty: number;
  beautyAdd: number;
  /** 建築の工数・製作の工数 */
  buildWork: number;
  makeWork: number;
  /** 燃えやすさ（0.5 以上で燃える） */
  flammability: number;
  /** 扉の開け閉めの速さ（大きいほど通りやすい） */
  door: number;
  /** 近接武器: 斬る・突く / 殴る の威力、攻撃間隔（小さいほど速い） */
  sharp: number;
  blunt: number;
  cooldown: number;
  /** 防具の守り */
  armor: number;
  /** 魔法の威力（杖など） */
  magic: number;
  /** 衣服の耐寒・耐暑の倍率 */
  cold: number;
  heat: number;
  /** 重さ（スチール = 1）。鎧の動きにくさに効く */
  weight: number;
}

const S = (p: Omit<StuffProps, 'beautyAdd' | 'magic' | 'cold' | 'heat' | 'weight'> & Partial<StuffProps>): StuffProps => ({ beautyAdd: 0, magic: 1, cold: 1, heat: 1, weight: 1, ...p });

export const STUFFS: StuffProps[] = [
  S({ key: 'wood', short: '木', color: ['#b98a52', '#8a5f32', '#d8ae74'], hp: 0.65, beauty: 1, buildWork: 0.7, makeWork: 0.7, flammability: 1, door: 1.2, sharp: 0.4, blunt: 0.9, cooldown: 1, armor: 0.6, weight: 0.5 }),
  S({ key: 'stone', short: '石', color: ['#a9a9b0', '#7a7a84', '#cfcfd6'], hp: 1.5, beauty: 1, buildWork: 1.3, makeWork: 2, flammability: 0, door: 0.45, sharp: 0.55, blunt: 1, cooldown: 1.3, armor: 0.8 }),
  S({ key: 'iron', short: 'スチール', color: ['#7a8799', '#4f5a6a', '#aab6c8'], hp: 1, beauty: 1, buildWork: 1, makeWork: 1, flammability: 0, door: 1, sharp: 1, blunt: 1, cooldown: 1, armor: 1 }),
  S({ key: 'manastone', short: '魔石', color: ['#9b6cf0', '#6a44b8', '#cdb0ff'], hp: 0.8, beauty: 2.5, beautyAdd: 2, buildWork: 1.4, makeWork: 1.5, flammability: 0, door: 1, sharp: 0.9, blunt: 1.1, cooldown: 0.9, armor: 0.8, magic: 1.25, weight: 0.5 }),
  // 鉱石（src/data/terrain.ts の鉱脈から掘る）。銀の鉱脈は銀貨がそのまま出るので素材ではない
  // ヒスイ: 美しいが脆い。芸術（彫刻）向け
  S({ key: 'jade', short: 'ヒスイ', color: ['#5cb88a', '#2c7a56', '#a8ecc8'], hp: 0.6, beauty: 3, beautyAdd: 4, buildWork: 1.6, makeWork: 1.8, flammability: 0, door: 0.7, sharp: 0.45, blunt: 0.7, cooldown: 1.1, armor: 0.5, weight: 0.6 }),
  // ミスリル: スチールの上位。軽くて強く、そこそこ美しい
  S({ key: 'mithril', short: 'ミスリル', color: ['#b4d4ee', '#6886a8', '#eaf6ff'], hp: 1.6, beauty: 1.6, beautyAdd: 1, buildWork: 1.2, makeWork: 1.3, flammability: 0, door: 1.3, sharp: 1.4, blunt: 1.2, cooldown: 0.9, armor: 1.6, magic: 1.15, weight: 0.5 }),
  // ゴールド: とても美しく値打ちも極めて高い（資産が増えて襲撃が強くなる）。柔らかく武具には向かない
  S({ key: 'gold', short: 'ゴールド', color: ['#e8c040', '#a47816', '#fff0a0'], hp: 0.6, beauty: 5, beautyAdd: 8, buildWork: 1.2, makeWork: 1.5, flammability: 0, door: 0.8, sharp: 0.4, blunt: 0.8, cooldown: 1.2, armor: 0.4, weight: 1.6 }),
  // アダマン: 最も硬く重い。武具の係数が極めて高い。見た目は地味
  S({ key: 'adamant', short: 'アダマン', color: ['#585a6c', '#2a2a36', '#9a9cb4'], hp: 3, beauty: 0.7, buildWork: 2.2, makeWork: 2.5, flammability: 0, door: 0.6, sharp: 2, blunt: 2.1, cooldown: 1.15, armor: 2.5, magic: 0.9, weight: 2 }),
  S({ key: 'cotton', short: '綿', color: ['#f4f1ea', '#cfc8b8', '#ffffff'], hp: 0.5, beauty: 1, buildWork: 1, makeWork: 1, flammability: 1, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.4, weight: 0.05 }),
  // 布: 樹皮革（木材から裁縫台で作る粗悪な布）・ムーンシルク（作れない。美しい）・エーテルクロス（作れない。最高の布）
  S({ key: 'barkcloth', short: '樹皮革', color: ['#9a8064', '#6a5440', '#bca488'], hp: 0.4, beauty: 0.8, buildWork: 1, makeWork: 0.9, flammability: 1, door: 1, sharp: 0.25, blunt: 0.25, cooldown: 1, armor: 0.3, cold: 0.85, heat: 0.9, weight: 0.08 }),
  S({ key: 'moonsilk', short: 'ムーンシルク', color: ['#e4e8fa', '#a8b0d8', '#ffffff'], hp: 0.45, beauty: 2.5, beautyAdd: 3, buildWork: 1.1, makeWork: 1.3, flammability: 1, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.45, cold: 0.9, heat: 1.3, magic: 1.1, weight: 0.03 }),
  S({ key: 'aethercloth', short: 'エーテルクロス', color: ['#8ad8e8', '#4a8aa8', '#d8f8ff'], hp: 1.8, beauty: 3, beautyAdd: 4, buildWork: 1.2, makeWork: 1.5, flammability: 0.4, door: 1, sharp: 0.4, blunt: 0.4, cooldown: 1, armor: 1, cold: 1.8, heat: 1.8, magic: 1.3, weight: 0.02 }),
  // マナウィーブ（魔工学台で液化マナと布から）: ふつうの布より丈夫で美しく、少し魔力を帯びる
  S({ key: 'manaweave', short: 'マナウィーブ', color: ['#7ab0f0', '#3a6aa8', '#c8e4ff'], hp: 1.1, beauty: 2, beautyAdd: 2.5, buildWork: 1.1, makeWork: 1.3, flammability: 0.6, door: 1, sharp: 0.35, blunt: 0.35, cooldown: 1, armor: 0.75, cold: 1.3, heat: 1.3, magic: 1.15, weight: 0.03 }),
  // 革（解体で取れる。src/data/animals.ts の体格で種類が決まる）。布といっしょに「生地」
  S({ key: 'lightleather', short: '軽い革', color: ['#d8b088', '#a07850', '#f0d4b0'], hp: 0.55, beauty: 1, beautyAdd: 0.3, buildWork: 1, makeWork: 0.9, flammability: 1, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.5, cold: 1.15, weight: 0.06 }),
  S({ key: 'tanned', short: 'なめし革', color: ['#a8683a', '#6e3e1e', '#cc9464'], hp: 0.85, beauty: 1.1, beautyAdd: 1, buildWork: 1, makeWork: 1.1, flammability: 1, door: 1, sharp: 0.3, blunt: 0.35, cooldown: 1, armor: 0.65, cold: 1.3, weight: 0.12 }),
  S({ key: 'heavyleather', short: '重い革', color: ['#6a4a34', '#3e2a1c', '#8e6a50'], hp: 1.25, beauty: 1, beautyAdd: 0.3, buildWork: 1.1, makeWork: 1.3, flammability: 1, door: 1, sharp: 0.35, blunt: 0.4, cooldown: 1, armor: 0.85, cold: 1.5, heat: 0.9, weight: 0.22 }),
  // 人革: おぞましい。丈夫さも美しさもない（売ると高い）
  S({ key: 'humanleather', short: '人革', color: ['#e0b8a0', '#a8806a', '#f4dcc8'], hp: 0.45, beauty: 0.6, buildWork: 1, makeWork: 1, flammability: 1, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.4, cold: 1.05, weight: 0.08 }),
  S({ key: 'wool', short: 'ふわ毛', color: ['#efe6d2', '#c8b898', '#fffaf0'], hp: 0.6, beauty: 1, buildWork: 1, makeWork: 1.1, flammability: 0.8, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.45, cold: 1.5, heat: 0.7, weight: 0.1 }),
];
export const STUFF_BY_KEY = Object.fromEntries(STUFFS.map((s) => [s.key, s])) as Record<string, StuffProps>;

/** 素材グループ（材料のキー `@名前`）。グループ材料はグループの中の1種類だけで数をそろえる */
export interface StuffGroup { key: string; name: string; members: string[] }
export const STUFF_GROUPS: StuffGroup[] = [
  { key: '@solid', name: '硬い素材', members: ['wood', 'stone', 'iron', 'manastone', 'jade', 'mithril', 'gold', 'adamant'] },
  { key: '@metal', name: '金属', members: ['iron', 'manastone', 'mithril', 'gold', 'adamant'] },
  // 生地 = 布＋革（衣服・絨毯など）。布だけ・革だけのグループもある
  { key: '@fabric', name: '生地', members: ['cotton', 'wool', 'barkcloth', 'moonsilk', 'aethercloth', 'manaweave', 'lightleather', 'tanned', 'heavyleather', 'humanleather'] },
  { key: '@cloth', name: '布', members: ['cotton', 'wool', 'barkcloth', 'moonsilk', 'aethercloth', 'manaweave'] },
  // マナウィーブの材料になる布（マナウィーブ自身は除く）
  { key: '@weavecloth', name: '布', members: ['cotton', 'wool', 'barkcloth', 'moonsilk', 'aethercloth'] },
  { key: '@leather', name: '革', members: ['lightleather', 'tanned', 'heavyleather', 'humanleather'] },
];
export const STUFF_GROUP_BY_KEY = Object.fromEntries(STUFF_GROUPS.map((g) => [g.key, g])) as Record<string, StuffGroup>;

/** 素材グループのキーか */
export function isStuffGroup(k: string): boolean {
  return k in STUFF_GROUP_BY_KEY;
}
/** 素材 item はグループ材料 k として使えるか */
export function inStuffGroup(k: string, item: string): boolean {
  return !!STUFF_GROUP_BY_KEY[k]?.members.includes(item);
}
/** 材料の中の素材グループ（材質になるもの。建築物は1つまで） */
export function stuffGroupOf(cost: Record<string, number> | undefined): string | undefined {
  if (!cost) return undefined;
  for (const k of Object.keys(cost)) if (isStuffGroup(k)) return k;
  return undefined;
}
/** グループ材料を素材に置き換えた材料（同じ素材が固定の材料にもあれば足す） */
export function resolveCost(cost: Record<string, number> | undefined, stuff: string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(cost ?? {})) {
    const key = isStuffGroup(k) && stuff ? stuff : k;
    out[key] = (out[key] ?? 0) + n;
  }
  return out;
}
/** 係数の比（既定の材質を1として） */
export function stuffRatio(prop: keyof Omit<StuffProps, 'key' | 'short' | 'color'>, stuff: string | undefined, base: string | undefined): number {
  if (!stuff || !base || stuff === base) return 1;
  const a = STUFF_BY_KEY[stuff]?.[prop] ?? 1, b = STUFF_BY_KEY[base]?.[prop] ?? 1;
  return b ? a / b : a;
}
/** 名前に材質を付ける（「石の椅子」）。材質がなければそのまま */
export function stuffName(name: string, stuff: string | undefined): string {
  const s = stuff && STUFF_BY_KEY[stuff];
  return s ? `${s.short}の${name}` : name;
}
