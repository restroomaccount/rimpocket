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
    case 'trough': {
      g.roundRect(px + 2, py + T * 0.25, T - 4, T * 0.5, 4).fill({ color: tint(0x8a5a32), alpha: a });
      const f = Math.min(1, (th.feed ?? 0) / 6);
      if (!bp && f > 0) g.rect(px + 5, py + T * 0.32 + (1 - f) * T * 0.3, T - 10, f * T * 0.3).fill(0xe6cf6a);
      break;
    }
    case 'researchbench':
      g.roundRect(px + 1, py + 4, T - 2, T - 8, 3).fill({ color: tint(0x8a6a48), alpha: a });
      g.rect(px + T * 0.2, py + T * 0.28, T * 0.3, T * 0.22).fill({ color: tint(0xf4f0e6), alpha: a });
      g.circle(px + T * 0.72, py + T * 0.42, T * 0.09).fill({ color: tint(0x5a8ad8), alpha: a });
      break;
    case 'lamp':
    case 'climate':
    case 'growth':
    case 'healing': {
      const col = { lamp: 0xffe27a, climate: 0x7ad8ff, growth: 0x8ef07a, healing: 0xff9ad0 }[th.def]!;
      const lit = !bp && (th.fuel ?? 0) > 0;
      g.rect(px + T * 0.3, py + T * 0.62, T * 0.4, T * 0.28).fill({ color: tint(0x5a5a66), alpha: a });
      g.poly([px + T / 2, py + T * 0.1, px + T * 0.72, py + T * 0.42, px + T / 2, py + T * 0.68, px + T * 0.28, py + T * 0.42])
        .fill({ color: bp ? 0x6aa8ff : lit ? col : 0x7a7480, alpha: a });
      if (!bp && !lit) g.circle(px + T * 0.8, py + T * 0.2, T * 0.12).fill(0xd0544a); // 魔石切れ
      break;
    }
    case 'stonewall':
      g.rect(px, py, T, T).fill({ color: tint(0x9a9aa2), alpha: a });
      if (!bp) {
        g.rect(px, py + T / 2, T, 1.5).fill(0x6e6e76);
        g.rect(px + T / 2, py, 1.5, T / 2).fill(0x6e6e76);
      }
      break;
    case 'stonefloor':
      g.rect(px, py, T, T).fill({ color: tint(0xb4b0a6), alpha: bp ? 0.35 : 1 });
      if (!bp) g.rect(px + 1, py + 1, T - 2, T - 2).stroke({ width: 1, color: 0x8f8b82 });
      break;
    case 'stove':
      g.roundRect(px + 2, py + 2, T - 4, T - 4, 4).fill({ color: tint(0x6d6f78), alpha: a });
      g.circle(px + T * 0.35, py + T * 0.4, T * 0.12).fill({ color: tint(0x2b2b30), alpha: a });
      g.circle(px + T * 0.65, py + T * 0.4, T * 0.12).fill({ color: tint(0x2b2b30), alpha: a });
      if (th.craft) g.circle(px + T * 0.5, py + T * 0.72, T * 0.1).fill(0xff9a3c);
      break;
    case 'craftbench':
      g.roundRect(px + 2, py + 4, T - 4, T - 8, 3).fill({ color: tint(0x9a6b3f), alpha: a });
      g.rect(px + 4, py + T * 0.62, T - 8, 2).fill({ color: tint(0x6b4a2b), alpha: a });
      g.rect(px + T * 0.25, py + T * 0.28, T * 0.08, T * 0.26).fill({ color: tint(0x8a8d96), alpha: a });
      g.rect(px + T * 0.18, py + T * 0.24, T * 0.22, T * 0.08).fill({ color: tint(0x8a8d96), alpha: a });
      g.roundRect(px + T * 0.52, py + T * 0.3, T * 0.3, T * 0.2, 2).fill({ color: tint(0xd8c39a), alpha: a });
      if (th.craft) g.circle(px + T * 0.8, py + T * 0.75, T * 0.08).fill(0xffd34d);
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

export function drawAnimal(g: Graphics, def: string, color: number, size: number, tame: boolean, T: number): void {
  const r = T * size;
  g.clear();
  if (def === 'cloudsheep') {
    for (const [ox, oy] of [[-0.5, 0], [0.5, 0], [0, -0.45], [0, 0.35]]) g.circle(ox * r, oy * r, r * 0.7).fill(color);
    g.circle(r * 0.9, -r * 0.2, r * 0.4).fill(0x6a5f58);
  } else if (def === 'moongoat') {
    g.ellipse(0, 0, r * 1.1, r * 0.75).fill(color).stroke({ width: 1.5, color: 0x6a6f80 });
    g.circle(r * 0.95, -r * 0.45, r * 0.45).fill(color).stroke({ width: 1.5, color: 0x6a6f80 });
    g.poly([r * 0.8, -r * 0.8, r * 0.7, -r * 1.4, r * 1.0, -r * 0.85]).fill(0xc9b57a);
  } else {
    g.circle(0, 0, r).fill(color).stroke({ width: 1.5, color: 0x8a6a20 });
    g.poly([r * 0.9, -r * 0.1, r * 1.5, r * 0.1, r * 0.9, r * 0.3]).fill(0xf0902a);
    g.circle(r * 0.35, -r * 0.3, r * 0.15).fill(0x2a2018);
  }
  if (tame) g.circle(-r * 0.9, -r * 0.9, T * 0.08).fill(0xff7aa8);
}

export function drawPasture(g: Graphics, px: number, py: number, T: number): void {
  g.rect(px + 1, py + 1, T - 2, T - 2).fill({ color: 0xbfe88a, alpha: 0.2 });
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
