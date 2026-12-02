import type { Game } from '../game';
import { RESEARCH, RESEARCH_BY_KEY } from '../data/research';

export function ResearchModal({ game }: { game: Game }) {
  const w = game.world;
  const hasBench = [...w.things.values()].some((t) => t.def === 'researchbench' && !t.bp);
  return (
    <div class="modal-back" onClick={() => game.openModal(null)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>研究</h2>
          <button class="close static" onClick={() => game.openModal(null)} aria-label="閉じる">✕</button>
        </div>
        <p class="muted small">
          テーマを選ぶと、研究机で「研究」の仕事をする住人が進めます。{!hasBench && '（まだ研究机がありません。建築タブから建てよう）'}
        </p>
        <ul class="research">
          {RESEARCH.map((r) => {
            const done = w.isResearched(r.key);
            const can = w.canResearch(r.key);
            const cur = w.research.current === r.key;
            const p = Math.min(1, (w.research.progress[r.key] ?? 0) / r.cost);
            return (
              <li class={done ? 'done' : cur ? 'cur' : can ? '' : 'locked'}>
                <div class="grow">
                  <b>{r.name}</b> {done && <span class="pos small">完了</span>}
                  <div class="muted small">{r.desc}</div>
                  {!done && !can && (
                    <div class="small neg">必要: {r.requires.map((k) => RESEARCH_BY_KEY[k].name).join('・')}</div>
                  )}
                  {!done && p > 0 && (
                    <span class="bar-track research-bar">
                      <span class="bar-fill" style={{ width: `${p * 100}%`, background: '#6c8fd8' }} />
                    </span>
                  )}
                </div>
                {!done && can && (
                  <button
                    class={`btn small-btn ${cur ? 'danger' : ''}`}
                    onClick={() => {
                      w.research.current = cur ? null : r.key;
                      game.changed.emit();
                    }}
                  >
                    {cur ? 'やめる' : '研究する'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
