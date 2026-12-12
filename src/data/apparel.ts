/**
 * 衣服（頭・上・下・下着・装飾品）。装備の一種として GEAR に入り、アイテムにもなる。
 * - cold / heat: 耐寒・耐暑（快適温度の下限を cold℃下げ、上限を heat℃上げる。品質で増減）
 * - sex: 着られる性別（省略 = 男女共用）
 * - covers: ほかにふさぐ枠（ワンピースは上に入り、下もふさぐ）
 * - tier: 研究の段階（簡素な衣類・複雑な衣類・特別な衣類）。レシピは裁縫台
 * - fancy: ハレの日の服（着ていると少しうれしい）
 * 見た目は `src/view/art/dress.ts`。
 */
import type { GearDef } from './gear';

export type ApparelTier = 'simple' | 'complex' | 'special';
export const TIER_RESEARCH: Record<ApparelTier, string> = { simple: 'apparel1', complex: 'apparel2', special: 'apparel3' };
export const TIER_WORK: Record<ApparelTier, number> = { simple: 45, complex: 90, special: 150 };

export interface ApparelDef extends GearDef {
  tier: ApparelTier;
  cost: Record<string, number>;
  value: number;
}

type A = Omit<ApparelDef, 'value'> & { value?: number };

const LIST: A[] = [
  // 下着
  { key: 'underM', name: 'トランクス', slot: 'under', sex: 'male', tier: 'simple', color: 0x8aa8d0, cold: 1, cost: { cotton: 10 } },
  { key: 'underF', name: '綿の下着', slot: 'under', sex: 'female', tier: 'simple', color: 0xf8d4e0, cold: 1, cost: { cotton: 10 } },
  { key: 'trunks', name: '海パン', slot: 'under', sex: 'male', tier: 'complex', color: 0x3a7ad0, heat: 3, cost: { cotton: 10 } },
  { key: 'bikini', name: 'ビキニ', slot: 'under', sex: 'female', tier: 'complex', color: 0xf07a9a, heat: 3, cost: { cotton: 10 } },
  { key: 'lingerie', name: 'ランジェリー', slot: 'under', sex: 'female', tier: 'special', color: 0x231e28, cold: 1, heat: 1, cost: { cotton: 15 }, fancy: true },
  // 頭
  { key: 'strawhat', name: '麦わら帽子', slot: 'head', tier: 'simple', color: 0xe8c870, heat: 8, cost: { cotton: 15 } },
  { key: 'knitcap', name: 'ニット帽', slot: 'head', tier: 'simple', color: 0xd86a6a, cold: 7, heat: -1, cost: { wool: 20 } },
  { key: 'beret', name: 'ベレー帽', slot: 'head', tier: 'complex', color: 0x7a3a4a, cold: 3, heat: 1, cost: { cotton: 20 } },
  { key: 'flowercrown', name: '花かんむり', slot: 'head', tier: 'special', color: 0xf0a0c0, heat: 1, cost: { cotton: 5, berry: 10 }, fancy: true },
  { key: 'witchhat', name: 'とんがり帽子', slot: 'head', tier: 'special', color: 0x3a2a5a, cold: 2, magicMult: 1.1, cost: { cotton: 20, manastone: 2 } },
  { key: 'veil', name: 'ウェディングヴェール', slot: 'head', sex: 'female', tier: 'special', color: 0xffffff, cost: { cotton: 20 }, fancy: true },
  // 上
  { key: 'dressshirt', name: 'ワイシャツ', slot: 'top', tier: 'simple', color: 0xf8f8f4, cold: 3, heat: 2, cost: { cotton: 30 } },
  { key: 'tunic', name: 'チュニック', slot: 'top', tier: 'simple', color: 0x8a9a5a, cold: 4, heat: 1, cost: { cotton: 35 } },
  { key: 'blouse', name: 'ブラウス', slot: 'top', sex: 'female', tier: 'simple', color: 0xfff4f8, cold: 2, heat: 2, cost: { cotton: 25 } },
  { key: 'vestshirt', name: 'ベスト付きシャツ', slot: 'top', sex: 'male', tier: 'simple', color: 0x4a3a5a, cold: 4, heat: 1, cost: { cotton: 40 } },
  { key: 'hoodie', name: 'パーカー', slot: 'top', tier: 'simple', color: 0x9aa4b8, cold: 7, heat: -1, cost: { cotton: 40 } },
  { key: 'sweater', name: 'セーター', slot: 'top', tier: 'complex', color: 0xe8d8b8, cold: 10, heat: -3, cost: { wool: 45 } },
  { key: 'duffle', name: 'ダッフルコート', slot: 'top', tier: 'complex', color: 0xb08a5a, cold: 18, heat: -6, cost: { wool: 70, cotton: 20 } },
  { key: 'longcoat', name: 'ロングコート', slot: 'top', sex: 'male', tier: 'complex', color: 0x3a3048, cold: 15, heat: -5, cost: { wool: 60, cotton: 20 } },
  // 下
  { key: 'pants', name: 'ズボン', slot: 'bottom', tier: 'simple', color: 0x4a5a7a, cold: 4, cost: { cotton: 30 } },
  { key: 'shorts', name: '半ズボン', slot: 'bottom', tier: 'simple', color: 0x6a5a48, heat: 4, cost: { cotton: 20 } },
  { key: 'skirt', name: 'スカート', slot: 'bottom', sex: 'female', tier: 'simple', color: 0x5a6a9a, cold: 2, heat: 2, cost: { cotton: 25 } },
  { key: 'shortsknee', name: '短パンニーソ', slot: 'bottom', tier: 'simple', color: 0x3a4a6a, cold: 2, heat: 2, cost: { cotton: 30 } },
  { key: 'woolpants', name: '厚手のズボン', slot: 'bottom', tier: 'complex', color: 0x6a5a4a, cold: 8, heat: -2, cost: { wool: 40 } },
  { key: 'hakama', name: '袴', slot: 'bottom', sex: 'male', tier: 'complex', color: 0x4a4a5a, cold: 4, heat: 2, cost: { cotton: 45 } },
  { key: 'jumperskirt', name: 'ジャンパースカート', slot: 'bottom', sex: 'female', tier: 'complex', color: 0x4a2a4a, cold: 3, heat: 1, cost: { cotton: 45 } },
  // 上下（ワンピースなど）
  { key: 'onepiece', name: 'ワンピース', slot: 'top', covers: ['bottom'], sex: 'female', tier: 'simple', color: 0xa8d0f0, cold: 4, heat: 5, cost: { cotton: 50 } },
  { key: 'bigtee', name: 'だぼだぼTシャツ', slot: 'top', covers: ['bottom'], tier: 'simple', color: 0xf0f0ea, cold: 2, heat: 5, cost: { cotton: 35 } },
  { key: 'witchdress', name: '魔女のワンピース', slot: 'top', covers: ['bottom'], sex: 'female', tier: 'complex', color: 0x2e2a38, cold: 9, heat: -1, cost: { cotton: 60, wool: 20 } },
  { key: 'gothicdress', name: 'ゴシックドレス', slot: 'top', covers: ['bottom'], sex: 'female', tier: 'complex', color: 0x2a2430, cold: 7, cost: { cotton: 70, wool: 10 } },
  { key: 'butler', name: '執事服', slot: 'top', covers: ['bottom'], sex: 'male', tier: 'special', color: 0x24202c, cold: 8, cost: { cotton: 80 }, fancy: true },
  { key: 'maid', name: 'メイド服', slot: 'top', covers: ['bottom'], sex: 'female', tier: 'special', color: 0x24202c, cold: 6, heat: 1, cost: { cotton: 80 }, fancy: true },
  { key: 'yukata', name: '浴衣', slot: 'top', covers: ['bottom'], tier: 'special', color: 0x3a5a9a, heat: 8, cost: { cotton: 60 }, fancy: true },
  { key: 'furisode', name: '振袖', slot: 'top', covers: ['bottom'], sex: 'female', tier: 'special', color: 0xd04a6a, cold: 8, heat: -1, cost: { cotton: 90 }, fancy: true },
  { key: 'montsuki', name: '紋付袴', slot: 'top', covers: ['bottom'], sex: 'male', tier: 'special', color: 0x1e1a22, cold: 8, heat: -1, cost: { cotton: 90 }, fancy: true },
  { key: 'wedding', name: 'ウェディングドレス', slot: 'top', covers: ['bottom'], sex: 'female', tier: 'special', color: 0xfcfaf6, cold: 4, cost: { cotton: 100 }, fancy: true },
  { key: 'tuxedo', name: 'タキシード', slot: 'top', covers: ['bottom'], sex: 'male', tier: 'special', color: 0x1e1a22, cold: 6, cost: { cotton: 90 }, fancy: true },
  { key: 'santa', name: '聖夜の服', slot: 'top', covers: ['bottom'], tier: 'special', color: 0xd03a3a, cold: 14, heat: -4, cost: { cotton: 40, wool: 40 }, fancy: true },
  // 装飾品
  { key: 'muffler', name: 'マフラー', slot: 'accessory', tier: 'complex', color: 0xd84a5a, cold: 5, heat: -2, cost: { wool: 20 } },
  { key: 'parasol', name: '日傘', slot: 'accessory', tier: 'complex', color: 0xf8e8f0, heat: 6, cost: { cotton: 25, wood: 10 } },
  { key: 'headdress', name: 'ヘッドドレス', slot: 'accessory', sex: 'female', tier: 'complex', color: 0xffffff, cost: { cotton: 10 } },
];

/** 素材の値打ち（銀貨）＋工数ぶん */
export const MAT_VALUE: Record<string, number> = { barkcloth: 1, moonsilk: 18, aethercloth: 60, manaweave: 8, cotton: 1.5, wool: 4, lightleather: 2.2, tanned: 3, heavyleather: 4, humanleather: 6, wood: 1.2, manastone: 6, berry: 1.5 };
const FABRICS = ['cotton', 'wool'];
/**
 * 材料の最初の布（綿花・ふわ毛）を布地グループ `@fabric` にして、その布を既定の材質にする（綿のズボン・ふわ毛のズボン）。
 * 値打ちは既定の材質のときの値
 */
export const APPAREL: ApparelDef[] = LIST.map((a) => {
  const main = Object.keys(a.cost).find((k) => FABRICS.includes(k));
  const cost = main ? Object.fromEntries(Object.entries(a.cost).map(([k, n]) => [k === main ? '@fabric' : k, n])) : a.cost;
  return {
    ...a,
    cost,
    ...(main ? { stuff: main } : {}),
    value: a.value ?? Math.round(Object.entries(a.cost).reduce((s, [k, n]) => s + (MAT_VALUE[k] ?? 2) * n, 0) + TIER_WORK[a.tier] * 0.4),
  };
});
