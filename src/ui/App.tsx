import { useState } from 'preact/hooks';
import type { Game } from '../game';
import { formatClock, formatDate, SPEEDS, timeOfDay, toCalendar, type Speed } from '../core/time';
import { useGameTick } from './useGame';
import { ContextPanel } from './ContextPanel';
import { ManageTab } from './ManageTab';
import { LogTab } from './LogTab';

const SPEED_LABEL: Record<Speed, string> = { 0: '❚❚', 1: '▶', 2: '▶▶', 4: '▶▶▶' };

export function Hud({ game }: { game: Game }) {
  useGameTick(game);
  const cal = toCalendar(game.world.tick);
  return (
    <div class="hud">
      <div class="hud-time">
        <div class="hud-date">{formatDate(cal)}</div>
        <div class="hud-clock">
          <span class={`tod tod-${timeOfDay(cal.hour)}`}>{timeOfDay(cal.hour)}</span> {formatClock(cal)}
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
      <div class="panel-body">
        {sel ? (
          <ContextPanel game={game} />
        ) : tab === 'manage' ? (
          <ManageTab game={game} />
        ) : tab === 'log' ? (
          <LogTab game={game} />
        ) : tab === 'build' ? (
          <Placeholder title="建築" text="壁・床・設備の配置（Milestone 2で実装）" />
        ) : (
          <Placeholder title="方針 / 指示" text="仕事の優先度などの方針設定（Milestone 2で実装）" />
        )}
      </div>
      <nav class="tabs">
        {TABS.map((t) => (
          <button
            class={!sel && tab === t.key ? 'on' : ''}
            onClick={() => {
              game.select(null);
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

function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <div class="pad">
      <h2>{title}</h2>
      <p class="muted">{text}</p>
    </div>
  );
}
