import { useEffect, useState } from 'preact/hooks';
import type { Game } from '../game';
import { formatClock, formatDate, SPEEDS, timeOfDay, toCalendar, type Speed } from '../core/time';
import { ITEM_BY_KEY } from '../data/items';
import { useGameTick } from './useGame';
import { ContextPanel } from './ContextPanel';
import { ManageTab } from './ManageTab';
import { LogTab } from './LogTab';
import { BuildTab } from './BuildTab';
import { PolicyTab } from './PolicyTab';
import { PriorityModal } from './PriorityModal';
import { DebugTab } from './DebugTab';
import { ResearchModal } from './ResearchModal';
import { EquipModal } from './EquipModal';
import { setDrafted } from '../sim/colonist';
import { traderPresent } from '../sim/visitors';
import { TradeModal } from './TradeModal';
import { EventsModal } from './EventsModal';
import { DiplomacyTab } from './DiplomacyTab';

/** HUDに出す備蓄（備蓄所ゾーン上のみ）。詳細は管理タブ */
const HUD_RES = [
  { name: '木材', color: '#a0703c', match: 'wood' },
  { name: '石材', color: '#a9a9b0', match: 'stone' },
  { name: '食材', color: '#c8304a', match: (d: string) => ITEM_BY_KEY[d].group === 'ingredient' },
  { name: '料理', color: '#e08a3c', match: (d: string) => ITEM_BY_KEY[d].group === 'meal' },
];

/** 右下に出るお知らせ（数秒で消える） */
export function Notices({ game }: { game: Game }) {
  useGameTick(game);
  const [, setT] = useState(0);
  const now = performance.now();
  const list = game.notices.filter((n) => n.until > now);
  useEffect(() => {
    if (!list.length) return;
    const id = setInterval(() => setT((t) => t + 1), 250); // 一時停止中でも消えるように
    return () => clearInterval(id);
  }, [list.length > 0]);
  return (
    <div class="notices">
      {list.map((n) => (
        <div class={`notice ${n.until - now < 600 ? 'out' : ''}`} key={n.id}>
          {n.text}
        </div>
      ))}
    </div>
  );
}

function HudNotices({ game }: { game: Game }) {
  const w = game.world;
  const trader = traderPresent(w);
  const pending = w.pendingEvents.length;
  if (!trader && !pending) return null;
  return (
    <>
      {(trader || pending > 0) && (
        <div class="hud-chips">
          {trader && (
            <button
              class="chip trade"
              onClick={() => (trader.state === 'stay' ? ((game.tradeVisitorId = trader.id), game.openModal('trade')) : game.focus.emit({ x: trader.x, y: trader.y }))}
            >
              🛒 {trader.state === 'stay' ? '行商人と取引' : '行商人が向かっています'}
            </button>
          )}
          {pending > 0 && (
            <button class="chip event" onClick={() => game.openModal('events')}>
              ✉ 判断待ち {pending}件
            </button>
          )}
        </div>
      )}
    </>
  );
}

function RaidAlert({ game }: { game: Game }) {
  const w = game.world;
  const n = w.activeRaid();
  const downed = w.colonists.filter((c) => c.downed).length;
  if (!n && !downed) return null;
  const able = w.colonists.filter((c) => !c.downed);
  const allDrafted = able.length > 0 && able.every((c) => c.drafted);
  let downAt = 0;
  const release = (tap: boolean) => {
    if (!game.raidPointer) return;
    game.raidPointer = false;
    if (tap && performance.now() - downAt < 300) game.focusNextRaider();
  };
  return (
    <div class="raid-alert">
      {n > 0 && (
        <span
          class="raid-pin"
          onPointerDown={(ev) => {
            (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
            downAt = performance.now();
            game.raidPointer = true;
          }}
          onPointerUp={() => release(true)}
          onPointerCancel={() => release(false)}
          onLostPointerCapture={() => release(false)}
          onContextMenu={(ev) => ev.preventDefault()}
        >
          ⚔ 襲撃中 {n}体 <small>長押しで方向</small>
        </span>
      )}
      {downed > 0 && <span>✚ ダウン {downed}人</span>}
      {n > 0 && (
        <button onClick={() => (able.forEach((c) => setDrafted(c, w, !allDrafted)), game.changed.emit())}>
          {allDrafted ? '全員解除' : '全員命令'}
        </button>
      )}
    </div>
  );
}

const SPEED_LABEL: Record<Speed, string> = { 0: '❚❚', 1: '▶', 2: '▶▶', 4: '▶▶▶' };
const isDebugSpeed = (s: Speed) => !SPEEDS.includes(s);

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
            <span class="hud-temp">
              {game.world.weather ? (game.world.weather.kind === 'cold' ? '❄' : '☀') : ''}
              {Math.round(game.world.outdoor())}℃
            </span>
          </div>
        </div>
        <RaidAlert game={game} />
        <HudNotices game={game} />
        <div class="hud-res">
          {HUD_RES.map((r) => (
            <span>
              <i style={{ background: r.color }} />
              {r.name} {game.world.countStored(r.match)}
            </span>
          ))}
        </div>
      </div>
      <div class="speed">
        {isDebugSpeed(game.speed) && <span class="debug-speed">×{game.speed}</span>}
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
  { key: 'diplomacy', label: '外交' },
  { key: 'log', label: 'ログ' },
  { key: 'debug', label: 'デバッグ' },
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
        ) : tab === 'diplomacy' ? (
          <DiplomacyTab game={game} />
        ) : tab === 'log' ? (
          <LogTab game={game} />
        ) : tab === 'debug' ? (
          <DebugTab game={game} />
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
  if (game.modal === 'research') return <ResearchModal game={game} />;
  if (game.modal === 'equip') return <EquipModal game={game} />;
  if (game.modal === 'trade') return <TradeModal game={game} />;
  if (game.modal === 'events') return <EventsModal game={game} />;
  return null;
}
