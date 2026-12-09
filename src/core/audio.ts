/**
 * 音声の下ごしらえ。ブラウザ（特に iOS Safari）はユーザーの操作の中でしか
 * 音を鳴らし始められないので、起動画面のタップで AudioContext を作って起こしておく。
 * BGM・効果音は後でここから鳴らす。
 */
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    void ctx.resume();
    // iOS 向け: 無音を一瞬鳴らして確実に解錠する
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // 音が出せない環境でもゲームは続ける
  }
}

export function audioContext(): AudioContext | null {
  return ctx;
}

/** オプション（音量 0..100）。音はまだ無いので保存だけ */
export interface AudioOptions {
  bgm: number;
  se: number;
}
const OPT_KEY = 'rimpocket.audio';
export function loadAudioOptions(): AudioOptions {
  try {
    return { bgm: 70, se: 80, ...(JSON.parse(localStorage.getItem(OPT_KEY) ?? '{}') as Partial<AudioOptions>) };
  } catch {
    return { bgm: 70, se: 80 };
  }
}
export function saveAudioOptions(o: AudioOptions): void {
  try {
    localStorage.setItem(OPT_KEY, JSON.stringify(o));
  } catch {
    // 保存できなくても気にしない
  }
}
