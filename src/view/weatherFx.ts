import { Graphics, Sprite, Texture } from 'pixi.js';
import { snowLevel } from '../data/weather';
import { STRIKE_SHOW } from '../sim/weather';
import type { World } from '../sim/world';

const TILE = 32;
/** 稲妻が見えている時間（ms） */
const BOLT_MS = 700;

function hash(n: number): number {
  let h = Math.imul(n ^ 0x5bd1e995, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** 天気ごとの降るものの見た目（画面座標） */
const FALL: Record<string, { n: number; len: number; slant: number; speed: number; alpha: number; color: number; width: number; tint?: [number, number] }> = {
  rain: { n: 140, len: 14, slant: 0.18, speed: 1.6, alpha: 0.45, color: 0xc4dcf4, width: 1.2, tint: [0x30405a, 0.08] },
  drizzle: { n: 120, len: 6, slant: 0.08, speed: 1.0, alpha: 0.35, color: 0xdce8f4, width: 1, tint: [0xd8e0ea, 0.2] },
  thunder: { n: 170, len: 17, slant: 0.2, speed: 1.9, alpha: 0.5, color: 0xc4d4ec, width: 1.3, tint: [0x182238, 0.2] },
  rainstorm: { n: 230, len: 22, slant: 0.55, speed: 2.4, alpha: 0.5, color: 0xc0d0e4, width: 1.4, tint: [0x26303c, 0.24] },
};

/**
 * 天気の描画: 積雪（マップに重ねる）・火（炎）・雷（稲妻と画面の光）・雨や雪（画面に降らせる）。
 * World を読むだけ。乱数は使わずハッシュと時刻で動かす。
 */
export class WeatherFx {
  /** 積雪（1マス1ピクセルの画像を引き伸ばす。なめらかな縁） */
  readonly snowLayer = new Sprite();
  /** 炎（夜の暗さの上に描いて光って見えるように） */
  readonly fireLayer = new Graphics();
  /** 稲妻（マップ座標） */
  readonly boltLayer = new Graphics();
  /** 雨・雪・霧・稲光（画面座標） */
  readonly skyLayer = new Graphics();
  private snowCanvas = document.createElement('canvas');
  private snowTex: Texture | null = null;
  private drawnSnow = -1;
  private snowAt = 0;
  private t = 0;
  private flashAt = -Infinity;

  constructor(private world: () => World) {}

  reset(): void {
    this.drawnSnow = -1;
    this.seen.clear();
  }

  /** 毎フレーム。dt: 秒、running: 時間が進んでいるか、view: 見えている範囲（マス） */
  update(dt: number, running: boolean, view: { x0: number; y0: number; x1: number; y1: number }, screenW: number, screenH: number): void {
    const w = this.world();
    if (running) this.t += dt;
    this.drawSnow(w);
    this.drawFires(w, view);
    this.drawBolts(w);
    this.drawSky(w, screenW, screenH);
  }

  private drawSnow(w: World): void {
    this.snowLayer.visible = w.snowAny;
    if (!w.snowAny) return;
    const now = performance.now();
    if (this.drawnSnow === w.snowVersion || now < this.snowAt) return;
    this.snowAt = now + 400;
    this.drawnSnow = w.snowVersion;
    const cv = this.snowCanvas;
    if (cv.width !== w.width || cv.height !== w.height || !this.snowTex) {
      cv.width = w.width;
      cv.height = w.height;
      this.snowTex?.destroy(true);
      this.snowTex = Texture.from(cv);
      this.snowTex.source.scaleMode = 'linear';
      this.snowLayer.texture = this.snowTex;
      this.snowLayer.width = w.width * TILE;
      this.snowLayer.height = w.height * TILE;
    }
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(w.width, w.height);
    const d = img.data;
    for (let i = 0; i < w.snow.length; i++) {
      const lv = snowLevel(w.snow[i]);
      if (!lv) continue;
      const k = i * 4;
      d[k] = 244;
      d[k + 1] = 248;
      d[k + 2] = 252;
      d[k + 3] = lv === 2 ? 225 : 140;
    }
    ctx.putImageData(img, 0, 0);
    this.snowTex.source.update();
  }

  private drawFires(w: World, v: { x0: number; y0: number; x1: number; y1: number }): void {
    const g = this.fireLayer.clear();
    if (!w.fires.map.size) return;
    const t = this.t;
    for (const [i, f] of w.fires.map) {
      const x = i % w.width, y = (i / w.width) | 0;
      if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
      const cx = (x + 0.5) * TILE, by = (y + 0.9) * TILE;
      const s = 0.55 + 0.45 * f.size;
      // 光のにじみ
      g.circle(cx, by - TILE * 0.35, TILE * (0.45 + 0.35 * f.size)).fill({ color: 0xff8a30, alpha: 0.14 + 0.12 * f.size });
      // 炎3つ（ゆらゆら）。外側の赤・中の橙・芯の黄
      for (let k = 0; k < 3; k++) {
        const ph = hash(i * 3 + k) * 6.28;
        const fl = 0.78 + 0.22 * Math.sin(t * (9 + k * 2.3) + ph);
        const ox = (k - 1) * TILE * 0.24 * s + Math.sin(t * 5 + ph) * 1.5;
        const hh = TILE * (k === 1 ? 1.05 : 0.7) * s * fl;
        const ww = TILE * (k === 1 ? 0.3 : 0.22) * s;
        this.flame(g, cx + ox, by, ww, hh, 0xe8401a, 0.9);
        this.flame(g, cx + ox, by, ww * 0.72, hh * 0.75, 0xff9a28, 0.95);
        this.flame(g, cx + ox, by, ww * 0.4, hh * 0.45, 0xffe680, 0.95);
      }
    }
  }

  private flame(g: Graphics, cx: number, by: number, ww: number, hh: number, color: number, alpha: number): void {
    g.moveTo(cx - ww, by)
      .quadraticCurveTo(cx - ww, by - hh * 0.55, cx, by - hh)
      .quadraticCurveTo(cx + ww, by - hh * 0.55, cx + ww, by)
      .quadraticCurveTo(cx, by + ww * 0.7, cx - ww, by)
      .fill({ color, alpha });
  }

  /** 落雷を見つけた時刻（画面の時間で光らせる。速度を上げても見える長さは同じ） */
  private seen = new Map<number, number>();

  private drawBolts(w: World): void {
    const g = this.boltLayer.clear();
    const now = performance.now();
    for (const s of w.strikes) {
      if (!this.seen.has(s.at)) {
        this.seen.set(s.at, now);
        if (w.tick - s.at <= STRIKE_SHOW) this.flashAt = now;
      }
    }
    for (const [at, t0] of this.seen) {
      const age = (now - t0) / BOLT_MS;
      if (age >= 1) {
        if (!w.strikes.some((s) => s.at === at)) this.seen.delete(at);
        continue;
      }
      const s = w.strikes.find((x) => x.at === at);
      if (!s) continue;
      const a = 1 - age;
      const x = (s.i % w.width + 0.5) * TILE, y = (((s.i / w.width) | 0) + 0.5) * TILE;
      // 上空からジグザグに
      const top = y - TILE * 14;
      g.moveTo(x + (hash(s.at) - 0.5) * TILE * 3, top);
      const n = 9;
      for (let k = 1; k <= n; k++) {
        const yy = top + ((y - top) * k) / n;
        const jx = k === n ? 0 : (hash(s.at * 31 + k) - 0.5) * TILE * 1.4;
        g.lineTo(x + jx, yy);
      }
      g.stroke({ width: 12, color: 0x9fc8ff, alpha: 0.4 * a });
      g.moveTo(x + (hash(s.at) - 0.5) * TILE * 3, top);
      for (let k = 1; k <= n; k++) {
        const yy = top + ((y - top) * k) / n;
        const jx = k === n ? 0 : (hash(s.at * 31 + k) - 0.5) * TILE * 1.4;
        g.lineTo(x + jx, yy);
      }
      g.stroke({ width: 4, color: 0xffffff, alpha: a });
      g.circle(x, y, TILE * 0.7 * a + 4).fill({ color: 0xfff6c0, alpha: 0.5 * a });
    }
  }

  private drawSky(w: World, W: number, H: number): void {
    const g = this.skyLayer.clear();
    const kind = w.sky.kind;
    const t = this.t;
    const area = Math.max(0.6, (W * H) / (390 * 760));
    const f = FALL[kind];
    if (f) {
      if (f.tint) g.rect(0, 0, W, H).fill({ color: f.tint[0], alpha: f.tint[1] });
      const n = Math.round(f.n * area);
      const span = H + f.len + 40;
      for (let k = 0; k < n; k++) {
        const x0 = hash(k * 2 + 1) * (W + H * f.slant);
        const p = (hash(k * 2 + 2) + t * f.speed * (0.8 + 0.4 * hash(k + 77))) % 1;
        const y = p * span - f.len - 20;
        const x = ((x0 - y * f.slant) % (W + 40) + W + 40) % (W + 40) - 20;
        g.moveTo(x, y).lineTo(x - f.len * f.slant, y + f.len);
      }
      g.stroke({ width: f.width, color: f.color, alpha: f.alpha });
    } else if (kind === 'snow') {
      g.rect(0, 0, W, H).fill({ color: 0xe8eef6, alpha: 0.08 });
      const n = Math.round(110 * area);
      for (let k = 0; k < n; k++) {
        const sp = 0.12 + 0.12 * hash(k + 5);
        const p = (hash(k * 2 + 2) + t * sp) % 1;
        const y = p * (H + 20) - 10;
        const x = (hash(k * 2 + 1) * W + Math.sin(t * 1.3 + k) * 10 + W) % W;
        g.circle(x, y, 1.3 + 1.4 * hash(k + 9));
      }
      g.fill({ color: 0xffffff, alpha: 0.85 });
    }
    // 稲光（落雷の瞬間に画面が白く光る）
    const fa = (performance.now() - this.flashAt) / 380;
    if (fa >= 0 && fa < 1) g.rect(0, 0, W, H).fill({ color: 0xf4f8ff, alpha: 0.5 * (1 - fa) });
  }
}
