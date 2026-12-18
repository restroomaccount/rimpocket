import { worldTree, worldTreeRadius, worldTreeStage } from '../sim/elf';
import { syncAura, syncJobMarks, syncLeafAura, syncOrderAura } from './magicMarks';
import { orderOn } from '../sim/command';
import { dryadOn } from '../sim/nature';
import { boostOn, profOf } from '../sim/magic';
import { castProgress } from '../sim/spellcast';
import { lyingBedId, workGauge } from '../sim/jobs';
import { SPELL_BY_KEY, orderEffect, spellRadius, spellRange } from '../data/spells';
import type { Visitor } from '../sim/visitors';
import { Application, BitmapFont, BitmapText, Container, CullerPlugin, Graphics, Matrix, Rectangle, Sprite, Text, Texture, extensions } from 'pixi.js';
import { CHUNK, ChunkLayer } from './chunkLayer';
import { CHAR_RES, charT, lazyTexVersion, loadArt, T } from './art/textures';
import { BED_COVER } from './art/svg';
import { apparelSig, colonistWear } from './art/dress';
import { PAWN_FOOT, PAWN_H, PAWN_HEAD_TOP, PAWN_MID, PAWN_SCALE_KEY, PAWN_UNIT_W, pawnSvg, type PawnArt, type PawnOpt } from './art/pawn';
import { genderFromSeed, rollLook } from '../sim/looks';
import type { PawnLook } from '../data/looks';
import type { Aim, Thing } from '../sim/types';
import { CROP_BY_KEY } from '../data/crops';

extensions.add(CullerPlugin);
import { ROCKY, TERRAINS, VEIN_KEYS } from '../data/terrain';
import { ITEM_BY_KEY, corpseStage, itemStuff, unpackDef } from '../data/items';
import { toolShape, type Game } from '../game';
import type { Colonist } from '../sim/types';
import { Camera } from './camera';
import { attachInput } from './input';
import { drawDesignation, drawField, drawPasture } from './art';
import { ANIMAL_BY_KEY } from '../data/animals';
import { isHostileAnimal, type Animal } from '../sim/animals';
import type { Enemy } from '../sim/enemies';
import { buffOf } from '../sim/buffs';
import { cursed, orderUndeadAttack, orderUndeadHold, sealed } from '../sim/necro';
import { ENEMY_BY_KEY } from '../data/enemies';
import { orderMove } from '../sim/colonist';
import { aiming, hpOf, maxHpOf, statsOf } from '../sim/combat';
import { DIRS, THING_BY_KEY, bedHead, footprint, hasStuff, stuffOf } from '../data/things';
import { gearSvg, stuffArtKey } from './art/icons';
import { GEAR_BY_KEY } from '../data/gear';
import type { Zone, ZoneKind } from '../sim/zones';
import { WeatherFx } from './weatherFx';

export const TILE = 32;
/** 焼いておく地形の塊の数の上限（1つ 800×800px ≒ 2.5MB。見えている分はこれを超えても残す） */
const MAX_TERRAIN_CHUNKS = 36;
/** 1フレームに焼く地形の塊の数（ズームを戻したときに固まらないように。焼けるまでは全体図が見える） */
const BAKE_PER_FRAME = 1;
/** 使い回すために取っておく塊の画像の数 */
const CHUNK_TEX_POOL = 6;
/** 遠景用の全体図の1マスのピクセル数 */
const OVERVIEW_PX = 4;
/** 全体図の地形の色（地形の絵の平均の色。はじめて全体図を作るときに絵から求める） */
const OVERVIEW_COLOR: Record<string, number> = {};
/** 壁の絵がつながる相手（材質違いの壁・土の壁・マナの壁・扉。地形の岩山・鉱脈も） */
const WALL_LIKE = new Set(['wall', 'earthwall', 'manawall', 'door']);
/** 傷つくと耐久ゲージの代わりにひび割れを描くもの */
const CRACKED = new Set(['wall', 'earthwall', 'door']);
/** 遠景の丸: この倍率から出始めて、ここで完全に丸になる。丸の半径（画面px） */
/** ゾーンの境目の線の色 */
const ZONE_EDGE: Record<ZoneKind, number> = { stockpile: 0xf0d070, farm: 0x8a6a3a, pasture: 0x9ed060 };
const MARKER_FROM = 0.5;
const MARKER_FULL = 0.38;
const MARKER_PX = 7;
/** 真っ暗なマスの暗さ（夜の屋外・明かりのない部屋） */
const NIGHT_ALPHA = 0.75;
/** 明るさが目標に近づく速さ（1秒あたり。明かりの点灯・消灯がふわっと変わる） */
const LIGHT_FADE_PER_SEC = 3;
const STALE_AGE = 0.7;
/** 芽吹いた植物の育ち具合（0..3段階、4=育ちきり）ごとの大きさ */
const SPROUT_SCALE = [0.35, 0.5, 0.68, 0.85, 1];
const d0 = (th: Thing) => THING_BY_KEY[th.def];

function tileNoise(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 地形ごとの装飾（[装飾キー, 出る確率] の候補） */
const DECOR_BY_TERRAIN: Record<string, [string, number][]> = {
  grass: [['tuft', 0.12], ['flower_red', 0.02], ['flower_yellow', 0.025], ['flower_white', 0.02], ['flower_purple', 0.012], ['flower_blue', 0.012]],
  soil: [['pebbles', 0.05], ['tuft', 0.03]],
  forest: [['leaves', 0.12], ['mushroom', 0.025], ['tuft', 0.06]],
  sand: [['pebbles', 0.04], ['dryshrub', 0.02]],
  shallow: [['reeds', 0.1]],
  water: [['lily', 0.025]],
  rockfloor: [['pebbles', 0.1], ['crystal', 0.01]],
  snow: [['snowdrift', 0.06], ['icecrystal', 0.03]],
};
const DESERT_DECOR: [string, number][] = [['pebbles', 0.03], ['dryshrub', 0.025], ['cactus', 0.012]];

/** 野生の木・茂みの絵（全体図のときは隠す） */
const isWildPlantKey = (key: string) => key.startsWith('tree:') || key.startsWith('bush:');

function sprite(tex: Texture, size = TILE): Sprite {
  const s = new Sprite(tex);
  s.width = size;
  s.height = (size * tex.height) / tex.width;
  s.cullable = true;
  return s;
}


/** 人型キャラの表示幅（体の座標の 32 がこの幅になる）。デバッグの見た目カタログで切り替えられる */
const PAWN_SIZE = TILE * (Number(globalThis.localStorage?.getItem(PAWN_SCALE_KEY)) || 1.3);
const PAWN_UNIT = PAWN_SIZE / PAWN_UNIT_W;
/** 足元はマスの中心からこれだけ下 */
const FOOT_DY = TILE * 0.36;
const PAWN_AY = (PAWN_FOOT - FOOT_DY / PAWN_UNIT) / PAWN_H;
/** 横になっているときは体の真ん中で回す */
const LYING_AY = PAWN_MID / PAWN_H;
const LYING_SCALE = 0.8;
/** ベッドの中: 頭のてっぺんを枕のマスの中心からこれだけ上に */
const IN_BED_SCALE = 0.8;
const IN_BED_AY = (PAWN_HEAD_TOP + (TILE * 0.32) / (PAWN_UNIT * IN_BED_SCALE)) / PAWN_H;
/** 頭のてっぺん（マスの中心からの y） */
/** 縮こまったときの縦の縮み */
const COWER_SCALE = 0.8;
const PAWN_TOP = FOOT_DY - (PAWN_FOOT - PAWN_HEAD_TOP) * PAWN_UNIT;
/** 人型の敵の服（新しい絵の服のキー） */
const FOE_WEAR: Record<string, string[]> = {
  bandit: ['hoodie', 'pants'],
  rogueMage: ['witchdress', 'witchhat'],
  raider: ['leatherarmor', 'tunic', 'woolpants'],
};

/** 人型キャラの絵（見た目ごとにテクスチャを作る） */
interface PawnPic {
  pic: Sprite;
  art: PawnArt;
  extra: PawnOpt;
  /** 見た目のキー（テクスチャのキャッシュ用） */
  base: string;
  /** 元の look（住人の見た目が変わったら作り直す） */
  ref: PawnLook | null;
  /** 着ている衣服のキー（住人。変わったら作り直す） */
  sig?: string;
  lying: boolean;
  /** ベッドの中（頭を枕に、体は掛け布団の下） */
  inBed: boolean;
}

type PawnPose = Dir | 'sleep' | 'bath';
const POSE_OPT: Record<PawnPose, PawnOpt> = { '0': {}, b: { dir: 'back' }, s: { dir: 'side' }, sleep: { sleep: true }, bath: { bath: true } };

function newPawnPic(art: PawnArt, extra: PawnOpt = {}): PawnPic {
  const pic = new Sprite(Texture.EMPTY);
  pic.scale.set(PAWN_UNIT / CHAR_RES);
  pic.anchor.set(0.5, PAWN_AY);
  pic.cullable = true;
  return { pic, art, extra, base: artKey(art, extra), ref: art.look, lying: false, inBed: false };
}

function artKey(a: PawnArt, o: PawnOpt): string {
  return `${a.species}|${o.hood ?? ''}|${o.mask ?? ''}|${o.pack ?? ''}|${JSON.stringify(a.look)}${a.wear ? `|${a.wear.join(',')}` : ''}`;
}

function setPawnPose(p: PawnPic, pose: PawnPose, inBed = false): void {
  const tex = charT(`${p.base}|${pose}`, () => pawnSvg(p.art, { ...p.extra, ...POSE_OPT[pose] }));
  if (p.pic.texture !== tex) p.pic.texture = tex;
  const lying = pose === 'sleep';
  if (lying !== p.lying || inBed !== p.inBed) {
    p.lying = lying;
    p.inBed = inBed;
    p.pic.anchor.set(0.5, inBed ? IN_BED_AY : lying ? LYING_AY : PAWN_AY);
    p.pic.scale.set((PAWN_UNIT / CHAR_RES) * (inBed ? IN_BED_SCALE : lying ? LYING_SCALE : 1));
  }
}

/** ベッドの向き（足の向く方向）→ 寝ている体の回転（頭が枕の側） */
const BED_ANGLE = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const bedCovers = new WeakMap<Container, Sprite>();
/** ベッドの中なら体を枕の向きに寝かせて掛け布団をかける。bed: 寝ているベッド（なければ外す） */
function tuckIn(body: Container, bed: Thing | undefined): void {
  let cover = bedCovers.get(body);
  if (!bed) {
    if (cover) cover.visible = false;
    return;
  }
  if (!cover) {
    cover = new Sprite(Texture.EMPTY);
    cover.width = (BED_COVER.w / 32) * TILE;
    cover.height = (BED_COVER.h / 32) * TILE;
    cover.position.set((BED_COVER.x / 32) * TILE, (BED_COVER.y / 32) * TILE);
    body.addChild(cover);
    bedCovers.set(body, cover);
  }
  const tex = T(bed.prisoner ? 'b:bed_prisonercover' : 'b:bedcover');
  if (cover.texture !== tex) {
    cover.texture = tex;
    cover.width = (BED_COVER.w / 32) * TILE;
    cover.height = (BED_COVER.h / 32) * TILE;
  }
  cover.visible = true;
  body.rotation = BED_ANGLE[bed.rot ?? 0];
  body.scale.x = 1;
  body.alpha = 1;
}

interface ColonistSprite {
  root: Container;
  body: Container;
  pawn: PawnPic;
  carry: Graphics;
  emote: Text;
  hp: Graphics;
  flag: Text;
  dir: Dir;
  label: Text;
  marks?: Container;
  markSig?: string;
  aura?: Graphics;
}

/** キャラの向き：0 正面 / b 後ろ / s 横（右向きの絵。左は反転） */
type Dir = '0' | 'b' | 's';

/** 移動方向から向きを更新する。左右に動けば（斜めも）横向き、真上は後ろ、真下は正面。止まっているときは直前の向き */
function face(s: { body: Container; dir: Dir }, u: { x: number; y: number; fromX: number; fromY: number }): void {
  if (u.x !== u.fromX) s.dir = 's';
  else if (u.y < u.fromY) s.dir = 'b';
  else if (u.y > u.fromY) s.dir = '0';
  if (u.x !== u.fromX) s.body.scale.x = u.x < u.fromX ? -1 : 1;
}

interface EnemySprite {
  root: Container;
  body: Container;
  pic: Sprite;
  key: string;
  /** 人型のとき */
  pawn?: PawnPic;
  emote: Text;
  hp: Graphics;
  tag: Text;
  dir: Dir;
  /** 奪った物（襲撃者） */
  carry?: Graphics;
  label: Text;
  marks?: Container;
  markSig?: string;
  aura?: Graphics;
}

/** マップ描画。world を読むだけ（カメラ・塗りプレビューのみ自前の状態） */
export class MapView {
  readonly app = new Application();
  readonly cam = new Camera();
  private root = new Container();
  /** 地形: 25×25 マスの塊ごとに焼いた画像。見えるあたりだけ焼き、遠くの塊は捨てる（広いマップでも軽く） */
  private terrain = new Container();
  private terrainChunks = new Map<number, { spr: Sprite; decor: Container; idx: number[] }>();
  /** 塗り直しの要る塊（地形が変わった） */
  private terrainDirty = new Set<number>();
  /** 最後に描いたときの地形（変わったマスを見つける） */
  private terrainSnap = new Uint8Array(0);
  /** 遠景用の全体図（1マス OVERVIEW_PX ピクセル）。焼いた塊の下に敷き、引きすぎたときは塊の代わりに見せる */
  private overview = new Sprite();
  private overviewCanvas = document.createElement('canvas');
  private overviewTex?: Texture;
  /** 全体図で描き直しの要るマス */
  private overviewDirty: number[] = [];
  /** 捨てた塊の画像（次の塊に使い回す） */
  private chunkTexPool: Texture[] = [];
  /** 前のフレームのカメラ（動いている間は先読みしない） */
  private lastCam = '';
  /** 塊を焼くときに使い回すタイルの絵と境目 */
  private bakeTiles = new Container();
  private bakeSprites: Sprite[] = [];
  private bakeEdges = new Graphics();
  /** 全体図だけで見せているか */
  private farMode = false;
  private decor = new ChunkLayer(TILE, false, TILE);
  private floors = new ChunkLayer(TILE, false, 0);
  /** 絨毯（床の上・汚れと家具の下） */
  private rugs = new ChunkLayer(TILE, false, 0);
  /** 魔導線（絨毯の上・壁や家具の下） */
  private conduits = new ChunkLayer(TILE, false, 0);
  private zones = new Graphics();
  /** 汚れ（床の上・物の下） */
  private filthLayer = new ChunkLayer(TILE, false, TILE);
  private filthSprites = new Map<number, { s: Sprite; key: string }>();
  private thingLayer = new ChunkLayer(TILE, true, TILE * 3);
  private itemLayer = new ChunkLayer(TILE, false, TILE);
  private marks = new Graphics();
  private doorIds = new Set<number>();
  /** 物の絵。gen: 最後に見た drawObjects の回（なくなった物を消す）、sig: 木・茂みの変わりうる所の要約 */
  private thingSprites = new Map<number, { s: Sprite; key: string; bp: boolean; stage: number; rot?: number; gen: number; sig: number }>();
  private objGen = 0;
  private itemSprites = new Map<number, { c: Container; key: string; n?: BitmapText }>();
  /** 小さな文字（スタック数・ベッドの持ち主）。引いて見ているときは隠す */
  private labels = new ChunkLayer(TILE, false, TILE * 2);
  private ownerLabels = new Map<number, { t: Text; name: string }>();
  private decorAt = new Map<number, Sprite>();
  private decorCheckAt = 0;
  private units = new Container();
  /** 暗さ（1マス1ピクセルの画像を引き伸ばして、なめらかに暗くする） */
  private night = new Sprite();
  private nightCanvas = document.createElement('canvas');
  private nightTex: Texture | null = null;
  private lightBuf?: Float32Array;
  /** 画面に出している明るさ（目標の lightBuf へ少しずつ近づける） */
  private shownLight?: Float32Array;
  /** 前回明るさを計算した範囲 */
  private nightArea?: { x0: number; y0: number; x1: number; y1: number };
  private nightAt = 0;
  private nightPrev = 0;
  /** コロニーゾーン（1マス1ピクセルの画像。表示ボタンか塗る道具のときだけ見える） */
  private homeLayer = new Sprite();
  /** エーテル網の届く範囲（魔力炉・魔導線を置く/選んでいる間だけ） */
  private aetherLayer = new Sprite();
  private aetherCanvas = document.createElement('canvas');
  private aetherTex: Texture | null = null;
  private drawnAether = -1;
  /** 屋根ゾーン（濃い黄）・屋根取り外しゾーン（濃いオレンジ）と、今ある屋根（屋根ゾーンの道具を選んでいる間だけ） */
  private roofLayer = new Sprite();
  private roofCanvas = document.createElement('canvas');
  private roofTex: Texture | null = null;
  private drawnRoof = '';
  private homeCanvas = document.createElement('canvas');
  private homeTex: Texture | null = null;
  private drawnHome = -1;
  private enemySprites = new Map<number, EnemySprite>();
  private visitorSprites = new Map<number, EnemySprite>();
  private fx = new Graphics();
  private animalSprites = new Map<number, { root: Container; body: Container; label: Text; tame: boolean; hunt: boolean; pawn?: PawnPic; zzz: Text }>();
  private overlay = new Graphics();
  /** 配置前プレビューの絵 */
  private ghost = new Sprite();
  /** 遠景用: キャラを色つきの丸で表示（住人=青・敵=赤・その他=緑） */
  private markers = new Graphics();
  /** 画面座標で描く襲撃者への矢印 */
  private pointer = new Graphics();
  private sprites = new Map<number, ColonistSprite>();
  private drawnVersion = -1;
  private drawnLazy = -1;
  private drawnTerrain = -1;
  private paintFrom: [number, number] | null = null;
  private moveMark: { x: number; y: number; until: number } | null = null;
  private paintTiles: [number, number][] = [];
  /** 天気・火事の描画 */
  private weather = new WeatherFx(() => this.game.world);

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
    await loadArt();
    // スタック数用の数字フォント（拡大しても読めるよう高解像度で）
    BitmapFont.install({
      name: 'stackNum',
      chars: '0123456789',
      resolution: 4,
      style: { fontFamily: 'sans-serif', fontSize: 8, fontWeight: 'bold', fill: 0xffffff, stroke: { color: 0x1a1410, width: 2.5 } },
    });
    this.root.addChild(
      this.overview, this.terrain, this.decor, this.floors, this.rugs, this.conduits, this.filthLayer, this.weather.snowLayer, this.zones, this.thingLayer, this.itemLayer, this.homeLayer, this.aetherLayer, this.marks, this.labels,
      this.units, this.night, this.roofLayer, this.weather.fireLayer, this.fx, this.weather.boltLayer, this.markers, this.ghost, this.overlay,
    );
    this.ghost.alpha = 0.6;
    this.ghost.visible = false;
    this.app.stage.addChild(this.root, this.weather.skyLayer, this.pointer);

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
        this.game.pending = null;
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
      this.renderWeather(t.deltaMS / 1000);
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

  /** 天気・火事（見えている範囲のマスだけ炎を描く） */
  private renderWeather(dt: number): void {
    const cam = this.cam;
    const [x0, y0] = cam.screenToWorld(0, 0), [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const view = { x0: Math.floor(x0 / TILE) - 1, y0: Math.floor(y0 / TILE) - 1, x1: Math.ceil(x1 / TILE) + 1, y1: Math.ceil(y1 / TILE) + 2 };
    this.weather.update(Math.min(dt, 0.1), this.game.speed > 0, view, this.app.screen.width, this.app.screen.height);
  }

  private resetWorld(): void {
    this.weather.reset();
    this.nightAt = 0;
    this.shownLight = undefined;
    for (const s of this.sprites.values()) s.root.destroy({ children: true });
    this.sprites.clear();
    for (const s of this.animalSprites.values()) s.root.destroy({ children: true });
    this.animalSprites.clear();
    for (const s of this.enemySprites.values()) s.root.destroy({ children: true });
    this.enemySprites.clear();
    for (const s of this.visitorSprites.values()) s.root.destroy({ children: true });
    this.visitorSprites.clear();
    for (const e of this.thingSprites.values()) e.s.destroy();
    this.thingSprites.clear();
    for (const e of this.filthSprites.values()) e.s.destroy();
    this.filthSprites.clear();
    for (const e of this.itemSprites.values()) (e.c.destroy({ children: true }), e.n?.destroy());
    this.itemSprites.clear();
    for (const o of this.ownerLabels.values()) o.t.destroy();
    this.ownerLabels.clear();
    for (const l of [this.floors, this.rugs, this.conduits, this.filthLayer, this.thingLayer, this.itemLayer, this.labels]) l.reset();
    this.clearTerrain();
    this.drawnVersion = -1;
    this.drawnTerrain = -1;
    this.drawnHome = -1;
    this.drawnRoof = '';
    this.drawnAether = -1;
    const w = this.game.world;
    this.cam.boundsW = w.width * TILE;
    this.cam.boundsH = w.height * TILE;
    this.cam.scale = 0;
    const c = w.colonists[0];
    this.cam.x = c ? (c.x + 0.5) * TILE : this.cam.boundsW / 2;
    this.cam.y = c ? (c.y + 0.5) * TILE : this.cam.boundsH / 2;
  }

  /** 地形の塊を全部捨てる（マップが変わったとき） */
  private clearTerrain(): void {
    for (const c of this.terrainChunks.values()) this.dropChunk(c);
    this.terrainChunks.clear();
    this.terrainDirty.clear();
    this.terrainSnap = new Uint8Array(0);
    this.overviewTex?.destroy(true);
    this.overviewTex = undefined;
    this.overviewDirty = [];
    for (const t of this.chunkTexPool) t.destroy(true);
    this.chunkTexPool = [];
  }
  private dropChunk(c: { spr: Sprite; decor: Container; idx: number[] }): void {
    // 画像は使い回す（GPUの画像を作り直すのは重い）
    if (this.chunkTexPool.length < CHUNK_TEX_POOL) {
      this.chunkTexPool.push(c.spr.texture);
      c.spr.destroy();
    } else c.spr.destroy({ texture: true, textureSource: true } as never);
    c.decor.destroy({ children: true });
    for (const i of c.idx) this.decorAt.delete(i);
  }

  /** 地形が変わった: 変わったマスのある塊（とふちの絵がかかる隣の塊）を塗り直す */
  private terrainChanged(): void {
    const tiles = this.game.world.map.tiles;
    const W = this.game.world.width;
    const snap = this.terrainSnap;
    if (snap.length !== tiles.length) {
      this.clearTerrain();
      this.terrainSnap = tiles.slice();
      return;
    }
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === snap[i]) continue;
      snap[i] = tiles[i];
      if (this.overviewTex) this.overviewDirty.push(i);
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const k = this.chunkKey(Math.floor((x + dx) / CHUNK), Math.floor((y + dy) / CHUNK));
        if (k >= 0 && this.terrainChunks.has(k)) this.terrainDirty.add(k);
      }
    }
  }
  private chunkKey(cx: number, cy: number): number {
    const w = this.game.world;
    if (cx < 0 || cy < 0 || cx * CHUNK >= w.width || cy * CHUNK >= w.height) return -1;
    return cy * 4096 + cx;
  }

  /** 見えている塊を焼き、遠くの塊を捨てる（毎フレーム） */
  private updateTerrain(): void {
    const w = this.game.world, cam = this.cam;
    const size = CHUNK * TILE;
    const [x0, y0] = cam.screenToWorld(0, 0), [x1, y1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const nx = Math.ceil(w.width / CHUNK), ny = Math.ceil(w.height / CHUNK);
    const cx0 = Math.max(0, Math.floor(x0 / size)), cy0 = Math.max(0, Math.floor(y0 / size));
    const cx1 = Math.min(nx - 1, Math.floor(x1 / size)), cy1 = Math.min(ny - 1, Math.floor(y1 / size));
    const visibleCount = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
    // 引きすぎて塊が多すぎるときは全体図だけで見せる（塊は焼かない）
    const far = visibleCount > MAX_TERRAIN_CHUNKS;
    // 塗り直し（見えている塊はすぐ、見えていない塊は捨てて次に見えたとき焼く）
    for (const k of this.terrainDirty) {
      const cx = k % 4096, cy = Math.floor(k / 4096);
      const c = this.terrainChunks.get(k);
      if (!c) continue;
      if (!far && cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) this.bakeChunk(cx, cy);
      else (this.dropChunk(c), this.terrainChunks.delete(k));
    }
    this.terrainDirty.clear();
    this.terrain.visible = this.decor.visible = !far;
    // 全体図のときは木と茂みを描かない（数万本あると重い。森は全体図の色でわかる）
    if (far !== this.farMode) {
      this.farMode = far;
      for (const e of this.thingSprites.values()) if (isWildPlantKey(e.key)) e.s.visible = !far;
    }
    // 見えている塊（1フレームに BAKE_PER_FRAME まで）→ まわり1塊（先読みは1フレームに1つまで）
    let missing = false;
    if (!far) {
      // カメラが動いている間（拡大縮小・スクロール中）は先読みしない
      const camKey = `${cam.x}:${cam.y}:${cam.scale}`;
      let budget = BAKE_PER_FRAME, ahead = camKey === this.lastCam ? 1 : 0;
      this.lastCam = camKey;
      for (let r = 0; r <= 1; r++) {
        for (let cy = cy0 - r; cy <= cy1 + r; cy++) {
          for (let cx = cx0 - r; cx <= cx1 + r; cx++) {
            if (r && cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) continue;
            const k = this.chunkKey(cx, cy);
            if (k < 0 || this.terrainChunks.has(k)) continue;
            if (r ? ahead-- <= 0 : budget-- <= 0) {
              if (!r) missing = true;
              continue;
            }
            this.bakeChunk(cx, cy);
          }
        }
      }
    }
    // 全体図: 塊が焼けていない所の下敷き。マップ全体が1つの塊に収まる小さなマップでは要らない
    const needOverview = far || missing || this.overviewTex !== undefined;
    if (needOverview && nx * ny > 1) this.updateOverview();
    this.overview.visible = (far || missing) && !!this.overviewTex;
    // 焼いた塊が多すぎたら、画面の中心から遠いものから捨てる（GPUのメモリを抑える）
    const visible = (cx1 - cx0 + 3) * (cy1 - cy0 + 3);
    const cap = far ? MAX_TERRAIN_CHUNKS : Math.max(MAX_TERRAIN_CHUNKS, visible);
    if (this.terrainChunks.size <= cap) return;
    const mx = (x0 + x1) / 2 / size - 0.5, my = (y0 + y1) / 2 / size - 0.5;
    const order = [...this.terrainChunks.keys()].sort((a, b) => Math.hypot((b % 4096) - mx, Math.floor(b / 4096) - my) - Math.hypot((a % 4096) - mx, Math.floor(a / 4096) - my));
    for (const k of order.slice(0, this.terrainChunks.size - cap)) {
      this.dropChunk(this.terrainChunks.get(k)!);
      this.terrainChunks.delete(k);
    }
  }

  /** 遠景用の全体図を作る・変わったマスだけ描き直す */
  private updateOverview(): void {
    const w = this.game.world;
    const P = OVERVIEW_PX;
    const cv = this.overviewCanvas;
    const ctx = cv.getContext('2d')!;
    if (!Object.keys(OVERVIEW_COLOR).length) {
      for (const t of TERRAINS) {
        OVERVIEW_COLOR[t.key] = t.color;
        const tex = T(`t:${t.key}:0`);
        if (tex === Texture.EMPTY) continue;
        const { pixels } = this.app.renderer.extract.pixels(tex);
        let r = 0, g = 0, b = 0, n = 0;
        for (let q = 0; q < pixels.length; q += 16) {
          if (pixels[q + 3] < 128) continue;
          r += pixels[q], g += pixels[q + 1], b += pixels[q + 2], n++;
        }
        if (n) OVERVIEW_COLOR[t.key] = (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
      }
    }
    const paint = (img: ImageData, x0: number, y0: number, tw: number, th: number) => {
      const d = img.data, iw = tw * P;
      for (let ty = 0; ty < th; ty++) {
        for (let tx = 0; tx < tw; tx++) {
          const x = x0 + tx, y = y0 + ty;
          const key = TERRAINS[w.map.get(x, y)].key;
          const col = (w.biome === 'tundra' && key === 'forest' ? OVERVIEW_COLOR.snow : OVERVIEW_COLOR[key]) ?? 0x808080;
          for (let py = 0; py < P; py++) {
            for (let px = 0; px < P; px++) {
              // マスの中を少しまだらに（ハッシュで決める）
              const n = 0.9 + tileNoise(x * P + px, y * P + py) * 0.2;
              const q = ((ty * P + py) * iw + tx * P + px) * 4;
              d[q] = Math.min(255, ((col >> 16) & 255) * n);
              d[q + 1] = Math.min(255, ((col >> 8) & 255) * n);
              d[q + 2] = Math.min(255, (col & 255) * n);
              d[q + 3] = 255;
            }
          }
        }
      }
    };
    if (!this.overviewTex) {
      cv.width = w.width * P;
      cv.height = w.height * P;
      const img = ctx.createImageData(cv.width, cv.height);
      paint(img, 0, 0, w.width, w.height);
      ctx.putImageData(img, 0, 0);
      this.overviewTex = Texture.from(cv);
      this.overviewTex.source.scaleMode = 'linear';
      this.overview.texture = this.overviewTex;
      this.overview.width = w.width * TILE;
      this.overview.height = w.height * TILE;
      this.overviewDirty = [];
      return;
    }
    if (!this.overviewDirty.length) return;
    const img = ctx.createImageData(P, P);
    for (const i of this.overviewDirty) {
      const [x, y] = w.xy(i);
      paint(img, x, y, 1, 1);
      ctx.putImageData(img, x * P, y * P);
    }
    this.overviewDirty = [];
    this.overviewTex.source.update();
  }

  /** 塊ひとつ分の地形を画像に焼き付け、装飾を置く */
  private bakeChunk(cx: number, cy: number): void {
    const w = this.game.world;
    const map = w.map;
    const key = this.chunkKey(cx, cy);
    const old = this.terrainChunks.get(key);
    if (old) this.dropChunk(old);
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    const x1 = Math.min(map.width, x0 + CHUNK), y1 = Math.min(map.height, y0 + CHUNK);
    // タイルは一時的なコンテナに並べ、塊の画像に焼き付ける。ふちの絵は隣のマスにはみ出すので1マス広く描く
    // タイルの絵と境目の Graphics は使い回す（毎回 625 枚作ると重い）
    const tiles = this.bakeTiles;
    let used = 0;
    const decor = new Container();
    const idx: number[] = [];
    const desert = w.biome === 'desert';
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const t = TERRAINS[map.get(x, y)];
        const n = tileNoise(x, y);
        // 雪原の森は雪におおわれている
        const tk = w.biome === 'tundra' && t.key === 'forest' ? 'snow' : t.key;
        let s = this.bakeSprites[used];
        if (!s) {
          s = this.bakeSprites[used] = new Sprite();
          tiles.addChildAt(s, used);
        }
        used++;
        s.visible = true;
        const tex = T(`t:${tk}:${Math.floor(n * 4)}`);
        s.texture = tex;
        s.width = TILE;
        s.height = (TILE * tex.height) / tex.width;
        s.tint = tk !== t.key ? 0xdfe8ef : 0xffffff;
        // 同じ絵が並ばないように向きを変える（地形は上下左右どちらでも自然）
        const rot = Math.floor(tileNoise(y + 7, x + 3) * 4);
        s.anchor.set(rot ? 0.5 : 0);
        s.rotation = (rot * Math.PI) / 2;
        if (rot) s.position.set((x + 0.5) * TILE, (y + 0.5) * TILE);
        else s.position.set(x * TILE, y * TILE);
        // 装飾
        const cands = desert && t.key === 'sand' ? DESERT_DECOR : DECOR_BY_TERRAIN[t.key];
        if (!cands) continue;
        let r = tileNoise(x + 911, y + 377);
        for (const [k, p] of cands) {
          if (r < p) {
            const d = sprite(T(`d:${k}`), TILE * (0.55 + tileNoise(x, y + 5) * 0.25));
            d.cullable = false;
            d.anchor.set(0.5, 0.8);
            d.position.set((x + 0.25 + tileNoise(x + 3, y) * 0.5) * TILE, (y + 0.35 + tileNoise(x, y + 9) * 0.5) * TILE);
            if (tileNoise(x + 1, y + 1) < 0.5) d.scale.x *= -1;
            decor.addChild(d);
            const i = w.idx(x, y);
            this.decorAt.set(i, d);
            idx.push(i);
            break;
          }
          r -= p;
        }
      }
    }
    for (let k = used; k < this.bakeSprites.length; k++) this.bakeSprites[k].visible = false;
    const edges = this.bakeEdges.clear();
    this.drawEdges(edges, x0 - 1, y0 - 1, x1 + 1, y1 + 1);
    if (edges.parent !== tiles) tiles.addChild(edges);
    const frame = new Rectangle(x0 * TILE, y0 * TILE, (x1 - x0) * TILE, (y1 - y0) * TILE);
    let tex: Texture | undefined = this.chunkTexPool.pop();
    if (tex && (tex.width !== frame.width || tex.height !== frame.height)) (tex.destroy(true), (tex = undefined));
    if (tex) this.app.renderer.render({ container: tiles, target: tex, clear: true, transform: new Matrix().translate(-frame.x, -frame.y) });
    else tex = this.app.renderer.generateTexture({ target: tiles, frame, resolution: 1 });
    const spr = new Sprite(tex);
    spr.position.set(frame.x, frame.y);
    spr.cullable = true;
    this.terrain.addChild(spr);
    // 装飾は塊ごとの入れ物に（画面外の判定を塊ごとに1回）
    const size = CHUNK * TILE;
    decor.cullable = true;
    decor.cullableChildren = false;
    decor.cullArea = new Rectangle(cx * size - TILE, cy * size - TILE, size + 2 * TILE, size + 2 * TILE);
    decor.zIndex = key;
    this.decor.addChild(decor);
    this.terrainChunks.set(key, { spr, decor, idx });
    this.decorCheckAt = 0;
  }

  /** 地形の境目: 水辺の白い縁、岩山の下の影（範囲 [x0, x1) × [y0, y1) のマス） */
  private drawEdges(g: Graphics, x0: number, y0: number, x1: number, y1: number): void {
    const map = this.game.world.map;
    const key = (x: number, y: number) => (map.inBounds(x, y) ? TERRAINS[map.get(x, y)].key : '');
    const wet = (k: string) => k === 'water' || k === 'shallow';
    const rocky = (k: string) => k === 'rock' || VEIN_KEYS.includes(k);
    // 地面どうしの境目は、優先度の高い地形が低い地形へ丸くはみ出す
    const PRI: Record<string, number> = { water: 0, shallow: 1, sand: 2, rockfloor: 3, soil: 4, grass: 5, snow: 6, forest: 7 };
    const COLOR = Object.fromEntries(TERRAINS.map((t) => [t.key, t.color]));
    if (this.game.world.biome === 'tundra') COLOR.forest = 0xdbe4ea;
    const dirs: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (let y = Math.max(0, y0); y < Math.min(map.height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(map.width, x1); x++) {
        const k = key(x, y);
        const px = x * TILE, py = y * TILE;
        const pk = PRI[k];
        if (pk !== undefined && pk > 1) {
          for (const [dx, dy] of dirs) {
            const nk = key(x + dx, y + dy);
            const pn = PRI[nk];
            if (pn === undefined || pn <= pk) continue;
            const col = COLOR[nk];
            for (let s = 0; s < 3; s++) {
              const t = (s + 0.5) / 3 + (tileNoise(x * 3 + s, y + dx * 7 + dy * 13) - 0.5) * 0.15;
              const r = TILE * (0.13 + tileNoise(x + s * 5, y * 3 + dy) * 0.1);
              const cx = dx === 0 ? px + t * TILE : dx < 0 ? px : px + TILE;
              const cy = dy === 0 ? py + t * TILE : dy < 0 ? py : py + TILE;
              g.circle(cx, cy, r).fill(col);
            }
          }
        }
        if (wet(k)) {
          // 陸と接する辺に白い波打ち際
          if (key(x, y - 1) && !wet(key(x, y - 1))) g.rect(px, py, TILE, 3).fill({ color: 0xe8f4ff, alpha: 0.55 });
          if (key(x, y + 1) && !wet(key(x, y + 1))) g.rect(px, py + TILE - 3, TILE, 3).fill({ color: 0xe8f4ff, alpha: 0.55 });
          if (key(x - 1, y) && !wet(key(x - 1, y))) g.rect(px, py, 3, TILE).fill({ color: 0xe8f4ff, alpha: 0.55 });
          if (key(x + 1, y) && !wet(key(x + 1, y))) g.rect(px + TILE - 3, py, 3, TILE).fill({ color: 0xe8f4ff, alpha: 0.55 });
          if (k === 'water' && key(x, y - 1) === 'shallow') g.rect(px, py, TILE, 4).fill({ color: 0x2a5a90, alpha: 0.35 });
        } else if (!rocky(k) && rocky(key(x, y - 1))) {
          g.rect(px, py, TILE, 6).fill({ color: 0x000000, alpha: 0.22 }); // 崖の影
        }
        if (rocky(k) && key(x, y + 1) && !rocky(key(x, y + 1))) g.rect(px, py + TILE - 4, TILE, 4).fill({ color: 0x4a4a50, alpha: 0.9 });
      }
    }
  }

  private treeStyle(): string {
    const b = this.game.world.biome;
    return b === 'tundra' ? 'pine' : b === 'desert' ? 'palm' : 'round';
  }

  /** 物の見た目のキー（状態が変わったら絵を差し替える）。材質のある物は材質の絵 */
  private thingKey(th: Thing): string {
    const k = this.baseThingKey(th);
    return k.startsWith('b:') && hasStuff(th.def) ? `b:${stuffArtKey(th.def, k.slice(2), stuffOf(th))}` : k;
  }
  private baseThingKey(th: Thing): string {
    const d = THING_BY_KEY[th.def];
    if (d.crop && CROP_BY_KEY[d.crop].wood) return `tree:${this.treeStyle()}:${th.id % 4}`; // 植林した木は野生の木と同じ絵（育ち具合で大きさ）
    if (d.crop) return `crop:${CROP_BY_KEY[d.crop].key}:${Math.min(3, Math.floor((th.growth ?? 0) * 4))}`;
    switch (th.def) {
      case 'tree':
        return `tree:${this.treeStyle()}:${th.id % 4}`;
      case 'bush':
        return `bush:${(th.growth ?? 0) >= 1 ? 1 : 0}`;
      case 'bed':
        return `b:${th.prisoner ? 'bed_prisoner' : 'bed'}_${th.rot ?? 0}`;
      case 'table2x2':
      case 'table2x3':
      case 'table3x3': {
        const [fw, fh] = footprint(th.def, th.rot);
        return `b:table_${fw}x${fh}`;
      }
      case 'stove':
      case 'craftbench':
        return `b:${th.def}_${th.craft && !th.bp ? 'on' : 'off'}`;
      case 'trough':
        return `b:trough_${th.bp ? 0 : Math.min(3, Math.ceil(((th.feed ?? 0) / 6) * 3))}`;
      case 'lamp':
      case 'climate':
      case 'growth':
      case 'healing':
      case 'fridge':
      case 'freezer':
      case 'guard':
      case 'manaforge': {
        // エーテル設備: 動いていれば点灯、エーテルが来ていて待機中なら消灯、来ていなければ「！」
        const w = this.game.world;
        const m = THING_BY_KEY[th.def].magic!;
        return `b:${th.def}_${th.bp ? 'off' : w.activeMagic[m.effect].includes(th) ? 'on' : w.aether.powered.has(th.id) || (w.aether.netOf.has(th.id) && !w.etWants(th)) ? 'off' : 'empty'}`;
      }
      case 'manareactor':
      case 'stablereactor':
        return `b:${th.def}_${th.bp ? 'off' : (th.fuel ?? 0) <= 0 ? 'empty' : (this.game.world.aether.net(this.game.world.aether.netAt[this.game.world.idx(th.x, th.y)])?.load ?? 0) > 0 ? 'on' : 'off'}`;
      case 'conduit': {
        const m = (this.isGrid(th.x, th.y + 1) ? 1 : 0) | (this.isGrid(th.x - 1, th.y) ? 2 : 0) | (this.isGrid(th.x + 1, th.y) ? 4 : 0) | (this.isGrid(th.x, th.y - 1) ? 8 : 0);
        return `b:conduit_${m}`;
      }
      case 'torch':
        return `b:torch_${th.bp ? 'off' : (th.fuel ?? 0) <= 0 ? 'empty' : this.game.world.activeMagic.light.includes(th) ? 'on' : 'off'}`;
      case 'spiketrap':
        return `b:spiketrap_${!th.bp && (th.cool ?? 0) > this.game.world.tick ? 'sprung' : 'ready'}`;
      case 'manastove':
      case 'manacraft':
      case 'manaresearch':
      case 'manasew': {
        const v = th.def === 'manasew' && footprint(th.def, th.rot)[0] < 2 ? '_v' : '';
        return `b:${th.def}${v}_${th.craft && !th.bp ? 'on' : 'off'}_${th.bp || this.game.world.aether.powered.has(th.id) ? 'lit' : 'empty'}`;
      }
      case 'butcher':
      case 'sewbench':
        return footprint(th.def, th.rot)[0] >= 2 ? `b:${th.def}` : `b:${th.def}_v`;
      case 'grave':
        return th.buried ? 'b:grave_full' : 'b:grave_empty';
      case 'worldtree':
        return `b:worldtree_${worldTreeStage(th)}`;
      case 'wall':
      case 'earthwall': {
        // 隣の壁とつなげ、手前に壁がなければ側面と影を描く
        const m = (this.isWall(th.x, th.y + 1) ? 1 : 0) | (this.isWall(th.x - 1, th.y) ? 2 : 0) | (this.isWall(th.x + 1, th.y) ? 4 : 0) | (this.isWall(th.x, th.y - 1) ? 8 : 0);
        return `b:${th.def}_${m}`;
      }
      case 'door':
        // 縦の壁の中は縦向き（マスいっぱいの絵で両隣の壁とつながる）
        return !(this.isWall(th.x - 1, th.y) || this.isWall(th.x + 1, th.y)) && (this.isWall(th.x, th.y - 1) || this.isWall(th.x, th.y + 1)) ? 'b:door_v' : 'b:door';
      default:
        return `b:${th.def}`;
    }
  }

  /** 魔導線の絵をつなげる先（魔導線・魔力炉。設計図も） */
  private isGrid(x: number, y: number): boolean {
    const w = this.game.world;
    if (!w.inBounds(x, y)) return false;
    const i = w.idx(x, y);
    return !!w.conduitGrid[i] || !!THING_BY_KEY[w.mainAt(i)?.def ?? '']?.reactor;
  }
  private isWall(x: number, y: number): boolean {
    const w = this.game.world;
    if (!w.inBounds(x, y)) return false;
    const i = w.idx(x, y);
    if (ROCKY[w.map.tiles[i]]) return true; // 岩山・鉱脈も壁とつなげる
    const t = w.mainAt(i);
    return !!t && WALL_LIKE.has(t.def);
  }

  /** 誰かが通っている扉は開いた絵にする（毎フレーム） */
  private updateDoors(): void {
    if (!this.doorIds.size) return;
    const w = this.game.world;
    const occ = new Set<number>();
    const add = (p: { x: number; y: number; fromX: number; fromY: number; moveProgress: number }) => {
      occ.add(w.idx(p.x, p.y));
      if (p.moveProgress < 1) occ.add(w.idx(p.fromX, p.fromY));
    };
    for (const c of w.colonists) add(c);
    for (const a of w.animals) add(a);
    for (const e of w.enemies) add(e);
    for (const v of w.visitors) add(v);
    for (const id of this.doorIds) {
      const e = this.thingSprites.get(id);
      const th = w.things.get(id);
      if (!e || !th) continue;
      const open = !th.bp && occ.has(w.idx(th.x, th.y));
      if (!e.key) continue; // 絵ができるのを待っている
      const tex = T(open ? e.key.replace('b:door', 'b:door_open') : e.key);
      if (e.s.texture !== tex) e.s.texture = tex;
    }
  }

  private drawObjects(): void {
    const w = this.game.world;
    // 物（差分だけ更新）
    const gen = ++this.objGen;
    this.doorIds.clear();
    for (const th of w.things.values()) {
      if (th.def === 'door') this.doorIds.add(th.id);
      let e = this.thingSprites.get(th.id);
      // 野生の木・茂み（数万本になる）は、変わりうる所（設計図・育ち具合）だけ見て、変わっていなければ飛ばす
      const plant = th.def === 'tree' || th.def === 'bush';
      const sig = plant ? (th.bp ? 100 : 0) + (th.mature === undefined ? 50 : Math.min(3, Math.floor(th.mature * 4)) * 10) + ((th.growth ?? 0) >= 1 ? 1 : 0) : -1;
      if (e) {
        e.gen = gen;
        if (plant && e.sig === sig) continue;
      }
      const key = this.thingKey(th);
      const bp = !!th.bp;
      // 芽吹いたばかりの植物は小さく描く（4段階）
      const young = d0(th).crop && CROP_BY_KEY[d0(th).crop!].wood ? ((th.growth ?? 0) < 1 ? th.growth ?? 0 : undefined) : th.mature;
      const stage = young === undefined ? 4 : Math.min(3, Math.floor(young * 4));
      const d = THING_BY_KEY[th.def];
      const rot = d.size ? 0 : th.rot ?? 0; // 大きい物は縦横の絵を使う。1マスの物は絵を回す
      if (e && e.key === key && e.bp === bp && e.stage === stage && e.rot === rot) {
        if (e.key) e.sig = sig;
        continue;
      }
      if (!e) {
        const layer = THING_BY_KEY[th.def].layer;
        const s = new Sprite();
        s.cullable = true;
        (layer === 'floor' ? this.floors : layer === 'rug' ? this.rugs : layer === 'conduit' ? this.conduits : this.thingLayer).put(s, th.x, th.y);
        e = { s, key: '', bp, stage, gen, sig: -1 };
        this.thingSprites.set(th.id, e);
      }
      const tex = T(key);
      e.s.texture = tex;
      e.s.width = TILE;
      e.s.height = (TILE * tex.height) / tex.width;
      if (key.startsWith('b:worldtree_')) {
        // 世界樹: 根元をマスに置いて、上へ大きく伸ばす（段階で大きさが変わる）
        const sc = [0.8, 1.6, 2.6][worldTreeStage(th)];
        e.s.width = TILE * sc;
        e.s.height = ((TILE * tex.height) / tex.width) * sc;
        e.s.anchor.set(0.5, 1);
        e.s.position.set((th.x + 0.5) * TILE, (th.y + 1) * TILE);
      } else if (key.startsWith('tree:')) {
        // 木はタイルより背が高い（根元をタイルの下寄りに）
        // 木は位置と大きさを少しずらして、並木っぽさを消す
        const jx = (tileNoise(th.x + 17, th.y) - 0.5) * 0.3, jy = (tileNoise(th.x, th.y + 23) - 0.5) * 0.2;
        const sc = (0.9 + tileNoise(th.x + 5, th.y + 5) * 0.3) * SPROUT_SCALE[stage];
        e.s.width = TILE * sc;
        e.s.height = ((TILE * tex.height) / tex.width) * sc;
        e.s.anchor.set(0.5, 1);
        e.s.position.set((th.x + 0.5 + jx) * TILE, (th.y + 1.05 + jy) * TILE);
      } else if (stage < 4) {
        e.s.width *= SPROUT_SCALE[stage];
        e.s.height *= SPROUT_SCALE[stage];
        e.s.anchor.set(0.5, 0.5);
        e.s.position.set((th.x + 0.5) * TILE, (th.y + 0.5) * TILE);
      } else if (d.size) {
        const [fw, fh] = footprint(th.def, th.rot);
        e.s.width = fw * TILE;
        e.s.height = fh * TILE;
        e.s.anchor.set(0);
        e.s.position.set(th.x * TILE, th.y * TILE);
      } else if (rot) {
        e.s.anchor.set(0.5);
        e.s.rotation = (rot * Math.PI) / 2;
        e.s.position.set((th.x + 0.5) * TILE, (th.y + 0.5) * TILE);
      } else {
        e.s.anchor.set(0);
        e.s.rotation = 0;
        e.s.position.set(th.x * TILE, th.y * TILE);
      }
      e.rot = rot;
      e.s.zIndex = (th.y + (d.size ? footprint(th.def, th.rot)[1] - 1 : 0)) * 2 + (key.startsWith('tree:') ? 1 : 0);
      e.s.tint = bp ? 0x6aa8ff : 0xffffff;
      e.s.alpha = bp ? 0.5 : 1;
      e.key = tex === Texture.EMPTY ? '' : key; // 材質の絵ができるまで毎フレーム見直す
      e.s.visible = !(this.farMode && isWildPlantKey(key));
      e.bp = bp;
      e.stage = stage;
      e.sig = e.key ? sig : -1; // 絵ができるまでは毎回見直す
    }
    for (const [id, e] of this.thingSprites) if (e.gen !== gen) (e.s.destroy(), this.thingSprites.delete(id));

    // 汚れ（種類と厚みで絵を変える。マスごとに向きを変えて単調にしない）
    for (const [i, f] of w.filth) {
      const key = `f:${f.kind}:${f.n >= 3 ? 2 : 1}`;
      let e = this.filthSprites.get(i);
      if (e && e.key === key) continue;
      if (!e) {
        const s = new Sprite();
        s.cullable = true;
        s.anchor.set(0.5);
        const [x, y] = w.xy(i);
        s.position.set((x + 0.5) * TILE, (y + 0.5) * TILE);
        s.rotation = (Math.floor(tileNoise(x + 3, y + 9) * 4) * Math.PI) / 2;
        this.filthLayer.put(s, x, y);
        this.filthSprites.set(i, (e = { s, key: '' }));
      }
      e.s.texture = T(key);
      e.s.width = e.s.height = TILE;
      e.key = key;
    }
    for (const [i, e] of this.filthSprites) if (!w.filth.has(i)) (e.s.destroy(), this.filthSprites.delete(i));

    // アイテム（1〜3個重ねて量を表す。重ねられる物は右下に小さく個数）
    const liveI = new Set<number>();
    for (const [i, s] of w.items) {
      liveI.add(i);
      const d = ITEM_BY_KEY[s.def];
      const n = d.stackMax <= 1 ? 1 : s.count >= 50 ? 3 : s.count >= 10 ? 2 : 1;
      // 死体: 腐ると緑っぽく、白骨は骨の絵
      const cs = s.keep?.corpse ? corpseStage(s.keep.corpse.rot) : null;
      const st = d.group === 'furniture' || d.group === 'gear' ? itemStuff(s) : undefined;
      const pk = unpackDef(s.def);
      const tex = cs === 'bones' ? `i:bones_${d.corpse?.kind === 'human' ? 'human' : 'animal'}` : `i:${s.def}${st && st !== (pk ? THING_BY_KEY[pk]?.stuff : GEAR_BY_KEY[s.def]?.stuff) && (pk || gearSvg(s.def, st)) ? `@${st}` : ''}`;
      const stale = (s.age ?? 0) >= STALE_AGE || cs === 'rotten'; // 傷みかけは茶色っぽく
      const key = `${s.def}:${n}${stale ? ':s' : ''}:${cs ?? ''}:${st ?? ''}${T(tex) === Texture.EMPTY ? ':wait' : ''}`;
      let e = this.itemSprites.get(i);
      const [x, y] = w.xy(i);
      if (d.stackMax > 1) {
        const txt = String(s.count);
        if (e?.n) {
          if (e.n.text !== txt) e.n.text = txt;
        } else {
          const t = new BitmapText({ text: txt, style: { fontFamily: 'stackNum', fontSize: 8 } });
          t.anchor.set(1, 1);
          t.position.set((x + 1) * TILE - 1.5, (y + 1) * TILE - 0.5);
          t.cullable = true;
          this.labels.put(t, x, y);
          if (e) e.n = t;
          else (e = { c: new Container(), key: '', n: t }), this.itemSprites.set(i, e), this.itemLayer.put(e.c, x, y);
        }
      } else if (e?.n) (e.n.destroy(), (e.n = undefined));
      if (e && e.key === key) continue;
      if (e) e.c.removeChildren().forEach((ch) => ch.destroy());
      if (!e) {
        e = { c: new Container(), key };
        this.itemLayer.put(e.c, x, y);
        this.itemSprites.set(i, e);
      }
      const c = e.c;
      e.key = key;
      c.position.set(x * TILE, y * TILE);
      const offs = [[0, 0], [-5, -4], [5, -6]];
      for (let k = n - 1; k >= 0; k--) {
        const sp = sprite(T(tex), TILE * 0.8);
        sp.position.set(TILE * 0.1 + offs[k][0], TILE * 0.12 + offs[k][1]);
        if (stale) sp.tint = cs === 'rotten' ? 0x9ab07a : 0xb8a878;
        c.addChild(sp);
      }
    }
    for (const [i, e] of this.itemSprites) if (!liveI.has(i)) (e.c.destroy({ children: true }), e.n?.destroy(), this.itemSprites.delete(i));

    // ベッドの持ち主の名前
    for (const th of w.things.values()) {
      const name = th.ownerId ? w.colonists.find((c) => c.id === th.ownerId)?.name ?? '' : '';
      let o = this.ownerLabels.get(th.id);
      if (!name) {
        if (o) (o.t.destroy(), this.ownerLabels.delete(th.id));
        continue;
      }
      if (!o) {
        const t = new Text({ text: name, style: { fontSize: 7, fill: 0xffffff, stroke: { color: 0x2a2018, width: 2.5 }, fontWeight: 'bold' }, resolution: 4 });
        t.anchor.set(0.5, 1);
        this.labels.put(t, th.x, th.y);
        this.ownerLabels.set(th.id, (o = { t, name }));
      } else if (o.name !== name) (o.t.text = name), (o.name = name);
      o.t.position.set((th.x + 0.5) * TILE, (th.y + 1) * TILE - 1);
    }
    for (const [id, o] of this.ownerLabels) if (!w.things.has(id)) (o.t.destroy(), this.ownerLabels.delete(id));

    // ゾーン・指定・建設の進み具合
    const g = this.zones.clear();
    for (const z of w.zones.values()) {
      for (const i of z.tiles) {
        const [x, y] = w.xy(i);
        if (z.kind === 'farm') {
          drawField(g, x * TILE, y * TILE, TILE);
          // 種まき停止中の農業ゾーンは灰色の斜線
          if (z.noSow) g.moveTo(x * TILE + 4, y * TILE + TILE - 4).lineTo(x * TILE + TILE - 4, y * TILE + 4).stroke({ width: 2, color: 0x8a8070, alpha: 0.7 });
        } else if (z.kind === 'pasture') drawPasture(g, x * TILE, y * TILE, TILE);
        else g.rect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2).fill({ color: 0xffe9a8, alpha: 0.22 });
      }
      // ゾーンの境目（隣り合う別のゾーンと見分けられるように）
      this.zoneEdges(g, z, ZONE_EDGE[z.kind], 1.5, 0.75);
    }
    const m = this.marks.clear();
    for (const th of w.things.values()) {
      if (th.bp && th.bp.progress > 0) m.rect(th.x * TILE + 3, th.y * TILE + TILE - 6, (TILE - 6) * th.bp.progress, 3).fill(0xffe066);
      // 傷ついた物の耐久度
      if (w.isDamaged(th)) {
        const f = w.thingHp(th) / w.thingMaxHp(th);
        if (CRACKED.has(th.def) && !th.bp) this.drawCracks(m, th.x, th.y, f);
        else this.drawDurability(m, th.x, th.y, f);
      }
    }
    // 禁止の印（赤い丸に斜線。右上）
    const forbidMark = (x: number, y: number) => {
      const cx = (x + 1) * TILE - 5, cy = y * TILE + 5, r = 3.6;
      m.circle(cx, cy, r).fill({ color: 0xffffff, alpha: 0.85 }).stroke({ width: 1.4, color: 0xd03a2a });
      m.moveTo(cx - r * 0.7, cy + r * 0.7).lineTo(cx + r * 0.7, cy - r * 0.7).stroke({ width: 1.4, color: 0xd03a2a });
    };
    for (const [i, st] of w.items) if (st.forbid) forbidMark(...w.xy(i));
    for (const th of w.things.values()) if (th.forbid) forbidMark(th.x, th.y);
    for (const [i, hp] of w.rockHp) {
      const [x, y] = w.xy(i);
      this.drawDurability(m, x, y, hp / (TERRAINS[w.map.tiles[i]].hp ?? hp));
    }
    for (const [i, d] of w.designations) {
      const [x, y] = w.xy(i);
      drawDesignation(m, d, x * TILE, y * TILE, TILE);
    }
    this.updateDecorVisibility();
  }

  /** コロニーゾーンを透けた青で重ねる（ふだんは隠す） */
  private drawHome(): void {
    const w = this.game.world;
    const vis = this.game.homeVisible();
    this.homeLayer.visible = vis;
    if (!vis || this.drawnHome === w.homeVersion) return;
    this.drawnHome = w.homeVersion;
    const cv = this.homeCanvas;
    if (cv.width !== w.width || cv.height !== w.height || !this.homeTex) {
      cv.width = w.width;
      cv.height = w.height;
      this.homeTex?.destroy(true);
      this.homeTex = Texture.from(cv);
      this.homeTex.source.scaleMode = 'nearest';
      this.homeLayer.texture = this.homeTex;
      this.homeLayer.width = w.width * TILE;
      this.homeLayer.height = w.height * TILE;
    }
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(w.width, w.height);
    const d = img.data;
    for (let i = 0; i < w.homeArea.length; i++) {
      if (!w.homeArea[i]) continue;
      const k = i * 4;
      d[k] = 60;
      d[k + 1] = 130;
      d[k + 2] = 240;
      d[k + 3] = 90;
    }
    ctx.putImageData(img, 0, 0);
    this.homeTex.source.update();
  }

  /** 屋根ゾーン・屋根取り外しゾーン（と今ある屋根を薄く）を重ねる。ふだんは隠す */
  private drawRoof(): void {
    const w = this.game.world;
    const vis = this.game.roofVisible();
    this.roofLayer.visible = vis;
    const key = `${w.roofVersion}:${w.roofAreaVersion}:${w.terrainVersion}`;
    if (!vis || this.drawnRoof === key) return;
    this.drawnRoof = key;
    const cv = this.roofCanvas;
    if (cv.width !== w.width || cv.height !== w.height || !this.roofTex) {
      cv.width = w.width;
      cv.height = w.height;
      this.roofTex?.destroy(true);
      this.roofTex = Texture.from(cv);
      this.roofTex.source.scaleMode = 'nearest';
      this.roofLayer.texture = this.roofTex;
      this.roofLayer.width = w.width * TILE;
      this.roofLayer.height = w.height * TILE;
    }
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(w.width, w.height);
    const d = img.data;
    const put = (k: number, r: number, g: number, b: number, a: number) => ((d[k] = r), (d[k + 1] = g), (d[k + 2] = b), (d[k + 3] = a));
    for (let i = 0; i < w.roof.length; i++) {
      const k = i * 4;
      const area = w.roofArea[i];
      if (area === 1) put(k, 200, 160, 0, 130); // 屋根ゾーン: 濃い黄
      else if (area === 2) put(k, 208, 96, 26, 140); // 屋根取り外しゾーン: 濃いオレンジ
      else if (w.roof[i] && !ROCKY[w.map.tiles[i]]) {
        // 今ある屋根（岩山そのものの上は描かない）: 屋根は白・薄い岩盤は灰・厚い岩盤は濃い灰
        if (w.roof[i] === 1) put(k, 255, 255, 255, 60);
        else if (w.roof[i] === 2) put(k, 120, 120, 130, 90);
        else put(k, 50, 50, 60, 120);
      }
    }
    ctx.putImageData(img, 0, 0);
    this.roofTex.source.update();
  }

  /** エーテル網: 網のマスは濃い青、届く範囲は薄い水色（網が足りていなければ橙） */
  private drawAether(): void {
    const w = this.game.world;
    const vis = this.game.aetherVisible();
    this.aetherLayer.visible = vis;
    if (!vis) return;
    const a = w.aether;
    a.rebuild(w);
    const key = a.shapeVersion * 7919 + a.powered.size;
    if (this.drawnAether === key && this.aetherTex) return;
    this.drawnAether = key;
    const cv = this.aetherCanvas;
    if (cv.width !== w.width || cv.height !== w.height || !this.aetherTex) {
      cv.width = w.width;
      cv.height = w.height;
      this.aetherTex?.destroy(true);
      this.aetherTex = Texture.from(cv);
      this.aetherTex.source.scaleMode = 'nearest';
      this.aetherLayer.texture = this.aetherTex;
      this.aetherLayer.width = w.width * TILE;
      this.aetherLayer.height = w.height * TILE;
    }
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(w.width, w.height);
    const d = img.data;
    for (let i = 0; i < a.reach.length; i++) {
      const net = a.net(a.reach[i]);
      if (!net) continue;
      const k = i * 4;
      const short = net.demand > net.supply;
      const grid = a.netAt[i] !== 0;
      d[k] = short ? 255 : 80;
      d[k + 1] = short ? 170 : 190;
      d[k + 2] = short ? 80 : 255;
      d[k + 3] = grid ? 150 : 60;
    }
    ctx.putImageData(img, 0, 0);
    this.aetherTex.source.update();
  }

  /** マスごとの暗さ（日光・部屋・明かり）を画像にして重ねる。数百msごとに描き直す */
  private drawNight(): void {
    const now = performance.now();
    if (now < this.nightAt) return;
    this.nightAt = now + 100;
    const dt = Math.min(1, (now - (this.nightPrev || now)) / 1000);
    this.nightPrev = now;
    const w = this.game.world;
    const cv = this.nightCanvas;
    if (cv.width !== w.width || cv.height !== w.height || !this.nightTex) {
      cv.width = w.width;
      cv.height = w.height;
      this.nightTex?.destroy(true);
      this.nightTex = Texture.from(cv);
      this.nightTex.source.scaleMode = 'linear';
      this.night.texture = this.nightTex;
      this.night.width = w.width * TILE;
      this.night.height = w.height * TILE;
    }
    // 見えている範囲（＋ふち）だけ計算する
    const cam = this.cam;
    const [sx0, sy0] = cam.screenToWorld(0, 0), [sx1, sy1] = cam.screenToWorld(cam.viewW, cam.viewH);
    const area = {
      x0: Math.max(0, Math.floor(sx0 / TILE) - 3), y0: Math.max(0, Math.floor(sy0 / TILE) - 3),
      x1: Math.min(w.width, Math.ceil(sx1 / TILE) + 3), y1: Math.min(w.height, Math.ceil(sy1 / TILE) + 3),
    };
    const target = (this.lightBuf = w.lightGrid(this.lightBuf, area));
    // 前に出した明るさから目標へ少しずつ（マップが変わったときや、新しく見えた所は一気に）
    let light = this.shownLight;
    const fresh = !light || light.length !== target.length;
    if (fresh) light = this.shownLight = new Float32Array(target.length);
    const prev = fresh ? undefined : this.nightArea;
    const k = 1 - Math.exp(-LIGHT_FADE_PER_SEC * dt);
    const W = w.width;
    for (let y = area.y0; y < area.y1; y++) {
      const seenRow = prev && y >= prev.y0 && y < prev.y1;
      for (let x = area.x0; x < area.x1; x++) {
        const i = y * W + x;
        if (seenRow && x >= prev.x0 && x < prev.x1) light![i] += (target[i] - light![i]) * k;
        else light![i] = target[i];
      }
    }
    this.nightArea = area;
    const ctx = cv.getContext('2d')!;
    const aw = area.x1 - area.x0, ah = area.y1 - area.y0;
    if (aw <= 0 || ah <= 0) return;
    const img = ctx.createImageData(aw, ah);
    const d = img.data;
    for (let y = 0; y < ah; y++) {
      for (let x = 0; x < aw; x++) {
        const q = (y * aw + x) * 4;
        d[q] = 11;
        d[q + 1] = 16;
        d[q + 2] = 48;
        d[q + 3] = Math.round((1 - light![(y + area.y0) * W + x + area.x0]) * NIGHT_ALPHA * 255);
      }
    }
    ctx.putImageData(img, area.x0, area.y0);
    this.nightTex.source.update();
  }

  /**
   * 壁・扉のひび割れ（耐久75%以下で細いひび、50%以下で増え、25%以下で大きく割れて欠ける）。
   * 形はマスの座標のハッシュで決める（乱数は使わない）
   */
  private drawCracks(g: Graphics, x: number, y: number, f: number): void {
    const stage = f <= 0.25 ? 3 : f <= 0.5 ? 2 : f <= 0.75 ? 1 : 0;
    if (!stage) return;
    const px = x * TILE, py = y * TILE;
    const n = (k: number) => tileNoise(x * 7 + k * 131, y * 11 + k * 59);
    const color = 0x1e1610;
    // ひび1本: ふちの1点から内側へ折れ線で伸び、途中で枝分かれする
    const crack = (k: number, len: number, width: number) => {
      const side = Math.floor(n(k) * 4);
      const t = 0.2 + n(k + 1) * 0.6;
      let cx = px + (side === 0 ? t : side === 1 ? 1 : side === 2 ? 1 - t : 0) * TILE;
      let cy = py + (side === 0 ? 0 : side === 1 ? t : side === 2 ? 1 : 1 - t) * TILE;
      // 中心へ向かう向き（少しぶれる）
      let ang = Math.atan2(py + TILE / 2 - cy, px + TILE / 2 - cx) + (n(k + 2) - 0.5) * 1.2;
      const pts: [number, number][] = [[cx, cy]];
      const segs = 3 + stage;
      const step = (len * TILE) / segs;
      for (let s = 0; s < segs; s++) {
        ang += (n(k + 3 + s) - 0.5) * 1.3;
        cx = Math.max(px + 1, Math.min(px + TILE - 1, cx + Math.cos(ang) * step));
        cy = Math.max(py + 1, Math.min(py + TILE - 1, cy + Math.sin(ang) * step));
        pts.push([cx, cy]);
      }
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [qx, qy] of pts.slice(1)) g.lineTo(qx, qy);
      g.stroke({ width, color, alpha: 0.8, cap: 'round', join: 'round' });
      if (stage >= 2) {
        const [bx, by] = pts[2];
        const ba = ang + (n(k + 9) < 0.5 ? 1 : -1) * (0.7 + n(k + 10) * 0.5);
        g.moveTo(bx, by).lineTo(bx + Math.cos(ba) * step * 1.2, by + Math.sin(ba) * step * 1.2);
        g.stroke({ width: width * 0.7, color, alpha: 0.75, cap: 'round' });
      }
    };
    crack(1, 0.55, 1.1);
    if (stage >= 2) crack(20, 0.65, 1.3);
    if (stage >= 3) {
      crack(40, 0.8, 1.7);
      // 角が欠ける
      const c = Math.floor(n(60) * 4);
      const sx = c & 1 ? px + TILE : px, sy = c & 2 ? py + TILE : py;
      const dx = c & 1 ? -1 : 1, dy = c & 2 ? -1 : 1;
      const a = 6 + n(61) * 4, b = 5 + n(62) * 4;
      g.moveTo(sx, sy).lineTo(sx + dx * a, sy).lineTo(sx + dx * a * 0.55, sy + dy * b * 0.5).lineTo(sx, sy + dy * b).closePath();
      g.fill({ color: 0x14100c, alpha: 0.55 });
    }
  }

  /** 耐久度のバー（マスの上の方。減るほど赤く） */
  private drawDurability(g: Graphics, x: number, y: number, f: number): void {
    const px = x * TILE + 3, py = y * TILE + 2, wd = TILE - 6;
    g.rect(px - 0.5, py - 0.5, wd + 1, 4).fill({ color: 0x1a1410, alpha: 0.75 });
    g.rect(px, py, wd * Math.max(0, f), 3).fill(f > 0.6 ? 0x8fd060 : f > 0.3 ? 0xf0c040 : 0xe0503c);
  }

  /** ゾーンの外周を線で描く */
  private zoneEdges(g: Graphics, z: Zone, color: number, width: number, alpha: number): void {
    const w = this.game.world;
    for (const i of z.tiles) {
      const [x, y] = w.xy(i);
      const px = x * TILE, py = y * TILE;
      const other = (nx: number, ny: number) => !w.inBounds(nx, ny) || w.zoneGrid[w.idx(nx, ny)] !== z.id;
      if (other(x, y - 1)) g.moveTo(px, py).lineTo(px + TILE, py);
      if (other(x, y + 1)) g.moveTo(px, py + TILE).lineTo(px + TILE, py + TILE);
      if (other(x - 1, y)) g.moveTo(px, py).lineTo(px, py + TILE);
      if (other(x + 1, y)) g.moveTo(px + TILE, py).lineTo(px + TILE, py + TILE);
    }
    g.stroke({ width, color, alpha });
  }

  /** 物や畑がある場所の装飾は隠す（ときどきだけ確認） */
  private updateDecorVisibility(): void {
    const now = performance.now();
    if (now < this.decorCheckAt) return;
    this.decorCheckAt = now + 400;
    const w = this.game.world;
    for (const [i, d] of this.decorAt) d.visible = !w.mainGrid[i] && !w.floorGrid[i] && !w.rugGrid[i] && !w.conduitGrid[i] && !w.cropAt(i);
  }

  /** キャラの絵（タイルより少し大きく、足元がタイル中央より少し下） */
  private charPic(key: string): Sprite {
    const pic = sprite(T(key), TILE * 1.15);
    pic.anchor.set(0.5, 0.6);
    return pic;
  }

  private label(text: string, color: number): Text {
    const t = new Text({ text, style: { fontSize: 10, fill: color, stroke: { color: 0x000000, width: 3 }, fontWeight: 'bold' }, resolution: 3 });
    t.anchor.set(0.5, 0);
    t.y = TILE * 0.42;
    return t;
  }

  private emoteText(color: number): Text {
    const t = new Text({ text: '', style: { fontSize: 12, fill: color, fontWeight: 'bold', stroke: { color: 0xffffff, width: 4 } }, resolution: 3 });
    t.anchor.set(0.5, 1);
    t.y = -TILE * 0.62;
    return t;
  }

  private colonistArt(c: Colonist): PawnArt {
    return { look: c.look, species: c.species, wear: colonistWear(c) };
  }

  /** 敵・行商人の見た目（IDから毎回同じ） */
  private strangerLook(id: number, species: string): PawnLook {
    const seed = this.game.world.seed;
    return rollLook(seed, id, species, genderFromSeed(seed, id));
  }

  private makeSprite(c: Colonist): ColonistSprite {
    const root = new Container();
    const body = new Container();
    const pawn = newPawnPic(this.colonistArt(c));
    body.addChild(pawn.pic);
    const label = this.label(c.name, 0xffffff);
    label.style.fontSize = 11;
    const carry = new Graphics();
    const emote = this.emoteText(0x3a2a20);
    const hp = new Graphics();
    const flag = new Text({ text: '⚑', style: { fontSize: 12, fill: 0xff5a4a, stroke: { color: 0xffffff, width: 3 } }, resolution: 3 });
    flag.anchor.set(0.5, 1);
    flag.position.set(TILE * 0.4, -TILE * 0.2);
    emote.y = PAWN_TOP - 2;
    root.addChild(body, carry, label, hp, flag, emote);
    this.units.addChild(root);
    return { root, body, pawn, carry, emote, hp, flag, dir: '0', label };
  }

  private makeEnemySprite(e: Enemy): EnemySprite {
    const root = new Container();
    const body = new Container();
    let pawn: PawnPic | undefined;
    let pic: Sprite;
    const key = `m:${e.def}`;
    if (ENEMY_BY_KEY[e.def].humanoid) {
      const sp = e.species ?? 'inu';
      pawn = newPawnPic({ look: this.strangerLook(e.id, sp), species: sp, wear: FOE_WEAR[e.def] ?? FOE_WEAR.bandit });
      pic = pawn.pic;
    } else {
      pic = this.charPic(key);
      if (e.def === 'ogre') pic.scale.set(pic.scale.x * 1.35, pic.scale.y * 1.35); // 大鬼はひとまわり大きく
    }
    body.addChild(pic);
    const tag = this.label(e.name, 0xffb0a0);
    const emote = this.emoteText(0xd0302a);
    if (pawn) emote.y = PAWN_TOP - 2;
    const hp = new Graphics();
    const carry = new Graphics();
    root.addChild(body, carry, tag, hp, emote);
    this.units.addChild(root);
    return { root, body, pic, key, pawn, emote, hp, tag, dir: '0', carry, label: tag };
  }

  private makeVisitorSprite(v: Visitor): EnemySprite {
    const root = new Container();
    const body = new Container();
    const pawn = newPawnPic({ look: this.strangerLook(v.id, v.species), species: v.species }, { pack: '#9a6a3a' });
    body.addChild(pawn.pic);
    const tag = this.label(`🛒${v.name}`, 0xbfe6ff);
    const emote = this.emoteText(0x2a5a8a);
    emote.y = PAWN_TOP - 2;
    const hp = new Graphics();
    root.addChild(body, tag, hp, emote);
    this.units.addChild(root);
    return { root, body, pic: pawn.pic, key: '', pawn, emote, hp, tag, dir: '0', label: tag };
  }

  private drawHp(g: Graphics, hp: number, max: number, color: number, y = -TILE * 0.62): void {
    g.clear();
    if (hp >= max) return;
    const w = TILE * 0.8;
    g.rect(-w / 2, y, w, 4).fill(0x2a2018);
    g.rect(-w / 2, y, (w * Math.max(0, hp)) / max, 4).fill(color);
  }

  private animalSprite(a: Animal) {
    let s = this.animalSprites.get(a.id);
    if (!s || s.tame !== a.tame || s.hunt !== !!(a.huntWanted || a.finishWanted)) {
      s?.root.destroy({ children: true });
      const d = ANIMAL_BY_KEY[a.def];
      const root = new Container();
      const body = new Container();
      const ud = a.summon?.undead;
      let pawn: PawnPic | undefined;
      if (ud?.look && a.def === 'undead') {
        // 人のアンデッド: 元の見た目を青白く（ぼろの服）
        pawn = newPawnPic({ look: ud.look, species: ud.species ?? 'inu' });
        setPawnPose(pawn, '0');
        pawn.pic.tint = ud.stage === 'rotten' ? 0x9ab888 : 0xb8d0b0;
        body.addChild(pawn.pic);
      } else {
        const pic = sprite(T(`a:${a.def}`), TILE * d.size * 3.2);
        pic.anchor.set(0.5, 0.62);
        // 動物のアンデッドはくすんだ緑、白骨は灰色がかった色
        if (ud && a.def !== 'skeleton') pic.tint = ud.stage === 'bones' ? 0xb8b0a0 : 0x9ab88a;
        body.addChild(pic);
      }
      if (a.tame && !a.summon) body.addChild(new Text({ text: '♥', style: { fontSize: 9, fill: 0xff6a9a, stroke: { color: 0xffffff, width: 2 } }, resolution: 3, x: -TILE * 0.35, y: -TILE * 0.5 }));
      // 狩猟・トドメ指定の印（赤い照準）
      if (a.huntWanted || a.finishWanted) {
        const mk = new Graphics().circle(0, 0, 5).stroke({ width: 1.6, color: 0xe0402a }).moveTo(-7, 0).lineTo(7, 0).moveTo(0, -7).lineTo(0, 7).stroke({ width: 1.2, color: 0xe0402a });
        mk.position.set(TILE * 0.3, -TILE * 0.45);
        root.addChild(mk);
      }
      const label = new Text({
        text: ud ? `💀${a.name}` : a.summon ? `✦${a.name}` : a.tame ? a.name : d.name,
        style: { fontSize: 10, fill: ud ? 0xc8e0b8 : a.summon ? 0xe0d0ff : a.tame ? 0xffe0ee : 0xffffff, stroke: { color: 0x000000, width: 3 } },
        resolution: 3,
      });
      label.anchor.set(0.5, 0);
      label.y = pawn ? TILE * 0.42 : TILE * d.size * 1.3 + 2;
      label.alpha = 0.9;
      // 眠っている印
      const zzz = this.emoteText(0x2a4a8a);
      zzz.y = pawn ? PAWN_TOP - 2 : -TILE * (d.size * 1.4 + 0.15);
      root.addChild(body, label, zzz);
      this.units.addChildAt(root, 0);
      s = { root, body, label, tame: a.tame, hunt: !!(a.huntWanted || a.finishWanted), pawn, zzz };
      this.animalSprites.set(a.id, s);
    }
    return s;
  }

  /** 枕のマスで寝ているベッド（寝ているベッドの ID から） */
  private bedUnder(p: { x: number; y: number; moveProgress: number }, bedId: number): Thing | undefined {
    const th = bedId ? this.game.world.things.get(bedId) : undefined;
    if (!th || th.def !== 'bed' || th.bp || p.moveProgress < 1) return undefined;
    const [hx, hy] = bedHead(th);
    return hx === p.x && hy === p.y ? th : undefined;
  }

  private colonistPos(c: Colonist | Animal | Enemy | Visitor): [number, number] {
    const p = c.moveProgress;
    return [(c.fromX + (c.x - c.fromX) * p + 0.5) * TILE, (c.fromY + (c.y - c.fromY) * p + 0.5) * TILE];
  }

  private handleTap(sx: number, sy: number): void {
    const game = this.game;
    const [tx, ty] = this.tileAt(sx, sy);
    if (game.tool) {
      if (game.tool.kind === 'build') game.previewAt(tx, ty);
      else game.applyTool([[tx, ty]]);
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
    // 魔法の狙い: 相手（敵）か場所をタップ
    const aim = game.spellAim;
    if (aim) {
      game.spellAim = null;
      const c = world.colonists.find((x) => x.id === aim.casterId && x.drafted && !x.downed);
      const d = SPELL_BY_KEY[aim.key];
      if (c && d) {
        if (d.target === 'warp') {
          // ワープ: 1回目のタップで送る範囲、2回目で送り先
          if (!world.inBounds(tx, ty)) game.pushNotice('⚠ マップの外へは送れません');
          else if (!aim.from) game.spellAim = { ...aim, from: { x: tx, y: ty } };
          else c.order = { kind: 'cast', key: aim.key, x: aim.from.x, y: aim.from.y, x2: tx, y2: ty };
        } else if (d.target === 'pawn') {
          if (bestE && bestE.state === 'raid') c.order = { kind: 'cast', key: aim.key, id: bestE.id, x: bestE.x, y: bestE.y };
          else game.pushNotice('⚠ 敵をタップしてください');
        } else if (d.target === 'ally') {
          // 回復・補助: 住人・敵・動物のだれでも（いちばん近い者）
          let best: { id: number; x: number; y: number } | undefined, bd = hitR;
          for (const u of [...world.colonists, ...world.enemies, ...world.animals]) {
            if ((u as { gone?: boolean }).gone) continue;
            const [ux, uy] = this.colonistPos(u);
            const dd = Math.hypot(ux - wx, uy - wy);
            if (dd < bd) (bd = dd), (best = u);
          }
          if (best) c.order = { kind: 'cast', key: aim.key, id: best.id, x: best.x, y: best.y };
          else game.pushNotice('⚠ かける相手をタップしてください');
        } else if (world.inBounds(tx, ty)) c.order = { kind: 'cast', key: aim.key, x: tx, y: ty };
        if (c.order?.kind === 'cast') c.path = [];
      }
      game.changed.emit();
      return;
    }
    const sel = game.selection;
    // アンデッドを選んでいるとき（常に命令モード）: 敵・怒っている動物をタップ=攻撃、地面タップ=そこで待機
    const und = sel?.kind === 'animal' ? world.animals.find((a) => a.id === sel.id && !a.gone && a.summon?.undead) : undefined;
    if (und) {
      let foe: { id: number } | undefined = bestE && bestE.state === 'raid' ? bestE : undefined;
      if (!foe) {
        let pd = hitR;
        for (const a of world.animals) {
          if (a.tame || a.downed || a.gone) continue;
          const [ax, ay] = this.colonistPos(a);
          const d = Math.hypot(ax - wx, ay - wy);
          if (d < pd) (foe = a), (pd = d);
        }
      }
      if (foe) {
        orderUndeadAttack(und, foe.id);
        game.changed.emit();
        return;
      }
      const onPawn = [...world.colonists, ...world.animals].some((u) => u !== und && !(u as Animal).gone && Math.hypot(this.colonistPos(u)[0] - wx, this.colonistPos(u)[1] - wy) < hitR);
      if (!onPawn && world.inBounds(tx, ty) && world.walkable(world.idx(tx, ty))) {
        orderUndeadHold(world, und, tx, ty);
        this.moveMark = { x: tx, y: ty, until: performance.now() + 600 };
        game.changed.emit();
        return;
      }
    }
    // 命令モードの住人を選んでいるとき: 敵・動物タップ=攻撃、地面タップ=移動
    const drafted = sel?.kind === 'colonist' ? world.colonists.find((c) => c.id === sel.id && c.drafted) : undefined;
    if (drafted) {
      let prey: Animal | undefined, pd = hitR;
      if (!bestE) {
        for (const a of world.animals) {
          if (a.tame || a.downed) continue;
          const [ax, ay] = this.colonistPos(a);
          const d = Math.hypot(ax - wx, ay - wy);
          if (d < pd) (prey = a), (pd = d);
        }
      }
      const target = bestE && bestE.state === 'raid' ? bestE : prey;
      if (target) {
        drafted.order = { kind: 'attack', id: target.id };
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
      const id = this.game.followId;
      const f = world.colonists.find((c) => c.id === id) ?? world.animals.find((a) => a.id === id && !a.gone);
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
      this.terrainChanged();
    }
    this.updateTerrain();
    // 材質の絵ができたら描き直す
    if (world.version !== this.drawnVersion || lazyTexVersion() !== this.drawnLazy) {
      this.drawnVersion = world.version;
      this.drawnLazy = lazyTexVersion();
      this.drawObjects();
    }
    this.drawHome();
    this.drawRoof();
    this.drawAether();
    this.updateDoors();

    const now = performance.now() / 1000;
    for (const c of world.colonists) {
      let s = this.sprites.get(c.id);
      if (!s) this.sprites.set(c.id, (s = this.makeSprite(c)));
      const [px, py] = this.colonistPos(c);
      s.root.position.set(px, py);
      if (!c.asleep && !c.downed) face(s, c);
      // 椅子に座っているときは椅子の向きを向く
      const seat = c.job && (c.job.kind === 'eat' || c.job.kind === 'relax') && c.job.targetId ? world.things.get(c.job.targetId) : undefined;
      // 作業台の立ち位置にいるときは作業台の方を向く
      const bench = c.job && (c.job.kind === 'cook' || c.job.kind === 'research') && c.job.stage > 0 ? world.things.get(c.job.targetId ?? 0) : undefined;
      if (bench && world.workSpotOf(bench) === world.idx(c.x, c.y) && c.moveProgress >= 1) {
        const r = ((bench.rot ?? 0) + 2) % 4;
        s.dir = r === 0 ? '0' : r === 2 ? 'b' : 's';
        if (r === 1 || r === 3) s.body.scale.x = r === 1 ? -1 : 1;
      } else if (seat && THING_BY_KEY[seat.def].seat && seat.x === c.x && seat.y === c.y && c.moveProgress >= 1) {
        const r = seat.rot ?? 0;
        s.dir = r === 0 ? '0' : r === 2 ? 'b' : 's';
        if (r === 1 || r === 3) s.body.scale.x = r === 1 ? -1 : 1;
      }
      // 温泉につかっているときは服を脱いだ姿
      const bath = !!seat && seat.def === 'hotspring' && c.job!.stage > 0 && c.moveProgress >= 1 && !c.asleep && !c.downed;
      if (bath) s.body.scale.x = 1;
      const sig = apparelSig(c);
      if (s.pawn.ref !== c.look || s.pawn.sig !== sig) {
        const art = this.colonistArt(c);
        Object.assign(s.pawn, { art, ref: c.look, sig, base: artKey(art, s.pawn.extra) });
      }
      const lieBed = lyingBedId(c);
      const bed = this.bedUnder(c, lieBed);
      const lying = c.asleep || c.downed || (!!lieBed && c.moveProgress >= 1);
      setPawnPose(s.pawn, bath ? 'bath' : lying ? 'sleep' : s.dir, !!bed);
      s.body.rotation = lying ? Math.PI / 2 : 0;
      s.body.alpha = c.asleep ? 0.8 : c.downed ? 0.6 : 1;
      tuckIn(s.body, bed);
      // 逃走して隠れている間は縮こまる（足もとを基準に縦に縮めて、小さく震える）
      const cower = c.job?.kind === 'flee' && c.job.stage === 1 && !c.path.length && !lying;
      s.body.scale.y = cower ? COWER_SCALE : 1;
      s.body.y = cower ? FOOT_DY * (1 - COWER_SCALE) : 0;
      s.body.x = cower ? Math.sin(now / 45) * 0.6 : 0;
      s.flag.visible = c.drafted;
      syncJobMarks(s, c.magic);
      syncAura(s, (boostOn(c.magic) || !!c.magic?.spells.overdrive?.on) && !c.asleep && !c.downed, now, s.body); // 身体強化・超強化
      syncLeafAura(s, dryadOn(c.magic) && !c.downed, now, s.body);
      { const o = !c.downed && !c.asleep ? orderOn(c.magic) : undefined; syncOrderAura(s, o, o ? orderEffect(profOf(c.magic, o)).radius : 0, TILE, now, s.body); } // 指揮官のオーダー
      this.drawHp(s.hp, c.needs.hp, 100, 0x5bd36a, PAWN_TOP - 6);
      const em = c.emote?.text ?? '';
      if (s.emote.text !== em) s.emote.text = em;
      s.carry.clear();
      if (c.carry && !bath) s.carry.roundRect(TILE * 0.1, -TILE * 0.32, 9, 9, 2).fill(ITEM_BY_KEY[c.carry.def].color).stroke({ width: 1, color: 0x2a2018 });
    }
    // 亡くなった住人の絵を消す
    if (this.sprites.size > world.colonists.length) {
      const liveC = new Set(world.colonists.map((c) => c.id));
      for (const [id, s] of this.sprites) if (!liveC.has(id)) (s.root.destroy({ children: true }), this.sprites.delete(id));
    }

    const liveE = new Set<number>();
    for (const e of world.enemies) {
      liveE.add(e.id);
      let s = this.enemySprites.get(e.id);
      if (!s) this.enemySprites.set(e.id, (s = this.makeEnemySprite(e)));
      const [px, py] = this.colonistPos(e);
      s.root.position.set(px, py);
      const down = e.state === 'downed' || e.state === 'prisoner';
      const lying = down || !!e.asleep;
      if (!lying) face(s, e);
      const bed = s.pawn && down ? this.bedUnder(e, e.bedId) : undefined;
      if (s.pawn) setPawnPose(s.pawn, lying ? 'sleep' : s.dir, !!bed);
      s.body.rotation = lying ? Math.PI / 2 : 0;
      s.body.alpha = e.state === 'downed' ? 0.6 : e.asleep ? 0.8 : 1;
      tuckIn(s.body, bed);
      const em = e.emote?.text ?? (e.state === 'prisoner' ? '捕虜' : e.captureWanted ? '捕縛指定' : e.finishWanted ? 'トドメ指定' : '');
      if (s.emote.text !== em) s.emote.text = em;
      this.drawHp(s.hp, hpOf(e), maxHpOf(e), 0xe0503a, s.pawn ? PAWN_TOP - 6 : undefined);
      syncJobMarks(s, e.magic);
      syncAura(s, (boostOn(e.magic) || !!e.magic?.spells.overdrive?.on) && !down, now, s.body);
      syncLeafAura(s, dryadOn(e.magic) && !down, now, s.body);
      { const o = !down ? orderOn(e.magic) : undefined; syncOrderAura(s, o, o ? orderEffect(profOf(e.magic, o)).radius : 0, TILE, now, s.body); }
      const loot = e.inv?.find((it) => it.stolen);
      const ck = loot?.def ?? '';
      if (s.carry && s.carry.label !== ck) {
        s.carry.label = ck;
        s.carry.clear();
        if (loot) s.carry.roundRect(TILE * 0.1, -TILE * 0.32, 9, 9, 2).fill(ITEM_BY_KEY[loot.def].color).stroke({ width: 1, color: 0x2a2018 });
      }
    }
    for (const [id, s] of this.enemySprites) if (!liveE.has(id)) (s.root.destroy({ children: true }), this.enemySprites.delete(id));

    const liveV = new Set<number>();
    for (const v of world.visitors) {
      liveV.add(v.id);
      let s = this.visitorSprites.get(v.id);
      if (!s) this.visitorSprites.set(v.id, (s = this.makeVisitorSprite(v)));
      const [px, py] = this.colonistPos(v);
      s.root.position.set(px, py);
      if (!v.asleep) face(s, v);
      setPawnPose(s.pawn!, v.asleep ? 'sleep' : s.dir);
      s.body.rotation = v.asleep ? Math.PI / 2 : 0;
      s.body.alpha = v.asleep ? 0.8 : 1;
      syncJobMarks(s, v.magic);
      const em = v.emote?.text ?? '';
      if (s.emote.text !== em) s.emote.text = em;
    }
    for (const [id, s] of this.visitorSprites) if (!liveV.has(id)) (s.root.destroy({ children: true }), this.visitorSprites.delete(id));

    // 攻撃エフェクト
    const fx = this.fx.clear();
    // 作業の進捗ゲージ（作業しているマスの下端。住人と召喚獣）
    if (this.cam.scale > MARKER_FULL) {
      const gauge = (g: ReturnType<typeof workGauge>) => {
        if (!g) return;
        const px = g.x * TILE + 3, py = g.y * TILE + TILE - 6, wd = TILE - 6;
        fx.rect(px - 1, py - 1, wd + 2, 5).fill({ color: 0x1a1410, alpha: 0.75 });
        fx.rect(px, py, wd * g.f, 3).fill(0x7ad0ff);
      };
      for (const c of world.colonists) if (!c.downed && !c.drafted) gauge(workGauge(world, c.x, c.y, c.job));
      for (const a of world.animals) if (a.summon?.job && !a.gone) gauge(workGauge(world, a.x, a.y, a.summon.job));
    }
    // 照準: 狙っている相手へ細い線（近接は印だけ）。輪は撃つ直前ほど小さく
    if (this.cam.scale > MARKER_FULL) {
      const aimMark = (u: { x: number; y: number; aim?: Aim }, color: number) => {
        if (!aiming(world, u)) return;
        const a = u.aim!;
        const x1 = (u.x + 0.5) * TILE, y1 = (u.y + 0.5) * TILE, x2 = (a.x + 0.5) * TILE, y2 = (a.y + 0.5) * TILE;
        if (Math.hypot(a.x - u.x, a.y - u.y) > 1.5) fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 1, color, alpha: 0.45 });
        const r = 3 + Math.min(5, Math.max(0, a.until - world.tick) / 8);
        fx.circle(x2, y2, r).stroke({ width: 1.2, color, alpha: 0.8 });
      };
      for (const c of world.colonists) if (!c.downed) aimMark(c, 0x8ad8ff);
      for (const e of world.enemies) aimMark(e, 0xff6a50);
      for (const a of world.animals) if (!a.gone && !a.downed) aimMark(a, a.tame ? 0x8ad8ff : 0xffb050);
    }
    for (const f of world.effects) {
      const x1 = (f.x1 + 0.5) * TILE, y1 = (f.y1 + 0.5) * TILE, x2 = (f.x2 + 0.5) * TILE, y2 = (f.y2 + 0.5) * TILE;
      if (f.kind === 'spell') {
        // 魔法: 広がる光の輪（r = 範囲のマス数）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const rad = ((f.r ?? 1) + 0.5) * TILE * (1.1 - left * 0.6);
        fx.circle(x1, y1, rad).fill({ color: 0xd8c0ff, alpha: 0.18 * left + 0.04 }).circle(x1, y1, rad).stroke({ width: 2.5, color: 0xb48cff, alpha: 0.4 + 0.5 * left });
      } else if (f.kind === 'foxfire') {
        // 狐火: 青白い炎の範囲（r=0 は狐火灯をともす小さな炎）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const half = ((f.r ?? 1) + 0.5) * TILE * (1.05 - left * 0.15);
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.4).fill({ color: 0x3a8aff, alpha: 0.3 * left + 0.05 }).stroke({ width: 2.5, color: 0xa8e0ff, alpha: 0.85 * left + 0.1 });
        const n = Math.min(12, 2 + (f.r ?? 0) * 3);
        for (let k = 0; k < n; k++) {
          const a = k * 2.399 + f.x1 * 1.7 + f.y1, rr = half * 0.8 * Math.sqrt((k + 0.5) / n);
          const cx = x1 + Math.cos(a) * rr, cy = y1 + Math.sin(a) * rr - (1 - left) * TILE * 0.4;
          fx.circle(cx, cy, TILE * 0.16 * (0.5 + left)).fill({ color: 0x7ac8ff, alpha: 0.8 * left + 0.1 }).circle(cx, cy, TILE * 0.07 * (0.5 + left)).fill({ color: 0xeaf8ff, alpha: 0.9 * left });
        }
      } else if (f.kind === 'pounce') {
        // 飛びかかり: 低い弧と、相手のそばの爪あと
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 20));
        const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.25;
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: TILE * 0.3, color: 0xc89a6a, alpha: 0.4 * left });
        for (let k = -1; k <= 1; k++) fx.moveTo(x2 + k * TILE * 0.18 - TILE * 0.15, y2 - TILE * 0.35).lineTo(x2 + k * TILE * 0.18 + TILE * 0.15, y2 + TILE * 0.05).stroke({ width: 2.5, color: 0xffffff, alpha: left });
      } else if (f.kind === 'howl') {
        // 遠吠え・狼化: 広がる橙色の音の輪
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 60));
        const R = ((f.r ?? 1) + 0.5) * TILE;
        for (let k = 0; k < 3; k++) {
          const ph = Math.min(1, (1 - left) * 1.6 - k * 0.25);
          if (ph > 0) fx.circle(x1, y1, R * ph).stroke({ width: 3, color: 0xffb060, alpha: 0.8 * (1 - ph) });
        }
      } else if (f.kind === 'demon') {
        // 魔弾・刻印・魔王の威光: 黒紫の光の線（r があれば広がる輪）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        if (f.r) {
          const R = (f.r + 0.5) * TILE * (1.2 - left * 0.7);
          fx.circle(x1, y1, R).fill({ color: 0x3a1050, alpha: 0.25 * left }).stroke({ width: 3, color: 0xc070ff, alpha: 0.85 * left + 0.1 });
          for (let k = 0; k < 6; k++) {
            const a = k * 1.047 + (1 - left) * 3;
            fx.moveTo(x1 + Math.cos(a) * R * 0.4, y1 + Math.sin(a) * R * 0.4).lineTo(x1 + Math.cos(a) * R, y1 + Math.sin(a) * R).stroke({ width: 1.5, color: 0xe0b0ff, alpha: left });
          }
        } else {
          fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 5, color: 0x3a1050, alpha: 0.6 * left }).moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2, color: 0xd090ff, alpha: left });
          fx.circle(x2, y2, TILE * 0.3 * (1.3 - left)).fill({ color: 0x8a3ad0, alpha: 0.6 * left });
        }
      } else if (f.kind === 'demonfire') {
        // 魔炎: 黒紫の炎の範囲
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 45));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.4).fill({ color: 0x2a0838, alpha: 0.35 * left + 0.05 }).stroke({ width: 2.5, color: 0xa040e0, alpha: 0.8 * left + 0.1 });
        const n = 4 + (f.r ?? 1) * 4;
        for (let k = 0; k < n; k++) {
          const a = k * 2.399 + f.x1, rr = half * 0.8 * Math.sqrt((k + 0.5) / n);
          const cx = x1 + Math.cos(a) * rr, cy = y1 + Math.sin(a) * rr, h = TILE * (0.35 + 0.15 * Math.sin(world.tick * 0.3 + k)) * (0.4 + left);
          fx.poly([cx - TILE * 0.14, cy, cx, cy - h, cx + TILE * 0.14, cy]).fill({ color: 0x7a20c0, alpha: 0.85 * left + 0.1 });
          fx.poly([cx - TILE * 0.06, cy, cx, cy - h * 0.55, cx + TILE * 0.06, cy]).fill({ color: 0xf0c0ff, alpha: 0.9 * left });
        }
      } else if (f.kind === 'tide') {
        // 潮の癒し・水域化: 広がる水色の波紋
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const R = ((f.r ?? 1) + 0.5) * TILE;
        for (let k = 0; k < 3; k++) {
          const ph = Math.min(1, (1 - left) * 1.5 - k * 0.2);
          if (ph > 0) fx.ellipse(x1, y1, R * ph, R * ph * 0.7).stroke({ width: 2.5, color: 0x6ad0ff, alpha: 0.85 * (1 - ph) });
        }
      } else if (f.kind === 'whirl') {
        // 渦潮: 回る渦の線
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 60));
        const R = ((f.r ?? 1) + 0.5) * TILE;
        const rot = (1 - left) * 8;
        for (let k = 0; k < 3; k++) {
          const pts: number[] = [];
          for (let s = 0; s <= 20; s++) {
            const a = rot + k * 2.094 + s * 0.3, rr = R * (1 - s / 22);
            pts.push(x1 + Math.cos(a) * rr, y1 + Math.sin(a) * rr * 0.75);
          }
          fx.poly(pts, false).stroke({ width: 3, color: 0x3a9ae0, alpha: 0.8 * left + 0.1 });
        }
        fx.ellipse(x1, y1, R, R * 0.75).fill({ color: 0x2a6ab0, alpha: 0.18 * left });
      } else if (f.kind === 'rain') {
        // 慈雨: 範囲に落ちる雨の筋
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 120));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.4).fill({ color: 0x8ab8e0, alpha: 0.15 * left });
        const n = 6 + (f.r ?? 1) * 4;
        for (let k = 0; k < n; k++) {
          const ph = (world.tick * 0.05 + k * 0.37) % 1;
          const rx = x1 - half + ((k * 0.618) % 1) * half * 2, ry = y1 - half + ph * half * 2;
          fx.moveTo(rx, ry - TILE * 0.3).lineTo(rx - TILE * 0.06, ry).stroke({ width: 1.5, color: 0xd0e8ff, alpha: 0.8 * left });
        }
      } else if (f.kind === 'wave') {
        // 大海嘯: 自分から押し寄せる白波の帯
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 60));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        const ang = Math.atan2(y2 - y1, x2 - x1), ph = 1 - left;
        const cx = x2 + Math.cos(ang) * half * (ph - 0.5) * 1.6, cy = y2 + Math.sin(ang) * half * (ph - 0.5) * 1.6;
        const px = -Math.sin(ang), py = Math.cos(ang);
        const pts: number[] = [];
        for (let s = -6; s <= 6; s++) pts.push(cx + px * half * s / 6 + Math.cos(ang) * Math.sin(s + ph * 9) * TILE * 0.2, cy + py * half * s / 6 + Math.sin(ang) * Math.sin(s + ph * 9) * TILE * 0.2);
        fx.poly(pts, false).stroke({ width: TILE * 0.7, color: 0x2a7ac0, alpha: 0.55 * left + 0.1 });
        fx.poly(pts, false).stroke({ width: TILE * 0.22, color: 0xf0f8ff, alpha: 0.9 * left });
        fx.roundRect(x2 - half, y2 - half, half * 2, half * 2, TILE * 0.4).fill({ color: 0x4a9ae0, alpha: 0.12 * left });
      } else if (f.kind === 'flight') {
        // 飛翔・天墜の移動: 高い弧の赤い翼の軌跡
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.6 - TILE;
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: TILE * 0.35, color: 0xc84a2a, alpha: 0.3 * left });
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: 2, color: 0xffd0a0, alpha: 0.9 * left });
        for (const s of [-1, 1]) fx.poly([mx, my, mx + s * TILE * 0.6, my - TILE * 0.35, mx + s * TILE * 0.45, my + TILE * 0.05]).fill({ color: 0xc84a2a, alpha: 0.7 * left });
        fx.ellipse(x2, y2 + TILE * 0.3, TILE * 0.6 * (1.3 - left * 0.5), TILE * 0.2).stroke({ width: 2, color: 0xffb070, alpha: left });
      } else if (f.kind === 'flame') {
        // 竜の息吹: 扇形に広がる炎
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const R = ((f.r ?? 5) + 0.3) * TILE * Math.min(1, (1 - left) * 3 + 0.3), ang = Math.atan2(y2 - y1, x2 - x1), half = (35 * Math.PI) / 180;
        const fan = (rr: number) => {
          const pts = [x1, y1];
          for (let k = 0; k <= 8; k++) { const a = ang - half + (k / 8) * half * 2; pts.push(x1 + Math.cos(a) * rr, y1 + Math.sin(a) * rr); }
          return pts;
        };
        fx.poly(fan(R)).fill({ color: 0xe0401a, alpha: 0.45 * left });
        fx.poly(fan(R * 0.7)).fill({ color: 0xff8a2a, alpha: 0.6 * left });
        fx.poly(fan(R * 0.4)).fill({ color: 0xffe070, alpha: 0.7 * left });
      } else if (f.kind === 'tail') {
        // テイルアタック: まわりをなぎ払う弧
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        const R = (f.r ?? 1.5) * TILE, a0 = (1 - left) * Math.PI * 2;
        fx.moveTo(x1 + Math.cos(a0) * R, y1 + Math.sin(a0) * R * 0.7).arc(x1, y1, R, a0, a0 + Math.PI * 1.2).stroke({ width: TILE * 0.3, color: 0xc84a2a, alpha: 0.5 * left });
        fx.circle(x1, y1, R).stroke({ width: 2, color: 0xffd0a0, alpha: 0.6 * left });
      } else if (f.kind === 'skyfall') {
        // 天墜: 落ちた所から広がる衝撃の輪と土けむり
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 90));
        const half = ((f.r ?? 2) + 0.5) * TILE, ph = 1 - left;
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.4).fill({ color: 0x6a3a1a, alpha: 0.35 * left });
        for (let k = 0; k < 3; k++) {
          const q = Math.min(1, ph * 1.6 - k * 0.2);
          if (q > 0) fx.circle(x1, y1, half * 1.2 * q).stroke({ width: 4 - k, color: k ? 0xffd0a0 : 0xff6a2a, alpha: 0.9 * (1 - q) });
        }
        for (let k = 0; k < 10; k++) {
          const a = k * 0.628 + f.x1, rr = half * (0.3 + 0.7 * ph);
          fx.circle(x1 + Math.cos(a) * rr, y1 + Math.sin(a) * rr - ph * TILE * 0.5, TILE * (0.18 + 0.1 * (k % 3)) * (0.5 + ph)).fill({ color: 0x9a7a5a, alpha: 0.6 * left });
        }
      } else if (f.kind === 'hop') {
        // 跳躍: 跳んだ弧の銀色の軌跡
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.5 - TILE * 0.5;
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: TILE * 0.25, color: 0xd8d8ff, alpha: 0.35 * left });
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: 2, color: 0xffffff, alpha: 0.85 * left });
        fx.ellipse(x2, y2 + TILE * 0.3, TILE * 0.5 * (1.2 - left * 0.5), TILE * 0.18).stroke({ width: 2, color: 0xd8d8ff, alpha: left });
      } else if (f.kind === 'moonarrow') {
        // 月影の矢: 銀色の細い光の線と、先の三日月
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 6, color: 0xb8b8ff, alpha: 0.35 * left }).moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2, color: 0xf4f4ff, alpha: 0.95 * left });
        fx.circle(x2, y2, TILE * 0.3).fill({ color: 0xf0f0ff, alpha: 0.8 * left }).circle(x2 + TILE * 0.12, y2 - TILE * 0.08, TILE * 0.25).fill({ color: 0x20203a, alpha: 0.7 * left });
      } else if (f.kind === 'moon') {
        // 望月: 大きな満月の光
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 90));
        const rad = ((f.r ?? 1) + 0.5) * TILE * (1.3 - left * 0.5);
        fx.circle(x1, y1, rad).fill({ color: 0xfff6c8, alpha: 0.25 * left }).stroke({ width: 3, color: 0xfff0a0, alpha: 0.8 * left });
      } else if (f.kind === 'bewitch') {
        // 化かし: 舞う木の葉と紫のもや
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.5).fill({ color: 0xb080e0, alpha: 0.18 * left + 0.03 }).stroke({ width: 2, color: 0xd8b0ff, alpha: 0.7 * left + 0.1 });
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + (1 - left) * 4, rr = half * (0.3 + 0.6 * ((k * 0.37) % 1));
          fx.ellipse(x1 + Math.cos(a) * rr, y1 + Math.sin(a) * rr, TILE * 0.14, TILE * 0.07).fill({ color: k % 2 ? 0x8ad06a : 0xe0a040, alpha: 0.85 * left + 0.1 });
        }
      } else if (f.kind === 'fire' || f.kind === 'frost') {
        // 範囲の炎・冷気: 四角い範囲がふくらんで消える
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const half = ((f.r ?? 1) + 0.5) * TILE * (1.05 - left * 0.15);
        const [fill, edge] = f.kind === 'fire' ? [0xff7a2a, 0xffd060] : [0xa8e0ff, 0xffffff];
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.3).fill({ color: fill, alpha: 0.32 * left + 0.05 }).stroke({ width: 2.5, color: edge, alpha: 0.85 * left + 0.1 });
      } else if (f.kind === 'bolt') {
        // 雷: ジグザグの線（毎フレーム揺らぐ）
        const n = 6, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        fx.moveTo(x1, y1);
        for (let k = 1; k < n; k++) {
          const j = (Math.random() - 0.5) * TILE * 0.7;
          fx.lineTo(x1 + (dx * k) / n + nx * j, y1 + (dy * k) / n + ny * j);
        }
        fx.lineTo(x2, y2).stroke({ width: 3, color: 0xfff6a0, alpha: 0.95 });
        fx.circle(x2, y2, TILE * 0.35).fill({ color: 0xfff6c0, alpha: 0.45 });
      } else if (f.kind === 'beam') {
        // 光の槍: 虹色の太い線
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 36));
        const cols = [0xff6a8a, 0xffc860, 0x9af07a, 0x7ac8ff, 0xc08aff];
        cols.forEach((col, k) => fx.moveTo(x1, y1 + (k - 2) * 2.2).lineTo(x2, y2 + (k - 2) * 2.2).stroke({ width: 2.4, color: col, alpha: 0.85 * left + 0.1 }));
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2, color: 0xffffff, alpha: 0.9 * left });
      } else if (f.kind === 'heal') {
        // 回復の光: やわらかい緑の光と、立ちのぼる十字
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const rad = ((f.r ?? 0.6) + 0.5) * TILE * (1.15 - left * 0.4);
        fx.circle(x1, y1, rad).fill({ color: 0x8af0b8, alpha: 0.22 * left + 0.04 }).stroke({ width: 2, color: 0xd0ffe0, alpha: 0.7 * left + 0.1 });
        for (let k = 0; k < 4; k++) {
          const px = x1 + Math.cos(k * 1.7 + f.x1) * rad * 0.6, py = y1 - (1 - left) * TILE * 0.9 - k * 3 + Math.sin(k * 2.3) * rad * 0.3;
          const a = TILE * 0.07;
          fx.rect(px - a, py - a * 3, a * 2, a * 6).rect(px - a * 3, py - a, a * 6, a * 2).fill({ color: 0xeafff0, alpha: 0.85 * left });
        }
      } else if (f.kind === 'earth') {
        // 土けむり: 茶色の煙がふくらんで消える
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        for (let k = 0; k < 4; k++) {
          const a = k * 1.6 + f.x1;
          fx.circle(x1 + Math.cos(a) * TILE * 0.35 * (1.3 - left), y1 + Math.sin(a) * TILE * 0.25 - (1 - left) * TILE * 0.3, TILE * (0.22 + 0.2 * (1 - left))).fill({ color: 0xb89060, alpha: 0.55 * left });
        }
      } else if (f.kind === 'grow') {
        // 芽吹き: 範囲がやわらかい緑に光り、葉が舞い上がる
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.3).fill({ color: 0xa8f070, alpha: 0.25 * left + 0.03 }).stroke({ width: 2, color: 0xe8ffc0, alpha: 0.8 * left });
        for (let k = 0; k < 6; k++) {
          const px = x1 + Math.cos(k * 2.1 + f.y1) * half * 0.7, py = y1 + Math.sin(k * 1.3) * half * 0.6 - (1 - left) * TILE;
          fx.ellipse(px, py, TILE * 0.12, TILE * 0.06).fill({ color: 0x6ad040, alpha: 0.9 * left });
        }
      } else if (f.kind === 'dryad') {
        // 植物の身代わり: 植物から本人へ流れる緑の光
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 20));
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2, color: 0x9af070, alpha: 0.8 * left });
        fx.circle(x1, y1, TILE * 0.3).fill({ color: 0xc8ff90, alpha: 0.4 * left });
      } else if (f.kind === 'blink') {
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        fx.circle(x1, y1, TILE * (0.7 - left * 0.3)).stroke({ width: 2, color: 0xc8e8ff, alpha: left });
        fx.circle(x2, y2, TILE * (0.3 + left * 0.4)).fill({ color: 0xc8e8ff, alpha: 0.35 * left }).stroke({ width: 2, color: 0xffffff, alpha: left });
      } else if (f.kind === 'summon') {
        // 召喚の魔法陣: 紫の二重の輪と星形が光って消える
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const rad = ((f.r ?? 0.5) + 0.4) * TILE;
        fx.circle(x1, y1, rad).fill({ color: 0xb48cff, alpha: 0.2 * left }).stroke({ width: 2, color: 0xe0c8ff, alpha: 0.9 * left });
        fx.circle(x1, y1, rad * 0.72).stroke({ width: 1.2, color: 0xc8a8ff, alpha: 0.8 * left });
        const pts: number[] = [];
        for (let k = 0; k < 5; k++) {
          const ang = -Math.PI / 2 + (k * 4 * Math.PI) / 5 + (1 - left) * 1.2;
          pts.push(x1 + Math.cos(ang) * rad * 0.72, y1 + Math.sin(ang) * rad * 0.72);
        }
        fx.poly(pts, true).stroke({ width: 1.2, color: 0xf0e0ff, alpha: 0.85 * left });
        fx.moveTo(x1, y1).lineTo(x1, y1 - (1 - left) * TILE * 1.6).stroke({ width: 3, color: 0xffffff, alpha: 0.5 * left });
      } else if (f.kind === 'pull') {
        // 引き寄せ: 範囲に渦、そこから使う人へ流れる光
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 36));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.roundRect(x2 - half, y2 - half, half * 2, half * 2, TILE * 0.3).fill({ color: 0x9a7ae8, alpha: 0.2 * left }).stroke({ width: 2, color: 0xd8c8ff, alpha: 0.8 * left });
        for (let k = 0; k < 3; k++) {
          const t = ((1 - left) + k / 3) % 1;
          fx.circle(x2 + (x1 - x2) * t, y2 + (y1 - y2) * t, TILE * 0.14).fill({ color: 0xe8dcff, alpha: 0.9 * left });
        }
      } else if (f.kind === 'breath') {
        // 炎の息: 竜から相手へ広がる炎の帯
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const wEnd = TILE * 1.2;
        fx.poly([x1 + nx * 3, y1 + ny * 3, x2 + nx * wEnd, y2 + ny * wEnd, x2 - nx * wEnd, y2 - ny * wEnd, x1 - nx * 3, y1 - ny * 3], true).fill({ color: 0xff7a2a, alpha: 0.55 * left });
        fx.poly([x1 + nx * 1.5, y1 + ny * 1.5, x2 + nx * wEnd * 0.5, y2 + ny * wEnd * 0.5, x2 - nx * wEnd * 0.5, y2 - ny * wEnd * 0.5, x1 - nx * 1.5, y1 - ny * 1.5], true).fill({ color: 0xffe070, alpha: 0.7 * left });
      } else if (f.kind === 'necro') {
        // 死体が起きる / アンデッドが崩れる: 地面から立ちのぼる紫と緑の闇
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 60));
        const rad = ((f.r ?? 0.5) + 0.4) * TILE;
        fx.ellipse(x1, y1 + TILE * 0.2, rad, rad * 0.45).fill({ color: 0x3a1a4a, alpha: 0.5 * left }).stroke({ width: 2, color: 0x9a6ad8, alpha: 0.9 * left });
        for (let k = 0; k < 5; k++) {
          const ox = (k - 2) * rad * 0.35, rise = (1 - left) * TILE * (1 + (k % 2) * 0.6);
          fx.circle(x1 + ox, y1 - rise, TILE * (0.1 + 0.04 * (k % 3))).fill({ color: k % 2 ? 0x8ad870 : 0xb48cff, alpha: 0.8 * left });
        }
      } else if (f.kind === 'curse') {
        // 呪い: 紫の範囲にクモの巣
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.roundRect(x1 - half, y1 - half, half * 2, half * 2, TILE * 0.3).fill({ color: 0x5a2a7a, alpha: 0.28 * left }).stroke({ width: 2, color: 0xc890ff, alpha: 0.85 * left });
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          fx.moveTo(x1, y1).lineTo(x1 + Math.cos(ang) * half * 0.9, y1 + Math.sin(ang) * half * 0.9);
        }
        fx.stroke({ width: 1, color: 0xe0c8ff, alpha: 0.7 * left });
        fx.circle(x1, y1, half * 0.35).circle(x1, y1, half * 0.7).stroke({ width: 1, color: 0xe0c8ff, alpha: 0.6 * left });
      } else if (f.kind === 'burst') {
        // 屍の爆発: 暗い紫の爆風と緑の飛沫
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.circle(x1, y1, half * (1.1 - left * 0.4)).fill({ color: 0x4a1a5a, alpha: 0.45 * left }).stroke({ width: 3, color: 0xb070ff, alpha: 0.9 * left });
        fx.circle(x1, y1, half * (0.6 - left * 0.3)).fill({ color: 0xa8e070, alpha: 0.5 * left });
        for (let k = 0; k < 8; k++) {
          const ang = k * 0.785 + f.x1, d = half * (1.2 - left * 0.6);
          fx.circle(x1 + Math.cos(ang) * d, y1 + Math.sin(ang) * d, TILE * 0.09).fill({ color: 0x8ad870, alpha: left });
        }
      } else if (f.kind === 'seal') {
        // 魔法封じ: 相手に重なる錠前の輪
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const r = TILE * (0.5 + 0.3 * left);
        fx.circle(x1, y1, r).stroke({ width: 2.5, color: 0x8a7ab0, alpha: left });
        fx.moveTo(x1 - r * 0.7, y1 - r * 0.7).lineTo(x1 + r * 0.7, y1 + r * 0.7).stroke({ width: 2.5, color: 0x8a7ab0, alpha: left });
      } else if (f.kind === 'deathless') {
        // 不死身: 骨色の光が立ちのぼる
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 60));
        fx.ellipse(x1, y1 - TILE * 0.2, TILE * 0.6, TILE * (0.8 + (1 - left) * 0.4)).fill({ color: 0xf0e8d0, alpha: 0.3 * left }).stroke({ width: 2, color: 0xb48cff, alpha: 0.8 * left });
      } else if (f.kind === 'time') {
        // 時空: 時計の輪（目盛りと、回る針）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 60));
        const half = ((f.r ?? 0.5) + 0.5) * TILE;
        fx.circle(x1, y1, half).fill({ color: 0x5ad8f0, alpha: 0.12 * left }).stroke({ width: 2.5, color: 0x9ae8ff, alpha: 0.9 * left });
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          fx.moveTo(x1 + Math.cos(a) * half * 0.85, y1 + Math.sin(a) * half * 0.85).lineTo(x1 + Math.cos(a) * half, y1 + Math.sin(a) * half);
        }
        fx.stroke({ width: 1.5, color: 0xe0f8ff, alpha: 0.8 * left });
        const ang = -Math.PI / 2 + (1 - left) * Math.PI * 4;
        fx.moveTo(x1, y1).lineTo(x1 + Math.cos(ang) * half * 0.75, y1 + Math.sin(ang) * half * 0.75).stroke({ width: 2.5, color: 0xe0f8ff, alpha: left });
        fx.moveTo(x1, y1).lineTo(x1 + Math.cos(ang / 12) * half * 0.45, y1 + Math.sin(ang / 12) * half * 0.45).stroke({ width: 3, color: 0xe0f8ff, alpha: left });
      } else if (f.kind === 'explosion') {
        // エクスプロージョン: 白い閃光 → 橙の火球 → 黒煙の輪が広がる
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 90));
        const half = ((f.r ?? 4) + 0.5) * TILE, ph = 1 - left;
        if (ph < 0.15) fx.circle(x1, y1, half * 1.3).fill({ color: 0xffffff, alpha: 0.85 * (1 - ph / 0.15) });
        fx.circle(x1, y1, half * (0.4 + ph * 0.8)).fill({ color: 0xff7a2a, alpha: 0.55 * left }).stroke({ width: 6, color: 0xffd060, alpha: 0.9 * left });
        fx.circle(x1, y1, half * (0.2 + ph * 0.5)).fill({ color: 0xfff0a0, alpha: 0.7 * left });
        fx.circle(x1, y1, half * (0.6 + ph * 0.7)).stroke({ width: 10, color: 0x3a2a20, alpha: 0.5 * left });
        for (let k = 0; k < 12; k++) {
          const ang = k * 0.5236 + f.x1, d = half * (0.3 + ph * 1.1);
          fx.circle(x1 + Math.cos(ang) * d, y1 + Math.sin(ang) * d, TILE * (0.35 + ph * 0.4)).fill({ color: 0x5a4a40, alpha: 0.45 * left });
        }
      } else if (f.kind === 'imbue') {
        // エンチャント: 青紫の火花がはじける
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        fx.circle(x1, y1 - TILE * 0.2, TILE * (0.25 + 0.35 * (1 - left))).stroke({ width: 3, color: 0xa08aff, alpha: left });
        for (let k = 0; k < 6; k++) {
          const ang = k * 1.047 + f.x1, d = TILE * (0.2 + 0.5 * (1 - left));
          fx.moveTo(x1 + Math.cos(ang) * d * 0.5, y1 - TILE * 0.2 + Math.sin(ang) * d * 0.5).lineTo(x1 + Math.cos(ang) * d, y1 - TILE * 0.2 + Math.sin(ang) * d).stroke({ width: 2, color: 0xe0d8ff, alpha: left });
        }
      } else if (f.kind === 'charge') {
        // チャージアタック: 駆け抜けた軌跡（太い残像の帯）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: TILE * 0.55, color: 0x8ab8ff, alpha: 0.3 * left });
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 3, color: 0xffffff, alpha: 0.8 * left });
      } else if (f.kind === 'shadow') {
        // シャドウワープ: 立ちのぼる黒紫の影
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        for (let k = 0; k < 5; k++) {
          const ox = (k - 2) * TILE * 0.18, rise = (1 - left) * TILE * (0.6 + 0.15 * k);
          fx.circle(x1 + ox, y1 + TILE * 0.2 - rise, TILE * (0.22 + 0.04 * (k % 2)) * left + 1).fill({ color: k % 2 ? 0x3a2458 : 0x1a1028, alpha: 0.75 * left });
        }
        fx.ellipse(x1, y1 + TILE * 0.3, TILE * 0.5, TILE * 0.18).fill({ color: 0x1a1028, alpha: 0.6 * left });
      } else if (f.kind === 'shadowslash') {
        // シャドウスラッシュ: 黒い三日月と紫のふち
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        const ph = 1 - left, ang = Math.atan2(y2 - y1, x2 - x1);
        const cx = x1 + (x2 - x1) * ph, cy = y1 + (y2 - y1) * ph;
        fx.moveTo(x1, y1).lineTo(cx, cy).stroke({ width: 3, color: 0x3a2458, alpha: 0.5 * left });
        fx.arc(cx, cy, TILE * 0.6, ang - 1.1, ang + 1.1).stroke({ width: 6, color: 0x1a1028, alpha: 0.9 });
        fx.arc(cx, cy, TILE * 0.66, ang - 0.9, ang + 0.9).stroke({ width: 2, color: 0xb080ff, alpha: 0.95 });
      } else if (f.kind === 'hand') {
        // ヒドゥンハンド: 地面から伸びる影の手
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 36));
        const up = Math.min(1, (1 - left) * 3) * TILE * 0.7;
        for (const s of [-1, 1]) {
          const bx = x1 + s * TILE * 0.28;
          fx.moveTo(bx, y1 + TILE * 0.35).lineTo(bx + s * TILE * 0.05, y1 + TILE * 0.35 - up).stroke({ width: TILE * 0.16, color: 0x1a1028, alpha: 0.85 * left });
          fx.circle(bx + s * TILE * 0.05, y1 + TILE * 0.3 - up, TILE * 0.13).fill({ color: 0x2a1a40, alpha: 0.9 * left }).stroke({ width: 1.5, color: 0xb080ff, alpha: 0.7 * left });
        }
      } else if (f.kind === 'assassin') {
        // アサシンスラスト: 赤い一閃と飛び散るしぶき
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const r = TILE * 0.7;
        fx.moveTo(x2 - Math.cos(ang) * r, y2 - Math.sin(ang) * r).lineTo(x2 + Math.cos(ang) * r, y2 + Math.sin(ang) * r).stroke({ width: 5 * left + 1, color: 0xc02030, alpha: left });
        fx.moveTo(x2 - Math.cos(ang) * r * 0.8, y2 - Math.sin(ang) * r * 0.8).lineTo(x2 + Math.cos(ang) * r * 0.8, y2 + Math.sin(ang) * r * 0.8).stroke({ width: 1.5, color: 0xffffff, alpha: left });
        for (let k = 0; k < 4; k++) {
          const a2 = ang + (k - 1.5) * 0.6, d = TILE * (0.3 + 0.5 * (1 - left));
          fx.circle(x2 + Math.cos(a2) * d, y2 + Math.sin(a2) * d, TILE * 0.07).fill({ color: 0xa01020, alpha: left });
        }
      } else if (f.kind === 'parry') {
        // パリィ: はじいた火花（白い十字と金の弧）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 18));
        const s = TILE * (0.35 + 0.35 * (1 - left));
        fx.moveTo(x1 - s, y1 - TILE * 0.3 - s).lineTo(x1 + s, y1 - TILE * 0.3 + s).moveTo(x1 + s, y1 - TILE * 0.3 - s).lineTo(x1 - s, y1 - TILE * 0.3 + s).stroke({ width: 2.5, color: 0xffffff, alpha: left });
        fx.arc(x1, y1 - TILE * 0.3, s * 1.2, -2.4, -0.7).stroke({ width: 2, color: 0xffd860, alpha: left });
      } else if (f.kind === 'knock') {
        // ノックアウェイ: 広がる衝撃波
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        const rr = ((f.r ?? 2) + 0.5) * TILE * (0.3 + 0.7 * (1 - left));
        fx.circle(x1, y1, rr).fill({ color: 0xfff0c0, alpha: 0.18 * left }).stroke({ width: 4 * left + 1, color: 0xffe8a0, alpha: 0.9 * left });
        fx.circle(x1, y1, rr * 0.7).stroke({ width: 2, color: 0xffffff, alpha: 0.6 * left });
      } else if (f.kind === 'skip') {
        // ライトスキップ: 空を翔ける光の弧
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.6 - TILE;
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: TILE * 0.3, color: 0xfff0a0, alpha: 0.4 * left });
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: 2, color: 0xffffff, alpha: left });
        fx.circle(x2, y2, TILE * 0.5 * left).fill({ color: 0xfff8c0, alpha: 0.6 * left });
      } else if (f.kind === 'flash') {
        // フラッシュエッジ: 相手に重なる何本もの白い斬り筋
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        const n = Math.min(6, f.r ?? 3), r = TILE * 0.6;
        for (let k = 0; k < n; k++) {
          if ((1 - left) * n < k) break;
          const a = k * 2.3 + 0.4;
          fx.moveTo(x2 - Math.cos(a) * r, y2 - Math.sin(a) * r).lineTo(x2 + Math.cos(a) * r, y2 + Math.sin(a) * r).stroke({ width: 2.5, color: k % 2 ? 0xfff080 : 0xffffff, alpha: left });
        }
      } else if (f.kind === 'luminous') {
        // ルミナスブレイク: まばゆい光の広がり
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 36));
        const rr = ((f.r ?? 2) + 0.5) * TILE * (0.4 + 0.6 * (1 - left));
        fx.circle(x1, y1, rr).fill({ color: 0xfffbe0, alpha: 0.45 * left }).stroke({ width: 3, color: 0xffe860, alpha: left });
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          fx.moveTo(x1 + Math.cos(a) * rr * 0.3, y1 + Math.sin(a) * rr * 0.3).lineTo(x1 + Math.cos(a) * rr * 1.1, y1 + Math.sin(a) * rr * 1.1).stroke({ width: 2, color: 0xffffff, alpha: 0.8 * left });
        }
      } else if (f.kind === 'ray') {
        // レイスラスト: 金色の光の斬撃が飛ぶ
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        const ph = 1 - left, ang = Math.atan2(y2 - y1, x2 - x1);
        const cx = x1 + (x2 - x1) * ph, cy = y1 + (y2 - y1) * ph;
        fx.moveTo(x1, y1).lineTo(cx, cy).stroke({ width: 2, color: 0xfff0a0, alpha: 0.5 * left });
        fx.arc(cx, cy, TILE * 0.5, ang - 1, ang + 1).stroke({ width: 4, color: 0xffd840, alpha: 0.9 });
        fx.arc(cx, cy, TILE * 0.55, ang - 0.8, ang + 0.8).stroke({ width: 1.5, color: 0xffffff, alpha: 0.95 });
      } else if (f.kind === 'drain') {
        // ドレインスラスト: 相手から自分へ流れる赤い光の粒
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 30));
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2, color: 0xc02040, alpha: 0.5 * left });
        for (let k = 0; k < 4; k++) {
          const ph = ((1 - left) * 1.6 + k * 0.22) % 1;
          fx.circle(x1 + (x2 - x1) * ph, y1 + (y2 - y1) * ph - Math.sin(ph * Math.PI) * TILE * 0.3, TILE * 0.1).fill({ color: 0xff4a6a, alpha: left });
        }
      } else if (f.kind === 'portal') {
        // カオスポータル: 渦を巻く紫と金の門
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 90));
        const open = Math.min(1, (1 - left) * 4) * Math.min(1, left * 4);
        const cy = y1 - TILE * 0.9, rx = TILE * 0.55 * open, ry = TILE * 0.8 * open;
        fx.ellipse(x1, cy, rx, ry).fill({ color: 0x2a1040, alpha: 0.9 }).stroke({ width: 3, color: 0xe8c040, alpha: 0.95 });
        for (let k = 0; k < 3; k++) {
          const a = world.tick * 0.15 + k * 2.1;
          fx.ellipse(x1 + Math.cos(a) * rx * 0.3, cy + Math.sin(a) * ry * 0.3, rx * 0.4, ry * 0.25).fill({ color: k === 1 ? 0xe85ad8 : 0x8a4ae8, alpha: 0.6 });
        }
      } else if (f.kind === 'shout') {
        // エグゾーション: 赤い一喝の波（四角く広がる）と「!」
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const half = ((f.r ?? 4) + 0.5) * TILE * (0.2 + 0.8 * (1 - left));
        for (const k of [1, 0.7, 0.45]) fx.roundRect(x1 - half * k, y1 - half * k, half * 2 * k, half * 2 * k, TILE * 0.4).stroke({ width: 3 * left + 1, color: k === 1 ? 0xe8503a : 0xffc0a0, alpha: 0.85 * left });
        fx.rect(x1 - TILE * 0.08, y1 - TILE * 1.4, TILE * 0.16, TILE * 0.5).rect(x1 - TILE * 0.08, y1 - TILE * 0.82, TILE * 0.16, TILE * 0.14).fill({ color: 0xffe040, alpha: left });
      } else if (f.kind === 'rescue') {
        // レスキューオーダー: 白い範囲と赤十字が降りてくる
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const half = ((f.r ?? 2) + 0.5) * TILE;
        fx.rect(x1 - half, y1 - half, half * 2, half * 2).fill({ color: 0xffffff, alpha: 0.15 * left }).stroke({ width: 2, color: 0xff6a6a, alpha: 0.8 * left });
        const cy = y1 - TILE * 0.6 * left, c = TILE * 0.22;
        fx.rect(x1 - c * 0.4, cy - c * 1.2, c * 0.8, c * 2.4).rect(x1 - c * 1.2, cy - c * 0.4, c * 2.4, c * 0.8).fill({ color: 0xe83a3a, alpha: left });
      } else if (f.kind === 'leap') {
        // ホーリーチャージ: 跳んだ弧の金の軌跡
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 20));
        const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.4;
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: TILE * 0.35, color: 0xffd860, alpha: 0.35 * left });
        fx.moveTo(x1, y1).quadraticCurveTo(mx, my, x2, y2).stroke({ width: 2.5, color: 0xffffff, alpha: 0.85 * left });
      } else if (f.kind === 'holy') {
        // ホーリーチャージの爆発: 金の光の輪と十字
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.circle(x1, y1, half * (1.05 - 0.25 * left)).fill({ color: 0xfff0b0, alpha: 0.4 * left }).stroke({ width: 3, color: 0xffd040, alpha: left });
        fx.rect(x1 - TILE * 0.15, y1 - half * 1.1, TILE * 0.3, half * 2.2).rect(x1 - half * 0.8, y1 - half * 0.45, half * 1.6, TILE * 0.3).fill({ color: 0xffffff, alpha: 0.8 * left });
      } else if (f.kind === 'cannon') {
        // ヘビーキャノン: 幅3マスの太い光の砲撃（外側から細くなって消える）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 45));
        const ph = Math.min(1, (1 - left) * 4); // 最初の1/4で先端が伸びる
        const ex = x1 + (x2 - x1) * ph, ey = y1 + (y2 - y1) * ph;
        fx.moveTo(x1, y1).lineTo(ex, ey).stroke({ width: TILE * 3 * (0.6 + 0.4 * left), color: 0x6a8ad8, alpha: 0.35 * left });
        fx.moveTo(x1, y1).lineTo(ex, ey).stroke({ width: TILE * 1.6 * left, color: 0xb8d0ff, alpha: 0.7 * left });
        fx.moveTo(x1, y1).lineTo(ex, ey).stroke({ width: TILE * 0.5 * left + 2, color: 0xffffff, alpha: 0.95 * left });
        fx.circle(x1, y1, TILE * 0.9 * left).fill({ color: 0xffffff, alpha: 0.6 * left });
      } else if (f.kind === 'slash') {
        // マナスラッシュ: 飛んでいく三日月の斬撃
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 24));
        const ph = 1 - left, ang = Math.atan2(y2 - y1, x2 - x1);
        const cx = x1 + (x2 - x1) * ph, cy = y1 + (y2 - y1) * ph;
        fx.moveTo(x1, y1).lineTo(cx, cy).stroke({ width: 2, color: 0xa0d0ff, alpha: 0.5 * left });
        fx.arc(cx, cy, TILE * 0.6, ang - 1.1, ang + 1.1).stroke({ width: 5, color: 0x7ab8ff, alpha: 0.9 });
        fx.arc(cx, cy, TILE * 0.6, ang - 0.9, ang + 0.9).stroke({ width: 2, color: 0xffffff, alpha: 0.95 });
      } else if (f.kind === 'starray') {
        // スターレイ: 空から落ちる光の柱と、着地点の星形の輝き
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 36));
        const half = ((f.r ?? 0) + 0.5) * TILE;
        fx.rect(x1 - half * 0.6, y1 - TILE * 9, half * 1.2, TILE * 9).fill({ color: 0xbfd8ff, alpha: 0.35 * left });
        fx.rect(x1 - half * 0.25, y1 - TILE * 9, half * 0.5, TILE * 9).fill({ color: 0xffffff, alpha: 0.75 * left });
        fx.circle(x1, y1, half * (1.1 - 0.3 * left)).fill({ color: 0xd8e8ff, alpha: 0.45 * left }).stroke({ width: 3, color: 0xffffff, alpha: left });
        for (let k = 0; k < 4; k++) {
          const ang = k * (Math.PI / 2) + (1 - left);
          fx.moveTo(x1, y1).lineTo(x1 + Math.cos(ang) * half * 1.6, y1 + Math.sin(ang) * half * 1.6).stroke({ width: 2, color: 0xfff6c0, alpha: left });
        }
      } else if (f.kind === 'laser') {
        // ステラタレットのレーザー: 青白い細い光線
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 14));
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 4, color: 0x8ab0ff, alpha: 0.5 * left });
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 1.6, color: 0xffffff, alpha: left });
        fx.circle(x2, y2, 5).fill({ color: 0xd0e0ff, alpha: 0.8 * left });
      } else if (f.kind === 'meteor') {
        // メテオ: 斜めに落ちてくる火の玉 → 着地の閃光と土けむり
        const total = 100, el = total - (f.until - world.tick);
        const half = ((f.r ?? 2) + 0.5) * TILE;
        const fall = Math.min(1, el / 30);
        if (fall < 1) {
          const sx = x1 + TILE * 10 * (1 - fall), sy = y1 - TILE * 14 * (1 - fall);
          fx.moveTo(sx, sy).lineTo(sx + TILE * 3, sy - TILE * 4).stroke({ width: TILE * 0.6, color: 0xff8a3a, alpha: 0.5 });
          fx.circle(sx, sy, TILE * (0.5 + 0.6 * fall)).fill({ color: 0xffb060, alpha: 0.95 }).stroke({ width: 3, color: 0x8a3a1a });
        } else {
          const ph = Math.min(1, (el - 30) / 70), left = 1 - ph;
          if (ph < 0.15) fx.circle(x1, y1, half * 1.2).fill({ color: 0xfff0c0, alpha: 0.8 * (1 - ph / 0.15) });
          fx.circle(x1, y1, half * (0.5 + ph * 0.7)).fill({ color: 0xff7a2a, alpha: 0.35 * left }).stroke({ width: 6, color: 0x6a4a3a, alpha: 0.6 * left });
          for (let k = 0; k < 10; k++) {
            const ang = k * 0.628 + f.x1, d = half * (0.4 + ph * 0.9);
            fx.circle(x1 + Math.cos(ang) * d, y1 + Math.sin(ang) * d, TILE * (0.3 + ph * 0.4)).fill({ color: 0x7a6a5a, alpha: 0.45 * left });
          }
        }
      } else if (f.kind === 'distortion') {
        // ディストーション: ゆがむ星空の渦
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 90));
        const R = (f.r ?? 3) * TILE;
        fx.circle(x1, y1, R * (0.4 + 0.6 * (1 - left))).fill({ color: 0x2a2a70, alpha: 0.25 * left }).stroke({ width: 3, color: 0x9a8aff, alpha: 0.8 * left });
        for (let k = 0; k < 8; k++) {
          const ang = k * 0.785 + (1 - left) * 5, d = R * (0.3 + 0.08 * k) * (1.2 - left * 0.5);
          fx.circle(x1 + Math.cos(ang) * d, y1 + Math.sin(ang) * d, 3).fill({ color: 0xfff0a0, alpha: left });
        }
      } else if (f.kind === 'star') {
        // 占い・タレットのきらめき（r < 0 は悪い結果: 灰色の雲）
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const bad = (f.r ?? 1) < 0, R = Math.abs(f.r ?? 1) * TILE;
        for (let k = 0; k < 6; k++) {
          const ang = k * 1.047 + (1 - left) * 2, d = R * (0.3 + 0.7 * (1 - left));
          const sx = x1 + Math.cos(ang) * d, sy = y1 - TILE * 0.4 + Math.sin(ang) * d;
          if (bad) fx.circle(sx, sy, 4).fill({ color: 0x6a6a7a, alpha: 0.7 * left });
          else fx.star(sx, sy, 4, 5, 2).fill({ color: 0xffe070, alpha: left });
        }
      } else if (f.kind === 'bind') {
        // 念じる: 範囲に重なる鎖の輪
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 50));
        const half = ((f.r ?? 1) + 0.5) * TILE;
        fx.rect(x1 - half, y1 - half, half * 2, half * 2).fill({ color: 0xd8482a, alpha: 0.12 * left }).stroke({ width: 3, color: 0xffa060, alpha: 0.9 * left });
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          fx.ellipse(x1 + Math.cos(ang) * half * 0.7, y1 + Math.sin(ang) * half * 0.7, TILE * 0.18, TILE * 0.1).stroke({ width: 2, color: 0xffc080, alpha: left });
        }
      } else if (f.kind === 'shield') {
        // 祈り: 金色の光の膜
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        fx.circle(x1, y1 - TILE * 0.25, TILE * (0.6 + 0.3 * (1 - left))).fill({ color: 0xfff0b0, alpha: 0.25 * left }).stroke({ width: 2.5, color: 0xffe080, alpha: left });
      } else if (f.kind === 'warp') {
        // ワープ: 送る範囲と送り先の門、つなぐ光
        const left = Math.max(0, Math.min(1, (f.until - world.tick) / 40));
        const half = ((f.r ?? 0) + 0.5) * TILE;
        for (const [cx, cy] of [[x1, y1], [x2, y2]]) {
          fx.ellipse(cx, cy, half * (1.2 - left * 0.3), half * 0.6 * (1.2 - left * 0.3)).fill({ color: 0x2a6a98, alpha: 0.35 * left }).stroke({ width: 3, color: 0x5ad8f0, alpha: 0.95 * left });
        }
        fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 3, color: 0x9ae8ff, alpha: 0.6 * left });
      } else if (f.kind === 'melee') fx.moveTo(x2 - 8, y2 - 8).lineTo(x2 + 8, y2 + 8).stroke({ width: 3, color: 0xffffff, alpha: 0.9 });
      else if (f.kind === 'trap') fx.circle(x2, y2, 12).stroke({ width: 3, color: 0xffffff, alpha: 0.9 });
      else if (f.kind === 'guard') fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 3, color: 0xff6a5a, alpha: 0.85 }).circle(x2, y2, 7).fill({ color: 0xffb0a0, alpha: 0.75 });
      else if (f.kind === 'ranged') fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 1.5, color: 0xf0e0a0, alpha: 0.9 });
      else fx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 4, color: 0xb48cff, alpha: 0.8 }).circle(x2, y2, 8).fill({ color: 0xd0b0ff, alpha: 0.7 });
    }

    const alive = new Set<number>();
    for (const a of world.animals) {
      alive.add(a.id);
      const s = this.animalSprite(a);
      const [px, py] = this.colonistPos(a);
      s.root.position.set(px, py);
      if (s.pawn) setPawnPose(s.pawn, '0'); // 人のアンデッド（テクスチャは必要になったときに作られる）
      s.body.scale.x = a.x < a.fromX ? -1 : a.x > a.fromX ? 1 : s.body.scale.x;
      // 倒れている動物は横倒し・半透明
      s.body.rotation = a.downed ? Math.PI / 2 : 0;
      s.body.alpha = a.downed ? 0.65 : a.asleep ? 0.85 : 1;
      const zz = a.asleep && !a.downed ? 'zzz' : '';
      if (s.zzz.text !== zz) s.zzz.text = zz;
    }
    for (const [id, s] of this.animalSprites) if (!alive.has(id)) (s.root.destroy({ children: true }), this.animalSprites.delete(id));

    this.drawNight();

    this.labels.visible = cam.scale >= MARKER_FROM;
    const far = this.drawMarkers();
    const og = this.overlay.clear();
    const lw = 2 / cam.scale;
    const sel = this.game.selection;
    if (sel?.kind === 'tile') {
      const th = world.inBounds(sel.x, sel.y) ? world.mainAt(world.idx(sel.x, sel.y)) : undefined;
      const [fw, fh] = th ? footprint(th.def, th.rot) : [1, 1];
      const [ox, oy] = th ? [th.x, th.y] : [sel.x, sel.y];
      // 再設置の予定: 元の家具と行き先を線で結ぶ
      if (th) {
        const bp = th.bp?.from ? th : world.reinstallOf(th.id);
        const from = bp?.bp?.from ? world.things.get(bp.bp.from) : undefined;
        if (bp && from) {
          const c = (t: Thing) => { const [fw2, fh2] = footprint(t.def, t.rot); return [(t.x + fw2 / 2) * TILE, (t.y + fh2 / 2) * TILE] as const; };
          const [ax, ay] = c(from), [bx, by] = c(bp);
          og.moveTo(ax, ay).lineTo(bx, by).stroke({ width: lw * 1.5, color: 0x9fe0ff, alpha: 0.9 });
          og.circle(bx, by, TILE * 0.12).fill({ color: 0x9fe0ff });
        }
      }
      // 選んだマスのゾーン全体をふちどり
      const z = world.inBounds(sel.x, sel.y) ? world.zoneAt(world.idx(sel.x, sel.y)) : undefined;
      if (z) this.zoneEdges(og, z, 0xffe066, lw * 1.2, 0.8);
      og.rect(ox * TILE, oy * TILE, fw * TILE, fh * TILE).stroke({ width: lw * 1.5, color: 0xffe066 });
      // 向きのある家具は向きを矢印で。作業台は立ち位置も
      // 守りの魔晶など範囲のある魔晶: 効く範囲を白い円で
      if (th) this.drawThingRange(og, th.def, ox, oy, fw, fh, lw);
      if (th && THING_BY_KEY[th.def].workSpot) {
        const s = world.workSpotOf(th);
        if (s !== null) this.drawSpot(og, ...world.xy(s), 0xffe066);
      } else if (th && THING_BY_KEY[th.def].rotatable && !THING_BY_KEY[th.def].size) this.drawArrow(og, ox, oy, th.rot ?? 0, 0xffe066);
    } else if (sel?.kind === 'colonist' || sel?.kind === 'animal' || sel?.kind === 'enemy') {
      const c =
        sel.kind === 'colonist' ? world.colonists.find((c) => c.id === sel.id)
        : sel.kind === 'animal' ? world.animals.find((a) => a.id === sel.id)
        : world.enemies.find((e) => e.id === sel.id);
      if (c) {
        const [px, py] = this.colonistPos(c);
        og.circle(px, py, Math.max(TILE * 0.55, far * MARKER_PX * 1.35 / cam.scale)).stroke({ width: lw * 1.5, color: 0xffe066 });
        // 命令モードの住人: 武器の射程を白い円で
        if (sel.kind === 'colonist' && (c as Colonist).drafted) {
          og.circle(px, py, statsOf(c as Colonist).range * TILE).fill({ color: 0xffffff, alpha: 0.06 }).stroke({ width: lw * 1.2, color: 0xffffff, alpha: 0.85 });
        }
      }
    }
    this.drawMagicOverlay(og, lw);
    this.drawNecroOverlay(og, lw);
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
    this.drawBuildPreview(og, lw);
    this.drawRaidPointers(w, h);
  }

  /** 闇魔導士: 選んだアンデッドの命令（待機の場所・攻撃の相手）、呪い・魔法封じ・不死身の印 */
  private drawNecroOverlay(og: Graphics, lw: number): void {
    const world = this.game.world;
    const sel = this.game.selection;
    const und = sel?.kind === 'animal' ? world.animals.find((a) => a.id === sel.id && a.summon?.undead) : undefined;
    const ud = und?.summon?.undead;
    if (und && ud) {
      const [ux, uy] = this.colonistPos(und);
      if (ud.hold !== undefined) {
        const [hx, hy] = world.xy(ud.hold);
        og.moveTo(ux, uy).lineTo((hx + 0.5) * TILE, (hy + 0.5) * TILE).stroke({ width: lw, color: 0x7cf29a, alpha: 0.6 });
        og.circle((hx + 0.5) * TILE, (hy + 0.5) * TILE, TILE * 0.25).stroke({ width: lw * 1.5, color: 0x7cf29a });
      }
      const t = ud.attack !== undefined ? world.enemies.find((e) => e.id === ud.attack) ?? world.animals.find((a) => a.id === ud.attack) : undefined;
      if (t) {
        const [ex, ey] = this.colonistPos(t);
        og.moveTo(ux, uy).lineTo(ex, ey).stroke({ width: lw, color: 0xff5a4a, alpha: 0.6 });
        og.circle(ex, ey, TILE * 0.5).stroke({ width: lw * 1.5, color: 0xff5a4a });
      }
    }
    const t = this.game.world.tick;
    const mark = (u: Colonist | Enemy | Animal) => {
      if (!u.buffs) return;
      const [px, py] = this.colonistPos(u);
      if (cursed(u)) og.circle(px, py - TILE * 0.2, TILE * 0.55).stroke({ width: lw * 1.4, color: 0xb070ff, alpha: 0.55 + 0.25 * Math.sin(t / 12) });
      if (sealed(u)) og.circle(px, py - TILE * 1.1, TILE * 0.16).fill({ color: 0x5a4a7a, alpha: 0.9 }).stroke({ width: lw, color: 0xe0d8ff });
      if (buffOf(u, 'deathless', t)) og.ellipse(px, py - TILE * 0.3, TILE * 0.55, TILE * 0.85).stroke({ width: lw * 1.6, color: 0xf0e8d0, alpha: 0.6 + 0.3 * Math.sin(t / 8) });
    };
    for (const e of world.enemies) if (!e.gone) mark(e);
    for (const c of world.colonists) mark(c);
    for (const a of world.animals) if (!a.gone) mark(a);
  }

  /** 魔法: 狙いを選んでいる住人の射程、魔法の命令の行き先、詠唱中の輪 */
  private drawMagicOverlay(og: Graphics, lw: number): void {
    const world = this.game.world;
    const aim = this.game.spellAim;
    const ac = aim && world.colonists.find((c) => c.id === aim.casterId);
    if (aim && ac?.magic) {
      const [px, py] = this.colonistPos(ac);
      const r = spellRange(aim.key, profOf(ac.magic, aim.key));
      if (r < 500) og.circle(px, py, r * TILE).fill({ color: 0xb48cff, alpha: 0.08 }).stroke({ width: lw * 1.5, color: 0xb48cff, alpha: 0.9 }); // リターンは距離無制限
      if (aim.from) {
        // ワープ: 選んだ送る範囲
        const half = (spellRadius(aim.key, profOf(ac.magic, aim.key)) + 0.5) * TILE;
        const cx = (aim.from.x + 0.5) * TILE, cy = (aim.from.y + 0.5) * TILE;
        og.rect(cx - half, cy - half, half * 2, half * 2).fill({ color: 0x5ad8f0, alpha: 0.15 }).stroke({ width: lw * 2, color: 0x5ad8f0, alpha: 0.95 });
      }
    }
    for (const c of world.colonists) {
      const o = c.order;
      if (!c.drafted || o?.kind !== 'cast') continue;
      const e = o.id !== undefined ? world.enemies.find((x) => x.id === o.id) ?? world.colonists.find((x) => x.id === o.id) ?? world.animals.find((x) => x.id === o.id) : undefined;
      const [tx, ty] = e ? this.colonistPos(e) : [(o.x + 0.5) * TILE, (o.y + 0.5) * TILE];
      const rad = (spellRadius(o.key, profOf(c.magic, o.key)) + 0.5) * TILE;
      og.circle(tx, ty, Math.max(TILE * 0.5, rad)).stroke({ width: lw * 1.5, color: 0xb48cff });
      if (o.x2 !== undefined && o.y2 !== undefined) {
        // ワープの送り先
        const dx = (o.x2 + 0.5) * TILE, dy = (o.y2 + 0.5) * TILE;
        og.moveTo(tx, ty).lineTo(dx, dy).stroke({ width: lw * 1.5, color: 0x5ad8f0, alpha: 0.8 });
        og.circle(dx, dy, Math.max(TILE * 0.5, rad)).stroke({ width: lw * 1.5, color: 0x5ad8f0 });
      }
    }
    // 詠唱中: 足元に、進みに合わせて伸びる輪
    const ring = (u: Colonist | Enemy) => {
      const p = castProgress(u, world.tick);
      if (p === null) return;
      const [px, py] = this.colonistPos(u);
      const r = TILE * 0.62;
      og.circle(px, py, r).stroke({ width: lw * 3, color: 0x2a1a4a, alpha: 0.35 });
      og.moveTo(px, py - r).arc(px, py, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, p)).stroke({ width: lw * 3, color: 0xd8b8ff, alpha: 0.95 });
    };
    for (const c of world.colonists) if (c.magic?.cast) ring(c);
    for (const e of world.enemies) if (e.magic?.cast) ring(e);
    // 回復の輪（ヒーリングサークル）: 緑の四角い範囲。残り時間で薄くなる
    const t = performance.now() / 1000;
    for (const z of world.healZones) {
      const left = Math.max(0, Math.min(1, (z.until - world.tick) / 600));
      const cx = (z.x + 0.5) * TILE, cy = (z.y + 0.5) * TILE, half = (z.r + 0.5) * TILE;
      const col = z.forest ? 0x7ad070 : z.side === 'colony' ? 0x9affd0 : 0xffc080;
      og.roundRect(cx - half, cy - half, half * 2, half * 2, TILE * 0.4).fill({ color: col, alpha: 0.16 + 0.12 * left }).stroke({ width: lw * 2.5, color: 0xffffff, alpha: 0.35 + 0.45 * left });
      og.roundRect(cx - half + TILE * 0.15, cy - half + TILE * 0.15, half * 2 - TILE * 0.3, half * 2 - TILE * 0.3, TILE * 0.3).stroke({ width: lw * 1.2, color: col, alpha: 0.5 + 0.4 * left });
      const pr = TILE * (0.4 + 0.15 * Math.sin(t * 3));
      og.circle(cx, cy, pr).stroke({ width: lw * 1.5, color: 0xd8ffe8, alpha: 0.6 * left + 0.2 });
    }
    // 重力の場（グラビティ）: 暗い紫の範囲と、内側へ縮む輪
    for (const z of world.gravityZones) {
      if (z.shade) {
        // シェイドスワンプ: 黒い沼と、ゆっくり湧く泡
        const cx = (z.x + 0.5) * TILE, cy = (z.y + 0.5) * TILE, half = (z.r + 0.5) * TILE;
        og.roundRect(cx - half, cy - half, half * 2, half * 2, TILE * 0.4).fill({ color: 0x0e0818, alpha: 0.45 }).stroke({ width: lw * 2, color: 0x6a4aa0, alpha: 0.6 });
        for (let k = 0; k < 4 + z.r * 2; k++) {
          const ph = (t * 0.5 + k * 0.37) % 1;
          const bx = cx + Math.sin(k * 2.3) * half * 0.75, by = cy + Math.cos(k * 1.7) * half * 0.75;
          og.circle(bx, by, TILE * 0.12 * ph).stroke({ width: lw, color: 0x9a70e0, alpha: 0.6 * (1 - ph) });
        }
        continue;
      }
      const left = Math.max(0, Math.min(1, (z.until - world.tick) / 300));
      const cx = (z.x + 0.5) * TILE, cy = (z.y + 0.5) * TILE, half = (z.r + 0.5) * TILE;
      og.roundRect(cx - half, cy - half, half * 2, half * 2, TILE * 0.3).fill({ color: 0x3a2060, alpha: 0.18 + 0.12 * left }).stroke({ width: lw * 2, color: 0x9a70e0, alpha: 0.4 + 0.4 * left });
      for (let k = 0; k < 3; k++) {
        const ph = ((t * 0.6 + k / 3) % 1);
        og.circle(cx, cy, half * (1 - ph) + 2).stroke({ width: lw * 1.2, color: 0xc0a0ff, alpha: 0.5 * ph * (0.4 + 0.6 * left) });
      }
    }
    // 水域: 範囲に揺れる浅い水
    for (const z of world.tideZones) {
      if (z.until <= world.tick) continue;
      const left = Math.max(0, Math.min(1, (z.until - world.tick) / 600));
      const cx = (z.x + 0.5) * TILE, cy = (z.y + 0.5) * TILE, half = (z.r + 0.5) * TILE;
      og.roundRect(cx - half, cy - half, half * 2, half * 2, TILE * 0.35).fill({ color: 0x4a9ad8, alpha: 0.22 + 0.12 * left }).stroke({ width: lw * 1.5, color: 0xa8e0ff, alpha: 0.6 });
      for (let k = 0; k < z.r * 2 + 1; k++) {
        const wy = cy - half + TILE * (0.5 + k), wx = cx - half + TILE * 0.3 + ((t * 0.4 + k * 0.37) % 1) * (half * 2 - TILE * 0.9);
        og.moveTo(wx, wy).quadraticCurveTo(wx + TILE * 0.15, wy - TILE * 0.12, wx + TILE * 0.3, wy).quadraticCurveTo(wx + TILE * 0.45, wy + TILE * 0.12, wx + TILE * 0.6, wy).stroke({ width: lw * 1.2, color: 0xe0f4ff, alpha: 0.55 });
      }
    }
    // 芽吹きの地: 淡い緑の囲みと、ところどころの双葉
    for (const z of world.sprouts) {
      if (z.until <= world.tick) continue;
      const cx = (z.x + 0.5) * TILE, cy = (z.y + 0.5) * TILE, half = (z.r + 0.5) * TILE;
      og.roundRect(cx - half, cy - half, half * 2, half * 2, TILE * 0.3).fill({ color: 0x9ae070, alpha: 0.08 }).stroke({ width: lw * 1.5, color: 0x8ad060, alpha: 0.5 });
      for (let dy = -z.r; dy <= z.r; dy += 2) {
        for (let dx = -z.r; dx <= z.r; dx += 2) {
          const sx = cx + dx * TILE, sy = cy + dy * TILE + TILE * 0.15, sw = 1 + 0.15 * Math.sin(t * 1.5 + dx + dy);
          og.moveTo(sx, sy).lineTo(sx, sy - TILE * 0.16).stroke({ width: lw, color: 0x4a8a30, alpha: 0.7 });
          og.ellipse(sx - TILE * 0.08 * sw, sy - TILE * 0.18, TILE * 0.08, TILE * 0.045).ellipse(sx + TILE * 0.08 * sw, sy - TILE * 0.18, TILE * 0.08, TILE * 0.045).fill({ color: 0x8ae05a, alpha: 0.75 });
        }
      }
    }
    // 世界樹の範囲: 大樹のまわりのやわらかな光の輪
    const wt = worldTree(world);
    if (wt) {
      const cx = (wt.x + 0.5) * TILE, cy = (wt.y + 0.5) * TILE, r = (worldTreeRadius(wt) + 0.5) * TILE;
      og.circle(cx, cy, r).stroke({ width: lw * 1.5, color: 0xc8f0a0, alpha: 0.25 + 0.1 * Math.sin(t * 1.2) });
      for (let k = 0; k < 5; k++) {
        const a = t * 0.25 + (k * Math.PI * 2) / 5, ph = (t * 0.3 + k / 5) % 1;
        og.circle(cx + Math.cos(a) * r * (0.3 + 0.6 * ph), cy + Math.sin(a) * r * (0.3 + 0.6 * ph) - ph * TILE * 0.6, TILE * 0.06).fill({ color: 0xe8ffc8, alpha: 0.7 * (1 - ph) });
      }
    }
    // 蓄え: 範囲の床に麦わら色の囲みと、まん中のチーズ
    for (const h of world.hoards) {
      if (h.until <= world.tick) continue;
      const cx = (h.x + 0.5) * TILE, cy = (h.y + 0.5) * TILE, half = (h.r + 0.5) * TILE;
      og.roundRect(cx - half, cy - half, half * 2, half * 2, TILE * 0.3).fill({ color: 0xf0d080, alpha: 0.08 }).stroke({ width: lw * 1.5, color: 0xe8c060, alpha: 0.45 });
      og.poly([cx - TILE * 0.22, cy + TILE * 0.12, cx + TILE * 0.22, cy + TILE * 0.12, cx + TILE * 0.22, cy - TILE * 0.02, cx - TILE * 0.22, cy - TILE * 0.16]).fill({ color: 0xffd860, alpha: 0.8 }).stroke({ width: lw, color: 0xb08a30, alpha: 0.8 });
      og.circle(cx - TILE * 0.06, cy + TILE * 0.03, TILE * 0.04).circle(cx + TILE * 0.1, cy + TILE * 0.06, TILE * 0.03).fill({ color: 0xc8a040, alpha: 0.9 });
    }
    // 狐火灯: ゆらめく青い火の玉
    for (const l of world.foxLamps) {
      if (l.until <= world.tick) continue;
      const cx = (l.x + 0.5) * TILE, cy = (l.y + 0.35) * TILE + Math.sin(t * 2 + l.x) * TILE * 0.06;
      og.circle(cx, cy, TILE * 0.32).fill({ color: 0x4a9aff, alpha: 0.18 });
      og.poly([cx - TILE * 0.17, cy + TILE * 0.08, cx, cy - TILE * (0.34 + 0.05 * Math.sin(t * 9 + l.y)), cx + TILE * 0.17, cy + TILE * 0.08]).fill({ color: 0x5aa8ff, alpha: 0.85 });
      og.circle(cx, cy + TILE * 0.06, TILE * 0.16).fill({ color: 0x5aa8ff, alpha: 0.85 }).circle(cx, cy + TILE * 0.04, TILE * 0.08).fill({ color: 0xe8f6ff, alpha: 0.95 });
    }
    // リジェネレート中: 足元の緑の輪
    const regenRing = (u: Colonist | Enemy | Animal) => {
      if (!buffOf(u, 'regen', world.tick)) return;
      const [px, py] = this.colonistPos(u);
      og.ellipse(px, py + TILE * 0.3, TILE * 0.42, TILE * 0.16).stroke({ width: lw * 1.5, color: 0x6af0a8, alpha: 0.55 + 0.25 * Math.sin(t * 2.5 + u.id) });
    };
    for (const c of world.colonists) regenRing(c);
    for (const e of world.enemies) regenRing(e);
    for (const a of world.animals) regenRing(a);
    // 付与術士の効果: 頭の上の小さな色の点（パワー=赤・ガード=青・クイック=黄・レストレス=紫）、無敵は金の輪
    const ENCH: Record<string, number> = { power: 0xff6a5a, guard: 0x5aa8ff, quick: 0xffe05a, restless: 0xc08aff };
    const enchMarks = (u: Colonist | Enemy | Animal) => {
      // アームド: 鋼色の六角形の装甲（オン/オフなので状態効果の外）
      if ('magic' in u && u.magic?.spells.armored?.on && !(u as Colonist).downed) {
        const [ax, ay] = this.colonistPos(u);
        og.regularPoly(ax, ay - TILE * 0.25, TILE * 0.66, 6, Math.PI / 6).fill({ color: 0xa8c0e0, alpha: 0.1 }).stroke({ width: lw * 2.2, color: 0x8aa0c0, alpha: 0.8 });
      }
      if (!u.buffs?.length) return;
      const [px, py] = this.colonistPos(u);
      const dots = u.buffs.filter((b) => ENCH[b.key] && b.until > world.tick);
      dots.forEach((b, k) => og.circle(px + (k - (dots.length - 1) / 2) * TILE * 0.2, py - TILE * 1.05, TILE * 0.075).fill({ color: ENCH[b.key] }).stroke({ width: lw, color: 0x2a1a10, alpha: 0.7 }));
      if (u.buffs.some((b) => b.key === 'invincible' && b.until > world.tick)) og.circle(px, py - TILE * 0.25, TILE * 0.62).stroke({ width: lw * 2.5, color: 0xffd84a, alpha: 0.6 + 0.35 * Math.sin(t * 8) });
      // 祈りのシールド: 金色の膜・念じる: 足もとの鎖の輪・疲れ: 頭の上の汗
      if (u.buffs.some((b) => b.key === 'shield' && b.until > world.tick)) og.circle(px, py - TILE * 0.25, TILE * 0.6).fill({ color: 0xfff0b0, alpha: 0.12 }).stroke({ width: lw * 1.8, color: 0xffe080, alpha: 0.75 });
      if (u.buffs.some((b) => b.key === 'bind' && b.until > world.tick)) {
        og.ellipse(px, py + TILE * 0.3, TILE * 0.45, TILE * 0.17).stroke({ width: lw * 2.5, color: 0xffa060, alpha: 0.9 });
        og.ellipse(px, py + TILE * 0.3, TILE * 0.32, TILE * 0.11).stroke({ width: lw * 1.5, color: 0xffd0a0, alpha: 0.8 });
      }
      if (u.buffs.some((b) => (b.key === 'whisper' || b.key === 'chant') && b.until > world.tick)) og.circle(px, py - TILE * 0.25, TILE * 0.55).stroke({ width: lw * 1.2, color: 0xff8a5a, alpha: 0.45 + 0.25 * Math.sin(t * 4 + u.id) });
      // エンハンス: 足もとの青い速い輪
      if (u.buffs.some((b) => b.key === 'enhance' && b.until > world.tick)) og.ellipse(px, py + TILE * 0.3, TILE * 0.42, TILE * 0.15).stroke({ width: lw * 1.8, color: 0x7ab8ff, alpha: 0.5 + 0.4 * Math.sin(t * 10 + u.id) });
      // ライトポゼッション: 体を包む金色の光
      if (u.buffs.some((b) => b.key === 'possess' && b.until > world.tick)) og.ellipse(px, py - TILE * 0.2, TILE * 0.42, TILE * 0.62).stroke({ width: lw * 1.8, color: 0xffe060, alpha: 0.5 + 0.35 * Math.sin(t * 14 + u.id) });
      // 燃えている（アイスフレア）: 体のまわりでゆらめく小さな炎
      if (u.buffs.some((b) => b.key === 'ablaze' && b.until > world.tick)) {
        for (let k = 0; k < 3; k++) {
          const fx0 = px + (k - 1) * TILE * 0.22, h = TILE * (0.22 + 0.08 * Math.sin(t * 12 + k * 2 + u.id));
          const fy0 = py + TILE * 0.1 - k % 2 * TILE * 0.25;
          og.poly([fx0 - TILE * 0.09, fy0, fx0, fy0 - h, fx0 + TILE * 0.09, fy0]).fill({ color: 0xff7a1a, alpha: 0.85 });
          og.poly([fx0 - TILE * 0.04, fy0, fx0, fy0 - h * 0.55, fx0 + TILE * 0.04, fy0]).fill({ color: 0xffe060, alpha: 0.9 });
        }
      }
      // 狐火で燃えている: 青い炎
      if (u.buffs.some((b) => b.key === 'foxburn' && b.until > world.tick)) {
        for (let k = 0; k < 3; k++) {
          const fx0 = px + (k - 1) * TILE * 0.22, h = TILE * (0.22 + 0.08 * Math.sin(t * 12 + k * 2 + u.id));
          const fy0 = py + TILE * 0.1 - k % 2 * TILE * 0.25;
          og.poly([fx0 - TILE * 0.09, fy0, fx0, fy0 - h, fx0 + TILE * 0.09, fy0]).fill({ color: 0x3a8aff, alpha: 0.85 });
          og.poly([fx0 - TILE * 0.04, fy0, fx0, fy0 - h * 0.55, fx0 + TILE * 0.04, fy0]).fill({ color: 0xd8f0ff, alpha: 0.9 });
        }
      }
      // 狼化: 体のまわりの逆立つ毛の影と赤い目の光
      if (u.buffs.some((b) => b.key === 'wolfform' && b.until > world.tick)) {
        const cy = py - TILE * 0.25;
        const pts: number[] = [];
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2, rr = TILE * (k % 2 ? 0.55 : 0.75 + 0.06 * Math.sin(t * 10 + k + u.id));
          pts.push(px + Math.cos(a) * rr * 0.85, cy + Math.sin(a) * rr);
        }
        og.poly(pts).fill({ color: 0x3a2a20, alpha: 0.25 }).stroke({ width: lw * 1.5, color: 0x6a4a30, alpha: 0.7 });
        og.circle(px - TILE * 0.1, py - TILE * 0.55, TILE * 0.06).circle(px + TILE * 0.1, py - TILE * 0.55, TILE * 0.06).fill({ color: 0xff3030, alpha: 0.6 + 0.3 * Math.sin(t * 6) });
      }
      // 疾走: 後ろに流れる線・遠吠え: 足もとの橙の輪・群れ狩り: 頭の上の足あと
      if (u.buffs.some((b) => b.key === 'sprint' && b.until > world.tick)) {
        for (let k = 0; k < 3; k++) og.moveTo(px - TILE * (0.45 + 0.1 * k), py - TILE * (0.4 - 0.25 * k)).lineTo(px - TILE * (0.8 + 0.1 * k), py - TILE * (0.4 - 0.25 * k)).stroke({ width: lw * 1.2, color: 0xffffff, alpha: 0.6 });
      }
      if (u.buffs.some((b) => b.key === 'howl' && b.until > world.tick)) og.ellipse(px, py + TILE * 0.3, TILE * 0.45, TILE * 0.16).stroke({ width: lw * 1.8, color: 0xffb060, alpha: 0.5 + 0.35 * Math.sin(t * 8 + u.id) });
      if (u.buffs.some((b) => b.key === 'packhunt' && b.until > world.tick)) {
        const hx = px + TILE * 0.42, hy = py - TILE * 0.85;
        og.circle(hx, hy + TILE * 0.05, TILE * 0.08).fill({ color: 0xc87a4a });
        for (let k = 0; k < 3; k++) og.circle(hx + (k - 1) * TILE * 0.08, hy - TILE * 0.08, TILE * 0.035).fill({ color: 0xc87a4a });
      }
      // 魔王の威光: 頭の上の黒い王冠と紫のオーラ
      if (u.buffs.some((b) => b.key === 'overlord' && b.until > world.tick)) {
        og.circle(px, py - TILE * 0.3, TILE * 0.65).fill({ color: 0x5a1a8a, alpha: 0.14 }).stroke({ width: lw * 1.5, color: 0xb060ff, alpha: 0.45 + 0.25 * Math.sin(t * 4 + u.id) });
        const cx = px, cy = py - TILE * 1.15;
        og.poly([cx - TILE * 0.2, cy + TILE * 0.1, cx - TILE * 0.2, cy - TILE * 0.08, cx - TILE * 0.1, cy, cx, cy - TILE * 0.12, cx + TILE * 0.1, cy, cx + TILE * 0.2, cy - TILE * 0.08, cx + TILE * 0.2, cy + TILE * 0.1]).fill({ color: 0x2a1a30 }).stroke({ width: lw, color: 0xd090ff });
      }
      // 総出: 頭の上の小さな旗・巣作り: 足もとの小枝の輪・千の手: まわりを回る小さな手
      if (u.buffs.some((b) => b.key === 'allhands' && b.until > world.tick)) {
        const hx = px - TILE * 0.62, hy = py - TILE * 1.05;
        og.moveTo(hx, hy + TILE * 0.3).lineTo(hx, hy).stroke({ width: lw * 1.2, color: 0x6a5040 });
        og.poly([hx, hy, hx + TILE * (0.22 + 0.03 * Math.sin(t * 8 + u.id)), hy + TILE * 0.07, hx, hy + TILE * 0.14]).fill({ color: 0xe05050, alpha: 0.9 });
      }
      // 竜鱗: 体を包む赤い鱗の六角の膜
      if (u.buffs.some((b) => b.key === 'dragonscale' && b.until > world.tick)) {
        const cy = py - TILE * 0.35;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + t * 0.6;
          const hx = px + Math.cos(a) * TILE * 0.5, hy = cy + Math.sin(a) * TILE * 0.6;
          const hex: number[] = [];
          for (let s2 = 0; s2 < 6; s2++) hex.push(hx + Math.cos((s2 / 6) * Math.PI * 2) * TILE * 0.12, hy + Math.sin((s2 / 6) * Math.PI * 2) * TILE * 0.12);
          og.poly(hex).fill({ color: 0xc84a2a, alpha: 0.45 }).stroke({ width: lw, color: 0xffb070, alpha: 0.8 });
        }
      }
      // 恵みの祝福: 頭の上できらめく金の葉
      if (u.buffs.some((b) => b.key === 'blessing' && b.until > world.tick)) {
        const hx = px + TILE * 0.5, hy = py - TILE * 1.0 + Math.sin(t * 2 + u.id) * TILE * 0.05;
        og.ellipse(hx, hy, TILE * 0.09, TILE * 0.16).fill({ color: 0xf0d050, alpha: 0.95 }).stroke({ width: lw, color: 0x8a7020, alpha: 0.8 });
        og.moveTo(hx, hy - TILE * 0.13).lineTo(hx, hy + TILE * 0.2).stroke({ width: lw * 0.8, color: 0x8a7020, alpha: 0.8 });
        const sp = (Math.sin(t * 5 + u.id) + 1) / 2;
        og.circle(hx + TILE * 0.16, hy - TILE * 0.12, TILE * 0.03 + TILE * 0.03 * sp).fill({ color: 0xfffbe0, alpha: 0.5 + 0.5 * sp });
      }
      if (u.buffs.some((b) => b.key === 'nest' && b.until > world.tick)) {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.3;
          const x1 = px + Math.cos(a) * TILE * 0.42, y1 = py + TILE * 0.3 + Math.sin(a) * TILE * 0.15;
          og.moveTo(x1 - TILE * 0.1, y1 - TILE * 0.02).lineTo(x1 + TILE * 0.1, y1 + TILE * 0.02).stroke({ width: lw * 1.3, color: 0x9a7040, alpha: 0.8 });
        }
      }
      if (u.buffs.some((b) => b.key === 'thousand' && b.until > world.tick)) {
        for (let k = 0; k < 3; k++) {
          const a = t * 2.5 + (k * Math.PI * 2) / 3 + u.id;
          const hx = px + Math.cos(a) * TILE * 0.55, hy = py - TILE * 0.3 + Math.sin(a) * TILE * 0.3;
          og.circle(hx, hy, TILE * 0.1).fill({ color: 0xffd0d8, alpha: 0.9 }).stroke({ width: lw, color: 0xb06070, alpha: 0.7 });
          for (let f = 0; f < 3; f++) og.circle(hx + (f - 1) * TILE * 0.07, hy - TILE * 0.11, TILE * 0.035).fill({ color: 0xffd0d8, alpha: 0.9 }).stroke({ width: lw * 0.7, color: 0xb06070, alpha: 0.7 });
        }
      }
      // 望月: 背中の満月の輪・思考加速: 頭のまわりの小さな光の点
      if (u.buffs.some((b) => b.key === 'mochizuki' && b.until > world.tick)) og.circle(px, py - TILE * 0.35, TILE * 0.7).fill({ color: 0xfff4c0, alpha: 0.12 }).stroke({ width: lw * 2, color: 0xfff0a0, alpha: 0.55 + 0.25 * Math.sin(t * 3 + u.id) });
      if (u.buffs.some((b) => b.key === 'think' && b.until > world.tick)) {
        for (let k = 0; k < 3; k++) {
          const a = t * 5 + (k * Math.PI * 2) / 3;
          og.circle(px + Math.cos(a) * TILE * 0.35, py - TILE * 0.9 + Math.sin(a) * TILE * 0.1, TILE * 0.05).fill({ color: 0xc8d8ff });
        }
      }
      // 鬼火の輪: まわりを回る青い火の玉
      if (u.buffs.some((b) => b.key === 'onibi' && b.until > world.tick)) {
        for (let k = 0; k < 5; k++) {
          const a = t * 2.5 + (k * Math.PI * 2) / 5;
          const ox = px + Math.cos(a) * TILE * 0.85, oy = py - TILE * 0.1 + Math.sin(a) * TILE * 0.45;
          og.circle(ox, oy, TILE * 0.14).fill({ color: 0x5aa8ff, alpha: 0.8 }).circle(ox, oy, TILE * 0.06).fill({ color: 0xeaf8ff, alpha: 0.95 });
        }
      }
      // 化かされている: 頭の上の木の葉と「？」の渦
      if (u.buffs.some((b) => b.key === 'bewitch' && b.until > world.tick)) {
        for (let k = 0; k < 2; k++) {
          const a = t * 3 + k * Math.PI;
          og.ellipse(px + Math.cos(a) * TILE * 0.28, py - TILE * 0.95 + Math.sin(a) * TILE * 0.08, TILE * 0.12, TILE * 0.06).fill({ color: k ? 0x8ad06a : 0xe0a040 }).stroke({ width: lw * 0.4, color: 0x4a3a20 });
        }
      }
      // 気絶（ヒドゥンハンド）: 頭の上を回る星
      if (u.buffs.some((b) => b.key === 'stun' && b.until > world.tick)) {
        for (let k = 0; k < 3; k++) {
          const a = t * 4 + (k * Math.PI * 2) / 3;
          og.star(px + Math.cos(a) * TILE * 0.3, py - TILE * 0.95 + Math.sin(a) * TILE * 0.1, 5, TILE * 0.1, TILE * 0.05).fill({ color: 0xffe070 }).stroke({ width: lw * 0.4, color: 0x6a5020 });
        }
      }
      // オートリペア: 足もとのゆっくり脈打つ緑の輪と、小さな＋
      if (u.buffs.some((b) => b.key === 'autorepair' && b.until > world.tick)) {
        const a = 0.45 + 0.3 * Math.sin(t * 3 + u.id);
        og.ellipse(px, py + TILE * 0.3, TILE * 0.38, TILE * 0.13).stroke({ width: lw * 1.6, color: 0x5ad88a, alpha: a });
        const hx = px + TILE * 0.38, hy = py - TILE * 0.55 - ((t * 0.6 + u.id * 0.37) % 1) * TILE * 0.3;
        og.rect(hx - TILE * 0.09, hy - TILE * 0.025, TILE * 0.18, TILE * 0.05).rect(hx - TILE * 0.025, hy - TILE * 0.09, TILE * 0.05, TILE * 0.18).fill({ color: 0x5ad88a, alpha: a + 0.2 });
      }
      // 占い: 頭の左上に小さな星（右上はジョブの印）（良い結果 = 金・悪い結果 = 灰）
      const fo = u.buffs.find((b) => b.key === 'fortune' && b.until > world.tick);
      if (fo) og.star(px - TILE * 0.42, py - TILE * 0.9, 5, TILE * 0.2, TILE * 0.1).fill({ color: fo.kind === 'kyo' || fo.kind === 'daikyo' ? 0x8a8a98 : 0xffe070 }).stroke({ width: lw * 0.4, color: 0x5a4a20, alpha: 0.7 });
      // ストップ: 時計の文字盤（青白い輪と止まった針）
      if (u.buffs.some((b) => b.key === 'stop' && b.until > world.tick)) {
        const cy = py - TILE * 0.25, r = TILE * 0.66;
        og.circle(px, cy, r).fill({ color: 0x9ae8ff, alpha: 0.18 }).stroke({ width: lw * 2.5, color: 0x9ae8ff, alpha: 0.85 });
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          og.moveTo(px + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86).lineTo(px + Math.cos(a) * r, cy + Math.sin(a) * r).stroke({ width: lw * 1.2, color: 0xe0f8ff, alpha: 0.9 });
        }
      }
    };
    for (const c of world.colonists) enchMarks(c);
    for (const e of world.enemies) enchMarks(e);
    for (const a of world.animals) enchMarks(a);
  }

  /** 向きの矢印（マス (x,y) の、向いている側の縁に） */
  private drawArrow(og: Graphics, x: number, y: number, rot: number, color: number): void {
    const [dx, dy] = DIRS[rot];
    const cx = (x + 0.5 + dx * 0.62) * TILE, cy = (y + 0.5 + dy * 0.62) * TILE, a = TILE * 0.16;
    og.poly([cx + dx * a, cy + dy * a, cx - dy * a - dx * a * 0.3, cy + dx * a - dy * a * 0.3, cx + dy * a - dx * a * 0.3, cy - dx * a - dy * a * 0.3]).fill({ color });
  }
  /** 作業台の立ち位置（足あと） */
  private drawSpot(og: Graphics, x: number, y: number, color: number): void {
    const cx = (x + 0.5) * TILE, cy = (y + 0.5) * TILE, r = TILE * 0.09;
    og.rect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6).stroke({ width: 1.5, color, alpha: 0.9 });
    og.ellipse(cx - r * 1.3, cy + r * 0.4, r, r * 1.6).fill({ color, alpha: 0.9 });
    og.ellipse(cx + r * 1.3, cy - r * 0.4, r, r * 1.6).fill({ color, alpha: 0.9 });
  }

  /** 範囲のある魔晶（守りの魔晶・癒しの魔晶）の効く範囲を白い円で描く */
  private drawThingRange(og: Graphics, def: string, x: number, y: number, fw: number, fh: number, lw: number): void {
    const r = THING_BY_KEY[def]?.magic?.radius;
    if (!r) return;
    og.circle((x + fw / 2) * TILE, (y + fh / 2) * TILE, r * TILE).fill({ color: 0xffffff, alpha: 0.06 }).stroke({ width: lw * 1.2, color: 0xffffff, alpha: 0.85 });
  }

  /** 建築モード: 置く場所のプレビュー（置けるなら緑・置けないなら赤）と、作業台の立ち位置 */
  private drawBuildPreview(og: Graphics, lw: number): void {
    const game = this.game, w = game.world, tool = game.tool;
    this.ghost.visible = false;
    if (tool?.kind !== 'build') {
      for (const [x, y] of this.paintTiles) og.rect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4).fill({ color: 0x7cf29a, alpha: 0.35 });
      return;
    }
    const d = THING_BY_KEY[tool.def], rot = tool.rot ?? 0;
    // 再設置: 動かす家具をふちどり
    const moving = tool.moveId ? w.things.get(tool.moveId) : undefined;
    if (moving) {
      const [mw, mh] = footprint(moving.def, moving.rot);
      og.rect(moving.x * TILE, moving.y * TILE, mw * TILE, mh * TILE).stroke({ width: lw * 1.5, color: 0xffe066 });
    }
    // 今ある作業台の立ち位置（ここには物を置けない）
    for (const th of w.things.values()) {
      const s = w.workSpotOf(th);
      if (s !== null) this.drawSpot(og, ...w.xy(s), 0xffc04a);
    }
    const one = (x: number, y: number) => {
      const bad = !!(tool.moveId ? w.reinstallProblem(tool.moveId, x, y, rot) : w.placeProblem(tool.def, x, y, rot, tool.pack ? -1 : 0, tool.stuff));
      const col = bad ? 0xff5a4a : 0x7cf29a;
      const [fw, fh] = footprint(tool.def, rot);
      og.rect(x * TILE, y * TILE, fw * TILE, fh * TILE).fill({ color: col, alpha: 0.28 }).stroke({ width: lw * 1.5, color: col });
      if (d.workSpot) {
        const [dx, dy] = DIRS[rot];
        if (w.inBounds(x + dx, y + dy)) this.drawSpot(og, x + dx, y + dy, bad ? 0xff5a4a : 0xffe066);
      } else if (d.rotatable && !d.size) this.drawArrow(og, x, y, rot, 0xffe066);
    };
    for (const [x, y] of this.paintTiles) one(x, y);
    const p = game.pending;
    if (p && !this.paintTiles.length) {
      one(p.x, p.y);
      const [pw, ph] = footprint(tool.def, rot);
      this.drawThingRange(og, tool.def, p.x, p.y, pw, ph, lw);
      const key = this.thingKey({ id: 0, def: tool.def, x: p.x, y: p.y, rot, ...(tool.stuff ? { stuff: tool.stuff } : {}) } as Thing);
      const tex = T(key);
      const g = this.ghost;
      g.texture = tex;
      g.visible = true;
      g.rotation = 0;
      if (d.size) {
        const [fw, fh] = footprint(tool.def, rot);
        g.anchor.set(0);
        g.width = fw * TILE;
        g.height = fh * TILE;
        g.position.set(p.x * TILE, p.y * TILE);
      } else {
        g.anchor.set(0.5);
        g.width = TILE;
        g.height = (TILE * tex.height) / tex.width;
        g.rotation = d.rotatable ? (rot * Math.PI) / 2 : 0;
        g.position.set((p.x + 0.5) * TILE, (p.y + 0.5) * TILE);
      }
    }
  }

  /**
   * 引いて見ているとき、キャラを画面上で一定の大きさの丸に置き換える。
   * 戻り値は丸の濃さ（0 = 近景で丸なし、1 = 完全に丸）
   */
  private drawMarkers(): number {
    const g = this.markers.clear();
    const sc = this.cam.scale;
    const t = Math.max(0, Math.min(1, (MARKER_FROM - sc) / (MARKER_FROM - MARKER_FULL)));
    const unitAlpha = 1 - t;
    this.units.alpha = unitAlpha;
    this.units.visible = unitAlpha > 0.02;
    if (t <= 0) return 0;
    const w = this.game.world;
    const r = MARKER_PX / sc;
    const dot = (u: Colonist | Enemy | Visitor | Animal, color: number, down: boolean, small = false) => {
      const [x, y] = this.colonistPos(u);
      const rr = small ? r * 0.7 : r;
      g.circle(x, y, rr).fill({ color, alpha: t * (down ? 0.55 : 0.95) }).stroke({ width: 2 / sc, color: 0xffffff, alpha: t });
      if (down) g.moveTo(x - rr * 0.5, y - rr * 0.5).lineTo(x + rr * 0.5, y + rr * 0.5).stroke({ width: 2 / sc, color: 0xffffff, alpha: t });
    };
    for (const a of w.animals) dot(a, isHostileAnimal(w, a) ? 0xe0443a : 0x4fbf5a, !!a.downed, true);
    for (const v of w.visitors) dot(v, 0x4fbf5a, false);
    for (const e of w.enemies) {
      if (e.state === 'prisoner') dot(e, 0x4fbf5a, false);
      else dot(e, 0xe0443a, e.state === 'downed');
    }
    for (const c of w.colonists) {
      dot(c, 0x3a8ae8, c.downed);
      if (c.drafted) {
        const [x, y] = this.colonistPos(c);
        g.circle(x, y, r * 1.25).stroke({ width: 2 / sc, color: 0xffd34d, alpha: t });
      }
    }
    return t;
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
