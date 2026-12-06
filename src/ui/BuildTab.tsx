import { NIGHT_LIGHT_SHARE } from '../sim/world';
import { workLabel } from '../data/work';
import type { Game, Tool } from '../game';
import { BUILDABLE, BUILD_CATS, DIR_NAME, THING_BY_KEY, buildCat, footprint, fuelsOf, type ThingDef } from '../data/things';

/** 置く前の燃料の見込み（明かりは屋外なら夜だけ） */
function fuelText(d: ThingDef): string {
  const m = d.magic!;
  if (m.effect === 'light') return `約${Math.round(m.perDay * NIGHT_LIGHT_SHARE * 10) / 10}個（屋外・夜だけ）〜${m.perDay}個（部屋の中）`;
  if (m.effect === 'climate') return `${m.perDay}個（部屋の中で動く）`;
  return `${m.perDay}個${m.effect === 'guard' ? '＋1発ごとに0.12個' : ''}`;
}
import { buildIcon, itemIcon, miscIcon } from '../view/art/icons';
import type { World } from '../sim/world';
import { CatLayout, useCat } from './CatLayout';
import { ITEMS, ITEM_BY_KEY, unpackDef } from '../data/items';
import { TEMPLATES } from '../data/templates';
import { ZONE_KIND_NAME } from '../sim/zones';
import { RESEARCH_BY_KEY } from '../data/research';

function toolName(t: Tool): string {
  switch (t.kind) {
    case 'build': return `${THING_BY_KEY[t.def]?.name ?? ''}${t.moveId ? 'の再設置' : t.pack ? 'を設置' : ''}`;
    case 'designate': return { cut: '伐採指定', mine: '採掘指定', deconstruct: '解体指定', uninstall: '撤去指定' }[t.type];
    case 'cancel': return '指定の取り消し';
    case 'zone': return t.zone === 'clear' ? 'ゾーン削除' : `${ZONE_KIND_NAME[t.zone]}${t.extend ? 'の拡張' : ''}`;
    case 'template': return TEMPLATES.find((x) => x.key === t.key)?.name ?? '';
    case 'home': return t.on ? 'コロニーゾーンの拡張' : 'コロニーゾーンの縮小';
  }
}

/** 向きボタンの表示（大きい物は縦横、それ以外は向き） */
function rotLabel(def: string, rot: number): string {
  if (def === 'bed') return `枕：${DIR_NAME[(rot + 2) % 4]}`;
  if (THING_BY_KEY[def].size) {
    const [w, h] = footprint(def, rot);
    return `横${w}×縦${h}`;
  }
  return `向き：${DIR_NAME[rot]}`;
}

const same = (a: Tool | null, b: Tool) =>
  a?.kind === 'build' && b.kind === 'build' ? a.def === b.def && !!a.pack === !!b.pack && !a.moveId : JSON.stringify(a) === JSON.stringify(b);

type Card = { t: Tool; label: string; icon: string; sub?: string; lock?: string };
const costText = (cost?: Record<string, number>) => Object.entries(cost ?? {}).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' ');

/** カテゴリ（名前だけ）→ そのカテゴリの設置物（アイコン・名前・素材のカード） */
const CATEGORIES: { key: string; name: string; cards: (w: World) => Card[] }[] = [
  {
    key: 'orders', name: '指定',
    cards: () => [
      { t: { kind: 'designate', type: 'cut' }, label: '伐採', icon: miscIcon('cut'), sub: '木や作物を切る' },
      { t: { kind: 'designate', type: 'mine' }, label: '採掘', icon: miscIcon('mine'), sub: '岩山を掘る' },
      { t: { kind: 'designate', type: 'uninstall' }, label: '撤去', icon: miscIcon('uninstall'), sub: '家具を梱包する' },
      { t: { kind: 'designate', type: 'deconstruct' }, label: '解体', icon: miscIcon('deconstruct'), sub: '材料が半分戻る' },
      { t: { kind: 'cancel' }, label: '取消', icon: miscIcon('cancel'), sub: '指定・建設予定' },
    ],
  },
  ...BUILD_CATS.map((c) => ({
    key: c.key, name: c.name,
    cards: () => BUILDABLE.filter((b) => buildCat(b) === c.key).map((b): Card => ({
      t: { kind: 'build', def: b.key }, label: b.name, icon: buildIcon(b.key), sub: costText(b.cost) || '材料なし', lock: b.research,
    })),
  })),
  {
    key: 'packs', name: '梱包家具',
    cards: (w) => ITEMS.filter((it) => unpackDef(it.key) && w.packsAvailable(unpackDef(it.key)!) > 0).map((it): Card => {
      const def = unpackDef(it.key)!;
      return { t: { kind: 'build', def, pack: true }, label: THING_BY_KEY[def].name, icon: itemIcon(it.key), sub: `${w.packsAvailable(def)}個` };
    }),
  },
  {
    key: 'zones', name: 'ゾーン',
    cards: () => [
      { t: { kind: 'zone', zone: 'stockpile' }, label: '備蓄所', icon: miscIcon('stockpile'), sub: '物を集める' },
      { t: { kind: 'zone', zone: 'farm' }, label: '農業ゾーン', icon: miscIcon('farm'), sub: '作物を育てる' },
      { t: { kind: 'zone', zone: 'pasture' }, label: '放牧地', icon: miscIcon('pasture'), sub: '家畜が過ごす', lock: 'husbandry' },
      { t: { kind: 'zone', zone: 'clear' }, label: 'ゾーン削除', icon: miscIcon('clear') },
      { t: { kind: 'home', on: true }, label: 'コロニーゾーン', icon: miscIcon('home'), sub: '掃除・修理の範囲' },
      { t: { kind: 'home', on: false }, label: 'コロニーゾーン縮小', icon: miscIcon('homeClear'), sub: '範囲から外す' },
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
  const [catKey, pick] = useCat(game, 'build', null);
  const cat = CATEGORIES.find((c) => c.key === catKey);
  return (
    <CatLayout cats={CATEGORIES} active={cat?.key ?? null} onPick={pick} top={<ToolBanner game={game} />}>
      {!cat && <p class="muted small">左のカテゴリを選ぶと、置けるものが表示されます</p>}
      {cat && (
        <div class="bcards">
          {cat.cards(w).map((c) => {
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
    </CatLayout>
  );
}

/** 道具を選んでいるときの帯（何を置くか・向き・確定・終了） */
export function ToolBanner({ game }: { game: Game }) {
  const tool = game.tool;
  return (
    <>
      {tool && (
        <div class="tool-banner">
          <div>
            <b>{toolName(tool)}</b>
            {tool.kind === 'build' && !tool.pack && !tool.moveId && <span class="small"> {workLabel(THING_BY_KEY[tool.def].work ?? 1)}</span>}
            {tool.kind === 'build' && THING_BY_KEY[tool.def].magic && (
              <span class="small"> ・ 燃料：{fuelsOf(THING_BY_KEY[tool.def]).map((k) => ITEM_BY_KEY[k].name).join('か')} 1日{fuelText(THING_BY_KEY[tool.def])}</span>
            )}
            <div class="small">
              {tool.kind === 'build' && game.pending
                ? (game.pendingProblem() ? `⚠ ${game.pendingProblem()}` : 'もう一度タップか「置く」で確定（別の所をタップで移動）')
                : tool.kind === 'template'
                  ? 'マップをタップで配置'
                : tool.kind === 'home'
                  ? `なぞって${tool.on ? '広げる' : '外す'}（中は掃除・修理する。建築やゾーンを置くと自動で広がる）`
                  : tool.kind === 'build' && tool.pack
                    ? 'タップで置く場所を確認（住人がしまってある家具を運んで据え付けます）'
                  : tool.kind === 'build' && tool.moveId
                    ? 'タップで行き先を確認（住人が取り外して運びます）'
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
          {tool.kind === 'home' && (
            <button
              class={`btn small-btn ${game.world.autoHome ? 'ok' : 'ghost'}`}
              onClick={() => ((game.world.autoHome = !game.world.autoHome), game.changed.emit())}
            >
              自動拡張 {game.world.autoHome ? 'ON' : 'OFF'}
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
    </>
  );
}
