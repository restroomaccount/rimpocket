/**
 * 【基準絵 その4・凍結】女性・正面の基準（全種族の女性の正面はこの素体を基準にする。ユーザー決定）。このファイルは変えない。改変は foxProto.ts で行い、見比べページでこれと並べる。
 * 以下は凍結したときの foxProto.ts の説明。
 *
 * 見た目の作り直しの試作（手順2-1）。ゲームからは呼ばない。見比べは `scripts/style-proto.ts`。
 * 腕と袖は描かない（ユーザー決定）。
 * 目標: アニメ調のデフォルメ（約2.5頭身・太い外側の輪郭と細い内側の線・影2段＋ハイライト・描き込んだ目・強い明暗の対比）。
 * キャンバスは今と同じ 40×56（足の裏 y≈53.5、横の中心 x=20）。座標はキャンバスで直接描く。
 *
 * 描き方:
 * 1. 外側の輪郭: すべての部品の形を濃い色の太い線で塗った「影絵」を一番下に敷く（白い縁は付けない: ユーザー決定）
 * 2. 部品ごとに 基本色 → 影1 → 影2 → ハイライト（部品の形で切り抜く）→ 細い内側の線
 */
import { svg } from '../svg';

export interface BaseOpt {
  /** 外側の輪郭の太さ（線の幅。外に見えるのは半分） */
  outline?: number;
  /** 影の段数（0〜2）。比べる用 */
  shade?: number;
  /** 素体（何も身につけていない体。確認用） */
  nude?: boolean;
}

const INK = '#22141f';
const PAL = {
  hair: '#ee8a2c', hair1: '#c8601c', hair2: '#8c3614', hairHi: '#ffd28e', hairLine: '#6a2410',
  tipW: '#fbf6ee', tipW1: '#d8cfc4',
  earIn: '#fff0dc', earIn1: '#f0c8a0', earTip: '#2c1c1e',
  skin: '#ffe6d6', skin1: '#f4bfa8', skin2: '#e0957e', skinLine: '#a8505a',
  cloth: '#2a2430', cloth1: '#18141e', cloth2: '#0c0a10', clothHi: '#585068',
  white: '#fbf8f4', white1: '#d6d0d8',
  accent: '#d8283a', accent1: '#8e1424',
  iris: '#f0a020', iris1: '#b85a10', iris2: '#5a2008', irisHi: '#ffe070',
  blush: '#ff8a8a',
};

/** 左右反転（キャンバスの中心 x=20） */
const MIR = 'matrix(-1 0 0 1 40 0)';
const both = (s: string) => `${s}<g transform="${MIR}">${s}</g>`;

interface Part {
  id: string;
  d: string;
  fill: string;
  /** 影絵（外側の輪郭）に入れるか */
  sil?: boolean;
  /** 部品の形で切り抜いて重ねる塗り（影・ハイライト）。[段, d, 色]。段 1/2 は影、0 はハイライト */
  layers?: [number, string, string][];
  /** 内側の線の色（省略で INK） */
  line?: string;
  lw?: number;
  /** 左右対称に2つ描く */
  pair?: boolean;
  /** 部品の形で切り抜いた上乗せ（線の描き込みなど） */
  extra?: string;
  /** 内側の線を引く形（省略で d）。閉じない線で、つなぎ目に線を出さないときに使う */
  stroke?: string;
  /** 頭（h）か体（b）か。頭と体は別の倍率で置く */
  g?: 'h' | 'b';
}

/**
 * 頭と体は描いた座標から別々の倍率で置く（頭身を調整しやすいように）。
 * 頭: 描いた座標の あご y=28.6 → キャンバス HEAD_CHIN、倍率 KH。体: 足の裏 y=53.8 → 53.5、倍率 KB。
 */
const KH = 0.74;
const KB = 0.86;
/** 首は短く（ユーザー指摘）: あごを服の襟のすぐ上に置く */
const HEAD_CHIN = 32.6;
const GT = {
  h: `translate(20 ${HEAD_CHIN}) scale(${KH}) translate(-20 -28.6)`,
  b: `translate(20 53.5) scale(${KB}) translate(-20 -53.8)`,
};
const GK = { h: KH, b: KB };

// ---------------------------------------------------------------------
// 形（キャンバスの座標）
// ---------------------------------------------------------------------

/** 前髪の下の縁: 毛の束の先を順にたどる（右→左）。各束は Q で少し曲げる */
function strandEdge(pts: [number, number][], bend = 0.6): string {
  let s = '';
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2 + (y1 > y0 ? bend : -bend) * 0.4;
    const my = (y0 + y1) / 2 + bend;
    s += ` Q${mx.toFixed(2)} ${my.toFixed(2)} ${x1} ${y1}`;
  }
  return s;
}

const BANG_PTS: [number, number][] = [
  [30.6, 19.5], [28.8, 23.6], [27.6, 16.6], [25.8, 20.2], [24.4, 15.6], [22.4, 19.8],
  [20.8, 15.2], [18.6, 19.9], [17.2, 15.6], [15.2, 20.2], [13.4, 16.6], [11.2, 23.6], [9.4, 19.5],
];
/** 頭の髪（頭頂と前髪） */
const HAIR_TOP = `M9.4 19.5 C8.4 11.4 13.2 6.6 20 6.6 C26.8 6.6 31.6 11.4 30.6 19.5${strandEdge(BANG_PTS, 0.5)} Z`;
/** 前髪の影を顔に落とす形（前髪の縁を下にずらした帯） */
const BANG_SHADOW = `M9 14 L31 14 L31 ${19.5 + 1.4}${strandEdge(BANG_PTS.map(([x, y]) => [x, +(y + 1.5).toFixed(2)] as [number, number]), 0.5)} Z`;

/** 顔（上は前髪に隠れる） */
const FACE = 'M11.6 13 L28.4 13 L28.4 18.2 C28.6 24 26.8 28.6 20 28.6 C13.2 28.6 11.4 24 11.6 18.2 Z';

/** 横の髪（左）。顔の横を胸のあたりまで */
const SIDE_LOCK = 'M9.6 16.6 Q7.8 23.6 8.6 30.4 Q9.4 32.8 10.4 31.6 Q10.8 33.4 11.8 31.4 Q12.6 25.2 12.6 18.6 Z';

/** 後ろ髪（背中に流れる長い髪） */
const BACK_HAIR = 'M9.6 13.6 C5.4 21 5.8 33.6 7.4 40.6 Q9.2 38.6 10.4 41.4 Q11.8 38.4 13.6 40 L26.4 40 Q28.2 38.4 29.6 41.4 Q30.8 38.6 32.6 40.6 C34.2 33.6 34.6 21 30.4 13.6 Z';

/** 耳（左）。大きく、外へ開く */
const EAR = 'M11.2 13.4 Q6.6 6.8 7.0 0.6 Q13.8 2.4 17.0 9.2 Z';
const EAR_IN = 'M11.6 11.4 Q8.6 6.6 8.6 2.8 Q13.0 4.6 15.0 9.4 Z';
const EAR_TIP = 'M4 -2 L16 -2 L16 4.2 Q11 2.6 4 5.4 Z';

/** 尻尾（右後ろ）。体と同じくらい大きな筆尻尾 */
const TAIL = 'M22.6 41.6 C30 45.4 40.4 42.6 41.2 32.4 C41.8 24.6 38.4 18.6 33.8 18.4 C31.2 18.4 30.2 20.8 31.8 23.4 C34.2 27.6 33.4 35 24.8 38.2 Z';
const TAIL_TIP = 'M28 12 L46 12 L46 30.8 L43.4 29 L41.4 30.8 L39.4 28.4 L37.2 30.2 L35.2 27.6 L33.2 28.6 L31.4 26.2 L28 27 Z';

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
const BODY_L = 'M17.0 29.4 C15.2 29.5 13.9 30.3 13.8 32.0 C13.2 34.2 14.8 36.0 15.6 37.6 C16.0 39.0 12.6 40.0 12.5 42.6 C12.4 44.8 13.9 46.4 14.9 48.0';
const BODY_R = 'M25.1 48.0 C26.1 46.4 27.6 44.8 27.5 42.6 C27.4 40.0 24.0 39.0 24.4 37.6 C25.2 36.0 26.8 34.2 26.2 32.0 C26.1 30.3 24.8 29.5 23.0 29.4';
const BODY_GAP = 'M19.4 48.0 Q20 46.0 20.6 48.0';
const BODY = `${BODY_L} L19.4 48.0 Q20 46.0 20.6 48.0 L25.1 48.0 ${BODY_R.replace('M25.1 48.0 ', '')} Z`;
/** 素体の脚（左）。肌は細く見えるので、ひざから下を靴下のときより少し太く（見た目の太さをそろえる） */
const LEG_NUDE = 'M13.7 41.2 Q13.1 44.6 14.4 46.8 Q15.6 49.2 15.9 52.4 L19.1 52.4 Q19.1 49.6 19.5 47.2 Q19.9 44.6 19.8 41.2 Z';
/** 素足（左） */
const FOOT = 'M16.0 51.3 Q15.2 52.6 15.6 53.4 Q16.4 54.1 17.7 54.0 L18.9 53.8 Q19.3 52.6 18.9 51.3 Z';

/** 素体の部品に置き換える: 服・襟・靴を外し、胴と素足を肌で描く。脚の靴下の塗りも外す */
function nudeParts(ps: Part[]): Part[] {
  const cloth = new Set<string>([PAL.cloth, PAL.cloth1, PAL.cloth2, PAL.clothHi]);
  const out: Part[] = [];
  for (const p of ps) {
    if (p.id === 'collar') continue;
    // 首は胴より先に描く（首の下の縁の線が首輪のように見えないように）
    if (p.id === 'neck') continue;
    if (p.id === 'leg') out.push({ ...p, d: LEG_NUDE, layers: (p.layers ?? []).filter(([, , c]) => !cloth.has(c)) });
    else if (p.id === 'shoe') out.push({ g: 'b', id: 'foot', d: FOOT, fill: PAL.skin, sil: true, pair: true, line: PAL.skinLine, layers: [[1, 'M17.6 51 L19 51 L19 54 L17.8 54 Z', PAL.skin1]] });
    else if (p.id === 'dress') {
      const neck = ps.find((q) => q.id === 'neck');
      if (neck) out.push(neck);
      out.push({
        g: 'b', id: 'body', d: BODY, fill: PAL.skin, sil: true, line: PAL.skinLine,
        stroke: `${BODY_L} ${BODY_R} ${BODY_GAP} M20 43.4 Q20.1 45.2 20 47.0`,
        layers: [
          // 右側の影（胴から腰・太ももへ）
          [1, 'M21.6 30 Q24.2 34.6 23.6 37.8 Q26.6 40.4 26.0 44.6 Q25.4 46.6 24.0 48.6 L28 48.6 L28 29 Z', PAL.skin1],
          // 胸の下のやわらかい影
          [1, 'M14.6 34.2 Q17.2 35.8 19.6 34.6 Q17.6 36.8 15.0 35.8 Z M25.4 34.2 Q22.8 35.8 20.4 34.6 Q22.4 36.8 25.0 35.8 Z', PAL.skin1],
          [0, 'M15.8 32.4 Q17.0 31.8 18.0 32.4 Q16.8 32.6 16.2 33.4 Z M24.2 32.4 Q23.0 31.8 22.0 32.4 Q23.2 32.6 23.8 33.4 Z', '#fff4ec'],
          // 足の付け根と、太ももの内側の影
          [1, 'M16.4 41.6 Q18.4 43.0 20 42.8 Q21.6 43.0 23.6 41.6 Q22 43.8 20 44.0 Q18 43.8 16.4 41.6 Z', PAL.skin1],
          [1, 'M19.0 44.2 Q19.6 46 19.2 48.6 L20.8 48.6 Q20.4 46 21.0 44.2 L20 43.6 Z', PAL.skin1],
          // 光（肩・お尻の横・太もも）
          [0, 'M15.0 31.4 Q16.2 30.4 17.6 30.4 Q16.2 31.2 15.6 32.4 Z', '#fff4ec'],
          [0, 'M13.6 41.6 Q13.6 43.6 14.8 45.4 Q14.4 43.4 14.6 41.4 Z', '#fff4ec'],
        ],
        extra: `<path d="M20 38.4 l0 0.9" stroke="${PAL.skinLine}" stroke-width="0.4" stroke-linecap="round" opacity="0.7"/><path d="M17.6 30.4 Q18.8 31.0 20 30.8 Q21.2 31.0 22.4 30.4" stroke="${PAL.skinLine}" stroke-width="0.3" fill="none" opacity="0.6"/>`,
      });
    } else out.push(p);
  }
  return out;
}

function parts(): Part[] {
  return [
    {
      id: 'tail', d: TAIL, fill: PAL.hair, sil: true, line: PAL.hairLine, g: 'b',
      layers: [
        [1, 'M22 39.6 C31 43.6 39.6 39.8 40.4 30.4 L44 30 L44 46 L22 46 Z', PAL.hair1],
        [2, 'M22 42.6 C31 45 38.4 42.6 40.6 37 L44 42 L22 46 Z', PAL.hair2],
        [0, 'M35.4 31 Q38.2 32.6 37.8 36 Q36.8 33.4 35.4 32.4 Z', PAL.hairHi],
        [3, TAIL_TIP, PAL.tipW],
        [3, 'M38.4 18 Q41.6 22 41.4 30 L46 30 L46 16 Z', PAL.tipW1],
        [3, 'M28 27 L31.4 26.2 L33.2 28.6 L35.2 27.6 L37.2 30.2 L39.4 28.4 L41.4 30.8 L43.4 29 L46 30.8 L46 31.8 L28 29 Z', PAL.tipW1],
      ],
      extra: '<path d="M26.8 40.2 Q32 39.4 35.4 35 M29.4 41.8 Q35.4 40.8 37.8 35.8 M35.6 20.6 Q37.4 21.6 38.4 23.6" stroke="#6a2410" stroke-width="0.5" fill="none" stroke-linecap="round" opacity="0.7"/>',
    },
    {
      g: 'h', id: 'bhair', d: BACK_HAIR, fill: PAL.hair1, sil: true, line: PAL.hairLine,
      layers: [
        [2, 'M6 30 Q12 36 13.6 40 L26.4 40 Q28 36 34 30 L34 44 L6 44 Z', PAL.hair2],
        [2, 'M12 13 L28 13 L28 40 L12 40 Z', PAL.hair2],
      ],
      extra: '<path d="M8.2 26 Q8.4 33 9.4 38.4 M31.8 26 Q31.6 33 30.6 38.4" stroke="#6a2410" stroke-width="0.45" fill="none" stroke-linecap="round" opacity="0.7"/>',
    },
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
      g: 'h', id: 'face', d: FACE, fill: PAL.skin, sil: true, line: PAL.skinLine,
      layers: [
        [1, BANG_SHADOW, PAL.skin1],
        [2, 'M14 26.6 Q20 29.8 26 26.6 L26 30 L14 30 Z', PAL.skin1],
      ],
    },
    {
      g: 'h', id: 'ear', d: EAR, fill: PAL.hair, sil: true, pair: true, line: PAL.hairLine,
      layers: [
        [3, EAR_IN, PAL.earIn],
        [1, 'M11.8 11.6 Q9.6 7.4 9.4 3.6 L8.4 3 Q8.4 7.4 11.4 11.8 Z', PAL.earIn1],
        [3, EAR_TIP, PAL.earTip],
        [1, 'M14.6 9.6 Q12.8 4.6 7 0.6 L18 0 L18 10 Z', PAL.hair1],
      ],
      extra: '<path d="M10.2 10.6 q0.8 -2.4 2.4 -3.4 M11.4 11.2 q0.8 -1.8 2.2 -2.4" stroke="#ffffff" stroke-width="0.4" fill="none" stroke-linecap="round"/>',
    },
    {
      g: 'h', id: 'lock', d: SIDE_LOCK, fill: PAL.hair, sil: true, pair: true, line: PAL.hairLine,
      layers: [
        [1, 'M11 18 Q11.4 25 10.4 32 L13 32 L13 18 Z', PAL.hair1],
        [2, 'M8 28.6 Q9.6 30.2 12.6 28.8 L12.6 34 L8 34 Z', PAL.hair2],
        [0, 'M9.2 21 Q8.8 24 9.2 26.6 L9.8 26.6 Q9.5 24 9.9 21 Z', PAL.hairHi],
      ],
    },
    {
      g: 'h', id: 'htop', d: HAIR_TOP, fill: PAL.hair, sil: true, line: PAL.hairLine,
      layers: [
        // 影1: 右側と前髪の根元
        [1, 'M24 6 C30 8 32 13 31 20 L24 20 Q27 13 24 6 Z', PAL.hair1],
        [1, 'M8 17.4 Q20 14.6 32 17.4 L32 25 L8 25 Z', PAL.hair1],
        // 影2: 束の間の深い影
        [2, 'M17.2 15.6 L18.2 18.4 L18.8 15.2 Z M24.4 15.6 L23.6 18.2 L22.8 15.4 Z M13.4 16.6 L14.4 19.4 L14.8 16.2 Z M27.6 16.6 L26.4 19.4 L26.0 16.4 Z', PAL.hair2],
        // 光の輪（とぎれとぎれの帯）
        [0, 'M11.2 12.6 Q13.4 10.2 16.2 9.6 L16.6 10.8 Q14 11.4 12.2 13.6 Z M17.8 9.2 Q20.6 8.8 23.2 9.4 L23 10.6 Q20.6 10.1 18 10.4 Z M24.8 9.8 Q27.2 10.8 28.4 12.4 L27.4 13.2 Q26.2 11.8 24.4 11 Z', PAL.hairHi],
      ],
      extra: '<path d="M20 7.4 Q18.4 11 19.2 15 M15 8.8 Q13 12 13.6 16.4 M25 8.8 Q27 12 26.4 16.4" stroke="#6a2410" stroke-width="0.4" fill="none" stroke-linecap="round" opacity="0.55"/>',

    },
  ];
}

/** 目（左）。大きく、虹彩3層＋縦長の瞳孔＋光2つ、濃い上まつ毛で少し半目（参考の絵の落ち着いた目） */
function eye(): string {
  const cx = 16.0, cy = 22.8;
  return [
    // 白目
    `<path d="M13.0 21.6 Q16 20.4 18.9 21.4 Q19.2 24.6 16.2 25.4 Q13.2 25 13.0 21.6 Z" fill="#ffffff"/>`,
    // 虹彩（下が明るい）
    `<clipPath id="eyeC"><path d="M13.0 21.6 Q16 20.4 18.9 21.4 Q19.2 24.6 16.2 25.4 Q13.2 25 13.0 21.6 Z"/></clipPath>`,
    `<g clip-path="url(#eyeC)">`,
    `<ellipse cx="${cx}" cy="${cy + 0.3}" rx="2.05" ry="2.6" fill="${PAL.iris}"/>`,
    `<ellipse cx="${cx}" cy="${cy - 0.5}" rx="2.05" ry="1.9" fill="${PAL.iris1}"/>`,
    `<path d="M${cx - 2.1} ${cy - 1.4} Q${cx} ${cy - 0.2} ${cx + 2.1} ${cy - 1.4} L${cx + 2.1} ${cy - 3} L${cx - 2.1} ${cy - 3} Z" fill="${PAL.iris2}"/>`,
    `<ellipse cx="${cx}" cy="${cy + 1.5}" rx="1.3" ry="0.8" fill="${PAL.irisHi}" opacity="0.85"/>`,
    `<ellipse cx="${cx}" cy="${cy + 0.2}" rx="0.55" ry="1.5" fill="${PAL.iris2}"/>`,
    `<ellipse cx="${cx}" cy="${cy + 0.3}" rx="2.05" ry="2.6" fill="none" stroke="${PAL.iris2}" stroke-width="0.35"/>`,
    `</g>`,
    // 光
    `<circle cx="${cx + 0.9}" cy="${cy - 0.5}" r="0.42" fill="#ffffff"/>`,
    `<circle cx="${cx - 0.9}" cy="${cy + 1.3}" r="0.22" fill="#ffffff"/>`,
    // 上まつ毛（太い。外の端をはねる）と、まぶたの影
    `<path d="M12.4 21.9 Q15.6 19.6 19.4 21.0 L19.0 21.9 Q15.8 20.9 13.2 22.6 Z" fill="${INK}"/>`,
    `<path d="M12.4 21.9 L11.4 21.4 L12.8 22.8 Z" fill="${INK}"/>`,
    `<path d="M13.4 22.2 Q16 21.2 18.8 21.8" stroke="#5a3a50" stroke-width="0.35" fill="none" opacity="0.5"/>`,
    // 下まつ毛（細い）
    `<path d="M14.4 25.0 Q16.2 25.7 18.2 24.6" stroke="${PAL.skinLine}" stroke-width="0.35" fill="none" stroke-linecap="round"/>`,
    // まゆ（前髪から少しのぞく）
    `<path d="M13.6 19.0 Q15.6 18.2 17.8 18.8" stroke="${PAL.hairLine}" stroke-width="0.4" fill="none" stroke-linecap="round" opacity="0.7"/>`,
  ].join('');
}

function faceParts(): string {
  const big = (s: string) => `<g transform="translate(16 22.2) scale(0.84) translate(-16 -22.8)">${s}</g>`;
  const right = `<g transform="${MIR}">${big(eye().replace(/eyeC/g, 'eyeCR'))}</g>`;
  return big(eye()) + right
    // ほお
    + `<ellipse cx="13.6" cy="25.8" rx="1.5" ry="0.7" fill="${PAL.blush}" opacity="0.45"/><ellipse cx="26.4" cy="25.8" rx="1.5" ry="0.7" fill="${PAL.blush}" opacity="0.45"/>`
    + `<path d="M12.8 25.6 l0.6 -0.5 M13.8 25.6 l0.6 -0.5" stroke="${PAL.skinLine}" stroke-width="0.25" opacity="0.6"/>`
    // 口（小さな微笑み）
    + `<path d="M19.0 26.6 Q20 27.3 21.0 26.6" stroke="${PAL.skinLine}" stroke-width="0.45" fill="none" stroke-linecap="round"/>`
;
}

/** 胸のリボン（差し色） */
const RIBBON = `<path d="M18 30.6 L20 31.6 L22 30.6 L21.8 32.8 L20 31.8 L18.2 32.8 Z" fill="${PAL.accent}" stroke="${PAL.accent1}" stroke-width="0.35"/><circle cx="20" cy="31.7" r="0.6" fill="${PAL.accent1}"/>`;

export function baseFox4Svg(o: BaseOpt = {}): string {
  const outline = o.outline ?? 2.4;
  const shade = o.shade ?? 2;
  const ps = o.nude ? nudeParts(parts()) : parts();
  const inG = (g: 'h' | 'b', s: string) => `<g transform="${GT[g]}">${s}</g>`;
  const AHO = 'M19.6 7.4 Q18.6 3.6 21.4 2.6 Q20 4.4 20.8 7.2';
  // 影絵（外側の輪郭）。線の幅は倍率で割って、キャンバスでの太さをそろえる
  const sil = (g: 'h' | 'b', fill: string, w: number) => {
    const d = ps.filter((p) => p.sil && (p.g ?? 'b') === g).map((p) => (p.pair ? both(`<path d="${p.d}"/>`) : `<path d="${p.d}"/>`)).join('')
      + (g === 'h' ? `<path d="${AHO}"/>` : '');
    return inG(g, `<g fill="${fill}" stroke="${fill}" stroke-width="${(w / GK[g]).toFixed(2)}" stroke-linejoin="round">${d}</g>`);
  };
  let b = '<defs>';
  for (const p of ps) b += `<clipPath id="c-${p.id}"><path d="${p.d}"/></clipPath>`;
  b += '</defs>';
  b += sil('b', INK, outline) + sil('h', INK, outline);
  for (const p of ps) {
    const g = p.g ?? 'b';
    let s = `<path d="${p.d}" fill="${p.fill}"/>`;
    const ls = (p.layers ?? []).filter(([lv]) => lv === 3 || lv === 0 || lv <= shade);
    if (ls.length) s += `<g clip-path="url(#c-${p.id})">${ls.map(([, d, c]) => `<path d="${d}" fill="${c}"/>`).join('')}</g>`;
    if (p.extra) s += `<g clip-path="url(#c-${p.id})">${p.extra}</g>`;
    s += `<path d="${p.stroke ?? p.d}" fill="none" stroke="${p.line ?? INK}" stroke-width="${((p.lw ?? 0.55) / GK[g]).toFixed(2)}" stroke-linejoin="round"/>`;
    b += inG(g, p.pair ? both(s) : s);
  }
  // アホ毛・顔のパーツ（頭）と胸のリボン（体）
  b += inG('h', `<path d="${AHO}" fill="${PAL.hair}" stroke="${PAL.hairLine}" stroke-width="0.6" stroke-linejoin="round"/>` + faceParts());
  if (!o.nude) b += inG('b', RIBBON);
  return svg(40, 56, b);
}
