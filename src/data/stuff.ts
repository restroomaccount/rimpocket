/**
 * 素材（材質）。建築物・家具・装備は「グループ材料」（`@solid` など）を材料に持ち、
 * 置くとき・作るときにグループの中から1種類の素材を選ぶ。選んだ素材が材質になり、係数で性能が変わる。
 *
 * 係数は 鉄 = 1.0 が基準（RimWorld の statFactors / statOffsets / StuffPower にならう）。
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
}

const S = (p: Omit<StuffProps, 'beautyAdd' | 'magic' | 'cold' | 'heat'> & Partial<StuffProps>): StuffProps => ({ beautyAdd: 0, magic: 1, cold: 1, heat: 1, ...p });

export const STUFFS: StuffProps[] = [
  S({ key: 'wood', short: '木', color: ['#b98a52', '#8a5f32', '#d8ae74'], hp: 0.65, beauty: 1, buildWork: 0.7, makeWork: 0.7, flammability: 1, door: 1.2, sharp: 0.4, blunt: 0.9, cooldown: 1, armor: 0.6 }),
  S({ key: 'stone', short: '石', color: ['#a9a9b0', '#7a7a84', '#cfcfd6'], hp: 1.5, beauty: 1, buildWork: 1.3, makeWork: 2, flammability: 0, door: 0.45, sharp: 0.55, blunt: 1, cooldown: 1.3, armor: 0.8 }),
  S({ key: 'iron', short: '鉄', color: ['#7a8799', '#4f5a6a', '#aab6c8'], hp: 1, beauty: 1, buildWork: 1, makeWork: 1, flammability: 0, door: 1, sharp: 1, blunt: 1, cooldown: 1, armor: 1 }),
  S({ key: 'manastone', short: '魔石', color: ['#9b6cf0', '#6a44b8', '#cdb0ff'], hp: 0.8, beauty: 2.5, beautyAdd: 2, buildWork: 1.4, makeWork: 1.5, flammability: 0, door: 1, sharp: 0.9, blunt: 1.1, cooldown: 0.9, armor: 0.8, magic: 1.25 }),
  S({ key: 'cotton', short: '綿', color: ['#f4f1ea', '#cfc8b8', '#ffffff'], hp: 0.5, beauty: 1, buildWork: 1, makeWork: 1, flammability: 1, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.4 }),
  S({ key: 'wool', short: 'ふわ毛', color: ['#efe6d2', '#c8b898', '#fffaf0'], hp: 0.6, beauty: 1, buildWork: 1, makeWork: 1.1, flammability: 0.8, door: 1, sharp: 0.3, blunt: 0.3, cooldown: 1, armor: 0.45, cold: 1.5, heat: 0.7 }),
];
export const STUFF_BY_KEY = Object.fromEntries(STUFFS.map((s) => [s.key, s])) as Record<string, StuffProps>;

/** 素材グループ（材料のキー `@名前`）。グループ材料はグループの中の1種類だけで数をそろえる */
export interface StuffGroup { key: string; name: string; members: string[] }
export const STUFF_GROUPS: StuffGroup[] = [
  { key: '@solid', name: '硬い素材', members: ['wood', 'stone', 'iron', 'manastone'] },
  { key: '@metal', name: '金属', members: ['iron', 'manastone'] },
  { key: '@fabric', name: '布地', members: ['cotton', 'wool'] },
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
