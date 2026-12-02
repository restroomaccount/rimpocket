import type { Camera } from './camera';

const TAP_MOVE_PX = 10;
const TAP_TIME_MS = 350;

/**
 * タッチ/マウス入力: 1本指ドラッグ=パン, 2本指=ピンチズーム+パン, 短いタップ=選択。
 * ブラウザ標準のジェスチャーは canvas 上で無効化している（touch-action: none）。
 */
export function attachInput(el: HTMLElement, cam: Camera, onTap: (sx: number, sy: number) => void): void {
  const pointers = new Map<number, { x: number; y: number }>();
  let tapCandidate: { id: number; x: number; y: number; t: number } | null = null;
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
    if (pointers.size === 1) tapCandidate = { id: e.pointerId, x: p.x, y: p.y, t: performance.now() };
    else {
      tapCandidate = null;
      if (pointers.size === 2) ({ dist: pinchDist, mid: pinchMid } = pinchInfo());
    }
  });

  el.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      if (tapCandidate && Math.hypot(p.x - tapCandidate.x, p.y - tapCandidate.y) > TAP_MOVE_PX) tapCandidate = null;
      if (!tapCandidate) cam.panByScreen(p.x - prev.x, p.y - prev.y);
    } else if (pointers.size === 2) {
      const { dist, mid } = pinchInfo();
      if (pinchDist > 0) cam.zoomAt(mid.x, mid.y, dist / pinchDist);
      cam.panByScreen(mid.x - pinchMid.x, mid.y - pinchMid.y);
      pinchDist = dist;
      pinchMid = mid;
    }
  });

  const end = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (tapCandidate && tapCandidate.id === e.pointerId && performance.now() - tapCandidate.t < TAP_TIME_MS) {
      onTap(tapCandidate.x, tapCandidate.y);
    }
    tapCandidate = null;
    if (pointers.size === 2) ({ dist: pinchDist, mid: pinchMid } = pinchInfo());
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', (e) => {
    tapCandidate = null;
    end(e);
  });

  // PC確認用: ホイールズーム
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = { x: e.offsetX, y: e.offsetY };
      cam.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
}
