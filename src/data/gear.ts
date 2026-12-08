/**
 * 装備（武器・防具・装飾品）。アイテムとしても ITEMS に登録される。
 * role: 近接 melee / 遠距離 ranged / 魔法 magic（武器のみ）
 */
import { stuffName, stuffRatio } from './stuff';
import { APPAREL } from './apparel';

/** 装備の枠。衣服は 頭・上・下・下着・装飾品（防具は別枠で、徴兵中だけ絵に出る） */
export type Slot = 'weapon' | 'armor' | 'head' | 'top' | 'bottom' | 'under' | 'accessory';
/** 衣服の枠（表示順） */
export const CLOTHES_SLOTS: Slot[] = ['head', 'top', 'bottom', 'under', 'accessory'];
export type Role = 'melee' | 'ranged' | 'magic';

export interface GearDef {
  key: string;
  name: string;
  slot: Slot;
  color: number;
  role?: Role;
  damage?: number;
  range?: number; // マス
  cooldown?: number; // 攻撃間隔 tick
  accuracy?: number; // 0..1
  armor?: number; // 被ダメージ軽減 0..1
  evasion?: number; // 回避 0..1
  moveMult?: number; // 移動速度倍率
  magicMult?: number; // 魔法ダメージ倍率
  /** 耐寒・耐暑（℃。衣服） */
  cold?: number;
  heat?: number;
  /** 着られる性別（省略 = 共用） */
  sex?: 'male' | 'female';
  /** ほかにふさぐ枠（ワンピースは上＋下） */
  covers?: Slot[];
  /** ハレの日の服 */
  fancy?: boolean;
  /** 既定の材質（数値はこの材質で作ったときの値。材料に素材グループがある装備） */
  stuff?: string;
  /** 近接武器の攻撃の種類（斬る・突く / 殴る）。材質の係数と怪我の種類に使う */
  dmgType?: 'sharp' | 'blunt';
}

export const GEAR: GearDef[] = [
  // 弱い武器（初期の盗賊・はぐれ魔術師が持つ。手軽に作れる）
  { key: 'club', name: 'こんぼう', slot: 'weapon', color: 0x8a5a32, role: 'melee', damage: 8, range: 1.5, cooldown: 75, accuracy: 0.85, stuff: 'wood', dmgType: 'blunt' },
  { key: 'knife', name: 'ナイフ', slot: 'weapon', color: 0xc8ccd0, role: 'melee', damage: 6, range: 1.5, cooldown: 45, accuracy: 0.9, stuff: 'stone', dmgType: 'sharp' },
  { key: 'spear', name: '手槍', slot: 'weapon', color: 0xa07848, role: 'melee', damage: 9, range: 2, cooldown: 85, accuracy: 0.82, stuff: 'stone', dmgType: 'sharp' },
  { key: 'smallbow', name: 'ショートボウ', slot: 'weapon', color: 0xb08a5a, role: 'ranged', damage: 6, range: 6, cooldown: 80, accuracy: 0.42 },
  { key: 'twigstaff', name: '枝の杖', slot: 'weapon', color: 0x8a9a5a, role: 'magic', damage: 8, range: 5, cooldown: 110, accuracy: 0.55 },
  // 遠距離（弓・弩・杖）は命中が低め。近接は当たりやすいが近づく必要がある
  // 剣・大槌・鎧は材質で強さが変わる（木の剣 → スチールの剣）。数値は既定の材質のとき
  { key: 'sword', name: '剣', slot: 'weapon', color: 0xb8c0cc, role: 'melee', damage: 16, range: 1.5, cooldown: 70, accuracy: 0.87, stuff: 'iron', dmgType: 'sharp' },
  { key: 'hammer', name: '大槌', slot: 'weapon', color: 0x8a8a92, role: 'melee', damage: 17, range: 1.5, cooldown: 110, accuracy: 0.75, stuff: 'stone', dmgType: 'blunt' },
  { key: 'shortbow', name: '狩猟弓', slot: 'weapon', color: 0x9a6a3a, role: 'ranged', damage: 8, range: 7, cooldown: 90, accuracy: 0.47 },
  { key: 'longbow', name: 'ふわ毛の長弓', slot: 'weapon', color: 0xc9a46a, role: 'ranged', damage: 11, range: 9, cooldown: 110, accuracy: 0.5 },
  { key: 'staff', name: '魔法の杖', slot: 'weapon', color: 0x9b6cf0, role: 'magic', damage: 13, range: 6, cooldown: 120, accuracy: 0.6, stuff: 'wood' },
  { key: 'crossbow', name: 'スチールの弩', slot: 'weapon', color: 0x7a7f8a, role: 'ranged', damage: 17, range: 8, cooldown: 130, accuracy: 0.55 },
  { key: 'coat', name: '胴着', slot: 'armor', color: 0xf0ece0, armor: 0.15, stuff: 'wool' },
  { key: 'plate', name: '鎧', slot: 'armor', color: 0x9aa0ac, armor: 0.42, moveMult: 0.85, stuff: 'iron' },
  // レザーアーマー: 革50で裁縫台。鎧より守りは低いが軽い
  { key: 'leatherarmor', name: 'レザーアーマー', slot: 'armor', color: 0xa8683a, armor: 0.28, moveMult: 0.95, stuff: 'tanned' },
  { key: 'charm', name: '守りのお守り', slot: 'accessory', color: 0xff9ad0, evasion: 0.12 },
  { key: 'feather', name: '疾風の羽', slot: 'accessory', color: 0x9fe0ff, moveMult: 1.15 },
  { key: 'ring', name: '魔力の指輪', slot: 'accessory', color: 0xb48cff, magicMult: 1.3 },
  ...APPAREL,
];

export const GEAR_BY_KEY = Object.fromEntries(GEAR.map((g) => [g.key, g])) as Record<string, GearDef>;

/** 素手 */
export const FISTS: GearDef = { key: 'fists', name: '素手', slot: 'weapon', color: 0, role: 'melee', damage: 5, range: 1.5, cooldown: 70, accuracy: 0.8, dmgType: 'blunt' };

/** 「キー:材質」（sword:wood）の書き方の装備 → { def, q: 0, stuff } */
export function gearFromKey(key: string): { def: string; q: number; stuff?: string } {
  const [def, stuff] = key.split(':');
  return stuff ? { def, q: 0, stuff } : { def, q: 0 };
}

/** 装備の材質（省略は既定の材質） */
export function gearStuff(g: { def: string; stuff?: string }): string | undefined {
  return GEAR_BY_KEY[g.def]?.stuff ? g.stuff ?? GEAR_BY_KEY[g.def].stuff : undefined;
}
const gearCache = new Map<string, GearDef>();
/**
 * 材質を反映した装備の性能（名前も「鉄の剣」）。品質は含まない。
 * 近接の威力 × 斬突/打の係数・間隔 × 攻撃間隔の係数、魔法の威力 × 魔法の係数、守り × 守りの係数、耐寒耐暑（プラスの値）× 係数、鎧の動きにくさ × 重さ
 */
export function gearOf(g: { def: string; stuff?: string }): GearDef {
  const d = GEAR_BY_KEY[g.def];
  if (!d?.stuff) return d;
  const s = g.stuff ?? d.stuff;
  const key = `${d.key}@${s}`;
  let out = gearCache.get(key);
  if (!out) {
    const r = (p: Parameters<typeof stuffRatio>[0]) => stuffRatio(p, s, d.stuff);
    out = { ...d, name: stuffName(d.name, s) };
    if (d.damage !== undefined) out.damage = Math.round(d.damage * (d.role === 'magic' ? r('magic') : d.role === 'melee' ? r(d.dmgType === 'blunt' ? 'blunt' : 'sharp') : 1) * 10) / 10;
    if (d.cooldown !== undefined && d.role === 'melee') out.cooldown = Math.round(d.cooldown * r('cooldown'));
    // 守り（ダメージを減らす割合）: スチール以下は比例、上回る素材は 1−(1−守り)^係数 で1に近づくだけ（アダマンの鎧で0.74）
    if (d.armor !== undefined) {
      const k = r('armor');
      out.armor = Math.round((k <= 1 ? d.armor * k : 1 - (1 - d.armor) ** k) * 100) / 100;
    }
    // 鎧の動きにくさ（1 − 移動倍率）は素材の重さに比例（ミスリルは軽く、アダマンは重い）
    if (d.moveMult !== undefined && d.moveMult < 1) out.moveMult = Math.round(Math.max(0.5, 1 - (1 - d.moveMult) * r('weight')) * 100) / 100;
    if (d.cold && d.cold > 0) out.cold = Math.round(d.cold * r('cold') * 10) / 10;
    if (d.heat && d.heat > 0) out.heat = Math.round(d.heat * r('heat') * 10) / 10;
    gearCache.set(key, out);
  }
  return out;
}

export const ROLE_NAME: Record<Role, string> = { melee: '近接', ranged: '遠距離', magic: '魔法' };
export const SLOT_NAME: Record<Slot, string> = { weapon: '武器', armor: '防具', head: '頭', top: '上', bottom: '下', under: '下着', accessory: '装飾品' };

/** 装備するとふさがる枠 */
export function slotsOf(d: GearDef): Slot[] {
  return d.covers ? [d.slot, ...d.covers] : [d.slot];
}

/** この性別で着られるか（無性はどれでも） */
export function canWear(d: GearDef, gender: string): boolean {
  return !d.sex || gender === 'none' || d.sex === gender;
}
