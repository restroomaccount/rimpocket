import { useState } from 'preact/hooks';
import type { Game } from '../game';
import type { World } from '../sim/world';

const built = (w: World, def: string) => [...w.things.values()].some((t) => t.def === def && !t.bp);

const STEPS: { label: string; hint: string; done: (w: World) => boolean }[] = [
  { label: '備蓄所を作る', hint: '建築→ゾーン→備蓄所。資材や食べ物がここに集まります', done: (w) => w.hasZone('stockpile') },
  { label: '人数分のベッドを置く', hint: '建築→家具→ベッド。地べたで寝ると気分が下がります', done: (w) => [...w.things.values()].filter((t) => t.def === 'bed' && !t.bp && !t.prisoner).length >= w.colonists.length },
  { label: '壁で囲んで部屋を作る', hint: '建築→構造→壁とドア。部屋は外より気温が安定します', done: (w) => (built(w, 'wall') || built(w, 'stonewall')) && w.roomSizes.size > 0 },
  { label: '畑を作る', hint: '建築→ゾーン→農業ゾーン。作物はゾーンを選んで変えられます。0℃以下では育ちません', done: (w) => w.hasZone('farm') },
  { label: '調理台を建てる', hint: '料理は生の食材よりずっと気分が上がります', done: (w) => built(w, 'stove') },
  { label: '研究を始める', hint: '研究机を建てて、方針→研究からテーマを選ぶ', done: (w) => !!w.research.current || w.research.done.length > 0 },
  { label: '工作台で装備を作る', hint: '襲撃にそなえて武器や防具を。方針→製作の目標数で指定', done: (w) => built(w, 'craftbench') },
];

const KEY = 'guideHidden';

/** はじめのガイド（やることリスト）。状態から自動でチェックが付く */
export function Guide({ game }: { game: Game }) {
  const w = game.world;
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const [open, setOpen] = useState(true);
  const done = STEPS.map((s) => s.done(w));
  const n = done.filter(Boolean).length;
  if (hidden || n === STEPS.length) return null;
  const next = STEPS.findIndex((_, i) => !done[i]);
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* noop */
    }
  };
  return (
    <div class="guide">
      <div class="row-between" onClick={() => setOpen(!open)}>
        <b class="small">📋 はじめのガイド {n}/{STEPS.length}</b>
        <span class="muted small">{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <>
          <ul>
            {STEPS.map((s, i) => (
              <li class={done[i] ? 'ok' : i === next ? 'next' : ''}>
                {done[i] ? '✔' : '・'} {s.label}
                {i === next && <div class="muted small">{s.hint}</div>}
              </li>
            ))}
          </ul>
          <button class="link small" onClick={hide}>ガイドを閉じる</button>
        </>
      )}
    </div>
  );
}
