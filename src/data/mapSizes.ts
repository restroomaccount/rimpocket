/** マップの広さ（新規ゲームで選ぶ）。広いほど野生の動物・木も多く、端からの襲撃者や旅人が来るまでの道のりも長い */
export interface MapSizeDef {
  key: string;
  name: string;
  /** 1辺のマス数（正方形） */
  size: number;
  note?: string;
}

export const MAP_SIZES: MapSizeDef[] = [
  { key: 'tiny', name: '極小', size: 125 },
  { key: 'small', name: '小', size: 200 },
  { key: 'normal', name: '標準', size: 250 },
  { key: 'large', name: '大', size: 325, note: '古い端末では少し重くなることがあります' },
  { key: 'huge', name: '極大', size: 400, note: '古い端末では重くなることがあります' },
];
export const DEFAULT_MAP_SIZE = 'normal';
export const MAP_SIZE_BY_KEY: Record<string, MapSizeDef> = Object.fromEntries(MAP_SIZES.map((m) => [m.key, m]));
