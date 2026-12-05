import { pawnSvg, PAWN_H, PAWN_W, type PawnArt, type PawnOpt } from '../view/art/pawn';
import { OUTFITS } from '../view/art/textures';
import { BANGS_BY_KEY, BUILD_NAME, EAR_SHAPES, EYES_BY_KEY, HAIR_BY_KEY, HEIGHT_NAME, type PawnLook } from '../data/looks';
import type { Colonist } from '../sim/types';

const cache = new Map<string, string>();

/** キャラの絵（UI用の画像）。scale は 32×52 に対する倍率 */
export function PawnImg({ art, opt, scale = 2, crop }: { art: PawnArt; opt?: PawnOpt; scale?: number; crop?: 'face' }) {
  const key = JSON.stringify([art, opt]);
  let src = cache.get(key);
  if (!src) {
    src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pawnSvg(art, opt))}`;
    cache.set(key, src);
  }
  if (crop === 'face') {
    // 頭のまわり（耳から肩まで）だけ
    const w = 24 * scale, h = 26 * scale;
    return (
      <span class="pawn-face" style={{ width: `${w}px`, height: `${h}px` }}>
        <img src={src} width={PAWN_W * scale} height={PAWN_H * scale} style={{ marginLeft: `${-4 * scale}px`, marginTop: `${-1 * scale}px` }} alt="" />
      </span>
    );
  }
  return <img class="pawn-img" src={src} width={PAWN_W * scale} height={PAWN_H * scale} alt="" />;
}

/** 住人の服の色（マップと同じ: IDから決まる） */
export function colonistArt(c: Colonist): PawnArt {
  return { look: c.look, species: c.species, outfit: OUTFITS[(Math.imul(c.id, 2654435761) >>> 0) % OUTFITS.length] };
}

/** 見た目の説明（例: ポニーテール・ぱっつん・たれ目・大きな猫耳・ほっそり） */
export function lookLabel(l: PawnLook): string {
  const parts = [HAIR_BY_KEY[l.hair]?.name, `前髪${BANGS_BY_KEY[l.bangs]?.name ?? ''}`, EYES_BY_KEY[l.eyes]?.name, EAR_SHAPES[l.ear]?.name];
  if (l.earSize !== 1) parts.push(l.earSize > 1 ? '耳大きめ' : '耳小さめ');
  if (l.height) parts.push(`背${HEIGHT_NAME[l.height + 1]}`);
  if (l.build) parts.push(BUILD_NAME[l.build + 1]);
  if (l.ahoge) parts.push('アホ毛');
  return parts.filter(Boolean).join('・');
}
