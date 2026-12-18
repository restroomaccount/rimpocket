/** UI 用のアイコン（SVG を data URL にしたもの）。描画用テクスチャと同じ絵を使う */
import { ANIMAL_ART, BUILD, ITEM_ART, cropSvg, packSvg, svg, treeSvg } from './svg';
import { itemStuff, unpackDef } from '../../data/items';
import { THING_BY_KEY } from '../../data/things';
import { GEAR_BY_KEY } from '../../data/gear';
import { recolorSvg, splitStuffKey } from './stuffArt';

const svgInner = (src: string) => src.slice(src.indexOf('>') + 1, src.lastIndexOf('</svg>'));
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
    case 'manastove':
    case 'manacraft':
    case 'manaresearch':
    case 'manasew': return `${def}_off_lit`;
    case 'trough': return 'trough_3';
    case 'conduit': return 'conduit';
    case 'spiketrap': return 'spiketrap_ready';
    case 'grave': return 'grave_full';
    case 'wall': return 'wall_1';
    case 'floor': return 'woodfloor';
    case 'sculpt_small':
    case 'sculpt_large':
    case 'sculpt_grand': return `${def}_wood`;
    default: return BUILD[`${def}_on`] ? `${def}_on` : def;
  }
}

/**
 * 材質を考えた絵のキー（BUILD のキー）。壁・床・彫刻は材質ごとの絵、
 * ほかは既定の材質の絵を塗り分ける（`キー@既定>材質`）
 */
export function stuffArtKey(def: string, key: string, stuff: string | undefined): string {
  const d = THING_BY_KEY[def];
  const s = stuff ?? d?.stuff;
  if (!d?.stuff || !s) return key;
  if (def === 'wall' || def === 'floor') {
    if (s === 'wood') return def === 'floor' ? 'woodfloor' : key;
    const stoneKey = def === 'wall' ? key.replace(/^wall/, 'stonewall') : 'stonefloor';
    return s === 'stone' ? stoneKey : `${stoneKey}@stone>${s}`;
  }
  if (def.startsWith('sculpt_')) return `${def}_${s}`;
  return s === d.stuff ? key : `${key}@${d.stuff}>${s}`;
}
/** BUILD の絵（材質の塗り分けキーにも対応） */
export function buildSvg(key: string): string | undefined {
  const sp = splitStuffKey(key);
  if (!sp) return BUILD[key];
  const base = BUILD[sp.base];
  return base && recolorSvg(base, sp.from, sp.to);
}

/** アイテムのアイコン（梱包した家具は木箱つき。stuff: 材質） */
export function itemIcon(def: string, stuff?: string): string {
  const packed = unpackDef(def);
  const st = stuff ?? itemStuff({ def });
  return url(`i:${def}@${st ?? ''}`, () => (packed ? packSvg(buildSvg(stuffArtKey(packed, buildArtKey(packed), st)) ?? '') : gearSvg(def, st) ?? ITEM_ART[def]));
}

/** 材質ごとの装備の絵があるもの（木の剣・木の鎧） */
const GEAR_STUFF_ART: Record<string, string> = { 'sword@wood': 'sword_wood', 'plate@wood': 'plate_wood' };
/**
 * 材質つきの装備の絵。硬い素材の装備は既定の材質の絵を塗り分ける（布の装備は服の色のまま）。
 * 材質のない装備・既定の材質なら undefined（ふつうの絵を使う）
 */
export function gearSvg(def: string, stuff: string | undefined): string | undefined {
  const g = GEAR_BY_KEY[def];
  if (!g?.stuff || !stuff || stuff === g.stuff) return undefined;
  const own = GEAR_STUFF_ART[`${def}@${stuff}`];
  if (own) return ITEM_ART[own];
  if (g.stuff === 'wool' || g.stuff === 'cotton') return undefined;
  // 木の絵を元にすると木目の色しか変わらないので、木以外は鉄（または既定）の絵を元にする
  const base = ITEM_ART[def];
  return base && recolorSvg(base, g.stuff, stuff);
}

export function buildIcon(def: string, stuff?: string): string {
  return url(`b:${def}@${stuff ?? ''}`, () => buildSvg(stuffArtKey(def, buildArtKey(def), stuff)));
}

const cross = svg(32, 32, '<path d="M9 9 L23 23 M23 9 L9 23" stroke="#b84a3a" stroke-width="4" stroke-linecap="round"/>');
const homeIcon = (clear: boolean) => svg(32, 32, `<rect x="3" y="3" width="26" height="26" rx="3" fill="#3f7fe0" fill-opacity="0.35" stroke="#3f7fe0" stroke-width="2"/><path d="M8 16 L16 9 L24 16 V24 H8 Z" fill="#f4efe4" stroke="#5a4a3a" stroke-width="1.5" stroke-linejoin="round"/><rect x="14" y="18" width="4" height="6" fill="#a0703c"/>${clear ? '<path d="M7 7 L25 25" stroke="#b84a3a" stroke-width="3.5" stroke-linecap="round"/>' : ''}`);
/** 屋根ゾーン（濃い黄）・屋根取り外しゾーン（濃いオレンジ）。clear: 削除（赤い斜線） */
const roofIcon = (color: string, remove: boolean, clear: boolean) => svg(32, 32, `<rect x="3" y="3" width="26" height="26" rx="3" fill="${color}" fill-opacity="0.35" stroke="${color}" stroke-width="2"/><path d="M5 17 L16 8 L27 17" fill="none" stroke="#6a3c22" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M9 15 V25 H23 V15" fill="#f4efe4" stroke="#5a4a3a" stroke-width="1.2"/>${remove ? '<path d="M16 3 V10 M13 6.5 L16 3 L19 6.5" stroke="#5a3a20" stroke-width="2" fill="none" stroke-linecap="round"/>' : ''}${clear ? '<path d="M7 7 L25 25" stroke="#b84a3a" stroke-width="3.5" stroke-linecap="round"/>' : ''}`);
export const ROOF_AREA_COLOR = { build: '#c8a000', remove: '#d0601a' };
const crate = svg(32, 32, '<rect x="3" y="3" width="26" height="26" rx="3" fill="#ffe9a8" stroke="#c9a040" stroke-width="2" stroke-dasharray="4 3"/><rect x="9" y="11" width="14" height="12" rx="1.5" fill="#b98b56" stroke="#7a5530"/><path d="M9 15 H23" stroke="#7a5530"/>');

/** 建築タブの指定・ゾーンなどのアイコン */
export function miscIcon(key: string): string {
  return url(`m:${key}`, () => {
    switch (key) {
      case 'cut': return treeSvg('round', 0);
      case 'mine': return ITEM_ART.stone;
      case 'deconstruct': return ITEM_ART.hammer;
      case 'uninstall': return packSvg(BUILD.chair);
      case 'deconduit': return svg(32, 32, svgInner(BUILD.conduit_6) + '<g transform="translate(10 8) scale(0.65)">' + svgInner(ITEM_ART.hammer) + '</g>');
      case 'unfloor': return svg(32, 32, svgInner(BUILD.woodfloor) + '<path d="M4 28 L20 12 L28 4" stroke="#5a3a20" stroke-width="3" stroke-linecap="round"/><path d="M22 6 l6 -2 l-2 6" fill="#8a8f9a" stroke="#4a4e58" stroke-width="1"/>');
      case 'cancel':
      case 'clear': return cross;
      case 'stockpile': return crate;
      case 'farm': return cropSvg('wheat', 3);
      case 'pasture': return ANIMAL_ART.cloudsheep;
      case 'home': return homeIcon(false);
      case 'homeClear': return homeIcon(true);
      case 'roof': return roofIcon(ROOF_AREA_COLOR.build, false, false);
      case 'roofClear': return roofIcon(ROOF_AREA_COLOR.build, false, true);
      case 'unroof': return roofIcon(ROOF_AREA_COLOR.remove, true, false);
      case 'unroofClear': return roofIcon(ROOF_AREA_COLOR.remove, true, true);
      default: return BUILD[key];
    }
  });
}
