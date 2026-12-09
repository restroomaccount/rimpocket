import { useEffect, useState } from 'preact/hooks';
import { SAVE_SLOTS, type Game, type SlotInfo } from '../game';
import { unlockAudio, loadAudioOptions, saveAudioOptions, type AudioOptions } from '../core/audio';
import { useGameTick } from './useGame';
import { NewGameModal } from './NewGameModal';
import { pickTitleBackground } from './titleArt';

type View = 'menu' | 'new' | 'load' | 'options' | 'credits';

/** 今回の背景（起動画面の間に先読みしておく） */
const BG = pickTitleBackground();
new Image().src = BG;

/** 起動画面（タップで開始）とタイトル画面 */
export function TitleRoot({ game }: { game: Game }) {
  useGameTick(game);
  if (game.screen === 'game') return null;
  if (game.screen === 'splash') {
    return (
      <div
        class="splash"
        onClick={() => {
          unlockAudio(); // 後で BGM を鳴らすための解錠（タップの中でしかできない）
          game.screen = 'title';
          game.changed.emit();
        }}
      >
        <div class="splash-logo">RimPocket</div>
        <div class="splash-tap">- TAP TO START -</div>
      </div>
    );
  }
  return <Title game={game} />;
}

function Title({ game }: { game: Game }) {
  const [view, setView] = useState<View>('menu');
  const [hasAuto, setHasAuto] = useState(false);
  useEffect(() => void game.hasAutosave().then(setHasAuto), [view]);
  const back = () => setView('menu');

  const cont = async () => {
    try {
      if (await game.loadSlot(0)) game.enterGame(1);
    } catch (e) {
      alert(`読み込みに失敗しました: ${(e as Error).message}`);
    }
  };

  return (
    <div class="title" style={{ backgroundImage: `url("${BG}")` }}>
      <div class="title-shade" />
      <div class="title-head">
        <div class="title-logo">RimPocket</div>
        <div class="title-sub">ケモみみコロニー見守りシム</div>
      </div>
      {view === 'menu' && (
        <div class="title-menu">
          {hasAuto && <button class="wood" onClick={cont}>つづきから</button>}
          <button class="wood" onClick={() => setView('new')}>新規ゲーム</button>
          <button class="wood" onClick={() => setView('load')}>ロード</button>
          <button class="wood" onClick={() => setView('options')}>オプション</button>
          <button class="wood" onClick={() => setView('credits')}>クレジット</button>
        </div>
      )}
      {view === 'load' && <LoadView game={game} onBack={back} />}
      {view === 'options' && <OptionsView onBack={back} />}
      {view === 'credits' && <CreditsView onBack={back} />}
      {view === 'new' && (
        <div class="title-modal">
          <NewGameModal game={game} onBack={back} hasAutosave={hasAuto} />
        </div>
      )}
      <div class="title-ver">{__BUILD__}</div>
    </div>
  );
}

function WoodPanel({ title, onBack, children }: { title: string; onBack: () => void; children: preact.ComponentChildren }) {
  return (
    <div class="wood-panel">
      <h2>{title}</h2>
      <div class="wood-body">{children}</div>
      <button class="wood small" onClick={onBack}>もどる</button>
    </div>
  );
}

function LoadView({ game, onBack }: { game: Game; onBack: () => void }) {
  const [infos, setInfos] = useState<(SlotInfo | null)[]>([]);
  const [text, setText] = useState('');
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => void Promise.all([...Array(SAVE_SLOTS + 1).keys()].map((n) => game.slotInfo(n))).then(setInfos), []);
  const when = (i: SlotInfo) => (i.savedAt ? new Date(i.savedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const load = async (n: number) => {
    try {
      if (await game.loadSlot(n)) game.enterGame(1);
      else setMsg('セーブがありません');
    } catch (e) {
      setMsg(`読み込みに失敗しました: ${(e as Error).message}`);
    }
  };
  const doImport = () => {
    try {
      game.importSave(text.trim());
      game.enterGame(1);
    } catch (e) {
      setMsg(`読み込みに失敗しました: ${(e as Error).message}`);
    }
  };
  return (
    <WoodPanel title="ロード" onBack={onBack}>
      {msg && <p class="wood-msg">{msg}</p>}
      <ul class="wood-slots">
        {[...Array(SAVE_SLOTS + 1).keys()].map((n) => {
          const i = infos[n];
          return (
            <li>
              <button class="wood slot" disabled={!i} onClick={() => load(n)}>
                <b>{n === 0 ? '自動セーブ' : `スロット${n}`}</b>
                <span>{i ? `${i.date}${i.biome ? `・${i.biome}` : ''}${i.colonists ? `・${i.colonists}人` : ''}　${when(i)}` : '空き'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!importing ? (
        <button class="link-btn" onClick={() => setImporting(true)}>書き出した文字列から読み込む</button>
      ) : (
        <>
          <textarea class="io" value={text} placeholder="書き出した文字列を貼り付け" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
          <button class="wood small" disabled={!text.trim()} onClick={doImport}>読み込む</button>
        </>
      )}
    </WoodPanel>
  );
}

function OptionsView({ onBack }: { onBack: () => void }) {
  const [o, setO] = useState<AudioOptions>(loadAudioOptions);
  const set = (k: keyof AudioOptions, v: number) => {
    const n = { ...o, [k]: v };
    setO(n);
    saveAudioOptions(n);
  };
  return (
    <WoodPanel title="オプション" onBack={onBack}>
      <label class="wood-opt">
        <span>BGM</span>
        <input type="range" min={0} max={100} value={o.bgm} onInput={(e) => set('bgm', +(e.target as HTMLInputElement).value)} />
        <span class="num">{o.bgm}</span>
      </label>
      <label class="wood-opt">
        <span>効果音</span>
        <input type="range" min={0} max={100} value={o.se} onInput={(e) => set('se', +(e.target as HTMLInputElement).value)} />
        <span class="num">{o.se}</span>
      </label>
      <p class="wood-note">※ 音はまだ入っていません（準備中）</p>
    </WoodPanel>
  );
}

function CreditsView({ onBack }: { onBack: () => void }) {
  return (
    <WoodPanel title="クレジット" onBack={onBack}>
      <dl class="credits">
        <dt>企画・プレイテスト</dt>
        <dd>RimPocket 開拓団</dd>
        <dt>プログラム・グラフィック</dt>
        <dd>Claude（Anthropic）</dd>
        <dt>使用ライブラリ</dt>
        <dd>PixiJS ／ Preact ／ Vite</dd>
        <dt>インスピレーション</dt>
        <dd>RimWorld（Ludeon Studios）</dd>
        <dt>スペシャルサンクス</dt>
        <dd>遊んでくれたあなた</dd>
      </dl>
      <p class="wood-note">© 2026 RimPocket Project</p>
    </WoodPanel>
  );
}
