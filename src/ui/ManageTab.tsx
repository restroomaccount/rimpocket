import { workLabel } from '../data/work';
import type { Game } from '../game';
import { RECIPES } from '../data/recipes';
import { ITEMS, ITEM_BY_KEY, STORE_CATEGORIES, storeCat, unpackDef } from '../data/items';
import { RESEARCH, RESEARCH_BY_KEY } from '../data/research';
import { DiplomacyTab } from './DiplomacyTab';
import { CatLayout, useCat } from './CatLayout';
import { THING_BY_KEY, type Bench } from '../data/things';

/** 管理タブ: 目標数 / 在庫 / 研究 / 勢力・取引 / 出来事 */
export function ManageTab({ game }: { game: Game }) {
  const w = game.world;
  const [cat, pick] = useCat(game, 'manage', 'targets');
  const cats = [
    { key: 'targets', name: '目標数' },
    { key: 'stock', name: '在庫' },
    { key: 'research', name: '研究' },
    { key: 'factions', name: '勢力・取引' },
    { key: 'events', name: '出来事', badge: w.pendingEvents.length },
  ];
  return (
    <CatLayout cats={cats} active={cat} onPick={pick}>
      {cat === 'targets' && (
        <>
          <h3>料理</h3>
          <p class="muted small">調理台で「常にこの数だけ用意」します。0で作りません。</p>
          <Targets game={game} bench="stove" />
          <h3>製作（工作台）</h3>
          <p class="muted small">装備を作ります。装備中の分は数えません。</p>
          <Targets game={game} bench="craft" />
          <h3>彫刻（彫刻台）</h3>
          <p class="muted small">芸術係が彫刻を作ります（梱包品として備蓄所へ）。しまってある数がこの数になるまで作り、設置した分は数えません。品質は芸術スキルで決まります。</p>
          <Targets game={game} bench="art" />
        </>
      )}
      {cat === 'stock' && <Stock game={game} />}
      {cat === 'research' && <ResearchSummary game={game} />}
      {cat === 'factions' && <DiplomacyTab game={game} />}
      {cat === 'events' && (
        <>
          <h3>判断待ちの出来事</h3>
          {w.pendingEvents.length > 0 ? (
            <button class="btn wide" onClick={() => game.openModal('events')}>✉ {w.pendingEvents.length}件の出来事を見る</button>
          ) : (
            <p class="muted small">いまは判断待ちの出来事はありません。頼みごとなどが来ると、ここと画面右下に出ます。</p>
          )}
        </>
      )}
    </CatLayout>
  );
}

/** 在庫（備蓄所の上の数。カッコ内はマップ全体）。分け方は備蓄所の設定と同じ */
function Stock({ game }: { game: Game }) {
  const w = game.world;
  return (
    <>
      <p class="muted small">備蓄所の上の数（カッコ内はマップ全体）</p>
      {STORE_CATEGORIES.map((c) => {
        const items = ITEMS.filter((it) => storeCat(it.key) === c.key);
        if (!items.length) return null;
        return (
          <div class="stock-cat">
            <h3>{c.name}</h3>
            <div class="stock-items">
              {items.map((it) => {
                const all = w.countItem(it.key);
                return (
                  <div class={`small ${all ? '' : 'muted'}`}>
                    {it.name} <b>{w.countStored(it.key)}</b>
                    <span class="muted">（{all}）</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** 研究: ツリーは広いのでポップアップで開く。ここでは進み具合だけ */
function ResearchSummary({ game }: { game: Game }) {
  const w = game.world;
  const cur = w.research.current ? RESEARCH_BY_KEY[w.research.current] : null;
  const pt = cur ? Math.floor(w.research.progress[cur.key] ?? 0) : 0;
  return (
    <>
      <div class="btn-row">
        <button class="btn" onClick={() => game.openModal('research')}>研究ツリーを開く</button>
      </div>
      {cur ? (
        <>
          <p class="small">研究中：<b>{cur.name}</b>　{pt}/{cur.cost}pt</p>
          <div class="bar-track"><span class="bar-fill" style={{ width: `${(pt / cur.cost) * 100}%`, background: '#6c5fd0' }} /></div>
        </>
      ) : (
        <p class="small">研究テーマが選ばれていません。研究机を建てて、ツリーからテーマを選びましょう。</p>
      )}
      <p class="muted small">完了 {w.research.done.length}/{RESEARCH.length}：{w.research.done.map((k) => RESEARCH_BY_KEY[k]?.name).join('・') || 'なし'}</p>
    </>
  );
}

function Targets({ game, bench }: { game: Game; bench: Bench }) {
  const w = game.world;
  return (
      <ul class="recipes">
        {RECIPES.filter((r) => w.isResearched(r.research) && (r.bench ?? 'stove') === bench).map((r) => {
          const t = w.cookTargets[r.key] ?? 0;
          const step = bench === 'stove' ? 2 : 1; // 装備・彫刻は1つずつ、料理は2つずつ
          const set = (v: number) => {
            w.cookTargets[r.key] = Math.max(0, Math.min(99, v));
            game.changed.emit();
          };
          return (
            <li>
              <div class="grow">
                <b>{unpackDef(r.key) ? THING_BY_KEY[unpackDef(r.key)!].name : ITEM_BY_KEY[r.key].name}</b>
                <div class="muted small">
                  {Object.entries(r.ingredients).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' + ')} ・ {workLabel(r.work)} ・ 在庫 {w.countItem(r.key)}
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
