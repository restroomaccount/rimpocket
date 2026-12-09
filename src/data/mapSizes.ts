/** マップの広さ（新規ゲームで選ぶ）。広いほど野生の動物・木も多く、端からの襲撃者や旅人が来るまでの道のりも長い */
export interface MapSizeDef {
  key: string;
  name: string;
  /** 1辺のマス数（正方形） */
  size: number;
  /** 野生の動物の密度の倍率（100×100 の密度に対して。広いほど薄く） */
  wild: number;
  note?: string;
}

export const MAP_SIZES: MapSizeDef[] = [
  { key: 'tiny', name: '極小', size: 125, wild: 0.5 },
  { key: 'small', name: '小', size: 200, wild: 0.43 },
  { key: 'normal', name: '標準', size: 250, wild: 0.39 },
  { key: 'large', name: '大', size: 325, wild: 0.32, note: '古い端末では少し重くなることがあります' },
  { key: 'huge', name: '極大', size: 400, wild: 0.25, note: '古い端末では重くなることがあります' },
];
export const DEFAULT_MAP_SIZE = 'normal';
export const MAP_SIZE_BY_KEY: Record<string, MapSizeDef> = Object.fromEntries(MAP_SIZES.map((m) => [m.key, m]));

/**
 * 野生の動物の数の倍率（面積比 × 密度）。表にない広さ（100×100 の古いセーブ・テスト）は面積比そのまま。
 * 極小で約0.8倍・標準で約2.4倍・極大で4倍（100×100 の数に対して）
 */
export function wildScaleFor(width: number, height: number): number {
  const area = (width * height) / 10000;
  const def = MAP_SIZES.find((m) => m.size === width && m.size === height);
  return area * (def?.wild ?? 1);
}
