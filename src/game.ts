import { Emitter } from './core/emitter';
import { storage } from './core/storage';
import { minuteStamp, TICKS_PER_SECOND, type Speed } from './core/time';
import { World } from './sim/world';

export type Selection = { kind: 'colonist'; id: number } | { kind: 'tile'; x: number; y: number } | null;

export interface LogEntry {
  tick: number;
  text: string;
}

const SAVE_KEY = 'main';
const AUTOSAVE_INTERVAL_MS = 60_000;
const MAX_STEPS_PER_FRAME = 120;

/**
 * ゲーム進行の司令塔。シミュレーション(World)を固定tickで進め、
 * UIへは変化通知(changed)だけを送る。描画は view 側が world を読む。
 */
export class Game {
  world: World;
  speed: Speed = 1;
  prevSpeed: Speed = 1;
  selection: Selection = null;
  log: LogEntry[] = [];
  readonly changed = new Emitter();
  /** 世界が丸ごと入れ替わった（新規/ロード） */
  readonly worldReplaced = new Emitter();

  private acc = 0;
  private lastMinute = -1;
  private lastAutosave = Date.now();

  constructor(world: World) {
    this.world = world;
  }

  /** 実時間 dt(秒) 分だけ進める。描画補間用に端数(0..1)を返す */
  update(dtSec: number): number {
    const dt = Math.min(dtSec, 0.25); // タブ復帰時の暴走防止（バックグラウンド進行なし）
    this.acc += dt * TICKS_PER_SECOND * this.speed;
    let steps = Math.floor(this.acc);
    this.acc -= steps;
    if (steps > MAX_STEPS_PER_FRAME) steps = MAX_STEPS_PER_FRAME;
    for (let i = 0; i < steps; i++) this.world.step();

    const m = minuteStamp(this.world.tick);
    if (m !== this.lastMinute) {
      this.lastMinute = m;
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

  togglePause(): void {
    this.setSpeed(this.speed === 0 ? this.prevSpeed : 0);
  }

  select(sel: Selection): void {
    this.selection = sel;
    this.changed.emit();
  }

  addLog(text: string): void {
    this.log.unshift({ tick: this.world.tick, text });
    if (this.log.length > 200) this.log.length = 200;
    this.changed.emit();
  }

  replaceWorld(w: World): void {
    this.world = w;
    this.selection = null;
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

  async save(auto = false): Promise<void> {
    this.lastAutosave = Date.now();
    try {
      await storage.set(SAVE_KEY, this.exportSave());
      if (!auto) this.addLog('セーブしました');
    } catch (e) {
      this.addLog(`セーブに失敗しました: ${(e as Error).message}`);
    }
  }

  async load(): Promise<boolean> {
    const text = await storage.get(SAVE_KEY);
    if (!text) return false;
    this.importSave(text);
    return true;
  }

  newGame(seed = (Math.random() * 2 ** 32) >>> 0): void {
    this.replaceWorld(World.create(seed));
    this.addLog(`新しいコロニーを開拓しました（シード ${seed}）`);
  }

  static async boot(): Promise<Game> {
    let world: World | null = null;
    let note = '';
    try {
      const text = await storage.get(SAVE_KEY);
      if (text) {
        world = World.deserialize(JSON.parse(text));
        note = 'セーブデータから再開しました';
      }
    } catch (e) {
      note = `セーブの読み込みに失敗したため新規開始します: ${(e as Error).message}`;
    }
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const game = new Game(world ?? World.create(seed));
    game.addLog(note || `新しいコロニーを開拓しました（シード ${seed}）`);

    // 画面が裏に回る・閉じる時に自動セーブ
    const flush = () => void game.save(true);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    window.addEventListener('pagehide', flush);
    return game;
  }
}
