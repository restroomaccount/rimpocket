import type { Slot } from './data/gear';
import { Emitter } from './core/emitter';
import { storage } from './core/storage';
import { formatDate, minuteStamp, toCalendar, TICKS_PER_SECOND, type Speed } from './core/time';
import { THING_BY_KEY, isEtDevice, isGridPart, thingName } from './data/things';
import { World } from './sim/world';
import { setRoofArea } from './sim/roof';
import { BIOME_BY_KEY } from './data/biomes';
import type { Designation } from './sim/types';
import type { ZoneKind } from './sim/zones';
import { endTrade, negotiatorOf, type Visitor } from './sim/visitors';

export type Selection =
  | { kind: 'colonist'; id: number }
  | { kind: 'animal'; id: number }
  | { kind: 'enemy'; id: number }
  | { kind: 'visitor'; id: number }
  | { kind: 'tile'; x: number; y: number }
  | null;

/** 建築タブで選ぶ道具 */
export type Tool =
  | { kind: 'build'; def: string; rot?: number; /** 家具の再設置: 動かす家具のID */ moveId?: number; /** 梱包した家具から設置 */ pack?: boolean; /** 材質（素材グループのある物） */ stuff?: string }
  | { kind: 'designate'; type: Designation }
  | { kind: 'cancel' }
  | { kind: 'zone'; zone: ZoneKind | 'clear'; /** 拡張: このゾーンにつながるマスはここへ合流させる */ extend?: number }
  | { kind: 'template'; key: string }
  /** コロニーゾーンを塗る（on）/ 消す */
  | { kind: 'home'; on: boolean }
  /** 屋根ゾーン（area 1 = 屋根を張る・2 = 屋根を外す）を塗る（on）/ 消す */
  | { kind: 'roof'; area: 1 | 2; on: boolean };

export function toolShape(t: Tool): 'path' | 'rect' | 'single' {
  if (t.kind === 'template') return 'single';
  if (t.kind === 'build') return t.moveId || t.pack ? 'single' : THING_BY_KEY[t.def].paint ?? 'path';
  return 'rect';
}

export interface LogEntry {
  tick: number;
  text: string;
}

const SAVE_KEY = 'main'; // 自動セーブ
/** 手動セーブの枠数 */
export const SAVE_SLOTS = 3;
const slotKey = (n: number) => (n === 0 ? SAVE_KEY : `slot${n}`);

/** セーブ枠の見出し（一覧表示用。本体を読まずに済むよう別に保存） */
export interface SlotInfo {
  savedAt: number;
  date: string;
  colonists: number;
  biome: string;
}
const AUTOSAVE_INTERVAL_MS = 60_000;
const MIN_STEPS_CAP = 120;

/**
 * ゲーム進行の司令塔。シミュレーション(World)を固定tickで進め、
 * UIへは変化通知(changed)だけを送る。描画は view 側が world を読む。
 */
const STUFF_PREF_KEY = 'rimpocket.stuffPref';
function loadStuffPref(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STUFF_PREF_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export class Game {
  world!: World;
  speed: Speed = 1;
  prevSpeed: Speed = 1;
  selection: Selection = null;
  tool: Tool | null = null;
  /** 魔法の狙いを選んでいる（命令モードの住人。マップをタップで相手・場所を決める） */
  /** 魔法の狙い中（from: ワープの送る範囲。2回目のタップで送り先） */
  spellAim: { casterId: number; key: string; from?: { x: number; y: number } } | null = null;
  /** コロニーゾーンを表示する（ふだんは見えない。塗る道具を選んでいる間も表示） */
  showHome = (() => {
    try {
      return localStorage.getItem('showHome') === '1';
    } catch {
      return false;
    }
  })();
  toggleHome(): void {
    this.showHome = !this.showHome;
    try {
      localStorage.setItem('showHome', this.showHome ? '1' : '0');
    } catch {
      /* 保存できなくても動く */
    }
    this.changed.emit();
  }
  /** 今マップにコロニーゾーンを出すか */
  homeVisible(): boolean {
    return this.showHome || this.tool?.kind === 'home';
  }
  /** 今マップに屋根ゾーンを出すか（屋根ゾーンを塗る / 消す道具を選んでいる間だけ） */
  roofVisible(): boolean {
    return this.tool?.kind === 'roof';
  }
  /** 今マップにエーテル網の届く範囲を出すか（魔力炉・魔導線・エーテル設備を置く/選んでいる・魔導線解体の指定中） */
  aetherVisible(): boolean {
    const t = this.tool;
    if (t?.kind === 'build') return isGridPart(THING_BY_KEY[t.def]) || isEtDevice(THING_BY_KEY[t.def]);
    if (t?.kind === 'designate') return t.type === 'deconduit';
    const s = this.selection;
    if (s?.kind !== 'tile' || !this.world.inBounds(s.x, s.y)) return false;
    const i = this.world.idx(s.x, s.y);
    return [this.world.mainAt(i), this.world.conduitAt(i)].some((th) => !!th && (isGridPart(THING_BY_KEY[th.def]) || isEtDevice(THING_BY_KEY[th.def])));
  }
  /** タブごとに開いているカテゴリ */
  tabCategory: Record<string, string> = {};
  /** 下のパネルで開いているタブ */
  tab: 'residents' | 'build' | 'manage' | 'system' = 'residents';
  modal: 'priorities' | 'schedule' | 'research' | 'researchDone' | 'equip' | 'trade' | 'tradeStart' | 'events' | 'looks' | 'traits' | 'apparel' | null = null;
  /** 直近に完了した研究（お知らせ用） */
  researchDone: string | null = null;
  /** カメラが追いかける住人（0 = なし） */
  followId = 0;
  /** はじめての起動（開拓地選びが終わるまで） */
  /** 画面: 起動直後の「タップで開始」→ タイトル → ゲーム本編 */
  screen: 'splash' | 'title' | 'game' = 'splash';
  /** 装備モーダル: 対象の住人と枠 */
  equipTarget: { colonistId: number; slot: Slot } | null = null;
  /** 取引モーダルの相手 */
  tradeVisitorId = 0;
  /** 取引で時間を止める前の速さ（取引中でなければ null） */
  private tradeResume: Speed | null = null;
  log: LogEntry[] = [];
  readonly changed = new Emitter();
  readonly worldReplaced = new Emitter();
  /** カメラを指定タイルへ寄せる要求 */
  readonly focus = new Emitter<{ x: number; y: number }>();
  /** 襲撃アラートを押している間 true（マップに敵への矢印を出す） */
  raidPointer = false;
  /** 目立つお知らせ（襲撃・来訪・出来事）。数秒だけ表示 */
  notices: { id: number; text: string; until: number }[] = [];
  private noticeSeq = 0;
  pushNotice(text: string): void {
    const now = performance.now();
    this.notices = [...this.notices.filter((n) => n.until > now), { id: ++this.noticeSeq, text, until: now + 5000 }].slice(-3);
  }
  private raidFocusIdx = 0;
  /** 襲撃者の位置へ順番にカメラを移す */
  focusNextRaider(): void {
    const es = this.world.enemies.filter((e) => e.state === 'raid');
    if (!es.length) return;
    const e = es[this.raidFocusIdx++ % es.length];
    this.focus.emit({ x: e.x, y: e.y });
  }

  private acc = 0;
  private lastMinute = -1;
  private lastVersion = -1;
  private lastAutosave = Date.now();

  constructor(world: World) {
    this.attach(world);
  }

  private attach(w: World): void {
    this.world = w;
    w.onLog = (t) => this.addLog(t);
    // 襲撃が来たら速度を通常に戻す（見逃し防止）
    w.onNotice = (msg) => this.pushNotice(msg);
    // 交渉役が行商人のところに着いたら取引の画面を開く
    w.onTradeReady = (id) => {
      this.tradeVisitorId = id;
      if (!this.modal) this.openModal('trade');
    };
    // 研究が終わったらお知らせ（ほかの画面を開いていたら右下のチップで知らせる）
    w.onResearchDone = (key) => {
      this.researchDone = key;
      if (!this.modal) this.openModal('researchDone');
    };
    w.onRaid = (msg) => {
      if (this.speed > 1) this.setSpeed(1);
      this.pushNotice(msg);
    };
  }

  update(dtSec: number): number {
    // タイトル画面などでは時間を進めない（自動セーブもしない）
    if (this.screen !== 'game') return 0;
    const dt = Math.min(dtSec, 0.25);
    this.acc += dt * TICKS_PER_SECOND * this.speed;
    let steps = Math.floor(this.acc);
    this.acc -= steps;
    // 1フレームで回す上限（0.25秒分）。超高速時も処理落ちで暴走しないように
    const cap = Math.max(MIN_STEPS_CAP, this.speed * TICKS_PER_SECOND * 0.25);
    if (steps > cap) steps = cap;
    for (let i = 0; i < steps; i++) this.world.step();

    const m = minuteStamp(this.world.tick);
    // UI更新はゲーム内1分ごと、または物の変化があったとき（最大でも数回/秒）
    if (m !== this.lastMinute || (this.world.version !== this.lastVersion && steps > 0)) {
      this.lastMinute = m;
      this.lastVersion = this.world.version;
      this.changed.emit();
    }
    if (Date.now() - this.lastAutosave > AUTOSAVE_INTERVAL_MS) void this.save(true);
    return this.acc;
  }

  setSpeed(s: Speed): void {
    if (s !== 0) this.prevSpeed = s;
    this.speed = s;
    this.changed.emit();
  }

  /** デバッグ: 指定tickを一気に進める。かかった時間(ms)を返す */
  skip(ticks: number): number {
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) this.world.step();
    this.changed.emit();
    return performance.now() - t0;
  }

  /** 管理タブの目標数（作業台ごとの分類）を開く */
  openTargets(bench: string): void {
    this.selection = null;
    this.tool = null;
    this.pending = null;
    this.tab = 'manage';
    this.tabCategory.manage = 'targets';
    this.tabCategory.targets = bench;
    this.changed.emit();
  }

  select(sel: Selection): void {
    this.selection = sel;
    this.spellAim = null;
    this.changed.emit();
  }

  /** 設置物ごとに最後に選んだ材質（次に選ぶときの初期値。端末に覚える） */
  stuffPref: Record<string, string> = loadStuffPref();
  setStuffPref(def: string, stuff: string): void {
    this.stuffPref[def] = stuff;
    try {
      localStorage.setItem(STUFF_PREF_KEY, JSON.stringify(this.stuffPref));
    } catch {
      // 保存できなくても動く
    }
  }

  setTool(t: Tool | null): void {
    // 同じ物の向きを変えただけならプレビューはそのまま
    if (!(t?.kind === 'build' && this.tool?.kind === 'build' && t.def === this.tool.def)) this.pending = null;
    this.tool = t;
    if (t) (this.selection = null), (this.spellAim = null);
    this.changed.emit();
  }

  /** 建築: 配置前のプレビュー位置（タップで出し、同じ所をもう一度タップか「ここに置く」で確定） */
  pending: { x: number; y: number } | null = null;
  previewAt(x: number, y: number): void {
    const p = this.pending;
    if (p && p.x === x && p.y === y) return this.confirmPending();
    this.pending = { x, y };
    this.changed.emit();
  }
  /** プレビュー位置の問題（置けるなら null） */
  pendingProblem(): string | null {
    const t = this.tool, p = this.pending;
    if (!p || t?.kind !== 'build') return null;
    if (t.pack && this.world.packsAvailable(t.def, t.stuff) <= 0) return `しまってある${thingName({ def: t.def, stuff: t.stuff })}がありません`;
    return t.moveId ? this.world.reinstallProblem(t.moveId, p.x, p.y, t.rot ?? 0) : this.world.placeProblem(t.def, p.x, p.y, t.rot ?? 0, t.pack ? -1 : 0, t.stuff);
  }
  confirmPending(): void {
    const p = this.pending;
    if (!p || this.pendingProblem()) return;
    const t = this.tool;
    this.applyTool([[p.x, p.y]]);
    this.pending = null;
    // 再設置は1回きり: 置いたら道具を終えて、元の家具を選び直す
    if (t?.kind === 'build' && t.moveId) {
      const th = this.world.things.get(t.moveId);
      this.tool = null;
      if (th) this.selection = { kind: 'tile', x: th.x, y: th.y };
    }
    // 梱包品から設置: しまってある分がなくなったら終わり
    if (t?.kind === 'build' && t.pack && this.world.packsAvailable(t.def, t.stuff) <= 0) this.tool = null;
    this.changed.emit();
  }

  /** 取引を始める: 交渉中なら取引画面、まだなら交渉役を選ぶ画面 */
  startTrade(v: Visitor): void {
    this.tradeVisitorId = v.id;
    if (v.negotiating && negotiatorOf(this.world, v)) this.openModal('trade');
    else this.openModal('tradeStart');
  }

  openModal(m: Game['modal']): void {
    // 取引の画面を閉じたら交渉はおしまい（止めていた時間も元の速さに戻す）
    if (this.modal === 'trade' && m !== 'trade') {
      const v = this.world.visitors.find((x) => x.id === this.tradeVisitorId);
      if (v?.negotiating) endTrade(v);
      if (this.tradeResume !== null) this.setSpeed(this.tradeResume);
      this.tradeResume = null;
    }
    // 取引中は時間を止める（品物が運ばれて一覧が動かないように）
    if (m === 'trade' && this.modal !== 'trade') {
      this.tradeResume = this.speed;
      this.setSpeed(0);
    }
    if (m === 'research') this.researchDone = null;
    this.modal = m;
    this.changed.emit();
  }

  /** 道具をタイル群に適用 */
  applyTool(tiles: [number, number][]): number {
    const t = this.tool;
    if (!t) return 0;
    const w = this.world;
    let n = 0;
    for (const [x, y] of tiles) {
      switch (t.kind) {
        case 'build': n += +(t.moveId ? w.placeReinstall(t.moveId, x, y, t.rot ?? 0) : t.pack ? w.placeInstall(t.def, x, y, t.rot ?? 0, t.stuff) : w.placeBlueprint(t.def, x, y, t.rot ?? 0, t.stuff)); break;
        case 'designate': n += +w.designate(t.type, x, y); break;
        case 'cancel': n += +w.cancelAt(x, y); break;
        case 'zone':
        case 'home':
        case 'roof': break; // まとめて下で
        case 'template': n += w.placeTemplate(t.key, x, y); break;
      }
    }
    if (t.kind === 'zone') {
      const idx = tiles.filter(([x, y]) => w.inBounds(x, y)).map(([x, y]) => w.idx(x, y));
      n = t.zone === 'clear' ? w.clearZones(idx) : w.paintZone(t.zone, idx, t.extend);
    }
    if (t.kind === 'home') n = w.setHome(tiles.filter(([x, y]) => w.inBounds(x, y)).map(([x, y]) => w.idx(x, y)), t.on);
    if (t.kind === 'roof') {
      const idx = tiles.filter(([x, y]) => w.inBounds(x, y)).map(([x, y]) => w.idx(x, y));
      n = setRoofArea(w, idx, t.area, t.on); // 塗ると、もう一方のゾーンはそのマスから消える
    }
    this.changed.emit();
    return n;
  }

  addLog(text: string): void {
    this.log.unshift({ tick: this.world.tick, text });
    if (this.log.length > 200) this.log.length = 200;
    this.changed.emit();
  }

  replaceWorld(w: World): void {
    this.attach(w);
    this.selection = null;
    this.tool = null;
    this.pending = null;
    this.acc = 0;
    this.worldReplaced.emit();
    this.changed.emit();
  }

  exportSave(): string {
    return JSON.stringify(this.world.serialize());
  }

  importSave(text: string): void {
    this.replaceWorld(World.deserialize(JSON.parse(text)));
    this.addLog('セーブデータを読み込みました');
  }

  private slotInfoNow(): SlotInfo {
    const w = this.world;
    return { savedAt: Date.now(), date: formatDate(toCalendar(w.tick)), colonists: w.colonists.length, biome: BIOME_BY_KEY[w.biome]?.name ?? '' };
  }

  /** 自動セーブ（枠0）。手動セーブは saveSlot を使う */
  async save(auto = true): Promise<void> {
    // タイトル画面の間は自動セーブ枠を上書きしない
    if (this.screen !== 'game') return;
    this.lastAutosave = Date.now();
    try {
      await storage.set(SAVE_KEY, this.exportSave());
      await storage.set(`info:${SAVE_KEY}`, JSON.stringify(this.slotInfoNow()));
      if (!auto) this.addLog('自動セーブ枠に保存しました');
    } catch (e) {
      this.addLog(`セーブに失敗しました: ${(e as Error).message}`);
      this.pushNotice('セーブに失敗しました');
      this.changed.emit();
    }
  }

  /** 手動セーブ（枠1..SAVE_SLOTS） */
  async saveSlot(n: number): Promise<boolean> {
    try {
      await storage.set(slotKey(n), this.exportSave());
      await storage.set(`info:${slotKey(n)}`, JSON.stringify(this.slotInfoNow()));
      this.addLog(`スロット${n}にセーブしました`);
      this.pushNotice(`スロット${n}にセーブが完了しました`);
      this.changed.emit();
      return true;
    } catch (e) {
      this.addLog(`セーブに失敗しました: ${(e as Error).message}`);
      this.pushNotice('セーブに失敗しました');
      this.changed.emit();
      return false;
    }
  }

  /** 枠0 = 自動セーブ、1..SAVE_SLOTS = 手動 */
  async loadSlot(n: number): Promise<boolean> {
    const text = await storage.get(slotKey(n));
    if (!text) return false;
    this.importSave(text);
    this.addLog(n === 0 ? '自動セーブから再開しました' : `スロット${n}から再開しました`);
    this.pushNotice(n === 0 ? '自動セーブを読み込みました' : `スロット${n}を読み込みました`);
    this.changed.emit();
    return true;
  }

  async slotInfo(n: number): Promise<SlotInfo | null> {
    try {
      const info = await storage.get(`info:${slotKey(n)}`);
      if (info) return JSON.parse(info) as SlotInfo;
      // 見出しのない古い自動セーブ
      const text = await storage.get(slotKey(n));
      return text ? { savedAt: 0, date: '（以前のセーブ）', colonists: 0, biome: '' } : null;
    } catch {
      return null;
    }
  }

  newGame(seed = (Math.random() * 2 ** 32) >>> 0, biome = 'temperate', size = 100): void {
    this.replaceWorld(World.create(seed, biome, size));
    this.followId = 0;
    this.addLog(`新しいコロニーを開拓しました（${BIOME_BY_KEY[biome].name}・${size}×${size}・シード ${seed}）`);
  }

  /** タイトルからゲーム本編へ */
  enterGame(speed: Speed = 1): void {
    this.screen = 'game';
    this.lastAutosave = Date.now();
    this.setSpeed(speed);
  }

  /** ゲーム本編からタイトルへ（セーブはしない） */
  toTitle(): void {
    this.openModal(null);
    this.setSpeed(0);
    this.selection = null;
    this.tool = null;
    this.pending = null;
    this.spellAim = null;
    this.screen = 'title';
    this.changed.emit();
  }

  /** 自動セーブがあるか（タイトルの「つづきから」用） */
  async hasAutosave(): Promise<boolean> {
    try {
      return !!(await storage.get(SAVE_KEY));
    } catch {
      return false;
    }
  }

  static async boot(): Promise<Game> {
    // 中身はタイトルで「つづきから／ロード／新規」を選んだときに差し替える。
    // ここではマップ表示の初期化用に仮の世界を作るだけ
    const game = new Game(World.create((Math.random() * 2 ** 32) >>> 0));
    game.setSpeed(0);

    const flush = () => void game.save(true);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    window.addEventListener('pagehide', flush);
    return game;
  }
}
