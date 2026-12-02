import type { Game, Tool } from '../game';
import { BUILDABLE } from '../data/things';
import { ITEM_BY_KEY } from '../data/items';
import { TEMPLATES } from '../data/templates';
import { CROPS, CROP_BY_KEY } from '../data/crops';

function toolName(t: Tool): string {
  switch (t.kind) {
    case 'build': return BUILDABLE.find((b) => b.key === t.def)?.name ?? '';
    case 'designate': return { cut: '伐採指定', mine: '採掘指定', deconstruct: '撤去指定' }[t.type];
    case 'cancel': return '指定の取り消し';
    case 'zone': return t.zone === 'stockpile' ? '備蓄所ゾーン' : t.zone === 'field' ? `畑（${CROP_BY_KEY[t.crop!].name}）` : 'ゾーン削除';
    case 'template': return TEMPLATES.find((x) => x.key === t.key)?.name ?? '';
  }
}

const same = (a: Tool | null, b: Tool) => JSON.stringify(a) === JSON.stringify(b);

export function BuildTab({ game }: { game: Game }) {
  const tool = game.tool;
  const Btn = ({ t, label, sub }: { t: Tool; label: string; sub?: string }) => (
    <button class={`tool ${same(tool, t) ? 'on' : ''}`} onClick={() => game.setTool(same(tool, t) ? null : t)}>
      {label}
      {sub && <small>{sub}</small>}
    </button>
  );
  return (
    <div class="pad">
      {tool && (
        <div class="tool-banner">
          <div>
            <b>{toolName(tool)}</b>
            <div class="small">
              {tool.kind === 'template' ? 'マップをタップで配置' : 'タップ / 1本指でなぞって配置・2本指で移動'}
            </div>
          </div>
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
      <div class="tools">
        {BUILDABLE.map((b) => (
          <Btn
            t={{ kind: 'build', def: b.key }}
            label={b.name}
            sub={Object.entries(b.cost ?? {}).map(([k, n]) => `${ITEM_BY_KEY[k].name}${n}`).join(' ')}
          />
        ))}
      </div>
      <h3>ゾーン</h3>
      <div class="tools">
        <Btn t={{ kind: 'zone', zone: 'stockpile' }} label="備蓄所" />
        {CROPS.map((c) => <Btn t={{ kind: 'zone', zone: 'field', crop: c.key }} label={`畑：${c.name}`} sub={`約${c.growDays}日`} />)}
        <Btn t={{ kind: 'zone', zone: 'clear' }} label="ゾーン削除" />
      </div>
      <h3>テンプレート</h3>
      <div class="tools">
        {TEMPLATES.map((t) => <Btn t={{ kind: 'template', key: t.key }} label={t.name} />)}
      </div>
    </div>
  );
}
