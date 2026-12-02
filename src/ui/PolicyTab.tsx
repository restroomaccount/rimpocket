import type { Game } from '../game';
import { SPECIES_BY_KEY } from '../data/species';
import { activityLabel } from '../sim/colonist';
import { moodColor } from './Bar';
import { RECIPES } from '../data/recipes';
import { ITEM_BY_KEY } from '../data/items';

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
      <h3>料理の目標数</h3>
      <p class="muted small">調理台で「常にこの数だけ用意」します。0で作りません。</p>
      <ul class="recipes">
        {RECIPES.map((r) => {
          const t = w.cookTargets[r.key] ?? 0;
          const set = (v: number) => {
            w.cookTargets[r.key] = Math.max(0, Math.min(99, v));
            game.changed.emit();
          };
          return (
            <li>
              <div class="grow">
                <b>{ITEM_BY_KEY[r.key].name}</b>
                <div class="muted small">
                  {Object.entries(r.ingredients).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' + ')} ・ 在庫 {w.countItem(r.key)}
                </div>
              </div>
              <button class="step" onClick={() => set(t - 2)} aria-label="減らす">−</button>
              <span class="target">{t}</span>
              <button class="step" onClick={() => set(t + 2)} aria-label="増やす">＋</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
