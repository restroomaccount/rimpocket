import type { Graphics } from 'pixi.js';
import { ITEM_BY_KEY } from '../data/items';
import { THING_BY_KEY } from '../data/things';
import { CROP_BY_KEY } from '../data/crops';
import type { Thing } from '../sim/types';

/**
 * プレースホルダーの見た目。後でスプライトに差し替えるときはここを置き換える。
 * (px, py) はタイル左上のピクセル座標、T はタイルサイズ。
 */
export function drawThing(g: Graphics, th: Thing, px: number, py: number, T: number): void {
  const bp = !!th.bp;
  const a = bp ? 0.45 : 1;
  const tint = (c: number) => (bp ? 0x6aa8ff : c);
  const d = THING_BY_KEY[th.def];
  if (d.crop) {
    const g4 = Math.floor(Math.min(1, th.growth ?? 0) * 4) / 4; // 4段階
    const col = CROP_BY_KEY[d.crop].color;
    const r = T * (0.08 + g4 * 0.22);
    g.circle(px + T * 0.3, py + T * 0.35, r).fill(col);
    g.circle(px + T * 0.7, py + T * 0.65, r).fill(col);
    if (g4 >= 1) g.circle(px + T * 0.5, py + T * 0.5, T * 0.1).fill(0xfff2b0);
    return;
  }
  switch (th.def) {
    case 'stove':
      g.roundRect(px + 2, py + 2, T - 4, T - 4, 4).fill({ color: tint(0x6d6f78), alpha: a });
      g.circle(px + T * 0.35, py + T * 0.4, T * 0.12).fill({ color: tint(0x2b2b30), alpha: a });
      g.circle(px + T * 0.65, py + T * 0.4, T * 0.12).fill({ color: tint(0x2b2b30), alpha: a });
      if (th.craft) g.circle(px + T * 0.5, py + T * 0.72, T * 0.1).fill(0xff9a3c);
      break;
    case 'tree':
      g.rect(px + T * 0.44, py + T * 0.55, T * 0.12, T * 0.35).fill(0x6b4a2b);
      g.circle(px + T / 2, py + T * 0.42, T * 0.34).fill(0x2f6b2e);
      g.circle(px + T * 0.42, py + T * 0.36, T * 0.16).fill({ color: 0x4f8f45, alpha: 0.7 });
      break;
    case 'bush': {
      g.circle(px + T / 2, py + T * 0.55, T * 0.3).fill(0x3f7f3a);
      if ((th.growth ?? 0) >= 1) {
        for (const [ox, oy] of [[0.38, 0.48], [0.6, 0.5], [0.48, 0.66], [0.62, 0.68], [0.35, 0.65]]) {
          g.circle(px + T * ox, py + T * oy, T * 0.06).fill(0xd8324f);
        }
      }
      break;
    }
    case 'wall':
      g.rect(px, py, T, T).fill({ color: tint(0x8a5a32), alpha: a });
      if (!bp) g.rect(px + 2, py + 2, T - 4, T - 4).stroke({ width: 2, color: 0x5e3b1f });
      break;
    case 'door':
      g.rect(px + 2, py + T * 0.3, T - 4, T * 0.4).fill({ color: tint(0xc08a4a), alpha: a });
      if (!bp) g.rect(px + 2, py + T * 0.3, T - 4, T * 0.4).stroke({ width: 2, color: 0x5e3b1f });
      break;
    case 'bed':
      g.roundRect(px + 4, py + 3, T - 8, T - 6, 4).fill({ color: tint(0x7a8fd0), alpha: a });
      g.roundRect(px + 7, py + 5, T - 14, T * 0.25, 3).fill({ color: tint(0xf4f0e6), alpha: a });
      break;
    case 'woodfloor':
      g.rect(px, py, T, T).fill({ color: tint(0xb98b56), alpha: bp ? 0.35 : 1 });
      if (!bp) for (let k = 1; k < 4; k++) g.rect(px, py + (T * k) / 4, T, 1).fill(0x9a7044);
      break;
  }
  if (bp && th.bp!.progress > 0) {
    g.rect(px + 3, py + T - 6, (T - 6) * th.bp!.progress, 3).fill(0xffe066);
  }
}

export function drawItem(g: Graphics, def: string, count: number, px: number, py: number, T: number): void {
  const d = ITEM_BY_KEY[def];
  const s = T * (0.35 + Math.min(1, count / d.stackMax) * 0.25);
  if (d.group === 'meal') {
    // 料理はお皿つき
    g.circle(px + T / 2, py + T / 2, T * 0.32).fill(0xf4f0e6).stroke({ width: 1.5, color: 0x2a2018 });
    g.circle(px + T / 2, py + T / 2, s * 0.45).fill(d.color);
    return;
  }
  g.roundRect(px + (T - s) / 2, py + (T - s) / 2, s, s, 3).fill(d.color).stroke({ width: 1.5, color: 0x2a2018 });
}

export function drawField(g: Graphics, px: number, py: number, T: number): void {
  g.rect(px + 1, py + 1, T - 2, T - 2).fill({ color: 0x5a3e22, alpha: 0.45 });
  g.rect(px + 1, py + T * 0.5, T - 2, 1.5).fill({ color: 0x3e2a15, alpha: 0.5 });
}

export function drawDesignation(g: Graphics, kind: string, px: number, py: number, T: number): void {
  const color = kind === 'cut' ? 0xffd34d : kind === 'mine' ? 0x9fe0ff : 0xff6b5a;
  g.rect(px + 2, py + 2, T - 4, T - 4).stroke({ width: 2, color, alpha: 0.95 });
  g.circle(px + T - 7, py + 7, 4).fill(color);
}
