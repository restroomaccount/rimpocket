/** UI 用のアイコン（SVG を data URL にしたもの）。描画用テクスチャと同じ絵を使う */
import { ANIMAL_ART, BUILD, ITEM_ART, cropSvg, packSvg, svg, treeSvg } from './svg';
import { unpackDef } from '../../data/items';

const cache = new Map<string, string>();
const url = (key: string, make: () => string | undefined): string => {
  let u = cache.get(key);
  if (u === undefined) {
    const s = make();
    u = s ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}` : '';
    cache.set(key, u);
  }
  return u;
};

/** 設置物のふだんの見た目（BUILD のキー） */
export function buildArtKey(def: string): string {
  switch (def) {
    case 'table2x2': return 'table_2x2';
    case 'table2x3': return 'table_2x3';
    case 'table3x3': return 'table_3x3';
    case 'stove':
    case 'craftbench': return `${def}_off`;
    case 'trough': return 'trough_3';
    case 'spiketrap': return 'spiketrap_ready';
    case 'grave': return 'grave_full';
    default: return BUILD[`${def}_on`] ? `${def}_on` : def;
  }
}

/** アイテムのアイコン（梱包した家具は木箱つき） */
export function itemIcon(def: string): string {
  const packed = unpackDef(def);
  return url(`i:${def}`, () => (packed ? packSvg(BUILD[buildArtKey(packed)]) : ITEM_ART[def]));
}

export function buildIcon(def: string): string {
  return url(`b:${def}`, () => BUILD[buildArtKey(def)]);
}

const cross = svg(32, 32, '<path d="M9 9 L23 23 M23 9 L9 23" stroke="#b84a3a" stroke-width="4" stroke-linecap="round"/>');
const crate = svg(32, 32, '<rect x="3" y="3" width="26" height="26" rx="3" fill="#ffe9a8" stroke="#c9a040" stroke-width="2" stroke-dasharray="4 3"/><rect x="9" y="11" width="14" height="12" rx="1.5" fill="#b98b56" stroke="#7a5530"/><path d="M9 15 H23" stroke="#7a5530"/>');

/** 建築タブの指定・ゾーンなどのアイコン */
export function miscIcon(key: string): string {
  return url(`m:${key}`, () => {
    switch (key) {
      case 'cut': return treeSvg('round', 0);
      case 'mine': return ITEM_ART.stone;
      case 'deconstruct': return ITEM_ART.stonehammer;
      case 'uninstall': return packSvg(BUILD.chair);
      case 'cancel':
      case 'clear': return cross;
      case 'stockpile': return crate;
      case 'farm': return cropSvg('wheat', 3);
      case 'pasture': return ANIMAL_ART.cloudsheep;
      default: return BUILD[key];
    }
  });
}
