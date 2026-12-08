import { Sheet } from './Sheet';
import type { Game } from '../game';
import { useState } from 'preact/hooks';
import { RECIPES, RECIPE_BY_KEY, ingredientChoices, ingredientName, productOf, recipeLabel, recipeSkill, recipeStuffGroup, type RecipeDef } from '../data/recipes';
import { addBill, billAllows, billWanted, moveBill, removeBill, stuffUnlocked, type Bill, type BillMode } from '../sim/bills';
import { isStuffGroup } from '../data/stuff';
import { SKILL_NAME, workLabel } from '../data/work';
import type { World } from '../sim/world';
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

/** 管理タブ: 生産管理 / 在庫 / 資産 / 研究 / 野生動物 / 勢力・取引 / 出来事 */
export function ManageTab({ game }: { game: Game }) {
  const w = game.world;
  const [cat, pick] = useCat(game, 'manage', 'targets');
  const cats = [
    { key: 'targets', name: '生産管理' },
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
  { key: 'stove', name: '料理', note: '料理係が調理台で作ります。' },
  { key: 'mill', name: '石臼', note: '料理係が石臼で小麦を挽きます（小麦5→小麦粉4）。小麦粉は傷みません。' },
  { key: 'butcher', name: '解体', note: '料理係が新鮮な死体（死んで2日まで）を運んできて解体します。「N個まで」はお肉の数で数えます。' },
  { key: 'craft', name: '製作', note: '製作係が工作台で装備などを作ります。装備中の分は数えません。' },
  { key: 'sew', name: '裁縫', note: '製作係が裁縫台で衣服を作ります。装備中の分は数えません。' },
  { key: 'magitech', name: '魔工学', note: '製作係が魔工学台で魔法回路・マナウィーブを作ります。' },
  { key: 'art', name: '彫刻', note: '芸術係が彫刻台で彫刻（梱包品）を作ります。設置した分は数えません。' },
];

/** 注文の方式ごとの初期値と＋−の刻み */
const benchStep = (bench: Bench) => (bench === 'butcher' ? 25 : bench === 'mill' ? 10 : bench === 'stove' ? 2 : 1);
const benchMax = (bench: Bench) => (bench === 'butcher' || bench === 'mill' ? 999 : 99);
const recipeBench = (r: RecipeDef): Bench => r.bench ?? 'stove';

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

/** 材料の表示（選べる枠は許可した材料を短く） */
function billMaterials(r: RecipeDef, b?: Bill): string {
  return Object.entries(r.ingredients)
    .map(([k, n]) => {
      const ch = ingredientChoices(k);
      const ok = ch.filter((it) => billAllows(b, k, it));
      const label = ch.length && ok.length < ch.length ? ok.map((it) => ITEM_BY_KEY[it]?.name ?? it).join('/') || 'なし' : ingredientName(k);
      return `${label}${n}`;
    })
    .join('・');
}

/** 注文の進み具合 */
function billProgress(w: World, b: Bill, r: RecipeDef): string {
  if (b.mode === 'count') return `${b.done}/${b.n}回`;
  if (b.mode === 'until') return `在庫${productCount(w, productOf(r))}/${b.n}個まで`;
  return `無制限（在庫${productCount(w, productOf(r))}）`;
}

/** 生産管理: 注文のキュー（上から順に作る）と、注文を出すレシピの一覧 */
function TargetsView({ game }: { game: Game }) {
  const w = game.world;
  const [bench, pick] = useCat(game, 'targets', 'stove');
  const b = BENCHES.find((x) => x.key === bench) ?? BENCHES[0];
  const [edit, setEdit] = useState<{ recipe: string; bill?: Bill } | null>(null);
  const [adding, setAdding] = useState(false);
  const tierOrder = (r: RecipeDef) => MEAL_TIERS.indexOf(ITEM_BY_KEY[productOf(r)]?.mealTier ?? 'simple');
  const list = RECIPES.filter((r) => w.isResearched(r.research) && recipeBench(r) === b.key).sort((a, c) => tierOrder(a) - tierOrder(c)); // 料理は格の順
  const groups = new Map<string, RecipeDef[]>();
  for (const r of list) {
    const g = recipeGroup(r);
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const queue = w.bills.filter((x) => RECIPE_BY_KEY[x.recipe] && recipeBench(RECIPE_BY_KEY[x.recipe]) === b.key);
  const act = (f: () => void) => () => (f(), game.changed.emit());
  return (
    <>
      <div class="seg">
        {BENCHES.map((x) => {
          const n = w.bills.filter((y) => RECIPE_BY_KEY[y.recipe] && recipeBench(RECIPE_BY_KEY[y.recipe]) === x.key).length;
          return (
            <button class={x.key === b.key ? 'on' : ''} onClick={() => (pick(x.key), setAdding(false))}>
              {x.name}{n ? <small> {n}</small> : null}
            </button>
          );
        })}
      </div>
      <p class="muted small">{b.note}注文は上から順に作ります（材料がない・もう足りている注文は飛ばす）。</p>
      <h3>注文</h3>
      {queue.length === 0 && <p class="muted small">注文はありません。下の「＋ 注文を出す」から追加します。</p>}
      <ul class="recipes bills">
        {queue.map((x, i) => {
          const r = RECIPE_BY_KEY[x.recipe];
          const wanted = billWanted(w, x);
          return (
            <li class={x.paused ? 'paused' : ''}>
              <img class="ricon" src={itemIcon(productOf(r))} alt="" />
              <div class="grow" onClick={() => setEdit({ recipe: x.recipe, bill: x })}>
                <b>{recipeLabel(r)}</b>
                <div class="muted small">
                  {x.paused ? <span class="neg">一時停止中・</span> : !wanted && x.mode === 'until' ? <span>足りている・</span> : null}
                  {billProgress(w, x, r)}・{billMaterials(r, x)}
                  <SkillNeed w={w} recipe={r} />
                </div>
              </div>
              <button class="step mini" disabled={i === 0} onClick={act(() => moveBill(w, x, -w.bills.indexOf(x) + w.bills.indexOf(queue[i - 1])))} aria-label="上へ">↑</button>
              <button class="step mini" disabled={i === queue.length - 1} onClick={act(() => moveBill(w, x, w.bills.indexOf(queue[i + 1]) - w.bills.indexOf(x)))} aria-label="下へ">↓</button>
              <button class={`step inf pause ${x.paused ? 'on' : ''}`} onClick={act(() => (x.paused = !x.paused))} aria-pressed={!!x.paused}>{x.paused ? '再開' : '停止'}</button>
              <button class="step mini danger" onClick={act(() => removeBill(w, x))} aria-label="消す">✕</button>
            </li>
          );
        })}
      </ul>
      {!adding ? (
        <button class="btn wide" onClick={() => setAdding(true)}>＋ 注文を出す</button>
      ) : (
        <>
          <h3>レシピを選ぶ</h3>
          {[...groups].map(([g, rs]) => (
            <>
              {g && <h4 class="small muted">{g}</h4>}
              <ul class="recipes">
                {rs.map((r) => (
                  <li onClick={() => setEdit({ recipe: r.key })}>
                    <img class="ricon" src={itemIcon(productOf(r))} alt="" />
                    <div class="grow">
                      <b>{recipeLabel(r)}</b>
                      <div class="muted small">在庫{productCount(w, productOf(r))}{!r.butcher && `・${billMaterials(r)}`}<SkillNeed w={w} recipe={r} /></div>
                    </div>
                    <span class="step mini">＋</span>
                  </li>
                ))}
              </ul>
            </>
          ))}
          <button class="btn ghost" onClick={() => setAdding(false)}>閉じる</button>
        </>
      )}
      {edit && <BillEditor game={game} recipe={edit.recipe} bill={edit.bill} onClose={() => (setEdit(null), setAdding(false))} />}
    </>
  );
}

/** 必要スキル（足りる住人がいなければ赤で） */
function SkillNeed({ w, recipe }: { w: World; recipe: RecipeDef }) {
  const { skill, level } = recipeSkill(recipe);
  if (!level) return null;
  const ng = w.bestSkill(skill) < level;
  return <span class={ng ? 'neg' : ''}>・{SKILL_NAME[skill]}Lv{level}以上{ng ? '（作れる住人がいない）' : ''}</span>;
}

/** 注文の設定（材料・方式・数）。bill があれば編集、なければ新しい注文 */
function BillEditor({ game, recipe, bill, onClose }: { game: Game; recipe: string; bill?: Bill; onClose: () => void }) {
  const w = game.world;
  const r = RECIPE_BY_KEY[recipe];
  const bench = recipeBench(r);
  const slots = Object.keys(r.ingredients).filter((k) => ingredientChoices(k).length > 0);
  const [mode, setMode] = useState<BillMode>(bill?.mode ?? (bench === 'craft' || bench === 'sew' || bench === 'art' ? 'count' : 'until'));
  const [n, setN] = useState(bill?.n ?? (bench === 'butcher' ? 150 : bench === 'mill' ? 50 : bench === 'stove' ? 10 : 1));
  const [allow, setAllow] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(slots.map((k) => [k, ingredientChoices(k).filter((it) => billAllows(bill, k, it))])),
  );
  const stuffGroup = recipeStuffGroup(r);
  const toggle = (k: string, it: string) => setAllow((a) => ({ ...a, [k]: a[k].includes(it) ? a[k].filter((x) => x !== it) : [...a[k], it] }));
  const save = () => {
    // 既定と同じ許可は持たない（あとで素材が増えても既定に従う）
    const custom = Object.fromEntries(Object.entries(allow).filter(([k, list]) => {
      const def = ingredientChoices(k).filter((it) => billAllows(undefined, k, it));
      return list.length !== def.length || list.some((it) => !def.includes(it));
    }));
    const al = Object.keys(custom).length ? custom : undefined;
    if (bill) {
      bill.mode = mode;
      bill.n = Math.max(1, n);
      if (al) bill.allow = al;
      else delete bill.allow;
      if (bill.mode === 'count' && bill.done >= bill.n) removeBill(w, bill);
      w.version++;
    } else addBill(w, recipe, mode, n, al);
    game.changed.emit();
    onClose();
  };
  const empty = slots.some((k) => allow[k].length === 0);
  const step = benchStep(bench);
  return (
    <Sheet>
    <div class="modal-back" onClick={onClose}>
      <div class="modal bill-editor" onClick={(e) => e.stopPropagation()}>
        <h3><img class="ricon" src={itemIcon(productOf(r))} alt="" /> {recipeLabel(r)}{bill ? 'の注文' : 'を注文'}</h3>
        <p class="small muted">材料：{Object.entries(r.ingredients).map(([k, x]) => `${ingredientName(k)}${x}`).join('・') || 'なし'}・{workLabel(r.work)}<SkillNeed w={w} recipe={r} /></p>
        {slots.map((k) => (
          <div class="bill-slot">
            <div class="small"><b>{ingredientName(k)}</b>{k === stuffGroup ? '（材質になる）' : ''}に使ってよい材料</div>
            <div class="pick-chips">
              {ingredientChoices(k).map((it) => (
                <button class={`pick-chip ${allow[k].includes(it) ? 'on' : ''}`} onClick={() => toggle(k, it)}>
                  {ITEM_BY_KEY[it]?.name ?? it}
                  {isStuffGroup(k) && !stuffUnlocked(w, r, it) ? <small> 🔒{RESEARCH_BY_KEY[r.stuffResearch![it]]?.name}</small> : <small> {w.countIngredient(it)}</small>}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div class="seg">
          {(['count', 'until', 'forever'] as BillMode[]).map((m) => (
            <button class={m === mode ? 'on' : ''} onClick={() => setMode(m)}>{m === 'count' ? 'N回' : m === 'until' ? 'N個まで' : '無制限'}</button>
          ))}
        </div>
        <p class="small muted">
          {mode === 'count' ? `${n}回作ったら注文が終わる${bill && bill.done ? `（いま${bill.done}回）` : ''}` : mode === 'until' ? `在庫（材質は問わない）が${n}個になるまで作る。減ったらまた作る` : '材料がある限り作り続ける'}
        </p>
        {mode !== 'forever' && (
          <div class="row-center">
            <button class="step" onClick={() => setN(Math.max(1, n - step))}>−</button>
            <span class="target">{n}</span>
            <button class="step" onClick={() => setN(Math.min(benchMax(bench), n + step))}>＋</button>
          </div>
        )}
        {empty && <p class="small neg">使ってよい材料が1つもない枠があります</p>}
        <div class="btn-row">
          <button class="btn ok" disabled={empty} onClick={save}>{bill ? '保存' : '注文を出す'}</button>
          <button class="btn ghost" onClick={onClose}>やめる</button>
        </div>
      </div>
    </div>
    </Sheet>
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
