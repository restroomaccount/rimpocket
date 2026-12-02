/**
 * テンプレート配置。文字で間取りを書く:
 *  # 壁 / D 扉 / B ベッド / . 床 / S 備蓄所 / 空白 何もしない
 * '.' 以外の建物マスにも床を敷く（floorUnder）。
 */
export interface TemplateDef {
  key: string;
  name: string;
  rows: string[];
  floorUnder?: boolean;
}

export const TEMPLATES: TemplateDef[] = [
  { key: 'bedroom', name: '小さな寝室', floorUnder: true, rows: ['#####', '#B.B#', '#...#', '##D##'] },
  { key: 'bedroom3', name: '3人部屋', floorUnder: true, rows: ['#######', '#B.B.B#', '#.....#', '###D###'] },
  { key: 'storage', name: '備蓄所 4×4', rows: ['SSSS', 'SSSS', 'SSSS', 'SSSS'] },
];

export const TEMPLATE_BY_KEY = Object.fromEntries(TEMPLATES.map((t) => [t.key, t])) as Record<string, TemplateDef>;
