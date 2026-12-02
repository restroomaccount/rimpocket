import type { Visitor } from '../sim/visitors';
import { FACTION_BY_KEY } from '../data/factions';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { darkness, TICKS_PER_DAY } from '../core/time';
import { TERRAINS } from '../data/terrain';
import { SPECIES_BY_KEY } from '../data/species';
import { ITEM_BY_KEY } from '../data/items';
import { toolShape, type Game } from '../game';
import type { Colonist } from '../sim/types';
import { Camera } from './camera';
import { attachInput } from './input';
import { drawAnimal, drawDesignation, drawField, drawItem, drawPasture, drawThing } from './art';
import { ANIMAL_BY_KEY } from '../data/animals';
import type { Animal } from '../sim/animals';
import type { Enemy } from '../sim/enemies';
import { ENEMY_BY_KEY } from '../data/enemies';
import { orderMove } from '../sim/colonist';
import { hpOf, maxHpOf } from '../sim/combat';
import { THING_BY_KEY } from '../data/things';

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

interface ColonistSprite {
  root: Container;
  body: Container;
  carry: Graphics;
  emote: Text;
  hp: Graphics;
  flag: Text;
}

interface EnemySprite {
  root: Container;
  body: Container;
  emote: Text;
  hp: Graphics;
  tag: Text;
}

/** マップ描画。world を読むだけ（カメラ・塗りプレビューのみ自前の状態） */
export class MapView {
  readonly app = new Application();
  readonly cam = new Camera();
  private root = new Container();
  private terrain = new Graphics();
  private objects = new Graphics();
  private units = new Container();
  private night = new Graphics();
  private lights = new Graphics();
  private enemySprites = new Map<number, EnemySprite>();
  private visitorSprites = new Map<number, EnemySprite>();
  private fx = new Graphics();
  private animalSprites = new Map<number, { root: Container; body: Graphics; label: Text; tame: boolean }>();
  private overlay = new Graphics();
  /** 画面座標で描く襲撃者への矢印 */
  private pointer = new Graphics();
  private sprites = new Map<number, ColonistSprite>();
  private drawnVersion = -1;
  private drawnTerrain = -1;
  private paintFrom: [number, number] | null = null;
  private moveMark: { x: number; y: number; until: number } | null = null;
  private paintTiles: [number, number][] = [];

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
    this.lights.blendMode = 'add';
    this.root.addChild(this.terrain, this.objects, this.units, this.night, this.lights, this.fx, this.overlay);
    this.app.stage.addChild(this.root, this.pointer);

    this.resetWorld();
    this.game.worldReplaced.on(() => this.resetWorld());
    this.game.focus.on(({ x, y }) => {
      this.cam.x = (x + 0.5) * TILE;
      this.cam.y = (y + 0.5) * TILE;
      this.cam.clamp();
    });
    attachInput(this.app.canvas, this.cam, {
      tap: (sx, sy) => this.handleTap(sx, sy),
      painting: () => !!this.game.tool && toolShape(this.game.tool) !== 'single',
      paintStart: (sx, sy) => {
        this.paintFrom = this.tileAt(sx, sy);
        this.paintTiles = [this.paintFrom];
      },
      paintMove: (sx, sy) => this.paintMove(sx, sy),
      panned: () => {
        if (this.game.followId) {
          this.game.followId = 0;
          this.game.changed.emit();
        }
      },
      paintEnd: (commit) => {
        if (commit && this.paintTiles.length) this.game.applyTool(this.paintTiles);
        this.paintFrom = null;
        this.paintTiles = [];
      },
    });

    this.app.ticker.add((t) => {
      this.game.update(t.deltaMS / 1000);
      this.render();
    });
  }

  private tileAt(sx: number, sy: number): [number, number] {
    const [wx, wy] = this.cam.screenToWorld(sx, sy);
    return [Math.floor(wx / TILE), Math.floor(wy / TILE)];
  }

  private paintMove(sx: number, sy: number): void {
    if (!this.paintFrom || !this.game.tool) return;
    const [tx, ty] = this.tileAt(sx, sy);
    if (toolShape(this.game.tool) === 'rect') {
      const [ax, ay] = this.paintFrom;
      const tiles: [number, number][] = [];
      for (let y = Math.min(ay, ty); y <= Math.max(ay, ty); y++)
        for (let x = Math.min(ax, tx); x <= Math.max(ax, tx); x++) tiles.push([x, y]);
      this.paintTiles = tiles.slice(0, 2500);
    } else {
      // なぞった線（前回位置から補間）
      const last = this.paintTiles[this.paintTiles.length - 1];
      let [x, y] = last;
      while (x !== tx || y !== ty) {
        const dx = tx - x, dy = ty - y;
        if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx);
        else y += Math.sign(dy);
        if (!this.paintTiles.some(([px, py]) => px === x && py === y)) this.paintTiles.push([x, y]);
      }
    }
  }

  private resetWorld(): void {
    for (const s of this.sprites.values()) s.root.destroy({ children: true });
    this.sprites.clear();
    for (const s of this.animalSprites.values()) s.root.destroy({ children: true });
    this.animalSprites.clear();
    for (const s of this.enemySprites.values()) s.root.destroy({ children: true });
    this.enemySprites.clear();
    for (const s of this.visitorSprites.values()) s.root.destroy({ children: true });
    this.visitorSprites.clear();
    this.drawnVersion = -1;
    this.drawnTerrain = -1;
    const w = this.game.world;
    this.cam.boundsW = w.width * TILE;
    this.cam.boundsH = w.height * TILE;
    this.cam.scale = 0;
    const c = w.colonists[0];
    this.cam.x = c ? (c.x + 0.5) * TILE : this.cam.boundsW / 2;
    this.cam.y = c ? (c.y + 0.5) * TILE : this.cam.boundsH / 2;
  }

  private drawTerrain(): void {
    const map = this.game.world.map;
    const g = this.terrain.clear();
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const t = TERRAINS[map.get(x, y)];
        const n = tileNoise(x, y);
        g.rect(x * TILE, y * TILE, TILE, TILE).fill(shade(t.color, 0.94 + n * 0.12));
        if (t.key === 'rock' && n > 0.5) g.rect(x * TILE + 6, y * TILE + 8, TILE - 14, TILE - 16).fill(0x67676c);
      }
    }
  }

  private drawObjects(): void {
    const w = this.game.world;
    const g = this.objects.clear();
    // 床 → ゾーン → 物 → アイテム → 指定
    for (const th of w.things.values()) if (THING_BY_KEY[th.def].layer === 'floor') drawThing(g, th, th.x * TILE, th.y * TILE, TILE);
    for (const i of w.fields.keys()) {
      const [x, y] = w.xy(i);
      drawField(g, x * TILE, y * TILE, TILE);
    }
    for (let i = 0; i < w.pasture.length; i++) {
      if (!w.pasture[i]) continue;
      const [x, y] = w.xy(i);
      drawPasture(g, x * TILE, y * TILE, TILE);
    }
    for (let i = 0; i < w.stockpile.length; i++) {
      if (!w.stockpile[i]) continue;
      const [x, y] = w.xy(i);
      g.rect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2).fill({ color: 0xffe9a8, alpha: 0.22 });
    }
    for (const th of w.things.values()) if (THING_BY_KEY[th.def].layer === 'main') drawThing(g, th, th.x * TILE, th.y * TILE, TILE);
    for (const [i, s] of w.items) {
      const [x, y] = w.xy(i);
      drawItem(g, s.def, s.count, x * TILE, y * TILE, TILE);
    }
    for (const [i, d] of w.designations) {
      const [x, y] = w.xy(i);
      drawDesignation(g, d, x * TILE, y * TILE, TILE);
    }
  }

  private makeSprite(c: Colonist): ColonistSprite {
    const sp = SPECIES_BY_KEY[c.species];
    const root = new Container();
    const body = new Container();
    const g = new Graphics();
    const r = TILE * 0.32;
    g.poly([-r * 0.9, -r * 0.4, -r * 0.55, -r * 1.45, -r * 0.1, -r * 0.8]).fill(sp.earColor);
    g.poly([r * 0.9, -r * 0.4, r * 0.55, -r * 1.45, r * 0.1, -r * 0.8]).fill(sp.earColor);
    g.circle(0, 0, r).fill(sp.color).stroke({ width: 2, color: 0x3a2a20 });
    body.addChild(g);
    const label = new Text({
      text: c.name,
      style: { fontSize: 11, fill: 0xffffff, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' },
      resolution: 3,
    });
    label.anchor.set(0.5, 0);
    label.y = r + 1;
    const carry = new Graphics();
    const emote = new Text({
      text: '',
      style: { fontSize: 12, fill: 0x3a2a20, fontWeight: 'bold', stroke: { color: 0xffffff, width: 4 } },
      resolution: 3,
    });
    emote.anchor.set(0.5, 1);
    emote.y = -r * 1.5;
    const hp = new Graphics();
    const flag = new Text({ text: '⚑', style: { fontSize: 12, fill: 0xff5a4a, stroke: { color: 0xffffff, width: 3 } }, resolution: 3 });
    flag.anchor.set(0.5, 1);
    flag.position.set(r * 1.1, -r * 0.6);
    root.addChild(body, carry, label, hp, flag, emote);
    this.units.addChild(root);
    return { root, body, carry, emote, hp, flag };
  }

  private makeEnemySprite(e: Enemy): EnemySprite {
    const d = ENEMY_BY_KEY[e.def];
    const root = new Container();
    const body = new Container();
    const g = new Graphics();
    const r = TILE * 0.32;
    if (e.def === 'slime') {
      g.ellipse(0, r * 0.2, r * 1.05, r * 0.8).fill({ color: d.color, alpha: 0.9 }).stroke({ width: 2, color: 0x2f6b2e });
      g.circle(-r * 0.3, 0, r * 0.12).fill(0x1a1a1a);
      g.circle(r * 0.3, 0, r * 0.12).fill(0x1a1a1a);
    } else if (e.def === 'wolf') {
      g.ellipse(0, 0, r * 1.2, r * 0.7).fill(d.color).stroke({ width: 2, color: 0x3a3440 });
      g.circle(r * 1.0, -r * 0.35, r * 0.5).fill(d.color);
      g.poly([r * 0.8, -r * 0.8, r * 0.95, -r * 1.3, r * 1.15, -r * 0.8]).fill(0x5a5460);
      g.circle(r * 1.2, -r * 0.4, r * 0.1).fill(0xffd84a);
    } else {
      const sp = e.species ? SPECIES_BY_KEY[e.species] : undefined;
      if (sp) {
        g.poly([-r * 0.9, -r * 0.4, -r * 0.55, -r * 1.45, -r * 0.1, -r * 0.8]).fill(sp.earColor);
        g.poly([r * 0.9, -r * 0.4, r * 0.55, -r * 1.45, r * 0.1, -r * 0.8]).fill(sp.earColor);
      }
      g.circle(0, 0, r).fill(sp?.color ?? 0xe8c8a8).stroke({ width: 2.5, color: d.color });
      g.rect(-r * 0.95, -r * 0.35, r * 1.9, r * 0.28).fill(d.color); // 覆面
    }
    body.addChild(g);
    const tag = new Text({ text: e.name, style: { fontSize: 10, fill: 0xffb0a0, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' }, resolution: 3 });
    tag.anchor.set(0.5, 0);
    tag.y = r + 1;
    const emote = new Text({ text: '', style: { fontSize: 12, fill: 0xd0302a, fontWeight: 'bold', stroke: { color: 0xffffff, width: 4 } }, resolution: 3 });
    emote.anchor.set(0.5, 1);
    emote.y = -r * 1.3;
    const hp = new Graphics();
    root.addChild(body, tag, hp, emote);
    this.units.addChild(root);
    return { root, body, emote, hp, tag };
  }

  private makeVisitorSprite(v: Visitor): EnemySprite {
    const sp = SPECIES_BY_KEY[v.species];
    const root = new Container();
    const body = new Container();
    const g = new Graphics();
    const r = TILE * 0.32;
    g.roundRect(-r * 1.25, -r * 0.2, r * 0.7, r * 1.0, 3).fill(0x9a6a3a).stroke({ width: 1.5, color: 0x4a3018 }); // 背負い袋
    g.poly([-r * 0.9, -r * 0.4, -r * 0.55, -r * 1.45, -r * 0.1, -r * 0.8]).fill(sp.earColor);
    g.poly([r * 0.9, -r * 0.4, r * 0.55, -r * 1.45, r * 0.1, -r * 0.8]).fill(sp.earColor);
    g.circle(0, 0, r).fill(sp.color).stroke({ width: 2.5, color: FACTION_BY_KEY[v.faction].color });
    body.addChild(g);
    const tag = new Text({ text: `🛒${v.name}`, style: { fontSize: 10, fill: 0xbfe6ff, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' }, resolution: 3 });
    tag.anchor.set(0.5, 0);
    tag.y = r + 1;
    const emote = new Text({ text: '', style: { fontSize: 12, fill: 0x2a5a8a, fontWeight: 'bold', stroke: { color: 0xffffff, width: 4 } }, resolution: 3 });
    emote.anchor.set(0.5, 1);
    emote.y = -r * 1.5;
    const hp = new Graphics();
    root.addChild(body, tag, hp, emote);
    this.units.addChild(root);
    return { root, body, emote, hp, tag };
  }

  private drawHp(g: Graphics, hp: number, max: number, color: number): void {
    g.clear();
    if (hp >= max) return;
    const w = TILE * 0.8, y = -TILE * 0.62;
    g.rect(-w / 2, y, w, 4).fill(0x2a2018);
    g.rect(-w / 2, y, (w * Math.max(0, hp)) / max, 4).fill(color);
  }

  private animalSprite(a: Animal) {
    let s = this.animalSprites.get(a.id);
    if (!s || s.tame !== a.tame) {
      s?.root.destroy({ children: true });
      const d = ANIMAL_BY_KEY[a.def];
      const root = new Container();
      const body = new Graphics();
      drawAnimal(body, a.def, d.color, d.size, a.tame, TILE);
      const label = new Text({
        text: a.tame ? a.name : d.name,
        style: { fontSize: 10, fill: a.tame ? 0xffe0ee : 0xffffff, stroke: { color: 0x000000, width: 3 } },
        resolution: 3,
      });
      label.anchor.set(0.5, 0);
      label.y = TILE * d.size + 2;
      label.alpha = 0.9;
      root.addChild(body, label);
      this.units.addChildAt(root, 0);
      s = { root, body, label, tame: a.tame };
      this.animalSprites.set(a.id, s);
    }
    return s;
  }

  private colonistPos(c: Colonist | Animal | Enemy | Visitor): [number, number] {
    const p = c.moveProgress;
    return [(c.fromX + (c.x - c.fromX) * p + 0.5) * TILE, (c.fromY + (c.y - c.fromY) * p + 0.5) * TILE];
  }

  private handleTap(sx: number, sy: number): void {
    const game = this.game;
    const [tx, ty] = this.tileAt(sx, sy);
    if (game.tool) {
      game.applyTool([[tx, ty]]);
      return;
    }
    const [wx, wy] = this.cam.screenToWorld(sx, sy);
    const world = game.world;
    const hitR = Math.max(TILE * 0.7, 22 / this.cam.scale);
    // 敵
    let bestE: Enemy | undefined, bestED = Infinity;
    for (const e of world.enemies) {
      const [ex, ey] = this.colonistPos(e);
      const d = Math.hypot(ex - wx, ey - wy);
      if (d < hitR && d < bestED) (bestE = e), (bestED = d);
    }
    // 命令モードの住人を選んでいるとき: 敵タップ=攻撃、地面タップ=移動
    const sel = game.selection;
    const drafted = sel?.kind === 'colonist' ? world.colonists.find((c) => c.id === sel.id && c.drafted) : undefined;
    if (drafted) {
      if (bestE && bestE.state === 'raid') {
        drafted.order = { kind: 'attack', id: bestE.id };
        drafted.path = [];
        game.changed.emit();
        return;
      }
      const onColonist = world.colonists.find((c) => c !== drafted && Math.hypot(this.colonistPos(c)[0] - wx, this.colonistPos(c)[1] - wy) < hitR);
      if (!onColonist && world.inBounds(tx, ty) && world.walkable(world.idx(tx, ty))) {
        orderMove(drafted, world, tx, ty);
        this.moveMark = { x: tx, y: ty, until: performance.now() + 600 };
        game.changed.emit();
        return;
      }
    }
    if (bestE) return game.select({ kind: 'enemy', id: bestE.id });
    for (const v of world.visitors) {
      const [vx, vy] = this.colonistPos(v);
      if (Math.hypot(vx - wx, vy - wy) < hitR) return game.select({ kind: 'visitor', id: v.id });
    }
    let best: Colonist | undefined, bestD = Infinity;
    for (const c of world.colonists) {
      const [cx, cy] = this.colonistPos(c);
      const d = Math.hypot(cx - wx, cy - wy);
      if (d < hitR && d < bestD) (best = c), (bestD = d);
    }
    if (best) return game.select({ kind: 'colonist', id: best.id });
    let bestA: Animal | undefined;
    for (const a of world.animals) {
      const [ax, ay] = this.colonistPos(a);
      const d = Math.hypot(ax - wx, ay - wy);
      if (d < hitR && d < bestD) (bestA = a), (bestD = d);
    }
    if (bestA) return game.select({ kind: 'animal', id: bestA.id });
    if (world.inBounds(tx, ty)) game.select({ kind: 'tile', x: tx, y: ty });
    else game.select(null);
  }

  private render(): void {
    const cam = this.cam;
    const w = this.app.screen.width, h = this.app.screen.height;
    cam.viewW = w;
    cam.viewH = h;
    cam.minScale = Math.min(w, h) / (Math.max(cam.boundsW, cam.boundsH) * 1.1);
    if (cam.scale === 0) cam.scale = w / (TILE * 13);
    cam.scale = Math.min(cam.maxScale, Math.max(cam.minScale, cam.scale));
    this.root.scale.set(cam.scale);
    this.root.position.set(w / 2 - cam.x * cam.scale, h / 2 - cam.y * cam.scale);

    const world = this.game.world;
    // 追従中の住人へカメラを寄せる（なめらかに）
    if (this.game.followId) {
      const f = world.colonists.find((c) => c.id === this.game.followId);
      if (f) {
        const [fx, fy] = this.colonistPos(f);
        cam.x += (fx - cam.x) * 0.15;
        cam.y += (fy - cam.y) * 0.15;
        cam.clamp();
        this.root.position.set(w / 2 - cam.x * cam.scale, h / 2 - cam.y * cam.scale);
      } else this.game.followId = 0;
    }
    if (world.terrainVersion !== this.drawnTerrain) {
      this.drawnTerrain = world.terrainVersion;
      this.drawTerrain();
    }
    if (world.version !== this.drawnVersion) {
      this.drawnVersion = world.version;
      this.drawObjects();
    }

    for (const c of world.colonists) {
      let s = this.sprites.get(c.id);
      if (!s) this.sprites.set(c.id, (s = this.makeSprite(c)));
      const [px, py] = this.colonistPos(c);
      s.root.position.set(px, py);
      s.body.rotation = c.asleep || c.downed ? Math.PI / 2 : 0;
      s.body.alpha = c.asleep ? 0.8 : c.downed ? 0.6 : 1;
      s.flag.visible = c.drafted;
      this.drawHp(s.hp, c.needs.hp, 100, 0x5bd36a);
      const em = c.emote?.text ?? '';
      if (s.emote.text !== em) s.emote.text = em;
      s.carry.clear();
      if (c.carry) s.carry.roundRect(TILE * 0.12, -TILE * 0.05, 9, 9, 2).fill(ITEM_BY_KEY[c.carry.def].color).stroke({ width: 1, color: 0x2a2018 });
    }

    const liveE = new Set<number>();
    for (const e of world.enemies) {
      liveE.add(e.id);
      let s = this.enemySprites.get(e.id);
      if (!s) this.enemySprites.set(e.id, (s = this.makeEnemySprite(e)));
      const [px, py] = this.colonistPos(e);
      s.root.position.set(px, py);
      const down = e.state === 'downed' || e.state === 'prisoner';
      s.body.rotation = down ? Math.PI / 2 : 0;
      s.body.alpha = down ? 0.6 : 1;
      const em = e.emote?.text ?? (e.state === 'prisoner' ? '捕虜' : e.captureWanted ? '捕縛指定' : '');
      if (s.emote.text !== em) s.emote.text = em;
      this.drawHp(s.hp, hpOf(e), maxHpOf(e), 0xe0503a);
    }
    for (const [id, s] of this.enemySprites) if (!liveE.has(id)) (s.root.destroy({ children: true }), this.enemySprites.delete(id));

    const liveV = new Set<number>();
    for (const v of world.visitors) {
      liveV.add(v.id);
      let s = this.visitorSprites.get(v.id);
      if (!s) this.visitorSprites.set(v.id, (s = this.makeVisitorSprite(v)));
      const [px, py] = this.colonistPos(v);
      s.root.position.set(px, py);
      const em = v.emote?.text ?? '';
      if (s.emote.text !== em) s.emote.text = em;
    }
    for (const [id, s] of this.visitorSprites) if (!liveV.has(id)) (s.root.destroy({ children: true }), this.visitorSprites.delete(id));

    // 攻撃エフェクト
    const fx = this.fx.clear();
    for (const f of world.effects) {
      const x1 = (f.x1 + 0.5) * TILE, y1 = (f.y1 + 0.5) * TILE, x2 = (f.x2 + 0.5) * TILE, y2 = (f.y2 + 0.5) * TILE;
      if (f.kind === 'melee') fx.moveTo(x2 - 8, y2 - 8).lineTo(x2 + 8, y2 + 8).stroke({ width: 3, color: 0xffffff, alpha: 0.9 });
      else if (f.kind === 'ranged') fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 1.5, color: 0xf0e0a0, alpha: 0.9 });
      else fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 4, color: 0xb48cff, alpha: 0.8 }).circle(x2, y2, 8).fill({ color: 0xd0b0ff, alpha: 0.7 });
    }

    const alive = new Set<number>();
    for (const a of world.animals) {
      alive.add(a.id);
      const s = this.animalSprite(a);
      const [px, py] = this.colonistPos(a);
      s.root.position.set(px, py);
      s.body.scale.x = a.x < a.fromX ? -1 : a.x > a.fromX ? 1 : s.body.scale.x;
    }
    for (const [id, s] of this.animalSprites) if (!alive.has(id)) (s.root.destroy({ children: true }), this.animalSprites.delete(id));

    const dark = darkness((world.tick % TICKS_PER_DAY) / TICKS_PER_DAY);
    this.night.clear().rect(0, 0, cam.boundsW, cam.boundsH).fill({ color: 0x0b1030, alpha: dark * 0.5 });
    const lg = this.lights.clear();
    if (dark > 0.05) {
      for (const th of world.activeMagic.light) {
        const r = THING_BY_KEY[th.def].magic!.radius * TILE;
        const cx = (th.x + 0.5) * TILE, cy = (th.y + 0.5) * TILE;
        // 外側ほど薄い光（加算合成で夜の暗さを打ち消す）
        for (let k = 4; k >= 1; k--) lg.circle(cx, cy, (r * k) / 4).fill({ color: 0x3a3010, alpha: dark * 0.18 });
      }
    }

    const og = this.overlay.clear();
    const lw = 2 / cam.scale;
    const sel = this.game.selection;
    if (sel?.kind === 'tile') {
      og.rect(sel.x * TILE, sel.y * TILE, TILE, TILE).stroke({ width: lw * 1.5, color: 0xffe066 });
    } else if (sel?.kind === 'colonist' || sel?.kind === 'animal' || sel?.kind === 'enemy') {
      const c =
        sel.kind === 'colonist' ? world.colonists.find((c) => c.id === sel.id)
        : sel.kind === 'animal' ? world.animals.find((a) => a.id === sel.id)
        : world.enemies.find((e) => e.id === sel.id);
      if (c) {
        const [px, py] = this.colonistPos(c);
        og.circle(px, py, TILE * 0.55).stroke({ width: lw * 1.5, color: 0xffe066 });
      }
    }
    // 命令モード: 移動先と攻撃対象を表示
    for (const c of world.colonists) {
      if (!c.drafted) continue;
      if (c.order?.kind === 'move') {
        const [mx, my] = world.xy(c.order.target);
        og.circle((mx + 0.5) * TILE, (my + 0.5) * TILE, TILE * 0.25).stroke({ width: lw, color: 0x7cf29a });
      } else if (c.order?.kind === 'attack') {
        const o = c.order;
        const e = world.enemies.find((x) => x.id === o.id);
        if (e) {
          const [ex, ey] = this.colonistPos(e);
          og.circle(ex, ey, TILE * 0.5).stroke({ width: lw * 1.5, color: 0xff5a4a });
        }
      }
    }
    if (this.moveMark && this.moveMark.until > performance.now()) {
      og.circle((this.moveMark.x + 0.5) * TILE, (this.moveMark.y + 0.5) * TILE, TILE * 0.4).stroke({ width: lw * 1.5, color: 0x7cf29a });
    }
    for (const [x, y] of this.paintTiles) {
      og.rect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4).fill({ color: 0x7cf29a, alpha: 0.35 });
    }
    this.drawRaidPointers(w, h);
  }

  /** 襲撃アラート長押し中: 画面内の敵には頭上マーカー、画面外の敵には画面端から矢印 */
  private drawRaidPointers(w: number, h: number): void {
    const g = this.pointer.clear();
    if (!this.game.raidPointer) return this.flushPointerLabels();
    const cam = this.cam;
    const base = this.el.getBoundingClientRect();
    const hudEl = document.querySelector('.hud-left');
    const panelEl = document.querySelector('.panel');
    const m = 26;
    const top = Math.max(0, (hudEl ? hudEl.getBoundingClientRect().bottom - base.top : 0)) + m;
    // 右下のアラート類にも隠れないように、それより上に出す
    let bottomPx = panelEl ? panelEl.getBoundingClientRect().top - base.top : h;
    for (const el of document.querySelectorAll('.notices .raid-alert, .notices .hud-chips')) bottomPx = Math.min(bottomPx, el.getBoundingClientRect().top - base.top);
    const bottom = Math.min(h, bottomPx) - m;
    const left = m, right = w - m;
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 150);
    const color = 0xff3b2f;
    for (const e of this.game.world.enemies) {
      if (e.state !== 'raid') continue;
      const [wx, wy] = this.colonistPos(e);
      const sx = (wx - cam.x) * cam.scale + w / 2;
      const sy = (wy - cam.y) * cam.scale + h / 2;
      if (sx >= left && sx <= right && sy >= top && sy <= bottom) {
        // 画面内: 頭上に下向き三角＋足元に輪
        const r = Math.max(10, TILE * cam.scale * 0.6);
        g.circle(sx, sy, r).stroke({ width: 3, color, alpha: pulse });
        const ay = sy - r - 6 - pulse * 4;
        g.poly([sx - 9, ay - 14, sx + 9, ay - 14, sx, ay]).fill(color).stroke({ width: 2, color: 0xffffff });
        continue;
      }
      // 画面外: 中心→敵の方向で内枠にぶつかる位置に矢印
      const dx = sx - cx, dy = sy - cy;
      const t = Math.min(
        dx > 0 ? (right - cx) / dx : dx < 0 ? (left - cx) / dx : Infinity,
        dy > 0 ? (bottom - cy) / dy : dy < 0 ? (top - cy) / dy : Infinity,
      );
      const px = cx + dx * t, py = cy + dy * t;
      const ang = Math.atan2(dy, dx);
      const cos = Math.cos(ang), sin = Math.sin(ang);
      const pt = (f: number, s: number): [number, number] => [px + cos * f - sin * s, py + sin * f + cos * s];
      const tip = pt(14 + pulse * 4, 0), l = pt(-10, -12), r2 = pt(-10, 12), back = pt(-4, 0);
      g.poly([...tip, ...l, ...back, ...r2]).fill(color).stroke({ width: 2, color: 0xffffff });
      const tiles = Math.round(Math.hypot(dx, dy) / (TILE * cam.scale));
      g.circle(px - cos * 24, py - sin * 24, 11).fill({ color: 0x000000, alpha: 0.55 });
      this.pointerLabel(px - cos * 24, py - sin * 24, String(tiles));
    }
    this.flushPointerLabels();
  }

  private pointerTexts: Text[] = [];
  private pointerUsed = 0;
  private pointerLabel(x: number, y: number, s: string): void {
    let t = this.pointerTexts[this.pointerUsed];
    if (!t) {
      t = new Text({ text: '', style: { fontSize: 11, fill: 0xffffff, fontWeight: '700' } });
      t.anchor.set(0.5);
      this.pointerTexts.push(t);
      this.pointer.addChild(t);
    }
    t.text = s;
    t.position.set(x, y);
    t.visible = true;
    this.pointerUsed++;
  }
  private flushPointerLabels(): void {
    for (let i = this.pointerUsed; i < this.pointerTexts.length; i++) this.pointerTexts[i].visible = false;
    this.pointerUsed = 0;
  }
}
