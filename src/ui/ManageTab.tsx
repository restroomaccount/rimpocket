import type { Game } from '../game';
import { RECIPES, TARGET_UNLIMITED, ingredientName, productOf, recipeLabel, type RecipeDef } from '../data/recipes';
import { MEAL_TIERS } from '../data/foods';
import { GEAR_BY_KEY, SLOT_NAME } from '../data/gear';
import { SCULPT_SIZES, SCULPTURES, type Bench } from '../data/things';
import { itemIcon } from '../view/art/icons';
import { productCount } from '../sim/jobs';
import { ITEMS, ITEM_BY_KEY, MEAL_TIER_NAME, STORE_CATEGORIES, packKey, storeCat } from '../data/items';
import { RESEARCH, RESEARCH_BY_KEY } from '../data/research';
import { DiplomacyTab } from './DiplomacyTab';
import { CatLayout, useCat } from './CatLayout';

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
      {cat === 'targets' && <TargetsView game={game} />}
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

const BENCHES: { key: Bench; name: string; note: string }[] = [
  { key: 'stove', name: '料理', note: '調理台で「常にこの数だけ用意」します。0で作りません。∞は材料がある限り作り続けます（数のあるものが優先）。' },
  { key: 'mill', name: '石臼', note: '料理係が石臼で小麦を挽いて、小麦粉がこの数になるまで作ります（小麦5→小麦粉4）。小麦粉は傷みません。' },
  { key: 'butcher', name: '解体', note: '料理係が新鮮な死体（死んで2日まで）を運んできて、お肉がこの数になるまで解体します。' },
  { key: 'craft', name: '製作', note: '工作台で装備などを作ります。装備中の分は数えません。' },
  { key: 'art', name: '彫刻', note: '芸術係が彫刻を作ります（梱包品として備蓄所へ）。しまってある数がこの数になるまで作り、設置した分は数えません。品質は芸術スキルで決まります。' },
];

/** レシピの中の分類（見出し） */
function recipeGroup(r: RecipeDef): string {
  const p = productOf(r);
  if (r.bench === 'craft') {
    const g = GEAR_BY_KEY[p];
    return g ? SLOT_NAME[g.slot] : '医療';
  }
  if (r.bench === 'art') {
    const sc = SCULPTURES.find((x) => packKey(x.key) === p);
    return SCULPT_SIZES.find((z) => z.key === sc?.sizeKey)?.name ?? '';
  }
  const tier = ITEM_BY_KEY[p]?.mealTier;
  return tier ? MEAL_TIER_NAME[tier] : '';
}

/** 目標数: 作業台ごとに切り替え、中は種類ごとの見出しで分ける */
function TargetsView({ game }: { game: Game }) {
  const w = game.world;
  const [bench, pick] = useCat(game, 'targets', 'stove');
  const b = BENCHES.find((x) => x.key === bench) ?? BENCHES[0];
  const tierOrder = (r: RecipeDef) => MEAL_TIERS.indexOf(ITEM_BY_KEY[productOf(r)]?.mealTier ?? 'simple');
  const list = RECIPES.filter((r) => w.isResearched(r.research) && (r.bench ?? 'stove') === b.key).sort((a, c) => tierOrder(a) - tierOrder(c)); // 料理は格の順
  const groups = new Map<string, RecipeDef[]>();
  for (const r of list) {
    const g = recipeGroup(r);
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  return (
    <>
      <div class="seg">
        {BENCHES.map((x) => (
          <button class={x.key === b.key ? 'on' : ''} onClick={() => pick(x.key)}>{x.name}</button>
        ))}
      </div>
      <p class="muted small">{b.note}</p>
      {[...groups].map(([g, rs]) => (
        <>
          {g && <h3>{g}</h3>}
          <Targets game={game} bench={b.key} list={rs} />
        </>
      ))}
      {b.key === 'stove' && (
        <label class="small check">
          <input
            type="checkbox"
            checked={w.humanMeatCooking}
            onChange={(e) => {
              w.humanMeatCooking = (e.target as HTMLInputElement).checked;
              game.changed.emit();
            }}
          />{' '}
          肉を使う料理に人肉も使う（食べた住人に「人肉を食べた」の大きな悪い思い）
        </label>
      )}
    </>
  );
}

/** ∞を外したときに戻す数（この起動中だけ覚える） */
const lastTarget = new Map<string, number>();

function Targets({ game, bench, list }: { game: Game; bench: Bench; list: RecipeDef[] }) {
  const w = game.world;
  return (
    <ul class="recipes">
      {list.map((r) => {
        const t = w.cookTargets[r.key] ?? 0;
        const inf = t === TARGET_UNLIMITED;
        const step = bench === 'butcher' ? 25 : bench === 'mill' ? 10 : bench === 'stove' ? 2 : 1; // 装備・彫刻は1つずつ、料理は2つずつ、小麦粉は10、お肉は25ずつ
        const set = (v: number) => {
          w.cookTargets[r.key] = v === TARGET_UNLIMITED ? v : Math.max(0, Math.min(bench === 'butcher' || bench === 'mill' ? 999 : 99, v));
          game.changed.emit();
        };
        const toggleInf = () => {
          if (inf) return set(lastTarget.get(r.key) ?? 0);
          lastTarget.set(r.key, t);
          set(TARGET_UNLIMITED);
        };
        return (
          <li>
            <img class="ricon" src={itemIcon(productOf(r))} alt="" />
            <div class="grow">
              <b>{recipeLabel(r)}</b>
              <div class="muted small">
                在庫{productCount(w, productOf(r))}
                {!r.butcher && `・${Object.entries(r.ingredients).map(([k, n]) => `${ingredientName(k)}${n}`).join('・')}`}
              </div>
            </div>
            <button class={`step inf ${inf ? 'on' : ''}`} onClick={toggleInf} aria-label="無制限" aria-pressed={inf}>∞</button>
            <button class="step" disabled={inf} onClick={() => set(t - step)} aria-label="減らす">−</button>
            <span class="target">{inf ? '∞' : t}</span>
            <button class="step" disabled={inf} onClick={() => set(t + step)} aria-label="増やす">＋</button>
          </li>
        );
      })}
    </ul>
  );
}
