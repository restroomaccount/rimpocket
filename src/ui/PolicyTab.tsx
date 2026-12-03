import type { Game } from '../game';
import { SPECIES_BY_KEY } from '../data/species';
import { activityLabel } from '../sim/colonist';
import { moodColor } from './Bar';
import { RECIPES } from '../data/recipes';
import { ITEM_BY_KEY } from '../data/items';
import { RESEARCH_BY_KEY } from '../data/research';
import { ANIMAL_BY_KEY, HUNGRY } from '../data/animals';
import { animalStatus } from './animalStatus';
import { Guide } from './Guide';

export function PolicyTab({ game }: { game: Game }) {
  const w = game.world;
  return (
    <div class="pad">
      <Guide game={game} />
      <div class="row-between">
        <h2>住人 {w.colonists.length}人</h2>
        <div class="btn-row tight">
          <button class="btn small-btn" onClick={() => game.openModal('priorities')}>仕事の優先度</button>
          <button class="btn small-btn" onClick={() => game.openModal('research')}>研究</button>
        </div>
      </div>
      <p class="muted small">
        研究：{w.research.current ? `${RESEARCH_BY_KEY[w.research.current].name} ${Math.floor(((w.research.progress[w.research.current] ?? 0) / RESEARCH_BY_KEY[w.research.current].cost) * 100)}%` : '未選択'}
        {!w.research.current && '（研究机を建てて、テーマを選ぼう）'}
      </p>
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
            <span class="small">{c.emote ? `${c.emote.text} ` : ''}{activityLabel(c, game.world)}</span>
          </li>
        ))}
      </ul>
      <h3>家畜 {w.animals.filter((a) => a.tame).length}頭{w.animals.some((a) => !a.tame) && `（野生 ${w.animals.filter((a) => !a.tame).length}）`}</h3>
      {w.animals.length === 0 && <p class="muted small">まだいません。野良の家畜が迷い込んできたら、研究「牧畜」のあと手なずけられます。</p>}
      <ul class="people">
        {[...w.animals].sort((a, b) => Number(b.tame) - Number(a.tame)).map((a) => {
          const d = ANIMAL_BY_KEY[a.def];
          return (
            <li
              onClick={() => {
                game.focus.emit({ x: a.x, y: a.y });
                game.select({ kind: 'animal', id: a.id });
              }}
            >
              <span class="dot" style={{ background: a.food < HUNGRY ? '#d0644a' : a.food < 0.6 ? '#e0b240' : '#5bb36a' }} />
              <b>{a.tame ? a.name : d.name}</b>
              <span class="muted small">{a.tame ? d.name : '野生'}</span>
              <span class="grow" />
              <span class="small">{animalStatus(w, a)}</span>
              {a.tame && (
                <span class="mini-bar" title={ITEM_BY_KEY[d.produce.item].name}>
                  <span style={{ width: `${a.produce * 100}%` }} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <h3>料理の目標数</h3>
      <p class="muted small">調理台で「常にこの数だけ用意」します。0で作りません。</p>
      <Targets game={game} bench="stove" />
      <h3>製作の目標数（工作台）</h3>
      <p class="muted small">装備を作ります。装備中の分は数えません。</p>
      <Targets game={game} bench="craft" />
    </div>
  );
}

function Targets({ game, bench }: { game: Game; bench: 'stove' | 'craft' }) {
  const w = game.world;
  return (
      <ul class="recipes">
        {RECIPES.filter((r) => w.isResearched(r.research) && (r.bench ?? 'stove') === bench).map((r) => {
          const t = w.cookTargets[r.key] ?? 0;
          const step = bench === 'craft' ? 1 : 2; // 装備は1つずつ、料理は2つずつ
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
              <button class="step" onClick={() => set(t - step)} aria-label="減らす">−</button>
              <span class="target">{t}</span>
              <button class="step" onClick={() => set(t + step)} aria-label="増やす">＋</button>
            </li>
          );
        })}
      </ul>
  );
}
