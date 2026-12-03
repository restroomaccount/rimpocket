import type { Game, Tool } from '../game';
import { BUILDABLE, DIR_NAME, THING_BY_KEY, footprint } from '../data/things';
import { ITEM_BY_KEY } from '../data/items';
import { TEMPLATES } from '../data/templates';
import { CROPS, CROP_BY_KEY } from '../data/crops';
import { RESEARCH_BY_KEY } from '../data/research';

function toolName(t: Tool): string {
  switch (t.kind) {
    case 'build': return BUILDABLE.find((b) => b.key === t.def)?.name ?? '';
    case 'designate': return { cut: '伐採指定', mine: '採掘指定', deconstruct: '撤去指定' }[t.type];
    case 'cancel': return '指定の取り消し';
    case 'zone': return t.zone === 'stockpile' ? '備蓄所ゾーン' : t.zone === 'field' ? `畑（${CROP_BY_KEY[t.crop!].name}）` : t.zone === 'pasture' ? '放牧地' : 'ゾーン削除';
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

export function BuildTab({ game }: { game: Game }) {
  const tool = game.tool;
  const w = game.world;
  const Btn = ({ t, label, sub, lock }: { t: Tool; label: string; sub?: string; lock?: string }) => {
    const locked = !!lock && !w.isResearched(lock);
    return (
      <button
        class={`tool ${same(tool, t) ? 'on' : ''} ${locked ? 'locked' : ''}`}
        disabled={locked}
        onClick={() => game.setTool(same(tool, t) ? null : t)}
      >
        {label}
        <small>{locked ? `🔒${RESEARCH_BY_KEY[lock!].name}` : sub}</small>
      </button>
    );
  };
  const group = (keys: string[], joy = false) =>
    BUILDABLE.filter((b) => keys.includes(b.category) && !b.magic && !!b.joy === joy).map((b) => (
      <Btn
        t={{ kind: 'build', def: b.key }}
        label={b.name}
        lock={b.research}
        sub={Object.entries(b.cost ?? {}).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' ')}
      />
    ));
  return (
    <div class="pad">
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
      <h3>指定</h3>
      <div class="tools">
        <Btn t={{ kind: 'designate', type: 'cut' }} label="伐採" />
        <Btn t={{ kind: 'designate', type: 'mine' }} label="採掘" />
        <Btn t={{ kind: 'designate', type: 'deconstruct' }} label="撤去" />
        <Btn t={{ kind: 'cancel' }} label="取消" />
      </div>
      <h3>建築</h3>
      <div class="tools">{group(['structure', 'floor'])}</div>
      <h3>家具・作業台</h3>
      <div class="tools">{group(['furniture'])}</div>
      <h3>娯楽</h3>
      <div class="tools">{group(['furniture'], true)}</div>
      <h3>防衛</h3>
      <div class="tools">{group(['defense'])}</div>
      <h3>魔法設備（魔石で動く）</h3>
      <div class="tools">
        {BUILDABLE.filter((b) => b.magic).map((b) => (
          <Btn
            t={{ kind: 'build', def: b.key }}
            label={b.name}
            lock={b.research}
            sub={Object.entries(b.cost ?? {}).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' ')}
          />
        ))}
      </div>
      <h3>ゾーン</h3>
      <div class="tools">
        <Btn t={{ kind: 'zone', zone: 'stockpile' }} label="備蓄所" />
        {CROPS.map((c) => <Btn t={{ kind: 'zone', zone: 'field', crop: c.key }} label={`畑：${c.name}`} sub={`約${c.growDays}日`} />)}
        <Btn t={{ kind: 'zone', zone: 'pasture' }} label="放牧地" lock="husbandry" sub="家畜がここで過ごす" />
        <Btn t={{ kind: 'zone', zone: 'clear' }} label="ゾーン削除" />
      </div>
      <h3>テンプレート</h3>
      <div class="tools">
        {TEMPLATES.map((t) => <Btn t={{ kind: 'template', key: t.key }} label={t.name} />)}
      </div>
    </div>
  );
}
