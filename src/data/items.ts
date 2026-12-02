/** アイテム（資源）定義。データ追加で増やせる */
export interface ItemDef {
  key: string;
  name: string;
  color: number; // プレースホルダー色
  stackMax: number;
  nutrition?: number; // 食べ物なら1個あたりの満腹度回復
  eatThought?: string;
}

export const ITEMS: ItemDef[] = [
  { key: 'wood', name: '木材', color: 0xa0703c, stackMax: 75 },
  { key: 'stone', name: '石材', color: 0xa9a9b0, stackMax: 75 },
  { key: 'berry', name: 'ベリー', color: 0xc8304a, stackMax: 75, nutrition: 0.1, eatThought: 'ateBerry' },
];

export const ITEM_BY_KEY = Object.fromEntries(ITEMS.map((i) => [i.key, i])) as Record<string, ItemDef>;
