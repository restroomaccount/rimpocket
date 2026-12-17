/**
 * エルフと種族職「大地の智慧」: 森の判定・常に効く力と、魔法 芽吹き・森の癒し・大地の形・恵みの祝福・世界樹の苗。
 * - 森の中（ユーザー決定）: まわり（FOREST_RANGE マス）に木が FOREST_TREES 本以上ある所。地形の「森」かどうかは問わない
 * - 体質（ユーザー決定）: エルフは森の中にいると気分が上がる（心情「森の空気」）
 * - 芽吹き（World.sprouts。セーブに入る）: 範囲に数日残る。瞬間に育てるグロウアップより、合計の育ちが多い（ユーザー決定）
 * - 森の癒し: 回復の輪（HealZone.forest）。住人・家畜・捕虜。森の中なら効果が大きい
 * - 大地の形: 岩の地面と砂地を草地に（ユーザー決定）
 * - 恵みの祝福: まわりの住人に、作業台で作る物の品質のバフ
 * - 世界樹の苗（Thing 'worldtree'）: コロニーに1本。苗→若木→大樹と育ち（Thing.growth）、育つほど範囲が広がる（ユーザー決定）。
 *   範囲の植物の育ち・住人の傷の治り・気分をずっと上げる。壊されたら植え直せる
 */
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { PERK } from '../data/jobs';
import { blessingEffect, earthshapeEffect, foresthealEffect, sproutEffect, worldtreeEffect } from '../data/spells';
import { CROP_BY_KEY } from '../data/crops';
import { TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { THING_BY_KEY } from '../data/things';
import { THOUGHT_BY_KEY } from '../data/thoughts';
import { addBuff } from './buffs';
import { hasPerk, perkMult, type Mage } from './magic';
import { wallFree } from './nature';
import type { Colonist, Thing } from './types';
import type { World } from './world';

/** 芽吹きの地（World.sprouts） */
export interface Sprout {
  x: number;
  y: number;
  r: number;
  until: number;
  /** 育つ速さの倍率 */
  mult: number;
  owner: number;
}

export const ELF_SELF = ['blessing'];
export const ELF_TARGETED = ['sprout', 'forestheal', 'earthshape', 'worldtree'];
/** 森とみなす: 数える範囲（マス）・要る木の数 */
export const FOREST_RANGE = 4;
export const FOREST_TREES = 8;
/** 森の空気（エルフの体質）が続く時間 */
export const FOREST_MOOD_HOURS = 3;
/** 世界樹の段階（苗・若木・大樹）の境 */
export const WORLDTREE_STAGES = [1 / 3, 1];
/** 世界樹の耐久度（苗・若木・大樹）。ユーザー決定: 段階に応じてとても上がる */
export const WORLDTREE_HP = [400, 4000, 30000];
/** 世界樹の気分（苗・若木・大樹） */
export const WORLDTREE_MOOD = [0.03, 0.05, 0.08];

const isElf = (u: unknown) => (u as { species?: string }).species === 'elf';

/** 木として数える物（野生の木・植林した木・世界樹） */
function isTree(th: Thing | undefined): boolean {
  if (!th || th.bp) return false;
  if (th.def === 'tree' || th.def === 'worldtree') return true;
  const crop = THING_BY_KEY[th.def].crop;
  return !!crop && !!CROP_BY_KEY[crop].wood;
}

/** 森の中か（まわりに木が多い） */
export function inForest(w: World, x: number, y: number): boolean {
  const r = FOREST_RANGE;
  let n = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (!w.inBounds(nx, ny)) continue;
      const th = w.mainAt(w.idx(nx, ny));
      if (isTree(th)) n++;
      if (n >= FOREST_TREES) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 世界樹
// ---------------------------------------------------------------------------
/** コロニーの世界樹（なければ undefined）。見つけた id を覚えておく */
export function worldTree(w: World): Thing | undefined {
  if (w.worldTreeId !== undefined) {
    const th = w.things.get(w.worldTreeId);
    if (th?.def === 'worldtree') return th;
    w.worldTreeId = undefined;
  }
  return undefined;
}
/** 読み込んだあとに世界樹を探し直す（一度だけ全部の物を見る） */
export function findWorldTree(w: World): void {
  w.worldTreeId = undefined;
  for (const th of w.things.values()) {
    if (th.def === 'worldtree') {
      w.worldTreeId = th.id;
      return;
    }
  }
}
/** 世界樹の段階（0 苗・1 若木・2 大樹） */
export function worldTreeStage(th: Thing): number {
  const g = th.growth ?? 0;
  return g >= WORLDTREE_STAGES[1] ? 2 : g >= WORLDTREE_STAGES[0] ? 1 : 0;
}
/** 世界樹の力（育ち具合で 0.3〜1） */
function treePower(th: Thing): number {
  return 0.3 + 0.7 * (th.growth ?? 0);
}
/** 世界樹の範囲（半径マス） */
export function worldTreeRadius(th: Thing): number {
  const [a, b] = worldtreeEffect(th.p ?? 0).radius;
  return Math.round(a + (b - a) * (th.growth ?? 0));
}
/** (x, y) が世界樹の範囲か */
function nearTree(th: Thing | undefined, x: number, y: number): boolean {
  return !!th && Math.hypot(th.x - x, th.y - y) <= worldTreeRadius(th);
}
/** 世界樹が育つ（growPlants から。dt = 経った tick） */
export function growWorldTree(w: World, dt: number): void {
  const th = worldTree(w);
  if (!th || (th.growth ?? 0) >= 1) return;
  const before = worldTreeStage(th);
  th.growth = Math.min(1, (th.growth ?? 0) + dt / (worldtreeEffect(th.p ?? 0).growDays * TICKS_PER_DAY));
  if (worldTreeStage(th) !== before) {
    if (th.hp !== undefined) th.hp += WORLDTREE_HP[worldTreeStage(th)] - WORLDTREE_HP[before]; // 傷はそのまま、増えた耐久度ぶん上がる
    w.version++;
    w.onLog(worldTreeStage(th) === 2 ? '🌳 世界樹が大樹に育った' : '🌳 世界樹の苗が若木に育った');
  }
}

// ---------------------------------------------------------------------------
// 常に効く力・倍率
// ---------------------------------------------------------------------------
/** 植物の育つ速さの倍率（芽吹きの地・世界樹）。tree は growPlants の始めに1回だけ探したもの */
export function elfGrowMult(w: World, tree: Thing | undefined, x: number, y: number): number {
  let k = 1;
  for (const s of w.sprouts) if (s.until > w.tick && Math.abs(x - s.x) <= s.r && Math.abs(y - s.y) <= s.r) k = Math.max(k, s.mult);
  if (nearTree(tree, x, y)) k *= 1 + (worldtreeEffect(tree!.p ?? 0).grow - 1) * treePower(tree!);
  return k;
}
/** 植物の作業速度（greenHand） */
export function elfWork(c: Colonist, skill: string | null): number {
  return skill === 'plants' ? perkMult(c.magic, 'greenHand') : 1;
}
/** 作物の収穫量（bounty） */
export function elfYield(c: Colonist): number {
  return perkMult(c.magic, 'bounty');
}
/** 手当ての質の上乗せ（herbalist） */
export function elfTend(c: Colonist): number {
  return hasPerk(c.magic, 'herbalist') ? PERK.herbalist : 0;
}
/** 傷の治りの倍率（森の中の forestHeal・世界樹の範囲） */
export function elfHealMult(w: World, c: Colonist): number {
  let k = 1;
  if (hasPerk(c.magic, 'forestHeal') && inForest(w, c.x, c.y)) k *= PERK.forestHeal;
  const th = worldTree(w);
  if (th && nearTree(th, c.x, c.y)) k *= 1 + (worldtreeEffect(th.p ?? 0).heal - 1) * treePower(th);
  return k;
}
/** 作業台で作る物の品質の上乗せ（恵みの祝福。スキル+相当） */
export function blessingQuality(c: Colonist): number {
  const p = c.buffs?.find((b) => b.key === 'blessing')?.power;
  return p === undefined ? 0 : blessingEffect(p).quality;
}

/** 心情（updateEnv から、1秒ごと）: エルフの森の空気・世界樹の加護 */
export function tickElf(c: Colonist, w: World): void {
  if (w.tick % 600 !== c.id % 600) return; // 10秒ごと
  const give = (key: string, hours: number, mood?: number) => {
    c.thoughts = c.thoughts.filter((t) => t.key !== key);
    c.thoughts.push({ key, until: w.tick + Math.round(hours * TICKS_PER_HOUR), ...(mood !== undefined ? { mood, label: `${THOUGHT_BY_KEY[key].label}（${['苗', '若木', '大樹'][WORLDTREE_MOOD.indexOf(mood)]}）` } : {}) });
  };
  if (isElf(c) && inForest(w, c.x, c.y)) give('elfForest', FOREST_MOOD_HOURS);
  const th = worldTree(w);
  if (th && nearTree(th, c.x, c.y)) give('worldtree', 2, WORLDTREE_MOOD[worldTreeStage(th)]);
}

// ---------------------------------------------------------------------------
// 魔法
// ---------------------------------------------------------------------------
/** 世界樹を植えられないわけ（targetProblem から） */
export function elfSpotProblem(w: World, key: string, x: number, y: number): string | null {
  if (key !== 'worldtree') return null;
  if (worldTree(w)) return '世界樹はもう植えてある';
  if (!wallFree(w, x, y) || w.floorAt(w.idx(x, y))) return '植えられない場所です';
  if (!TERRAINS[w.map.tiles[w.idx(x, y)]].fertility) return '土の地面に植えてください';
  return null;
}

/** 狙う大地の智慧の魔法（applySpell から） */
export function applyElfSpell(u: Mage, w: World, key: string, p: number, t: { x: number; y: number }): boolean {
  const fx = (kind: 'grow' | 'magic' | 'spell', x1: number, y1: number, x2: number, y2: number, ticks: number, r?: number) =>
    w.effects.push({ x1, y1, x2, y2, kind, until: w.tick + ticks, r });
  fx('magic', u.x, u.y, t.x, t.y, 14);
  if (key === 'sprout') {
    const e = sproutEffect(p);
    w.sprouts.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.days * TICKS_PER_DAY), mult: e.mult, owner: u.id });
    const mine = w.sprouts.filter((s) => s.owner === u.id);
    for (let k = 0; k < mine.length - e.max; k++) w.sprouts.splice(w.sprouts.indexOf(mine[k]), 1); // 古いものから消える
    fx('grow', t.x, t.y, t.x, t.y, 60, e.radius);
    return true;
  }
  if (key === 'forestheal') {
    const e = foresthealEffect(p);
    w.healZones.push({ x: t.x, y: t.y, r: e.radius, until: w.tick + Math.round(e.hours * TICKS_PER_HOUR), perSec: e.perSec, side: 'colony', forest: e.forest });
    fx('grow', t.x, t.y, t.x, t.y, 60, e.radius);
    return true;
  }
  if (key === 'earthshape') {
    const e = earthshapeEffect(p);
    const from = new Set([TERRAIN_BY_KEY.rockfloor.id, TERRAIN_BY_KEY.sand.id]);
    const grass = TERRAIN_BY_KEY.grass.id;
    let n = 0;
    for (let dy = -e.radius; dy <= e.radius; dy++) {
      for (let dx = -e.radius; dx <= e.radius; dx++) {
        const x = t.x + dx, y = t.y + dy;
        if (!w.inBounds(x, y)) continue;
        const i = w.idx(x, y);
        if (!from.has(w.map.tiles[i])) continue;
        w.map.tiles[i] = grass;
        n++;
      }
    }
    if (n) {
      w.terrainVersion++;
      w.structureVersion++; // 移動コスト・部屋の美しさが変わる
      w.version++;
    }
    fx('grow', t.x, t.y, t.x, t.y, 50, e.radius);
    return true;
  }
  if (key === 'worldtree') {
    if (elfSpotProblem(w, key, t.x, t.y)) return false;
    const th = w.addThing('worldtree', t.x, t.y, { growth: 0, p });
    w.worldTreeId = th.id;
    fx('grow', t.x, t.y, t.x, t.y, 90, 2);
    w.onLog(`🌳 ${u.name}が世界樹の苗を植えた`);
    return true;
  }
  return false;
}

/** 世界樹が壊された（removeThing から）。植え直しの待ちは魔法の間隔のまま */
export function worldTreeGone(w: World, th: Thing): void {
  if (th.def !== 'worldtree') return;
  w.worldTreeId = undefined;
  w.notice('🪓 世界樹が失われた…（大地の智慧で植え直せる）');
}

/** 自分にかける大地の智慧の魔法（castSpell から） */
export function castElfSelf(u: Mage, w: World, key: string, p: number): void {
  if (key !== 'blessing') return;
  const e = blessingEffect(p);
  const ticks = Math.round(e.hours * TICKS_PER_HOUR);
  for (const c of w.colonists) {
    if (c.downed || Math.hypot(c.x - u.x, c.y - u.y) > e.radius) continue;
    addBuff(c, 'blessing', w.tick, ticks, p);
    c.emote = { text: '✨祝福', until: w.tick + 90 };
  }
  w.effects.push({ x1: u.x, y1: u.y, x2: u.x, y2: u.y, kind: 'spell', until: w.tick + 60, r: e.radius });
}

/** 切れた芽吹きの地を消す（毎秒） */
export function pruneSprouts(w: World): void {
  if (w.sprouts.length && w.sprouts.some((s) => s.until <= w.tick)) w.sprouts = w.sprouts.filter((s) => s.until > w.tick);
}
