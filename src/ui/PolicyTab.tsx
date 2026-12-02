import type { Game } from '../game';
import { SPECIES_BY_KEY } from '../data/species';
import { activityLabel } from '../sim/colonist';
import { moodColor } from './Bar';

export function PolicyTab({ game }: { game: Game }) {
  const w = game.world;
  return (
    <div class="pad">
      <div class="row-between">
        <h2>住人 {w.colonists.length}人</h2>
        <button class="btn small-btn" onClick={() => game.openModal('priorities')}>仕事の優先度</button>
      </div>
      <ul class="people">
        {w.colonists.map((c) => (
          <li
            onClick={() => {
              game.focus.emit({ x: c.x, y: c.y });
              game.select({ kind: 'colonist', id: c.id });
            }}
          >
            <span class="dot" style={{ background: moodColor(c.needs.mood) }} />
            <b>{c.name}</b>
            <span class="muted small">{SPECIES_BY_KEY[c.species]?.name}</span>
            <span class="grow" />
            <span class="small">{c.emote ? `${c.emote.text} ` : ''}{activityLabel(c)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
