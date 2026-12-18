import { fireImmune, ryujinTaken } from './ryujin';
import { affinityTaken, familiarLights, overlordTaken } from './majin';
import { pruneTide, type TideZone } from './moyo';
import { WORLDTREE_HP, elfGrowMult, findWorldTree, growWorldTree, pruneSprouts, worldTree, worldTreeGone, worldTreeStage, type Sprout } from './elf';
import { hoardSpoil, pruneHoards, type Hoard } from './nezumi';
import { STAND_INTERVAL, unstackPawns } from './stand';
import { indomitableReady, indomitableSave } from './human';
import { boostOf, cancelCast, migrateRaceJobs, normalizeMagic, type MagicState } from './magic';
import { Rng } from '../core/rng';
import { TICKS_PER_DAY, TICKS_PER_HOUR, darkness, darknessAt } from '../core/time';
import { GIVEN_NAMES, SPECIES, speciesBody } from '../data/species';
import { fixLook, rollLook } from './looks';
import { ROCKY, TERRAINS, TERRAIN_BY_KEY } from '../data/terrain';
import { DIRS, GRAVE_DAYS, THING_BY_KEY, bedHead, buildCat, footprint, fuelSpec, hasStuff, isEtDevice, isGridPart, maxHp, stuffOf, thingCost, thingName, thingPassCost, type ThingDef } from '../data/things';
import { AetherState, updateAether } from './aether';
import { STUFF_GROUP_BY_KEY, inStuffGroup, isStuffGroup, resolveCost, stuffGroupOf } from '../data/stuff';
import { buildInitialHome, expandHomeForThing, setHomeTiles } from './home';
import { CORPSE_BONES_DAYS, ITEM_BY_KEY, corpseStage, hasQuality, itemStuff, packKey, unpackDef } from '../data/items';
import { DEFAULT_PRIORITY, SKILLS, WORK_TYPES, defaultSchedule, type Priority, type SkillKey, type WorkType } from '../data/work';
import { TEMPLATE_BY_KEY } from '../data/templates';
import { CROP_BY_KEY, cropFertility, cropGrowthMult } from '../data/crops';
import { keyCat } from '../data/foods';
import { clearZoneTiles, migrateZones, paintZone, storeAllows, type Zone, type ZoneKind } from './zones';
import { CORPSE_ANIMAL, CORPSE_HUMAN, RECIPES, RECIPE_BY_KEY } from '../data/recipes';
import { billAllows, billOf, billsFromTargets, type Bill } from './bills';
import { GridMap, RARE_VEINS, decodeTiles, encodeTiles, generateMap } from './map';
import { findPath, type PathGrid } from './pathfind';
import { tickColonist, releaseJob } from './colonist';
import type { Colonist, CorpseInfo, Designation, ItemStack, Thing, ThingKeep } from './types';
import { dropAllInv, invAdd } from './inventory';
import { RESEARCH_BY_KEY } from '../data/research';
import { computeRooms } from './rooms';
import { autoRoofArea, withWalls, initRockRoofs, rebuildRoofTodo, roofSupportLost, tickRoofChecks } from './roof';
import { buildBeautyGrid, computeRoomStats, FILTH_MAX, FILTHS, OUTDOOR_FILTH_DAYS, type Filth, type FilthKind, type RoomStats } from './roomStats';
import { rollQuality } from '../data/quality';
import { artLevelFromId, bioFromId, fixPartnerGenders, hashGender, rollBio, tickBirthdays } from './bio';
import { CLIMATE_TARGET, outdoorTemp } from './climate';
import { initTame, populateWild, tickAnimal, tickWildlife, type Animal } from './animals';
import { allDefendersDown, dropStolen, enemyCorpse, isRaider, tickEnemy, type Enemy, type RaidGroup } from './enemies';
import { ENEMY_BY_KEY } from '../data/enemies';
import { ANIMAL_BY_KEY } from '../data/animals';
import { guardShot, hasLOS } from './combat';
import { addThought } from './colonist';
import { DOWN_PAIN, painBonus, healthDown, healthFromFrac, healthFromHp, injure, injureHealth, newHealth, PART_BY_KEY, partName, pickPart, shouldDown, syncHp, untended, type HitResult, type PartKey, type WoundKind } from './health';
import { gearFromKey, type Role } from '../data/gear';
import { dressStarter, emptyGear } from './apparel';
import { FACTIONS, FACTION_BY_KEY } from '../data/factions';
import { tickVisitor, type Visitor } from './visitors';
import { tickStoryteller } from './storyteller';
import { ADAPT_ON_DEATH, ADAPT_ON_WIPE, addAdaptation } from './wealth';
import { type PendingChoice, type Weather } from './events';
import { decayOpinions, onColonistDied } from './social';
import { rollTraits, romanceOk, traitDamageTakenMult } from './traits';
import { TRAIT_BY_KEY } from '../data/traits';

import { BIOME_BY_KEY, DEFAULT_BIOME } from '../data/biomes';
import { SKY_BY_KEY, SNOW_DEEP, SNOW_SPEED, SNOW_THIN, snowLevel } from '../data/weather';
import { FIRE_STEP, FireState, tickFires } from './fire';
import { tickHealing, type HealZone } from './healing';
import { guardMult } from './enchant';
import { tickAblaze } from './redmage';
import { tickFoxfire, type FoxLamp } from './kitsune';
import { dryadAbsorb, inShade, regrowVigor, tickNature, type GravityZone } from './nature';
import { SKY_STEP, SNOW_STEP, tickSky, tickSnow, type Sky } from './weather';
import { corpsePawn } from './revive';
import { frozen } from './chrono';
import { shieldAbsorb } from './blast';
import { tickTurrets, type Distortion } from './astro';
import { nineLivesReady, nineLivesSave, type Fuku } from './miao';
import { fortressEffect, stellarEffect } from '../data/spells';

/** 冷蔵（5℃以下: 傷む速さ半分）・冷凍（0℃以下: 傷まない） */
export const CHILL_TEMP = 5;
export const FREEZE_TEMP = 0;
/** 研究机での作業1tickあたりの研究ポイント（知識Lv5・ふつうの気分で） */
export const RESEARCH_PER_TICK = 1 / 70;
/** 始めの住人のうち、いちばん高い建設スキルの最低ライン（壁・床の必要スキル） */
export const START_CONSTRUCTION = 2;
export const SAVE_VERSION = 61;
/** この明るさ未満だと「暗い」（作業が少し遅く、気分が下がる） */
export const DARK_LIGHT = 0.3;
/** 屋外で明かりが灯り始める暗さ */
const LIGHT_ON_DARKNESS = 0.2;
/**
 * v50以前: 魔法設備は魔石を燃料にしていた → エーテル設備になったので魔石の残りを捨てる（梱包品・設計図の預かりも）。
 * 床だけのマスの解体指定は「床を剥がす」に（ふつうの解体では床を剥がさなくなった）
 */
function migrateAether(w: World): void {
  const noFuel = (def: string | null | undefined) => !fuelSpec(THING_BY_KEY[def ?? '']);
  const dropKeep = (s: { def: string; keep?: ThingKeep } | null | undefined) => {
    if (!s?.keep || s.keep.fuel === undefined || !noFuel(unpackDef(s.def))) return;
    delete s.keep.fuel;
    if (!Object.keys(s.keep).length) delete s.keep;
  };
  for (const th of w.things.values()) {
    if (th.fuel !== undefined && noFuel(th.def)) delete th.fuel;
    if (th.bp?.held?.fuel !== undefined && noFuel(th.bp.held.def)) delete th.bp.held.fuel;
    if (th.bp?.keep?.fuel !== undefined && noFuel(th.def)) delete th.bp.keep.fuel;
  }
  for (const s of w.items.values()) dropKeep(s);
  for (const c of w.colonists) for (const s of [c.carry, ...(c.inv ?? [])]) dropKeep(s);
  for (const [i, t] of w.designations) if (t === 'deconstruct' && !w.mainAt(i) && !w.rugAt(i) && w.floorAt(i)) w.designations.set(i, 'unfloor');
}

/** 指定が、ある層の物に向いているか（その物がなくなったら指定も消す） */
function designationHits(des: Designation, layer: ThingDef['layer']): boolean {
  if (des === 'deconduit') return layer === 'conduit';
  if (des === 'unfloor') return layer === 'floor';
  if (des === 'cut' || des === 'mine') return layer === 'main';
  return layer !== 'floor';
}
/** 屋外の明かりが1日のうち灯っている割合 */
export const NIGHT_LIGHT_SHARE = (() => {
  let on = 0;
  for (let k = 0; k < 96; k++) if (darkness(k / 96) > LIGHT_ON_DARKNESS) on++;
  return on / 96;
})();

/** 植物が育つ速さ（気温）: 0℃以下で止まり、10〜35℃で最大、暑すぎると鈍る */
export function growthTempFactor(t: number): number {
  if (t <= 0) return 0;
  if (t < 10) return t / 10;
  if (t <= 35) return 1;
  return Math.max(0.3, 1 - (t - 35) / 10);
}

export interface SaveData {
  version: number;
  savedAt: number;
  seed: number;
  tick: number;
  rngState: number;
  map: { width: number; height: number; tiles: string };
  colonists: Colonist[];
  nextId: number;
  things?: Thing[];
  items?: [number, ItemStack][];
  designations?: [number, Designation][];
  zones?: Zone[];
  nextZoneId?: number;
  /** v14以前 */
  stockpile?: number[];
  fields?: [number, string][];
  noSow?: number[];
  /** v47以前: 目標数（→ 生産管理の注文） */
  cookTargets?: Record<string, number>;
  cookPaused?: string[];
  /** 生産管理（v48〜） */
  bills?: Bill[];
  nextBillId?: number;
  animals?: Animal[];
  research?: ResearchState;
  pasture?: number[];
  nextStrayAt?: number;
  roomTemps?: [number, number][]; // [タイル, 温度]（部屋ごとの代表タイル）
  enemies?: Enemy[];
  raidGroups?: Record<number, RaidGroup>;
  /** v31以前: 次の襲撃（v32で nextThreatAt に） */
  nextRaidAt?: number;
  /** 語り部: 次の脅威の番（v32〜） */
  nextThreatAt?: number;
  /** 適応（v33〜） */
  adaptation?: number;
  factions?: Record<string, FactionState>;
  visitors?: Visitor[];
  pendingEvents?: PendingChoice[];
  nextEventAt?: number;
  weather?: Weather | null;
  biome?: string;
  /** 汚れ [タイル, 汚れ]（v20〜） */
  filth?: [number, Filth][];
  /** 次に獲物の群れが現れる tick（v21〜22。v23で nextWildAt に） */
  nextGameAt?: number;
  /** 野生の動物: 次に出入りを見る tick・今日の数の目安・その日（v23〜） */
  nextWildAt?: number;
  wildTarget?: number;
  wildDay?: number;
  /** v47以前: 料理に人肉を使うか（→ 注文の材料の許可） */
  humanMeatCooking?: boolean;
  /** コロニーゾーン（1マス1バイトの base64）・自動拡張（v30〜） */
  homeArea?: string;
  autoHome?: boolean;
  /** 屋根（0なし・1屋根・2薄い岩盤・3厚い岩盤）と屋根ゾーン（1張る・2外す）。1マス1バイトの base64（v61〜） */
  roof?: string;
  roofArea?: string;
  /** 傷ついた自然の壁の耐久度 [タイル, 耐久度]（v30〜） */
  rockHp?: [number, number][];
  /** v31: 天気・積雪（0..100 を1マス1バイト、base64）・火事 [マス, 勢い, 燃え尽きの蓄積] */
  sky?: Sky;
  snow?: string;
  fires?: [number, number, number][];
  /** 回復の輪（v37〜） */
  healZones?: HealZone[];
  /** 重力の場（v38〜） */
  gravityZones?: GravityZone[];
  /** ディストーション（v42〜） */
  distortion?: Distortion | null;
  /** 福招き（v55〜） */
  fuku?: Fuku;
  /** 狐火灯（v56〜） */
  foxLamps?: FoxLamp[];
  /** 蓄え（v57〜） */
  hoards?: Hoard[];
  /** 水域（v58〜） */
  tideZones?: TideZone[];
  /** 芽吹きの地（v60〜） */
  sprouts?: Sprout[];
}

export interface FactionState {
  goodwill: number;
  callReadyAt: number;
}

function initialFactions(): Record<string, FactionState> {
  return Object.fromEntries(FACTIONS.map((f) => [f.key, { goodwill: f.start, callReadyAt: 0 }]));
}

/** 攻撃の見た目（保存しない） */
export interface Effect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** fire/frost: 範囲の炎・冷気・bolt: 雷・beam: 光の槍・blink: 瞬間移動・heal: 回復の光・earth: 土けむり・grow: 芽吹き・dryad: 植物からの光・summon: 召喚の魔法陣・pull: 引き寄せの渦・breath: 竜の炎の息・necro: 死体が起きる闇・curse: 呪いの範囲・burst: 屍の爆発・seal: 魔法封じの印・deathless: 不死身の骨の光・time: 時計の輪（時空術）・warp: ワープの門・shield: 祈りの光の膜・bind: 念じるの鎖・explosion: エクスプロージョン・star: 占い/タレットのきらめき（r<0 は悪い結果）・starray: 空からの光線・laser: タレットのレーザー・meteor: 隕石・distortion: 星の巡りのゆがみ・imbue: エンチャントの追加ダメージの火花・charge: チャージアタックの軌跡・slash: マナスラッシュの斬撃・shout: エグゾーションの一喝の波・rescue: レスキューオーダーの手当ての光・drain: ドレインスラストの吸い取る赤い光・portal: カオスポータルの門・skip: ライトスキップの光の軌跡・flash: フラッシュエッジの連撃・luminous: ルミナスブレイクの光・ray: レイスラストの光の斬撃 */
  kind: Role | 'guard' | 'trap' | 'spell' | 'fire' | 'frost' | 'bolt' | 'beam' | 'blink' | 'heal' | 'earth' | 'grow' | 'dryad' | 'summon' | 'pull' | 'breath' | 'necro' | 'curse' | 'burst' | 'seal' | 'deathless' | 'time' | 'warp' | 'shield' | 'bind' | 'explosion' | 'star' | 'starray' | 'laser' | 'meteor' | 'distortion' | 'imbue' | 'charge' | 'slash' | 'cannon' | 'parry' | 'knock' | 'leap' | 'holy' | 'shadow' | 'shadowslash' | 'hand' | 'assassin' | 'shout' | 'rescue' | 'drain' | 'portal' | 'skip' | 'flash' | 'luminous' | 'ray' | 'foxfire' | 'bewitch' | 'hop' | 'moonarrow' | 'moon' | 'pounce' | 'howl' | 'tide' | 'whirl' | 'rain' | 'wave' | 'demon' | 'demonfire' | 'flight' | 'flame' | 'tail' | 'skyfall';
  until: number;
  /** spell・fire・frost: 輪・範囲の半径（マス） */
  r?: number;
}

export interface ResearchState {
  done: string[];
  current: string | null;
  progress: Record<string, number>;
}

type MagicEffect = NonNullable<ThingDef['magic']>['effect'];

const PLANT_INTERVAL = 60;
const GUARD_COOLDOWN = 80;
const SPROUT_TRIES = 6; // 1時間あたりに芽吹きを試すマス数
const ROOM_INTERVAL = 250;

/** ゲーム状態（描画に依存しない純粋データ＋ルール） */
export class World implements PathGrid {
  tick = 6 * TICKS_PER_HOUR;
  colonists: Colonist[] = [];
  nextId = 1;
  things = new Map<number, Thing>();
  mainGrid: Int32Array;
  /** 絨毯（床の上・家具の下）。1マスに1枚 */
  rugGrid: Int32Array;
  floorGrid: Int32Array;
  /** 魔導線（壁や家具の下にも置ける） */
  conduitGrid: Int32Array;
  /** エーテル網（セーブには持たない。src/sim/aether.ts） */
  aether: AetherState;
  items = new Map<number, ItemStack>();
  designations = new Map<number, Designation>();
  /** ゾーン（備蓄所・農業ゾーン・放牧地）。zoneGrid: マス → ゾーンID（0 はなし） */
  zones = new Map<number, Zone>();
  zoneGrid: Int32Array;
  nextZoneId = 1;
  /** コロニーゾーン（1 = 含む）。掃除・自動修理の範囲。src/sim/home.ts */
  homeArea: Uint8Array;
  homeVersion = 0;
  /** 建築・ゾーンを置いたときにコロニーゾーンを自動で広げる */
  autoHome = true;
  /** 屋根（マスごと。src/sim/roof.ts の ROOF_*）。roofVersion は変わると上がる（部屋の計算し直し） */
  roof: Uint8Array;
  roofVersion = 0;
  /** 屋根ゾーン（1 = 屋根を張る・2 = 屋根を外す）。ふだんは見えない */
  roofArea: Uint8Array;
  roofAreaVersion = 0;
  /** 屋根の仕事があるマス（屋根ゾーン・取り外しゾーンから作り直せるので保存しない） */
  roofTodo = new Set<number>();
  /** 屋根の支えがなくなったかもしれない場所（step で調べる） */
  roofChecks: number[] = [];
  /** 壁で囲まれた領域（部屋の計算と一緒に作る）と、自動の屋根ゾーンを置いたときの囲まれ方 */
  private enclosedOf: Int32Array = new Int32Array(0);
  private prevEnclosed: Int32Array | null = null;
  private autoRoofAt = -1;
  /** 傷ついた自然の壁（岩山・鉱脈）の耐久度。満タンのマスは持たない */
  rockHp = new Map<number, number>();
  /** 生産管理: 注文のキュー（上から順に作る。src/sim/bills.ts） */
  bills: Bill[] = [];
  nextBillId = 1;
  /** 予約: キー → 住人ID（ジョブから再構築できるので保存しない） */
  reservations = new Map<string, number>();
  animals: Animal[] = [];
  research: ResearchState = { done: [], current: null, progress: {} };
  /** 野生の動物: 次に出入りを見る tick（1時間ごと。Infinity で止まる） */
  nextWildAt = TICKS_PER_HOUR;
  /** 今日の野生の動物の数の目安と、その日 */
  wildTarget = 0;
  wildDay = -1;
  /** 部屋（壁などの変化で再計算） */
  structureVersion = 0;
  private roomsVersion = -1;
  private roomOf: Int32Array = new Int32Array(0);
  roomSizes = new Map<number, number>();
  roomTemps = new Map<number, number>();
  /** 稼働中の魔法設備（60tickごとに更新） */
  activeMagic: Record<MagicEffect, Thing[]> = { light: [], climate: [], growth: [], heal: [], guard: [], forge: [], bench: [] };
  // ---- 戦闘 ----
  enemies: Enemy[] = [];
  raidGroups: Record<number, RaidGroup> = {};
  /** 語り部: 次の脅威の番（src/sim/storyteller.ts） */
  nextThreatAt = 4.5 * TICKS_PER_DAY;
  /** 適応: 大きな被害のあと脅威ポイントを下げる割合（src/sim/wealth.ts） */
  adaptation = 0;
  effects: Effect[] = [];
  /** 回復の輪（ヒーリングサークル） */
  healZones: HealZone[] = [];
  /** 重力の場（グラビティ） */
  gravityZones: GravityZone[] = [];
  /** ディストーション（占星術士。良い出来事が起きやすい。src/sim/astro.ts） */
  distortion: Distortion | null = null;
  /** 福招き（招き猫人。良い出来事が起きやすく、品質が上がる。src/sim/miao.ts） */
  fuku?: Fuku;
  /** 狐火灯（狐火。燃料のいらない明かり。src/sim/kitsune.ts） */
  foxLamps: FoxLamp[] = [];
  /** 蓄え（齧歯奉公。src/sim/nezumi.ts） */
  hoards: Hoard[] = [];
  /** 水域（暗海の闘士。src/sim/moyo.ts） */
  tideZones: TideZone[] = [];
  /** 芽吹きの地（大地の智慧。src/sim/elf.ts） */
  sprouts: Sprout[] = [];
  /** 世界樹の Thing の id（セーブには入れず、読み込みで探し直す） */
  worldTreeId?: number;
  /** 襲撃開始の通知（ゲーム速度を落とすなど） */
  onRaid: (msg: string) => void = () => {};
  // ---- 外交・イベント（M4b） ----
  factions: Record<string, FactionState> = initialFactions();
  visitors: Visitor[] = [];
  pendingEvents: PendingChoice[] = [];
  nextEventAt = 2 * TICKS_PER_DAY;
  /** 寒波・熱波（気温の一時的な変化） */
  weather: Weather | null = null;
  /** 天気（晴れ・雨・霧雨・暴風雨・雷雨・雪）。src/sim/weather.ts */
  sky: Sky = { kind: 'clear', until: 14 * TICKS_PER_HOUR };
  /** 積雪 0..100（屋根のないマスに積もる）。snowVersion は薄雪/深雪の段階が変わると上がる */
  snow: Float32Array;
  snowVersion = 0;
  snowAny = false;
  /** 火事（マス → 火）。src/sim/fire.ts */
  fires: FireState;
  /** 落雷の跡（描画用。保存しない） */
  strikes: { i: number; at: number }[] = [];
  /** 開拓地のバイオーム */
  biome = DEFAULT_BIOME;
  /** 目立つお知らせ（画面に一時表示＋ログ） */
  onNotice: (text: string) => void = () => {};
  onResearchDone: (key: string) => void = () => {};
  onTradeReady: (visitorId: number) => void = () => {};
  /** 汚れ（マス → 汚れ）。変わると decorVersion が上がる */
  filth = new Map<number, Filth>();
  /** 美しさ・富などに効く変化（設置物・床・汚れ）のカウンタ */
  decorVersion = 0;
  private statsKey = '';
  private statsAt = -Infinity;
  private beautyCache: Float32Array = new Float32Array(0);
  private roomStatsCache = new Map<number, RoomStats>();
  /** 描画用の変更カウンタ */
  version = 0;
  terrainVersion = 0;
  onLog: (text: string) => void = () => {};

  readonly width: number;
  readonly height: number;
  /** マップの広さ（100×100 を1とした面積の比）。野生の動物の数・草木の芽吹きを広さに合わせる */
  get areaScale(): number {
    return (this.width * this.height) / 10000;
  }

  constructor(public seed: number, public map: GridMap, public rng: Rng) {
    this.width = map.width;
    this.height = map.height;
    const n = map.width * map.height;
    this.mainGrid = new Int32Array(n);
    this.rugGrid = new Int32Array(n);
    this.floorGrid = new Int32Array(n);
    this.conduitGrid = new Int32Array(n);
    this.aether = new AetherState(n);
    this.zoneGrid = new Int32Array(n);
    this.homeArea = new Uint8Array(n);
    this.roof = new Uint8Array(n);
    this.roofArea = new Uint8Array(n);
    this.snow = new Float32Array(n);
    this.fires = new FireState(n);
  }

  // ---------- 生成 ----------
  static create(seed: number, biome = DEFAULT_BIOME, size = 100): World {
    const w = new World(seed, generateMap(seed, size, size, biome), new Rng(seed ^ 0x9e3779b9));
    w.biome = biome;
    initRockRoofs(w);
    w.prevEnclosed = new Int32Array(w.width * w.height);
    const cx = Math.floor(w.width / 2), cy = Math.floor(w.height / 2);
    w.populatePlants(cx, cy);
    const names = [...GIVEN_NAMES];
    for (let i = 0; i < 3; i++) {
      const [x, y] = w.findWalkableNear(cx, cy);
      const name = names.splice(w.rng.int(names.length), 1)[0];
      const c = newColonist(w, name, SPECIES[i % SPECIES.length].key, x, y);
      c.thoughts.push({ key: 'newColony', until: w.tick + 3 * 60000 });
      w.colonists.push(c);
    }
    // 壁・床（建設Lv2）を建てられる住人が必ず1人いるように（乱数は使わない）
    if (w.bestSkill('construction') < START_CONSTRUCTION) {
      const best = w.colonists.reduce((m, c) => (c.skills.construction.level > m.skills.construction.level ? c : m));
      best.skills.construction.level = START_CONSTRUCTION;
    }
    w.dropItem(cx + 2, cy, 'wood', 80);
    w.dropItem(cx + 2, cy + 2, 'stone', 20);
    w.dropItem(cx - 2, cy, 'berry', 40);
    w.dropItem(cx - 2, cy + 2, 'manastone', 10);
    w.dropItem(cx + 4, cy + 2, 'silver', 150);
    let k = 0;
    for (const [def, n] of Object.entries(BIOME_BY_KEY[biome]?.extra ?? {})) w.dropItem(cx - 4, cy - 2 + 2 * k++, def, n);
    populateWild(w);
    return w;
  }

  /** 食べ物が傷む。0℃以下では止まり、寒いと遅く、屋根の下は少し遅い。age が1で腐ってなくなる */
  spoilRate(i: number): number {
    const t = this.tempAt(i);
    const k = this.hoards.length ? hoardSpoil(this, i % this.map.width, Math.floor(i / this.map.width)) : 1; // 蓄え
    return (t <= FREEZE_TEMP ? 0 : t <= CHILL_TEMP ? 0.5 : 1) * k;
  }
  private spoilFood(): void {
    const rotten: Record<string, number> = {};
    const age = (s: ItemStack, i: number) => {
      const days = ITEM_BY_KEY[s.def].spoilDays;
      if (!days) return false;
      s.age = (s.age ?? 0) + (ROOM_INTERVAL * this.spoilRate(i)) / (days * TICKS_PER_DAY);
      return s.age >= 1;
    };
    for (const [i, s] of this.items) {
      if (s.keep?.corpse) this.rotCorpse(s.keep.corpse, i);
      if (!age(s, i)) continue;
      this.items.delete(i);
      rotten[s.def] = (rotten[s.def] ?? 0) + s.count;
      this.version++;
    }
    for (const c of this.colonists) {
      if (c.carry?.keep?.corpse) this.rotCorpse(c.carry.keep.corpse, this.idx(c.x, c.y));
      if (c.carry && age(c.carry, this.idx(c.x, c.y))) {
        rotten[c.carry.def] = (rotten[c.carry.def] ?? 0) + c.carry.count;
        c.carry = null;
      }
      // インベントリの食べ物も傷む
      if (c.inv) {
        for (const st of [...c.inv]) {
          if (st.keep?.corpse) this.rotCorpse(st.keep.corpse, this.idx(c.x, c.y));
          if (!age(st, this.idx(c.x, c.y))) continue;
          rotten[st.def] = (rotten[st.def] ?? 0) + st.count;
          c.inv.splice(c.inv.indexOf(st), 1);
        }
        if (!c.inv.length) delete c.inv;
      }
    }
    const list = Object.entries(rotten).map(([d, n]) => `${ITEM_BY_KEY[d].name}×${n}`);
    if (list.length) this.onLog(`🦠 ${list.join('・')}が腐ってしまった`);
  }

  /** 死体が傷む（新鮮 → 2日で腐敗 → 15日で白骨。0℃以下では止まり、5℃以下なら半分の速さ） */
  private rotCorpse(k: CorpseInfo, i: number): void {
    if (k.rot >= CORPSE_BONES_DAYS) return;
    const before = corpseStage(k.rot);
    k.rot = Math.min(CORPSE_BONES_DAYS, k.rot + (ROOM_INTERVAL * this.spoilRate(i)) / TICKS_PER_DAY);
    if (corpseStage(k.rot) !== before) this.version++;
  }
  /** 死体を置く（name: 住人・敵の名前） */
  dropCorpse(x: number, y: number, def: string, name?: string, rot = 0, who?: Pick<CorpseInfo, 'look' | 'species' | 'colonist' | 'pawn'>): void {
    if (!ITEM_BY_KEY[def]) return;
    const corpse: CorpseInfo = { rot, ...who };
    if (name) corpse.name = name;
    this.dropItem(x, y, def, 1, 0, 0, { corpse });
  }
  /** 材料 k として使えるアイテムか（人肉はお肉の代わり〔設定しだい〕、解体には新鮮で指示のない死体） */
  ingredientFits(k: string, s: { def: string; keep?: ThingKeep }, stuff?: string): boolean {
    // 梱包した家具は材質も合っているもの（stuff: 設置の設計図の材質）
    if (s.def === k) return stuff === undefined || !unpackDef(k) || itemStuff(s) === stuff;
    if (isStuffGroup(k)) return inStuffGroup(k, s.def);
    const d = ITEM_BY_KEY[s.def];
    if (!d) return false;
    if (k === CORPSE_ANIMAL || k === CORPSE_HUMAN) {
      const c = s.keep?.corpse;
      return !!d.corpse && d.corpse.kind === (k === CORPSE_HUMAN ? 'human' : 'animal') && !!c && !c.order && corpseStage(c.rot) === 'fresh';
    }
    const cat = keyCat(k);
    return cat ? d.foodCat === cat : d.ingredientOf === k;
  }
  /** マップ上の材料で ingredients がそろうか（決まった材料を先に、分類の材料は残りから数える） */
  canMake(ingredients: Record<string, number>, allow?: (group: string, item: string) => boolean): boolean {
    if (stuffGroupOf(ingredients)) return this.pickStuff(ingredients, allow) !== null;
    const left = new Map<ItemStack, number>();
    for (const [k, n] of sortIngredients(ingredients)) {
      let need = n;
      for (const s of this.items.values()) {
        if (need <= 0) break;
        if (s.forbid || !this.ingredientFits(k, s) || (allow && !allow(k, s.def))) continue;
        const have = left.get(s) ?? s.count;
        const take = Math.min(have, need);
        left.set(s, have - take);
        need -= take;
      }
      if (need > 0) return false;
    }
    return true;
  }
  /**
   * 素材グループの材料に使う素材を決める（グループの中の1種類だけで数をそろえる）。
   * そろう素材のうち在庫のいちばん多いもの。そろわなければ null
   */
  pickStuff(ingredients: Record<string, number>, allow?: (group: string, item: string) => boolean): string | null {
    const g = stuffGroupOf(ingredients);
    if (!g) return null;
    let best: string | null = null, bestN = -1;
    for (const m of STUFF_GROUP_BY_KEY[g].members) {
      if (allow && !allow(g, m)) continue;
      if (!this.canMake(resolveCost(ingredients, m))) continue;
      const n = this.countIngredient(m);
      if (n > bestN) (best = m), (bestN = n);
    }
    return best;
  }
  /** 材料として使える数（予約・指示のあるものも含む） */
  countIngredient(k: string): number {
    let n = 0;
    for (const s of this.items.values()) if (!s.forbid && this.ingredientFits(k, s)) n += s.count;
    return n;
  }
  /** 住人のなかでいちばん高いスキルのレベル（必要スキルを満たす人がいるかの表示用） */
  bestSkill(skill: SkillKey): number {
    let n = 0;
    for (const c of this.colonists) n = Math.max(n, c.skills[skill]?.level ?? 0);
    return n;
  }
  /**
   * 作業台の作業を中止する: 運び込んだ材料をその場に降ろし、その注文を一時停止する
   * （止めないとすぐ同じ注文を始めるため。生産管理で再開できる）。作業中の住人は次の判断で別の仕事へ
   */
  cancelCraft(th: Thing): void {
    const cr = th.craft;
    if (!cr) return;
    const b = cr.bill ? this.bills.find((x) => x.id === cr.bill) : undefined;
    if (b) b.paused = true;
    this.dropCraftContents(th);
    this.version++;
  }
  /** 作業台の作りかけ（材料・解体中の死体）をその場に落とす */
  dropCraftContents(th: Thing): void {
    const cr = th.craft;
    if (!cr) return;
    for (const [k, n] of Object.entries(cr.delivered)) if (n > 0 && !ITEM_BY_KEY[k]?.corpse) this.dropItem(th.x, th.y, k, n);
    if (cr.corpse) this.dropItem(th.x, th.y, cr.corpse.def, 1, 0, 0, cr.corpse.keep);
    th.craft = undefined;
  }
  /** お墓の中身は1年で土に還る（お墓はまた使える） */
  private decayGraves(): void {
    for (const th of this.things.values()) {
      if (!th.buried || this.tick - th.buried.at < GRAVE_DAYS * TICKS_PER_DAY) continue;
      this.onLog(`⚰ ${th.buried.name}のお墓の中は土に還った（お墓はまた使える）`);
      delete th.buried;
      this.version++;
    }
  }

  /** 自然に木や茂みが芽吹く（1時間ごとに何マスか試す）。混みすぎている所には生えない */
  private sproutPlants(): void {
    const T = TERRAIN_BY_KEY;
    const B = BIOME_BY_KEY[this.biome] ?? BIOME_BY_KEY[DEFAULT_BIOME];
    const tries = Math.round(SPROUT_TRIES * this.areaScale);
    for (let k = 0; k < tries; k++) {
      const i = this.rng.int(this.width * this.height);
      const r = this.rng.next();
      const t = this.map.tiles[i];
      const open = t === T.grass.id || t === T.soil.id || t === T.snow.id;
      let def: string | null = null;
      if (t === T.forest.id) def = r < 0.5 ? 'tree' : r < 0.62 ? 'bush' : null;
      else if (open) def = r < 0.05 * B.trees ? 'tree' : r < 0.05 * B.trees + 0.04 * B.bushes ? 'bush' : null;
      else if (t === T.sand.id) def = r < 0.006 * B.trees ? 'tree' : null;
      if (!def || !this.canSprout(i, t === T.forest.id ? 4 : 2)) continue;
      const [x, y] = this.xy(i);
      this.addThing(def, x, y, def === 'bush' ? { mature: 0, growth: 0 } : { mature: 0 });
    }
  }
  private canSprout(i: number, maxNear: number): boolean {
    if (this.mainGrid[i] || this.floorGrid[i] || this.rugGrid[i] || this.conduitGrid[i] || this.items.has(i) || this.zoneGrid[i]) return false;
    if (this.designations.has(i) || this.roomAt(i) || this.roof[i] || growthTempFactor(this.tempAt(i)) <= 0) return false;
    if (this.colonists.some((c) => this.idx(c.x, c.y) === i)) return false;
    const [x, y] = this.xy(i);
    let near = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && this.inBounds(x + dx, y + dy)) {
        const m = this.mainAt(this.idx(x + dx, y + dy));
        if (m) {
          if (THING_BY_KEY[m.def].category !== 'plant') return false; // 建物のそばには生えない
          near++;
        }
      }
    }
    return near < maxNear;
  }

  private populatePlants(cx: number, cy: number): void {
    const T = TERRAIN_BY_KEY;
    const B = BIOME_BY_KEY[this.biome] ?? BIOME_BY_KEY[DEFAULT_BIOME];
    const tr = B.trees, bu = B.bushes;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (Math.hypot(x - cx, y - cy) < 5) continue;
        const t = this.map.get(x, y);
        const r = this.rng.next();
        const open = t === T.grass.id || t === T.soil.id || t === T.snow.id;
        if (t === T.forest.id && r < 0.7 * Math.min(1, tr + 0.3)) this.addThing('tree', x, y);
        else if (open && r < 0.035 * tr) this.addThing('tree', x, y);
        else if (t === T.sand.id && r < 0.004 * tr) this.addThing('tree', x, y);
        else if ((t === T.grass.id || t === T.snow.id) && r > 0.9 && r < 0.9 + 0.025 * bu) this.addThing('bush', x, y, { growth: this.rng.next() });
        else if (t === T.forest.id && r > 0.8 && r < 0.8 + 0.06 * bu) this.addThing('bush', x, y, { growth: this.rng.next() });
      }
    }
  }

  // ---------- 座標 ----------
  idx(x: number, y: number): number {
    return y * this.width + x;
  }
  xy(i: number): [number, number] {
    return [i % this.width, (i / this.width) | 0];
  }
  inBounds(x: number, y: number): boolean {
    return this.map.inBounds(x, y);
  }

  /** PathGrid: 通行コスト（0 = 不可） */
  cost(i: number): number {
    const t = TERRAINS[this.map.tiles[i]];
    if (!t.passable) return 0;
    let c = t.moveCost;
    const m = this.mainGrid[i];
    if (m) {
      const th = this.things.get(m)!;
      if (!th.bp) {
        const d = THING_BY_KEY[th.def];
        if (d.blocks) return 0;
        c *= d.onWall ? thingPassCost(th.def, stuffOf(th)) : d.passCost;
      }
    }
    const f = this.floorGrid[i];
    if (f && !this.things.get(f)!.bp) c *= THING_BY_KEY[this.things.get(f)!.def].passCost;
    // 積雪: 薄雪で移動の速さ75%・深雪で50%
    const sn = this.snow[i];
    if (sn >= SNOW_THIN) c /= sn >= SNOW_DEEP ? SNOW_SPEED.deep : SNOW_SPEED.thin;
    return c;
  }
  /** 積雪を変える（薄雪/深雪の段階が変わったら描画を更新） */
  setSnow(i: number, v: number): void {
    const before = this.snow[i];
    this.snow[i] = v;
    if (v) this.snowAny = true;
    if (snowLevel(before) !== snowLevel(v)) this.snowVersion++;
  }
  walkable(i: number): boolean {
    return this.cost(i) > 0;
  }
  /** 完成したドアがあるマス */
  isDoor(i: number): boolean {
    const m = this.mainGrid[i];
    if (!m) return false;
    const th = this.things.get(m)!;
    return !th.bp && th.def === 'door';
  }
  /** doors=false なら完成したドアを通れない（敵対者・野生動物） */
  canStep(i: number, doors = true): boolean {
    return this.cost(i) > 0 && (doors ? !this.isForbiddenDoor(i) : !this.isDoor(i));
  }
  /** 禁止されたドアを通れないグリッド（住人・家畜など） */
  private allowGrid: PathGrid = {
    width: 0,
    height: 0,
    cost: (i: number) => {
      const c = this.cost(i);
      return c > 0 && this.isForbiddenDoor(i) ? 0 : c;
    },
  };
  private noDoorGrid: PathGrid = {
    width: 0,
    height: 0,
    cost: (i: number) => (this.isDoor(i) ? 0 : this.cost(i)),
  };
  /**
   * 地形だけで見た「つながっている陸地」の番号（0 = 通れない地形）。地形が変わったら作り直す。
   * 壁や扉は無視するので、ここで別の陸地なら（壁があってもなくても）絶対にたどり着けない
   */
  private landOf = new Int32Array(0);
  private landKey = -1;
  private ensureLand(): Int32Array {
    if (this.landKey === this.terrainVersion && this.landOf.length === this.width * this.height) return this.landOf;
    const W = this.width, H = this.height, N = W * H;
    const tiles = this.map.tiles;
    const pass = TERRAINS.map((t) => t.passable);
    const land = new Int32Array(N);
    const stack: number[] = [];
    let id = 0;
    for (let s = 0; s < N; s++) {
      if (land[s] || !pass[tiles[s]]) continue;
      land[s] = ++id;
      stack.push(s);
      while (stack.length) {
        const i = stack.pop()!;
        const x = i % W, y = (i / W) | 0;
        // 8方向（角抜けの禁止は無視して広めにつなぐ。ここは「絶対に無理」の判定だけに使う）
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const n = ny * W + nx;
            if (land[n] || !pass[tiles[n]]) continue;
            land[n] = id;
            stack.push(n);
          }
        }
      }
    }
    this.landOf = land;
    this.landKey = this.terrainVersion;
    return land;
  }
  /** 地形の上で from から to（adjacent なら to の8近傍）へ行ける見込みがあるか */
  private sameLand(from: number, to: number, adjacent: boolean): boolean {
    const land = this.ensureLand();
    const a = land[from];
    if (!a) return true; // 通れない地形の上にいる（掘った直後など）: 判定しない
    if (land[to] === a) return true;
    if (!adjacent) return false;
    const [x, y] = this.xy(to);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (this.inBounds(x + dx, y + dy) && land[this.idx(x + dx, y + dy)] === a) return true;
    }
    return false;
  }
  path(from: number, to: number, adjacent: boolean, doors = true): number[] | null {
    // 別の陸地へは探さずにあきらめる（広いマップで、行けない所を全部探して重くならないように）
    if (from !== to && !this.sameLand(from, to, adjacent)) return null;
    if (doors) {
      this.allowGrid.width = this.width;
      this.allowGrid.height = this.height;
      return findPath(this.allowGrid, from, to, adjacent);
    }
    this.noDoorGrid.width = this.width;
    this.noDoorGrid.height = this.height;
    return findPath(this.noDoorGrid, from, to, adjacent);
  }

  findWalkableNear(cx: number, cy: number): [number, number] {
    for (let r = 0; r < 30; r++) {
      for (let i = 0; i < 24; i++) {
        const x = cx + this.rng.int(r * 2 + 1) - r, y = cy + this.rng.int(r * 2 + 1) - r;
        if (this.inBounds(x, y) && this.walkable(this.idx(x, y))) return [x, y];
      }
    }
    return [cx, cy];
  }

  // ---------- Thing ----------
  addThing(def: string, x: number, y: number, extra: Partial<Thing> = {}): Thing {
    const d = THING_BY_KEY[def];
    const th: Thing = { id: this.nextId++, def, x, y, ...extra };
    this.things.set(th.id, th);
    const g = this.grid(d);
    for (const i of this.tilesOf(th)) g[i] = th.id;
    if (!th.bp && (d.category === 'structure' || d.holdsRoof)) this.structureVersion++;
    this.touchAether(d);
    this.decorVersion++;
    this.version++;
    return th;
  }
  /** 物が占めるマス（大きい家具は複数） */
  tilesOf(th: { def: string; x: number; y: number; rot?: number }): number[] {
    const [fw, fh] = footprint(th.def, th.rot);
    if (fw === 1 && fh === 1) return [this.idx(th.x, th.y)];
    const out: number[] = [];
    for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) if (this.inBounds(th.x + dx, th.y + dy)) out.push(this.idx(th.x + dx, th.y + dy));
    return out;
  }
  /** 向きを1つ回す（大きい物は回した先が空いていれば）。成功したら true */
  rotateThing(th: Thing): boolean {
    const d = THING_BY_KEY[th.def];
    if (!d.rotatable) return false;
    // 次の向きがふさがっていれば、その次の向きを試す
    let rot = th.rot ?? 0;
    for (let k = 0; k < 3; k++) {
      rot = (rot + 1) % 4;
      if (!this.placeProblem(th.def, th.x, th.y, rot, th.id)) break;
      if (k === 2) return false;
    }
    const g = this.grid(d);
    for (const i of this.tilesOf(th)) if (g[i] === th.id) g[i] = 0;
    th.rot = rot;
    for (const i of this.tilesOf(th)) g[i] = th.id;
    this.version++;
    return true;
  }
  removeThing(id: number): void {
    const th = this.things.get(id);
    if (!th) return;
    const d = THING_BY_KEY[th.def];
    const g = this.grid(d);
    for (const i of this.tilesOf(th)) {
      if (g[i] === id) g[i] = 0;
      const des = this.designations.get(i);
      if (des && designationHits(des, d.layer)) this.designations.delete(i);
    }
    this.things.delete(id);
    if (th.def === 'worldtree') worldTreeGone(this, th);
    this.touchAether(d);
    this.decorVersion++;
    if (!th.bp && (d.category === 'structure' || d.holdsRoof)) this.structureVersion++;
    if (!th.bp && d.holdsRoof) roofSupportLost(this, this.idx(th.x, th.y));
    // 再設置の予定があった家具がなくなったら、行き先の設計図も消す
    if (!th.bp) {
      const r = this.reinstallOf(id);
      if (r && !r.bp!.held) this.removeThing(r.id);
      // 壁がなくなったら、上に置いてあったドアの設計図がそのマスに入る
      const dw = this.doorOnWall(id);
      if (dw) {
        dw.bp!.onWall = undefined;
        for (const i of this.tilesOf(dw)) if (!this.mainGrid[i]) this.mainGrid[i] = dw.id;
      }
    }
    this.version++;
  }
  /** 壁の上に置かれたドアの設計図 */
  doorOnWall(wallId: number): Thing | undefined {
    for (const th of this.things.values()) if (th.bp?.onWall === wallId) return th;
    return undefined;
  }
  /** ドアを壁の上に置けるか（完成した壁・設計図の壁の上） */
  private wallForDoor(def: string, i: number): Thing | undefined {
    if (!THING_BY_KEY[def].onWall) return undefined;
    const m = this.mainAt(i);
    if (!m || THING_BY_KEY[m.def].category !== 'structure' || !THING_BY_KEY[m.def].blocks) return undefined;
    if (!m.bp && this.doorOnWall(m.id)) return undefined;
    return m;
  }
  private grid(d: ThingDef): Int32Array {
    return d.layer === 'floor' ? this.floorGrid : d.layer === 'rug' ? this.rugGrid : d.layer === 'conduit' ? this.conduitGrid : this.mainGrid;
  }
  /** 魔力網・エーテル設備が変わったら、網を作り直す */
  touchAether(d: ThingDef | undefined): void {
    if (isGridPart(d) || isEtDevice(d)) this.aether.version++;
  }
  mainAt(i: number): Thing | undefined {
    const id = this.mainGrid[i];
    return id ? this.things.get(id) : undefined;
  }
  /** 椅子の向いている先（隣のマス）がテーブルで、座れるか */
  isSeat(th: Thing): boolean {
    if (!THING_BY_KEY[th.def].seat || th.bp) return false;
    const [dx, dy] = DIRS[th.rot ?? 0];
    if (!this.inBounds(th.x + dx, th.y + dy)) return false;
    const t = this.mainAt(this.idx(th.x + dx, th.y + dy));
    return !!t && !t.bp && !!THING_BY_KEY[t.def].table;
  }
  floorAt(i: number): Thing | undefined {
    const id = this.floorGrid[i];
    return id ? this.things.get(id) : undefined;
  }
  rugAt(i: number): Thing | undefined {
    const id = this.rugGrid[i];
    return id ? this.things.get(id) : undefined;
  }
  conduitAt(i: number): Thing | undefined {
    const id = this.conduitGrid[i];
    return id ? this.things.get(id) : undefined;
  }

  // ---------- アイテム ----------
  /** 置けるマス: 通行可能 かつ 空 or 同種で空きあり */
  private canHold(i: number, def: string, q = 0): number {
    if (!this.walkable(i)) return 0;
    const s = this.items.get(i);
    const max = ITEM_BY_KEY[def].stackMax;
    if (!s) return max;
    return s.def === def && (s.q ?? 0) === q && !s.forbid ? max - s.count : 0;
  }
  addItemAt(i: number, def: string, count: number, q = 0, age = 0, keep?: ThingKeep): number {
    if (q && !hasQuality(def)) q = 0; // 料理などに品質はない
    const room = Math.min(count, this.canHold(i, def, q));
    if (room <= 0) return count;
    const s = this.items.get(i);
    if (s) {
      // 傷み具合は個数で平均する
      if (age || s.age) s.age = ((s.age ?? 0) * s.count + age * room) / (s.count + room);
      s.count += room;
    } else {
      const ns: ItemStack = q ? { def, count: room, q } : { def, count: room };
      if (age) ns.age = age;
      if (keep) ns.keep = { ...keep };
      this.items.set(i, ns);
    }
    this.version++;
    return count - room;
  }
  /** (x,y) 付近に広げて置く */
  dropItem(x: number, y: number, def: string, count: number, q = 0, age = 0, keep?: ThingKeep): void {
    let left = count;
    const seen = new Set<number>();
    const queue = [this.idx(x, y)];
    seen.add(queue[0]);
    while (queue.length && left > 0) {
      const i = queue.shift()!;
      left = this.addItemAt(i, def, left, q, age, keep);
      const [cx, cy] = this.xy(i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.inBounds(nx, ny)) continue;
        const ni = this.idx(nx, ny);
        if (!seen.has(ni) && seen.size < 400) (seen.add(ni), queue.push(ni));
      }
    }
  }
  takeItem(i: number, count: number): ItemStack | null {
    const s = this.items.get(i);
    if (!s) return null;
    const n = Math.min(count, s.count);
    s.count -= n;
    if (s.count <= 0) this.items.delete(i);
    this.version++;
    const out: ItemStack = s.q ? { def: s.def, count: n, q: s.q } : { def: s.def, count: n };
    if (s.age) out.age = s.age;
    if (s.keep) out.keep = s.keep;
    return out;
  }
  /** マップに置いてある数（持ち運んでいる分は含まない） */
  countOnMap(def: string): number {
    let n = 0;
    for (const s of this.items.values()) if (s.def === def) n += s.count;
    return n;
  }
  countItem(def: string): number {
    let n = 0;
    for (const s of this.items.values()) if (s.def === def) n += s.count;
    for (const c of this.colonists) {
      if (c.carry?.def === def) n += c.carry.count;
      if (c.inv) for (const st of c.inv) if (st.def === def) n += st.count;
    }
    return n;
  }
  /** 備蓄所ゾーン上にある数（HUD表示用）。filter でまとめて数える */
  countStored(filter: string | ((def: string) => boolean)): number {
    const f = typeof filter === 'string' ? (d: string) => d === filter : filter;
    let n = 0;
    for (const [i, s] of this.items) if (this.isStockpile(i) && f(s.def)) n += s.count;
    return n;
  }
  /** 備蓄所でこのアイテムを受け入れられる量（備蓄設定で許可されていなければ0） */
  stockpileRoom(i: number, def: string, q = 0): number {
    const z = this.zoneAt(i);
    return z && storeAllows(z, def) ? this.canHold(i, def, q) : 0;
  }
  /** このマスのアイテムがいる備蓄所の優先度（備蓄所の外・許可されていないなら -1） */
  storePriority(i: number, def: string): number {
    const z = this.zoneAt(i);
    return z && storeAllows(z, def) ? (z.priority ?? 0) : -1;
  }
  /** マップ上の食べ物の満腹度合計 */
  totalNutrition(): number {
    let n = 0;
    for (const s of this.items.values()) n += (ITEM_BY_KEY[s.def].nutrition ?? 0) * s.count;
    return n;
  }

  /** 設計図・作業台に足りない材料 */
  materialNeeds(th: Thing): [string, number][] {
    if (th.bp?.from) return []; // 再設置は材料いらず
    if (th.bp?.pack) return (th.bp.delivered[packKey(th.def)] ?? 0) >= 1 ? [] : [[packKey(th.def), 1]]; // 梱包品を1つ運び込む
    const cost = th.bp ? thingCost(th.def, stuffOf(th)) : th.craft ? resolveCost(RECIPE_BY_KEY[th.craft.recipe].ingredients, th.craft.stuff) : {};
    const got = th.bp?.delivered ?? th.craft?.delivered ?? {};
    const filled = allocateDelivered(cost, got);
    return Object.entries(cost).map(([k, n]) => [k, n - filled[k]] as [string, number]).filter(([, n]) => n > 0);
  }
  /** 運び込み済みのうち材料 k として数える分 */
  /** 設計図・作業台の材料の枠 k に、このアイテムを運び込んでよいか（梱包品の材質・注文の材料の許可） */
  fitsFor(th: Thing, k: string, s: { def: string; keep?: ThingKeep }): boolean {
    if (!this.ingredientFits(k, s, this.packStuff(th))) return false;
    return !th.craft || billAllows(billOf(this, th), k, s.def);
  }
  /** 設置の設計図が運び込みを待つ梱包品の材質（ingredientFits に渡す） */
  packStuff(th: Thing): string | undefined {
    return th.bp?.pack ? stuffOf(th) : undefined;
  }
  deliveredAs(k: string, cost: Record<string, number>, got: Record<string, number>): number {
    return allocateDelivered(cost, got)[k] ?? 0;
  }

  // ---------- 予約 ----------
  reserve(key: string, cid: number): boolean {
    if (this.forbiddenKey(key)) return false;
    const r = this.reservations.get(key);
    if (r !== undefined && r !== cid) return false;
    this.reservations.set(key, cid);
    return true;
  }
  isReserved(key: string, cid?: number): boolean {
    const r = this.reservations.get(key);
    if (r !== undefined && r !== cid) return true;
    // 禁止したアイテム・設備は誰も使えない（予約済みと同じ扱いにして、仕事の探索から外す）
    return this.forbiddenKey(key);
  }
  /** 予約キー（item:マス / thing:ID）の対象が禁止されているか */
  forbiddenKey(key: string): boolean {
    if (key.startsWith('item:')) return !!this.items.get(+key.slice(5))?.forbid;
    if (key.startsWith('thing:')) return !!this.things.get(+key.slice(6))?.forbid;
    return false;
  }
  /** 禁止できる設置物か（生産設備・ドア） */
  canForbid(th: Thing): boolean {
    return !th.bp && (th.def === 'door' || buildCat(THING_BY_KEY[th.def]) === 'production');
  }
  /** 禁止されたドアのマス（住人・家畜は通れない） */
  isForbiddenDoor(i: number): boolean {
    const m = this.mainGrid[i];
    if (!m) return false;
    const th = this.things.get(m);
    return !!th?.forbid && th.def === 'door' && !th.bp;
  }

  // ---------- 進行 ----------
  step(): void {
    this.tick++;
    tickRoofChecks(this);
    this.checkAutoRoof();
    if (this.tick % PLANT_INTERVAL === 0) {
      this.updateMagic();
      this.growPlants();
      regrowVigor(this, PLANT_INTERVAL);
    }
    if (this.tick % ROOM_INTERVAL === 0) {
      this.updateRoomTemps();
      this.spoilFood();
    }
    if (this.tick % STAND_INTERVAL === 0) unstackPawns(this);
    if (this.tick % TICKS_PER_HOUR === 0) this.fadeFilth();
    if (this.tick % TICKS_PER_HOUR === 0) this.sproutPlants();
    if (this.tick >= this.nextWildAt) {
      this.nextWildAt = this.tick + TICKS_PER_HOUR;
      tickWildlife(this);
    }
    // ストップで時間が止まっている者は何もしない（飢えも出血も進まない）
    for (const c of this.colonists) if (!c.buffs || !frozen(c)) tickColonist(c, this);
    for (const a of this.animals) if (!a.buffs || !frozen(a)) tickAnimal(a, this);
    if (this.animals.some((a) => a.gone)) {
      this.animals = this.animals.filter((a) => !a.gone);
      this.version++;
    }
    for (const e of this.enemies) if (!e.buffs || !frozen(e)) tickEnemy(e, this);
    if (this.activeMagic.guard.length && this.tick % 10 === 0) this.fireGuards();
    tickTurrets(this);
    for (const v of this.visitors) tickVisitor(v, this);
    if (this.visitors.some((v) => v.gone)) {
      this.visitors = this.visitors.filter((v) => !v.gone);
      this.version++;
    }
    if (this.tick % 60 === 30) tickStoryteller(this);
    if (this.tick % SKY_STEP === 45) tickSky(this);
    if (this.tick % SNOW_STEP === 125) tickSnow(this);
    if (this.tick % FIRE_STEP === 7) tickFires(this);
    if (this.tick % TICKS_PER_DAY === 0) (decayOpinions(this), tickBirthdays(this));
    if (this.tick % TICKS_PER_HOUR === 0) this.decayGraves();
    if (this.enemies.some((e) => e.gone)) {
      this.enemies = this.enemies.filter((e) => !e.gone);
      this.version++;
    }
    if (this.tick % 60 === 20) (tickAblaze(this), tickFoxfire(this), tickHealing(this), pruneHoards(this), pruneTide(this), pruneSprouts(this)); // アイスフレア・狐火で燃えている者 → 鬼火の輪・狐火灯 → 回復の輪・状態効果の掃除
    if (this.tick % 60 === 40) tickNature(this);
    if (this.tick % 60 === 0) {
      this.checkRaids();
      if (this.effects.length) this.effects = this.effects.filter((f) => f.until > this.tick);
    }
  }

  // ---------- 戦闘 ----------
  /** 半数以上が倒れた襲撃団は撤退。全員いなくなったら撃退 */
  private checkRaids(): void {
    for (const [gid, g] of Object.entries(this.raidGroups)) {
      if (!g.active) continue;
      const members = this.enemies.filter((e) => e.group === +gid);
      const fighting = members.filter((e) => e.state === 'raid');
      const out = g.total - fighting.length - members.filter((e) => e.state === 'flee').length;
      // 住人も家畜も全員倒れた: 人型の襲撃者は物資を奪い、魔物は去っていく
      if (fighting.length && !g.stole && allDefendersDown(this)) {
        g.stole = true;
        addAdaptation(this, ADAPT_ON_WIPE);
        for (const e of fighting) {
          e.path = [];
          if (ENEMY_BY_KEY[e.def].humanoid) {
            e.steal = true;
            e.leaveAt = Math.max(e.leaveAt, this.tick + TICKS_PER_DAY / 2);
          } else e.state = 'flee';
        }
        const thieves = fighting.some((e) => e.steal);
        this.notice(thieves ? `😱 みんな倒れてしまった…${g.name}が物資を奪いはじめた！` : `😱 みんな倒れてしまった…${g.name}は去っていく`);
        continue;
      }
      if (fighting.length && out * 2 >= g.total) {
        for (const e of fighting) e.state = 'flee';
        this.onLog(`${g.name}は撤退していった！`);
      }
      if (!members.some((e) => e.state === 'raid' || e.state === 'flee')) {
        g.active = false;
        if (g.stole) this.onLog(`${g.name}は去っていった…`);
        else {
          this.onLog(`${g.name}を撃退した！`);
          for (const c of this.colonists) addThought(c, this, 'victory');
        }
      }
    }
  }
  /** 守りの魔晶: 範囲内の襲撃者を魔法で撃つ（エーテルが来ている間） */
  private fireGuards(): void {
    for (const th of this.activeMagic.guard) {
      if ((th.cool ?? 0) > this.tick) continue;
      const r = THING_BY_KEY[th.def].magic!.radius;
      let best: Enemy | null = null, bestD = Infinity;
      for (const e of this.enemies) {
        if (!isRaider(e)) continue;
        const d = Math.hypot(e.x - th.x, e.y - th.y);
        if (d <= r && d < bestD && hasLOS(this, th, e)) (best = e), (bestD = d);
      }
      if (!best) continue;
      th.cool = this.tick + GUARD_COOLDOWN;
      guardShot(this, th, best);
    }
  }
  activeRaid(): number {
    return this.enemies.filter((e) => e.state === 'raid').length;
  }
  downColonist(c: Colonist): void {
    if (c.downed) return;
    releaseJob(c, this);
    cancelCast(c);
    c.downed = true;
    c.drafted = false; // 倒れたら命令モードは解除
    c.tended = !untended(c.health);
    c.path = [];
    c.order = null;
    c.asleep = false;
    this.onLog(c.tended ? `${c.name}がダウンした（ベッドで休ませよう）` : `${c.name}がダウンした！ 出血しているので医療係の手当てが必要です`);
  }
  /** 住人にけがを負わせる（部位は省略でランダム）。部位を失う・致命傷・ダウンの処理もここで */
  hurtColonist(c: Colonist, dmg: number, kind: WoundKind, part?: PartKey): HitResult {
    if (kind === 'burn' && fireImmune(c)) return { part: part ?? 'torso' }; // 炎を無効（竜の血）
    dmg = dryadAbsorb(this, c, shieldAbsorb(c, dmg * guardMult(c))); // ガード・インビンシブル → ドライアディケーション（植物が肩代わり）
    if (dmg < 0.05) return { part: part ?? 'torso' };
    dmg *= traitDamageTakenMult(c) * (speciesBody(c).damageTaken ?? 1) * (kind === 'burn' ? speciesBody(c).burnTaken ?? 1 : 1); // 頑丈・種族の体質
    dmg *= 1 - (boostOf(c)?.guard ?? 0); // 身体強化
    dmg *= affinityTaken(c) * overlordTaken(c) * ryujinTaken(c, kind); // マナの親和・魔王の威光・竜の体質と竜鱗
    const before = indomitableReady(c, this.tick) ? structuredClone(c.health) : null; // 不屈の構え
    const nine = nineLivesReady(c, this.tick) ? before ?? structuredClone(c.health) : null; // 九つの命
    const r = injure(c, part ?? pickPart(c.health, this.rng.next()), kind, dmg);
    if (before && (r.fatal || (!c.downed && shouldDown(c))) && indomitableSave(c, this, before)) {
      syncHp(c);
      return { part: r.part };
    }
    if (r.fatal && nine && nineLivesSave(c, this, nine)) return { part: r.part }; // 九つの命
    if (r.fatal) {
      this.killColonist(c, `${PART_BY_KEY[r.part].name}に致命傷を負い`);
      return r;
    }
    if (r.lost) {
      this.onLog(`${c.name}は${PART_BY_KEY[r.part].name}を失ってしまった…`);
      addThought(c, this, 'lostPart');
    }
    if (!c.downed && shouldDown(c)) this.downColonist(c);
    return r;
  }
  /** 敵に怪我を負わせる。急所が壊れたら死に、痛み・出血がひどければダウン */
  hurtEnemy(e: Enemy, dmg: number, kind: WoundKind, part?: PartKey): HitResult {
    dmg = dryadAbsorb(this, e, shieldAbsorb(e, dmg * guardMult(e))); // ガード・インビンシブル → ドライアディケーション
    if (dmg < 0.05) return { part: part ?? 'torso' };
    dmg *= ryujinTaken(e, kind); // 竜鱗（竜の血の敵）
    dmg *= 1 - (boostOf(e)?.guard ?? 0); // 身体強化
    if (e.asleep && e.state !== 'prisoner') e.asleep = false; // 攻撃されたら目を覚ます
    const before = indomitableReady(e, this.tick) ? structuredClone(e.health) : null; // 不屈の構え
    const r = injureHealth(e.health, part ?? pickPart(e.health, this.rng.next()), kind, dmg);
    if (before && (r.fatal || (e.state !== 'downed' && healthDown(e.health, DOWN_PAIN + painBonus(e)))) && indomitableSave(e, this, before)) return { part: r.part };
    if (r.fatal) this.killEnemy(e, `${e.name}は${partName(e.health, r.part)}に致命傷を負って倒れた`);
    else {
      if (r.lost) this.onLog(`${e.name}の${partName(e.health, r.part)}が失われた`);
      if (healthDown(e.health, DOWN_PAIN + painBonus(e))) this.downEnemy(e);
    }
    return r;
  }
  /** 敵が死ぬ（武器・魔石・死体を落とす） */
  killEnemy(e: Enemy, msg?: string): void {
    if (e.gone) return;
    e.gone = true;
    enemyCorpse(this, e); // 死体をそのマスに置いてから、持ち物をまわりに落とす
    this.dropEnemyLoot(e);
    dropAllInv(this, e);
    if (msg) this.onLog(msg);
    this.version++;
  }
  private dropEnemyLoot(e: Enemy): void {
    dropStolen(e, this);
    if (e.weapon) {
      this.dropItem(e.x, e.y, e.weapon, 1, 0, 0, e.weaponStuff ? { stuff: e.weaponStuff } : undefined);
      e.weapon = null;
      delete e.weaponStuff;
    }
    // 魔物は体内の魔石を落とす（1回だけ）
    const ms = ENEMY_BY_KEY[e.def].manastone;
    if (ms && !e.looted) {
      e.looted = true;
      this.dropItem(e.x, e.y, 'manastone', ms);
    }
  }
  downEnemy(e: Enemy): void {
    if (e.gone || e.state === 'downed' || e.state === 'prisoner') return;
    e.state = 'downed';
    cancelCast(e);
    e.path = [];
    e.tended = false;
    e.bleedAt = this.tick + (0.5 + this.rng.next() * 0.5) * TICKS_PER_DAY;
    e.recoverAt = this.tick + (0.25 + this.rng.next() * 0.35) * TICKS_PER_DAY;
    this.dropEnemyLoot(e);
    e.steal = false;
    e.lootTile = undefined;
    this.onLog(`${e.name}をダウンさせた（タップで${ENEMY_BY_KEY[e.def].humanoid ? '捕縛・' : ''}トドメを指定できます）`);
  }
  killColonist(c: Colonist, cause = ''): void {
    releaseJob(c, this);
    for (const g of Object.values(c.gear)) if (g) this.dropItem(c.x, c.y, g.def, 1, g.q, 0, g.stuff ? { stuff: g.stuff } : undefined);
    this.colonists = this.colonists.filter((o) => o !== c);
    this.dropCorpse(c.x, c.y, 'corpse_human', c.name, 0, { look: c.look, species: c.species, colonist: true, pawn: corpsePawn(c) });
    dropAllInv(this, c);
    for (const t of this.things.values()) if (t.ownerId === c.id) t.ownerId = undefined;
    for (const a of this.animals) if (a.master === c.id) a.master = undefined;
    onColonistDied(c, this);
    addAdaptation(this, ADAPT_ON_DEATH);
    this.onLog(`${c.name}は${cause}力尽きてしまった…`);
    this.version++;
  }
  edgeTile(side: number): number | null {
    for (let k = 0; k < 40; k++) {
      const r = this.rng.int(side < 2 ? this.width : this.height);
      const [x, y] = side === 0 ? [r, 0] : side === 1 ? [r, this.height - 1] : side === 2 ? [0, r] : [this.width - 1, r];
      const i = this.idx(x, y);
      if (this.walkable(i)) return i;
    }
    return null;
  }
  nearestEdge(x: number, y: number): number | null {
    const cands: [number, number][] = [[x, 0], [x, this.height - 1], [0, y], [this.width - 1, y]];
    cands.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
    for (const [cx, cy] of cands) {
      for (let d = 0; d < 20; d++) {
        for (const s of [1, -1]) {
          const ex = cx === x ? Math.min(this.width - 1, Math.max(0, cx + d * s)) : cx;
          const ey = cy === y ? Math.min(this.height - 1, Math.max(0, cy + d * s)) : cy;
          if (this.walkable(this.idx(ex, ey))) return this.idx(ex, ey);
        }
      }
    }
    return null;
  }
  // ---------- 外交 ----------
  goodwill(key: string): number {
    return this.factions[key]?.goodwill ?? 0;
  }
  addGoodwill(key: string, d: number, reason: string): void {
    const f = this.factions[key];
    if (!f || !d) return;
    const before = f.goodwill;
    f.goodwill = Math.max(-100, Math.min(100, f.goodwill + d));
    this.onLog(`${FACTION_BY_KEY[key].name}の友好度 ${d > 0 ? '+' : ''}${d}（${reason}）→ ${f.goodwill}`);
    if (FACTION_BY_KEY[key].raids && before < 0 && f.goodwill >= 0) this.notice(`🕊 ${FACTION_BY_KEY[key].name}との敵対が終わった。もう襲ってこない`);
    if (FACTION_BY_KEY[key].raids && before >= 0 && f.goodwill < 0) this.notice(`⚠ ${FACTION_BY_KEY[key].name}がふたたび敵対した`);
  }
  notice(text: string): void {
    this.onLog(text);
    this.onNotice(text);
  }
  /** 気温（寒波・熱波を含む屋外気温） */
  outdoor(): number {
    return outdoorTemp(this.tick, this.biome) + (this.weather?.offset ?? 0);
  }
  /** 予約されていないアイテムを数える（storedOnly: 備蓄所の上だけ。q を指定するとその品質だけ） */
  countFree(f: (def: string) => boolean, storedOnly: boolean, q?: number, st?: { stuff?: string }): number {
    let n = 0;
    for (const [i, s] of this.items) {
      if (storedOnly && !this.isStockpile(i)) continue;
      if (!f(s.def) || (q !== undefined && (s.q ?? 0) !== q) || (st && itemStuff(s) !== st.stuff) || s.forbid || this.reservations.has(`item:${i}`)) continue;
      n += s.count;
    }
    return n;
  }
  /** 予約されていないアイテムを n 個消す。消せた数を返す */
  /** st: 材質も合わせる（材質のない物は stuff 省略） */
  removeFree(def: string, n: number, q: number | undefined, storedOnly: boolean, st?: { stuff?: string }): number {
    let left = n;
    for (const [i, s] of [...this.items]) {
      if (left <= 0) break;
      if (s.def !== def || (storedOnly && !this.isStockpile(i)) || (q !== undefined && (s.q ?? 0) !== q) || (st && itemStuff(s) !== st.stuff)) continue;
      if (s.forbid || this.reservations.has(`item:${i}`)) continue;
      left -= this.takeItem(i, left)?.count ?? 0;
    }
    return n - left;
  }

  /** 誰も寝ていない捕虜用ベッド */
  freeBed(prisoner: boolean, forId?: number): Thing | undefined {
    for (const th of this.things.values()) {
      if (th.def !== 'bed' || th.bp || !!th.prisoner !== prisoner) continue;
      if (this.isReserved(`thing:${th.id}`, forId)) continue;
      if (this.colonists.some((c) => c.bedId === th.id && c.id !== forId) || this.enemies.some((e) => e.bedId === th.id && e.id !== forId)) continue;
      return th;
    }
    return undefined;
  }

  // ---------- 研究 ----------
  isResearched(key?: string): boolean {
    return !key || this.research.done.includes(key);
  }
  canResearch(key: string): boolean {
    return !this.isResearched(key) && RESEARCH_BY_KEY[key].requires.every((r) => this.isResearched(r));
  }
  /** 研究ポイントを足す（研究机での作業1tickで RESEARCH_PER_TICK × 作業速度） */
  addResearch(points: number): void {
    const k = this.research.current;
    if (!k) return;
    const p = (this.research.progress[k] ?? 0) + points;
    this.research.progress[k] = p;
    if (p >= RESEARCH_BY_KEY[k].cost) {
      this.research.done.push(k);
      this.research.current = null;
      this.onLog(`研究「${RESEARCH_BY_KEY[k].name}」が完了した！ ${RESEARCH_BY_KEY[k].desc}`);
      this.onResearchDone(k);
      this.version++;
    }
  }
  canBuild(def: string, stuff?: string): boolean {
    const d = THING_BY_KEY[def];
    return this.isResearched(d.research) && (!stuff || this.isResearched(d.stuffResearch?.[stuff]));
  }

  // ---------- 部屋と気温 ----------
  private ensureRooms(): void {
    const key = this.structureVersion * 1000003 + this.roofVersion;
    if (this.roomsVersion === key && this.roomOf.length) return;
    const old = this.roomOf, oldTemps = this.roomTemps;
    const { roomOf, sizes, enclosed } = computeRooms(this);
    this.enclosedOf = enclosed;
    const temps = new Map<number, number>();
    const out = this.outdoor();
    for (const id of sizes.keys()) temps.set(id, out);
    // 以前の部屋の温度を引き継ぐ（壁を1枚足しただけでリセットされないように）
    if (old.length) {
      const acc = new Map<number, [number, number]>();
      for (let i = 0; i < roomOf.length; i++) {
        const r = roomOf[i], o = old[i];
        if (!r) continue;
        const t = o ? oldTemps.get(o) ?? out : out;
        const a = acc.get(r) ?? [0, 0];
        a[0] += t;
        a[1]++;
        acc.set(r, a);
      }
      for (const [r, [sum, n]] of acc) temps.set(r, sum / n);
    }
    this.roomOf = roomOf;
    this.roomSizes = sizes;
    this.roomTemps = temps;
    this.roomsVersion = key;
  }
  roomAt(i: number): number {
    this.ensureRooms();
    return this.roomOf[i];
  }
  /** 壁で囲まれた領域の番号（屋根がなくても。0 = 囲まれていない） */
  enclosedAt(i: number): number {
    this.ensureRooms();
    return this.enclosedOf[i];
  }
  /** 屋根の下か（雨・雪・日差しをさえぎる） */
  roofed(i: number): boolean {
    return this.roof[i] !== 0;
  }
  /** 壁が変わったら、新しく囲まれた所に屋根ゾーンを置く（step から） */
  private checkAutoRoof(): void {
    if (this.autoRoofAt === this.structureVersion) return;
    this.autoRoofAt = this.structureVersion;
    this.ensureRooms();
    if (this.prevEnclosed && this.prevEnclosed.length === this.enclosedOf.length) autoRoofArea(this, this.enclosedOf, this.prevEnclosed);
    this.prevEnclosed = this.enclosedOf;
  }

  // ---------- 部屋の評価・美しさ・汚れ ----------
  /** 美しさのマップと部屋の評価を必要なら計算し直す（変化があっても最短60tickおき） */
  private ensureStats(): void {
    this.ensureRooms();
    const key = `${this.structureVersion}.${this.roofVersion}:${this.decorVersion}:${this.terrainVersion}`;
    if (key === this.statsKey && this.beautyCache.length) return;
    if (this.beautyCache.length && this.statsKey.split(':')[0] === `${this.structureVersion}.${this.roofVersion}` && this.tick - this.statsAt < 60) return;
    this.beautyCache = buildBeautyGrid(this);
    this.roomStatsCache = computeRoomStats(this, this.beautyCache);
    this.statsKey = key;
    this.statsAt = this.tick;
  }
  /** マスの美しさ（物・床・汚れの合計） */
  beautyAt(i: number): number {
    this.ensureStats();
    return this.beautyCache[i];
  }
  /** 部屋の評価（屋外なら undefined） */
  roomStats(room: number): RoomStats | undefined {
    if (!room) return undefined;
    this.ensureStats();
    return this.roomStatsCache.get(room);
  }
  roomStatsAt(i: number): RoomStats | undefined {
    return this.roomStats(this.roomAt(i));
  }
  /** 汚れを足す（同じマスに重なると厚くなる。種類はひどい方に） */
  addFilth(i: number, kind: FilthKind, n = 1): void {
    if (!this.inBoundsIdx(i)) return;
    const f = this.filth.get(i);
    if (f) {
      if (FILTHS[kind].cleanliness < FILTHS[f.kind].cleanliness) f.kind = kind;
      f.n = Math.min(FILTH_MAX, f.n + n);
      f.at = this.tick;
    } else this.filth.set(i, { kind, n: Math.min(FILTH_MAX, n), at: this.tick });
    this.decorVersion++;
    this.version++;
  }
  /** 汚れを1段階（厚み1）落とす。なくなったら true */
  cleanFilth(i: number): boolean {
    const f = this.filth.get(i);
    if (!f) return true;
    f.n--;
    if (f.n <= 0) this.filth.delete(i);
    this.decorVersion++;
    this.version++;
    return f.n <= 0;
  }
  /** 古い汚れは消える（屋外は数日、屋内は数十日） */
  private fadeFilth(): void {
    for (const [i, f] of this.filth) {
      const days = this.roomAt(i) ? FILTHS[f.kind].days : OUTDOOR_FILTH_DAYS;
      if (this.tick - f.at > days * TICKS_PER_DAY) {
        this.filth.delete(i);
        this.decorVersion++;
        this.version++;
      }
    }
  }
  private inBoundsIdx(i: number): boolean {
    return i >= 0 && i < this.width * this.height;
  }
  tempAt(i: number): number {
    const r = this.roomAt(i);
    if (r) return this.roomTemps.get(r)!;
    // 屋外: たいまつなどの近く（2マス）は少し暖かい
    let t = this.outdoor();
    const x = i % this.width, y = (i - x) / this.width;
    for (const th of this.activeMagic.light) {
      const heat = THING_BY_KEY[th.def].magic!.heat;
      if (heat && Math.abs(th.x - x) <= 2 && Math.abs(th.y - y) <= 2 && !this.roomAt(this.idx(th.x, th.y))) t += heat;
    }
    return t;
  }

  // ---------- 明るさ ----------
  /** 日光の明るさ（0〜1） */
  sunlight(): number {
    return 1 - darknessAt(this.tick);
  }
  /** 明かりの届き方（中心は1、半径の端で0.45） */
  private static lampLight(d: number, r: number): number {
    return d <= r ? 1 - 0.55 * (d / r) ** 2 : 0;
  }
  /** マスの明るさ 0〜1。屋外は日光、部屋の中（壁で囲まれた所）は日が差さず明かりだけ。明かりは同じ部屋（屋外どうし）にだけ届く */
  lightAt(i: number): number {
    if (this.gravityZones.length && inShade(this, i % this.width, Math.floor(i / this.width))) return 0; // シェイドスワンプ
    const room = this.roomAt(i);
    let l = room || this.roof[i] ? 0 : this.sunlight();
    if (l >= 1) return 1;
    const x = i % this.width, y = (i - x) / this.width;
    for (const th of this.activeMagic.light) {
      if (this.roomAt(this.idx(th.x, th.y)) !== room) continue;
      l = Math.max(l, World.lampLight(Math.hypot(th.x - x, th.y - y), THING_BY_KEY[th.def].magic!.radius));
    }
    for (const f of familiarLights(this)) { // 使い魔
      if (Math.abs(f.x - x) > f.r || Math.abs(f.y - y) > f.r || this.roomAt(this.idx(f.x, f.y)) !== room) continue;
      l = Math.max(l, World.lampLight(Math.hypot(f.x - x, f.y - y), f.r));
    }
    for (const f of this.foxLamps) {
      if (f.until <= this.tick || Math.abs(f.x - x) > f.r || Math.abs(f.y - y) > f.r || this.roomAt(this.idx(f.x, f.y)) !== room) continue;
      l = Math.max(l, World.lampLight(Math.hypot(f.x - x, f.y - y), f.r));
    }
    return l;
  }
  /**
   * マスごとの明るさ（描画用）。out に書き込んで返す。
   * area を渡すとその範囲 [x0, x1) × [y0, y1) だけ計算する（広いマップで見えている所だけ）
   */
  lightGrid(out?: Float32Array, area?: { x0: number; y0: number; x1: number; y1: number }): Float32Array {
    const n = this.width * this.height;
    const g = out && out.length === n ? out : new Float32Array(n);
    this.ensureRooms();
    const sun = this.sunlight();
    const X0 = Math.max(0, area?.x0 ?? 0), Y0 = Math.max(0, area?.y0 ?? 0);
    const X1 = Math.min(this.width, area?.x1 ?? this.width), Y1 = Math.min(this.height, area?.y1 ?? this.height);
    for (let y = Y0; y < Y1; y++) for (let i = y * this.width + X0, e = y * this.width + X1; i < e; i++) g[i] = this.roomOf[i] || (this.roof[i] && !ROCKY[this.map.tiles[i]]) ? 0 : sun; // 屋根の下は日が差さない（岩山そのものは明るく描く）
    const lamps = [...this.activeMagic.light.map((th) => ({ x: th.x, y: th.y, r: THING_BY_KEY[th.def].magic!.radius })), ...this.foxLamps.filter((f) => f.until > this.tick), ...familiarLights(this)]; // 狐火灯・使い魔も
    for (const th of lamps) {
      const r = th.r;
      if (th.x + r < X0 || th.x - r >= X1 || th.y + r < Y0 || th.y - r >= Y1) continue;
      const room = this.roomOf[this.idx(th.x, th.y)];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = th.x + dx, y = th.y + dy;
        if (x < X0 || y < Y0 || x >= X1 || y >= Y1) continue;
        const i = this.idx(x, y);
        if (this.roomOf[i] !== room) continue;
        const l = World.lampLight(Math.hypot(dx, dy), r);
        if (l > g[i]) g[i] = l;
      }
    }
    // シェイドスワンプ: 真っ暗
    for (const z of this.gravityZones) {
      if (!z.shade || z.until <= this.tick) continue;
      for (let y = Math.max(Y0, z.y - z.r); y <= Math.min(Y1 - 1, z.y + z.r); y++)
        for (let x = Math.max(X0, z.x - z.r); x <= Math.min(X1 - 1, z.x + z.r); x++) g[this.idx(x, y)] = 0;
    }
    return g;
  }
  /** 燃料で動く設備（たいまつ）の1日あたりの見込み消費（明かりは屋外なら夜の分だけ） */
  fuelPerDay(th: Thing): number {
    const m = THING_BY_KEY[th.def].magic;
    if (!m?.fuel || !m.perDay) return 0;
    const indoor = this.roomAt(this.idx(th.x, th.y)) !== 0;
    if (m.effect === 'light' && !indoor) return m.perDay * NIGHT_LIGHT_SHARE;
    if (m.effect === 'climate' && !indoor) return 0;
    return m.perDay;
  }
  /** 設備を動かしたいか（明かりは屋外なら夜だけ、温調は部屋の中だけ）。dark: いまの暗さ */
  private wantsRun(th: Thing, dark: number): boolean {
    const m = THING_BY_KEY[th.def].magic;
    if (!m) return true;
    const indoor = this.roomAt(this.idx(th.x, th.y)) !== 0;
    return m.effect === 'light' ? indoor || dark > LIGHT_ON_DARKNESS : m.effect === 'climate' ? indoor : true;
  }
  /**
   * エーテル設備がエーテルを欲しがるか: 'run' 動かす（消費する）、'idle' 枠だけ取る（魔石作業台が作業していない間）、null 要らない
   */
  etWants(th: Thing): 'run' | 'idle' | null {
    const d = THING_BY_KEY[th.def];
    if (d.benchSpeed) {
      const used = this.aether.benchUsed.get(th.id);
      return used !== undefined && this.tick - used <= PLANT_INTERVAL * 2 ? 'run' : 'idle';
    }
    return this.wantsRun(th, darknessAt(this.tick)) ? 'run' : null;
  }
  private updateRoomTemps(): void {
    this.ensureRooms();
    const out = this.outdoor();
    for (const [r, t] of this.roomTemps) {
      let nt = t + (out - t) * 0.03; // 壁の断熱（ゆっくり外気に近づく）
      const size = this.roomSizes.get(r) ?? 1;
      // たいまつなどの熱（部屋が小さいほど効く）
      for (const th of this.activeMagic.light) {
        const heat = THING_BY_KEY[th.def].magic!.heat;
        if (heat && this.roomOf[this.idx(th.x, th.y)] === r) nt += heat / size;
      }
      for (const th of this.activeMagic.climate) {
        if (this.roomOf[this.idx(th.x, th.y)] !== r) continue;
        const diff = (THING_BY_KEY[th.def].magic!.target ?? CLIMATE_TARGET) - nt;
        nt += Math.sign(diff) * Math.min(Math.abs(diff), 40 / size);
      }
      this.roomTemps.set(r, nt);
    }
  }

  // ---------- 魔法設備 ----------
  /** 動いている魔法設備の一覧を作り直す（ロード直後。燃料は使わない。セーブには持たない） */
  rebuildActiveMagic(): void {
    updateAether(this, false, 0);
    this.activeMagic = this.collectActiveMagic(false);
  }
  /** 動いている設備を集める。consume: たいまつの燃料を減らし、錬成釜を進める */
  private collectActiveMagic(consume: boolean): World['activeMagic'] {
    const dark = darknessAt(this.tick);
    const next: World['activeMagic'] = { light: [], climate: [], growth: [], heal: [], guard: [], forge: [], bench: [] };
    for (const th of this.things.values()) {
      const m = THING_BY_KEY[th.def].magic;
      if (!m || th.bp || m.effect === 'bench') continue; // 魔石作業台は作業している間だけ（benchEnergy）
      if (m.fuel) {
        // 燃料（木材）で動く設備
        if (th.fuel === undefined) th.fuel = 0;
        if (th.fuel <= 0 || !this.wantsRun(th, dark)) continue;
        if (consume) {
          th.fuel = Math.max(0, th.fuel - ((m.perDay ?? 0) * PLANT_INTERVAL) / TICKS_PER_DAY);
          if (th.fuel <= 0) this.version++;
        }
      } else if (!this.aether.powered.has(th.id) || !this.wantsRun(th, dark)) continue;
      next[m.effect].push(th);
      if (consume && m.effect === 'forge') this.tickForge(th);
    }
    return next;
  }
  private updateMagic(): void {
    for (const th of this.things.values()) {
      // 罠の再装填が終わったら絵を戻す
      if (th.cool && th.cool > this.tick - PLANT_INTERVAL && th.cool <= this.tick) this.version++;
      if (THING_BY_KEY[th.def].spring && !th.bp) this.tickSpring(th);
    }
    if (updateAether(this, true, PLANT_INTERVAL)) this.version++;
    const next = this.collectActiveMagic(true);
    const changed = (Object.keys(next) as MagicEffect[]).some((k) => next[k].length !== this.activeMagic[k].length);
    this.activeMagic = next;
    if (changed) this.version++;
  }
  /** 魔力の泉: 1日あたりの液化マナの湧く量（近くの魔石の鉱脈で増える） */
  springRate(th: Thing): number {
    const sp = THING_BY_KEY[th.def].spring!;
    let veins = 0;
    const vein = TERRAIN_BY_KEY.manavein.id;
    for (let dy = -sp.radius; dy <= sp.radius; dy++) for (let dx = -sp.radius; dx <= sp.radius; dx++) {
      const x = th.x + dx, y = th.y + dy;
      if (this.inBounds(x, y) && this.map.get(x, y) === vein && dx * dx + dy * dy <= sp.radius * sp.radius) veins++;
    }
    return sp.perDay + Math.min(sp.maxBonus, veins * sp.perVein);
  }
  /** 泉の中にためて、置いてから1日ごとにまとめて地面に出す（運ぶ手間を減らす）。th.cool: 次に出す tick */
  private tickSpring(th: Thing): void {
    th.acc = (th.acc ?? 0) + (this.springRate(th) * PLANT_INTERVAL) / TICKS_PER_DAY;
    th.cool ??= this.tick + TICKS_PER_DAY;
    if (this.tick < th.cool) return;
    th.cool += TICKS_PER_DAY;
    const n = Math.floor(th.acc);
    if (n <= 0) return;
    th.acc -= n;
    this.dropItem(th.x, th.y, 'liquidmana', n);
  }
  /** 魔石作業台で1tick作業したときの速さの倍率（エーテルが来ていれば速い。来ていなければ1） */
  benchEnergy(th: Thing): number {
    const d = THING_BY_KEY[th.def];
    if (!d.benchSpeed || th.bp) return 1;
    this.aether.benchUsed.set(th.id, this.tick);
    return this.aether.powered.has(th.id) ? d.benchSpeed : 1;
  }
  /** 魔石錬成釜に隣接している（上下左右）完成済みのマナ収集アンテナの数 */
  forgeAntennas(th: Thing): number {
    const [fw, fh] = footprint(th.def, th.rot);
    const seen = new Set<number>();
    const look = (x: number, y: number) => {
      if (!this.inBounds(x, y)) return;
      const t = this.mainAt(this.idx(x, y));
      if (t && !t.bp && THING_BY_KEY[t.def].antenna) seen.add(t.id);
    };
    for (let dx = 0; dx < fw; dx++) (look(th.x + dx, th.y - 1), look(th.x + dx, th.y + fh));
    for (let dy = 0; dy < fh; dy++) (look(th.x - 1, th.y + dy), look(th.x + fw, th.y + dy));
    return seen.size;
  }
  /** 魔石錬成釜の生産間隔（日） */
  forgeInterval(th: Thing): number {
    const f = THING_BY_KEY[th.def].forge!;
    return Math.max(f.minInterval, f.interval - f.boost * this.forgeAntennas(th));
  }
  private tickForge(th: Thing): void {
    const f = THING_BY_KEY[th.def].forge;
    if (!f) return;
    th.acc = (th.acc ?? 0) + PLANT_INTERVAL / (this.forgeInterval(th) * TICKS_PER_DAY);
    if (th.acc >= 1) {
      th.acc -= 1;
      this.dropItem(th.x, th.y, 'manastone', f.amount);
    }
  }
  /** (x,y) が稼働中の設備の範囲内か */
  nearMagic(effect: MagicEffect, x: number, y: number): boolean {
    for (const th of this.activeMagic[effect]) {
      const r = THING_BY_KEY[th.def].magic!.radius;
      if (Math.hypot(th.x - x, th.y - y) <= r) return true;
    }
    return false;
  }

  // ---------- 家畜 ----------
  /** 拠点の中心（最初の住人の位置。いなければマップ中央） */
  home(): [number, number] {
    const c = this.colonists[0];
    return c ? [c.x, c.y] : [this.width >> 1, this.height >> 1];
  }
  pastureTiles(): number[] {
    return [...this.zones.values()].filter((z) => z.kind === 'pasture').flatMap((z) => z.tiles);
  }

  private growPlants(): void {
    const tree = worldTree(this);
    const elf = !!tree || this.sprouts.length > 0; // 芽吹きの地・世界樹（大地の智慧）
    if (tree) growWorldTree(this, PLANT_INTERVAL);
    for (const th of this.things.values()) {
      const d = THING_BY_KEY[th.def];
      if (d.crop) {
        const before = th.growth ?? 0;
        if (before >= 1) continue;
        const boost = (this.nearMagic('growth', th.x, th.y) ? 1.5 : 1) * (elf ? elfGrowMult(this, tree, th.x, th.y) : 1);
        const crop = CROP_BY_KEY[d.crop];
        const i = this.idx(th.x, th.y);
        const rate = cropGrowthMult(crop, cropFertility(crop, TERRAINS[this.map.tiles[i]])) * boost * growthTempFactor(this.tempAt(i));
        th.growth = Math.min(1, before + (PLANT_INTERVAL * rate) / (crop.growDays * 60000));
        // 見た目が変わる段階（4段階）でだけ再描画
        if (Math.floor(th.growth * 4) !== Math.floor(before * 4)) this.version++;
        continue;
      }
      // 芽吹いた木・茂みが育つ
      if (th.mature !== undefined) {
        const before = th.mature;
        const i = this.idx(th.x, th.y);
        const boost = (this.nearMagic('growth', th.x, th.y) ? 1.5 : 1) * (elf ? elfGrowMult(this, tree, th.x, th.y) : 1);
        const fert = Math.max(0.3, TERRAINS[this.map.tiles[i]].fertility ?? 0.3);
        th.mature = Math.min(1, before + (PLANT_INTERVAL * fert * boost * growthTempFactor(this.tempAt(i))) / ((d.matureDays ?? 5) * TICKS_PER_DAY));
        if (th.mature >= 1) th.mature = undefined;
        if (Math.floor((th.mature ?? 1) * 4) !== Math.floor(before * 4)) this.version++;
        continue; // 育ちきるまで実はつかない
      }
      if (d.regrowDays && th.growth !== undefined && th.growth < 1) {
        const before = th.growth;
        th.growth = Math.min(1, th.growth + (PLANT_INTERVAL * growthTempFactor(this.tempAt(this.idx(th.x, th.y)))) / (d.regrowDays * 60000));
        if (before < 1 && th.growth >= 1) this.version++;
      }
    }
  }

  colonistAt(x: number, y: number): Colonist | undefined {
    return this.colonists.find((c) => c.x === x && c.y === y);
  }

  /** 通行不可になったマスにいる住人・アイテムを押し出す */
  displaceFrom(i: number): void {
    const [x, y] = this.xy(i);
    for (const c of this.colonists) {
      if (c.x === x && c.y === y) {
        const [nx, ny] = this.findWalkableNear(x, y);
        c.x = c.fromX = nx;
        c.y = c.fromY = ny;
        c.moveProgress = 1;
        c.path = [];
      }
    }
    const s = this.items.get(i);
    if (s) {
      this.items.delete(i);
      this.dropItem(x, y, s.def, s.count);
    }
  }

  // ---------- プレイヤー指示 ----------
  canPlace(def: string, x: number, y: number, rot = 0, stuff?: string): boolean {
    return this.placeProblem(def, x, y, rot, 0, stuff) === null;
  }
  /** 置けない理由（置けるなら null）。ignoreId: その物のマスは空きとみなす（-1 は研究の確認だけ省く） */
  placeProblem(def: string, x: number, y: number, rot = 0, ignoreId = 0, stuff?: string): string | null {
    if (!ignoreId && !this.canBuild(def, stuff)) return 'まだ研究が終わっていません'; // 置いてある物を回すときは問わない
    const d = THING_BY_KEY[def];
    const [fw, fh] = footprint(def, rot);
    for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) {
      if (!this.inBounds(x + dx, y + dy)) return 'マップの外です';
      const i = this.idx(x + dx, y + dy);
      const t = TERRAINS[this.map.tiles[i]];
      if (!t.passable || t.key === 'shallow') return 'ここには置けません';
      if (d.grave && (!(t.fertility ?? 0) || this.floorGrid[i])) return '土の地面にしか掘れません';
      if (d.layer === 'floor') {
        if (this.floorGrid[i]) return 'もう床があります';
        const m = this.mainAt(i);
        if (m && m.id !== ignoreId && THING_BY_KEY[m.def].category === 'structure' && THING_BY_KEY[m.def].blocks) return '壁の下には床を置けません';
        continue;
      }
      if (d.layer === 'conduit') {
        if (this.conduitGrid[i] && this.conduitGrid[i] !== ignoreId) return 'もう魔導線があります';
        continue;
      }
      if (d.layer === 'rug') {
        if (this.rugGrid[i] && this.rugGrid[i] !== ignoreId) return 'もう絨毯があります';
        const m = this.mainAt(i);
        if (m && m.id !== ignoreId && THING_BY_KEY[m.def].category === 'structure' && THING_BY_KEY[m.def].blocks) return '壁の下には敷けません';
        if (this.designations.has(i)) return 'ほかの物があります';
        continue;
      }
      if (!ignoreId && this.wallForDoor(def, i) && !this.designations.has(i)) continue;
      if ((this.mainGrid[i] && this.mainGrid[i] !== ignoreId) || this.designations.has(i)) return 'ほかの物があります';
      if (this.isWorkSpot(i, ignoreId)) return '作業台の立ち位置です';
    }
    if (d.workSpot) {
      const s = this.spotAt(x, y, rot, def);
      if (s === null || !this.spotFree(s, ignoreId)) return '立ち位置（向いている側の隣のマス）がふさがっています';
    }
    return null;
  }
  /** 作業台の立ち位置のマス（向いている側の辺の真ん中の外。マップ外なら null） */
  spotAt(x: number, y: number, rot = 0, def?: string): number | null {
    const [fw, fh] = def ? footprint(def, rot) : [1, 1];
    const [dx, dy] = DIRS[rot];
    const sx = dx > 0 ? x + fw : dx < 0 ? x - 1 : x + ((fw - 1) >> 1);
    const sy = dy > 0 ? y + fh : dy < 0 ? y - 1 : y + ((fh - 1) >> 1);
    return this.inBounds(sx, sy) ? this.idx(sx, sy) : null;
  }
  workSpotOf(th: Thing): number | null {
    return THING_BY_KEY[th.def].workSpot ? this.spotAt(th.x, th.y, th.rot ?? 0, th.def) : null;
  }
  /** 立ち位置にできるマス: 通れる地形で、壁・家具・防衛設備（設計図を含む）がない */
  private spotFree(i: number, ignoreId = 0): boolean {
    const t = TERRAINS[this.map.tiles[i]];
    if (!t.passable) return false;
    const m = this.mainAt(i);
    return !m || m.id === ignoreId || ['plant', 'crop'].includes(THING_BY_KEY[m.def].category);
  }
  isBlockedSpot(i: number, ignoreId = 0): boolean {
    return !this.spotFree(i, ignoreId);
  }
  /** このマスがどれかの作業台の立ち位置か */
  isWorkSpot(i: number, ignoreId = 0): boolean {
    if (this.spotCache.v !== this.version) {
      this.spotCache.v = this.version;
      this.spotCache.map.clear();
      for (const th of this.things.values()) {
        const s = this.workSpotOf(th);
        if (s !== null) this.spotCache.map.set(s, th.id);
      }
    }
    const id = this.spotCache.map.get(i);
    return id !== undefined && id !== ignoreId;
  }
  private spotCache = { v: -1, map: new Map<number, number>() };
  /** 作業台を使うときに向かう場所（立ち位置。ふさがっていれば隣ならどこでも） */
  benchSpot(th: Thing): { i: number; adjacent: boolean } {
    const s = this.workSpotOf(th);
    if (s !== null && this.walkable(s)) return { i: s, adjacent: false };
    return { i: this.idx(th.x, th.y), adjacent: true };
  }
  placeBlueprint(def: string, x: number, y: number, rot = 0, stuff?: string): boolean {
    const d = THING_BY_KEY[def];
    const st = hasStuff(def) ? stuff && inStuffGroup(stuffGroupOf(d.cost)!, stuff) ? stuff : d.stuff : undefined;
    if (!this.canPlace(def, x, y, rot, st)) return false;
    // ドアを壁の上に: 壁の設計図なら取り消して置き換え、完成した壁なら重ねておく（完成時に壁を解体）
    const i = this.idx(x, y);
    let wall = this.wallForDoor(def, i);
    if (wall?.bp) {
      this.cancelBlueprint(wall);
      wall = undefined;
    }
    this.addThing(def, x, y, { bp: { delivered: {}, progress: 0, ...(wall ? { onWall: wall.id } : {}) }, ...(d.rotatable && rot ? { rot } : {}), ...(st ? { stuff: st } : {}) });
    if (wall) this.mainGrid[i] = wall.id;
    this.autoExpandHome(def, x, y, rot);
    return true;
  }
  designate(type: Designation, x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    if (type === 'cut') {
      const m = this.mainAt(i);
      if (!m || !['plant', 'crop'].includes(THING_BY_KEY[m.def].category)) return false;
    } else if (type === 'mine') {
      if (!TERRAINS[this.map.get(x, y)].minable) return false;
    } else {
      // 解体: 壁・家具 → 絨毯 → 魔導線の順（床は「床を剥がす」でだけ）
      const m = type === 'deconduit' ? this.conduitAt(i) : type === 'unfloor' ? this.floorAt(i) : type === 'uninstall' ? this.mainAt(i) ?? this.rugAt(i) : this.mainAt(i) ?? this.rugAt(i) ?? this.conduitAt(i);
      return !!m && this.designateThing(m, type);
    }
    this.designations.set(i, type);
    this.version++;
    return true;
  }
  /** 物を指定して解体・撤去（設計図なら取り消す）。家具の下の絨毯など、マスの一番上でない物にも使う */
  designateThing(m: Thing, type: 'deconstruct' | 'uninstall' | 'deconduit' | 'unfloor'): boolean {
    if (m.bp) return this.cancelBlueprint(m), true;
    const dw = this.doorOnWall(m.id);
    if (dw) return this.cancelBlueprint(dw), true;
    if (['plant', 'crop'].includes(THING_BY_KEY[m.def].category)) return false;
    if (type === 'uninstall' && !this.canReinstall(m)) return false;
    // 大きい家具は左上のマスに指定（端なので隣から作業できる）
    const o = this.idx(m.x, m.y);
    if (this.designations.has(o)) return false;
    this.designations.set(o, type);
    this.version++;
    return true;
  }
  cancelBlueprint(th: Thing): void {
    if (!th.bp) return;
    for (const [k, n] of Object.entries(th.bp.delivered)) {
      if (n <= 0) continue;
      const pk = th.bp.pack && k === packKey(th.def) ? th.bp.keep : undefined;
      this.dropItem(th.x, th.y, k, n, pk?.q ?? 0, 0, pk ? keepWithoutQ(pk) : undefined);
    }
    const held = th.bp.held;
    this.removeThing(th.id);
    // 取り外し済みの家具: 元の場所に戻す（ふさがっていれば行き先にそのまま置く）
    if (held) {
      const back = !this.placeProblem(held.def, held.x, held.y, held.rot ?? 0, -1);
      this.putThing(held, back ? held.x : th.x, back ? held.y : th.y, back ? held.rot : th.rot);
    }
  }

  // ---------- 家具の再設置 ----------
  /** 再設置できる物（置いてある家具・防衛設備） */
  canReinstall(th: Thing): boolean {
    return !th.bp && !THING_BY_KEY[th.def].fixed && ['furniture', 'defense'].includes(THING_BY_KEY[th.def].category);
  }
  /** この家具の再設置の行き先（設計図） */
  reinstallOf(id: number): Thing | undefined {
    for (const th of this.things.values()) if (th.bp?.from === id) return th;
    return undefined;
  }
  /**
   * 再設置の行き先に置けない理由（置けるなら null）。元の家具が今あるマスと、前に決めた行き先には重なってよい
   * （2×2 を1マスずらす・その場で回す）。元と同じ場所・向きは置けない
   */
  reinstallProblem(id: number, x: number, y: number, rot = 0): string | null {
    const th = this.things.get(id);
    if (!th || !this.canReinstall(th)) return '再設置できません';
    const r = THING_BY_KEY[th.def].rotatable ? rot : 0;
    if (th.x === x && th.y === y && (th.rot ?? 0) === r) return 'いまと同じ場所です';
    // 前に決めた行き先の設計図のマスは空いているものとして調べる
    const old = this.reinstallOf(id);
    const freed = old ? this.tilesOf(old).filter((i) => this.mainGrid[i] === old.id) : [];
    for (const i of freed) this.mainGrid[i] = 0;
    const p = this.placeProblem(th.def, x, y, rot, id);
    for (const i of freed) this.mainGrid[i] = old!.id;
    return p;
  }
  /** 再設置の行き先を決める（前の予定は取り消し）。行き先の設計図は、元の家具と重なるマスを取り外すまで元の家具に譲る */
  placeReinstall(id: number, x: number, y: number, rot = 0): boolean {
    const th = this.things.get(id);
    if (!th || this.reinstallProblem(id, x, y, rot)) return false;
    const old = this.reinstallOf(id);
    if (old) this.cancelBlueprint(old);
    this.addThing(th.def, x, y, { bp: { delivered: {}, progress: 0, from: id }, ...(THING_BY_KEY[th.def].rotatable && rot ? { rot } : {}) });
    const g = this.grid(THING_BY_KEY[th.def]);
    for (const i of this.tilesOf(th)) g[i] = th.id;
    this.autoExpandHome(th.def, x, y, rot);
    return true;
  }
  /** 元の家具を取り外して、行き先の設計図に預ける（元の家具のマスが空いたら設計図が入る） */
  uninstall(bp: Thing): void {
    const th = bp.bp?.from ? this.things.get(bp.bp.from) : undefined;
    if (!th || !bp.bp) return;
    bp.bp.held = structuredClone(th);
    this.removeThing(th.id);
    const g = this.grid(THING_BY_KEY[bp.def]);
    for (const i of this.tilesOf(bp)) if (!g[i]) g[i] = bp.id;
  }
  /** 行き先に据え付ける（向き・持ち主・魔石・作りかけなどはそのまま） */
  finishReinstall(bp: Thing): void {
    const held = bp.bp?.held;
    if (!held) return;
    this.removeThing(bp.id);
    this.putThing(held, bp.x, bp.y, bp.rot);
    if (THING_BY_KEY[held.def].blocks) for (const i of this.tilesOf(held)) this.displaceFrom(i);
  }
  /** 物をそのままの ID で置き直す */
  private putThing(th: Thing, x: number, y: number, rot?: number): void {
    th.x = x;
    th.y = y;
    if (rot) th.rot = rot;
    else delete th.rot;
    this.things.set(th.id, th);
    const g = this.grid(THING_BY_KEY[th.def]);
    for (const i of this.tilesOf(th)) g[i] = th.id;
    if (THING_BY_KEY[th.def].category === 'structure' || THING_BY_KEY[th.def].holdsRoof) this.structureVersion++;
    this.touchAether(THING_BY_KEY[th.def]);
    this.decorVersion++;
    this.version++;
  }
  /** 指定・設計図の取り消し */
  cancelAt(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    let changed = this.designations.delete(i);
    // 大きい物の指定は左上のマスにある
    const top = this.mainAt(i) ?? this.rugAt(i);
    if (!changed && top) changed = this.designations.delete(this.idx(top.x, top.y));
    for (const th of [this.mainAt(i), this.rugAt(i), this.floorAt(i), this.conduitAt(i)]) if (th?.bp) (this.cancelBlueprint(th), (changed = true));
    if (changed) this.version++;
    return changed;
  }
  // ---------- ゾーン ----------
  zoneAt(i: number): Zone | undefined {
    const id = this.zoneGrid[i];
    return id ? this.zones.get(id) : undefined;
  }
  isStockpile(i: number): boolean {
    return this.zoneAt(i)?.kind === 'stockpile';
  }
  isPasture(i: number): boolean {
    return this.zoneAt(i)?.kind === 'pasture';
  }
  /** 農業ゾーンのマスなら育てる作物 */
  cropAt(i: number): string | undefined {
    const z = this.zoneAt(i);
    return z?.kind === 'farm' ? z.crop : undefined;
  }
  /** このマスの肥沃度（作物ごと。浅瀬は米だけ） */
  cropFertilityAt(crop: string, i: number): number {
    const c = CROP_BY_KEY[crop];
    return c ? cropFertility(c, TERRAINS[this.map.tiles[i]]) : 0;
  }
  /** このマスに作物の種をまけるか（研究済みで、育つ地面） */
  canSow(crop: string, i: number): boolean {
    const c = CROP_BY_KEY[crop];
    return !!c && this.isResearched(c.research) && this.cropFertilityAt(crop, i) > 0;
  }
  hasZone(kind: ZoneKind): boolean {
    for (const z of this.zones.values()) if (z.kind === kind) return true;
    return false;
  }
  paintZone(kind: ZoneKind, tiles: number[], prefer?: number): number {
    const n = paintZone(this, kind, tiles, prefer);
    // ゾーンにしたマスはコロニーゾーンにも入れる
    if (n && this.autoHome) setHomeTiles(this, tiles.filter((i) => this.zoneGrid[i]), true);
    return n;
  }

  // ---------- コロニーゾーン ----------
  inHome(i: number): boolean {
    return this.homeArea[i] === 1;
  }
  /** コロニーゾーンを塗る / 消す（変わったマスの数） */
  setHome(tiles: number[], on: boolean): number {
    return setHomeTiles(this, tiles, on);
  }
  private autoExpandHome(def: string, x: number, y: number, rot: number): void {
    if (this.autoHome) expandHomeForThing(this, def, x, y, rot);
  }

  // ---------- 耐久度 ----------
  /** 耐久度の最大（ステラタレットは置いたときの熟練度で決まる） */
  thingMaxHp(th: Thing): number {
    if (th.def === 'manawall') return fortressEffect(th.p ?? 0).hp;
    if (th.def === 'worldtree') return WORLDTREE_HP[worldTreeStage(th)];
    return th.def === 'starturret' ? stellarEffect(th.p ?? 0).hp : maxHp(th.def, stuffOf(th));
  }
  /** 今の耐久度（耐久度のない物は 0） */
  thingHp(th: Thing): number {
    const m = this.thingMaxHp(th);
    return th.hp === undefined ? m : Math.min(m, th.hp);
  }
  /** 傷ついているか（設計図は数えない） */
  isDamaged(th: Thing): boolean {
    return !th.bp && th.hp !== undefined && th.hp < this.thingMaxHp(th);
  }
  /** 物を傷つける。0になったら壊れる（素材の1割を落とす）。壊れたら true */
  damageThing(th: Thing, dmg: number, by?: string): boolean {
    const m = this.thingMaxHp(th);
    if (!m || th.bp || !this.things.has(th.id)) return false;
    const before = this.thingHp(th);
    th.hp = Math.max(0, before - dmg);
    if (Math.ceil(th.hp / 5) !== Math.ceil(before / 5)) this.version++;
    if (th.hp > 0) return false;
    this.destroyThing(th, by);
    return true;
  }
  /** 耐久度0で壊れる: 中身を落とし、素材（建築コスト）の1割を落とす */
  destroyThing(th: Thing, by?: string): void {
    this.removeThing(th.id);
    this.dropCraftContents(th);
    if (th.buried) this.dropCorpse(th.x, th.y, th.buried.def, th.buried.name, CORPSE_BONES_DAYS);
    for (const [k, n] of Object.entries(thingCost(th.def, stuffOf(th)))) {
      const back = Math.floor(n * 0.1 + this.rng.next()); // 1割（端数は確率で）
      if (back > 0) this.dropItem(th.x, th.y, k, back);
    }
    this.onLog(`🧱 ${thingName(th)}が${by ? `${by}に` : ''}壊された`);
  }
  /** 修理（耐久度を足す。満タンになったら true） */
  repairThing(th: Thing, amount: number): boolean {
    const m = this.thingMaxHp(th);
    const before = this.thingHp(th);
    const hp = Math.min(m, before + amount);
    if (Math.ceil(hp / 10) !== Math.ceil(before / 10)) this.version++;
    if (hp >= m) {
      delete th.hp;
      this.version++;
      return true;
    }
    th.hp = hp;
    return false;
  }
  /** 自然の壁の耐久度（自然の壁でなければ 0） */
  rockHpAt(i: number): number {
    const m = TERRAINS[this.map.tiles[i]].hp ?? 0;
    return m ? Math.min(m, this.rockHp.get(i) ?? m) : 0;
  }
  /** 自然の壁を傷つける。0になったら岩の地面になって素材の1割を落とす。壊れたら true */
  damageRock(i: number, dmg: number): boolean {
    const t = TERRAINS[this.map.tiles[i]];
    if (!t.hp) return false;
    const hp = this.rockHpAt(i) - dmg;
    this.version++;
    if (hp > 0) {
      this.rockHp.set(i, hp);
      return false;
    }
    this.rockHp.delete(i);
    const [x, y] = this.xy(i);
    this.map.tiles[i] = TERRAIN_BY_KEY.rockfloor.id;
    this.designations.delete(i);
    roofSupportLost(this, i);
    this.structureVersion++;
    this.terrainVersion++;
    for (const [k, n] of Object.entries(t.minable ?? {})) {
      const back = Math.floor(n * 0.1 + this.rng.next());
      if (back > 0) this.dropItem(x, y, k, back);
    }
    return true;
  }
  clearZones(tiles: number[]): number {
    return clearZoneTiles(this, tiles);
  }
  /** 1マスだけ備蓄所を塗る（テスト・デバッグ用） */
  setStockpile(x: number, y: number, on: boolean): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    return (on ? paintZone(this, 'stockpile', [i]) : this.isStockpile(i) ? clearZoneTiles(this, [i]) : 0) > 0;
  }
  canFarm(x: number, y: number): boolean {
    return this.inBounds(x, y) && (TERRAINS[this.map.get(x, y)].fertility ?? 0) > 0;
  }
  setZoneCrop(z: Zone, crop: string): void {
    z.crop = crop;
    this.version++;
  }
  setZoneSowing(z: Zone, allow: boolean): void {
    z.noSow = !allow;
    this.version++;
  }
  setZonePriority(z: Zone, p: number): void {
    z.priority = Math.max(0, Math.min(4, p));
    this.version++;
  }
  /** 備蓄所の許可を切り替える（defs をまとめて） */
  setZoneAllow(z: Zone, defs: string[], allow: boolean): void {
    const deny = new Set(z.deny ?? []);
    for (const d of defs) allow ? deny.delete(d) : deny.add(d);
    z.deny = [...deny].sort();
    this.version++;
  }
  deleteZone(z: Zone): void {
    clearZoneTiles(this, z.tiles);
  }

  placeTemplate(key: string, cx: number, cy: number): number {
    const t = TEMPLATE_BY_KEY[key];
    const ox = cx - Math.floor(t.rows[0].length / 2), oy = cy - Math.floor(t.rows.length / 2);
    let n = 0;
    const store: number[] = [];
    t.rows.forEach((row, dy) => {
      [...row].forEach((ch, dx) => {
        const x = ox + dx, y = oy + dy;
        const main = ch === '#' ? 'wall' : ch === 'D' ? 'door' : ch === 'B' ? 'bed' : null;
        if (main && this.placeBlueprint(main, x, y)) n++;
        if ((ch === '.' || (t.floorUnder && (ch === 'B' || ch === 'D'))) && this.placeBlueprint('floor', x, y)) n++;
        if (ch === 'S' && this.inBounds(x, y)) store.push(this.idx(x, y));
      });
    });
    return n + paintZone(this, 'stockpile', store);
  }

  // ---------- 結果系（ジョブ完了時） ----------
  /** 設計図の完成。builderLevel: 建てた住人の建設スキル（品質のある家具に品質が付く） */
  finishBlueprint(th: Thing, builderLevel?: number): void {
    const bp = th.bp;
    // 壁の上のドア: 壁を解体して（資材の半分が戻る）そのマスに入る
    if (bp?.onWall) {
      const wall = this.things.get(bp.onWall);
      if (wall) this.deconstruct(wall);
      bp.onWall = undefined;
      for (const i of this.tilesOf(th)) if (!this.mainGrid[i]) this.mainGrid[i] = th.id;
    }
    th.bp = undefined;
    const d = THING_BY_KEY[th.def];
    if (d.category === 'structure' || d.holdsRoof) this.structureVersion++;
    this.touchAether(d);
    if (fuelSpec(d)) th.fuel = 0;
    // 梱包品から設置: 品質・魔石の残り・餌箱の中身を戻す
    if (bp?.pack) {
      if (bp.keep?.fuel !== undefined) th.fuel = bp.keep.fuel;
      if (bp.keep?.feed !== undefined) th.feed = bp.keep.feed;
      if (bp.keep?.q) th.q = bp.keep.q;
    } else if (d.quality && builderLevel !== undefined) {
      const q = rollQuality(this.rng, builderLevel);
      if (q) th.q = q;
    }
    this.decorVersion++;
    if (THING_BY_KEY[th.def].blocks) for (const i of this.tilesOf(th)) this.displaceFrom(i);
    this.version++;
  }
  /** 撤去: 家具を梱包してアイテムにする（魔石の残り・餌箱の中身はアイテムに残す。作りかけの材料はその場に） */
  uninstallToItem(th: Thing): void {
    this.removeThing(th.id);
    this.dropCraftContents(th);
    const keep: ThingKeep = {};
    if (th.fuel !== undefined) keep.fuel = th.fuel;
    if (th.feed !== undefined) keep.feed = th.feed;
    if (hasStuff(th.def)) keep.stuff = stuffOf(th);
    this.dropItem(th.x, th.y, packKey(th.def), 1, th.q ?? 0, 0, Object.keys(keep).length ? keep : undefined);
  }
  /** 梱包アイテムから設置できる残りの数（設置予定の分を引く）。stuff: 材質（省略 = どの材質でも） */
  packsAvailable(def: string, stuff?: string): number {
    let pending = 0;
    for (const th of this.things.values()) if (th.def === def && th.bp?.pack && !(th.bp.delivered[packKey(def)] ?? 0) && (stuff === undefined || stuffOf(th) === stuff)) pending++;
    const pk = packKey(def);
    const fits = (s: ItemStack | null | undefined) => !!s && s.def === pk && (stuff === undefined || itemStuff(s) === stuff);
    let n = 0;
    for (const s of this.items.values()) if (fits(s)) n += s.count;
    for (const c of this.colonists) {
      if (fits(c.carry)) n += c.carry!.count;
      if (c.inv) for (const st of c.inv) if (fits(st)) n += st.count;
    }
    return n - pending;
  }
  /** 梱包アイテムの材質ごとの数（設置予定の分を引く。0個の材質は出さない） */
  packStuffs(def: string): [string | undefined, number][] {
    const seen = new Set<string | undefined>();
    const pk = packKey(def);
    for (const s of this.items.values()) if (s.def === pk) seen.add(itemStuff(s));
    for (const c of this.colonists) for (const st of [c.carry, ...(c.inv ?? [])]) if (st?.def === pk) seen.add(itemStuff(st));
    return [...seen].map((st) => [st, this.packsAvailable(def, st)] as [string | undefined, number]).filter(([, n]) => n > 0);
  }
  /** 梱包アイテムから設置する設計図を置く（stuff: 使う梱包品の材質。省略 = 残っているどれか） */
  placeInstall(def: string, x: number, y: number, rot = 0, stuff?: string): boolean {
    const st = hasStuff(def) ? stuff ?? this.packStuffs(def)[0]?.[0] : undefined;
    if (this.packsAvailable(def, st) <= 0 || this.placeProblem(def, x, y, rot, -1)) return false;
    this.addThing(def, x, y, { bp: { delivered: {}, progress: 0, pack: true }, ...(THING_BY_KEY[def].rotatable && rot ? { rot } : {}), ...(st ? { stuff: st } : {}) });
    this.autoExpandHome(def, x, y, rot);
    return true;
  }
  deconstruct(th: Thing): void {
    this.removeThing(th.id);
    this.dropCraftContents(th);
    // お墓を壊すと中の死体（白骨）が出てくる
    if (th.buried) this.dropCorpse(th.x, th.y, th.buried.def, th.buried.name, CORPSE_BONES_DAYS);
    for (const [k, n] of Object.entries(thingCost(th.def, stuffOf(th)))) {
      const back = Math.floor(n * 0.5);
      if (back > 0) this.dropItem(th.x, th.y, k, back);
    }
  }
  mineTile(i: number): void {
    const t = TERRAINS[this.map.tiles[i]];
    const [x, y] = this.xy(i);
    this.map.tiles[i] = TERRAIN_BY_KEY.rockfloor.id;
    this.designations.delete(i);
    this.rockHp.delete(i);
    roofSupportLost(this, i);
    this.structureVersion++;
    this.terrainVersion++;
    this.version++;
    for (const [k, n] of Object.entries(t.minable ?? {})) this.dropItem(x, y, k, n);
  }

  // ---------- セーブ ----------
  serialize(): SaveData {
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      seed: this.seed,
      tick: this.tick,
      rngState: this.rng.state,
      map: { width: this.map.width, height: this.map.height, tiles: encodeTiles(this.map.tiles) },
      colonists: structuredClone(this.colonists),
      nextId: this.nextId,
      things: structuredClone([...this.things.values()]),
      items: [...this.items.entries()].map(([i, s]) => [i, { ...s }]),
      designations: [...this.designations.entries()],
      zones: structuredClone([...this.zones.values()]),
      nextZoneId: this.nextZoneId,
      bills: structuredClone(this.bills),
      nextBillId: this.nextBillId,
      animals: structuredClone(this.animals),
      research: structuredClone(this.research),
      roomTemps: this.roomTempSamples(),
      enemies: structuredClone(this.enemies),
      raidGroups: structuredClone(this.raidGroups),
      nextThreatAt: this.nextThreatAt,
      adaptation: this.adaptation,
      factions: structuredClone(this.factions),
      visitors: structuredClone(this.visitors),
      pendingEvents: structuredClone(this.pendingEvents),
      nextEventAt: this.nextEventAt,
      weather: this.weather ? { ...this.weather } : null,
      biome: this.biome,
      filth: [...this.filth.entries()].map(([i, f]) => [i, { ...f }]),
      nextWildAt: this.nextWildAt,
      wildTarget: this.wildTarget,
      wildDay: this.wildDay,
      homeArea: encodeTiles(this.homeArea),
      autoHome: this.autoHome,
      roof: encodeTiles(this.roof),
      roofArea: encodeTiles(this.roofArea),
      rockHp: [...this.rockHp.entries()],
      sky: { ...this.sky },
      snow: this.snowAny ? encodeTiles(Uint8Array.from(this.snow, (v) => Math.round(v))) : undefined,
      fires: [...this.fires.map.entries()].map(([i, f]) => [i, Math.round(f.size * 1000) / 1000, Math.round(f.burn ?? 0)]),
      healZones: this.healZones.length ? structuredClone(this.healZones) : undefined,
      gravityZones: this.gravityZones.length ? structuredClone(this.gravityZones) : undefined,
      distortion: this.distortion && this.distortion.until > this.tick ? { ...this.distortion } : undefined,
      fuku: this.fuku && this.fuku.until > this.tick ? { ...this.fuku } : undefined,
      foxLamps: this.foxLamps.length ? this.foxLamps.map((l) => ({ ...l })) : undefined,
      hoards: this.hoards.length ? this.hoards.map((h) => ({ ...h })) : undefined,
      tideZones: this.tideZones.length ? this.tideZones.map((z) => ({ ...z })) : undefined,
      sprouts: this.sprouts.length ? this.sprouts.map((z) => ({ ...z })) : undefined,
    };
  }

  /** 部屋温度を「部屋の中のどれか1タイル → 温度」で保存（部屋番号は再計算で変わるため） */
  private roomTempSamples(): [number, number][] {
    this.ensureRooms();
    const seen = new Set<number>();
    const out: [number, number][] = [];
    for (let i = 0; i < this.roomOf.length; i++) {
      const r = this.roomOf[i];
      if (!r || seen.has(r)) continue;
      seen.add(r);
      out.push([i, this.roomTemps.get(r)!]);
    }
    return out;
  }

  static deserialize(raw: unknown): World {
    const d = migrate(raw);
    const map = new GridMap(d.map.width, d.map.height, decodeTiles(d.map.tiles));
    const w = new World(d.seed, map, new Rng(d.rngState));
    w.biome = d.biome && BIOME_BY_KEY[d.biome] ? d.biome : DEFAULT_BIOME;
    // v7以前: スチールの鉱脈、v49以前: 珍しい鉱脈（ヒスイ・ミスリル・ゴールド・銀・アダマン）を足す
    if (d.version < 50) addVeins(map, d.seed, w.biome, [...(d.version < 8 ? ['ironvein'] : []), ...RARE_VEINS.map((v) => v.key)]);
    w.tick = d.tick;
    w.nextId = d.nextId;
    for (const th of d.things ?? []) {
      w.things.set(th.id, th);
      if (th.bp?.onWall) continue; // 壁の上のドアの設計図: マスは壁のもの
      if (d.version < 16 && th.def === 'hotspring') continue; // 2×2 になったので後で置き直す
      if (d.version < 34 && th.def === 'bed') continue; // 1×2 になったので後で置き直す
      const g = w.grid(THING_BY_KEY[th.def]);
      for (const i of w.tilesOf(th)) g[i] = th.id;
    }
    // 再設置の行き先の設計図が元の家具と重なっているマスは、元の家具のもの
    for (const th of w.things.values()) {
      if (!th.bp?.from || th.bp.held) continue;
      const orig = w.things.get(th.bp.from);
      if (!orig) continue;
      const g = w.grid(THING_BY_KEY[orig.def]);
      for (const i of w.tilesOf(orig)) g[i] = orig.id;
    }
    // v13以前: 作業台に立ち位置がなかった → 立ち位置が空いている向きに回す（どこも空いていなければそのまま）
    if (d.version < 14) {
      for (const th of w.things.values()) {
        if (!THING_BY_KEY[th.def].workSpot) continue;
        const s = w.workSpotOf(th);
        if (s !== null && !w.isBlockedSpot(s, th.id)) continue;
        const r = [0, 1, 2, 3].find((r) => !w.placeProblem(th.def, th.x, th.y, r, th.id));
        if (r !== undefined) th.rot = r;
      }
    }
    // v12以前: 椅子に向きがなかった → 上下左右の隣のテーブルの方を向かせる
    if (d.version < 13) {
      for (const th of w.things.values()) {
        if (!THING_BY_KEY[th.def].seat || th.rot !== undefined) continue;
        const r = DIRS.findIndex(([dx, dy]) => w.inBounds(th.x + dx, th.y + dy) && !!THING_BY_KEY[w.mainAt(w.idx(th.x + dx, th.y + dy))?.def ?? '']?.table);
        if (r > 0) th.rot = r;
      }
    }
    for (const [i, s] of d.items ?? []) w.items.set(i, dropStaleQuality(s));
    for (const [i, t] of d.designations ?? []) w.designations.set(i, t);
    for (const [i, f] of d.filth ?? []) w.filth.set(i, f);
    // v15以前: 温泉は1マスだった → 2×2 が置ける位置にずらす。どこにも置けなければ梱包して足元に置く
    if (d.version < 16) {
      for (const th of [...w.things.values()]) {
        if (th.def !== 'hotspring') continue;
        const at = [[0, 0], [-1, 0], [0, -1], [-1, -1]].map(([dx, dy]) => [th.x + dx, th.y + dy]).find(([x, y]) => !w.placeProblem(th.def, x, y, 0, -1));
        if (at) {
          [th.x, th.y] = at;
          for (const i of w.tilesOf(th)) w.mainGrid[i] = th.id;
        } else {
          w.things.delete(th.id);
          if (!th.bp) w.dropItem(th.x, th.y, packKey(th.def), 1);
          else for (const [k, n] of Object.entries(th.bp.delivered)) if (n > 0) w.dropItem(th.x, th.y, k, n);
        }
      }
    }
    // v33以前: ベッドは1マスだった → 元のマスを枕にして 1×2 が置ける向きにする。どこにも置けなければ梱包して足元に置く
    if (d.version < 34) {
      for (const th of [...w.things.values()]) {
        if (th.def !== 'bed') continue;
        const ox = th.x, oy = th.y;
        const r0 = th.rot ?? 0;
        const at = [r0, 0, 2, 1, 3].map((r) => {
          const x = r === 1 ? ox - 1 : ox, y = r === 2 ? oy - 1 : oy;
          return [x, y, r] as const;
        }).find(([x, y, r]) => !w.placeProblem('bed', x, y, r, -1) && bedHead({ x, y, rot: r })[0] === ox && bedHead({ x, y, rot: r })[1] === oy);
        if (at) {
          [th.x, th.y] = at;
          if (at[2]) th.rot = at[2];
          else delete th.rot;
          for (const i of w.tilesOf(th)) w.mainGrid[i] = th.id;
        } else {
          w.things.delete(th.id);
          if (!th.bp) w.dropItem(ox, oy, packKey(th.def), 1);
          else for (const [k, n] of Object.entries(th.bp.delivered)) if (n > 0) w.dropItem(ox, oy, k, n);
        }
      }
    }
    if (d.zones) {
      for (const z of d.zones) {
        w.zones.set(z.id, z);
        for (const i of z.tiles) w.zoneGrid[i] = z.id;
      }
      w.nextZoneId = d.nextZoneId ?? Math.max(0, ...d.zones.map((z) => z.id)) + 1;
    } else {
      // v14以前: マスごとの印 → つながったかたまりごとのゾーン
      migrateZones(w, d.stockpile ?? [], d.fields ?? [], d.noSow ?? [], d.pasture ?? []);
    }
    if (d.bills) {
      w.bills = d.bills.filter((b) => RECIPE_BY_KEY[b.recipe]);
      w.nextBillId = d.nextBillId ?? Math.max(0, ...w.bills.map((b) => b.id)) + 1;
    } else {
      // v47以前: 目標数 → 注文（数のある目標は「N個まで」、∞は「無制限」）
      for (const b of billsFromTargets(d.cookTargets ?? {}, d.cookPaused ?? [], !!d.humanMeatCooking, RECIPES)) w.bills.push({ ...b, id: w.nextBillId++ });
    }
    w.animals = d.animals ?? [];
    // v44以前: 召喚獣が運んでいた物は summon.carry → インベントリへ（荷下ろしで備蓄所へ）
    for (const a of w.animals) {
      const sc = a.summon as { carry?: ItemStack } | undefined;
      if (!sc?.carry) continue;
      invAdd(a, sc.carry);
      delete sc.carry;
      if (a.summon!.job?.kind === 'haul') delete a.summon!.job;
    }
    for (const a of w.animals) {
      // v21以前: 体力だけ → 部位ごとの体
      const old = a as Animal & { hp?: number };
      const def = ANIMAL_BY_KEY[a.def];
      if (!a.health && def) a.health = healthFromFrac(def.body, def.bodySize, old.hp !== undefined ? old.hp / ({ piyo: 25, moongoat: 60, cloudsheep: 65, hare: 20, deer: 80 }[a.def] ?? 50) : 1);
      delete old.hp;
      // v27以前: 家畜の世話と調教（服従3・ほかは0、放牧地、眠気満タン）
      if (a.tame && !a.train && !a.summon) initTame(a);
    }
    if (d.research) w.research = d.research;
    // v11以前: 研究ポイントの単位を1/10に（研究コストを1/10にしたため）
    if (d.version < 12) for (const k of Object.keys(w.research.progress)) w.research.progress[k] /= 10;
    // v22以前: 迷い込み・獲物の群れ → 野生の動物の出入り（1時間ごと）
    w.nextWildAt = d.nextWildAt ?? w.tick + TICKS_PER_HOUR;
    w.wildTarget = d.wildTarget ?? 0;
    w.wildDay = d.wildDay ?? -1;
    w.enemies = d.enemies ?? [];
    // v43以前: 敵が奪った物は carry に1つ → インベントリへ
    for (const e of w.enemies as (Enemy & { carry?: ItemStack })[]) {
      if (!e.carry) continue;
      (e.inv ??= []).push({ ...e.carry, stolen: true });
      delete e.carry;
    }
    for (const e of w.enemies) {
      // v21以前: 体力だけ → 部位ごとの体
      const old = e as Enemy & { hp?: number; maxHp?: number };
      const def = ENEMY_BY_KEY[e.def];
      if (!e.health && def) e.health = healthFromFrac(def.body, def.bodySize, old.maxHp ? (old.hp ?? 0) / old.maxHp : 1);
      delete old.hp;
      delete old.maxHp;
    }
    for (const f of Object.keys(w.factions)) if (d.factions?.[f]) w.factions[f] = d.factions[f];
    w.visitors = d.visitors ?? [];
    // v45以前: 行商人の売り物と銀貨は stock・silver → インベントリへ
    for (const v of w.visitors as (Visitor & { stock?: ItemStack[]; silver?: number })[]) {
      for (const s of v.stock ?? []) invAdd(v, dropStaleQuality(s));
      if (v.silver) invAdd(v, { def: 'silver', count: v.silver });
      delete v.stock;
      delete v.silver;
    }
    w.pendingEvents = d.pendingEvents ?? [];
    w.nextEventAt = d.nextEventAt ?? Math.max(w.nextEventAt, w.tick + TICKS_PER_DAY);
    w.weather = d.weather ?? null;
    w.raidGroups = d.raidGroups ?? {};
    const nextThreat = d.nextThreatAt ?? d.nextRaidAt; // v31以前は nextRaidAt
    w.adaptation = d.adaptation ?? 0;
    if (nextThreat !== undefined) w.nextThreatAt = nextThreat;
    else w.nextThreatAt = Math.max(w.nextThreatAt, w.tick + 2 * TICKS_PER_DAY); // 古いセーブはすぐ襲われないように
    // 屋根は部屋の判定（室温の読み込み）より先に入れる
    // 屋根（v60以前: 岩山に岩盤の屋根、壁で囲まれた所に屋根を張った状態にする）
    const roof = d.roof ? decodeTiles(d.roof) : null;
    if (roof && roof.length === w.roof.length) w.roof.set(roof);
    else {
      initRockRoofs(w);
      const { enclosed } = computeRooms(w);
      const inside: number[] = [];
      for (let i = 0; i < enclosed.length; i++) if (enclosed[i]) inside.push(i);
      for (const i of withWalls(w, inside)) if (!w.roof[i]) w.roof[i] = 1;
    }
    const roofArea = d.roofArea ? decodeTiles(d.roofArea) : null;
    if (roofArea && roofArea.length === w.roofArea.length) w.roofArea.set(roofArea);
    w.roofVersion++; // 部屋の判定を屋根を入れたあとで作り直す
    rebuildRoofTodo(w);
    for (const [i, t] of d.roomTemps ?? []) {
      const r = w.roomAt(i);
      if (r) w.roomTemps.set(r, t);
    }
    w.colonists = d.colonists.map((c) => normalizeColonist(c));
    if (d.version < 19) for (const c of w.colonists) if (c.gender === 'none') c.gender = hashGender(c.id); // v18: 無性がふつうに生まれていた
    fixPartnerGenders(w);
    for (const c of w.colonists) c.look = fixLook(c.look, w.seed, c.id, c.species, c.gender); // v23以前: 見た目なし（IDから決める）
    // v25以前: 特性なし（シードとIDから決める）。今の恋人と恋愛対象が合わなければ恋愛対象の特性を外す
    for (const c of w.colonists) if (!Array.isArray(c.traits)) c.traits = rollTraits(w.seed, c.id);
    if (d.version < 26) {
      for (const c of w.colonists) {
        const p = w.colonists.find((o) => o.id === c.partner);
        if (p && !romanceOk(c, p)) for (const x of [c, p]) x.traits = x.traits.filter((k) => TRAIT_BY_KEY[k]?.group !== 'sexuality');
      }
    }
    // v28以前: 衣服の枠なし → 簡素な衣類からはじめの服を着せる（シードとIDのハッシュで決める）
    if (d.version < 29) for (const c of w.colonists) dressStarter(c, w.seed);
    // v26以前: 料理のレシピが変わった → 作りかけの料理は材料をその場に戻して選び直す
    if (d.version < 27) {
      for (const th of w.things.values()) {
        const bench = THING_BY_KEY[th.def].workbench;
        if (!th.craft || bench !== 'stove') continue;
        w.dropCraftContents(th);
        th.craft = undefined;
      }
    }
    // コロニーゾーン（v29以前: 今ある建物とゾーンから作る）
    if (d.homeArea) {
      const h = decodeTiles(d.homeArea);
      if (h.length === w.homeArea.length) w.homeArea.set(h);
    } else buildInitialHome(w);
    w.autoHome = d.autoHome ?? true;
    for (const [i, hp] of d.rockHp ?? []) if (TERRAINS[map.tiles[i]]?.hp) w.rockHp.set(i, hp);
    // v30以前: 天気なし（晴れから。乱数は使わない）
    if (d.sky && SKY_BY_KEY[d.sky.kind]) w.sky = { ...d.sky };
    else w.sky = { kind: 'clear', until: w.tick + 6 * TICKS_PER_HOUR };
    if (d.snow) {
      const sn = decodeTiles(d.snow);
      if (sn.length === w.snow.length) w.snow.set(sn);
      w.snowAny = w.snow.some((v) => v > 0);
    }
    for (const [i, size, burn] of d.fires ?? []) if (i >= 0 && i < w.snow.length) w.fires.map.set(i, burn ? { size, burn } : { size });
    w.healZones = (d.healZones ?? []).filter((z) => z.until > w.tick); // v36以前はなし
    w.gravityZones = (d.gravityZones ?? []).filter((z) => z.until > w.tick); // v37以前はなし
    w.distortion = d.distortion && d.distortion.until > w.tick ? { ...d.distortion } : null; // v41以前はなし
    if (d.fuku && d.fuku.until > w.tick) w.fuku = { ...d.fuku }; // v54以前はなし
    w.foxLamps = (d.foxLamps ?? []).filter((l) => l.until > w.tick).map((l) => ({ ...l })); // v55以前はなし
    w.hoards = (d.hoards ?? []).filter((h) => h.until > w.tick).map((h) => ({ ...h })); // v56以前はなし
    w.tideZones = (d.tideZones ?? []).filter((z) => z.until > w.tick).map((z) => ({ ...z })); // v57以前はなし
    w.sprouts = (d.sprouts ?? []).filter((z) => z.until > w.tick).map((z) => ({ ...z })); // v59以前はなし
    findWorldTree(w);
    if (d.version < 6) {
      const [hx, hy] = w.home();
      w.dropItem(hx, hy, 'silver', 150); // M4b: 取引用の銀貨
    }
    for (const c of w.colonists) for (const k of c.job?.reserve ?? []) w.reservations.set(k, c.id);
    for (const a of w.animals) for (const k of a.summon?.job?.reserve ?? []) w.reservations.set(k, a.id); // v39〜 召喚獣の仕事
    if (d.version < 2) {
      const cx = Math.floor(w.width / 2), cy = Math.floor(w.height / 2);
      w.populatePlants(cx, cy);
      w.dropItem(cx + 2, cy, 'wood', 80);
      w.dropItem(cx - 2, cy, 'berry', 40);
    }
    if (d.version < 51) migrateAether(w);
    w.rebuildActiveMagic(); // 守りの魔晶などがロード直後から動くように
    return w;
  }

  /** デバッグ・テスト用: 住人の仕事を全部やめさせる */
  resetJobs(): void {
    for (const c of this.colonists) releaseJob(c, this);
  }
}

export function newColonist(w: World, name: string, species: string, x: number, y: number): Colonist {
  const skills = {} as Colonist['skills'];
  for (const s of SKILLS) skills[s.key] = { level: w.rng.int(9), xp: 0 };
  const priorities = {} as Record<WorkType, Priority>;
  for (const wt of WORK_TYPES) priorities[wt.key] = DEFAULT_PRIORITY;
  const bio = rollBio(w.rng, { skills });
  const id = w.nextId++;
  const c: Colonist = {
    ...bio,
    look: rollLook(w.seed, id, species, bio.gender),
    id, name, species, x, y, fromX: x, fromY: y, moveProgress: 1, stepTicks: 1, path: [],
    needs: { food: 0.8 + w.rng.next() * 0.2, rest: 0.8 + w.rng.next() * 0.2, mood: 0.6, hp: 100, joy: 0.7 },
    health: newHealth(),
    skills, priorities, schedule: defaultSchedule(), thoughts: [], job: null, carry: null, thinkCooldown: 0, asleep: false, emote: null,
    ...combatDefaults(),
    gear: { ...emptyGear(), weapon: gearFromKey(w.rng.pick(['sword:wood', 'shortbow', 'staff'])) },
    rel: {}, partner: 0,
    traits: rollTraits(w.seed, id),
  };
  dressStarter(c, w.seed);
  return c;
}

function combatDefaults(): Pick<Colonist, 'gear' | 'drafted' | 'order' | 'cooldown' | 'downed' | 'tended' | 'carriedBy' | 'bedId'> {
  return {
    gear: { ...emptyGear(), weapon: { def: 'sword', q: 0, stuff: 'wood' } },
    drafted: false, order: null, cooldown: 0, downed: false, tended: false, carriedBy: 0, bedId: 0,
  };
}

/** 品質を除いた中身（品質は ItemStack.q に持たせる） */
function keepWithoutQ(k: ThingKeep): ThingKeep | undefined {
  const { q: _q, ...rest } = k;
  return Object.keys(rest).length ? rest : undefined;
}

/** 品質のないアイテム（料理など）に残った品質を外す（v19以前は料理に品質があった） */
function dropStaleQuality(s: ItemStack): ItemStack {
  if (s.q !== undefined && (!s.q || !hasQuality(s.def))) delete s.q;
  return s;
}

/** 古いセーブや欠けた項目を補う（乱数を消費しないこと: ロード後の再現性のため） */
export function normalizeColonist(raw: Partial<Colonist> & { id: number; name: string; species: string; x: number; y: number }): Colonist {
  const c = {
    fromX: raw.x, fromY: raw.y, moveProgress: 1, stepTicks: 1, path: [],
    needs: { food: 0.8, rest: 0.8, mood: 0.6, hp: 100, joy: 0.7 },
    skills: {}, priorities: {}, thoughts: [], job: null, carry: null, thinkCooldown: 0, asleep: false, emote: null,
    ...combatDefaults(),
    rel: {}, partner: 0,
    ...raw,
  } as Colonist;
  c.gear = { ...emptyGear(), ...c.gear }; // v28以前: 衣服の枠なし
  c.skills.art ??= { level: artLevelFromId(c.id), xp: 0 }; // v19以前: 芸術スキルなし
  for (const s of SKILLS) c.skills[s.key as SkillKey] ??= { level: 0, xp: 0 };
  if (c.carry) dropStaleQuality(c.carry);
  for (const wt of WORK_TYPES) c.priorities[wt.key] ??= DEFAULT_PRIORITY;
  if (!Array.isArray(c.schedule) || c.schedule.length !== 24) c.schedule = defaultSchedule(); // v16以前: 生活リズムなし
  c.needs.joy ??= 0.7; // 娯楽ゲージ追加前のセーブ
  c.thoughts = c.thoughts.filter((t) => t.key !== 'ateAtTable' && t.key !== 'sleptInBed'); // 廃止した思い
  c.magic = normalizeMagic(c.magic); // v34以前: 魔法なし
  if (!c.magic) delete c.magic;
  bioFromId(c); // v17以前: 性別・年齢・誕生日・情熱なし
  c.health ??= healthFromHp(c); // 部位ごとの体力より前のセーブ（v10以前）
  delete (c as Partial<Colonist> & { bleedAt?: number }).bleedAt;
  // v43以前: 運搬中の荷物は手に持っていた → インベントリへ（荷下ろしで備蓄所へ）
  if (c.job?.kind === 'haul' && c.carry) {
    invAdd(c, c.carry);
    c.carry = null;
    c.job = null;
  }
  syncHp(c);
  return c;
}

/** 古いセーブ: 同じシードでマップを作り直し、まだ岩山のままの場所に新しい鉱脈を足す（ワールドの乱数は使わない） */
function addVeins(map: GridMap, seed: number, biome: string, keys: string[]): void {
  const fresh = generateMap(seed, map.width, map.height, biome);
  const rock = TERRAIN_BY_KEY.rock.id, ids = new Set(keys.map((k) => TERRAIN_BY_KEY[k].id));
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === rock && ids.has(fresh.tiles[i])) map.tiles[i] = fresh.tiles[i];
}

function migrate(raw: unknown): SaveData {
  const d = raw as SaveData;
  if (!d || typeof d !== 'object' || typeof d.version !== 'number') throw new Error('セーブデータの形式が不正です');
  if (d.version > SAVE_VERSION) throw new Error('新しいバージョンのセーブデータです');
  // v26以前: 香草シチューがなくなった → 肉じゃが（同じ「手の込んだ食事」）に
  let out = d;
  if (out.version < 27) out = JSON.parse(JSON.stringify(out).replaceAll('"herbstew"', '"nikujaga"')) as SaveData;
  if (out.version < 47) migrateStuff(out);
  if (out.version < 49) migrateStuff(out, OLD_GEAR_DEFS);
  // v52以前: 捕虜の満腹 pfood → 敵みんなの満腹 food
  if (out.version < 53) for (const e of (out.enemies ?? []) as (Enemy & { pfood?: number })[]) {
    if (e.pfood !== undefined) e.food = e.pfood;
    delete e.pfood;
  }
  // v53以前: ジョブの組み替え（見習い → 種族職＋天職）。住人・捕虜・襲撃者・訪問者・死体に残った住人のデータすべて
  if (out.version < 54) {
    const walk = (v: unknown): void => {
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v)) return void v.forEach(walk);
      const o = v as { magic?: MagicState; species?: string };
      if (o.magic && Array.isArray(o.magic.jobs)) migrateRaceJobs(o.magic, o.species);
      for (const x of Object.values(o)) if (x && typeof x === 'object') walk(x);
    };
    walk(out);
  }
  return out;
}

/** v46以前: 材質違いの定義（石の壁・木の床・石畳・彫刻9種）→ 1つの定義＋材質 */
const OLD_STUFF_DEFS: Record<string, [string, string]> = {
  stonewall: ['wall', 'stone'], woodfloor: ['floor', 'wood'], stonefloor: ['floor', 'stone'],
};
for (const z of ['small', 'large', 'grand']) for (const m of ['wood', 'stone', 'manastone']) {
  OLD_STUFF_DEFS[`sculpt_${z}_${m}`] = [`sculpt_${z}`, m];
  OLD_STUFF_DEFS[packKey(`sculpt_${z}_${m}`)] = [packKey(`sculpt_${z}`), m];
}
export function migrateStuff(root: unknown, map: Record<string, [string, string]> = OLD_STUFF_DEFS): void {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return map[v]?.[0] ?? v;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) v[i] = walk(v[i]);
      return v;
    }
    if (!v || typeof v !== 'object') return v;
    const o = v as Record<string, unknown>;
    // 物（設置物）・アイテムの山・装備・作業台の作りかけ・生産管理の注文
    const old = typeof o.def === 'string' ? map[o.def] : typeof o.recipe === 'string' ? map[o.recipe] : undefined;
    if (old) {
      if (typeof o.recipe === 'string' && typeof o.mode === 'string') {
        // 注文: 元の材質だけを使う
        const group = Object.keys(RECIPE_BY_KEY[old[0]]?.ingredients ?? {}).find(isStuffGroup);
        if (group) o.allow = { ...(o.allow as object | undefined), [group]: [old[1]] };
      } else if (typeof o.recipe === 'string') o.stuff = old[1];
      else if (typeof o.count === 'number') o.keep = { ...(o.keep as object | undefined), stuff: old[1] };
      else o.stuff = old[1];
    }
    // 敵の武器・防具（キーの文字列）
    if (typeof o.weapon === 'string' && map[o.weapon]) o.weaponStuff = map[o.weapon][1];
    if (typeof o.armor === 'string' && map[o.armor]) o.armorStuff = map[o.armor][1];
    for (const k of Object.keys(o)) {
      const nk = map[k]?.[0];
      const val = walk(o[k]);
      if (nk) {
        delete o[k];
        // 目標数などは大きいほうを残す
        o[nk] = typeof val === 'number' && typeof o[nk] === 'number' ? Math.max(o[nk] as number, val) : val;
      } else o[k] = val;
    }
    return o;
  };
  walk(root);
}
/** v48以前: 材質違いの装備（木の剣・鉄の剣・石の大槌・木の鎧・鉄の鎧・ふわ毛の胴着）→ 1つの定義＋材質 */
export const OLD_GEAR_DEFS: Record<string, [string, string]> = {
  woodsword: ['sword', 'wood'], ironsword: ['sword', 'iron'], stonehammer: ['hammer', 'stone'],
  woodarmor: ['plate', 'wood'], ironarmor: ['plate', 'iron'], woolcoat: ['coat', 'wool'],
};

/** 決まった材料を先に、分類（「野菜なら何でも」）の材料を後に */
function sortIngredients(ing: Record<string, number>): [string, number][] {
  return Object.entries(ing).sort((a, b) => Number(!!keyCat(a[0])) - Number(!!keyCat(b[0])));
}
/** 材料 k の代わりに使えるアイテムの種類か（人肉 → お肉、死体 → 死体の材料、分類） */
function fitsDef(k: string, def: string): boolean {
  if (def === k) return true;
  const it = ITEM_BY_KEY[def];
  if (!it) return false;
  if (it.corpse) return (k === CORPSE_ANIMAL && it.corpse.kind === 'animal') || (k === CORPSE_HUMAN && it.corpse.kind === 'human');
  const cat = keyCat(k);
  return cat ? it.foodCat === cat : it.ingredientOf === k;
}
/** 運び込み済みのアイテムを材料の枠に割り当てる（決まった材料が先）。枠ごとに埋まった数 */
export function allocateDelivered(cost: Record<string, number>, got: Record<string, number>): Record<string, number> {
  const left = { ...got };
  const filled: Record<string, number> = {};
  for (const [k, n] of sortIngredients(cost)) {
    filled[k] = 0;
    for (const d of Object.keys(left)) {
      if (filled[k] >= n) break;
      if (left[d] <= 0 || !fitsDef(k, d)) continue;
      const take = Math.min(left[d], n - filled[k]);
      left[d] -= take;
      filled[k] += take;
    }
  }
  return filled;
}
