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
import { NATURAL_ANIMALS as ANIMALS, ANIMAL_BY_KEY, tameChance } from '../data/animals';
import { canHunt } from '../sim/jobs';
import type { Animal } from '../sim/animals';
import { animalStatus } from './animalStatus';
import { colonyWealth } from '../sim/wealth';

/** 管理タブ: 目標数 / 在庫 / 資産 / 研究 / 野生動物 / 勢力・取引 / 出来事 */
export function ManageTab({ game }: { game: Game }) {
  const w = game.world;
  const [cat, pick] = useCat(game, 'manage', 'targets');
  const cats = [
    { key: 'targets', name: '目標数' },
    { key: 'stock', name: '在庫' },
    { key: 'wealth', name: '資産' },
    { key: 'research', name: '研究' },
    { key: 'wild', name: '野生動物' },
    { key: 'factions', name: '勢力・取引' },
    { key: 'events', name: '出来事', badge: w.pendingEvents.length },
  ];
  return (
    <CatLayout cats={cats} active={cat} onPick={pick}>
      {cat === 'targets' && <TargetsView game={game} />}
      {cat === 'stock' && <Stock game={game} />}
      {cat === 'wealth' && <WealthView game={game} />}
      {cat === 'research' && <ResearchSummary game={game} />}
      {cat === 'wild' && <WildView game={game} />}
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

/** 野生動物: いまマップにいる野生動物を種類ごとに並べ、1頭ずつ狩猟・手なずけを切り替える */
function WildView({ game }: { game: Game }) {
  const w = game.world;
  const wild = w.animals.filter((a) => !a.tame && !a.gone && a.caravan === undefined);
  const hunters = w.colonists.filter((c) => canHunt(c) && c.priorities.hunting > 0).length;
  const bestSkill = w.colonists.reduce((m, c) => Math.max(m, c.skills.animals.level), -1);
  const set = (f: () => void) => (e: Event) => (e.stopPropagation(), f(), game.changed.emit());
  const groups = ANIMALS.map((d) => ({ d, list: wild.filter((a) => a.def === d.key).sort((a, b) => a.id - b.id) })).filter((g) => g.list.length);
  const marked = (f: (a: Animal) => boolean) => wild.filter(f).length;
  return (
    <>
      <p class="muted small">
        いまマップにいる野生動物 {wild.length}頭（狩猟指定 {marked((a) => !!a.huntWanted)}・手なずけ指定 {marked((a) => a.tameWanted)}）。名前をタップするとその場所へ移動します。指定中の動物は去らずに留まります。
      </p>
      {wild.length === 0 && <p class="muted small">いまは野生動物がいません。</p>}
      {wild.some((a) => a.huntWanted) && !hunters && <p class="small neg">狩猟できる住人がいません（仕事「狩猟」が有効な住人が必要）</p>}
      {groups.map(({ d, list }) => {
        const chance = bestSkill >= 0 ? tameChance(bestSkill, d.tameLevel) : 0;
        return (
          <div>
            <h3>
              {d.name} {list.length}頭
              <span class="muted">　手なずけ Lv{d.tameLevel}{chance > 0 ? `（成功率 最大${Math.round(chance * 100)}%）` : ''}{d.revenge >= 0.5 ? '・⚠反撃しやすい' : ''}{d.predator ? '・捕食者' : ''}</span>
              {chance <= 0 && <span class="neg">（手なずけられる住人がいない）</span>}
            </h3>
            <ul class="people wild">
              {list.map((a) => (
                <li
                  onClick={() => {
                    game.focus.emit({ x: a.x, y: a.y });
                    game.select({ kind: 'animal', id: a.id });
                  }}
                >
                  <span class="wild-name">
                    <b>{ANIMAL_BY_KEY[a.def].name}</b>
                    {animalStatus(w, a) && <span class="muted small">{animalStatus(w, a)}</span>}
                  </span>
                  <span class="grow" />
                  {a.downed ? (
                    <button class={`btn small-btn ${a.finishWanted ? 'on' : 'ghost'}`} onClick={set(() => (a.finishWanted = !a.finishWanted))}>🗡 トドメ</button>
                  ) : (
                    <>
                      <button class={`btn small-btn ${a.huntWanted ? 'on' : 'ghost'}`} onClick={set(() => ((a.huntWanted = !a.huntWanted), a.huntWanted && (a.tameWanted = false)))}>🎯 狩猟</button>
                      <button class={`btn small-btn ${a.tameWanted ? 'on' : 'ghost'}`} onClick={set(() => ((a.tameWanted = !a.tameWanted), a.tameWanted && (a.huntWanted = false)))}>🤝 手なずけ</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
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
  { key: 'sew', name: '裁縫', note: '製作係が裁縫台で衣服を作ります。装備中の分は数えません。品質は製作スキルで決まります。' },
  { key: 'art', name: '彫刻', note: '芸術係が彫刻を作ります（梱包品として備蓄所へ）。しまってある数がこの数になるまで作り、設置した分は数えません。品質は芸術スキルで決まります。' },
];

/** レシピの中の分類（見出し） */
function recipeGroup(r: RecipeDef): string {
  const p = productOf(r);
  if (r.bench === 'craft' || r.bench === 'sew') {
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
        const paused = w.cookPaused.includes(r.key);
        const togglePause = () => {
          w.cookPaused = paused ? w.cookPaused.filter((k) => k !== r.key) : [...w.cookPaused, r.key];
          game.changed.emit();
        };
        const toggleInf = () => {
          if (inf) return set(lastTarget.get(r.key) ?? 0);
          lastTarget.set(r.key, t);
          set(TARGET_UNLIMITED);
        };
        return (
          <li class={paused ? 'paused' : ''}>
            <img class="ricon" src={itemIcon(productOf(r))} alt="" />
            <div class="grow">
              <b>{recipeLabel(r)}</b>
              <div class="muted small">
                {paused && <span class="neg">一時停止中・</span>}
                在庫{productCount(w, productOf(r))}
                {!r.butcher && `・${Object.entries(r.ingredients).map(([k, n]) => `${ingredientName(k)}${n}`).join('・')}`}
              </div>
            </div>
            <button class={`step inf pause ${paused ? 'on' : ''}`} onClick={togglePause} aria-label="一時停止" aria-pressed={paused}>{paused ? '再開' : '停止'}</button>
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

/** コロニーの資産価値（内訳）。襲撃の強さはここから決まる（数値は見せない） */
function WealthView({ game }: { game: Game }) {
  const v = colonyWealth(game.world);
  const row = (label: string, n: number) => (
    <div class="row-between">
      <span>{label}</span>
      <span>{Math.round(n).toLocaleString()} 銀</span>
    </div>
  );
  return (
    <>
      <h3>コロニーの資産価値</h3>
      <p style={{ fontSize: '22px', fontWeight: 700, margin: '4px 0 8px' }}>{Math.round(v.total).toLocaleString()} 銀</p>
      {row('品物（マップ上・運搬中）', v.items)}
      {row('建物・床・家具', v.buildings)}
      {row('住人の装備・衣服', v.gear)}
      {row('家畜', v.animals)}
      <p class="muted small">資産が増えるほど、住人が増えるほど、より大きな襲撃がやってきます。住人が亡くなったり全員倒れて物資を奪われたりした後は、しばらく襲撃が弱まります。</p>
    </>
  );
}
