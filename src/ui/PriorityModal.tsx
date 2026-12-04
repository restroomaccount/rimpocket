import type { Game } from '../game';
import { WORK_TYPES, type Priority } from '../data/work';

/** タップで数字が減る（優先度が上がる）。1の次は無効、無効の次は4 */
const NEXT: Record<Priority, Priority> = { 4: 3, 3: 2, 2: 1, 1: 0, 0: 4 };

export function PriorityModal({ game }: { game: Game }) {
  const w = game.world;
  return (
    <div class="modal-back" onClick={() => game.openModal(null)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>仕事の優先度</h2>
          <button class="close static" onClick={() => game.openModal(null)} aria-label="閉じる">✕</button>
        </div>
        <p class="muted small">タップで 4→3→2→1→無効 と切り替え。1が最優先。小さい数字はスキルLv（🔥は情熱）。</p>
        <div class="prio-wrap">
          <table class="prio">
            <thead>
              <tr>
                <th />
                {WORK_TYPES.map((wt) => <th>{wt.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {w.colonists.map((c) => (
                <tr>
                  <th class="name">{c.name}</th>
                  {WORK_TYPES.map((wt) => {
                    const p = c.priorities[wt.key];
                    const lv = wt.skill ? c.skills[wt.skill].level : null;
                    const pas = wt.skill ? c.skills[wt.skill].passion ?? 0 : 0;
                    return (
                      <td>
                        <button
                          class={`p p${p}`}
                          onClick={() => {
                            c.priorities[wt.key] = NEXT[p];
                            game.changed.emit();
                          }}
                        >
                          {p === 0 ? '–' : p}
                          {lv !== null && <small class={pas ? `pas${pas}` : ''}>{pas ? '🔥' : ''}{lv}</small>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
