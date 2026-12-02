/** 2Dカメラ: world座標(px) ⇔ 画面座標(px) */
export class Camera {
  x = 0; // 画面中央が指すworld座標
  y = 0;
  scale = 1;
  minScale = 0.2;
  maxScale = 3;
  viewW = 1;
  viewH = 1;
  boundsW = 1;
  boundsH = 1;

  screenToWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.viewW / 2) / this.scale + this.x, (sy - this.viewH / 2) / this.scale + this.y];
  }

  panByScreen(dx: number, dy: number): void {
    this.x -= dx / this.scale;
    this.y -= dy / this.scale;
    this.clamp();
  }

  /** 画面上の点(sx,sy)を固定したままズーム */
  zoomAt(sx: number, sy: number, factor: number): void {
    const [wx, wy] = this.screenToWorld(sx, sy);
    this.scale = Math.min(this.maxScale, Math.max(this.minScale, this.scale * factor));
    const [wx2, wy2] = this.screenToWorld(sx, sy);
    this.x += wx - wx2;
    this.y += wy - wy2;
    this.clamp();
  }

  clamp(): void {
    this.x = Math.min(this.boundsW, Math.max(0, this.x));
    this.y = Math.min(this.boundsH, Math.max(0, this.y));
  }
}
