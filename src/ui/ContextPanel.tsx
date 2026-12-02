import type { Game } from '../game';
import { TERRAINS } from '../data/terrain';
import { SPECIES_BY_KEY } from '../data/species';
import { THING_BY_KEY } from '../data/things';
import { ITEM_BY_KEY } from '../data/items';
import { THOUGHT_BY_KEY } from '../data/thoughts';
import { SKILLS } from '../data/work';
import { activeThoughts, activityLabel } from '../sim/colonist';
import type { Colonist, Thing } from '../sim/types';
import type { World } from '../sim/world';
import { Bar, moodColor } from './Bar';

export function ContextPanel({ game }: { game: Game }) {
  const sel = game.selection!;
  const world = game.world;
  let body;
  if (sel.kind === 'colonist') {
    const c = world.colonists.find((c) => c.id === sel.id);
    if (!c) return null;
    body = <ColonistInfo game={game} c={c} />;
  } else {
    body = <TileInfo game={game} x={sel.x} y={sel.y} />;
  }
  return (
    <div class="pad context">
      <button class="close" onClick={() => game.select(null)} aria-label="閉じる">✕</button>
      {body}
    </div>
  );
}

function ColonistInfo({ game, c }: { game: Game; c: Colonist }) {
  const n = c.needs;
  return (
    <>
      <h2>
        {c.name} <span class="muted small">{SPECIES_BY_KEY[c.species]?.name}</span>
      </h2>
      <p class="small activity">
        {c.emote && <span class="emote">{c.emote.text}</span>} {activityLabel(c)}
        {c.carry && <span class="muted"> ・ {ITEM_BY_KEY[c.carry.def].name}×{c.carry.count} を運搬中</span>}
      </p>
      <div class="bars">
        <Bar label="満腹" value={n.food} color="#e0954a" />
        <Bar label="睡眠" value={n.rest} color="#6c8fd8" />
        <Bar label="気分" value={n.mood} color={moodColor(n.mood)} />
        <Bar label="体力" value={n.hp / 100} color="#d0644a" />
      </div>
      <div class="cols">
        <div>
          <h3>スキル</h3>
          {SKILLS.map((s) => (
            <div class="small">
              {s.name} <b>Lv{c.skills[s.key].level}</b>
            </div>
          ))}
        </div>
        <div>
          <h3>気持ち</h3>
          {activeThoughts(c).map((k) => {
            const t = THOUGHT_BY_KEY[k];
            return (
              <div class="small">
                {t.label} <span class={t.mood >= 0 ? 'pos' : 'neg'}>{t.mood >= 0 ? '+' : ''}{Math.round(t.mood * 100)}</span>
              </div>
            );
          })}
          {activeThoughts(c).length === 0 && <div class="small muted">ふつう</div>}
        </div>
      </div>
      <button class="btn small-btn" onClick={() => game.openModal('priorities')}>仕事の優先度</button>
    </>
  );
}

function thingStatus(w: World, th: Thing): string {
  const d = THING_BY_KEY[th.def];
  if (th.bp) {
    const mats = Object.entries(d.cost ?? {}).map(([k, n]) => `${ITEM_BY_KEY[k].name} ${th.bp!.delivered[k] ?? 0}/${n}`).join('・');
    return `設計図（${mats}）${th.bp.progress > 0 ? ` 進捗${Math.round(th.bp.progress * 100)}%` : ''}`;
  }
  if (th.def === 'bush') return (th.growth ?? 0) >= 1 ? '実がなっている（自動で採集）' : `成長中 ${Math.round((th.growth ?? 0) * 100)}%`;
  if (th.def === 'bed') {
    const o = w.colonists.find((c) => c.id === th.ownerId);
    return o ? `${o.name}のベッド` : '持ち主なし';
  }
  return '';
}

function TileInfo({ game, x, y }: { game: Game; x: number; y: number }) {
  const w = game.world;
  const i = w.idx(x, y);
  const t = TERRAINS[w.map.get(x, y)];
  const main = w.mainAt(i), floor = w.floorAt(i);
  const item = w.items.get(i);
  const des = w.designations.get(i);
  const c = w.colonistAt(x, y);
  const act = (fn: () => void) => () => {
    fn();
    game.changed.emit();
  };
  const title = main ? THING_BY_KEY[main.def].name : floor ? THING_BY_KEY[floor.def].name : t.name;
  return (
    <>
      <h2>{title}</h2>
      <p class="muted small">
        {t.name} ・ ({x}, {y}){w.stockpile[i] ? ' ・ 備蓄所' : ''}
      </p>
      {[main, floor].filter(Boolean).map((th) => {
        const s = thingStatus(w, th!);
        return s ? <p class="small">{THING_BY_KEY[th!.def].name}：{s}</p> : null;
      })}
      {item && <p class="small">{ITEM_BY_KEY[item.def].name} ×{item.count}</p>}
      {des && <p class="small">指定: {{ cut: '伐採', mine: '採掘', deconstruct: '撤去' }[des]}</p>}
      <div class="btn-row">
        {main && THING_BY_KEY[main.def].category === 'plant' && !des && (
          <button class="btn" onClick={act(() => w.designate('cut', x, y))}>伐採する</button>
        )}
        {t.minable && !des && <button class="btn" onClick={act(() => w.designate('mine', x, y))}>採掘する</button>}
        {((main && !main.bp && THING_BY_KEY[main.def].category !== 'plant') || (floor && !floor.bp)) && !des && (
          <button class="btn" onClick={act(() => w.designate('deconstruct', x, y))}>撤去する</button>
        )}
        {(des || main?.bp || floor?.bp) && <button class="btn danger" onClick={act(() => w.cancelAt(x, y))}>取り消し</button>}
        {c && <button class="btn" onClick={() => game.select({ kind: 'colonist', id: c.id })}>{c.name} を選択</button>}
      </div>
    </>
  );
}
