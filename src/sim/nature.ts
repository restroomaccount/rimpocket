/**
 * 自然術士の魔法の中身（バンプサンド・グロウアップ・インプローブ・グラビティ・ドライアディケーション）。
 * - 土の壁: Thing 'earthwall'（expireAt で崩れる。土台F の最初の形）
 * - 重力の場: World.gravityZones（範囲の全員の移動が遅くなる。土台E）
 * - ドライアディケーション: 受けるダメージを周りの植物が肩代わり（Thing.vigor が尽きると枯れる）
 * 効果の入口は spellcast.ts の applySpell。
 */
import { TICKS_PER_HOUR } from '../core/time';
import { SPELL_BY_KEY, TICKS_PER_SEC, bumpEffect, dryadEffect, gravityEffect, growEffect, improveEffect } from '../data/spells';
import { TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { profOf, type Mage, type MagicState } from './magic';
import type { Thing } from './types';
import type { World } from './world';

/** 重力の場（セーブに入る） */
export interface GravityZone {
  x: number;
  y: number;
  r: number;
  until: number;
  /** 移動の倍率 */
  mult: number;
  /** シェイドスワンプ（潜影兵）: 真っ暗で、射撃が当たりにくい */
  shade?: boolean;
}

/** 植物が肩代わりできる量（満タン） */
export function plantVigorMax(th: Thing): number {
  const d = THING_BY_KEY[th.def];
  if (d.crop) return 12;
  if (th.def === 'tree') return 60 * (th.mature ?? 1) + 10;
  return 25 * (th.mature ?? 1) + 5;
}
export function isPlant(th: Thing): boolean {
  const d = THING_BY_KEY[th.def];
  return !th.bp && (d.category === 'plant' || !!d.crop);
}

/** 土の壁を置けるマスか（歩ける地面・物も人もいない） */
export function wallFree(w: World, x: number, y: number): boolean {
  if (!w.inBounds(x, y)) return false;
  const i = w.idx(x, y);
  if (!TERRAINS[w.map.tiles[i]].passable || w.mainAt(i) || w.fires.map.has(i)) return false;
  const on = (u: { x: number; y: number; gone?: boolean }) => !u.gone && u.x === x && u.y === y;
  return !w.colonists.some(on) && !w.enemies.some(on) && !w.animals.some(on) && !w.visitors.some(on);
}

/** バンプサンドの壁のマス（狙った場所を中心に、使う人から見て横向き） */
export function bumpTiles(w: World, u: { x: number; y: number }, tx: number, ty: number, length: number): [number, number][] {
  let dx = tx - u.x, dy = ty - u.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  // 横向き（向きに直角）。斜めは 45° に丸める
  const px = Math.round(-dy), py = Math.round(dx);
  const out: [number, number][] = [];
  const seen = new Set<string>();
  for (let k = 0; k < length; k++) {
    const off = k % 2 ? (k + 1) / 2 : -k / 2; // 0, +1, -1, +2, -2…（中心から外へ）
    const x = tx + px * off, y = ty + py * off;
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([x, y]);
  }
  return out;
}

/** 自然術士の場所の魔法の効果。使えなければ false */
export function applyNatureSpell(u: Mage, w: World, key: string, p: number, t: { x: number; y: number }): boolean {
  const fx = (kind: 'earth' | 'grow' | 'magic', x1: number, y1: number, x2: number, y2: number, ticks: number, r?: number) =>
    w.effects.push({ x1, y1, x2, y2, kind, until: w.tick + ticks, r });
  const m = u.magic!;
  switch (key) {
    case 'bumpsand': {
      const e = bumpEffect(p);
      const cost = SPELL_BY_KEY.bumpsand.cost;
      const can = Math.min(e.length, Math.floor((m.mana + 1e-6) / cost)); // マナが足りるぶんだけ
      const tiles = bumpTiles(w, u, t.x, t.y, e.length).filter(([x, y]) => wallFree(w, x, y)).slice(0, can);
      if (!tiles.length) return false;
      const until = w.tick + Math.round(e.hours * TICKS_PER_HOUR);
      for (const [x, y] of tiles) {
        w.addThing('earthwall', x, y, { expireAt: until });
        w.displaceFrom(w.idx(x, y)); // 落ちていた物をどける
        fx('earth', x, y, x, y, 40, 0.5);
      }
      fx('magic', u.x, u.y, t.x, t.y, 12);
      m.mana -= (tiles.length - 1) * cost; // 1マスぶんは castSpell が引く
      return true;
    }
    case 'growup': {
      const e = growEffect(p);
      let n = 0;
      for (const th of w.things.values()) {
        if (!isPlant(th) || Math.abs(th.x - t.x) > e.radius || Math.abs(th.y - t.y) > e.radius) continue;
        const d = THING_BY_KEY[th.def];
        if (d.crop) {
          if ((th.growth ?? 0) >= 1) continue;
          th.growth = Math.min(1, (th.growth ?? 0) + e.amount);
        } else if (th.mature !== undefined) {
          th.mature += e.amount;
          if (th.mature >= 1) th.mature = undefined;
        } else if (d.regrowDays && th.growth !== undefined && th.growth < 1) th.growth = Math.min(1, th.growth + e.amount);
        else continue;
        n++;
      }
      fx('grow', t.x, t.y, t.x, t.y, 50, e.radius);
      fx('magic', u.x, u.y, t.x, t.y, 12);
      if (n) w.version++;
      return true;
    }
    case 'improve': {
      const e = improveEffect(p);
      const T = TERRAIN_BY_KEY;
      const to: Record<number, number> = { [T.grass.id]: T.soil.id, [T.forest.id]: T.soil.id, [T.snow.id]: T.soil.id, [T.sand.id]: T.grass.id };
      let n = 0;
      for (let dy = -e.radius; dy <= e.radius; dy++) {
        for (let dx = -e.radius; dx <= e.radius; dx++) {
          const x = t.x + dx, y = t.y + dy;
          if (!w.inBounds(x, y)) continue;
          const i = w.idx(x, y);
          const nt = to[w.map.tiles[i]];
          if (nt === undefined) continue;
          w.map.tiles[i] = nt;
          n++;
        }
      }
      if (n) {
        w.terrainVersion++;
        w.structureVersion++; // 移動コストが変わる
        w.version++;
      }
      fx('grow', t.x, t.y, t.x, t.y, 50, e.radius);
      fx('magic', u.x, u.y, t.x, t.y, 12);
      return true;
    }
    case 'gravity': {
      const e = gravityEffect(p);
      w.gravityZones.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.secs * TICKS_PER_SEC), mult: e.mult });
      fx('magic', u.x, u.y, t.x, t.y, 12);
      return true;
    }
  }
  return false;
}

/** そのマスがシェイドスワンプの中か */
export function inShade(w: World, x: number, y: number): boolean {
  for (const z of w.gravityZones) if (z.shade && z.until > w.tick && Math.abs(x - z.x) <= z.r && Math.abs(y - z.y) <= z.r) return true;
  return false;
}
/** その場所の重力の場の移動倍率（場がなければ 1。重なれば強いほう） */
export function gravityMult(w: World, x: number, y: number): number {
  let m = 1;
  for (const z of w.gravityZones) if (z.until > w.tick && Math.abs(x - z.x) <= z.r && Math.abs(y - z.y) <= z.r) m = Math.min(m, z.mult);
  return m;
}

/** 重力の場と土の壁の時間切れ（60tick ごと） */
export function tickNature(w: World): void {
  if (w.gravityZones.length) w.gravityZones = w.gravityZones.filter((z) => z.until > w.tick);
  if (w.tick % 600 !== 40) return;
  // 土の壁が崩れる（10秒ごとに見る）
  let gone = 0, air = 0, star = 0, mana = 0;
  for (const th of [...w.things.values()]) {
    if (th.expireAt === undefined || th.expireAt > w.tick) continue;
    w.removeThing(th.id);
    const isAir = th.def === 'airwall' || th.def === 'manawall', isStar = th.def === 'starturret';
    w.effects.push({ x1: th.x, y1: th.y, x2: th.x, y2: th.y, kind: isAir ? 'time' : isStar ? 'star' : 'earth', until: w.tick + 40, r: 0.5 });
    if (th.def === 'manawall') mana++;
    else if (isAir) air++;
    else if (isStar) star++;
    else gone++;
  }
  if (gone) w.onLog(`🧱 土の壁が${gone}マス崩れた`);
  if (air) w.onLog(`⏳ 見えない壁が${air}マス消えた`);
  if (mana) w.onLog(`🛡 マナの壁が${mana}マス消えた`);
  if (star) w.onLog(`🛰 ステラタレットが${star === 1 ? '' : `${star}基`}星に還った`);
}

/** ドライアディケーションがオンか */
export function dryadOn(m: MagicState | undefined): boolean {
  return !!m?.spells.dryad?.on;
}

/**
 * ドライアディケーション: 受けるダメージ dmg のうち、まわりの植物が肩代わりしたあとの残りを返す。
 * 野生の木・茂みから先に使い（近い順）、作物は最後。力が尽きた植物は枯れて消える
 */
export function dryadAbsorb(w: World, u: { x: number; y: number; name: string; magic?: MagicState }, dmg: number): number {
  if (!dryadOn(u.magic) || dmg <= 0) return dmg;
  const e = dryadEffect(profOf(u.magic, 'dryad'));
  const plants = [...w.things.values()]
    .filter((th) => isPlant(th) && Math.abs(th.x - u.x) <= e.radius && Math.abs(th.y - u.y) <= e.radius)
    .sort((a, b) => (THING_BY_KEY[a.def].crop ? 1 : 0) - (THING_BY_KEY[b.def].crop ? 1 : 0) || Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y));
  let take = dmg * e.absorb;
  const rest = dmg - take;
  let withered = 0;
  for (const th of plants) {
    if (take <= 0) break;
    const v = th.vigor ?? plantVigorMax(th);
    const d = Math.min(v, take);
    take -= d;
    th.vigor = v - d;
    w.effects.push({ x1: th.x, y1: th.y, x2: u.x, y2: u.y, kind: 'dryad', until: w.tick + 20 });
    if (th.vigor <= 0.01) {
      w.removeThing(th.id);
      withered++;
    }
  }
  if (withered) w.onLog(`🍂 ${u.name}の身代わりになって、植物が${withered}本枯れた`);
  return rest + Math.max(0, take); // 植物が足りなければ残りは本人へ
}

/** 植物の肩代わりの力は少しずつ戻る（1日で満タン。growPlants と同じ間隔で呼ぶ） */
export function regrowVigor(w: World, dt: number): void {
  for (const th of w.things.values()) {
    if (th.vigor === undefined) continue;
    const max = plantVigorMax(th);
    th.vigor += (max * dt) / (TICKS_PER_HOUR * 24);
    if (th.vigor >= max) delete th.vigor;
  }
}
