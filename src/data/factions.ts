import { ITEM_BY_KEY, unpackDef } from './items';
import { quality } from './quality';
import { THING_BY_KEY } from './things';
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
    key: 'tsukimi', name: '月見の里', desc: '山あいにある狐耳族と兎耳族の里。おだやかで、食べ物の贈り物を喜ぶ',
    color: 0xe0a050, species: ['kitsune', 'usagi'], start: 20, trades: true, raids: false,
    stock: [['potato', 40], ['wheat', 40], ['herb', 25], ['berry', 30], ['egg', 15], ['bread', 8], ['herbstew', 6], ['wool', 20], ['charm', 1], ['feather', 1]],
  },
  {
    key: 'guild', name: '旅商ギルド', desc: '各地をめぐる商人たちの組合。資材も装備もなんでも売り買いする',
    color: 0x5aa0d0, species: ['neko', 'inu', 'kitsune', 'usagi'], start: 10, trades: true, raids: false,
    stock: [['wood', 80], ['stone', 60], ['manastone', 25], ['iron', 30], ['wool', 25], ['salve', 4], ['woodsword', 1], ['stonehammer', 1], ['shortbow', 1], ['longbow', 1], ['staff', 1], ['woolcoat', 1], ['woodarmor', 1], ['ring', 1]],
  },
  {
    key: 'kurozume', name: '黒爪団', desc: '荒野をうろつく盗賊団。捕虜を解放してやると態度がやわらぐ',
    color: 0xc0543c, species: ['inu', 'neko'], start: -60, trades: false, raids: true,
  },
];

export const FACTION_BY_KEY = Object.fromEntries(FACTIONS.map((f) => [f.key, f])) as Record<string, FactionDef>;

export function goodwillLabel(g: number): { label: string; color: string } {
  if (g < -25) return { label: '敵対', color: '#c0443a' };
  if (g < 25) return { label: '中立', color: '#8a8070' };
  if (g < 60) return { label: '友好', color: '#4a9a5a' };
  return { label: '盟友', color: '#2a7ad0' };
}

/** アイテムの基本価値（銀貨）。品質で ×0.5〜×5（quality.ts） */
export const ITEM_VALUE: Record<string, number> = {
  silver: 1, wood: 1.2, stone: 1, manastone: 6, wool: 4, iron: 4, salve: 18,
  berry: 1.5, potato: 1.2, wheat: 1, herb: 2, egg: 3, milk: 3, honey: 4,
  soup: 8, bread: 7, herbstew: 12, pie: 14, omelette: 11, porridge: 9, honeycake: 14, feast: 26,
  meat: 1.5, humanmeat: 0.5, meatball: 8, steak: 13, meatball_h: 2, steak_h: 3,
  woodsword: 45, stonehammer: 70, shortbow: 60, longbow: 110, staff: 120,
  woolcoat: 70, woodarmor: 90, ironsword: 120, crossbow: 140, ironarmor: 180, charm: 80, feather: 100, ring: 130,
};
export function itemValue(def: string, q = 0): number {
  // 梱包した家具は設置した家具と同じ値打ち
  const packed = unpackDef(def);
  if (packed) return thingValue(packed, q);
  if (ITEM_BY_KEY[def]?.group === 'corpse') return 0; // 死体は売り買いしない
  return (ITEM_VALUE[def] ?? 2) * quality(q).value;
}

/** 工数1あたりの値打ち（RimWorld: 作業1tick ≒ 0.0036銀 → 工数1 ≒ 0.2） */
export const VALUE_PER_WORK = 0.2;
/** 品質で増える値打ちの上限（RimWorld: 良品+500・秀品+1000・名品+2000・幻+3000） */
const QUALITY_VALUE_CAP: Record<number, number> = { 1: 500, 2: 1000, 3: 2000, 4: 3000 };

/** 設置物（家具・壁・床）の値打ち = 材料 + 工数ぶん、品質で倍率。部屋の「富」に使う */
export function thingValue(def: string, q = 0): number {
  const d = THING_BY_KEY[def];
  if (!d?.cost) return 0;
  const base = Object.entries(d.cost).reduce((v, [k, n]) => v + (ITEM_VALUE[k] ?? 2) * n, 0) + (d.work ?? 0) * VALUE_PER_WORK;
  const v = base * quality(q).value;
  return q > 0 ? Math.min(v, base + QUALITY_VALUE_CAP[q]) : v;
}
