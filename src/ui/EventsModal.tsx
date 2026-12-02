import type { Game } from '../game';
import { TICKS_PER_HOUR } from '../core/time';
import { canAccept, resolveChoice } from '../sim/events';

export function EventsModal({ game }: { game: Game }) {
  const w = game.world;
  const close = () => game.openModal(null);
  const act = (id: number, accept: boolean) => {
    resolveChoice(w, id, accept);
    w.version++;
    if (w.pendingEvents.length === 0) close();
    game.changed.emit();
  };
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>判断待ちの出来事</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        {w.pendingEvents.length === 0 && <p class="small">いまは何もありません。</p>}
        {w.pendingEvents.map((p) => {
          const err = canAccept(w, p);
          return (
            <div class="event-card">
              <b>{p.title}</b>
              <p class="small">{p.text}</p>
              <p class="muted small">返事の期限まであと{Math.max(0, Math.ceil((p.expiresAt - w.tick) / TICKS_PER_HOUR))}時間</p>
              {err && <p class="small neg">{err}</p>}
              <div class="btn-row">
                <button class="btn" disabled={!!err} onClick={() => act(p.id, true)}>{p.accept}</button>
                <button class="btn danger" onClick={() => act(p.id, false)}>{p.decline}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
