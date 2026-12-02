import type { Game } from '../game';
import { TERRAINS } from '../data/terrain';
import { SPECIES_BY_KEY } from '../data/species';

export function ContextPanel({ game }: { game: Game }) {
  const sel = game.selection!;
  const world = game.world;
  let body;
  if (sel.kind === 'colonist') {
    const c = world.colonists.find((c) => c.id === sel.id);
    if (!c) return null;
    body = (
      <>
        <h2>
          {c.name} <span class="muted small">{SPECIES_BY_KEY[c.species]?.name}</span>
        </h2>
        <p class="muted small">
          位置 ({c.x}, {c.y}) ・ {c.moveProgress < 1 ? '移動中' : c.idleTicks > 0 ? 'のんびり中' : '散策中'}
        </p>
        <p class="muted small">欲求・スキル・仕事は Milestone 2 で追加</p>
      </>
    );
  } else {
    const t = TERRAINS[world.map.get(sel.x, sel.y)];
    const c = world.colonistAt(sel.x, sel.y);
    body = (
      <>
        <h2>{t.name}</h2>
        <p class="muted small">
          座標 ({sel.x}, {sel.y}) ・ {t.passable ? `通行可（移動コスト ${t.moveCost}）` : '通行不可'}
        </p>
        {c && (
          <button class="btn" onClick={() => game.select({ kind: 'colonist', id: c.id })}>
            {c.name} を選択
          </button>
        )}
      </>
    );
  }
  return (
    <div class="pad context">
      <button class="close" onClick={() => game.select(null)} aria-label="閉じる">
        ✕
      </button>
      {body}
    </div>
  );
}
