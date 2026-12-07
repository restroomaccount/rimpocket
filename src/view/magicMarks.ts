/** 魔法まわりの描画: ジョブのマーク（名前の左に装飾付きの1文字）と、身体強化中のオーラ */
import { Container, Graphics, Text } from 'pixi.js';
import { JOB_BY_KEY } from '../data/jobs';
import type { MagicState } from '../sim/magic';

const MARK_R = 5.2;

export interface MagicHolder {
  root: Container;
  /** 名前（マークはこの左に並べる） */
  label: Text;
  marks?: Container;
  markSig?: string;
  aura?: Graphics;
  /** ドライアディケーション中の葉のオーラ */
  leaf?: Graphics;
  /** 指揮官のオーダーの範囲の輪（key と半径が変わったら作り直す） */
  order?: Graphics;
  orderSig?: string;
}

/** ジョブのマーク1つ（金の縁取り・ジョブの色の丸・白い1文字） */
function jobMark(key: string): Container {
  const d = JOB_BY_KEY[key];
  const c = new Container();
  const g = new Graphics()
    .circle(0, 0, MARK_R + 1.6).fill({ color: 0xf0c860, alpha: 0.35 }) // 光
    .circle(0, 0, MARK_R + 0.9).fill(0x3a2810) // 外の縁
    .circle(0, 0, MARK_R + 0.2).fill(0xf0c860) // 金の輪
    .circle(0, 0, MARK_R - 0.9).fill(d?.color ?? 0x888888)
    .ellipse(-1.2, -2, 2.6, 1.3).fill({ color: 0xffffff, alpha: 0.35 }); // つや
  // 上の飾り（小さなひし形）
  g.poly([0, -MARK_R - 3.4, 1.3, -MARK_R - 1.8, 0, -MARK_R - 0.4, -1.3, -MARK_R - 1.8]).fill(0xf0c860).stroke({ width: 0.6, color: 0x3a2810 });
  const t = new Text({ text: d?.mark ?? '?', style: { fontSize: 7, fill: 0xffffff, fontWeight: '900', stroke: { color: 0x1a1008, width: 1.6 } }, resolution: 4 });
  t.anchor.set(0.5, 0.52);
  c.addChild(g, t);
  return c;
}

/** ジョブのマークを名前の左に並べる（ジョブが変わったときだけ作り直す） */
export function syncJobMarks(h: MagicHolder, m: MagicState | undefined): void {
  const sig = m?.jobs.join(',') ?? '';
  if (h.markSig === sig) return;
  h.markSig = sig;
  h.marks?.destroy({ children: true });
  h.marks = undefined;
  if (!sig) return;
  const box = new Container();
  m!.jobs.forEach((j, k) => {
    const mk = jobMark(j);
    mk.x = -k * (MARK_R * 2 + 2);
    box.addChild(mk);
  });
  box.x = -h.label.width / 2 - MARK_R - 2;
  box.y = h.label.y + h.label.height / 2;
  h.marks = box;
  h.root.addChild(box);
}

/** 身体強化中のオーラ（足元の光と、体を包むゆらめき）。t: 秒 */
export function syncAura(h: MagicHolder, on: boolean, t: number, behind: Container): void {
  if (!on) {
    if (h.aura) h.aura.visible = false;
    return;
  }
  if (!h.aura) {
    const g = new Graphics()
      .ellipse(0, 7, 15, 5.5).fill({ color: 0xff7a2a, alpha: 0.5 })
      .ellipse(0, -7, 13, 19).fill({ color: 0xff9a40, alpha: 0.22 })
      .ellipse(0, -7, 13, 19).stroke({ width: 2, color: 0xff6a1a, alpha: 0.85 })
      .ellipse(0, -7, 9, 15).stroke({ width: 1, color: 0xffd080, alpha: 0.7 });
    // 立ちのぼる火の粉
    for (const [x, y, r] of [[-11, -14, 1.6], [10, -20, 1.4], [-6, -27, 1.2], [7, -4, 1.3], [0, -30, 1]] as const) g.circle(x, y, r).fill({ color: 0xffe0a0, alpha: 0.9 });
    h.aura = g;
    h.root.addChildAt(g, Math.max(0, h.root.getChildIndex(behind)));
  }
  h.aura.visible = true;
  const p = Math.sin(t * 4.2 + (h.root.x + h.root.y) * 0.01);
  h.aura.alpha = 0.75 + 0.25 * p;
  h.aura.scale.set(1 + 0.06 * p, 1 + 0.04 * p);
}

/** ドライアディケーション中のオーラ（足元の緑の輪と、まわりを回る葉）。t: 秒 */
export function syncLeafAura(h: MagicHolder, on: boolean, t: number, behind: Container): void {
  if (!on) {
    if (h.leaf) h.leaf.visible = false;
    return;
  }
  if (!h.leaf) {
    const g = new Graphics()
      .ellipse(0, 7, 15, 5.5).fill({ color: 0x5ac040, alpha: 0.35 })
      .ellipse(0, 7, 15, 5.5).stroke({ width: 1.6, color: 0xb8f080, alpha: 0.9 });
    for (const [x, y, r] of [[-13, -10, 0.5], [12, -18, -0.6], [-4, -28, 1.2], [9, -2, 2]] as const) {
      g.ellipse(x, y, 3.2, 1.6).fill({ color: 0x6ad040, alpha: 0.95 });
      g.moveTo(x - 2.4 * Math.cos(r), y - 2.4 * Math.sin(r)).lineTo(x + 2.4 * Math.cos(r), y + 2.4 * Math.sin(r)).stroke({ width: 0.6, color: 0x2a6a20 });
    }
    h.leaf = g;
    h.root.addChildAt(g, Math.max(0, h.root.getChildIndex(behind)));
  }
  h.leaf.visible = true;
  const p = Math.sin(t * 2.4 + (h.root.x + h.root.y) * 0.01);
  h.leaf.alpha = 0.8 + 0.2 * p;
  h.leaf.y = p * 1.5;
}

/** オーダーの色（アタック=赤・ディフェンス=青・ワーク=黄） */
const ORDER_COLOR: Record<string, number> = { atkorder: 0xe8503a, deforder: 0x4a90e0, workorder: 0xe8b830 };

/**
 * 指揮官のオーダー中の範囲の輪（足元を中心に、半径 r マスの四角。px = 1マスの大きさ）と、頭上の小さな旗。t: 秒
 */
export function syncOrderAura(h: MagicHolder, key: string | undefined, r: number, px: number, t: number, behind: Container): void {
  if (!key) {
    if (h.order) h.order.visible = false;
    return;
  }
  const sig = `${key}:${r}`;
  if (h.orderSig !== sig) {
    h.order?.destroy();
    h.orderSig = sig;
    const col = ORDER_COLOR[key] ?? 0xffffff;
    const half = (r + 0.5) * px;
    const g = new Graphics()
      .roundRect(-half, -half + px * 0.25, half * 2, half * 2, px * 0.6).fill({ color: col, alpha: 0.05 })
      .roundRect(-half, -half + px * 0.25, half * 2, half * 2, px * 0.6).stroke({ width: 2, color: col, alpha: 0.55 })
      .ellipse(0, 7, 15, 5.5).fill({ color: col, alpha: 0.35 })
      .ellipse(0, 7, 15, 5.5).stroke({ width: 1.4, color: col, alpha: 0.9 });
    // 頭上の小さな旗
    g.moveTo(10, -30).lineTo(10, -14).stroke({ width: 1.2, color: 0x3a2810 });
    g.poly([10, -30, 18, -27, 10, -24]).fill(col).stroke({ width: 0.6, color: 0x3a2810 });
    h.order = g;
    h.root.addChildAt(g, Math.max(0, h.root.getChildIndex(behind)));
  }
  h.order!.visible = true;
  h.order!.alpha = 0.8 + 0.2 * Math.sin(t * 2 + (h.root.x + h.root.y) * 0.01);
}
