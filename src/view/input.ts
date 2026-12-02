import type { Camera } from './camera';

const TAP_MOVE_PX = 10;
const TAP_TIME_MS = 350;

export interface InputHandlers {
  tap(sx: number, sy: number): void;
  /** true なら1本指ドラッグは「塗り」になる（建築モード） */
  painting(): boolean;
  paintStart(sx: number, sy: number): void;
  paintMove(sx: number, sy: number): void;
  paintEnd(commit: boolean): void;
  /** 指でカメラを動かした（追従の解除など） */
  panned?(): void;
}

/**
 * タッチ/マウス入力:
 *  通常: 1本指ドラッグ=パン, 2本指=ピンチズーム+パン, 短いタップ=選択
 *  建築モード: 1本指ドラッグ=塗り / タップ=1マス配置, 2本指=ピンチ（塗りは取り消し）
 */
export function attachInput(el: HTMLElement, cam: Camera, h: InputHandlers): void {
  const pointers = new Map<number, { x: number; y: number }>();
  let tapCandidate: { id: number; x: number; y: number; t: number } | null = null;
  let paintingNow = false;
  let pinchDist = 0;
  let pinchMid = { x: 0, y: 0 };

  const local = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pinchInfo = () => {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      tapCandidate = { id: e.pointerId, x: p.x, y: p.y, t: performance.now() };
    } else {
      tapCandidate = null;
      if (paintingNow) (h.paintEnd(false), (paintingNow = false));
      if (pointers.size === 2) ({ dist: pinchDist, mid: pinchMid } = pinchInfo());
    }
  });

  el.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      if (tapCandidate && Math.hypot(p.x - tapCandidate.x, p.y - tapCandidate.y) > TAP_MOVE_PX) {
        if (h.painting()) {
          paintingNow = true;
          h.paintStart(tapCandidate.x, tapCandidate.y);
        }
        tapCandidate = null;
      }
      if (paintingNow) h.paintMove(p.x, p.y);
      else if (!tapCandidate) {
        cam.panByScreen(p.x - prev.x, p.y - prev.y);
        h.panned?.();
      }
    } else if (pointers.size === 2) {
      const { dist, mid } = pinchInfo();
      if (pinchDist > 0) cam.zoomAt(mid.x, mid.y, dist / pinchDist);
      cam.panByScreen(mid.x - pinchMid.x, mid.y - pinchMid.y);
      h.panned?.();
      pinchDist = dist;
      pinchMid = mid;
    }
  });

  const end = (e: PointerEvent, cancelled: boolean) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (!cancelled && tapCandidate && tapCandidate.id === e.pointerId && performance.now() - tapCandidate.t < TAP_TIME_MS) {
      h.tap(tapCandidate.x, tapCandidate.y);
    }
    if (paintingNow && pointers.size === 0) {
      h.paintEnd(!cancelled);
      paintingNow = false;
    }
    tapCandidate = null;
    if (pointers.size === 2) ({ dist: pinchDist, mid: pinchMid } = pinchInfo());
  };
  el.addEventListener('pointerup', (e) => end(e, false));
  el.addEventListener('pointercancel', (e) => end(e, true));

  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      cam.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
}
