/**
 * 装備（武器・防具・装飾品）。アイテムとしても ITEMS に登録される。
 * role: 近接 melee / 遠距離 ranged / 魔法 magic（武器のみ）
 */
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
}

export const GEAR: GearDef[] = [
  // 弱い武器（初期の盗賊・はぐれ魔術師が持つ。手軽に作れる）
  { key: 'club', name: 'こんぼう', slot: 'weapon', color: 0x8a5a32, role: 'melee', damage: 8, range: 1.5, cooldown: 75, accuracy: 0.85 },
  { key: 'knife', name: 'ナイフ', slot: 'weapon', color: 0xc8ccd0, role: 'melee', damage: 6, range: 1.5, cooldown: 45, accuracy: 0.9 },
  { key: 'spear', name: '手槍', slot: 'weapon', color: 0xa07848, role: 'melee', damage: 9, range: 2, cooldown: 85, accuracy: 0.82 },
  { key: 'smallbow', name: 'ショートボウ', slot: 'weapon', color: 0xb08a5a, role: 'ranged', damage: 6, range: 6, cooldown: 80, accuracy: 0.42 },
  { key: 'twigstaff', name: '枝の杖', slot: 'weapon', color: 0x8a9a5a, role: 'magic', damage: 8, range: 5, cooldown: 110, accuracy: 0.55 },
  // 遠距離（弓・弩・杖）は命中が低め。近接は当たりやすいが近づく必要がある
  { key: 'woodsword', name: '木の剣', slot: 'weapon', color: 0xb08850, role: 'melee', damage: 10, range: 1.5, cooldown: 70, accuracy: 0.85 },
  { key: 'stonehammer', name: '石の大槌', slot: 'weapon', color: 0x8a8a92, role: 'melee', damage: 17, range: 1.5, cooldown: 110, accuracy: 0.75 },
  { key: 'shortbow', name: '狩猟弓', slot: 'weapon', color: 0x9a6a3a, role: 'ranged', damage: 8, range: 7, cooldown: 90, accuracy: 0.47 },
  { key: 'longbow', name: 'ふわ毛の長弓', slot: 'weapon', color: 0xc9a46a, role: 'ranged', damage: 11, range: 9, cooldown: 110, accuracy: 0.5 },
  { key: 'staff', name: '魔晶の杖', slot: 'weapon', color: 0x9b6cf0, role: 'magic', damage: 13, range: 6, cooldown: 120, accuracy: 0.6 },
  { key: 'ironsword', name: '鉄の剣', slot: 'weapon', color: 0xb8c0cc, role: 'melee', damage: 15, range: 1.5, cooldown: 70, accuracy: 0.88 },
  { key: 'crossbow', name: '鉄の弩', slot: 'weapon', color: 0x7a7f8a, role: 'ranged', damage: 17, range: 8, cooldown: 130, accuracy: 0.55 },
  { key: 'woolcoat', name: 'ふわ毛の胴着', slot: 'armor', color: 0xf0ece0, armor: 0.15 },
  { key: 'woodarmor', name: '木の鎧', slot: 'armor', color: 0x9a6a3a, armor: 0.28, moveMult: 0.9 },
  { key: 'ironarmor', name: '鉄の鎧', slot: 'armor', color: 0x9aa0ac, armor: 0.42, moveMult: 0.85 },
  { key: 'charm', name: '守りのお守り', slot: 'accessory', color: 0xff9ad0, evasion: 0.12 },
  { key: 'feather', name: '疾風の羽', slot: 'accessory', color: 0x9fe0ff, moveMult: 1.15 },
  { key: 'ring', name: '魔力の指輪', slot: 'accessory', color: 0xb48cff, magicMult: 1.3 },
  ...APPAREL,
];

export const GEAR_BY_KEY = Object.fromEntries(GEAR.map((g) => [g.key, g])) as Record<string, GearDef>;

/** 素手 */
export const FISTS: GearDef = { key: 'fists', name: '素手', slot: 'weapon', color: 0, role: 'melee', damage: 5, range: 1.5, cooldown: 70, accuracy: 0.8 };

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
