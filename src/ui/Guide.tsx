import type { Game } from '../game';
import type { World } from '../sim/world';

const built = (w: World, def: string) => [...w.things.values()].some((t) => t.def === def && !t.bp);

const STEPS: { label: string; hint: string; done: (w: World) => boolean }[] = [
  { label: '備蓄所を作る', hint: '建築→ゾーン→備蓄所。資材や食べ物がここに集まります', done: (w) => w.hasZone('stockpile') },
  { label: '人数分のベッドを置く', hint: '建築→家具→ベッド。地べたで寝ると気分が下がります', done: (w) => [...w.things.values()].filter((t) => t.def === 'bed' && !t.bp && !t.prisoner).length >= w.colonists.length },
  { label: '壁で囲んで部屋を作る', hint: '建築→壁・扉→壁と扉。部屋は外より気温が安定します', done: (w) => (built(w, 'wall') || built(w, 'stonewall')) && w.roomSizes.size > 0 },
  { label: '農業ゾーンを作る', hint: '建築→ゾーン→農業ゾーン。作物はゾーンを選んで変えられます。0℃以下では育ちません', done: (w) => w.hasZone('farm') },
  { label: '調理台を建てる', hint: '料理は生の食材よりずっと気分が上がります', done: (w) => built(w, 'stove') },
  { label: '研究を始める', hint: '研究机を建てて、管理→研究からテーマを選ぶ', done: (w) => !!w.research.current || w.research.done.length > 0 },
  { label: '工作台で装備を作る', hint: '襲撃にそなえて武器や防具を。管理→目標数の「製作」で指定', done: (w) => built(w, 'craftbench') },
];

/** はじめのガイド（やることリスト）。状態から自動でチェックが付く。システムタブの「ガイド」で表示 */
export function Guide({ game }: { game: Game }) {
  const w = game.world;
  const done = STEPS.map((s) => s.done(w));
  const n = done.filter(Boolean).length;
  const next = STEPS.findIndex((_, i) => !done[i]);
  return (
    <div class="guide">
      <b class="small">📋 はじめのガイド {n}/{STEPS.length}</b>
      <ul>
        {STEPS.map((s, i) => (
          <li class={done[i] ? 'ok' : i === next ? 'next' : ''}>
            {done[i] ? '✔' : '・'} {s.label}
            {i === next && <div class="muted small">{s.hint}</div>}
          </li>
        ))}
      </ul>
      {n === STEPS.length && <p class="small">ぜんぶ終わりました！ あとは自由にコロニーを育てましょう</p>}
    </div>
  );
}
