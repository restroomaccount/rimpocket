import type { Game } from '../game';
import type { World } from '../sim/world';
import { THING_BY_KEY } from '../data/things';

const built = (w: World, def: string) => [...w.things.values()].some((t) => (t.def === def || THING_BY_KEY[t.def]?.upgradeOf === def) && !t.bp);

const STEPS: { label: string; hint: string; done: (w: World) => boolean }[] = [
  { label: '備蓄所を作る', hint: '建築→ゾーン→備蓄所。資材や食べ物がここに集まります', done: (w) => w.hasZone('stockpile') },
  { label: '人数分のベッドを置く', hint: '建築→家具→ベッド。地べたで寝ると気分が下がります', done: (w) => [...w.things.values()].filter((t) => t.def === 'bed' && !t.bp && !t.prisoner).length >= w.colonists.length },
  { label: '壁で囲んで部屋を作る', hint: '建築→壁・扉→壁と扉。部屋は外より気温が安定します', done: (w) => (built(w, 'wall') || built(w, 'stonewall')) && w.roomSizes.size > 0 },
  { label: '農業ゾーンを作る', hint: '建築→ゾーン→農業ゾーン。作物はゾーンを選んで変えられます。0℃以下では育ちません', done: (w) => w.hasZone('farm') },
  { label: '調理台を建てる', hint: '料理は生の食材よりずっと気分が上がります', done: (w) => built(w, 'stove') },
  { label: '研究を始める', hint: '研究机を建てて、管理→研究からテーマを選ぶ', done: (w) => !!w.research.current || w.research.done.length > 0 },
  { label: '部屋に床を敷く', hint: '建築→床。土のままの部屋は汚れ扱い（清潔さ−1・美しさ−3）。マスを選ぶと部屋の評価が見られます', done: (w) => [...w.things.values()].some((t) => !t.bp && THING_BY_KEY[t.def].category === 'floor' && w.roomAt(w.idx(t.x, t.y)) !== 0) },
  { label: '彫刻台で彫刻を作って飾る', hint: '建築→作業台→彫刻台、管理→目標数→彫刻。できた彫刻（梱包品）を選んで「設置する」。部屋が豪華になると寝室・食堂で気分アップ', done: (w) => [...w.things.values()].some((t) => !t.bp && t.def.startsWith('sculpt_')) },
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
