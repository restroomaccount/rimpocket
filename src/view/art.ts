import type { Graphics } from 'pixi.js';

/** ゾーン・指定の印（Graphics で描く）。物や地形の絵は art/svg.ts */
export function drawPasture(g: Graphics, px: number, py: number, T: number): void {
  g.rect(px + 1, py + 1, T - 2, T - 2).fill({ color: 0xbfe88a, alpha: 0.2 });
}

export function drawField(g: Graphics, px: number, py: number, T: number): void {
  g.rect(px + 1, py + 1, T - 2, T - 2).fill({ color: 0x5a3e22, alpha: 0.45 });
  g.rect(px + 1, py + T * 0.5, T - 2, 1.5).fill({ color: 0x3e2a15, alpha: 0.5 });
}

export function drawDesignation(g: Graphics, kind: string, px: number, py: number, T: number): void {
  const color = kind === 'cut' ? 0xffd34d : kind === 'mine' ? 0x9fe0ff : kind === 'uninstall' ? 0xc49aff : kind === 'deconduit' ? 0x4aa0f0 : kind === 'unfloor' ? 0xffa24d : 0xff6b5a;
  g.rect(px + 2, py + 2, T - 4, T - 4).stroke({ width: 2, color, alpha: 0.95 });
  g.circle(px + T - 7, py + 7, 4).fill(color);
}
