import type { Game, Tool } from '../game';
import { BUILDABLE, BUILD_CATS, DIR_NAME, THING_BY_KEY, buildCat, footprint } from '../data/things';
import { buildIcon, miscIcon } from '../view/art/icons';
import { ITEM_BY_KEY } from '../data/items';
import { TEMPLATES } from '../data/templates';
import { ZONE_KIND_NAME } from '../sim/zones';
import { RESEARCH_BY_KEY } from '../data/research';

function toolName(t: Tool): string {
  switch (t.kind) {
    case 'build': return BUILDABLE.find((b) => b.key === t.def)?.name ?? '';
    case 'designate': return { cut: '伐採指定', mine: '採掘指定', deconstruct: '撤去指定' }[t.type];
    case 'cancel': return '指定の取り消し';
    case 'zone': return t.zone === 'clear' ? 'ゾーン削除' : ZONE_KIND_NAME[t.zone];
    case 'template': return TEMPLATES.find((x) => x.key === t.key)?.name ?? '';
  }
}

/** 向きボタンの表示（大きい物は縦横、それ以外は向き） */
function rotLabel(def: string, rot: number): string {
  if (THING_BY_KEY[def].size) {
    const [w, h] = footprint(def, rot);
    return `横${w}×縦${h}`;
  }
  return `向き：${DIR_NAME[rot]}`;
}

const same = (a: Tool | null, b: Tool) =>
  a?.kind === 'build' && b.kind === 'build' ? a.def === b.def : JSON.stringify(a) === JSON.stringify(b);

type Card = { t: Tool; label: string; icon: string; sub?: string; lock?: string };
const costText = (cost?: Record<string, number>) => Object.entries(cost ?? {}).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' ');

/** カテゴリ（名前だけ）→ そのカテゴリの設置物（アイコン・名前・素材のカード） */
const CATEGORIES: { key: string; name: string; cards: () => Card[] }[] = [
  {
    key: 'orders', name: '指定',
    cards: () => [
      { t: { kind: 'designate', type: 'cut' }, label: '伐採', icon: miscIcon('cut'), sub: '木や作物を切る' },
      { t: { kind: 'designate', type: 'mine' }, label: '採掘', icon: miscIcon('mine'), sub: '岩山を掘る' },
      { t: { kind: 'designate', type: 'deconstruct' }, label: '撤去', icon: miscIcon('deconstruct'), sub: '材料が半分戻る' },
      { t: { kind: 'cancel' }, label: '取消', icon: miscIcon('cancel'), sub: '指定・建設予定' },
    ],
  },
  ...BUILD_CATS.map((c) => ({
    key: c.key, name: c.name,
    cards: () => BUILDABLE.filter((b) => buildCat(b) === c.key).map((b): Card => ({
      t: { kind: 'build', def: b.key }, label: b.name, icon: buildIcon(b.key), sub: costText(b.cost), lock: b.research,
    })),
  })),
  {
    key: 'zones', name: 'ゾーン',
    cards: () => [
      { t: { kind: 'zone', zone: 'stockpile' }, label: '備蓄所', icon: miscIcon('stockpile'), sub: '物を集める' },
      { t: { kind: 'zone', zone: 'farm' }, label: '農業ゾーン', icon: miscIcon('farm'), sub: '作物を育てる' },
      { t: { kind: 'zone', zone: 'pasture' }, label: '放牧地', icon: miscIcon('pasture'), sub: '家畜が過ごす', lock: 'husbandry' },
      { t: { kind: 'zone', zone: 'clear' }, label: 'ゾーン削除', icon: miscIcon('clear') },
    ],
  },
  {
    key: 'templates', name: 'テンプレート',
    cards: () => TEMPLATES.map((t): Card => ({
      t: { kind: 'template', key: t.key }, label: t.name, icon: miscIcon(t.key === 'storage' ? 'stockpile' : 'bed'),
      sub: `${t.rows[0].length}×${t.rows.length}`,
    })),
  },
];

export function BuildTab({ game }: { game: Game }) {
  const tool = game.tool;
  const w = game.world;
  const cat = CATEGORIES.find((c) => c.key === game.buildCategory);
  const pick = (key: string) => {
    game.buildCategory = key;
    game.changed.emit();
  };
  return (
    <div class="build">
      {tool && (
        <div class="tool-banner">
          <div>
            <b>{toolName(tool)}</b>
            <div class="small">
              {tool.kind === 'build' && game.pending
                ? (game.pendingProblem() ? `⚠ ${game.pendingProblem()}` : 'もう一度タップか「置く」で確定（別の所をタップで移動）')
                : tool.kind === 'template'
                  ? 'マップをタップで配置'
                  : tool.kind === 'build' && THING_BY_KEY[tool.def].size
                    ? 'タップで置く場所を確認（タップしたマスが左上）'
                    : tool.kind === 'build'
                      ? 'タップで置く場所を確認 / 1本指でなぞって連続配置'
                      : 'タップ / 1本指でなぞって指定・2本指で移動'}
            </div>
          </div>
          {tool.kind === 'build' && THING_BY_KEY[tool.def].rotatable && (
            <button class="btn small-btn ghost" onClick={() => game.setTool({ ...tool, rot: ((tool.rot ?? 0) + 1) % 4 })}>
              ↻ {rotLabel(tool.def, tool.rot ?? 0)}
            </button>
          )}
          {tool.kind === 'build' && game.pending && (
            <button class="btn small-btn ok" disabled={!!game.pendingProblem()} onClick={() => game.confirmPending()}>
              置く
            </button>
          )}
          <button class="btn small-btn" onClick={() => game.setTool(null)}>終了</button>
        </div>
      )}
      <div class="build-main">
        <nav class="bcats">
          {CATEGORIES.map((c) => (
            <button class={c.key === cat?.key ? 'on' : ''} onClick={() => pick(c.key)}>{c.name}</button>
          ))}
        </nav>
        <div class="bitems" key={cat?.key ?? 'none'}>
          {!cat && <p class="muted small">左のカテゴリを選ぶと、置けるものが表示されます</p>}
          {cat && (
            <div class="bcards">
              {cat.cards().map((c) => {
                const locked = !!c.lock && !w.isResearched(c.lock);
                const on = same(tool, c.t);
                return (
                  <button class={`bcard ${on ? 'on' : ''} ${locked ? 'locked' : ''}`} disabled={locked} onClick={() => game.setTool(on ? null : c.t)}>
                    <img src={c.icon} alt="" />
                    <span class="bname">{c.label}</span>
                    <small>{locked ? `🔒${RESEARCH_BY_KEY[c.lock!].name}` : c.sub ?? ''}</small>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
