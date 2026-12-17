import { ITEM_BY_KEY, unpackDef } from './items';
import { MEALS } from './foods';
import { APPAREL } from './apparel';
import { quality } from './quality';
import { GEAR_BY_KEY } from './gear';
import { RECIPE_BY_KEY } from './recipes';
import { isStuffGroup } from './stuff';
import { THING_BY_KEY, thingCost, thingWork } from './things';
/** 周辺の勢力（外交）。友好度 -100..100 */
export interface FactionDef {
  key: string;
  name: string;
  desc: string;
  color: number;
  species: string[]; // 行商人・メンバーの種族
  start: number; // 初期友好度
  trades: boolean; // 行商人を送ってくる
  raids: boolean; // 敵対中は襲撃してくる
  /** 行商人の品ぞろえ（key と最大個数） */
  stock?: [string, number][];
}

export const FACTIONS: FactionDef[] = [
  {
    key: 'tsukimi', name: '月見の里', desc: '山あいにあるフォクシーとウサリアの里。おだやかで、食べ物の贈り物を喜ぶ',
    color: 0xe0a050, species: ['kitsune', 'usagi'], start: 20, trades: true, raids: false,
    stock: [['potato', 40], ['rice', 40], ['wheat', 60], ['flour', 30], ['herb', 6], ['berry', 30], ['egg', 15], ['cacao', 15], ['bread', 8], ['nikujaga', 6], ['cookie', 6], ['wool', 20], ['cotton', 30], ['charm', 1], ['feather', 1], ['strawhat', 1], ['yukata', 1], ['onepiece', 1], ['tunic', 1]],
  },
  {
    key: 'guild', name: '旅商ギルド', desc: '各地をめぐる商人たちの組合。資材も装備もなんでも売り買いする',
    color: 0x5aa0d0, species: ['neko', 'inu', 'kitsune', 'usagi'], start: 10, trades: true, raids: false,
    stock: [['wood', 80], ['stone', 60], ['manastone', 25], ['iron', 30], ['jade', 10], ['mithril', 10], ['gold', 5], ['adamant', 3], ['tanned', 40], ['lightleather', 40], ['heavyleather', 25], ['leatherarmor', 1], ['moonsilk', 20], ['aethercloth', 6], ['wool', 25], ['salve', 4], ['club', 1], ['knife', 1], ['spear', 1], ['smallbow', 1], ['twigstaff', 1], ['sword:wood', 1], ['hammer', 1], ['shortbow', 1], ['longbow', 1], ['staff', 1], ['coat', 1], ['plate:wood', 1], ['ring', 1], ['cotton', 40], ['dressshirt', 1], ['pants', 1], ['hoodie', 1], ['skirt', 1], ['sweater', 1], ['underM', 1], ['underF', 1], ['magebook', 1], ['healbook', 1], ['naturebook', 1], ['enchantbook', 1], ['summonbook', 1], ['darkbook', 1], ['chronobook', 1], ['blastbook', 1], ['starbook', 1], ['swordbook', 1], ['heavybook', 1], ['holybook', 1], ['shadowbook', 1], ['commandbook', 1], ['redbook', 1], ['lightbook', 1], ['scroll_focus', 1], ['scroll_clean', 1], ['scroll_boost', 1], ['scroll_bullet', 1], ['scroll_blink', 1], ['oblivion', 1]],
  },
  {
    key: 'kurozume', name: '黒爪団', desc: '荒野をうろつく盗賊団。捕虜を解放してやると態度がやわらぐ',
    color: 0xc0543c, species: ['inu', 'neko'], start: -60, trades: false, raids: true,
  },
];

/** 品ぞろえに並ぶ確率（ここにない物は 装備0.45・ほか0.8） */
export const STOCK_CHANCE: Record<string, number> = { moonsilk: 0.15, aethercloth: 0.06, jade: 0.3, mithril: 0.3, gold: 0.25, adamant: 0.12, magebook: 0.15, healbook: 0.15, naturebook: 0.15, enchantbook: 0.15, summonbook: 0.15, darkbook: 0.15, chronobook: 0.15, blastbook: 0.15, starbook: 0.15, swordbook: 0.15, heavybook: 0.15, holybook: 0.15, shadowbook: 0.15, commandbook: 0.15, redbook: 0.15, lightbook: 0.15, scroll_focus: 0.2, scroll_clean: 0.2, scroll_boost: 0.12, scroll_bullet: 0.12, scroll_blink: 0.12, oblivion: 0.05 };

export const FACTION_BY_KEY = Object.fromEntries(FACTIONS.map((f) => [f.key, f])) as Record<string, FactionDef>;

export function goodwillLabel(g: number): { label: string; color: string } {
  if (g < -25) return { label: '敵対', color: '#c0443a' };
  if (g < 25) return { label: '中立', color: '#8a8070' };
  if (g < 60) return { label: '友好', color: '#4a9a5a' };
  return { label: '盟友', color: '#2a7ad0' };
}

/** アイテムの基本価値（銀貨）。品質で ×0.5〜×5（quality.ts） */
export const ITEM_VALUE: Record<string, number> = {
  silver: 1, wood: 1.2, stone: 1, manastone: 6, liquidmana: 0.35, manaweave: 8, magiccircuit: 30, wool: 4, iron: 4, salve: 18,
  // 珍しい鉱石: ヒスイ（芸術用）・ミスリル（スチールの上位）・ゴールド（換金用・資産が跳ね上がる）・アダマン（最硬）
  jade: 20, mithril: 14, gold: 60, adamant: 35,
  // 革: 軽い革・なめし革・重い革・人革（おぞましいが高く売れる）
  barkcloth: 1, moonsilk: 18, aethercloth: 60,
  lightleather: 2.2, tanned: 3, heavyleather: 4, humanleather: 6, leatherarmor: 190,
  berry: 1.5, potato: 1.2, rice: 1.2, wheat: 0.8, flour: 1.4, herb: 15, cacao: 3, manaberry: 4, manafeed: 9, egg: 3, milk: 3, honey: 4,
  meat: 1.5, humanmeat: 0.5, cotton: 1.5,
  club: 20, knife: 25, spear: 32, smallbow: 30, twigstaff: 50, hammer: 70, shortbow: 60, longbow: 110, staff: 120,
  coat: 70, sword: 120, crossbow: 140, plate: 180, awakenseed: 900, magebook: 2500, healbook: 2500, naturebook: 2500, enchantbook: 2500, summonbook: 2500, darkbook: 2500, chronobook: 2500, blastbook: 2500, starbook: 2500, swordbook: 2500, heavybook: 2500, holybook: 2500, shadowbook: 2500, commandbook: 2500, redbook: 2500, lightbook: 2500, scroll_focus: 400, scroll_clean: 400, scroll_boost: 900, scroll_bullet: 900, scroll_blink: 900, scroll_hyper: 2000, oblivion: 3000, charm: 80, feather: 100, ring: 130,
};
for (const a of APPAREL) ITEM_VALUE[a.key] ??= a.value;
// 料理・デザート: 簡単8・手の込んだ13・豪華26・デザート14（人肉入りは1/4）
for (const m of MEALS) {
  ITEM_VALUE[m.key] ??= { simple: 8, fine: 13, lavish: 26, dessert: 14 }[m.tier];
  ITEM_VALUE[`${m.key}_h`] ??= Math.round(ITEM_VALUE[m.key] / 4);
}
export function itemValue(def: string, q = 0, stuff?: string): number {
  // 梱包した家具は設置した家具と同じ値打ち
  const packed = unpackDef(def);
  if (packed) return thingValue(packed, q, stuff);
  if (ITEM_BY_KEY[def]?.group === 'corpse') return 0; // 死体は売り買いしない
  return gearStuffValue(def, stuff) * quality(q).value;
}
/** 装備の値打ち（材質が既定と違えば、材質になる材料の値打ちの差を足す。最低でも既定の3割） */
function gearStuffValue(def: string, stuff?: string): number {
  const base = ITEM_VALUE[def] ?? 2;
  const g = GEAR_BY_KEY[def];
  if (!g?.stuff || !stuff || stuff === g.stuff) return base;
  const r = RECIPE_BY_KEY[def];
  const amt = Object.entries(r?.ingredients ?? {}).find(([k]) => isStuffGroup(k))?.[1] ?? 0;
  return Math.max(base * 0.3, base + ((ITEM_VALUE[stuff] ?? 2) - (ITEM_VALUE[g.stuff] ?? 2)) * amt);
}

/** 工数1あたりの値打ち（RimWorld: 作業1tick ≒ 0.0036銀 → 工数1 ≒ 0.2） */
export const VALUE_PER_WORK = 0.2;
/** 品質で増える値打ちの上限（RimWorld: 良品+500・秀品+1000・名品+2000・幻+3000） */
const QUALITY_VALUE_CAP: Record<number, number> = { 1: 500, 2: 1000, 3: 2000, 4: 3000 };

/** 設置物（家具・壁・床）の値打ち = 材料 + 工数ぶん、品質で倍率。部屋の「富」に使う */
export function thingValue(def: string, q = 0, stuff?: string): number {
  const d = THING_BY_KEY[def];
  if (!d?.cost) return 0;
  const base = Object.entries(thingCost(def, stuff)).reduce((v, [k, n]) => v + (ITEM_VALUE[k] ?? 2) * n, 0) + (d.work !== undefined ? thingWork(def, stuff) : 0) * VALUE_PER_WORK;
  const v = base * quality(q).value;
  return q > 0 ? Math.min(v, base + QUALITY_VALUE_CAP[q]) : v;
}
