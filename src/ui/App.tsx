import { JobMarks } from './MagicPanel';
import { moonLabel } from '../core/time';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SKY_BY_KEY } from '../data/weather';
import type { Game } from '../game';
import { formatClock, formatDate, SPEEDS, timeOfDay, toCalendar, type Speed } from '../core/time';
import { ITEM_BY_KEY } from '../data/items';
import { useGameTick } from './useGame';
import { ContextPanel } from './ContextPanel';
import { ManageTab } from './ManageTab';
import { BuildTab, ToolBanner } from './BuildTab';
import { ResidentsTab } from './ResidentsTab';
import { SystemTab } from './SystemTab';
import { PriorityModal } from './PriorityModal';
import { ResearchDoneModal, ResearchModal } from './ResearchModal';
import { RESEARCH } from '../data/research';
import { THING_BY_KEY } from '../data/things';
import { EquipModal } from './EquipModal';
import { ApparelModal } from './ApparelModal';
import { setDrafted } from '../sim/colonist';
import { negotiatorOf, traderPresent } from '../sim/visitors';
import { TradeModal, TradeStartModal } from './TradeModal';
import { ScheduleModal } from './ScheduleModal';
import { EventsModal } from './EventsModal';
import { LooksModal } from './LooksModal';
import { TraitsModal } from './TraitsModal';
import { moodColor } from './Bar';

/** HUDに出す備蓄（備蓄所ゾーン上のみ）。詳細は管理タブ */
const HUD_RES = [
  { name: '木材', color: '#a0703c', match: 'wood' },
  { name: '石材', color: '#a9a9b0', match: 'stone' },
  { name: '食材', color: '#c8304a', match: (d: string) => ITEM_BY_KEY[d].group === 'ingredient' },
  { name: '料理', color: '#e08a3c', match: (d: string) => ITEM_BY_KEY[d].group === 'meal' },
];

/** 住人のクイック選択（タップで選択＋カメラ移動、もう一度で追従） */
function ColonistBar({ game }: { game: Game }) {
  const w = game.world;
  const sel = game.selection;
  return (
    <div class="cbar">
      {w.colonists.map((c) => {
        const on = sel?.kind === 'colonist' && sel.id === c.id;
        const st = c.downed ? '✚' : c.drafted ? '⚑' : c.asleep ? 'z' : '';
        return (
          <button
            class={`cchip ${on ? 'on' : ''} ${c.downed ? 'down' : ''}`}
            onClick={() => {
              if (on) game.followId = game.followId === c.id ? 0 : c.id;
              else game.focus.emit({ x: c.x, y: c.y });
              game.select({ kind: 'colonist', id: c.id });
            }}
          >
            <i style={{ background: moodColor(c.needs.mood) }} />
            {c.name}
            <JobMarks m={c.magic} />
            {st && <small>{st}</small>}
            {game.followId === c.id && <small>📍</small>}
          </button>
        );
      })}
    </div>
  );
}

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
      <HudNotices game={game} />
      <RaidAlert game={game} />
    </div>
  );
}

function HudNotices({ game }: { game: Game }) {
  const w = game.world;
  const trader = traderPresent(w);
  const pending = w.pendingEvents.length;
  const done = game.researchDone && game.modal !== 'researchDone' ? game.researchDone : null;
  // 研究机があるのにテーマが選ばれていない
  const idle = !w.research.current && RESEARCH.some((r) => w.canResearch(r.key))
    && [...w.things.values()].some((t) => THING_BY_KEY[t.def].researchBench && !t.bp);
  if (!trader && !pending && !done && !idle) return null;
  return (
    <>
      {(trader || pending > 0 || done || idle) && (
        <div class="hud-chips">
          {done ? (
            <button class="chip research" onClick={() => game.openModal('researchDone')}>🎓 研究完了</button>
          ) : idle && (
            <button class="chip research idle" onClick={() => game.openModal('research')}>🔬 研究テーマ未選択</button>
          )}
          {trader && (
            <button
              class="chip trade"
              onClick={() => (trader.state === 'stay' ? game.startTrade(trader) : game.focus.emit({ x: trader.x, y: trader.y }))}
            >
              🛒 {trader.state !== 'stay' ? '行商人が向かっています' : trader.negotiating ? '取引中' : trader.negotiator ? `${negotiatorOf(w, trader)?.name ?? ''}が交渉に向かっています` : '行商人と取引'}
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
          <div class="hud-date">
            {formatDate(cal)}
            <span class={`hud-sky sky-${game.world.sky.kind}`}>{SKY_BY_KEY[game.world.sky.kind].icon} {SKY_BY_KEY[game.world.sky.kind].name}</span>
          </div>
          <div class="hud-clock">
            <span class={`tod tod-${timeOfDay(cal.hour)}`}>{timeOfDay(cal.hour)}</span> {formatClock(cal)}
            <span class="hud-moon" title={moonLabel(game.world.tick).name}>{moonLabel(game.world.tick).icon}</span>
            <span class="hud-temp">
              {game.world.weather ? (game.world.weather.kind === 'cold' ? '❄' : '☀') : ''}
              {Math.round(game.world.outdoor())}℃
            </span>
          </div>
        </div>
        <ColonistBar game={game} />
        <div class="hud-res">
          {HUD_RES.map((r) => (
            <span>
              <i style={{ background: r.color }} />
              {r.name} {game.world.countStored(r.match)}
            </span>
          ))}
        </div>
      </div>
      <div class="hud-right">
      <div class="speed">
        {isDebugSpeed(game.speed) && <span class="debug-speed">×{game.speed}</span>}
        {SPEEDS.map((s) => (
          <button class={game.speed === s ? 'on' : ''} onClick={() => game.setSpeed(s)} aria-label={`速度${s}`}>
            {SPEED_LABEL[s]}
          </button>
        ))}
      </div>
      <button class={`home-toggle ${game.showHome ? 'on' : ''}`} onClick={() => game.toggleHome()} aria-label="コロニーゾーンの表示">
        🏠 コロニーゾーン
      </button>
      </div>
    </div>
  );
}

const TABS = [
  { key: 'residents', label: '住人' },
  { key: 'build', label: '建築' },
  { key: 'manage', label: '管理' },
  { key: 'system', label: 'システム' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

export function Panel({ game }: { game: Game }) {
  useGameTick(game);
  const tab: TabKey = game.tab;
  const setTab = (t: TabKey) => ((game.tab = t), game.changed.emit());
  const sel = game.selection;

  // パネルの高さ: 0 小 / 1 ふつう / 2 大（マップに対する割合）
  const [size, setSize] = useState<number>(() => {
    try {
      const v = localStorage.getItem('panelSize');
      if (v !== null) return Math.max(0, Math.min(2, +v || 0));
      return localStorage.getItem('panelSmall') === '1' ? 0 : 1;
    } catch {
      return 1;
    }
  });
  useEffect(() => {
    document.documentElement.style.setProperty('--map-ratio', PANEL_MAP_RATIO[size]);
    try {
      localStorage.setItem('panelSize', String(size));
    } catch {
      /* 保存できなくても動く */
    }
    // マップの大きさが変わったので描画サイズを合わせる
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }, [size]);
  const lastSize = useRef(1);
  // つまみ: 上下にドラッグで伸び縮み、タップで 小→ふつう→大→小
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  return (
    <div class="panel">
      <button
        class="panel-grip"
        aria-label="パネルの高さを変える（上下にドラッグ）"
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, moved: false };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dy = e.clientY - d.y;
          if (Math.abs(dy) < 40) return;
          d.moved = true;
          d.y = e.clientY;
          setSize((v) => Math.max(0, Math.min(2, v + (dy < 0 ? 1 : -1))));
        }}
        onPointerUp={() => {
          if (drag.current && !drag.current.moved) setSize((v) => (v + 1) % 3);
          drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        <span />
      </button>
      <div class="panel-body" key={sel ? "ctx" : tab}>
        {game.tool && !sel && tab !== 'build' && (
          <div class="banner-wrap">
            <ToolBanner game={game} />
          </div>
        )}
        {sel ? (
          <ContextPanel game={game} />
        ) : tab === 'build' ? (
          <BuildTab game={game} />
        ) : tab === 'manage' ? (
          <ManageTab game={game} />
        ) : tab === 'system' ? (
          <SystemTab game={game} />
        ) : (
          <ResidentsTab game={game} />
        )}
      </div>
      <nav class="tabs">
        {TABS.map((t) => (
          <button
            class={!sel && tab === t.key ? 'on' : ''}
            onClick={() => {
              // 表示中のタブをもう一度タップ: パネルを最小化（最小ならもとの高さに戻す）
              if (!sel && tab === t.key) {
                setSize((v) => {
                  if (v > 0) return (lastSize.current = v), 0;
                  return lastSize.current || 1;
                });
                return;
              }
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

/** パネルの高さごとのマップの割合 */
const PANEL_MAP_RATIO = ['86%', '70%', '42%'];

export function Modals({ game }: { game: Game }) {
  useGameTick(game);
  if (game.modal === 'priorities') return <PriorityModal game={game} />;
  if (game.modal === 'schedule') return <ScheduleModal game={game} />;
  if (game.modal === 'research') return <ResearchModal game={game} />;
  if (game.modal === 'researchDone') return <ResearchDoneModal game={game} />;
  if (game.modal === 'equip') return <EquipModal game={game} />;
  if (game.modal === 'trade') return <TradeModal game={game} />;
  if (game.modal === 'tradeStart') return <TradeStartModal game={game} />;
  if (game.modal === 'events') return <EventsModal game={game} />;
  if (game.modal === 'looks') return <LooksModal game={game} />;
  if (game.modal === 'traits') return <TraitsModal game={game} />;
  if (game.modal === 'apparel') return <ApparelModal game={game} />;
  return null;
}
