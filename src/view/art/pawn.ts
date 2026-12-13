/**
 * けもみみの人型キャラ（住人・行商人・人型の敵）の絵。描くのは新しい絵 `pawn2`（`src/view/art/pawn2/`）。
 * キャンバスは 40×56（足の裏 y≈53.5、横の中心 x=20）。ここは呼び出し口と、マップに置くための寸法。
 */
import type { PawnLook } from '../../data/looks';
import { svg } from './svg';
import { pawn2Svg } from './pawn2';

export const PAWN_W = 40;
export const PAWN_H = 56;
/** 足の裏の y（キャンバス） */
export const PAWN_FOOT = 53.5;
/** 頭のてっぺん（髪）の y（キャンバス） */
export const PAWN_HEAD_TOP = 16.0;
/** 体の真ん中の y（キャンバス。横になったときに回す中心） */
export const PAWN_MID = 40.4;
/** マップでの大きさ: 体の座標の 32 がマス何個ぶんか（localStorage のキー） */
export const PAWN_SCALE_KEY = 'rimpocket.pawnScale';
/** 体の座標の 32 を基準の幅とする */
export const PAWN_UNIT_W = 32;

export interface PawnArt {
  look: PawnLook;
  species: string;
  /** 着ている服のキー（`src/data/apparel.ts`。防具は「キー:材質」）。省略時は look.outfit のふだん着 */
  wear?: string[];
}

export interface PawnOpt {
  dir?: 'front' | 'back' | 'side';
  sleep?: boolean;
  /** 頭巾の色（耳と髪を覆う。まだ描かない） */
  hood?: string;
  /** 覆面の色（まだ描かない） */
  mask?: string;
  /** 背負い袋の色（まだ描かない） */
  pack?: string;
  /** 温泉につかった姿 */
  bath?: boolean;
  /** 素体（何も身につけていない基本の体。確認用） */
  nude?: boolean;
}

/** ふだん着（look.outfit）→ 服のキー（行商人など。仮） */
const OUTFIT_WEAR: Record<string, string[]> = {
  gothic: ['gothicdress'],
  lolita: ['blouse', 'jumperskirt'],
  witch: ['witchdress'],
  vest: ['dressshirt', 'shorts'],
  coat: ['duffle', 'pants'],
};
export const outfitWear = (style: string): string[] => OUTFIT_WEAR[style] ?? OUTFIT_WEAR.gothic;

/** 人型キャラの絵（新しい絵 pawn2）。温泉は肩から上だけ湯から出す */
export function pawnSvg(a: PawnArt, o: PawnOpt = {}): string {
  const wear = a.wear ?? outfitWear(a.look.outfit);
  if (o.bath) {
    const inner = pawn2Svg({ look: a.look, species: a.species }, { nude: true, sleep: true }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    const water = '<path d="M6 33.8 q3.5 -1.6 7 0 t7 0 t7 0 t7 0 q2.4 2.8 -2.2 4.8 h-23.6 q-4.6 -2 -2.2 -4.8 Z" fill="#7ccbdb" opacity="0.95"/>'
      + '<path d="M10 34.4 q2.8 -1.2 5.6 0 M24 34.4 q2.8 -1.2 5.6 0" stroke="#c8f0f8" stroke-width="0.9" fill="none" opacity="0.9"/>';
    return svg(PAWN_W, PAWN_H, `<g transform="translate(0 16)"><clipPath id="bathClip"><rect x="-10" y="-20" width="60" height="54.6"/></clipPath><g clip-path="url(#bathClip)">${inner}</g>${water}</g>`);
  }
  return pawn2Svg({ look: a.look, species: a.species, wear }, { dir: o.dir, sleep: o.sleep, nude: o.nude });
}
