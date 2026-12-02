import { useState } from 'preact/hooks';
import type { Game } from '../game';
import { formatClock, formatDate, SPEEDS, timeOfDay, toCalendar, type Speed } from '../core/time';
import { ITEMS } from '../data/items';
import { useGameTick } from './useGame';
import { ContextPanel } from './ContextPanel';
import { ManageTab } from './ManageTab';
import { LogTab } from './LogTab';
import { BuildTab } from './BuildTab';
import { PolicyTab } from './PolicyTab';
import { PriorityModal } from './PriorityModal';

const SPEED_LABEL: Record<Speed, string> = { 0: '❚❚', 1: '▶', 2: '▶▶', 4: '▶▶▶' };

export function Hud({ game }: { game: Game }) {
  useGameTick(game);
  const cal = toCalendar(game.world.tick);
  return (
    <div class="hud">
      <div class="hud-left">
        <div class="hud-time">
          <div class="hud-date">{formatDate(cal)}</div>
          <div class="hud-clock">
            <span class={`tod tod-${timeOfDay(cal.hour)}`}>{timeOfDay(cal.hour)}</span> {formatClock(cal)}
          </div>
        </div>
        <div class="hud-res">
          {ITEMS.map((it) => (
            <span>
              <i style={{ background: `#${it.color.toString(16).padStart(6, '0')}` }} />
              {it.name} {game.world.countStored(it.key)}
            </span>
          ))}
        </div>
      </div>
      <div class="speed">
        {SPEEDS.map((s) => (
          <button class={game.speed === s ? 'on' : ''} onClick={() => game.setSpeed(s)} aria-label={`速度${s}`}>
            {SPEED_LABEL[s]}
          </button>
        ))}
      </div>
    </div>
  );
}

const TABS = [
  { key: 'policy', label: '方針' },
  { key: 'build', label: '建築' },
  { key: 'manage', label: '管理' },
  { key: 'log', label: 'ログ' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

export function Panel({ game }: { game: Game }) {
  useGameTick(game);
  const [tab, setTab] = useState<TabKey>('policy');
  const sel = game.selection;

  return (
    <div class="panel">
      <div class="panel-body" key={sel ? "ctx" : tab}>
        {sel ? (
          <ContextPanel game={game} />
        ) : tab === 'manage' ? (
          <ManageTab game={game} />
        ) : tab === 'log' ? (
          <LogTab game={game} />
        ) : tab === 'build' ? (
          <BuildTab game={game} />
        ) : (
          <PolicyTab game={game} />
        )}
      </div>
      <nav class="tabs">
        {TABS.map((t) => (
          <button
            class={!sel && tab === t.key ? 'on' : ''}
            onClick={() => {
              game.select(null);
              if (t.key !== 'build') game.setTool(null);
              setTab(t.key);
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export function Modals({ game }: { game: Game }) {
  useGameTick(game);
  if (game.modal === 'priorities') return <PriorityModal game={game} />;
  return null;
}
