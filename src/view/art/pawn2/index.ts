/**
 * 新しい人型の絵（見た目の作り直し・races-plan 手順2「全体を作り直す」）。基準絵 `proto/foxBase5.ts` の描き方をゲームの見た目の値で描けるようにしたもの。
 * まだゲームからは呼ばない（全部の部品がそろったら pawn.ts から切り替える）。見本は `npx vite-node scripts/pawn2-catalog.ts <出力.html>`。
 *
 * いまできていること（区切り1: 素体・女性）
 * - 色: 肌・毛色・目の色を `PawnLook` から作る（影・線・光の色は基本色から自動で）
 * - 体: 背丈（-1/0/1）で縦、体つき（-1/0/1）で横の大きさを変える。頭は体の上に置く
 * - 向き: 正面・横（右向き）・後ろ
 * - 仮: 頭は基準絵の狐の頭（ロングヘア・狐耳・狐の尻尾）を毛色だけ変えて使う。服は描かない（素体）
 *
 * 描き方は基準絵と同じ:
 * 1. 外側の輪郭: すべての部品の形を濃い色の太い線で塗った「影絵」を一番下に敷く
 * 2. 部品ごとに 基本色 → 影1 → 影2 → ハイライト（部品の形で切り抜く）→ 細い内側の線
 */
import type { PawnLook } from '../../../data/looks';
import { hex, mix, svg } from '../svg';
import { L_FRONT, L_BACK, L_FRONT_EDGE, L_FRONT_SEAM, L_FRONT_CAST, L_BACK_LINES, LS_CROWN, LS_CROWN_LINE, LS_CROWN_LINES, LS_BACK, LS_BACK_LINE, LS_BACK_LINES, LB_FULL, LB_LINES } from './hairLong';
import { BOB } from './hairBob';
import { PONY } from './hairPony';
import { TWIN } from './hairTwin';
import { HIME } from './hairHime';
import { WAVE } from './hairWave';
import { SIDE_TAIL } from './hairSide';
import { BRAIDS } from './hairBraids';
import { BUN } from './hairBun';
import { SHORT } from './hairShort';
import { SPIKY } from './hairSpiky';
import { MBANGS, MALE_BANG_OF } from './hairBangsMale';
import { MESSY } from './hairMessy';
import { WOLF } from './hairWolf';
import { MASH } from './hairMash';
import { CURLY } from './hairCurly';
import { TIED } from './hairTied';
import { BANGS, BANG_FRONT, BANG_SIDE, type BangDef } from './hairBangs';
import { WINGS } from './wings';
import { EARS, TAILS, earSideTf, earSideFarTf, type EarDef } from './earsTails';
import { SPECIES_BY_KEY, type SpeciesArt } from '../../../data/species';
import { GEAR_BY_KEY } from '../../../data/gear';
import { STUFF_BY_KEY } from '../../../data/stuff';
import { PAWN2_WEAR, type Ctx, type Anchor } from './clothes';



export interface Pawn2Opt {
  /** 外側の輪郭の太さ（線の幅。外に見えるのは半分） */
  outline?: number;
  /** 影の段数（0〜2）。比べる用 */
  shade?: number;
  /** 素体（何も身につけていない体。確認用） */
  nude?: boolean;
  /** 向き（横は右向き。左向きはゲーム側で左右反転する） */
  dir?: 'front' | 'back' | 'side';
  /** 寝顔（目を閉じる） */
  sleep?: boolean;
}

const INK = '#22141f';
const INK_N = 0x22141f;
export interface Pal {
  hair: string; hair1: string; hair2: string; hairHi: string; hairLine: string;
  /** 髪の中の細い線（境目・毛の流れ）。黒い線より柔らかい */
  hairSoft: string;
  tipW: string; tipW1: string;
  earIn: string; earIn1: string; earTip: string;
  /** 耳の背の濃い色（狐）・耳の内側の明るい色・内側の毛 */
  earDark: string; earHi: string; furIn: string; furLine: string;
  skin: string; skin1: string; skin2: string; skinLine: string; skinHi: string;
  cloth: string; cloth1: string; cloth2: string; clothHi: string;
  white: string; white1: string;
  accent: string; accent1: string;
  /** 髪飾り（見た目の差し色） */
  ribbon: string; ribbon1: string;
  iris: string; iris1: string; iris2: string; irisHi: string;
  blush: string;
  /** 口の中 */
  mouth: string;
}

/** 見た目の値から色を作る。影は基本色を暖かい暗い色へ、線はさらに暗く、光は白へ寄せる */
export function palette(l: PawnLook): Pal {
  const hc = l.hairColor, sk = l.skin, ec = l.eyeColor;
  return {
    hair: hex(hc), hair1: mix(hc, 0x5a1a20, 0.25), hair2: mix(hc, 0x2a0c18, 0.5), hairHi: mix(hc, 0xffffff, 0.32), hairLine: mix(hc, INK_N, 0.85), hairSoft: mix(hc, 0x2a0c18, 0.62),
    tipW: '#fbf6ee', tipW1: '#d8cfc4',
    earIn: '#fff0dc', earIn1: '#f0c8a0', earTip: l.earTip !== undefined ? hex(l.earTip) : '',
    earDark: mix(hc, 0x1a0c10, 0.72), earHi: '#fff4f4', furIn: '#fbf4e8', furLine: '#cdbba4',
    skin: hex(sk), skin1: mix(sk, 0xd06048, 0.27), skin2: mix(sk, 0xa84038, 0.45), skinLine: mix(sk, 0x6a1830, 0.55), skinHi: mix(sk, 0xffffff, 0.6),
    cloth: '#2a2430', cloth1: '#18141e', cloth2: '#0c0a10', clothHi: '#585068',
    white: '#fbf8f4', white1: '#d6d0d8',
    accent: '#d8283a', accent1: '#8e1424',
    ribbon: hex(l.accent), ribbon1: mix(l.accent, 0x3a1830, 0.55),
    iris: hex(ec), iris1: mix(ec, 0x200808, 0.3), iris2: mix(ec, INK_N, 0.7), irisHi: mix(ec, 0xffffff, 0.5),
    blush: '#ff8a8a',
    mouth: mix(sk, 0x902038, 0.6),
  };
}

/** いま描いている人の色（描く直前に palette で入れる。描画は同期なので 1 つで足りる） */
let PAL: Pal = palette({ fem: true, skin: 0xffe6d6, hair: 'long', bangs: 'straight', ahoge: true, hairColor: 0xee8a2c, ear: 'fox', earSize: 1, eyes: 'jito', eyeColor: 0xf0a020, height: 0, build: 0, accent: 0xd8283a, mouth: 'smile', outfit: 'gothic' });

/** 左右反転（キャンバスの中心 x=20） */
const MIR = 'matrix(-1 0 0 1 40 0)';
const both = (s: string) => `${s}<g transform="${MIR}">${s}</g>`;

export interface Part {
  id: string;
  d: string;
  fill: string;
  /** 影絵（外側の輪郭）に入れるか */
  sil?: boolean;
  /** 部品の形で切り抜いて重ねる塗り（影・ハイライト）。[段, d, 色]。段 1/2 は影、0 はハイライト */
  layers?: [number, string, string][];
  /** この形の中だけ描く（頭・体の座標。tf の外にかける） */
  cut?: string;
  /** cut の境目に、形の中だけ引く線（帽子の穴の縁） */
  cutEdge?: string;
  /** 内側の線の色（省略で INK） */
  line?: string;
  lw?: number;
  /** 左右対称に2つ描く */
  pair?: boolean;
  /** 部品の形で切り抜いた上乗せ（線の描き込みなど） */
  extra?: string;
  /** 部品だけにかける変形（形・切り抜き・影絵とも同じ座標で動く） */
  tf?: string;
  /** 付け根に向かって透明にする（[不透明の点 x, y, 透明の点 x, y]。部品の座標） */
  fade?: [number, number, number, number];
  /** 内側の線を引く形（省略で d）。閉じない線で、つなぎ目に線を出さないときに使う */
  stroke?: string;
  /** 頭（h）か体（b）か。頭と体は別の倍率で置く */
  g?: 'h' | 'b';
  /** 暗くする（横向きの奥の脚の服など。0〜1） */
  dim?: number;
  /** 切り抜かずに一番上に重ねる絵（リボンなど部品の外にはみ出すもの） */
  raw?: string;
}

/**
 * 頭と体は描いた座標から別々の倍率で置く（頭身を調整しやすいように）。
 * 頭: 描いた座標の あご y=28.6 → 首の付け根の上、倍率 KH。体: 足の裏 y=53.8 → 53.5、倍率 KB（背丈・体つきで変える。setGeo）。
 */
const KH = 0.74;
const KB = 0.86;
/** 体の描いた座標の首の付け根（ここがあごの下に来る） */
const NECK_BASE = 29.5;
let GT = { h: '', b: '' };
let GK = { h: KH, b: KB };
/** 体つき（-1 ほっそり・0 ふつう・1 しっかり）。胴・胸・お尻・太ももの形を描き分ける */
let BUILD = 0;
/** 男性の素体（区切り6）。肩幅が広く、くびれとお尻は控えめ、胸は平ら、太ももは離れる */
let MALE = false;
/** 男女で形を選ぶ */
const mf = (fem: string, male: string) => (MALE ? male : fem);
/** 背丈で縦の倍率を変え、頭は首の付け根の上に置く。体つきは形の描き分けに加えて横幅を少しだけ変える */
/** 種族ごとの絵の違い（体格・顔の小物・毛） */
let SPA: SpeciesArt = {};
function setGeo(l: PawnLook) {
  BUILD = l.build;
  MALE = !l.fem;
  // 男性は少しだけ背が高い。種族の体格（背・横幅・頭の大きさ）
  const ky = KB * (1 + 0.045 * l.height + (MALE ? 0.025 : 0)) * (SPA.height ?? 1);
  const kx = KB * (1 + 0.02 * l.build) * (SPA.width ?? 1);
  const kh = KH * (SPA.head ?? 1);
  const chin = 53.5 - (53.8 - NECK_BASE) * ky;
  GT = {
    h: `translate(20 ${chin.toFixed(2)}) scale(${kh}) translate(-20 -28.6)`,
    b: `translate(20 53.5) scale(${kx.toFixed(4)} ${ky.toFixed(4)}) translate(-20 -53.8)`,
  };
  GK = { h: kh, b: Math.sqrt(kx * ky) };
}

// ---------------------------------------------------------------------
// 体つきの描き分けの道具
// ---------------------------------------------------------------------

const NUM = /-?\d+(?:\.\d+)?/g;
const fx = (v: number) => (+v.toFixed(2)).toString();
/** 同じ組み立ての2つの形の間をとる（数の順番が同じであること） */
function lerpPath(a: string, b: string, t: number): string {
  if (t === 0) return a;
  const bn = b.match(NUM)!.map(Number);
  let i = 0;
  const out = a.replace(NUM, (m) => fx(+m + (bn[i++] - +m) * t));
  if (i !== bn.length) throw new Error('lerpPath: 形の組み立てが違う');
  return out;
}
/** ほっそり・ふつう・しっかりの3つの形から、今の体つきの形を作る */
function byBuild(slim: string, norm: string, full: string): string {
  return BUILD < 0 ? lerpPath(norm, slim, -BUILD) : lerpPath(norm, full, BUILD);
}
/** 形の点を (cx, cy) を中心に sx, sy 倍し、(dx, dy) ずらす（絶対座標の M/L/Q/C/Z だけの形） */
function xform(d: string, cx: number, cy: number, sx: number, sy = sx, dx = 0, dy = 0): string {
  let i = 0;
  return d.replace(NUM, (m) => (i++ % 2 === 0 ? fx(cx + (+m - cx) * sx + dx) : fx(cy + (+m - cy) * sy + dy)));
}
/** 体つきごとの値（ほっそり・ふつう・しっかり） */
const bv = (slim: number, norm: number, full: number) => (BUILD < 0 ? norm + (slim - norm) * -BUILD : norm + (full - norm) * BUILD);
/** 「M x y C … C …」の線を左右反転して逆向きにたどる（左の体の線から右の線を作る） */
function mirrorRev(d: string): string {
  const n = d.match(NUM)!.map(Number);
  const pts: [number, number][] = [];
  for (let i = 0; i < n.length; i += 2) pts.push([40 - n[i], n[i + 1]]);
  pts.reverse();
  let s = `M${fx(pts[0][0])} ${fx(pts[0][1])}`;
  for (let i = 1; i < pts.length; i += 3) s += ` C${pts.slice(i, i + 3).map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' ')}`;
  return s;
}

// ---------------------------------------------------------------------
// 形（キャンバスの座標）
// ---------------------------------------------------------------------


/**
 * 前髪の毛先（右→左。毛先と、束の間の切れ目を交互に）。参考の絵のように長さのちがう とがった束で、左右非対称。
 * 真ん中の長い束は目と目の間に、外の束はほおの横まで下りる。目にかかる束は まつ毛の上で止める
 */

/**
 * 髪の束の切れ目（参考の絵の V 字の切れ込み）: (x, y) から (x+dx, y+dy) へ細くとがっていく線。根元の太さ w、bend で少し曲げる
 */
function notch(x: number, y: number, dx: number, dy: number, w = 0.6, bend = 0.3): string {
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  const cx = x + dx / 2 + px * bend, cy = y + dy / 2 + py * bend;
  return `M${n2(x + px * w / 2)} ${n2(y + py * w / 2)} Q${n2(cx)} ${n2(cy)} ${n2(x + dx)} ${n2(y + dy)} Q${n2(cx)} ${n2(cy)} ${n2(x - px * w / 2)} ${n2(y - py * w / 2)} Z`;
}
/**
 * 前髪（ぱっつん）: まゆの高さでまっすぐ切りそろえ、両はしは少し下がる。ところどころ細いすき間（額が少しのぞく）。
 * 参考: ミニキャラ髪型表の F07
 */
/** 切れ目・流れの線の一覧（[x, y, dx, dy, w?, bend?]）を線の色の塗りにする */
const notches = (list: number[][]) => `<path d="${list.map(([x, y, dx, dy, w, b]) => notch(x, y, dx, dy, w, b)).join(' ')}" fill="${PAL.hairLine}"/>`;

const BANG_Y = (x: number) => 20.2 + 0.7 * ((x - 20) / 9.4) ** 2;
const BANG_SLITS = [25.6, 21.4, 17.0, 13.8];
function bangEdge(dy = 0): string {
  const n2 = (v: number) => v.toFixed(2);
  let s = '';
  for (const sx of BANG_SLITS) {
    s += ` L${n2(sx + 0.4)} ${n2(BANG_Y(sx + 0.4) + dy)} L${n2(sx)} ${n2(BANG_Y(sx) - 2.0 + dy)} L${n2(sx - 0.4)} ${n2(BANG_Y(sx - 0.4) + dy)}`;
  }
  return ` L29.6 ${n2(BANG_Y(29.6) + dy)}` + s.replace(/^/, '') + ` L10.4 ${n2(BANG_Y(10.4) + dy)}`;
}
/** 頭の髪（大きな丸い頭と、ぱっつんの前髪） */
const HEAD_DOME = 'M8.6 21.4 C7.2 12.4 12.6 6.2 20 6.2 C27.4 6.2 32.8 12.4 31.4 21.4';
const HAIR_TOP = `${HEAD_DOME}${bangEdge()} Z`;
/** 頭の髪の線: 耳と重なる上の丸みと、前髪の縁だけ（横の髪と重なる両わきには引かない） */
const HAIR_TOP_LINE = `M10.0 13.2 C12.2 8.8 15.8 6.2 20 6.2 C24.2 6.2 27.8 8.8 30.0 13.2 M27.6 ${BANG_Y(27.6).toFixed(2)}${bangEdge().replace(/^ L29\.6 [\d.]+/, '').replace(/ L10\.4 [\d.]+$/, ` L12.4 ${BANG_Y(12.4).toFixed(2)}`)}`;
const BANG_SHADOW = `M9 14 L31 14 L31 ${(BANG_Y(29.6) + 1.2).toFixed(2)}${bangEdge(1.2)} L9 ${(BANG_Y(10.4) + 1.2).toFixed(2)} Z`;

/** 顔（上は前髪に隠れる） */
const FACE = 'M11.6 13 L28.4 13 L28.4 18.2 C28.6 24 26.8 28.6 20 28.6 C13.2 28.6 11.4 24 11.6 18.2 Z';
/** 男性の顔: ほおから下を少しすっきり、あごを少しだけはっきり（丸みは残す） */
const FACE_M = 'M11.6 13 L28.4 13 L28.4 18.2 C28.4 23.6 26.2 28.6 20 28.6 C13.8 28.6 11.6 23.6 11.6 18.2 Z';



/** 首 */
const NECK = 'M18.4 24 L18.4 30.6 L21.6 30.6 L21.6 24 Z';
/** 上着（黒い短い着物風のワンピース。肩→腰→広がるすそ） */
const DRESS = 'M16.2 29.4 Q13.8 29.8 13.5 32.4 C13.2 34.4 14.6 36.6 16.0 38.6 Q12.2 40.0 11.6 42.8 Q20 45.0 28.4 42.8 Q27.8 40.0 24.0 38.6 C25.4 36.6 26.8 34.4 26.5 32.4 Q26.2 29.8 23.8 29.4 Z';
/** 白い襟（前の合わせ） */
const COLLAR = 'M16.4 29.4 L20 35.2 L23.6 29.4 L22 29.4 L20 32.6 L18 29.4 Z';
/** 脚（左）。太ももは太め、ひざ上まで黒い長靴下 */
const LEG = 'M13.7 41.2 Q13.1 44.6 14.9 46.8 Q16.3 49.2 16.6 52.4 L18.4 52.4 Q18.4 49.6 19.0 47.2 Q19.9 44.6 19.8 41.2 Z';
const SOCK = 'M12.8 46.4 Q16.6 47.4 20 46.2 L20 54 L12.8 54 Z';
const SHOE = 'M16.3 51.6 Q15.7 52.6 16.0 53.3 Q16.6 54.0 17.6 53.9 L18.7 53.7 Q18.9 52.6 18.5 51.6 Z';

/**
 * 素体の胴: 肩からひざの上までを1つのなめらかな形で描く（参考の絵のように 腰→お尻→太もも が1本の曲線でつながる）。
 * 太ももはひざの近くまでくっつき、ひざの上で左右に分かれる。下の縁（脚とのつなぎ目）には線を引かない。
 */
/** 体の左の線（ほっそり・ふつう・しっかり）。ふつうが基準絵5 */
const bodyL = () => MALE ? byBuild(
  // 男性: 肩 → ゆるくすぼまる胴（くびれは浅い）→ 細めの腰 → 太もも（逆三角）
  'M17.0 29.4 C15.0 29.5 13.5 30.0 13.4 32.0 C13.4 34.4 14.6 36.2 15.2 37.8 C15.5 39.2 14.8 40.2 14.8 42.6 C14.8 44.8 15.3 46.4 15.9 48.0',
  'M17.0 29.4 C14.6 29.5 12.7 29.9 12.6 32.0 C12.6 34.4 14.0 36.2 14.7 37.8 C15.0 39.2 14.2 40.2 14.2 42.6 C14.2 44.8 14.8 46.4 15.5 48.0',
  'M17.0 29.4 C14.4 29.5 12.0 29.8 11.9 32.0 C11.8 34.6 13.2 36.4 13.9 37.8 C14.2 39.2 13.3 40.2 13.3 42.6 C13.3 45.0 14.1 46.6 14.9 48.0',
) : byBuild(
  'M17.0 29.4 C15.4 29.5 14.2 30.3 14.1 32.0 C13.7 34.0 15.4 35.8 16.1 37.6 C16.6 39.0 14.1 40.2 14.0 42.6 C13.9 44.8 14.9 46.4 15.6 48.0',
  'M17.0 29.4 C15.2 29.5 13.9 30.3 13.8 32.0 C13.2 34.2 14.8 36.0 15.6 37.6 C16.0 39.0 12.6 40.0 12.5 42.6 C12.4 44.8 13.9 46.4 14.9 48.0',
  'M17.0 29.4 C15.0 29.5 13.6 30.3 13.5 32.0 C12.6 34.6 14.4 36.2 15.2 37.6 C15.4 39.0 11.6 39.8 11.5 42.6 C11.4 45.0 13.2 46.6 14.3 48.0',
);
/** 太ももの間（男性は股が高く、太ももが離れる） */
const BODY_GAP = () => mf('M19.4 48.0 Q20 46.0 20.6 48.0', 'M19.0 48.0 Q19.4 45.2 20 44.6 Q20.6 45.2 21.0 48.0');
/** 胴の左右の線（線を引くところ） */
const bodyLines = () => { const l = bodyL(); return `${l} ${mirrorRev(l)} ${BODY_GAP()}`; };
/** 胴の形（塗り） */
const body = () => { const l = bodyL(); return `${l} L${BODY_GAP().slice(1)} L${mirrorRev(l).slice(1)} Z`; };
/** 素体の脚（左）。肌は細く見えるので、ひざから下を靴下のときより少し太く（見た目の太さをそろえる） */
const legNude = () => MALE ? byBuild(
  // 男性: 太ももはまっすぐで内側が離れる。ひざから下は女性より少し太い
  'M15.4 41.2 Q15.2 44.6 15.6 46.8 Q16.0 49.2 16.1 52.4 L19.0 52.4 Q19.0 49.6 19.2 47.2 Q19.4 44.6 19.4 41.2 Z',
  'M14.8 41.2 Q14.6 44.6 15.2 46.8 Q15.7 49.2 15.9 52.4 L19.1 52.4 Q19.1 49.6 19.2 47.2 Q19.4 44.6 19.4 41.2 Z',
  'M14.0 41.2 Q13.8 44.6 14.6 46.8 Q15.4 49.2 15.7 52.4 L19.2 52.4 Q19.2 49.6 19.3 47.2 Q19.5 44.6 19.5 41.2 Z',
) : byBuild(
  'M14.7 41.2 Q14.2 44.6 15.1 46.8 Q15.9 49.2 16.1 52.4 L19.0 52.4 Q19.0 49.6 19.5 47.2 Q19.9 44.6 19.8 41.2 Z',
  'M13.7 41.2 Q13.1 44.6 14.4 46.8 Q15.6 49.2 15.9 52.4 L19.1 52.4 Q19.1 49.6 19.5 47.2 Q19.9 44.6 19.8 41.2 Z',
  'M13.0 41.2 Q12.3 44.6 13.8 46.8 Q15.3 49.2 15.7 52.4 L19.2 52.4 Q19.2 49.6 19.5 47.2 Q19.9 44.6 19.8 41.2 Z',
);
/** 胸の大きさ（ほっそりは小さく、しっかりは大きく少し下へ） */
const bustK = () => (MALE ? 0.001 : bv(0.78, 1, 1.42));
const bustDy = () => (MALE ? 0 : bv(-0.2, 0, 0.5));
/** 左右の胸の形を、左の胸の中心 (17.2, 34.0) と右の (22.8, 34.0) を中心に体つきで大きさを変える */
function bust(dl: string, dr: string): string {
  const k = bustK(); const dy = bustDy();
  return `${xform(dl, 17.2, 34.0, k, k, 0, dy)} ${xform(dr, 22.8, 34.0, k, k, 0, dy)}`;
}
/** 胸の谷間（しっかりだけ。体つきに合わせて濃く・長く） */
/** しっかりの胸の大きさと位置（左右の胸は楕円。内側どうしが中央で少し重なる） */
function bustGeo() {
  const t = MALE ? 0 : Math.max(0, BUILD);
  const k = bustK();
  const rx = 2.55 * k; const ry = 2.0 * k; const cy = 34.0 + bustDy() + 0.3 * t;
  const off = 0.96;
  /** 左右の胸の点。deg 0 が内側、90 が下、180 が外側 */
  const pt = (side: number, deg: number): [number, number] => {
    const r = (deg * Math.PI) / 180;
    return [20 + side * rx * off - side * rx * Math.cos(r), cy + ry * Math.sin(r)];
  };
  /** 左右の胸が交わる角度（中央の線の下の端） */
  const meet = (Math.acos(off) * 180) / Math.PI;
  return { t, rx, ry, cy, pt, meet };
}
const f2 = (v: number) => v.toFixed(2);
/**
 * しっかりの胸（正面・素体）。参考の絵のように左右を丸い形で描き、外側は体の輪郭からはみ出してよい（シルエットに入れる）。
 * 線は外側 → 下 → 中央まで。上の縁は胸元になじませて線を引かない。谷間はI字の線。
 */
function bustPart(): Part | null {
  const { t, rx, ry, cy, pt, meet } = bustGeo();
  if (t === 0) return null;
  let d = ''; let line = ''; let extra = '';
  for (const side of [-1, 1]) {
    const cx = 20 + side * rx * 0.96;
    d += `M${f2(cx - rx)} ${f2(cy)} A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(cx + rx)} ${f2(cy)} A${f2(rx)} ${f2(ry)} 0 1 0 ${f2(cx - rx)} ${f2(cy)} Z `;
    const sweep = side < 0 ? 0 : 1;
    const [x0, y0] = pt(side, 190); const [x1, y1] = pt(side, meet);
    line += `M${f2(x0)} ${f2(y0)} A${f2(rx)} ${f2(ry)} 0 0 ${sweep} ${f2(x1)} ${f2(y1)} `;
    // 下側の影（右の胸は体の右の影に合わせて濃いめ）
    const [sx0, sy0] = pt(side, 170); const [sx1, sy1] = pt(side, 10);
    extra += `<path d="M${f2(sx0)} ${f2(sy0)} A${f2(rx)} ${f2(ry)} 0 0 ${sweep} ${f2(sx1)} ${f2(sy1)} Q${f2(cx)} ${f2(cy + ry * 0.35)} ${f2(sx0)} ${f2(sy0)} Z" fill="${PAL.skin1}" opacity="${side > 0 ? 0.9 : 0.55}"/>`;
    if (side > 0) extra += `<path d="M${f2(cx + rx * 0.35)} ${f2(cy - ry)} A${f2(rx)} ${f2(ry)} 0 0 1 ${f2(cx + rx * 0.35)} ${f2(cy + ry)} Q${f2(cx + rx * 0.75)} ${f2(cy)} ${f2(cx + rx * 0.35)} ${f2(cy - ry)} Z" fill="${PAL.skin1}" opacity="0.8"/>`;
    // 光（外側の上）
    const hx = cx - side * rx * 0.35; const hy = cy - ry * 0.4;
    extra += `<ellipse cx="${f2(hx)}" cy="${f2(hy)}" rx="${f2(rx * 0.32)}" ry="${f2(ry * 0.2)}" fill="${PAL.skinHi}" opacity="0.9" transform="rotate(${-side * 20} ${f2(hx)} ${f2(hy)})"/>`;
  }
  // 谷間（I字）: 中央の細い影と、まっすぐな線（下の端で左右の胸の線とつながる）
  const ya = cy - ry * 0.55; const yb = pt(-1, meet)[1];
  extra += `<path d="M19.6 ${f2(ya)} Q20 ${f2(cy)} 19.75 ${f2(yb)} L20.25 ${f2(yb)} Q20 ${f2(cy)} 20.4 ${f2(ya)} Z" fill="${PAL.skin1}" opacity="0.8"/>`;
  line += `M20 ${f2(ya + 0.3)} L20 ${f2(yb)}`;
  return { g: 'b', id: 'bust', d, fill: PAL.skin, sil: true, line: PAL.skinLine, lw: 0.26, stroke: line, extra };
}
/** しっかりの胸の下（胴に描く）: 濃いめの影と、谷間の下の三角（線と同じ色の墨だまり） */
function bustUnder(): string {
  const { t, rx, ry, cy, pt, meet } = bustGeo();
  if (t === 0) return '';
  let s = '';
  // 胸の形を下へずらした影（胸に隠れない下の縁だけが見える）
  for (const side of [-1, 1]) {
    const cx = 20 + side * rx * 0.96;
    s += `<ellipse cx="${f2(cx)}" cy="${f2(cy + 0.7)}" rx="${f2(rx * 0.98)}" ry="${f2(ry)}" fill="${PAL.skin2}" opacity="0.55"/>`;
  }
  const [xm, ym] = pt(-1, meet);
  const [xl, yl] = pt(-1, 58); const [xr, yr] = pt(1, 58);
  s += `<path d="M${f2(xm)} ${f2(ym)} A${f2(rx)} ${f2(ry)} 0 0 1 ${f2(xl)} ${f2(yl)} Q20 ${f2(yl - 0.5)} ${f2(xr)} ${f2(yr)} A${f2(rx)} ${f2(ry)} 0 0 1 ${f2(xm)} ${f2(ym)} Z" fill="${PAL.skinLine}"/>`;
  return s;
}
/** 胴の横の影・光は体の幅に合わせて左右に広げる */
const wide = (d: string) => xform(d, 20, 40, bv(0.93, 1, 1.08), 1);
/** 素足（左） */
const FOOT = 'M16.0 51.3 Q15.2 52.6 15.6 53.4 Q16.4 54.1 17.7 54.0 L18.9 53.8 Q19.3 52.6 18.9 51.3 Z';

/** 男性の素体（正面）の影と光: 右側の影・胸板の下の影・太ももの内側・肩の光 */
function maleFrontShade(): [number, string, string][] {
  return [
    [1, wide('M21.8 30 Q24.4 34.6 23.8 38.0 Q25.4 40.4 25.2 44.6 Q24.8 46.6 24.0 48.6 L28 48.6 L28 29 Z'), PAL.skin1],
    // 足の付け根と、太ももの内側の影
    [1, 'M16.6 41.2 Q18.4 42.4 20 44.4 Q21.6 42.4 23.4 41.2 Q22 43.2 20 45.4 Q18 43.2 16.6 41.2 Z', PAL.skin1],
    [1, 'M18.6 44.8 Q19.2 46.4 18.9 48.6 L19.3 48.6 Q19.6 46.4 19.2 44.6 Z M21.4 44.8 Q20.8 46.4 21.1 48.6 L20.7 48.6 Q20.4 46.4 20.8 44.6 Z', PAL.skin1],
    // 光（肩・胸板・太もも）
    [0, wide('M14.2 31.2 Q15.6 30.2 17.4 30.3 Q15.8 31.0 14.9 32.4 Z'), PAL.skinHi],
    [0, wide('M15.8 32.4 Q17.2 31.8 18.4 32.2 Q17.0 32.6 16.2 33.4 Z'), PAL.skinHi],
    [0, wide('M14.6 41.6 Q14.6 43.6 15.4 45.4 Q15.2 43.4 15.3 41.4 Z'), PAL.skinHi],
  ];
}
/** 男性の胸板とおなか（細い線だけ。小さな絵なので描き込みすぎない） */
function maleChest(): string {
  const w = (d: string) => wide(d);
  return `<path d="${w('M16.2 34.4 Q17.8 34.9 19.4 34.5 M23.8 34.4 Q22.2 34.9 20.6 34.5')}" stroke="${PAL.skinLine}" stroke-width="0.28" fill="none" stroke-linecap="round" opacity="0.45"/>`;
}

/** 素体の部品に置き換える: 服・襟・靴を外し、胴と素足を肌で描く。脚の靴下の塗りも外す */
function nudeParts(ps: Part[]): Part[] {
  const cloth = new Set<string>([PAL.cloth, PAL.cloth1, PAL.cloth2, PAL.clothHi]);
  const out: Part[] = [];
  for (const p of ps) {
    if (p.id === 'collar') continue;
    // 首は胴より先に描く（首の下の縁の線が首輪のように見えないように）
    if (p.id === 'neck') continue;
    if (p.id === 'leg') out.push({ ...p, d: legNude(), layers: (p.layers ?? []).filter(([, , c]) => !cloth.has(c)) });
    else if (p.id === 'shoe') out.push({ g: 'b', id: 'foot', d: FOOT, fill: PAL.skin, sil: true, pair: true, line: PAL.skinLine, layers: [[1, 'M17.6 51 L19 51 L19 54 L17.8 54 Z', PAL.skin1]] });
    else if (p.id === 'dress') {
      const neck = ps.find((q) => q.id === 'neck');
      if (neck) out.push(neck);
      out.push({
        g: 'b', id: 'body', d: body(), fill: PAL.skin, sil: true, line: PAL.skinLine,
        stroke: `${bodyLines()}${MALE ? '' : ' M20 43.4 Q20.1 45.2 20 47.0'}`,
        layers: MALE ? maleFrontShade() : [
          // 右側の影（胴から腰・太ももへ）
          [1, wide('M21.6 30 Q24.2 34.6 23.6 37.8 Q26.6 40.4 26.0 44.6 Q25.4 46.6 24.0 48.6 L28 48.6 L28 29 Z'), PAL.skin1],
          // 胸の下のやわらかい影
          [1, bust('M14.6 34.2 Q17.2 35.8 19.6 34.6 Q17.6 36.8 15.0 35.8 Z', 'M25.4 34.2 Q22.8 35.8 20.4 34.6 Q22.4 36.8 25.0 35.8 Z'), PAL.skin1],
          [0, bust('M15.8 32.4 Q17.0 31.8 18.0 32.4 Q16.8 32.6 16.2 33.4 Z', 'M24.2 32.4 Q23.0 31.8 22.0 32.4 Q23.2 32.6 23.8 33.4 Z'), PAL.skinHi],
          // 足の付け根と、太ももの内側の影
          [1, 'M16.4 41.6 Q18.4 43.0 20 42.8 Q21.6 43.0 23.6 41.6 Q22 43.8 20 44.0 Q18 43.8 16.4 41.6 Z', PAL.skin1],
          [1, 'M19.0 44.2 Q19.6 46 19.2 48.6 L20.8 48.6 Q20.4 46 21.0 44.2 L20 43.6 Z', PAL.skin1],
          // 光（肩・お尻の横・太もも）
          [0, 'M15.0 31.4 Q16.2 30.4 17.6 30.4 Q16.2 31.2 15.6 32.4 Z', PAL.skinHi],
          [0, wide('M13.6 41.6 Q13.6 43.6 14.8 45.4 Q14.4 43.4 14.6 41.4 Z'), PAL.skinHi],
        ],
        extra: `<path d="M20 38.4 l0 0.9" stroke="${PAL.skinLine}" stroke-width="0.4" stroke-linecap="round" opacity="0.7"/><path d="M17.6 30.4 Q18.8 31.0 20 30.8 Q21.2 31.0 22.4 30.4" stroke="${PAL.skinLine}" stroke-width="0.3" fill="none" opacity="0.6"/>${MALE ? maleChest() : bustUnder()}`,
      });
      const bp = bustPart();
      if (bp) out.push(bp);
    } else out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------------
// 髪（区切り3）。髪型ごとに 正面: 後ろの髪（体の後ろ）・横の髪（顔の横）、後ろ: 頭と背中の髪、横: 後ろに垂れる髪 を持つ。
// 頭頂と前髪（htop / scrown）は全部の髪型で共通（前髪の種類は別に描き分ける）
// ---------------------------------------------------------------------

/** 描き分けのできている髪型（ほかは仮にロング） */
const HAIR_DONE = new Set(['long', 'bob', 'pony', 'twin', 'hime', 'wave', 'side', 'braids', 'bun', 'short', 'spiky', 'messy', 'wolf', 'mash', 'curly', 'tied']);
let HAIR_STYLE = 'long';
/** 髪型表の線画から領域ごと写した髪型（scripts/hairtrace/region.py）。正面・横・後ろとも1つの部品 */
interface Traced {
  front: string; frontLines: string; side: string; sideLines: string; back: string; backLines: string; under?: string;
  /** 前髪の目印 BANG の両端（道の順） [x, y, x, y]。正面と横向き */
  bangF: [number, number, number, number]; bangS: [number, number, number, number];
  /** 長い後ろ髪: 正面で体の後ろに見える分と、横向きで体の後ろに下りる分 */
  frontBack?: string; frontBackLines?: string; sideBack?: string; sideBackLines?: string;
  /** 横向きの頭の髪の線（省くと外形を一周）。後ろ髪と重なる所を除くとき */
  sideStroke?: string;
  /** 束ねた房（ポニーテールなど）: 正面・横は頭と体の後ろ、後ろ姿は頭の髪の上。結び目の位置 [x, y, 回転] */
  tail?: {
    front: string; frontLines: string; side: string; sideLines: string; back: string; backLines: string;
    /** 結び目 [x, y, 回転]（お団子などは無し） */
    tieSide?: [number, number, number]; tieBack?: [number, number, number];
    /** 房の影（右側の hair1）。省くと決まった位置 */
    shade?: { front?: string; side?: string; back?: string };
    /** 結び目の飾りの大きさ（1 = ふつう） */
    tieScale?: number;
    /** 正面で見える結び目（頭の横で結ぶとき） */
    tieFront?: [number, number, number];
    /** 左右に2つ（正面・後ろは反転して描く。横は奥の房を頭の後ろに） */
    twin?: boolean;
    /** 横向きで手前の房を頭の髪の上に描く（頭の横で結ぶとき） */
    sideOver?: boolean;
  };
}
const TRACED: Record<string, Traced> = { bob: BOB, pony: PONY, twin: TWIN, hime: HIME, wave: WAVE, side: SIDE_TAIL, braids: BRAIDS, bun: BUN, short: SHORT, spiky: SPIKY, messy: MESSY, wolf: WOLF, mash: MASH, curly: CURLY, tied: TIED };
const MIRROR = 'matrix(-1 0 0 1 40 0)';
/** 部品を左右反転（id に 2 を付ける） */
const mirrored = (p: Part): Part => ({ ...p, id: p.id + '2', tf: p.tf ? `${MIRROR} ${p.tf}` : MIRROR });
const traced = (): Traced | undefined => TRACED[HAIR_STYLE];
// --- 前髪4種（hairBangs.ts）: 頭の髪の目印 BANG に、髪型の両端に合わせて置く ---
/** 前髪の種類。姫カットはいつもぱっつん */
function bangDef(): BangDef {
  if (HAIR_STYLE === 'hime') return BANGS.straight;
  // 男性の髪型は前髪を決めて描く（短い束・目にかかる束・厚い前髪・まん中分け）
  if (MALE_BANG_OF[HAIR_STYLE]) return MBANGS[MALE_BANG_OF[HAIR_STYLE]];
  return BANGS[LOOK.bangs] ?? BANGS.airy;
}
/** 前髪の縁の点（道の順）。正面は右 → 左、横向きは耳の側 → 顔の前が基準の向き */
function bangPts(ends: readonly number[], side: boolean): [number, number][] {
  const [px, py, qx, qy] = ends;
  const nat = side ? px < qx : px > qx;
  const [ax, ay, bx, by] = nat ? [px, py, qx, qy] : [qx, qy, px, py];
  const pts = (side ? bangDef().side : bangDef().front).map(([t, dy]) => [ax + t * (bx - ax), ay + t * (by - ay) + dy] as [number, number]);
  return nat ? pts : pts.reverse();
}
/** 道の中の目印 BANG を前髪の縁に */
function withBang(d: string, ends: readonly number[], side: boolean): string {
  return d.replace('BANG', bangPts(ends, side).map(([x, y]) => `L${n2(x)} ${n2(y)}`).join(' '));
}
/** 前髪の流れの線（基準の両端で描いたもの）を髪型の両端へ */
function bangLines(ends: readonly number[], side: boolean): string {
  const [px, py, qx, qy] = ends;
  const nat = side ? px < qx : px > qx;
  const [ax, ay, bx, by] = nat ? [px, py, qx, qy] : [qx, qy, px, py];
  const [cx, cy, dx, dy] = side ? BANG_SIDE : BANG_FRONT;
  const sx = (bx - ax) / (dx - cx);
  const tx = ax - sx * cx, ty = ((ay - cy) + (by - dy)) / 2;
  return `<g transform="matrix(${n2(sx)} 0 0 1 ${n2(tx)} ${n2(ty)})"><path d="${side ? bangDef().sideLines : bangDef().frontLines}" fill="${PAL.hairSoft}"/></g>`;
}
/** 前髪が顔に落とす影（前髪の縁を 0.8 下へ） */
function bangShadow(ends: readonly number[]): string {
  const [px, py, qx, qy] = ends;
  const pts: [number, number][] = [[px, py], ...bangPts(ends, false), [qx, qy]];
  return `M${n2(px)} 13 ` + pts.map(([x, y]) => `L${n2(x)} ${n2(y + 0.8)}`).join(' ') + ` L${n2(qx)} 13 Z`;
}
/** ロング（線画から写した形）の前髪の部分を目印に置き換える */
const L_BANG_F = [28.4, 20.25, 11.6, 20.25] as const;
const L_BANG_S = [30.16, 20.3, 21.16, 20.19] as const;
const cutBang = (d: string, from: string, to: string): string => {
  const i = d.indexOf(from), j = d.indexOf(to, i);
  if (i < 0 || j < 0) throw new Error('cutBang');
  return d.slice(0, i) + 'BANG ' + d.slice(j);
};
const LF_FRONT = cutBang(L_FRONT, 'L28.34 20.25', 'L11.6 20.25');
const LF_EDGE = cutBang(L_FRONT_EDGE, 'L28.34 20.25', 'L11.6 20.25');
const LS_CROWN_B = cutBang(LS_CROWN, 'L29.09 20.5', 'L21.16 20.19');
const LS_CROWN_LINE_B = cutBang(LS_CROWN_LINE, 'L29.09 20.5', 'L21.16 20.19');
/** 横向きのロングの流れの線から前髪の分を除く（前髪は hairBangs が描く） */
const LS_CROWN_LINES_NB = LS_CROWN_LINES.split(/(?=M)/).filter((sp) => {
  const n = sp.match(/-?\d+\.?\d*/g)!.map(Number);
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1);
  return !(Math.min(...xs) > 21 && Math.max(...xs) < 29 && Math.max(...ys) < 20.6);
}).join(' ');

/** 写した髪の部品（頭の髪の色・線・やわらかい中の線） */
function tracedPart(id: string, d: string, lines: string, layers: [number, string, string][]): Part {
  return { g: 'h', id, d, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, layers, extra: `<path d="${lines}" fill="${PAL.hairSoft}"/>` };
}

/** 束ねた房（ポニーテールなど）の陰影: 右側を影1、先を影2、光の筋 */
function tuftLayers(x0: number, x1: number, yTip: number): [number, string, string][] {
  const mid = (x0 + x1) / 2;
  return [
    [1, `M${n2(mid + 0.4)} 0 Q${n2(mid + 1.6)} ${n2(yTip * 0.6)} ${n2(mid + 0.6)} ${n2(yTip + 2)} L${n2(x1 + 4)} ${n2(yTip + 2)} L${n2(x1 + 4)} 0 Z`, PAL.hair1],
    [2, `M${n2(x0 - 4)} ${n2(yTip - 3.4)} Q${n2(mid)} ${n2(yTip - 1.6)} ${n2(x1 + 4)} ${n2(yTip - 3.4)} L${n2(x1 + 4)} ${n2(yTip + 3)} L${n2(x0 - 4)} ${n2(yTip + 3)} Z`, PAL.hair2],
  ];
}
/** 結び目のリボン（差し色）。外側の輪郭も付く部品。形と大きさは前のまま、羽のひだと結び目の影を足した（区切り5-6） */
function hairTie(id: string, x: number, y: number, rot = 0, sc = 1): Part {
  const P = (dx: number, dy: number) => `${n2(x + dx)} ${n2(y + dy)}`;
  const wing = (k: number) => `M${P(k * 2.4, -1.3)} Q${P(k * 1.0, -0.5)} ${P(0, 0)} Q${P(k * 1.0, 0.5)} ${P(k * 2.4, 1.3)} Q${P(k * 2.7, 0)} ${P(k * 2.4, -1.3)} Z`;
  const knot = `M${P(-0.8, 0)} A0.8 0.8 0 1 0 ${P(0.8, 0)} A0.8 0.8 0 1 0 ${P(-0.8, 0)} Z`;
  // 男性はリボンではなく、黒っぽい髪ゴムの帯だけ
  if (MALE) {
    const band = `M${P(-1.3, -0.55)} L${P(1.3, -0.55)} Q${P(1.6, 0)} ${P(1.3, 0.55)} L${P(-1.3, 0.55)} Q${P(-1.6, 0)} ${P(-1.3, -0.55)} Z`;
    return {
      g: 'h', id, d: band, fill: '#2e2630', sil: true, line: INK, lw: 0.25, tf: `translate(${x} ${y}) rotate(${rot}) scale(${n2(1.3 * sc)}) translate(${-x} ${-y})`,
      extra: `<path d="M${P(-1.1, -0.2)} L${P(1.1, -0.2)}" stroke="#5a4e5c" stroke-width="0.2" stroke-linecap="round"/>`,
    };
  }
  return {
    g: 'h', id, d: `${wing(-1)} ${wing(1)} ${knot}`, fill: PAL.ribbon, sil: true, line: PAL.ribbon1, lw: 0.3, tf: `translate(${x} ${y}) rotate(${rot}) scale(${n2(1.3 * sc)}) translate(${-x} ${-y})`,
    layers: [[1, `M${P(-3, 0.3)} L${P(3, 0.3)} L${P(3, 2)} L${P(-3, 2)} Z`, PAL.ribbon1]],
    // 羽のひだ（結び目から外へ）と、結び目の下半分の影
    extra: `<path d="M${P(-0.9, -0.15)} L${P(-2.1, -0.6)} M${P(-0.9, 0.15)} L${P(-2.1, 0.6)} M${P(0.9, -0.15)} L${P(2.1, -0.6)} M${P(0.9, 0.15)} L${P(2.1, 0.6)}" stroke="${PAL.ribbon1}" stroke-width="0.18" stroke-linecap="round"/>`
      + `<path d="${knot}" fill="${PAL.ribbon}" stroke="${PAL.ribbon1}" stroke-width="0.22"/><path d="M${P(-0.7, 0.2)} A0.75 0.6 0 0 0 ${P(0.7, 0.2)} Z" fill="${PAL.ribbon1}"/>`,
  };
}

// --- ロング（参考: ミニキャラ髪型表の F07）: まっすぐ下りる長い髪。横の髪は顔のわきを胸まで、後ろは腰まで ---
/** 正面: 横の髪（左）。こめかみから顔のわきをまっすぐ胸まで。内側はほおに少しかかる */
const SIDE_LOCK = 'M8.6 16.0 C7.8 22.0 8.2 28.0 9.2 33.0 C9.9 36.6 10.4 39.8 11.2 43.4 C12.0 40.4 13.4 35.0 13.7 31.0 C13.9 28.6 13.2 27.2 12.6 25.8 C11.8 24.0 11.6 21.0 12.2 17.0 Z';
const SIDE_LOCK_LINE = SIDE_LOCK.replace(' Z', '');
/** 横: 後頭部から背中へまっすぐ下りる長い髪 */
const S_BACK = 'M12.6 7.0 C6.8 8.4 4.0 14.6 4.2 22.0 C4.4 28.0 6.0 34.0 8.8 38.8 C10.0 40.8 11.0 42.4 11.8 44.0 Q13.0 44.8 14.2 44.2 Q15.4 44.8 16.6 44.0 L17.6 43.6 L17.6 10 Z';

// --- ボブ: あごの下で切りそろえ、毛先は内に巻く。後ろはうなじが見える ---
const BOB_BACK = 'M9.2 14 C6.4 18.4 6.2 24.6 7.4 28.6 Q9.0 29.8 10.8 29.2 L29.2 29.2 Q31.0 29.8 32.6 28.6 C33.8 24.6 33.6 18.4 30.8 14 Z';
const BOB_LOCK = 'M9.4 16.4 Q7.2 21.6 7.6 25.8 Q8.0 28.8 10.6 29.0 Q12.6 28.8 12.6 27.4 Q11.6 27.6 11.4 26.6 Q12.6 22.6 12.6 18.6 Z';
const BOB_BACK_FULL = 'M9.4 19.5 C8.4 11.4 13.2 6.6 20 6.6 C26.8 6.6 31.6 11.4 30.6 19.5 C32.0 22.6 32.2 26.4 31.0 29.0 Q29.6 30.4 27.6 29.8 Q25.6 30.8 23.8 30.0 Q22 31.0 20 30.2 Q18 31.0 16.2 30.0 Q14.4 30.8 12.4 29.8 Q10.4 30.4 9.0 29.0 C7.8 26.4 8.0 22.6 9.4 19.5 Z';
const S_BOB_BACK = 'M9.6 13.6 C6.0 17.2 5.4 23.6 6.6 28.4 Q8.0 30.0 10.0 29.4 Q11.8 30.2 13.2 28.8 Q14.2 27.4 14.4 25.6 Z';

// --- ポニーテール: 頭の高い後ろで結ぶ。正面からは房が左の肩の後ろにのぞく ---
const PONY_LOCK = 'M9.8 16.6 Q8.6 21.0 9.2 25.4 Q9.8 27.0 10.6 25.8 Q11.2 26.8 11.8 25.4 Q12.4 21.6 12.6 18.6 Z';
const PONY_TAIL_F = 'M13.0 9.2 C7.6 9.6 4.4 14.4 4.4 21.0 C4.4 26.6 5.2 31.0 6.8 35.6 Q7.6 33.4 8.6 34.8 Q8.8 31.6 10.0 31.6 Q9.0 26 10.0 20.4 Q11.0 15 13.6 12.2 Z';
const PONY_BACK_FULL = 'M9.4 19.5 C8.4 11.4 13.2 6.6 20 6.6 C26.8 6.6 31.6 11.4 30.6 19.5 C31.0 22.4 30.4 25.0 29.2 26.8 Q24.6 28.6 20 28.2 Q15.4 28.6 10.8 26.8 C9.6 25.0 9.0 22.4 9.4 19.5 Z';
const PONY_TAIL_B = 'M18.2 10.4 C15.4 14.2 15.2 20.6 16.0 26.6 C16.6 30.6 17.4 33.8 18.6 37.4 Q19.6 35.2 20.4 37.0 Q21.4 34.8 22.6 36.2 C23.6 31 24.8 24.6 23.8 17.6 C23.4 14.4 22.6 12.2 21.8 10.4 Z';
const S_PONY_TAIL = 'M11.2 9.6 C5.4 10.2 2.6 15.0 2.8 21.2 C3.0 26.2 4.0 30.4 5.6 34.6 Q6.2 32.2 7.2 33.6 Q7.4 30.2 8.6 30.6 C7.8 25.4 7.8 19.6 9.8 14.6 Q10.8 12.2 12.4 11.0 Z';

/** 髪の流れの細い線（[x, y, dx, dy]）。上から下へ細くなる */
const hairLines = (list: number[][]) => notches(list.map(([x, y, dx, dy]) => [x, y, dx, dy, 0.4, 0.15]));
/** 頭の丸みに沿った光（短い縦の点線）。cx, 上 top, 光の高さ y, 半径 r の円の上を並べる */
function shineDashes(cx: number, top: number, y: number, h: number): string {
  const xs = [-7.2, -5.4, -3.6, -1.8, 1.8, 3.6, 5.4, 7.2];
  return xs.map((dx) => {
    const x = cx + dx;
    const yy = y + 0.045 * dx * dx;
    const hh = h * (1 - Math.abs(dx) / 14);
    return `M${n2(x - 0.32)} ${n2(yy)} Q${n2(x)} ${n2(yy - 0.3)} ${n2(x + 0.32)} ${n2(yy)} L${n2(x + 0.2)} ${n2(yy + hh)} Q${n2(x)} ${n2(yy + hh + 0.3)} ${n2(x - 0.2)} ${n2(yy + hh)} Z`;
  }).join(' ') + (top ? '' : '');
}

/** 正面: 体の後ろに描く髪 */
function hairFrontBehind(): Part[] {
  const tr = traced();
  if (tr) {
    const out: Part[] = [];
    if (tr.frontBack) {
      out.push({
        g: 'h', id: 'bhair', d: tr.frontBack, fill: PAL.hair1, sil: true, line: PAL.hairLine, lw: 0.6,
        layers: [[2, 'M12 13 L28 13 L28 50 L12 50 Z', PAL.hair2]],
        extra: tr.frontBackLines ? `<path d="${tr.frontBackLines}" fill="${PAL.hairSoft}"/>` : undefined,
      });
    }
    if (tr.tail) {
      const ft = tracedPart('ftail', tr.tail.front, tr.tail.frontLines, [[1, tr.tail.shade?.front ?? 'M32 0 L40 0 L40 44 L35 44 Q34.2 24 32 8 Z', PAL.hair2]]);
      out.push(ft);
      if (tr.tail.twin) out.push(mirrored({ ...ft, layers: [[1, tr.tail.shade?.front ?? 'M32 0 L40 0 L40 44 L35.6 44 Q35.2 24 34 8 Z', PAL.hair1]] }));
    }
    if (tr.under) out.push({ g: 'h', id: 'bhair', d: tr.under, fill: PAL.hair2, sil: true, line: PAL.hairLine, lw: 0.6 });
    return out;
  }
  switch (HAIR_STYLE) {
    case 'bob':
      return [{ g: 'h', id: 'bhair', d: BOB_BACK, fill: PAL.hair1, sil: true, line: PAL.hairLine, layers: [[2, 'M12 13 L28 13 L28 31 L12 31 Z', PAL.hair2]] }];
    case 'pony':
      return [{
        g: 'h', id: 'bhair', d: PONY_TAIL_F, fill: PAL.hair1, sil: true, line: PAL.hairLine,
        layers: [[2, 'M10.6 12 Q8.0 22 9.6 36 L14 36 L14 10 Z', PAL.hair2], [2, 'M3 30 Q7 33 11 30 L11 37 L3 37 Z', PAL.hair2], [0, 'M6.2 17 Q5.4 22 6.0 27 L6.6 27 Q6.2 22 6.9 17 Z', PAL.hair]],
        extra: `<path d="M8.4 13 Q6.0 20 7.2 30" stroke="${PAL.hairLine}" stroke-width="0.4" fill="none" stroke-linecap="round" opacity="0.6"/>`,
      }];
    default:
      return [{
        g: 'h', id: 'bhair', d: L_BACK, fill: PAL.hair1, sil: true, line: PAL.hairLine, lw: 0.6,
        layers: [
          [2, 'M12 13 L28 13 L28 46 L12 46 Z', PAL.hair2],
          // 横髪の落とす影
          [2, L_FRONT_CAST, PAL.hair2],
        ],
        extra: `<path d="${L_BACK_LINES}" fill="${PAL.hairSoft}"/>`,
      }];
  }
}

/** 正面: 顔の横の髪（左右対） */
function hairFrontLock(): Part[] {
  if (traced()) return [];
  switch (HAIR_STYLE) {
    case 'bob':
      return [{
        g: 'h', id: 'lock', d: BOB_LOCK, fill: PAL.hair, sil: true, pair: true, line: PAL.hairLine,
        layers: [[1, 'M11 18 Q11.6 23 11.0 27 Q12 28 13 27 L13 18 Z', PAL.hair1], [2, 'M7 26.4 Q9.6 28.4 12.8 26.8 L12.8 30 L7 30 Z', PAL.hair2], [0, 'M8.8 20.4 Q8.2 23 8.6 25.6 L9.2 25.6 Q8.9 23 9.5 20.4 Z', PAL.hairHi]],
      }];
    case 'pony':
      return [{
        g: 'h', id: 'lock', d: PONY_LOCK, fill: PAL.hair, sil: true, pair: true, line: PAL.hairLine,
        layers: [[1, 'M11 18 Q11.4 22 10.8 26 L13 26 L13 18 Z', PAL.hair1], [2, 'M8 24.4 Q10 25.6 12.6 24.4 L12.6 28 L8 28 Z', PAL.hair2]],
      }];
    case 'long':
      return [];
    default:
      return [{
        g: 'h', id: 'lock', d: SIDE_LOCK, fill: PAL.hair, sil: true, pair: true, line: PAL.hairLine, lw: 0.6,
        // 線は一周（上の端は頭の髪の下に隠れる）。後ろの髪と重なる外側にも引いて前後を分ける
        stroke: SIDE_LOCK_LINE,
        layers: [[1, 'M11.0 17 C10.8 22 11.8 26 12.2 29.6 C12.5 33 11.8 38 11.0 44 L15 44 L15 17 Z', PAL.hair1], [0, 'M9.0 20.6 L9.6 20.6 Q9.4 23 9.8 25.4 L9.3 25.4 Q8.9 23 9.0 20.6 Z', PAL.hairHi]],
        extra: hairLines([[9.8, 27, 0.6, 12]]),
      }];
  }
}

// --- アホ毛: 見た目で「あり」のときだけ。頭のてっぺんから立ち上がってくるんと曲がる毛束。根元は頭の髪の後ろに隠す ---
const AHO_F = 'M20.81 7.26 L20.75 7.01 L20.7 6.77 L20.66 6.53 L20.63 6.29 L20.6 6.05 L20.59 5.81 L20.58 5.57 L20.58 5.33 L20.59 5.09 L20.6 4.86 L20.63 4.62 L20.67 4.39 L20.72 4.16 L20.77 3.94 L20.84 3.72 L20.92 3.51 L21.01 3.31 L21.12 3.12 L21.23 2.95 L21.35 2.79 L21.45 2.62 L21.57 2.46 L21.7 2.32 L21.85 2.2 L22.03 2.11 L22.23 2.06 L22.46 2.05 L22.69 2.09 L22.93 2.16 L23.17 2.27 L23.37 2.44 L23.43 2.36 L23.24 2.18 L23.06 1.97 L22.85 1.78 L22.6 1.61 L22.31 1.49 L21.99 1.42 L21.65 1.42 L21.31 1.48 L20.99 1.6 L20.69 1.76 L20.42 1.96 L20.22 2.22 L20.04 2.48 L19.89 2.75 L19.77 3.03 L19.66 3.31 L19.57 3.59 L19.5 3.88 L19.44 4.16 L19.39 4.45 L19.36 4.74 L19.34 5.02 L19.33 5.31 L19.33 5.59 L19.34 5.88 L19.36 6.16 L19.39 6.44 L19.43 6.72 L19.47 7 L19.53 7.28 L19.59 7.54 Z';
const AHO_S = 'M19.41 7.28 L19.37 7.03 L19.33 6.79 L19.3 6.55 L19.27 6.3 L19.26 6.06 L19.26 5.81 L19.26 5.57 L19.28 5.33 L19.3 5.09 L19.33 4.85 L19.37 4.62 L19.43 4.39 L19.49 4.16 L19.57 3.94 L19.65 3.73 L19.75 3.53 L19.86 3.34 L19.98 3.16 L20.11 3 L20.23 2.84 L20.34 2.68 L20.48 2.53 L20.63 2.41 L20.81 2.32 L21.02 2.27 L21.24 2.26 L21.48 2.29 L21.73 2.36 L21.97 2.47 L22.17 2.64 L22.23 2.56 L22.04 2.37 L21.86 2.16 L21.64 1.97 L21.38 1.8 L21.09 1.68 L20.76 1.61 L20.42 1.61 L20.08 1.67 L19.75 1.78 L19.44 1.95 L19.18 2.16 L18.98 2.41 L18.8 2.68 L18.64 2.95 L18.51 3.23 L18.4 3.51 L18.3 3.79 L18.22 4.08 L18.15 4.37 L18.1 4.65 L18.06 4.94 L18.03 5.23 L18.01 5.52 L18.01 5.81 L18.01 6.1 L18.03 6.39 L18.05 6.68 L18.09 6.96 L18.13 7.25 L18.19 7.52 Z';
const AHO_B = 'M20.41 7.54 L20.47 7.28 L20.53 7 L20.57 6.72 L20.61 6.44 L20.64 6.16 L20.66 5.88 L20.67 5.59 L20.67 5.31 L20.66 5.02 L20.64 4.74 L20.61 4.45 L20.56 4.16 L20.5 3.88 L20.43 3.59 L20.34 3.31 L20.23 3.03 L20.11 2.75 L19.96 2.48 L19.78 2.22 L19.58 1.96 L19.31 1.76 L19.01 1.6 L18.69 1.48 L18.35 1.42 L18.01 1.42 L17.69 1.49 L17.4 1.61 L17.15 1.78 L16.94 1.97 L16.76 2.18 L16.57 2.36 L16.63 2.44 L16.83 2.27 L17.07 2.16 L17.31 2.09 L17.54 2.05 L17.77 2.06 L17.97 2.11 L18.15 2.2 L18.3 2.32 L18.43 2.46 L18.55 2.62 L18.65 2.79 L18.77 2.95 L18.88 3.12 L18.99 3.31 L19.08 3.51 L19.16 3.72 L19.23 3.94 L19.28 4.16 L19.33 4.39 L19.37 4.62 L19.4 4.86 L19.41 5.09 L19.42 5.33 L19.42 5.57 L19.41 5.81 L19.4 6.05 L19.37 6.29 L19.34 6.53 L19.3 6.77 L19.25 7.01 L19.19 7.26 Z';
const ahoge = (d: string): Part[] => (LOOK.ahoge ? [{ g: 'h', id: 'aho', d, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, layers: [[1, 'M21.6 0 L26 0 L26 8 L22.4 8 Q21.4 4 21.6 0 Z', PAL.hair1]] }] : []);

/** 後ろ姿の頭の光の輪（どの髪型も同じ） */
const BACK_SHINE = 'M11.0 13.4 Q13.2 10.6 16.2 9.8 L16.6 11.0 Q14 11.6 12.0 14.4 Z M17.8 9.4 Q20.6 9.0 23.2 9.6 L23 10.8 Q20.6 10.3 18 10.6 Z M24.8 10.0 Q27.4 11.0 28.8 12.8 L27.8 13.6 Q26.4 12.0 24.4 11.2 Z';

/** 後ろ姿の髪 */
function hairBack(): Part[] {
  const tr = traced();
  if (tr) {
    const out = [tracedPart('bfull', tr.back, tr.backLines, [[1, 'M23 7 C29 10 31.6 16 31.6 24 C32.6 30 33.4 37 33.8 46 L36 46 L36 6 Z', PAL.hair1], [0, shineDashes(20, 6.2, 12.2, 3.8), PAL.hairHi]])];
    const t = tr.tail;
    if (t) {
      const tb = t.tieBack;
      if (t.twin) {
        const bt = tracedPart('btail', t.back, t.backLines, [[1, t.shade?.back ?? 'M34.6 9 C36 16 35.6 28 35.4 40 L40 40 L40 8 Z', PAL.hair1]]);
        out.push(bt, mirrored({ ...bt, layers: [[1, t.shade?.back ?? 'M34 9 C35.4 16 35 28 34.8 40 L40 40 L40 8 Z', PAL.hair1]] }));
        if (tb) out.push(hairTie('tieB', tb[0], tb[1], tb[2], t.tieScale), hairTie('tieB2', 40 - tb[0], tb[1], -tb[2], t.tieScale));
      } else {
        out.push(tracedPart('btail', t.back, t.backLines, [[1, t.shade?.back ?? 'M21.6 9 C23.6 16 23.6 28 22.6 40 L28 40 L28 8 Z', PAL.hair1]]));
        if (tb) out.push(hairTie('tieB', ...tb, t.tieScale));
      }
    }
    return out;
  }
  const st = (d: string, op = 0.55) => `<path d="${d}" stroke="${PAL.hairLine}" stroke-width="0.45" fill="none" stroke-linecap="round" opacity="${op}"/>`;
  switch (HAIR_STYLE) {
    case 'bob':
      return [{
        g: 'h', id: 'bfull', d: BOB_BACK_FULL, fill: PAL.hair, sil: true, line: PAL.hairLine,
        layers: [
          [1, 'M20.6 7 Q27.6 14 26.8 32 L36 32 L36 6 Z', PAL.hair1],
          [2, 'M27.4 13 Q31.4 22 29.6 32 L36 32 L36 8 Z', PAL.hair2],
          [2, 'M6 27.0 Q20 29.4 34 27.0 L34 32 L6 32 Z', PAL.hair2],
          [0, BACK_SHINE, PAL.hairHi],
          [0, 'M10.4 19 Q9.8 23 10.4 27 L11.0 27 Q10.6 23 11.0 19 Z', PAL.hairHi],
        ],
        extra: st('M20 7.4 Q19.4 16 20 29.6 M15 8.6 Q12.8 16 13.6 29 M25 8.6 Q27.2 16 26.4 29 M17.4 18 Q17.0 24 17.4 29.6 M22.6 18 Q23.0 24 22.6 29.6'),
      }];
    case 'pony':
      return [
        {
          g: 'h', id: 'bfull', d: PONY_BACK_FULL, fill: PAL.hair, sil: true, line: PAL.hairLine,
          layers: [
            [1, 'M20.6 7 Q27.6 14 26.8 30 L36 30 L36 6 Z', PAL.hair1],
            [2, 'M27.4 13 Q31.4 22 29.6 30 L36 30 L36 8 Z', PAL.hair2],
            [1, 'M6 24.6 Q20 28.6 34 24.6 L34 30 L6 30 Z', PAL.hair1],
            [0, BACK_SHINE, PAL.hairHi],
          ],
          // 髪は結び目へ向かって集まる
          extra: st('M11.4 24.4 Q13.4 15 18.6 11.2 M14.6 26.8 Q15.6 17 19.2 11.4 M28.6 24.4 Q26.6 15 21.4 11.2 M25.4 26.8 Q24.4 17 20.8 11.4 M20 27.6 L20 12'),
        },
        {
          g: 'h', id: 'tuftB', d: PONY_TAIL_B, fill: PAL.hair, sil: true, line: PAL.hairLine,
          layers: [...tuftLayers(16, 24, 36.4), [0, 'M17.4 15 Q16.6 22 17.4 29 L18.0 29 Q17.4 22 18.1 15 Z', PAL.hairHi]],
          extra: st('M19.6 12 Q18.6 22 19.6 34 M21.2 12 Q22.2 22 21.4 33'),
        },
        hairTie('tieB', 20, 10.8),
      ];
    default:
      return [{
        g: 'h', id: 'bfull', d: LB_FULL, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6,
        layers: [[0, shineDashes(20, 6.2, 12.2, 3.8), PAL.hairHi]],
        extra: `<path d="${LB_LINES}" fill="${PAL.hairLine}"/>`,
      }];
  }
}

/** 横向きの頭の髪。長い後ろ髪があるときは、影を後ろ髪とそろえ、重なる後ろ側には線を引かない（一体に見せる） */
function sideCrown(tr: Traced): Part {
  const p = tracedPart('scrown', withBang(tr.side, tr.bangS, true), tr.sideLines, tr.sideBack ? [
    [1, SIDE_BACK_SHADE1, PAL.hair1],
    [2, SIDE_BACK_SHADE2, PAL.hair2],
    [0, shineDashes(18.6, 6.2, 10.0, 3.0), PAL.hairHi],
  ] : [
    [1, 'M2 22 C6 25 10 25.4 16.9 25.2 L16.9 34 L2 34 Z', PAL.hair1],
    [0, shineDashes(18.6, 6.2, 10.0, 3.0), PAL.hairHi],
  ]);
  const q = { ...p, extra: (p.extra ?? '') + bangLines(tr.bangS, true) };
  return tr.sideStroke ? { ...q, stroke: withBang(tr.sideStroke, tr.bangS, true) } : q;
}
/** 正面の頭の髪（前髪をはめ込む） */
function frontTop(tr: Traced): Part {
  const p = tracedPart('htop', withBang(tr.front, tr.bangF, false), tr.frontLines, [
    [1, 'M24 6 C30 8 33 13 31.6 22 C32 26 33 29 34 32 L40 32 L40 4 Z', PAL.hair1],
    [0, shineDashes(20, 6.2, 10.4, 3.2), PAL.hairHi],
  ]);
  return { ...p, extra: (p.extra ?? '') + bangLines(tr.bangF, false) };
}
const SIDE_BACK_SHADE1 = 'M2 24 C6 27 10 27.4 15 27.2 L18 27 L18 50 L2 50 Z';
const SIDE_BACK_SHADE2 = 'M11.6 26 C12.2 32 12.4 38 13.0 50 L18 50 L18 26 Z';

/** 横向きの房 */
function sideTail(t: NonNullable<Traced['tail']>): Part {
  return tracedPart('stail', t.side, t.sideLines, [[1, t.shade?.side ?? 'M5.2 6 C4 14 4.4 26 5.4 40 L9 40 L9 6 Z', PAL.hair1]]);
}
/** 正面: 頭の髪の上に重ねるもの（頭の横の結び目） */
function hairFrontOver(): Part[] {
  const t = traced()?.tail;
  if (!t?.tieFront) return [];
  const [x, y, r] = t.tieFront;
  return t.twin ? [hairTie('tieF', x, y, r, t.tieScale), hairTie('tieF2', 40 - x, y, -r, t.tieScale)] : [hairTie('tieF', x, y, r, t.tieScale)];
}

/** 横向き: 頭の髪の上に重ねるもの（結び目など） */
function hairSideOver(): Part[] {
  const t = traced()?.tail;
  if (t) return [...(t.sideOver ? [sideTail(t)] : []), ...(t.tieSide ? [hairTie('tieS', ...t.tieSide, t.tieScale)] : [])];
  return HAIR_STYLE === 'pony' ? [hairTie('tieS', 9.2, 12.0, -75)] : [];
}

/** 横向き: 頭の後ろ（体の後ろ）に描く髪 */
function hairSideBehind(): Part[] {
  const tr = traced();
  if (tr) {
    const out: Part[] = [];
    if (tr.sideBack) {
      out.push({
        g: 'h', id: 'sback', d: tr.sideBack, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6,
        layers: [[1, SIDE_BACK_SHADE1, PAL.hair1], [2, SIDE_BACK_SHADE2, PAL.hair2]],
        extra: tr.sideBackLines ? `<path d="${tr.sideBackLines}" fill="${PAL.hairSoft}"/>` : undefined,
      });
    }
    const t = tr.tail;
    if (!t) return out;
    // 頭の横で結ぶ2つの房: 奥の房は少し後ろへずらして暗く
    if (t.sideOver) return t.twin ? [...out, { ...sideTail(t), id: 'stail2', tf: 'translate(1.6 -0.4)', layers: [[2, 'M0 0 L40 0 L40 46 L0 46 Z', PAL.hair1]], extra: undefined }] : out;
    return [...out, sideTail(t)];
  }
  switch (HAIR_STYLE) {
    case 'bob':
      return [{ g: 'h', id: 'sback', d: S_BOB_BACK, fill: PAL.hair1, sil: true, line: PAL.hairLine, layers: [[2, 'M4 26.4 Q9 30 15 26.8 L15 32 L4 32 Z', PAL.hair2]] }];
    case 'pony':
      return [{
        g: 'h', id: 'sback', d: S_PONY_TAIL, fill: PAL.hair1, sil: true, line: PAL.hairLine,
        layers: [[2, 'M2 29 Q6 32.6 10 29 L10 36 L2 36 Z', PAL.hair2], [2, 'M8.6 14 Q6.8 22 8.6 31 L12 31 L12 12 Z', PAL.hair2], [0, 'M4.6 17 Q3.8 22 4.4 27 L5.0 27 Q4.6 22 5.3 17 Z', PAL.hair]],
        extra: `<path d="M7.4 12.6 Q5.0 19 6.0 29" stroke="${PAL.hairLine}" stroke-width="0.4" fill="none" stroke-linecap="round" opacity="0.6"/>`,
      }];
    case 'long':
      return [{
        g: 'h', id: 'sback', d: LS_BACK, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, stroke: LS_BACK_LINE,
        layers: [[1, 'M2 24 C6 27 10 27.4 15 27.2 L18 27 L18 46 L2 46 Z', PAL.hair1], [2, 'M11.6 26 C12.2 32 12.4 38 13.0 46 L18 46 L18 26 Z', PAL.hair2]],
        extra: `<path d="${LS_BACK_LINES}" fill="${PAL.hairLine}"/>`,
      }];
    default:
      return [{
        g: 'h', id: 'sback', d: S_BACK, fill: PAL.hair1, sil: true, line: PAL.hairLine,
        layers: [[2, 'M12.6 14 C12.0 24 12.8 34 15.0 46 L19 46 L19 14 Z', PAL.hair2]],
        extra: hairLines([[6.4, 18, 1.6, 20], [9.2, 22, 2.0, 18]]),
      }];
  }
}

// ---------------------------------------------------------------------
// 耳と尻尾（区切り4。形は earsTails.ts）
// ---------------------------------------------------------------------

/** いま描いている人の尻尾の種類（種族で決まる） */
let TAIL_KIND = 'fox';
/** 耳の大きさの倍率の中心（頭の座標。両耳の真ん中なので、左右反転してもずれない） */
const earScale = () => {
  // もともと大きな耳（狐・狼）は、人ごとの大きさの差を半分に（絵の上の端からはみ出さないように）
  const big = (EARS[LOOK.ear]?.k ?? 1) > 1;
  const k = big ? 1 + (LOOK.earSize - 1) * 0.5 : LOOK.earSize;
  return k === 1 ? '' : `translate(20 11) scale(${k}) translate(-20 -11)`;
};
const withTf = (a: string, b?: string) => [a, b].filter(Boolean).join(' ') || undefined;
/** 耳ごとの置き方: 上へのずらしと、付け根を中心にした大きさ */
const earOwnTf = (e: EarDef) => {
  const k = EAR_K_TEST ?? e.k;
  return [e.up ? `translate(0 ${-e.up})` : '', k && e.base ? `translate(${e.base[0]} ${e.base[1]}) scale(${k}) translate(${-e.base[0]} ${-e.base[1]})` : ''].filter(Boolean).join(' ');
};
/** 見比べ用: 狐と狼の耳の倍率を上書き（見本ページだけで使う） */
let EAR_K_TEST: number | undefined;
export function setEarKTest(k?: number) { EAR_K_TEST = k; }
/** 左右の耳を2つの部品に（左右反転を耳ごとの置き方の外にかける） */
const earPair = (p: Part): Part[] => [p, mirrored(p)];

/** 片耳の部品（表＝内側が見える / 裏＝外側だけ） */
function earPart(id: string, e: EarDef, o: { back?: boolean; far?: boolean; tf?: string; pair?: boolean }): Part {
  const layers: [number, string, string][] = [];
  const tip = PAL.earTip && e.tip ? e.tip : '';
  const dark = PAL.earTip || PAL.earDark;
  const front = !o.back && !o.far;
  if (!front) {
    if (o.back && e.shade) layers.push([2, e.shade, PAL.hair2]);
    if (e.dark) layers.push([3, (o.back && e.backDark) || e.dark, dark]);
    if (tip) layers.push([3, tip, PAL.earTip]);
  } else {
    // 塗る順: 毛の影 → 濃い範囲（内側の前なので縁取りになる）→ 内側 → 内側の影・溝・明るさ → 内側の毛
    if (e.shade) layers.push([1, e.shade, PAL.hair1]);
    if (e.dark) layers.push([3, e.dark, dark]);
    if (tip) layers.push([3, tip, PAL.earTip]);
    if (e.inner) layers.push([3, e.inner, PAL.earIn]);
    if (e.innerShade) layers.push([1, e.innerShade, PAL.earIn1]);
    if (e.groove) layers.push([1, e.groove, PAL.earIn1]);
    if (e.glow) layers.push([0, e.glow, PAL.earHi]);
    if (e.fur) layers.push([3, e.fur, PAL.furIn]);
  }
  let ex = '';
  if (front) {
    if (e.veins) ex += `<path d="${e.veins}" stroke="${PAL.earIn1}" stroke-width="0.22" fill="none" stroke-linecap="round" opacity="0.55"/>`;
    if (e.fur) ex += `<path d="${e.fur}" fill="none" stroke="${PAL.furLine}" stroke-width="0.25" stroke-linejoin="round"/>`;
    if (e.marks) ex += `<path d="${e.marks}" stroke="${e.droop ? PAL.hairSoft : PAL.skinLine}" stroke-width="0.35" fill="none" stroke-linecap="round"/>`;
    if (e.fluff) ex += e.droop
      ? `<path d="${e.fluff}" stroke="${PAL.hairHi}" stroke-width="0.5" fill="none" stroke-linecap="round"/>`
      : `<path d="${e.fluff}" stroke="#ffffff" stroke-width="0.4" fill="none" stroke-linecap="round" opacity="0.9"/>`;
    if (e.flap) ex += e.flap.trim().endsWith('Z')
      ? `<path d="${e.flap}" fill="${PAL.hair1}" stroke="${PAL.hairLine}" stroke-width="0.5" stroke-linejoin="round"/>`
      : `<path d="${e.flap}" fill="none" stroke="${PAL.hairSoft}" stroke-width="0.5" stroke-linecap="round"/>`;
  }
  if (e.fin) {
    // ヒレ: 毛色を明るくした色に、すじ。付け根の辺には線を引かない
    const c = LOOK.hairColor;
    return {
      g: 'h', id, d: e.d, fill: mix(c, 0xffffff, o.back || o.far ? 0.25 : 0.45), sil: true, pair: o.pair, line: PAL.hairLine,
      stroke: e.d.replace(/\s*Z\s*$/, ''), tf: withTf(o.tf ?? '', earOwnTf(e)),
      layers: e.shade ? [[1, e.shade, mix(c, 0xffffff, 0.2)]] : undefined,
      extra: e.marks ? `<path d="${e.marks}" stroke="${PAL.hair}" stroke-width="0.32" fill="none" stroke-linecap="round" opacity="0.9"/>` : undefined,
    };
  }
  if (e.horn) {
    // 角: 黒に近い紫（ドラリアは象牙色）。節の線と、上の光
    const H = e.bone ? BONE : HORN;
    const ls: [number, string, string][] = [];
    if (e.shade) ls.push([1, e.shade, H.dark]);
    return {
      g: 'h', id, d: e.d, fill: o.far ? H.dark : H.base, sil: true, pair: o.pair, line: H.line, tf: withTf(o.tf ?? '', earOwnTf(e)), layers: ls,
      extra: e.marks ? `<path d="${e.marks}" stroke="${H.line}" stroke-width="0.3" fill="none" stroke-linecap="round" opacity="0.8"/>` : undefined,
    };
  }
  if (e.skin) {
    // 肌の耳: 影と内側のくぼみを肌の影の色で。付け根の辺には線を引かない
    const ls: [number, string, string][] = [];
    if (e.shade) ls.push([1, e.shade, PAL.skin1]);
    if (front && e.inner) ls.push([3, e.inner, mix(LOOK.skin, 0xd06048, 0.14)]);
    return {
      g: 'h', id, d: e.d, fill: o.back || o.far ? PAL.skin1 : PAL.skin, sil: true, pair: o.pair, line: PAL.skinLine,
      stroke: e.d.replace(/\s*Z\s*$/, ''), tf: withTf(o.tf ?? '', earOwnTf(e)), layers: ls,
    };
  }
  return {
    g: 'h', id, d: e.d, fill: o.back || o.far ? PAL.hair1 : PAL.hair, sil: true, pair: o.pair, line: PAL.hairLine, tf: withTf(o.tf ?? '', earOwnTf(e)),
    layers, extra: ex || undefined,
  };
}

/** 耳からはみ出す飾り毛（狐の耳毛・猫の先の房毛）。耳の手前に、切り抜かずに描く */
function earTuft(id: string, e: EarDef, o: { tf?: string; pair?: boolean }): Part[] {
  if (!e.tuft) return [];
  const lynx = e.tuft.length < 80;
  return [{
    g: 'h', id, d: e.tuft, fill: lynx ? PAL.hair1 : PAL.furIn, pair: o.pair, line: lynx ? PAL.hairLine : PAL.furLine, lw: 0.3,
    tf: withTf(o.tf ?? '', earOwnTf(e)),
  }];
}

/** 正面の耳。over=false: 立ち耳（頭の髪の後ろ）、over=true: 垂れ耳（頭の髪の上） */
function earsFront(over: boolean): Part[] {
  const e = EARS[LOOK.ear] ?? EARS.fox;
  if (!!e.droop !== over) return [];
  if (LOOK.ear === 'rabbitHalf') {
    return [
      earPart('earL', EARS.rabbit, { tf: earScale() }),
      earPart('earR', EARS.rabbitBent, { tf: withTf(earScale() ?? '', MIR) }),
    ];
  }
  return [...earPair(earPart('ear', e, { tf: earScale() })), ...earTuft('tuft', e, { tf: earScale() }).flatMap(earPair)];
}

/** 後ろ姿の耳（外側だけ。少し濃い） */
function earsBack(over: boolean): Part[] {
  const e = EARS[LOOK.ear] ?? EARS.fox;
  // 肌の耳（エルフ）は後ろ姿では頭の髪の奥（髪の上だと角に見える）
  if ((!!e.droop && !e.skin && !e.fin) !== over) return [];
  if (LOOK.ear === 'rabbitHalf') {
    return [
      earPart('earL', EARS.rabbitBent, { back: true, tf: earScale() }),
      earPart('earR', EARS.rabbit, { back: true, tf: withTf(earScale() ?? '', MIR) }),
    ];
  }
  return earPair(earPart('ear', e, { back: true, tf: earScale() }));
}

/** 横向きの手前の立ち耳を頭の髪の上に描く（耳/頭/耳）。false で頭の髪の後ろ（前のやり方） */
const SIDE_EAR_OVER = true;
/** 道の最初の点と、閉じる前の最後の点（耳の付け根の辺の両端） */
function baseEnds(d: string): [number, number, number, number] {
  const n = (d.replace(/\s*Z\s*$/, '').match(NUM) ?? []).map(Number);
  return [n[0], n[1], n[n.length - 2], n[n.length - 1]];
}
/**
 * 頭の髪の上に描く耳: 付け根の辺に線を引かず（閉じない線）、付け根に向かって透明にして頭の髪になじませる。
 * 透明にする向きは、付け根の辺の真ん中から耳の形の中心へ
 */
function earOverHair(p: Part, e: EarDef): Part {
  const [x0, y0, x1, y1] = baseEnds(e.d);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const n = (e.d.match(NUM) ?? []).map(Number);
  let cx = 0, cy = 0;
  for (let i = 0; i + 1 < n.length; i += 2) { cx += n[i]; cy += n[i + 1]; }
  cx /= n.length / 2; cy /= n.length / 2;
  const len = Math.hypot(cx - mx, cy - my) || 1;
  const ux = (cx - mx) / len, uy = (cy - my) / len;
  const [a, b] = SIDE_EAR_FADE;
  return { ...p, stroke: p.stroke ?? p.d.replace(/\s*Z\s*$/, ''), fade: [mx + ux * a, my + uy * a, mx + ux * b, my + uy * b] };
}
/** 付け根から [不透明になる距離, 透明になる距離]（頭の座標） */
const SIDE_EAR_FADE = [3.0, 1.0];

/** 横向きの耳。far=奥の耳（濃く、頭の後ろ）。over=垂れ耳（頭の髪の上） */
const sideEarDef = () => EARS[LOOK.ear === 'rabbitHalf' ? 'rabbit' : LOOK.ear] ?? EARS.fox;
function earsSide(over: boolean, far: boolean): Part[] {
  const key = LOOK.ear === 'rabbitHalf' ? (far ? 'rabbitBent' : 'rabbit') : LOOK.ear;
  const e = EARS[key] ?? EARS.fox;
  if (!!e.droop !== over) return [];
  // 垂れ耳の奥の耳は頭に隠れる
  if (e.droop && far) return [];
  // 折れ耳は付け根の真ん中で左右反転（折れた先が前へ）
  const [bx0, , bx1] = baseEnds(e.d);
  const flip = e.sideFlip ? `translate(${fx(bx0 + bx1)} 0) scale(-1 1)` : '';
  const tf = withTf(withTf(far ? earSideFarTf(e) : earSideTf(e), earScale()) ?? '', flip);
  return [earPart(far ? 'earF' : 'earN', e, { far, tf }), ...(far ? [] : earTuft('tuftN', e, { tf }))];
}

/** 尻尾（正面の形。横向き・後ろは tf でずらす） */
function tailPart(): Part {
  const t = TAILS[TAIL_KIND] ?? TAILS.fox;
  const layers: [number, string, string][] = [[1, t.shade, PAL.hair1]];
  if (t.shade2) layers.push([2, t.shade2, PAL.hair2]);
  if (t.hi) layers.push([0, t.hi, PAL.hairHi]);
  if (t.tip && TAIL_KIND === 'fox') layers.push([3, t.tip, PAL.tipW]);
  if (t.tipShade && TAIL_KIND === 'fox') layers.push([3, t.tipShade, PAL.tipW1]);
  // 悪魔の尻尾は角と同じ黒に近い紫
  if (TAIL_KIND === 'devil') {
    return { g: 'b', id: 'tail', d: t.d, fill: HORN.base, sil: true, line: HORN.line, lw: 0.4, layers: [[1, t.shade, HORN.dark]] };
  }
  // 竜の尻尾は鱗の色。腹側は明るい腹の板（節のすじ）、背は鱗の模様
  if (TAIL_KIND === 'dragon') {
    return { g: 'b', id: 'tail', d: t.d, fill: SCALE, sil: true, line: PAL.hairLine, lw: 0.45,
      extra: scaleRect('b') + `<path d="${t.shade}" fill="${FUR.belly1}"/>` };
  }
  // 鼠の尻尾は毛のない桃色の皮膚（肌の色から）
  if (TAIL_KIND === 'mouse') {
    const c = LOOK.skin;
    return { g: 'b', id: 'tail', d: t.d, fill: mix(c, 0xe08a98, 0.35), sil: true, line: mix(c, 0x6a1830, 0.55), lw: 0.4,
      layers: [[1, t.shade, mix(c, 0xc0606e, 0.45)], [3, t.bands!, mix(c, 0xa04858, 0.5)]] };
  }
  // 兎のぽんぽんは毛色をうすくした色
  if (TAIL_KIND === 'rabbit') {
    // 毛皮の種族は胸の毛と同じく白っぽいぽんぽん
    const c = LOOK.hairColor, w = SPA.fur ? 0.8 : 0.55;
    return { g: 'b', id: 'tail', d: t.d, fill: mix(c, 0xffffff, w), sil: true, line: PAL.hairLine, layers: [[1, t.shade, mix(c, 0xffffff, w - 0.3)], [0, t.hi!, '#ffffff']] };
  }
  return {
    id: 'tail', d: t.d, fill: PAL.hair, sil: true, line: PAL.hairLine, g: 'b', layers,
    extra: t.lines ? `<path d="${t.lines}" stroke="${PAL.hairLine}" stroke-width="0.5" fill="none" stroke-linecap="round" opacity="0.7"/>` : undefined,
  };
}

function parts(): Part[] {
  return [
    tailPart(),
    ...hairFrontBehind(),
    {
      g: 'b', id: 'leg', d: LEG, fill: PAL.skin, sil: true, pair: true, line: PAL.skinLine,
      layers: [
        [1, 'M18.0 40 Q18.4 46 17.6 52 L21 52 L21 40 Z', PAL.skin1],
        [3, SOCK, PAL.cloth],
        [3, 'M17.6 46 Q18 50 17.4 54 L21 54 L21 45.6 Z', PAL.cloth1],
        [3, 'M12.8 46.2 Q16.6 47.2 20 46.0 L20 47.2 Q16.6 48.4 12.8 47.4 Z', PAL.cloth2],
        [0, 'M15.4 48.0 Q16.3 50 16.8 51.8 L17.2 51.8 Q16.8 50 16.0 48.0 Z', PAL.clothHi],
      ],
    },
    { g: 'b', id: 'shoe', d: SHOE, fill: PAL.cloth1, sil: true, pair: true, layers: [[0, 'M16.4 52.1 Q16.9 51.8 17.5 52.1 L17.3 52.6 L16.4 52.8 Z', PAL.clothHi]] },
    {
      g: 'b', id: 'dress', d: DRESS, fill: PAL.cloth, sil: true,
      layers: [
        [1, 'M20.4 32 Q22.6 37 23.2 43.4 L28 43 L28 28 L23.6 28 Z', PAL.cloth1],
        [1, 'M10 40.4 Q20 42.4 30 40.4 L30 46 L10 46 Z', PAL.cloth1],
        [2, 'M15.6 38.4 Q20 39.6 24.4 38.4 L24.4 39.8 Q20 41.0 15.6 39.8 Z', PAL.cloth2],
        [2, 'M17.4 39 L16.2 43.6 L17.8 43.6 Z M22.4 39 L23.4 43.6 L21.8 43.6 Z', PAL.cloth2],
        [0, 'M14.4 31.2 Q15.6 30 17 30 L15.8 31.6 Z', PAL.clothHi],
        [2, 'M14.4 34.6 Q17.2 36.2 19.6 35.0 Q17.6 37.0 14.8 36.0 Z M25.6 34.6 Q22.8 36.2 20.4 35.0 Q22.4 37.0 25.2 36.0 Z', PAL.cloth2],
        [0, 'M15.6 32.6 Q16.8 32.0 17.8 32.6 Q16.6 32.8 16.0 33.6 Z M24.4 32.6 Q23.2 32.0 22.2 32.6 Q23.4 32.8 24.0 33.6 Z', PAL.clothHi],
        [3, 'M10 41.6 Q20 43.6 30 41.6 L30 46 L10 46 Z', PAL.accent],
      ],
      extra: `<path d="M15.2 38.4 Q20 39.6 24.8 38.4" stroke="${PAL.accent}" stroke-width="0.9" fill="none"/>`,
    },
    { g: 'b', id: 'neck', d: NECK, fill: PAL.skin1, sil: false, line: PAL.skinLine },
    {
      g: 'b', id: 'collar', d: COLLAR, fill: PAL.white,
      layers: [[1, 'M20 32.6 L22 29.4 L23.6 29.4 L20.6 34.4 Z', PAL.white1]],
    },
    {
      g: 'h', id: 'face', d: mf(FACE, FACE_M), fill: PAL.skin, sil: true, line: PAL.skinLine,
      layers: [
        [1, traced() ? bangShadow(traced()!.bangF) : HAIR_STYLE === 'long' ? bangShadow(L_BANG_F) : BANG_SHADOW, PAL.skin1],
        [2, 'M14 26.6 Q20 29.8 26 26.6 L26 30 L14 30 Z', PAL.skin1],
      ],
    },
    ...earsFront(false),
    ...hairFrontLock(),
    ...ahoge(AHO_F),
    traced() ? frontTop(traced()!) : HAIR_STYLE === 'long' ? {
      g: 'h', id: 'htop', d: withBang(LF_FRONT, L_BANG_F, false), fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, stroke: withBang(LF_EDGE, L_BANG_F, false),
      layers: [
        // 影: 右側と、横の髪の顔の側
        [1, 'M24 6 C30 8 33 13 31.6 22 L27.6 22 Q29.2 13 24 6 Z', PAL.hair1],
        [1, 'M27.6 20 C27.4 26 27.0 32 27.2 40 L26 40 L26 20 Z M12.4 20 C12.6 26 13.0 32 12.8 40 L14 40 L14 20 Z', PAL.hair1],
        // 頭の丸みの光の輪と、左の横髪の光
        [0, shineDashes(20, 6.2, 10.4, 3.2), PAL.hairHi],
        [0, 'M9.0 21 Q8.6 25 9.2 29 L9.8 29 Q9.3 25 9.6 21 Z', PAL.hairHi],
      ],
      extra: `${bangLines(L_BANG_F, false)}<path d="${L_FRONT_SEAM}" fill="none" stroke="${PAL.hairSoft}" stroke-width="0.7"/>`,
    } : {
      g: 'h', id: 'htop', d: HAIR_TOP, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, stroke: HAIR_TOP_LINE,
      layers: [
        // 影: 右側
        [1, 'M24 6 C30 8 33 13 31.6 22 L27.6 22 Q29.2 13 24 6 Z', PAL.hair1],
        // 光: 頭の丸みに沿った短い縦の点線
        [0, shineDashes(20, 6.2, 10.4, 3.2), PAL.hairHi],
      ],
      extra: hairLines([[16.4, 7.6, -1.6, 11], [23.6, 7.6, 1.6, 11], [20.0, 7.0, 0, 11.6]]),
    },
    ...earsFront(true),
    ...hairFrontOver(),
  ];
}

// ---------------------------------------------------------------------
// 顔と目（区切り2）。目の形7種・口4種・寝顔。基準絵の目は共通の土台（どの種類にも当てない）
// ---------------------------------------------------------------------

/**
 * 目の形の決めごと（基準絵の目からの差）。
 * tilt: 目尻（外側）を下げる量（負で上げる）/ open: 上まぶたを上げる量（負で大きく開く）/ flat: 上まぶたを平らに（ジト目）
 * bot: 下の縁を下げる / irisK: 虹彩の大きさ / lash: まつ毛の太さ / flick: 目尻のはねの向き / hi: 光 / brow: まゆ [目尻側, 山, 目頭側] の上下
 */
interface EyeSpec {
  tilt?: number; open?: number; flat?: number; bot?: number; irisK?: number; lash?: number;
  flick?: [number, number]; hi?: 'dot' | 'big' | 'star' | 'small'; brow?: [number, number, number];
  /** 閉じた目: up = 笑ったような ∩（細目）、down = 寝顔の ∪ */
  closed?: 'up' | 'down';
  /** 切れ長: 目尻を外へのばす量（男性） */
  long?: number;
}
/**
 * 目全体の「キリッと」の調整（参考の絵: 上まぶたが平らで太く、縦に少し細い切れ長）。
 * o/t/i: 目尻・山・目頭の上まぶたの高さ、b: 下の縁を上げる量、lash: まつ毛の帯の下の縁の厚み
 */
const KIRI = { o: 21.5, t: 21.0, i: 21.5, b: 0.4, lash: 0.75 };
const EYE_SPECS: Record<string, EyeSpec> = {
  round: { open: -0.5, bot: 0.15, irisK: 1.1, lash: 0.85, flick: [-0.7, -0.3], hi: 'big', brow: [0.1, -0.4, 0] },
  tare: { tilt: 0.9, open: -0.2, bot: 0.1, flick: [-1.0, 0.8], hi: 'dot', brow: [0.8, 0, -0.2] },
  tsuri: { tilt: -1.0, lash: 1.1, flick: [-1.3, -0.9], hi: 'dot', brow: [-0.8, 0, 0.35] },
  jito: { flat: 1, lash: 1.15, flick: [-0.9, -0.2], hi: 'small', brow: [0.45, 0.5, 0.45] },
  sparkle: { open: -0.5, bot: 0.15, irisK: 1.1, lash: 0.85, flick: [-0.7, -0.3], hi: 'star', brow: [0.1, -0.4, 0] },
  normal: { open: 0.35, lash: 0.8, flick: [-0.6, -0.2], hi: 'dot', brow: [0, 0, 0] },
  hoso: { closed: 'up', brow: [0.1, -0.2, 0] },
};
let LOOK: PawnLook;
let SLEEP = false;
/**
 * 男性の目（区切り6-2）: 形の種類はそのままで、まつ毛を細く・目尻のはねを小さく、虹彩を少し小さく、目を少し細く。
 * まゆは太く濃く、少し低くまっすぐに
 */
function maleEye(sp: EyeSpec): EyeSpec {
  if (sp.closed) return sp;
  const [fx, fy] = sp.flick ?? [-1.0, -0.5];
  // 切れ長: 目尻を外へのばし、縦を細く（上まぶたを下げ、下の縁を上げる）、目尻を少し上げ、はねは横へ長く
  return {
    ...sp, long: 0.9, lash: (sp.lash ?? 1) * 0.8, flick: [fx * 0.9 - 0.3, fy * 0.4 - 0.15], irisK: (sp.irisK ?? 1) * 0.9,
    open: (sp.open ?? 0) + 0.65, bot: (sp.bot ?? 0) - 0.45, tilt: (sp.tilt ?? 0) - 0.35, hi: sp.hi === 'big' ? 'dot' : sp.hi,
  };
}
const eyeSpec = (): EyeSpec => {
  const sp = SLEEP ? { ...(EYE_SPECS[LOOK.eyes] ?? {}), closed: 'down' as const } : EYE_SPECS[LOOK.eyes] ?? EYE_SPECS.round;
  return MALE ? maleEye(sp) : sp;
};
/** まゆの線（男性は太く濃く、少し低く） */
const browSt = () => (MALE ? `stroke="${PAL.hairLine}" stroke-width="${n2(0.62 * (SPA.brow ?? 1))}" fill="none" stroke-linecap="round" opacity="0.95"` : `stroke="${PAL.hairLine}" stroke-width="${n2(0.4 * (SPA.brow ?? 1))}" fill="none" stroke-linecap="round" opacity="${SPA.brow ? 0.85 : 0.7}"`);
const browDy = () => (MALE ? 0.35 : 0);
const n2 = (v: number) => v.toFixed(2);

/** 光の点（虹彩の上に置く。star は4つ角の星） */
function eyeHi(sp: EyeSpec, x: number, y: number, k = 1): string {
  const star = (cx: number, cy: number, r: number) => `<path d="M${n2(cx)} ${n2(cy - r)} Q${n2(cx + r * 0.18)} ${n2(cy - r * 0.18)} ${n2(cx + r)} ${n2(cy)} Q${n2(cx + r * 0.18)} ${n2(cy + r * 0.18)} ${n2(cx)} ${n2(cy + r)} Q${n2(cx - r * 0.18)} ${n2(cy + r * 0.18)} ${n2(cx - r)} ${n2(cy)} Q${n2(cx - r * 0.18)} ${n2(cy - r * 0.18)} ${n2(cx)} ${n2(cy - r)} Z" fill="#ffffff"/>`;
  const dot = (cx: number, cy: number, r: number) => `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r * k)}" fill="#ffffff"/>`;
  // 光は下半分に置く（参考の絵）。大きい光は目頭側の下、小さい光は目尻側の下
  switch (sp.hi) {
    case 'big': return dot(x + 0.85, y + 0.9, 0.55) + dot(x - 0.95, y + 1.45, 0.28);
    case 'star': return star(x + 0.8, y + 0.85, 0.9 * k) + dot(x - 0.95, y + 1.45, 0.28) + star(x - 0.5, y + 0.2, 0.38 * k);
    case 'small': return dot(x + 0.85, y + 0.95, 0.34) + dot(x - 0.95, y + 1.45, 0.2);
    default: return dot(x + 0.85, y + 0.9, 0.42) + dot(x - 0.95, y + 1.45, 0.22);
  }
}

/** 虹彩の大きさ（参考の絵: 虹彩は目の幅の半分くらいで、左右に白目が見える） */
const IRIS_K0 = 0.8;
/** 黒目の大きさ（種族で変える） */
let IRIS_K = IRIS_K0;
/**
 * 虹彩（縦長の瞳孔）。白目で切り取る。参考の絵のように明暗の差を強く:
 * 上は黒に近い濃い色を広く、真ん中は鮮やかな色、下にかけて明るく、縁は濃い
 */
function iris(x: number, y: number, rx: number, ry: number, pr: number): string {
  const yc = y + 0.3;
  return `<ellipse cx="${n2(x)}" cy="${n2(yc)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="${PAL.iris}"/>`
    + `<ellipse cx="${n2(x)}" cy="${n2(yc + ry * 0.45)}" rx="${n2(rx * 0.8)}" ry="${n2(ry * 0.42)}" fill="${PAL.irisHi}" opacity="0.9"/>`
    + `<path d="M${n2(x - rx - 0.1)} ${n2(yc - ry * 0.05)} Q${n2(x)} ${n2(yc - ry * 0.45 + ry * 0.75)} ${n2(x + rx + 0.1)} ${n2(yc - ry * 0.05)} L${n2(x + rx + 0.1)} ${n2(y - 4)} L${n2(x - rx - 0.1)} ${n2(y - 4)} Z" fill="${PAL.iris1}"/>`
    + `<path d="M${n2(x - rx - 0.1)} ${n2(yc - ry * 0.45)} Q${n2(x)} ${n2(yc + ry * 0.05)} ${n2(x + rx + 0.1)} ${n2(yc - ry * 0.45)} L${n2(x + rx + 0.1)} ${n2(y - 4)} L${n2(x - rx - 0.1)} ${n2(y - 4)} Z" fill="${PAL.iris2}"/>`
    + (SPA.slit
      // 猫: 縦長の細い瞳孔（上下がとがったレンズの形）
      ? `<path d="M${n2(x)} ${n2(yc - ry * 0.86)} Q${n2(x + pr * 0.9)} ${n2(yc)} ${n2(x)} ${n2(yc + ry * 0.7)} Q${n2(x - pr * 0.9)} ${n2(yc)} ${n2(x)} ${n2(yc - ry * 0.86)} Z" fill="${PAL.iris2}"/>`
      : `<ellipse cx="${n2(x)}" cy="${n2(yc - 0.1)}" rx="${n2(pr)}" ry="${n2(ry * 0.62)}" fill="${PAL.iris2}"/>`)
    + `<ellipse cx="${n2(x)}" cy="${n2(yc)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="none" stroke="${PAL.iris2}" stroke-width="0.45"/>`;
}

/**
 * 目（正面の左の目。右は左右反転）。点は 目尻 O・上まぶたの山 T・目頭 I・下の縁 B1/Bm/B2 で、形ごとに動かす。
 * 基準: O(13.0 21.6) T(16 20.4) I(18.9 21.4)、下 I→(19.2 24.6)→(16.2 25.4)→(13.2 25.0)→O
 */
function eye(id: string): string {
  const sp = eyeSpec();
  const cx = 16.0, cy = 22.8;
  const [bo, ba, bi] = sp.brow ?? [0, 0, 0];
  const bd = browDy(); const bf = MALE ? 0.5 : 1;
  const brow = `<path d="M13.4 ${n2(19.0 + bo + bd)} Q15.6 ${n2(18.2 + ba * bf + bd + (MALE ? 0.3 : 0))} 17.9 ${n2(18.8 + bi + bd)}" ${browSt()}/>`;
  if (sp.closed) {
    const d = sp.closed === 'up' ? 'M13.0 23.2 Q16 21.0 18.9 22.8' : 'M13.0 22.4 Q16 24.6 18.9 22.6';
    const flick = sp.closed === 'up' ? 'M13.0 23.2 L11.9 22.9 L12.9 23.9 Z' : 'M13.0 22.4 L11.8 22.0 L12.7 23.1 Z';
    const lashes = sp.closed === 'down' ? `<path d="M14.0 23.3 l-0.4 0.7 M15.4 23.8 l-0.2 0.7" stroke="${INK}" stroke-width="0.35" stroke-linecap="round"/>` : '';
    return `<path d="${d}" stroke="${INK}" stroke-width="0.75" fill="none" stroke-linecap="round"/><path d="${flick}" fill="${INK}"/>${lashes}${brow}`;
  }
  const tilt = sp.tilt ?? 0, open = sp.open ?? 0, flat = sp.flat ?? 0, bot = sp.bot ?? 0, lash = sp.lash ?? 1;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const lg = sp.long ?? 0;
  const O = [13.0 - lg, lerp(KIRI.o + open * 0.35 + tilt, 22.4, flat)];
  const T = [16.0 - lg * 0.3, lerp(KIRI.t + open, 22.3, flat)];
  const I = [18.9, lerp(KIRI.i + open * 0.35, 22.2, flat)];
  const B1 = [19.2, 24.6 - KIRI.b + bot], Bm = [16.2 - lg * 0.4, 25.4 - KIRI.b + bot], B2 = [13.2 - lg * 0.8, 25.0 - KIRI.b + bot + tilt * 0.5];
  const white = `M${n2(O[0])} ${n2(O[1])} Q${n2(T[0])} ${n2(T[1])} ${n2(I[0])} ${n2(I[1])} Q${n2(B1[0])} ${n2(B1[1])} ${n2(Bm[0])} ${n2(Bm[1])} Q${n2(B2[0])} ${n2(B2[1])} ${n2(O[0])} ${n2(O[1])} Z`;
  const k = sp.irisK ?? 1;
  const [fx, fy] = sp.flick ?? [-1.0, -0.5];
  const lw = 0.8 * lash;
  return [
    `<path d="${white}" fill="#ffffff"/>`,
    `<clipPath id="${id}"><path d="${white}"/></clipPath><g clip-path="url(#${id})">`,
    iris(cx, cy + bot * 0.4, 2.05 * k * IRIS_K, 2.6 * k * IRIS_K, 0.5 * k * IRIS_K),
    `</g>`,
    eyeHi(sp, cx, cy + bot * 0.4),
    // 上まつ毛（上まぶたに沿う太い帯。目尻をはねる）と、まぶたの影
    `<path d="M${n2(O[0] - 0.6)} ${n2(O[1] + 0.3)} Q${n2(T[0] - 0.4)} ${n2(T[1] - lw)} ${n2(I[0] + 0.5)} ${n2(I[1] - 0.4)} L${n2(I[0] + 0.1)} ${n2(I[1] + 0.5)} Q${n2(T[0] - 0.2)} ${n2(T[1] + KIRI.lash)} ${n2(O[0] + 0.2)} ${n2(O[1] + 1.1)} Z" fill="${INK}"/>`,
    // 目頭の小さな切れ込み（キリッと見せる）
    `<path d="M${n2(I[0] + 0.05)} ${n2(I[1] + 0.5)} l0.25 0.7" stroke="${INK}" stroke-width="0.32" stroke-linecap="round"/>`,
    `<path d="M${n2(O[0] - 0.6)} ${n2(O[1] + 0.3)} L${n2(O[0] - 0.6 + fx)} ${n2(O[1] + 0.3 + fy)} L${n2(O[0] - 0.2)} ${n2(O[1] + 1.2)} Z" fill="${INK}"/>`,
    `<path d="M${n2(O[0] + 0.4)} ${n2(O[1] + 0.6)} Q${n2(T[0])} ${n2(T[1] + 0.8)} ${n2(I[0] - 0.1)} ${n2(I[1] + 0.4)}" stroke="#5a3a50" stroke-width="0.35" fill="none" opacity="0.5"/>`,
    // ジト目はまぶたの上にしわ
    flat > 0 ? `<path d="M13.6 ${n2(21.2)} Q16 ${n2(20.6)} 18.4 ${n2(21.0)}" stroke="${PAL.skinLine}" stroke-width="0.3" fill="none" stroke-linecap="round" opacity="0.6"/>` : '',
    // 下まつ毛（目尻側だけの短い濃い線）と、下の縁のうすい線
    `<path d="M${n2(B2[0] + 1.2)} ${n2(B2[1])} Q${n2(Bm[0])} ${n2(Bm[1] + 0.3)} ${n2(B1[0] - 1.0)} ${n2(B1[1])}" stroke="${PAL.skinLine}" stroke-width="0.25" fill="none" stroke-linecap="round" opacity="0.6"/>`,
    MALE ? '' : `<path d="M${n2(O[0] + 0.1)} ${n2(O[1] + 1.4 + (B2[1] - O[1]) * 0.25)} Q${n2(B2[0] + 0.1)} ${n2(B2[1] - 0.1)} ${n2(B2[0] + 1.5)} ${n2(B2[1] + 0.15)}" stroke="${INK}" stroke-width="0.38" fill="none" stroke-linecap="round"/>`,
    // 二重まぶたの細い線（上まつ毛の上に並ぶ）
    flat > 0 ? '' : `<path d="M${n2(O[0] + 0.5)} ${n2(O[1] - 0.6)} Q${n2(T[0] - 0.3)} ${n2(T[1] - lw - 0.9)} ${n2(I[0] - 0.6)} ${n2(I[1] - 1.0)}" stroke="${INK}" stroke-width="0.25" fill="none" stroke-linecap="round" opacity="0.85"/>`,
    brow,
  ].join('');
}

/** 顔の中の配置（目の中心の x・目の大きさ・口を下げる量） */
const FACE_LAYOUT = { eyeX: 15.6, eyeK: 0.76, mouthDy: 0.5 };
/** 口（正面）。微笑み・無表情・猫口・ぽかん */
/** 口の端の小さな牙（種族。口を開けていないとき） */
const fang = (x: number, y: number) => (SPA.fang && !SLEEP && LOOK.mouth !== 'o'
  ? `<path d="M${n2(x - 0.32)} ${n2(y)} L${n2(x + 0.32)} ${n2(y)} L${n2(x)} ${n2(y + 0.75)} Z" fill="#ffffff" stroke="${PAL.skinLine}" stroke-width="0.18" stroke-linejoin="round"/>` : '');
function mouth(): string {
  if (SPA.nose) return catNose(20, 25.7, false, SPA.nose === 'rabbit' ? 0.8 : 1) + catMouth() + fang(20.75, 26.85);
  return mouth0() + fang(20.75, 26.85);
}
/** 動物の鼻（猫・兎は桃色、狐・犬は黒）。side=横向き */
const catNose = (x: number, y: number, side = false, k = 1) => {
  const fill = SPA.nose === 'fox' || SPA.nose === 'dog' ? '#2e2226' : '#f08a98';
  const d = side
    ? `M${n2(x - 0.3)} ${n2(y - 0.35)} Q${n2(x + 0.5)} ${n2(y - 0.4)} ${n2(x + 0.45)} ${n2(y)} Q${n2(x + 0.1)} ${n2(y + 0.4)} ${n2(x - 0.3)} ${n2(y + 0.1)} Z`
    : `M${n2(x - 0.55 * k)} ${n2(y - 0.3 * k)} Q${n2(x)} ${n2(y - 0.5 * k)} ${n2(x + 0.55 * k)} ${n2(y - 0.3 * k)} Q${n2(x + 0.3 * k)} ${n2(y + 0.25 * k)} ${n2(x)} ${n2(y + 0.35 * k)} Q${n2(x - 0.3 * k)} ${n2(y + 0.25 * k)} ${n2(x - 0.55 * k)} ${n2(y - 0.3 * k)} Z`;
  return `<path d="${d}" fill="${fill}" stroke="${PAL.skinLine}" stroke-width="0.2" stroke-linejoin="round"/>`;
};
/** 猫の口: 鼻から下へ短い線と ω（ぽかん・眠りはそのまま） */
function catMouth(): string {
  const m = SLEEP ? 'flat' : LOOK.mouth;
  if (m === 'o' || m === 'flat') return mouth0();
  const st = `stroke="${PAL.skinLine}" stroke-width="0.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  // 兎は 人 の形（鼻から下りて左右へ）
  if (SPA.nose === 'rabbit') return `<path d="M20 25.95 L20 26.45 M19.2 26.95 Q19.75 26.85 20 26.45 Q20.25 26.85 20.8 26.95" ${st}/>`;
  return `<path d="M20 26.05 L20 26.5 M18.95 26.35 Q19.45 27.1 20 26.5 Q20.55 27.1 21.05 26.35" ${st}/>`;
}
function mouth0(): string {
  const st = `stroke="${PAL.skinLine}" stroke-width="0.45" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  switch (SLEEP ? 'flat' : LOOK.mouth) {
    case 'flat': return `<path d="M19.3 26.8 L20.7 26.8" ${st}/>`;
    case 'cat': return `<path d="M18.9 26.5 Q19.45 27.3 20 26.7 Q20.55 27.3 21.1 26.5" ${st}/>`;
    case 'o': return `<ellipse cx="20" cy="26.9" rx="0.55" ry="0.7" fill="${PAL.mouth}" stroke="${PAL.skinLine}" stroke-width="0.35"/>`;
    default: return `<path d="M19.0 26.6 Q20 27.3 21.0 26.6" ${st}/>`;
  }
}

/** 猫のひげ（正面。ほおから外へ3本ずつ。顔の輪郭の外まで少し出る） */
const WHISKER = 'M14.6 25.6 Q12.4 25.0 9.6 24.8 M14.6 26.3 Q12.2 26.2 9.4 26.6 M14.8 27.0 Q12.8 27.4 10.4 28.4';
const whiskers = () => `<path d="${WHISKER} ${mirX(WHISKER)}" stroke="${PAL.hairLine}" stroke-width="0.22" fill="none" stroke-linecap="round" opacity="0.75"/>`;
/** 横向きのひげ（鼻の横から後ろへ） */
const S_WHISKER = 'M27.6 25.9 Q29.4 25.2 31.4 25.0 M27.8 26.4 Q29.6 26.3 31.6 26.6 M27.6 26.9 Q29.2 27.4 30.8 28.2';

function faceParts(): string {
  // 目は参考の絵のように 間を広く（目と目の間がほぼ目1つ分）・少し小さく。口は少し下
  // 男性は切れ長で目尻が外へのびるので、目を少し内へ寄せる（横の髪にかからないように）
  const big = (s: string) => `<g transform="translate(${FACE_LAYOUT.eyeX + (MALE ? 0.35 : 0)} 22.2) scale(${FACE_LAYOUT.eyeK}) translate(-16 -22.8)">${s}</g>`;
  const right = `<g transform="${MIR}">${big(eye('eyeCR'))}</g>`;
  return big(eye('eyeC')) + right
    // ほお
    // ほお（参考の絵に合わせて うすく・斜線なし）
    + `<ellipse cx="13.6" cy="25.8" rx="1.5" ry="0.7" fill="${PAL.blush}" opacity="${MALE ? 0.1 : 0.22}"/><ellipse cx="26.4" cy="25.8" rx="1.5" ry="0.7" fill="${PAL.blush}" opacity="${MALE ? 0.1 : 0.22}"/>`
    + `<g transform="translate(0 ${FACE_LAYOUT.mouthDy})">${mouth()}</g>`
    + (SPA.whiskers ? whiskers() : '');
}


// =====================================================================
// 後ろ向き
// =====================================================================


function backParts(nude: boolean): Part[] {
  const f = nude ? nudeParts(parts()) : parts();
  const get = (id: string) => f.find((p) => p.id === id)!;
  const out: Part[] = [get('leg'), get(nude ? 'foot' : 'shoe')];
  if (nude) {
    out.push({
      ...get('body'),
      // 後ろ姿: 胸の影はなし。お尻の下の線と、背中の影
      layers: MALE ? [
        [1, wide('M21.8 30 Q24.4 34.6 23.8 38.0 Q25.4 40.4 25.2 44.6 Q24.8 46.6 24.0 48.6 L28 48.6 L28 29 Z'), PAL.skin1],
        // 肩甲骨の下の影と、お尻の下の影（小さめ）
        [1, wide('M15.4 34.2 Q17 35.2 18.6 34.4 Q17 35.8 15.6 35.0 Z M24.6 34.2 Q23 35.2 21.4 34.4 Q23 35.8 24.4 35.0 Z'), PAL.skin1],
        [1, wide('M15.0 43.0 Q17.4 44.4 19.8 43.6 L19.8 44.6 Q17.4 45.4 15.2 44.2 Z M25.0 43.0 Q22.6 44.4 20.2 43.6 L20.2 44.6 Q22.6 45.4 24.8 44.2 Z'), PAL.skin1],
        [0, wide('M14.2 31.2 Q15.6 30.2 17.4 30.3 Q15.8 31.0 14.9 32.4 Z'), PAL.skinHi],
        // 背骨のくぼみ（うすく）
        [1, 'M19.8 32.0 Q19.7 36 19.85 40.0 L20.15 40.0 Q20.3 36 20.2 32.0 Z', PAL.skin1],
      ] : [
        [1, wide('M21.6 30 Q24.2 34.6 23.6 37.8 Q26.6 40.4 26.0 44.6 Q25.4 46.6 24.0 48.6 L28 48.6 L28 29 Z'), PAL.skin1],
        [1, wide('M14.4 43.6 Q17 45.6 19.8 44.4 L19.8 45.6 Q17 46.6 14.8 45.2 Z M25.6 43.6 Q23 45.6 20.2 44.4 L20.2 45.6 Q23 46.6 25.2 45.2 Z'), PAL.skin1],
        [0, wide('M14.2 41.2 Q14.6 43.2 16.0 44.2 Q15.0 42.6 15.0 41.0 Z M25.8 41.2 Q25.4 43.2 24.0 44.2 Q25.0 42.6 25.0 41.0 Z'), PAL.skinHi],
      ],
      stroke: MALE
        ? `${bodyLines()} M20 41.6 Q20.1 43 20 44.4 ${wide('M15.6 43.4 Q17.6 44.4 19.6 43.8 M24.4 43.4 Q22.4 44.4 20.4 43.8')}`
        : `${bodyLines()} M20 40.8 Q20.1 43.6 20 47.0 ${wide('M15.4 44.2 Q17.6 45.4 19.8 44.6 M24.6 44.2 Q22.4 45.4 20.2 44.6')}`,
      extra: undefined,
    });
  } else {
    const d = get('dress');
    // 胸の影と光を外し、すその赤と腰の帯は残す
    out.push({ ...d, layers: (d.layers ?? []).filter(([lv, , c]) => c === PAL.accent || (lv === 1 && c === PAL.cloth1)) });
  }
  // 耳（後ろから見ると外側だけ。少し濃い色）
  out.push(...earsBack(false));
  // 髪（髪型ごと）。短い髪は首が見えるので首も描く
  if (HAIR_STYLE !== 'long') out.splice(2, 0, get('neck'));
  out.push(...ahoge(AHO_B), ...hairBack(), ...earsBack(true));
  // 尻尾は髪の手前（腰から出る）
  const tl = tailPart();
  out.push({ ...tl, id: 'tailB', tf: (TAILS[TAIL_KIND] ?? TAILS.fox).backTf });
  return out;
}

// =====================================================================
// 横向き（右向き）
// =====================================================================

/** 横顔（右向き）。小さな鼻、丸いほお */
/** 横顔（右向き）。額から鼻へは、目の横で少しへこむなめらかな曲線で前へ出し、鼻の先からあごの先までは直線。あごの先から耳の下へ斜めに戻る */
const S_FACE = 'M14 14 L25.6 14 C26.8 15.8 26.8 18.0 26.8 19.6 C26.8 21.0 28.0 22.0 29.8 22.8 L26.8 28.2 C24.0 29.2 18.2 27.8 14.4 25.0 Z';
/** 横から見た頭の髪（後頭部が大きく、前髪は額に、横の髪が耳の前に垂れる） */
/** 横から見た頭の髪: 大きな丸い頭、額にぱっつんの前髪、耳の前に あごまでの髪が下りる */
const S_CROWN = 'M8.0 21.4 C6.6 12.0 12.2 6.2 18.8 6.2 C25.0 6.2 29.0 10.6 28.8 16.4 L28.6 20.4 L27.2 20.4 L26.9 18.6 L26.6 20.3 L23.4 20.2 L23.1 18.4 L22.8 20.2 L21.2 20.2 Q20.4 20.4 20.3 21.6 C20.3 25.0 20.0 29.0 19.2 31.4 C18.6 33.0 17.6 34.2 16.4 35.2 C16.8 32.6 16.8 30.0 16.6 27.6 L16.6 24.4 Q12.0 26.0 8.0 21.4 Z';
/** 横の頭の髪の線: 耳と重なる上の丸み・前髪・耳の前の髪だけ（後ろの髪と重なる後ろ下には引かない） */
const S_CROWN_LINE = 'M9.2 13.2 C10.8 8.6 14.4 6.2 18.8 6.2 C25.0 6.2 29.0 10.6 28.8 16.4 L28.6 20.4 L27.2 20.4 L26.9 18.6 L26.6 20.3 L23.4 20.2 L23.1 18.4 L22.8 20.2 L21.2 20.2 Q20.4 20.4 20.3 21.6 C20.3 25.0 20.0 29.0 19.2 31.4 C18.6 33.0 17.6 34.2 16.4 35.2 C16.8 32.6 16.8 30.0 16.6 27.6 L16.6 24.4';
/** 横から見た胴（素体）。右が前: 胸 → おなか → 太ももの前、左が後ろ: 背中 → くびれ → お尻 */
/** 背中側の線（首 → 背中 → くびれ → お尻 → 太ももの裏） */
const sBack = () => MALE ? byBuild(
  // 男性: 背中はまっすぐ気味、腰の反りとお尻は小さい
  'M18.0 29.4 C16.6 30.0 16.0 32.0 16.2 34.4 C16.4 36.4 17.0 37.6 17.0 38.8 C16.2 40.0 15.8 42.4 16.0 44.4 C16.2 46.0 16.8 47.0 17.0 48.0',
  'M18.0 29.4 C16.2 30.0 15.6 32.0 15.8 34.4 C16.0 36.4 16.6 37.6 16.6 38.8 C15.6 40.0 15.0 42.4 15.3 44.4 C15.6 46.0 16.4 47.0 16.6 48.0',
  'M18.0 29.4 C15.8 30.0 15.0 32.0 15.2 34.4 C15.4 36.4 16.0 37.6 16.0 38.8 C14.8 40.0 14.2 42.4 14.6 44.4 C15.0 46.0 15.9 47.0 16.2 48.0',
) : byBuild(
  'M18.0 29.4 C16.4 30.0 15.8 32.0 16.2 34.4 C16.6 36.4 17.2 37.6 17.0 38.8 C15.4 40.0 14.6 42.4 15.3 44.4 C15.8 46.0 16.6 47.0 16.8 48.0',
  'M18.0 29.4 C16.2 30.0 15.4 32.0 15.8 34.4 C16.2 36.4 17.0 37.6 16.6 38.8 C14.0 40.0 12.8 42.4 13.8 44.4 C14.6 46.0 16.0 47.0 16.4 48.0',
  'M18.0 29.4 C16.0 30.0 15.0 32.0 15.4 34.4 C15.8 36.4 16.6 37.6 16.2 38.8 C13.2 40.0 11.8 42.6 12.8 44.6 C13.8 46.2 15.6 47.0 16.0 48.0',
);
/** 前側の線（太ももの前 → おなか → 胸 → 首） */
const sFront = () => MALE ? byBuild(
  // 男性: 平らな胸板が少し前に出て、おなかはまっすぐ
  'M21.0 48.0 C21.4 47.4 22.0 46.4 22.2 45.0 C22.6 43.0 22.6 41.0 22.4 39.4 C22.2 38.0 22.2 37.0 22.4 36.0 C22.8 35.0 23.2 34.0 23.2 32.6 C23.2 31.2 22.4 30.0 21.6 29.4',
  'M21.2 48.0 C21.6 47.4 22.4 46.4 22.6 45.0 C23.0 43.0 23.0 41.0 22.8 39.4 C22.6 38.0 22.6 37.0 22.8 36.0 C23.4 35.0 23.8 34.0 23.8 32.6 C23.8 31.2 22.8 30.0 21.8 29.4',
  'M21.4 48.0 C21.8 47.4 22.8 46.4 23.0 45.0 C23.6 43.0 23.8 41.0 23.4 39.4 C23.2 38.0 23.2 37.0 23.4 36.0 C24.2 35.0 24.6 34.0 24.6 32.6 C24.6 31.2 23.4 30.0 21.8 29.4',
) : byBuild(
  'M21.0 48.0 C21.4 47.4 22.2 46.4 22.6 45.0 C23.0 43.0 23.0 41.0 22.6 39.4 C22.2 38.0 21.8 37.0 21.8 36.0 C22.6 35.6 23.4 34.4 23.2 32.8 C23.0 31.2 22.4 30.0 21.6 29.4',
  'M21.2 48.0 C21.6 47.4 22.6 46.4 23.0 45.0 C23.6 43.0 23.6 41.0 23.0 39.4 C22.6 38.0 22.2 37.0 22.2 36.0 C23.2 35.6 24.2 34.4 24.0 32.8 C23.8 31.2 22.8 30.0 21.8 29.4',
  'M21.4 48.0 C22.0 47.4 23.0 46.4 23.4 45.0 C24.2 43.0 24.2 41.0 23.6 39.4 C23.0 38.0 22.6 37.0 22.6 36.2 C24.4 36.2 26.4 35.6 26.2 33.4 C26.0 31.2 23.6 30.0 21.8 29.4',
);
/** 横から見た胴（素体）。右が前: 胸 → おなか → 太ももの前、左が後ろ: 背中 → くびれ → お尻 */
const sBody = () => `${sBack()} L${sFront().slice(1)} Z`;
const sBodyLine = () => `${sBack()} ${sFront()}`;
/** 横から見た服（すそがお尻と太ももを覆って広がる） */
const S_DRESS = 'M18.0 29.4 C16.0 30.0 15.2 32.0 15.6 34.4 C16.0 36.4 16.8 37.6 16.4 38.8 C13.6 40.0 12.0 41.8 11.6 43.6 Q18 45.4 26.4 43.2 C25.4 41.4 23.6 40.0 23.0 38.8 C22.6 37.8 22.4 37.0 22.4 36.2 C23.4 35.6 24.4 34.4 24.2 32.8 C24.0 31.2 23.0 30.0 21.8 29.4 Z';
/** すねと足（右向き）。奥の脚は少し後ろにずらして濃く */
/** 脚（太ももから足首まで1つの形。ふくらはぎは後ろへ少しふくらむ） */
const sLeg = () => MALE ? byBuild(
  'M16.2 41.0 Q15.8 45.0 16.9 48.0 Q16.3 50.2 17.3 52.4 L19.6 52.4 Q19.8 50.2 20.8 48.0 Q22.4 45.0 22.2 41.0 Z',
  'M15.6 41.0 Q15.0 45.0 16.5 48.0 Q16.0 50.2 17.2 52.4 L19.7 52.4 Q19.9 50.2 21.0 48.0 Q22.8 45.0 22.6 41.0 Z',
  'M15.0 41.0 Q14.2 45.0 16.1 48.0 Q15.8 50.2 17.1 52.4 L19.8 52.4 Q20.0 50.2 21.2 48.0 Q23.4 45.0 23.2 41.0 Z',
) : byBuild(
  'M15.9 41.0 Q15.3 45.0 16.9 48.0 Q16.2 50.2 17.3 52.4 L19.5 52.4 Q19.7 50.2 20.8 48.0 Q23.0 45.0 22.6 41.0 Z',
  'M15.0 41.0 Q14.2 45.0 16.4 48.0 Q16.0 50.2 17.2 52.4 L19.6 52.4 Q19.8 50.2 21.0 48.0 Q23.4 45.0 23.0 41.0 Z',
  'M14.2 41.0 Q13.2 45.0 16.0 48.0 Q15.8 50.2 17.1 52.4 L19.7 52.4 Q19.9 50.2 21.2 48.0 Q24.0 45.0 23.6 41.0 Z',
);
const S_SHOE = 'M17.0 51.4 Q16.6 53.8 17.8 53.9 L21.4 53.9 Q22.2 53.0 21.0 52.4 L19.8 51.4 Z';
const S_FOOT = 'M17.1 51.4 Q16.8 53.8 17.9 53.9 L21.0 53.9 Q21.8 53.2 20.8 52.4 L19.6 51.4 Z';

/** 横向きの頭のずらし（頭の座標）。顔の前が体の胸より少し前に出るくらい */
const SIDE_HEAD_DX = -2.4;

function sideParts(nude: boolean): Part[] {
  const sock: [number, string, string][] = nude ? [] : [
    [3, 'M14 46.4 Q18 47.6 22 46.6 L22 54 L14 54 Z', PAL.cloth],
    [3, 'M14 46.2 Q18 47.4 22 46.4 L22 47.6 Q18 48.6 14 47.6 Z', PAL.cloth2],
    [0, 'M19.8 48.4 Q19.6 50 19.4 51.8 L19.9 51.8 Q20.1 50 20.4 48.4 Z', PAL.clothHi],
  ];
  const leg = (id: string, tf: string | undefined, dark: boolean): Part => ({
    g: 'b', id, d: sLeg(), fill: dark ? PAL.skin1 : PAL.skin, sil: true, tf, line: PAL.skinLine,
    layers: dark ? sock.map(([lv, d, c]) => [lv, d, lv === 0 ? c : PAL.cloth2] as [number, string, string]) : [[1, 'M14 47 Q18 49 17 54 L14 54 Z', PAL.skin1], ...sock],
  });
  const foot = (id: string, tf: string | undefined, dark: boolean): Part => nude
    ? { g: 'b', id, d: S_FOOT, fill: dark ? PAL.skin1 : PAL.skin, sil: true, tf, line: PAL.skinLine }
    : { g: 'b', id, d: S_SHOE, fill: dark ? PAL.cloth2 : PAL.cloth1, sil: true, tf, layers: dark ? [] : [[0, 'M18 52.2 Q19.4 51.8 20.6 52.6 L20.2 53 L18 52.8 Z', PAL.clothHi]] };
  const out: Part[] = [
    // 尻尾（後ろへ流れる。正面の尻尾を左右反転）
    { ...tailPart(), id: 'tailS', tf: (TAILS[TAIL_KIND] ?? TAILS.fox).sideTf },
    ...hairSideBehind(),
    leg('legF', 'translate(-1.0 0)', true),
    foot('footF', 'translate(-1.0 0)', true),
    leg('legN', undefined, false),
    foot('footN', undefined, false),
  ];
  // 首は胴より先に（首の下の縁の線が首輪に見えないように）
  out.push({ g: 'b', id: 'sneck', d: 'M18.6 24 L18.6 30.0 L21.4 30.0 L21.4 24 Z', fill: PAL.skin1, line: PAL.skinLine });
  if (nude) {
    out.push({
      g: 'b', id: 'sbody', d: sBody(), fill: PAL.skin, sil: true, line: PAL.skinLine, stroke: sBodyLine(),
      layers: [
        [1, xform('M14 30 Q18.4 34 17.8 38.6 Q15.8 41.6 17.4 48.4 L14 48.4 Z', 18, 40, bv(0.9, 1, 1.12), 1), PAL.skin1],
        ...(MALE ? [
          // 胸板の下のうすい影と光
          [1, xform('M20.6 35.2 Q22.4 35.8 23.6 34.8 L24 36.2 L20.6 36.2 Z', 22, 34, bv(0.9, 1, 1.1)), PAL.skin1],
          [0, 'M21.6 30.8 Q22.8 31.4 23.2 32.6 Q22.4 32.0 21.4 31.8 Z', PAL.skinHi],
        ] as [number, string, string][] : [
          [1, xform('M19.8 35.4 Q21.8 36.6 23.6 34.6 L24 36.6 L19.8 36.6 Z', 22.2, 34, bustK(), bustK(), 0, bustDy() + 0.5 * Math.max(0, BUILD)), PAL.skin1],
          [0, xform('M21.6 31.0 Q22.8 31.6 23.0 32.8 Q22.2 32.2 21.4 32.0 Z', 22.2, 33, bustK(), bustK(), 0, bustDy() + 0.5 * Math.max(0, BUILD)), PAL.skinHi],
        ] as [number, string, string][]),
        [0, 'M21.4 41.0 Q22.0 43.0 21.4 45.4 Q21.2 43.0 20.8 41.0 Z', PAL.skinHi],
      ],
      extra: `<path d="M21.2 38.6 l0.2 0.8" stroke="${PAL.skinLine}" stroke-width="0.4" stroke-linecap="round" opacity="0.7"/>`,
    });
  } else {
    out.push({
      g: 'b', id: 'sdress', d: S_DRESS, fill: PAL.cloth, sil: true,
      layers: [
        [1, 'M12 29 Q18.4 33 18 38.4 Q15 41 15.4 44 L12 44 Z', PAL.cloth1],
        [1, 'M10 41.6 Q18 43.4 28 41.4 L28 46 L10 46 Z', PAL.cloth1],
        [2, 'M19.4 35.8 Q21.6 37.0 24 35.4 L24 37 L19.4 37 Z', PAL.cloth2],
        [0, 'M21.4 31.0 Q22.8 31.6 23.2 33.0 Q22.2 32.2 21.2 32.0 Z', PAL.clothHi],
        [3, 'M10 42.4 Q18 44.2 28 42.2 L28 46 L10 46 Z', PAL.accent],
      ],
      extra: `<path d="M17.2 38.4 Q20 39.4 22.8 38.4" stroke="${PAL.accent}" stroke-width="0.9" fill="none"/><path d="M21.4 29.4 L23.0 31.2 L21.8 31.8 Z" fill="${PAL.white}"/>`,
    });
  }
  out.push(
    // 奥の耳（頭の後ろ寄り、濃く）と顔、頭の髪、手前の耳
    ...earsSide(false, true),
    { g: 'h', id: 'sface', d: S_FACE, fill: PAL.skin, sil: true, line: PAL.skinLine, layers: [[1, 'M13 14 L20 14 L20 22 Q17 26 19 30 L13 30 Z', PAL.skin1]] },
    ...(SIDE_EAR_OVER ? [] : earsSide(false, false)),
    ...ahoge(AHO_S),
    traced() ? sideCrown(traced()!) : HAIR_STYLE === 'long' ? {
      g: 'h', id: 'scrown', d: withBang(LS_CROWN_B, L_BANG_S, true), fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, stroke: withBang(LS_CROWN_LINE_B, L_BANG_S, true),
      layers: [
        // 影: 耳の前の髪の後ろ半分と、後頭部の下
        [1, 'M16.9 22 Q18.6 26 18.4 32 Q18.2 36 17.6 40 L16 40 Z', PAL.hair1],
        [1, 'M2 22 C6 25 10 25.4 16.9 25.2 L16.9 30 L2 30 Z', PAL.hair1],
        [0, shineDashes(18.6, 6.2, 10.0, 3.0), PAL.hairHi],
      ],
      extra: `<path d="${LS_CROWN_LINES_NB}" fill="${PAL.hairLine}"/>${bangLines(L_BANG_S, true)}`,
    } : {
      g: 'h', id: 'scrown', d: S_CROWN, fill: PAL.hair, sil: true, line: PAL.hairLine, lw: 0.6, stroke: S_CROWN_LINE,
      layers: [
        [1, 'M6 18 C10 22 14 24.6 17.0 24.6 L17.2 30 L6 30 Z', PAL.hair1],
        [1, 'M16.6 22 Q18.4 24 19.0 28 C18.8 31 17.8 33.6 16.4 36 L15 36 L15 22 Z', PAL.hair1],
        [0, shineDashes(18.6, 6.2, 10.0, 3.0), PAL.hairHi],
      ],
      extra: hairLines([[13.4, 8.0, -3.4, 13], [17.6, 7.4, -0.4, 11], [22.2, 7.8, 1.6, 10]]),
    },
    // 手前の立ち耳を頭の髪の上に（耳/頭/耳。ユーザー決定）
    ...(SIDE_EAR_OVER ? earsSide(false, false).map((p) => earOverHair(p, sideEarDef())) : []),
    ...earsSide(true, true),
    ...earsSide(true, false),
    ...hairSideOver(),
  );
  return out;
}

/**
 * 横顔の目・口・ほお（右向き）。目は横に広く（前後に長い）。目尻（耳の側＝左）をはねる。
 * 点は 目尻 O(20.9 21.0)・上まぶたの山 T(23.8 20.0)・目頭 I(26.6 21.0)、下 I→(26.8 23.8)→(24.6 24.4)→(21.4 24.1)→O。形の差は正面と同じ決めごと
 */
function sideFace(): string {
  const sp = eyeSpec();
  const cx = 24.4, cy = 22.4;
  const [bo, ba, bi] = sp.brow ?? [0, 0, 0];
  const bd = browDy(); const bf = MALE ? 0.5 : 1;
  const brow = `<path d="M21.8 ${n2(18.8 + bo + bd)} Q24.0 ${n2(18.0 + ba * bf + bd + (MALE ? 0.3 : 0))} 26.2 ${n2(18.6 + bi + bd)}" ${browSt()}/>`;
  let e: string;
  if (sp.closed) {
    const d = sp.closed === 'up' ? 'M20.9 22.4 Q23.8 20.6 26.6 22.0' : 'M20.9 21.8 Q23.8 23.8 26.6 21.8';
    const flick = sp.closed === 'up' ? 'M20.9 22.4 L19.8 22.0 L20.8 23.1 Z' : 'M20.9 21.8 L19.7 21.4 L20.6 22.5 Z';
    e = `<path d="${d}" stroke="${INK}" stroke-width="0.75" fill="none" stroke-linecap="round"/><path d="${flick}" fill="${INK}"/>${brow}`;
  } else {
    const tilt = sp.tilt ?? 0, open = sp.open ?? 0, flat = sp.flat ?? 0, bot = sp.bot ?? 0, lash = sp.lash ?? 1;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const O = [20.9 - (sp.long ?? 0) * 0.7, lerp(21.0 + open * 0.35 + tilt, 21.9, flat)];
    const T = [23.8, lerp(20.6 + open, 21.8, flat)];
    const I = [26.6, lerp(21.1 + open * 0.35, 21.7, flat)];
    const sc = `M${n2(O[0])} ${n2(O[1])} Q${n2(T[0])} ${n2(T[1])} ${n2(I[0])} ${n2(I[1])} Q26.8 ${n2(23.5 + bot)} 24.6 ${n2(24.1 + bot)} Q21.4 ${n2(23.8 + bot + tilt * 0.5)} ${n2(O[0])} ${n2(O[1])} Z`;
    const k = sp.irisK ?? 1;
    const [fx, fy] = sp.flick ?? [-1.1, -0.7];
    const lw = 0.8 * lash;
    e = `<path d="${sc}" fill="#ffffff"/><clipPath id="eyeS"><path d="${sc}"/></clipPath><g clip-path="url(#eyeS)">`
      + iris(cx + 0.3, cy + bot * 0.4, 1.8 * k * IRIS_K, 2.4 * k * IRIS_K, 0.4 * k * IRIS_K) + `</g>`
      + eyeHi(sp, cx, cy + bot * 0.4, 0.9)
      + `<path d="M${n2(I[0] + 0.2)} ${n2(I[1] + 0.2)} Q${n2(T[0])} ${n2(T[1] - lw)} ${n2(O[0] - 0.5)} ${n2(O[1])} L${n2(O[0])} ${n2(O[1] + 0.9)} Q${n2(T[0])} ${n2(T[1] + 0.65)} ${n2(I[0])} ${n2(I[1] + 0.6)} Z" fill="${INK}"/>`
      + `<path d="M${n2(O[0] - 0.5)} ${n2(O[1])} L${n2(O[0] - 0.5 + fx)} ${n2(O[1] + fy)} L${n2(O[0] - 0.3)} ${n2(O[1] + 0.9)} Z" fill="${INK}"/>`
      + (flat > 0 ? `<path d="M21.4 ${n2(20.7)} Q23.8 20.1 26.2 20.6" stroke="${PAL.skinLine}" stroke-width="0.3" fill="none" stroke-linecap="round" opacity="0.6"/>` : '')
      + `<path d="M21.8 ${n2(23.8 + bot)} Q24.2 ${n2(24.6 + bot)} 26.2 ${n2(23.7 + bot)}" stroke="${PAL.skinLine}" stroke-width="0.25" fill="none" stroke-linecap="round" opacity="0.6"/>`
      + `<path d="M${n2(O[0] + 0.1)} ${n2(O[1] + 1.6)} Q${n2(O[0] + 0.4)} ${n2(23.4 + bot + tilt * 0.4)} ${n2(O[0] + 1.6)} ${n2(23.9 + bot + tilt * 0.3)}" stroke="${INK}" stroke-width="0.38" fill="none" stroke-linecap="round"/>`
      + (flat > 0 ? '' : `<path d="M${n2(O[0] + 0.4)} ${n2(O[1] - 0.7)} Q${n2(T[0])} ${n2(T[1] - lw - 0.9)} ${n2(I[0] - 0.6)} ${n2(I[1] - 0.9)}" stroke="${INK}" stroke-width="0.25" fill="none" stroke-linecap="round" opacity="0.85"/>`)
      + brow;
  }
  const st = `stroke="${PAL.skinLine}" stroke-width="0.45" fill="none" stroke-linecap="round"`;
  const m = (() => {
    switch (SLEEP ? 'flat' : LOOK.mouth) {
      case 'flat': return `<path d="M27.0 26.4 L27.8 26.4" ${st}/>`;
      case 'cat': return `<path d="M26.9 26.2 Q27.2 26.8 27.8 26.4" ${st}/>`;
      case 'o': return `<ellipse cx="27.4" cy="26.5" rx="0.35" ry="0.5" fill="${PAL.mouth}" stroke="${PAL.skinLine}" stroke-width="0.3"/>`;
      default: return `<path d="M27.0 26.4 L27.8 26.2" ${st}/>`;
    }
  })();
  return `<g transform="translate(${cx - 0.2} ${cy - 0.6}) scale(${FACE_LAYOUT.eyeK}) translate(${-cx} ${-cy})">${e}</g>`
    + `<ellipse cx="24.0" cy="25.6" rx="1.4" ry="0.65" fill="${PAL.blush}" opacity="${MALE ? 0.1 : 0.22}"/>`
    + (SPA.nose ? catNose(28.4, 25.5, true) : '')
    + `<g transform="translate(-0.25 0.5)">${m}${fang(27.5, 26.45)}</g>`
    + (SPA.whiskers ? `<path d="${S_WHISKER}" stroke="${PAL.hairLine}" stroke-width="0.22" fill="none" stroke-linecap="round" opacity="0.75"/>` : '');
}

/** 毛のふさふさの縁（楕円の弧に沿って、外へとがった房と内へのくぼみを交互に）。上の辺は y0 でまっすぐ */
function furArc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number, depth: number, y0?: number, flat = 0): string {
  const pts: string[] = [];
  for (let i = 0; i <= n * 2; i++) {
    const a = a0 + ((a1 - a0) * i) / (n * 2);
    const r = i % 2 ? 1 - depth : 1;
    // flat: まん中（真下・真上）ほど縦を縮める（あごの下に毛を出しすぎない）
    const ky = 1 - flat * (1 - Math.abs(Math.cos(a)));
    pts.push(`${fx(cx + Math.cos(a) * rx * r)} ${fx(cy + Math.sin(a) * ry * r * ky)}`);
  }
  const [sx] = pts[0].split(' ').map(Number);
  const [ex] = pts[pts.length - 1].split(' ').map(Number);
  // 房の間は内へ丸くくぼむ Q でつなぐ
  let d = y0 === undefined ? `M${pts[0]}` : `M${fx(sx)} ${fx(y0)} L${pts[0]}`;
  for (let i = 1; i < pts.length; i += 2) d += ` Q${pts[i]} ${pts[i + 1]}`;
  return y0 === undefined ? `${d} Z` : `${d} L${fx(ex)} ${fx(y0)} Z`;
}
/** 首まわりのたてがみ（体の座標。毛色、影は下と右） */
function manePart(dir: 'front' | 'side' | 'back'): Part {
  const D = Math.PI / 180;
  // 毛色を明るくしたクリーム色（髪と見分けられるように。ひげに見えないよう、あごの下は浅く）
  const hc = LOOK.hairColor;
  const c = mix(hc, 0xfffaf4, 0.74), c1 = mix(hc, 0xf4e4d4, 0.5), c2 = mix(hc, 0x6a4030, 0.25), line = mix(hc, INK_N, 0.7);
  const d = dir === 'side'
    ? furArc(19.8, 29.8, 4.6, 3.6, 0, 360 * D, 9, 0.24)
    : furArc(20, 29.8, 7.6, 3.6, 0, 360 * D, 13, 0.24, undefined, 0.25);
  const lines = dir === 'side'
    ? 'M18.0 31.2 Q18.4 32.0 18.2 32.6 M20.4 31.8 Q20.8 32.6 20.6 33.2 M22.6 31.0 Q23.0 31.8 23.0 32.4'
    : 'M14.4 30.8 Q14.4 31.6 13.8 32.2 M16.8 31.6 Q17.0 32.4 16.6 33.0 M19.0 32.0 Q19.2 32.8 19.0 33.2 M21.0 32.0 Q20.8 32.8 21.0 33.2 M23.2 31.6 Q23.0 32.4 23.4 33.0 M25.6 30.8 Q25.6 31.6 26.2 32.2';
  return {
    g: 'b', id: 'mane', d, fill: c, sil: true, line, lw: 0.45,
    layers: [[1, 'M8 31.6 Q20 34.4 32 31.6 L32 36 L8 36 Z', c1], [1, 'M22.4 27 Q26.6 29.4 26.4 36 L32 36 L32 27 Z', c1], [2, 'M8 32.8 Q20 35.6 32 32.8 L32 36 L8 36 Z', c2]],
    extra: `<path d="${lines}" stroke="${c2}" stroke-width="0.3" fill="none" stroke-linecap="round"/>`,
  };
}

/** 胸元のふわふわ（狐。白い毛の小さな房が首の下に。体の座標） */
function ruffPart(dir: 'front' | 'side' | 'back'): Part {
  const D = Math.PI / 180;
  const hc = LOOK.hairColor, c = mix(hc, 0xfffaf0, 0.72), c1 = mix(hc, 0xf4e4d4, 0.5);
  const d = dir === 'side'
    ? furArc(22.6, 30.4, 3.2, 3.6, -70 * D, 190 * D, 5, 0.4)
    : furArc(20, 30.2, 5.0, 4.2, -10 * D, 190 * D, 6, 0.4);
  return {
    // 白い服の上でも見えるように、毛色をうすくしたクリーム色
    g: 'b', id: 'ruff', d, fill: c, sil: true, line: mix(hc, INK_N, 0.6), lw: 0.45,
    layers: [[1, 'M10 31.8 Q20 34.0 30 31.8 L30 36 L10 36 Z', c1]],
    extra: `<path d="${dir === 'side' ? 'M21.4 31.4 Q21.6 32.0 21.4 32.4 M23.0 31.2 Q23.2 31.8 23.0 32.2' : 'M18.4 31.6 Q18.6 32.2 18.4 32.6 M20 32.0 Q20.2 32.6 20 33.0 M21.6 31.6 Q21.4 32.2 21.6 32.6'}" stroke="${c1}" stroke-width="0.3" fill="none" stroke-linecap="round"/>`,
  };
}

export interface Pawn2Art {
  look: PawnLook;
  species: string;
  /** 着ている服のキー（`src/data/apparel.ts`）。新しい絵のない服は描かない */
  wear?: string[];
}

/** 服を描くための素体の形（clothes.ts に渡す） */
function wearCtx(dir: 'front' | 'side' | 'back'): Ctx {
  return {
    dir, bv, xform, mirrorRev, bodyL, body, legNude, sBack, sFront, sBody, sLeg, bust, bustK,
    bustD: () => bustPart()?.d ?? '',
    bustDrop: () => bustDy() + 0.3 * Math.max(0, BUILD),
    skin: LOOK.skin,
  };
}

/** 素体の部品のあいだに服の部品を差し込む */
function dressUp(ps: Part[], dir: 'front' | 'side' | 'back', wear: string[]): Part[] {
  // 材質つきの装備は「キー:材質」（例 plate:iron）。色は材質の色
  const base = (k: string) => k.split(':')[0];
  const colorOf = (k: string) => {
    const st = STUFF_BY_KEY[k.split(':')[1] ?? GEAR_BY_KEY[base(k)]?.stuff ?? ''];
    return GEAR_BY_KEY[base(k)]?.slot === 'armor' && st ? parseInt(st.color[0].slice(1), 16) : GEAR_BY_KEY[base(k)]?.color ?? 0x2a2430;
  };
  const ws = wear.filter((k) => PAWN2_WEAR[base(k)]).sort((a, b) => PAWN2_WEAR[base(a)].layer - PAWN2_WEAR[base(b)].layer);
  if (!ws.length) return ps;
  const ctx = wearCtx(dir);
  const by: Record<Anchor, Part[]> = { behind: [], leg: [], foot: [], body: [], head: [] };
  const hats = ws.map((k) => PAWN2_WEAR[base(k)].hat).filter((h): h is NonNullable<typeof h> => !!h);
  // 帽子をかぶるとアホ毛は隠れる（花かんむりなど、残す物もある）
  if (hats.some((h) => !h.ahoge)) ps = ps.filter((p) => p.id !== 'aho');
  // 服に光沢は付けない（ユーザー決定）: ハイライトの段（0）を外す
  for (const k of ws) for (const [a, p] of PAWN2_WEAR[base(k)].draw(ctx, colorOf(k))) by[a].push({ ...p, layers: p.layers?.filter(([lv]) => lv !== 0) });
  const out: Part[] = [];
  const far = (p: Part, sfx: string, tf: string | undefined, dim: number): Part => ({ ...p, id: p.id + sfx, tf, dim, sil: false });
  const bodyId = dir === 'side' ? 'sbody' : ps.some((p) => p.id === 'bust') ? 'bust' : 'body';
  for (const p of ps) {
    if (p.id === (dir === 'side' ? 'legF' : 'leg')) out.push(...by.behind);
    out.push(p);
    if (dir === 'side') {
      if (p.id === 'legF') out.push(...by.leg.map((q) => far(q, 'F', p.tf, 0.35)));
      if (p.id === 'footF') out.push(...by.foot.map((q) => far(q, 'F', p.tf, 0.35)));
      if (p.id === 'legN') out.push(...by.leg.map((q) => ({ ...q, id: q.id + 'N' })));
      if (p.id === 'footN') out.push(...by.foot.map((q) => ({ ...q, id: q.id + 'N' })));
    } else {
      if (p.id === 'leg') out.push(...by.leg);
      if (p.id === 'foot') out.push(...by.foot);
    }
    if (p.id === bodyId) out.push(...by.body);
  }
  if (by.head.length) {
    // 帽子は頭の髪の上（頭の部品の最後のあと）。耳は帽子の穴から出す: 耳を帽子の上に描き直し、付け根を透明にしてなじませる
    let i = out.length - 1;
    while (i > 0 && (out[i].g ?? 'b') !== 'h') i--;
    const eh = hats.find((h) => h.ears);
    const y = eh?.earY ?? 9.6;
    const cut = `M-20 -30 L60 -30 L60 ${y} Q20 ${y + 1.2} -20 ${y} Z`;
    // 垂れ耳は頭の横に垂れるので、切らずに帽子の上へ出すだけ
    const droop = !!EARS[LOOK.ear]?.droop;
    const dx = dir === 'side' || droop ? 0 : eh?.earDx ?? 0;
    const sh = `translate(${-dx} 0)`;
    const isEar = (p: Part) => /^(ear|tuft)/.test(p.id);
    const ears = eh ? out.filter(isEar).map((p) => ({
      ...p, fade: undefined, ...(droop ? {} : { cut, cutEdge: `M-20 ${y} Q20 ${y + 1.2} 60 ${y}` }),
      tf: !dx ? p.tf : p.tf?.startsWith(MIRROR) ? `${MIRROR} ${sh} ${p.tf.slice(MIRROR.length)}` : withTf(sh, p.tf),
    })) : [];
    out.splice(i + 1, 0, ...by.head, ...ears);
    if (eh) return out.filter((p, k) => !(isEar(p) && k <= i));
  }
  return out;
}

// ---- 毛皮の種族（肌を毛に。縞・白い胸毛・ほおの房毛） ----
/** 縞の1本: 縁の外 (x,y) から内へ len、先がとがる。dir=+1 で右へ */
function stripe(x: number, y: number, len: number, th: number, dir = 1, tilt = 0.5): string {
  const tx = x + dir * len, ty = y + tilt;
  return `M${f2(x)} ${f2(y - th)} Q${f2(x + dir * len * 0.55)} ${f2(y - th * 0.7 + tilt * 0.4)} ${f2(tx)} ${f2(ty)} Q${f2(x + dir * len * 0.55)} ${f2(y + th * 0.9 + tilt * 0.4)} ${f2(x)} ${f2(y + th)} Z`;
}
const mirX = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a, b) => `${f2(40 - +a)} ${b}`);
/** 毛皮の色（肌の色を入れ替える前の、毛色から） */
let FUR = { stripe: '', belly: '', belly1: '', sock: '' };
function furPalette() {
  // 暗い毛色は顔が読めなくなるので、灰色へ少し持ち上げる（黒猫は濃い灰色）
  const h = LOOK.hairColor;
  const lum = (0.3 * (h >> 16) + 0.59 * ((h >> 8) & 255) + 0.11 * (h & 255)) / 255;
  const lift = 0.5 * Math.max(0, 0.45 - lum) / 0.45;
  const c = lift ? parseInt(mix(h, 0x9a9098, lift).slice(1), 16) : h;
  FUR = { stripe: mix(c, 0x4a2010, 0.55), belly: '#fbf5ec', belly1: '#e8dccc', sock: mix(h, 0x1a0c10, SPA.furLight ? 0.66 : 0.78) };
  const lt = SPA.furLight ?? 0.14;
  PAL.skin = mix(c, 0xfff2e0, lt);
  // 薄くした種族は影も薄い色から（ほかの種族は毛色から）
  const b = SPA.furLight ? parseInt(PAL.skin.slice(1), 16) : c;
  PAL.skin1 = mix(b, 0x6a2a20, 0.2);
  PAL.skin2 = mix(b, 0x5a2018, 0.4);
  PAL.skinLine = PAL.hairLine;
  PAL.skinHi = mix(c, 0xffffff, 0.45);
  PAL.mouth = '#c8506a';
}
/** 胸の白い毛（正面。ふさふさの縁）とおなか */
const CHEST_FUR = 'M17.0 30.0 Q20 31.4 23.0 30.0 L22.6 31.6 L23.8 32.4 L22.8 33.4 L23.6 34.4 L22.4 35.2 Q22.8 38.6 22.0 42.0 Q21.2 44.6 20 45.4 Q18.8 44.6 18.0 42.0 Q17.2 38.6 17.6 35.2 L16.4 34.4 L17.2 33.4 L16.2 32.4 L17.4 31.6 Z';
const CHEST_FUR_SHADE = 'M17.6 35.2 Q20 36.4 22.4 35.2 Q20 37.2 17.6 35.2 Z';
/** 横向きの胸の白い毛（体の前側） */
const S_CHEST_FUR = 'M20.2 30.0 L25 30 L25 47 Q22.6 47.2 21.4 45.2 Q20.4 42 21.2 38.6 L20.2 37.6 L21.2 36.6 L20.4 35.4 L21.4 34.4 L20.6 33.2 L21.4 32.2 Z';
/** ほおの房毛（正面・左。頭の座標） */
const CHEEK_FUR = 'M13.0 21.6 L10.4 23.0 L12.2 23.6 L10.0 25.2 L12.4 25.4 L11.0 27.0 L13.4 26.6 L13.4 28.0 L15.6 26.8 Z';
const S_CHEEK_FUR = 'M21.6 23.4 L19.8 24.4 L21.2 25.0 L19.4 26.4 L21.4 26.6 L20.4 28.0 L22.8 27.4 Z';

function furify(ps: Part[], dir: 'front' | 'side' | 'back'): Part[] {
  const st = FUR.stripe;
  const tab = !!SPA.tabby;
  const add = (p: Part, ls: [number, string, string][]) => ({ ...p, layers: [...(p.layers ?? []), ...ls] });
  // 左の縁から右へ（正面・後ろの体と腕）。両側
  const sides = (ys: number[], len: number, th: number) => ys.map((y, i) => stripe(11.6, y, len, th, 1, 0.6 + (i % 2) * 0.3)).join(' ');
  const out: Part[] = [];
  for (const p of ps) {
    let q = p;
    if (p.id === 'body' && dir !== 'side') {
      const ls: [number, string, string][] = [];
      if (tab) {
        const d = dir === 'back' ? sides([31.6, 34.4, 37.2, 40.0, 42.8, 45.6], 6.6, 0.55) : sides([33.0, 36.0, 39.0, 42.4], 4.8, 0.5);
        ls.push([3, d + ' ' + mirX(d), st]);
      }
      if (dir === 'front') ls.push([3, CHEST_FUR, FUR.belly], [1, CHEST_FUR_SHADE, FUR.belly1]);
      q = add(p, ls);
    } else if (p.id === 'bust') {
      q = add(p, [[3, CHEST_FUR, FUR.belly]]);
    } else if (p.id === 'sbody') {
      const ls: [number, string, string][] = [];
      if (tab) ls.push([3, [31.4, 34.2, 37.0, 39.8, 42.6, 45.4].map((y, i) => stripe(11.4, y, 5.4, 0.55, 1, 0.7 + (i % 2) * 0.3)).join(' '), st]);
      ls.push([3, S_CHEST_FUR, FUR.belly]);
      q = add(p, ls);
    } else if (SPA.socks && (p.id === 'leg' || p.id === 'legF' || p.id === 'legN')) {
      // ひざ下から濃い毛（上の縁はふさふさ）。縞はなし
      q = add(p, [[3, 'M10 50.2 L14.4 50.2 L15.2 49.0 L15.8 50.0 L16.7 48.7 L17.4 49.8 L18.3 48.7 L18.9 49.8 L19.8 48.8 L20.4 49.9 L21.3 48.9 L22.0 50.0 L22.8 49.0 L23.4 50.1 L26 50.1 L26 56 L10 56 Z', FUR.sock]]);
    } else if (SPA.socks && /^foot/.test(p.id)) {
      q = { ...p, fill: FUR.sock, layers: [] };
    } else if (tab && p.id === 'leg') {
      q = add(p, [[3, [43.8, 46.8, 49.8].map((y) => stripe(12.4, y, 3.8, 0.5, 1, 0.5)).join(' '), st]]);
    } else if (tab && (p.id === 'legF' || p.id === 'legN')) {
      q = add(p, [[3, [43.6, 46.6, 49.6].map((y) => stripe(13.4, y, 4.2, 0.5, 1, 0.5)).join(' '), st]]);
    } else if ((p.id === 'neck' && dir === 'front') || p.id === 'sneck') {
      q = { ...p, fill: FUR.belly1 };
    } else if (p.id === 'face') {
      // 口のまわりの白い毛・ほおの縞
      const ls: [number, string, string][] = [[3, 'M15.2 26.6 Q17.4 24.6 20 25.6 Q22.6 24.6 24.8 26.6 Q22.6 29.6 20 29.6 Q17.4 29.6 15.2 26.6 Z', FUR.belly]];
      if (tab) {
        const d = `${stripe(10.8, 22.6, 2.6, 0.32, 1, 0.3)} ${stripe(10.8, 24.0, 2.2, 0.3, 1, 0.3)}`;
        ls.push([3, d + ' ' + mirX(d), st]);
      }
      out.push({ g: 'h', id: 'cheek', d: CHEEK_FUR, fill: PAL.skin, sil: true, pair: true, line: PAL.skinLine, lw: 0.3, stroke: '' });
      q = add(p, ls);
    } else if (p.id === 'sface') {
      out.push({ g: 'h', id: 'scheek', d: S_CHEEK_FUR, fill: PAL.skin, sil: true, line: PAL.skinLine, lw: 0.3, stroke: '' });
      const ls: [number, string, string][] = [[3, 'M24.2 25.6 Q26.4 24.8 29.6 25.4 L29.6 29.6 L24.6 29.6 Q23.2 27.6 24.2 25.6 Z', FUR.belly]];
      if (tab) ls.push([3, `${stripe(13.4, 22.2, 3.2, 0.34, 1, 0.3)} ${stripe(13.4, 23.8, 2.8, 0.32, 1, 0.3)}`, st]);
      q = add(p, ls);
    } else if (tab && /^tail/.test(p.id) && TAILS[TAIL_KIND]?.bands) {
      q = add(p, [[3, TAILS[TAIL_KIND].bands!, st]]);
    }
    out.push(q);
  }
  return out;
}

/** マギウスの角・尻尾の色（黒に近い紫） */
const HORN = { base: '#3e2e44', dark: '#241a2a', line: '#140c18', hi: '#6a5470' };
/** ドラリアの角の色（象牙） */
const BONE = { base: '#efe6cf', dark: '#c4ae86', line: '#4a3a2a', hi: '#ffffff' };

/** 鱗の色（ドラリア）。毛色から鱗・影の色を作る。肌はふつうの肌のまま（ユーザー決定） */
let SCALE = '';
function scalePalette() {
  const h = LOOK.hairColor;
  const lum = (0.3 * (h >> 16) + 0.59 * ((h >> 8) & 255) + 0.11 * (h & 255)) / 255;
  const lift = 0.5 * Math.max(0, 0.45 - lum) / 0.45;
  const c = lift ? parseInt(mix(h, 0x9a9098, lift).slice(1), 16) : h;
  SCALE = mix(c, 0xfff2e0, 0.18);
  FUR = { stripe: mix(c, 0x1a0c14, 0.42), belly: mix(c, 0xfff0d4, 0.66), belly1: mix(c, 0xfff0d4, 0.46), sock: '' };
}
/** 鱗の模様（重なる U の字の列）。体と頭で大きさを変える。stroke は鱗の線の色 */
function scaleDefs(): string {
  const pat = (id: string, w: number, h: number, sw: number) => {
    const d = `M0 0 Q${w / 2} ${h * 1.3} ${w} 0 M${-w / 2} ${h} Q0 ${h * 2.3} ${w / 2} ${h} M${w / 2} ${h} Q${w} ${h * 2.3} ${w * 1.5} ${h}`;
    return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${2 * h}"><path d="${d}" stroke="${FUR.stripe}" stroke-width="${sw}" fill="none" opacity="0.5"/></pattern>`;
  };
  return pat('scl-b', 2.0, 0.85, 0.17) + pat('scl-h', 1.2, 0.5, 0.12);
}
const scaleRect = (g: 'b' | 'h', x = -20, y = -20, w = 90, h = 100) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#scl-${g})"/>`;
/** 鱗の生えた範囲: 鱗の色に模様を重ね、ぎざぎざの縁に細い線（部品の形で切り抜く） */
const scalePatch = (d: string, g: 'b' | 'h', edge?: string) =>
  `<path d="${d}" fill="${SCALE}"/><path d="${d}" fill="url(#scl-${g})"/>`
  + (edge ? `<path d="${edge}" fill="none" stroke="${FUR.stripe}" stroke-width="${g === 'h' ? 0.16 : 0.2}" stroke-linecap="round" opacity="0.8"/>` : '');
/** 脇腹（正面・後ろ。左。外へはみ出た分は体の形で切れる）。縁は鱗の弧で内へぎざぎざ */
const FLANK_EDGE = 'M13.6 32.2 Q15.0 32.6 14.6 33.8 Q15.9 34.2 15.5 35.5 Q16.7 36.0 16.1 37.2 Q17.0 37.9 16.2 39.0 Q16.8 39.9 15.8 40.6 Q16.0 41.4 14.8 41.8';
const FLANK = `M8 31.8 L13.6 32.2 ${FLANK_EDGE.slice(FLANK_EDGE.indexOf('Q'))} L8 42.4 Z`;
/** 横向きの脇腹（胴の中ほどの縦長の島） */
const S_FLANK_EDGE = 'M16.4 33.6 Q17.6 33.2 18.0 34.4 Q19.0 35.2 18.4 36.4 Q19.2 37.4 18.4 38.6 Q19.0 39.8 17.8 40.6 Q16.8 41.6 16.0 40.6 Q15.0 39.6 15.6 38.4 Q14.8 37.2 15.6 36.0 Q15.0 34.6 16.4 33.6 Z';
/** ほお（正面・左。頭の座標）。顔の縁から内へ小さな鱗 */
const CHEEK_EDGE = 'M12.6 21.2 Q14.0 21.4 13.8 22.5 Q15.0 22.9 14.4 24.0 Q15.2 24.7 14.0 25.4 Q14.0 26.2 12.8 26.4';
const CHEEK_SC = `M10 21.2 L12.4 21.4 ${CHEEK_EDGE.slice(CHEEK_EDGE.indexOf('Q'))} L10 26.6 Z`;
/** 横向きのほお（耳の前・顔の後ろ寄り） */
const S_CHEEK_EDGE = 'M21.4 21.8 Q22.6 21.6 22.8 22.6 Q23.8 23.2 23.2 24.2 Q23.8 25.0 22.6 25.4 Q22.0 26.2 21.0 25.6 Q20.2 24.6 20.8 23.6 Q20.2 22.4 21.4 21.8 Z';
/** すね・足先（ひざ下から）。上の縁は鱗の弧 */
const SHIN_EDGE = 'M10 48.4 Q11 47.6 12 48.4 Q13 47.6 14 48.4 Q15 47.6 16 48.4 Q17 47.6 18 48.4 Q19 47.6 20 48.4 Q21 47.6 22 48.4 Q23 47.6 24 48.4 Q25 47.6 26 48.4';
const SHIN = `${SHIN_EDGE} L26 60 L10 60 Z`;
/** 鱗の生え方: 脇腹・ほお・すねと足先にだけ（顔と胴の真ん中はふつうの肌。ユーザー決定） */
function scalify(ps: Part[], dir: 'front' | 'side' | 'back'): Part[] {
  const ex = (p: Part, s: string): Part => ({ ...p, extra: (p.extra ?? '') + s });
  return ps.map((p) => {
    if (p.id === 'face') return ex(p, scalePatch(`${CHEEK_SC} ${mirX(CHEEK_SC)}`, 'h', `${CHEEK_EDGE} ${mirX(CHEEK_EDGE)}`));
    if (p.id === 'sface') return ex(p, scalePatch(S_CHEEK_EDGE, 'h', S_CHEEK_EDGE));
    if (p.id === 'body' && dir !== 'side') return ex(p, scalePatch(`${FLANK} ${mirX(FLANK)}`, 'b', `${FLANK_EDGE} ${mirX(FLANK_EDGE)}`));
    if (p.id === 'sbody') return ex(p, scalePatch(S_FLANK_EDGE, 'b', S_FLANK_EDGE));
    if (/^leg/.test(p.id) && p.fill === PAL.skin) return ex(p, scalePatch(SHIN, 'b', SHIN_EDGE));
    if (/^foot/.test(p.id) && (p.fill === PAL.skin || p.fill === PAL.skin1)) return ex(p, scalePatch('M0 40 L40 40 L40 60 L0 60 Z', 'b'));
    return p;
  });
}
/** 翼の大きさの倍率と、下へのずらし */
const WING_K = 1.3, WING_DY = 0.6;
/** 背中の翼の部品（形と色は wings.ts。見た目の wing で選ぶ） */
function wingParts(dir: 'front' | 'side' | 'back'): Part[] {
  const def = WINGS[LOOK.wing ?? ''] ?? WINGS.bat;
  // 付け根 (16.6, 33) を中心に大きくして、頭と髪の外へ広げる
  const big = `translate(16.6 ${33 + WING_DY}) scale(${WING_K * (def.k ?? 1)}) translate(-16.6 -33)`;
  // 鱗の色から作る色（竜の翼）
  const sc = parseInt((SCALE || PAL.skin).slice(1), 16);
  const tok: Record<string, string> = { $w: mix(sc, 0x3a1828, 0.28), $w1: mix(sc, 0x1a0c14, 0.5), $b: mix(sc, 0x1a0c14, 0.55), $e: PAL.hairLine };
  const C = (c: string | undefined) => (c && tok[c]) || c;
  const tf = dir === 'side' ? `translate(-2.4 0) ${big}` : big;
  const one = def.pieces.map((w, i): Part => {
    let extra = w.lines ? `<path d="${w.lines}" stroke="${C(w.lineColor ?? w.edge)}" stroke-width="${w.lw ?? 0.4}" fill="none" stroke-linecap="round"/>` : '';
    for (const [x, y] of w.stars ?? []) extra += `<circle cx="${x}" cy="${y}" r="0.28" fill="#ffffff" opacity="0.85"/>`;
    return {
      g: 'b', id: `wing${i}`, d: w.d, fill: C(w.fill)!, sil: true, tf, line: C(w.edge), lw: 0.4,
      layers: w.shade ? [[1, w.shade[0], C(w.shade[1])!]] as [number, string, string][] : undefined,
      dim: dir === 'front' ? 0.12 : undefined,
      extra: extra || undefined,
    };
  });
  // 左右: 右の翼は左の翼を左右反転（大きくする変換の外に反転をかける）
  return dir === 'side' ? one : [...one, ...one.map((p) => ({ ...p, id: `${p.id}r`, tf: `${MIRROR} ${p.tf}` }))];
}

/** 2色の中間（数で返す） */
const mix2 = (a: number, b: number) => parseInt(mix(a, b, 0.5).slice(1), 16);
/** ネレイドの触覚（ウミウシの触角）: 頭の上の2本。節のすじと、色の違う先 */
const ANTENNA = 'M16.4 8.8 Q15.8 5.8 15.0 3.6 Q14.4 1.8 15.6 1.2 Q17.0 1.0 16.8 2.8 Q16.6 5.6 17.8 8.6 Z';
function antennaParts(dir: 'front' | 'side' | 'back'): Part[] {
  const c = LOOK.hairColor;
  const tip = PAL.earIn;
  const mk = (id: string, tf: string | undefined, far = false): Part => ({
    g: 'h', id, d: ANTENNA, fill: mix(c, 0xffffff, far ? 0.2 : 0.4), sil: true, tf, line: PAL.hairLine, lw: 0.4,
    layers: [[3, 'M12 -1 L20 -1 L20 3.0 Q16 2.4 12 3.2 Z', tip], [1, 'M16.6 1 Q17.4 5 18.4 9 L20 9 L20 1 Z', mix(c, 0xffffff, 0.15)]],
    extra: `<path d="M15.1 4.4 Q15.9 4.8 16.8 4.4 M15.4 5.8 Q16.2 6.2 17.1 5.8 M15.8 7.2 Q16.5 7.6 17.4 7.2" stroke="${PAL.hair}" stroke-width="0.3" fill="none" stroke-linecap="round"/>`,
  });
  if (dir === 'side') return [mk('antF', 'translate(5.4 0.2) rotate(10 16.6 8.6)', true), mk('antN', 'translate(2.4 0.4) rotate(-6 16.6 8.6)')];
  const out = 'rotate(-10 16.6 8.6)';
  return [mk('antL', out), mk('antR', `${MIRROR} ${out}`)];
}

/** 新しい人型の絵。区切り1では素体（nude を省略しても素体）。服は区切り5で足す */
export function pawn2Svg(a: Pawn2Art, o: Pawn2Opt = {}): string {
  PAL = palette(a.look);
  LOOK = a.look;
  const sp = SPECIES_BY_KEY[a.species];
  TAIL_KIND = sp?.tail ?? 'fox';
  SPA = sp?.art ?? {};
  IRIS_K = IRIS_K0 * (SPA.irisK ?? 1);
  if (sp) {
    PAL.earIn = hex(sp.earInner);
    PAL.earIn1 = mix(sp.earInner, 0xa84038, 0.3);
    PAL.earHi = mix(sp.earInner, 0xffffff, 0.55);
    if (sp.tailTip !== undefined) { PAL.tipW = hex(sp.tailTip); PAL.tipW1 = mix(sp.tailTip, 0x6a5048, 0.22); }
  }
  if (SPA.skinTint !== undefined) {
    // 肌の影を種族の色みで（ネレイドの青い肌に赤い影が出ないように）
    const sk = a.look.skin, t = SPA.skinTint;
    PAL.skin1 = mix(sk, t, 0.22); PAL.skin2 = mix(sk, t, 0.4); PAL.skinLine = mix(sk, mix2(t, 0x101828), 0.6);
  }
  if (SPA.fur) furPalette();
  if (SPA.scales) scalePalette();
  HAIR_STYLE = HAIR_DONE.has(a.look.hair) ? a.look.hair : 'long';
  SLEEP = !!o.sleep;
  setGeo(a.look);
  const outline = o.outline ?? 2.4;
  const shade = o.shade ?? 2;
  const dir = o.dir ?? 'front';
  // 素体の上に服を重ねる（基準絵の服の部品は使わない）
  const naked = dir === 'back' ? backParts(true) : dir === 'side' ? sideParts(true) : nudeParts(parts());
  let ps = o.nude ? naked : dressUp(naked, dir, a.wear ?? []);
  if (SPA.fur) ps = furify(ps, dir);
  if (SPA.scales) ps = scalify(ps, dir);
  // 獣の耳のない種族（ヒューマン）: 耳を描かない（人の耳も描かない。ユーザー決定）。尻尾のない種族は尻尾を外す
  if (LOOK.ear === 'none') ps = ps.filter((p) => !/^(ear|tuft)/.test(p.id));
  if (TAIL_KIND === 'none') ps = ps.filter((p) => !/^tail/.test(p.id));
  // 触覚（ネレイド）: 頭の上、髪の上
  if (SPA.antennae) ps.push(...antennaParts(dir));
  // こうもりの翼: 正面・横は体の奥、後ろ姿は背中の上（後ろ髪の下）
  if (SPA.wings) {
    const w = wingParts(dir);
    if (dir === 'back') {
      const i = ps.findIndex((p) => p.id === 'body');
      ps.splice(i < 0 ? 0 : i + 1, 0, ...w);
    } else {
      const i = ps.findIndex((p) => p.id === (dir === 'side' ? 'sbody' : 'body'));
      ps.splice(Math.max(0, dir === 'side' ? i : 0), 0, ...w);
    }
  }
  // 大きな足（兎）: 足と靴を、かかとの下を中心に大きく（前と横へのびる）
  if (SPA.feet) {
    const k = SPA.feet;
    const big = dir === 'side' ? `translate(19 54) scale(${k} ${1 + (k - 1) * 0.5}) translate(-19 -54)` : `translate(20 54.2) scale(${k} ${1 + (k - 1) * 0.6}) translate(-20 -54.2)`;
    ps = ps.map((p) => (/^(foot|shoe)/.test(p.id) ? { ...p, tf: p.tf ? `${big} ${p.tf}` : big } : p));
  }
  // 胸元のふわふわ（狐）: たてがみと同じ場所（服の上、頭の下）。正面と横だけ
  if (SPA.ruff && dir !== 'back') {
    const bi = ps.findIndex((p) => p.id === 'body' || p.id === 'sbody' || p.id === 'bust');
    const i = ps.findIndex((p, k) => k > bi && (p.g ?? 'b') === 'h');
    ps.splice(i < 0 ? ps.length : i, 0, ruffPart(dir));
  }
  // 首まわりのたてがみ（種族）: 服の上、頭の下
  if (SPA.mane) {
    // 胴（とその上の服）のあとの、はじめの頭の部品の前（後ろ髪など胴より前に描く頭の部品は飛ばす）
    const bi = ps.findIndex((p) => p.id === 'body' || p.id === 'sbody' || p.id === 'bust');
    const i = ps.findIndex((p, k) => k > bi && (p.g ?? 'b') === 'h');
    ps.splice(i < 0 ? ps.length : i, 0, manePart(dir));
  }
  const inG = (g: 'h' | 'b', s: string) => `<g transform="${GT[g]}${g === 'h' && dir === 'side' ? ` translate(${SIDE_HEAD_DX} 0)` : ''}">${s}</g>`;
  const tfG = (p: Part, s: string) => (p.tf ? `<g transform="${p.tf}">${s}</g>` : s);
  // 影絵（外側の輪郭）。線の幅は倍率で割って、キャンバスでの太さをそろえる
  const sil = (g: 'h' | 'b', fill: string, w: number) => {
    const d = ps.filter((p) => p.sil && (p.g ?? 'b') === g).map((p) => tfG(p, p.pair ? both(`<path d="${p.d}"/>`) : `<path d="${p.d}"/>`)).join('');
    return inG(g, `<g fill="${fill}" stroke="${fill}" stroke-width="${(w / GK[g]).toFixed(2)}" stroke-linejoin="round">${d}</g>`);
  };
  let b = '<defs>' + (SPA.scales ? scaleDefs() : '');
  for (const p of ps) b += `<clipPath id="c-${p.id}"><path d="${p.d}"/></clipPath>${p.cut ? `<clipPath id="k-${p.id}"><path d="${p.cut}"/></clipPath>` : ''}`;
  for (const p of ps) {
    if (!p.fade) continue;
    const [ax, ay, bx, by] = p.fade.map(fx);
    b += `<linearGradient id="fg-${p.id}" gradientUnits="userSpaceOnUse" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>`
      + `<mask id="fm-${p.id}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-60" y="-60" width="160" height="160"><rect x="-60" y="-60" width="160" height="160" fill="url(#fg-${p.id})"/></mask>`;
  }
  b += '</defs>';
  b += sil('b', INK, outline) + sil('h', INK, outline);
  for (const p of ps) {
    const g = p.g ?? 'b';
    let s = p.fill === 'none' ? '' : `<path d="${p.d}" fill="${p.fill}"/>`;
    const ls = (p.layers ?? []).filter(([lv]) => lv === 3 || lv === 0 || lv <= shade);
    if (ls.length) s += `<g clip-path="url(#c-${p.id})">${ls.map(([, d, c]) => `<path d="${d}" fill="${c}"/>`).join('')}</g>`;
    if (p.extra) s += `<g clip-path="url(#c-${p.id})">${p.extra}</g>`;
    if (p.dim) s += `<path d="${p.d}" fill="#140c18" opacity="${p.dim}"/>`;
    if (p.stroke !== '') s += `<path d="${p.stroke ?? p.d}" fill="none" stroke="${p.line ?? INK}" stroke-width="${((p.lw ?? 0.55) / GK[g]).toFixed(2)}" stroke-linejoin="round"/>`;
    if (p.raw) s += p.raw;
    if (p.fade) s = `<g mask="url(#fm-${p.id})">${s}</g>`;
    const one = tfG(p, p.pair ? both(s) : s);
    const edge = p.cutEdge
      ? `<clipPath id="ke-${p.id}"><path d="${p.d}"${p.tf ? ` transform="${p.tf}"` : ''}/></clipPath><path d="${p.cutEdge}" clip-path="url(#ke-${p.id})" fill="none" stroke="${INK}" stroke-width="${(0.7 / GK[g]).toFixed(2)}"/>`
      : '';
    b += inG(g, p.cut ? `<g clip-path="url(#k-${p.id})">${one}</g>${edge}` : one);
  }
  // 顔のパーツ（頭）と胸のリボン（体）
  if (dir === 'front') {
    b += inG('h', faceParts());
  } else if (dir === 'side') b += inG('h', sideFace());
  return svg(40, 56, b);
}
