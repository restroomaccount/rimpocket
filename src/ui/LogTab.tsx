import type { Game } from '../game';
import { formatClock, formatDate, toCalendar } from '../core/time';

export function LogTab({ game }: { game: Game }) {
  return (
    <div class="pad">
      <h2>イベントログ</h2>
      <ul class="log">
        {game.log.map((l) => {
          const c = toCalendar(l.tick);
          return (
            <li>
              <span class="muted small">
                {formatDate(c)} {formatClock(c)}
              </span>
              <br />
              {l.text}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
