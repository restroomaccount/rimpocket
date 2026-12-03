import { useEffect, useState } from 'preact/hooks';
import { SAVE_SLOTS, type Game, type SlotInfo } from '../game';
import { ITEMS, ITEM_GROUPS } from '../data/items';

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
      <h2>備蓄</h2>
      <p class="muted small">備蓄所ゾーン上の数（カッコ内はマップ全体）</p>
      <div class="stock">
        {ITEM_GROUPS.map((g) => (
          <div>
            <h3>{g.name}</h3>
            {ITEMS.filter((it) => it.group === g.key).map((it) => (
              <div class="small">
                {it.name} <b>{game.world.countStored(it.key)}</b>
                <span class="muted">（{game.world.countItem(it.key)}）</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <h2>セーブ</h2>
      <SaveSlots game={game} onMsg={setMsg} />
      <div class="btn-row">
        <button
          class="btn danger"
          onClick={() => game.openModal('newgame')}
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
      <p class="muted small">自動セーブ：1分ごと＋アプリを閉じた時に「自動」の枠へ。手動セーブの枠は自動では上書きされません。端末の掃除でデータが消えることがあるので、時々「書き出し」で控えを取ってください。</p>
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
