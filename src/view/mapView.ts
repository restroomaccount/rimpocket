import { Application, Container, Graphics, Text } from 'pixi.js';
import { darkness } from '../core/time';
import { TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { SPECIES_BY_KEY } from '../data/species';
import type { Game } from '../game';
import type { Colonist } from '../sim/colonist';
import { Camera } from './camera';
import { attachInput } from './input';

export const TILE = 32;

function shade(color: number, f: number): number {
  const r = Math.min(255, ((color >> 16) & 255) * f);
  const g = Math.min(255, ((color >> 8) & 255) * f);
  const b = Math.min(255, (color & 255) * f);
  return (r << 16) | (g << 8) | b;
}

function tileNoise(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** マップ描画。world を読むだけで状態は持たない（カメラと表示物のみ） */
export class MapView {
  readonly app = new Application();
  readonly cam = new Camera();
  private root = new Container();
  private terrain = new Graphics();
  private units = new Container();
  private night = new Graphics();
  private selectGfx = new Graphics();
  private colonistSprites = new Map<number, Container>();

  constructor(private game: Game, private el: HTMLElement) {}

  async init(): Promise<void> {
    await this.app.init({
      resizeTo: this.el,
      background: 0x16201b,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    this.el.appendChild(this.app.canvas);
    this.root.addChild(this.terrain, this.units, this.night, this.selectGfx);
    this.app.stage.addChild(this.root);

    this.rebuildWorld();
    this.game.worldReplaced.on(() => this.rebuildWorld());
    attachInput(this.app.canvas, this.cam, (sx, sy) => this.handleTap(sx, sy));

    this.app.ticker.add((t) => {
      const alpha = this.game.update(t.deltaMS / 1000);
      this.render(alpha);
    });
  }

  private rebuildWorld(): void {
    const map = this.game.world.map;
    const g = this.terrain.clear();
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const t = map.get(x, y);
        const n = tileNoise(x, y);
        g.rect(x * TILE, y * TILE, TILE, TILE).fill(shade(TERRAINS[t].color, 0.94 + n * 0.12));
        if (t === TERRAIN_BY_KEY.forest.id) {
          // 木のプレースホルダー
          g.circle(x * TILE + TILE * (0.35 + n * 0.3), y * TILE + TILE * 0.45, TILE * 0.3).fill(0x2c5a2b);
        } else if (t === TERRAIN_BY_KEY.rock.id && n > 0.5) {
          g.rect(x * TILE + 6, y * TILE + 8, TILE - 14, TILE - 16).fill(0x67676c);
        }
      }
    }
    for (const s of this.colonistSprites.values()) s.destroy({ children: true });
    this.colonistSprites.clear();

    this.cam.boundsW = map.width * TILE;
    this.cam.boundsH = map.height * TILE;
    this.cam.x = this.cam.boundsW / 2;
    this.cam.y = this.cam.boundsH / 2;
    this.cam.scale = 0;
    const c = this.game.world.colonists[0];
    if (c) {
      this.cam.x = (c.x + 0.5) * TILE;
      this.cam.y = (c.y + 0.5) * TILE;
    }
  }

  private makeColonistSprite(c: Colonist): Container {
    const sp = SPECIES_BY_KEY[c.species];
    const ct = new Container();
    const g = new Graphics();
    const r = TILE * 0.32;
    // 耳（プレースホルダー）
    g.poly([-r * 0.9, -r * 0.4, -r * 0.55, -r * 1.45, -r * 0.1, -r * 0.8]).fill(sp.earColor);
    g.poly([r * 0.9, -r * 0.4, r * 0.55, -r * 1.45, r * 0.1, -r * 0.8]).fill(sp.earColor);
    g.circle(0, 0, r).fill(sp.color).stroke({ width: 2, color: 0x3a2a20 });
    const label = new Text({
      text: c.name,
      style: { fontSize: 11, fill: 0xffffff, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' },
      resolution: 3,
    });
    label.anchor.set(0.5, 0);
    label.y = r + 1;
    ct.addChild(g, label);
    this.units.addChild(ct);
    return ct;
  }

  /** 住人の描画上の位置（px, タイル中心） */
  private colonistPos(c: Colonist): [number, number] {
    const p = c.moveProgress;
    return [(c.fromX + (c.x - c.fromX) * p + 0.5) * TILE, (c.fromY + (c.y - c.fromY) * p + 0.5) * TILE];
  }

  private handleTap(sx: number, sy: number): void {
    const [wx, wy] = this.cam.screenToWorld(sx, sy);
    const world = this.game.world;
    // 住人優先（タッチは指が太いので判定を広めに）
    const hitR = Math.max(TILE * 0.7, 22 / this.cam.scale);
    let best: Colonist | undefined, bestD = Infinity;
    for (const c of world.colonists) {
      const [cx, cy] = this.colonistPos(c);
      const d = Math.hypot(cx - wx, cy - wy);
      if (d < hitR && d < bestD) (best = c), (bestD = d);
    }
    if (best) return this.game.select({ kind: 'colonist', id: best.id });
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (world.map.inBounds(tx, ty)) this.game.select({ kind: 'tile', x: tx, y: ty });
    else this.game.select(null);
  }

  private render(_alpha: number): void {
    const cam = this.cam;
    const w = this.app.screen.width, h = this.app.screen.height;
    cam.viewW = w;
    cam.viewH = h;
    cam.minScale = Math.min(w, h) / (Math.max(cam.boundsW, cam.boundsH) * 1.1);
    if (cam.scale === 0) cam.scale = w / (TILE * 13); // 初期: 横13マス程度
    cam.scale = Math.min(cam.maxScale, Math.max(cam.minScale, cam.scale));

    this.root.scale.set(cam.scale);
    this.root.position.set(w / 2 - cam.x * cam.scale, h / 2 - cam.y * cam.scale);

    const world = this.game.world;
    for (const c of world.colonists) {
      let s = this.colonistSprites.get(c.id);
      if (!s) this.colonistSprites.set(c.id, (s = this.makeColonistSprite(c)));
      const [px, py] = this.colonistPos(c);
      s.position.set(px, py);
    }

    const dark = darkness((world.tick % 60000) / 60000);
    this.night.clear().rect(0, 0, cam.boundsW, cam.boundsH).fill({ color: 0x0b1030, alpha: dark * 0.5 });

    const sel = this.game.selection;
    const sg = this.selectGfx.clear();
    const lw = 2 / cam.scale;
    if (sel?.kind === 'tile') {
      sg.rect(sel.x * TILE, sel.y * TILE, TILE, TILE).stroke({ width: lw * 1.5, color: 0xffe066 });
    } else if (sel?.kind === 'colonist') {
      const c = world.colonists.find((c) => c.id === sel.id);
      if (c) {
        const [px, py] = this.colonistPos(c);
        sg.circle(px, py, TILE * 0.55).stroke({ width: lw * 1.5, color: 0xffe066 });
      }
    }
  }
}
