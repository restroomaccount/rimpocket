import { useEffect, useState } from 'preact/hooks';
import { SAVE_SLOTS, type Game, type SlotInfo } from '../game';
import { Guide } from './Guide';
import { LogTab } from './LogTab';
import { DebugTab } from './DebugTab';
import { CatLayout, useCat } from './CatLayout';

/** システムタブ: ログ / セーブ / ガイド / デバッグ */
export function SystemTab({ game }: { game: Game }) {
  const [cat, pick] = useCat(game, 'system', 'log');
  const cats = [
    { key: 'log', name: 'ログ' },
    { key: 'save', name: 'セーブ' },
    { key: 'guide', name: 'ガイド' },
    { key: 'debug', name: 'デバッグ' },
  ];
  return (
    <CatLayout cats={cats} active={cat} onPick={pick}>
      {cat === 'log' && <LogTab game={game} />}
      {cat === 'save' && <SaveView game={game} />}
      {cat === 'guide' && <Guide game={game} />}
      {cat === 'debug' && <DebugTab game={game} />}
    </CatLayout>
  );
}

/** セーブ・ロード・書き出し */
function SaveView({ game }: { game: Game }) {
  const [io, setIo] = useState<'none' | 'export' | 'import'>('none');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');

  const doExport = async () => {
    const data = game.exportSave();
    setText(data);
    setIo('export');
    try {
      await navigator.clipboard.writeText(data);
      setMsg('クリップボードにコピーしました');
    } catch {
      setMsg('下の文字列をすべて選択してコピーしてください');
    }
  };
  const doImport = () => {
    try {
      game.importSave(text.trim());
      setIo('none');
      setMsg('読み込みました');
    } catch (e) {
      setMsg(`読み込み失敗: ${(e as Error).message}`);
    }
  };

  return (
    <div>
      <h3>セーブ</h3>
      {msg && <p class="small save-msg">{msg}</p>}
      <SaveSlots game={game} onMsg={setMsg} />
      <div class="btn-row">
        <button
          class="btn danger"
          onClick={() => {
            if (confirm('タイトルへ戻ります。\nセーブしていない進行は失われます（自動セーブは最後に保存された時点のまま）。よろしいですか？')) game.toTitle();
          }}
        >
          タイトルへ戻る
        </button>
      </div>
      <div class="btn-row">
        <button class="btn" onClick={doExport}>データ書き出し</button>
        <button
          class="btn"
          onClick={() => {
            setText('');
            setIo('import');
            setMsg('書き出した文字列を貼り付けてください');
          }}
        >
          データ読み込み
        </button>
      </div>
      <p class="muted small">自動セーブ：1分ごと＋アプリを閉じた時に「自動」の枠へ。手動セーブの枠は自動では上書きされません。端末の掃除でデータが消えることがあるので、時々「書き出し」で控えを取ってください。</p>
      {io !== 'none' && (
        <>
          <textarea
            class="io"
            value={text}
            readOnly={io === 'export'}
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
          />
          {io === 'import' && (
            <button class="btn" onClick={doImport}>読み込む</button>
          )}
        </>
      )}
    </div>
  );
}

function SaveSlots({ game, onMsg }: { game: Game; onMsg: (m: string) => void }) {
  const [infos, setInfos] = useState<(SlotInfo | null)[]>([]);
  const refresh = () => void Promise.all([...Array(SAVE_SLOTS + 1).keys()].map((n) => game.slotInfo(n))).then(setInfos);
  useEffect(refresh, []);
  const when = (i: SlotInfo) => (i.savedAt ? new Date(i.savedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const load = async (n: number) => {
    if (!confirm(`${n === 0 ? '自動セーブ' : `スロット${n}`}を読み込みます。今の進行は（自動セーブ以外）失われます。よろしいですか？`)) return;
    onMsg((await game.loadSlot(n)) ? '読み込みました' : 'セーブがありません');
    refresh();
  };
  const save = async (n: number) => {
    if (infos[n] && !confirm(`スロット${n}に上書きします。よろしいですか？`)) return;
    if (await game.saveSlot(n)) onMsg(`スロット${n}にセーブしました`);
    refresh();
  };
  return (
    <ul class="slots">
      {[...Array(SAVE_SLOTS + 1).keys()].map((n) => {
        const i = infos[n];
        return (
          <li>
            <div class="grow">
              <b>{n === 0 ? '自動' : `スロット${n}`}</b>
              <div class="muted small">{i ? `${i.date}${i.biome ? `・${i.biome}` : ''}${i.colonists ? `・${i.colonists}人` : ''}　${when(i)}` : '空き'}</div>
            </div>
            {n > 0 && <button class="btn small-btn" onClick={() => save(n)}>セーブ</button>}
            <button class="btn small-btn ghost" disabled={!i} onClick={() => load(n)}>ロード</button>
          </li>
        );
      })}
    </ul>
  );
}
