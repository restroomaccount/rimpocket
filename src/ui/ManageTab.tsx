import { useState } from 'preact/hooks';
import type { Game } from '../game';

export function ManageTab({ game }: { game: Game }) {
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
    <div class="pad">
      <h2>管理 / データ</h2>
      <div class="btn-row">
        <button class="btn" onClick={() => game.save()}>セーブ</button>
        <button class="btn" onClick={() => game.load().then((ok) => setMsg(ok ? 'ロードしました' : 'セーブがありません'))}>
          ロード
        </button>
        <button
          class="btn danger"
          onClick={() => confirm('今のコロニーを破棄して新しく始めますか？') && game.newGame()}
        >
          新規ゲーム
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
      <p class="muted small">自動セーブ：1分ごと＋アプリを閉じた時。端末の掃除でデータが消えることがあるので、時々「書き出し」で控えを取ってください。</p>
      {msg && <p class="small">{msg}</p>}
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
