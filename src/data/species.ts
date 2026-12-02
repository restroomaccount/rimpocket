/** 種族定義（データ追加で種族を増やせる） */
export interface SpeciesDef {
  key: string;
  name: string;
  color: number; // プレースホルダーの体色
  earColor: number;
  moveSpeed: number; // 1 = 基準
}

export const SPECIES: SpeciesDef[] = [
  { key: 'neko', name: '猫耳族', color: 0xf2c29b, earColor: 0x8a5a3a, moveSpeed: 1.05 },
  { key: 'kitsune', name: '狐耳族', color: 0xf5d0a8, earColor: 0xd9822b, moveSpeed: 1.0 },
  { key: 'usagi', name: '兎耳族', color: 0xf7dcc7, earColor: 0xf0f0f0, moveSpeed: 1.1 },
  { key: 'inu', name: '犬耳族', color: 0xeec39a, earColor: 0x5c4630, moveSpeed: 1.0 },
];

export const SPECIES_BY_KEY = Object.fromEntries(SPECIES.map((s) => [s.key, s])) as Record<string, SpeciesDef>;

export const GIVEN_NAMES = ['ミケ', 'コン', 'ユキ', 'ポチ', 'リン', 'ハル', 'モモ', 'ソラ', 'ナギ', 'クル', 'フウ', 'ルナ'];
