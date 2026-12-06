import { useState } from 'preact/hooks';
import type { Game } from '../game';
import { RESEARCH, RESEARCH_BY_KEY } from '../data/research';
import { THING_BY_KEY } from '../data/things';
import { RESEARCH_PER_TICK } from '../sim/world';
import { TICKS_PER_HOUR } from '../core/time';

/** ツリーの配置: 列 = 前提の深さ。行は「いちばん深い前提」を親とした木で、子が親のすぐ横に並ぶ */
const NODE_W = 112, NODE_H = 46, COL_GAP = 30, ROW_GAP = 10;
const LAYOUT = (() => {
  const depth: Record<string, number> = {};
  const d = (k: string): number => (depth[k] ??= Math.max(-1, ...RESEARCH_BY_KEY[k].requires.map(d)) + 1);
  RESEARCH.forEach((r) => d(r.key));
  const primary = (k: string) => {
    const ps = RESEARCH_BY_KEY[k].requires;
    return ps.length ? ps.reduce((a, p) => (depth[p] >= depth[a] ? p : a)) : null;
  };
  const row: Record<string, number> = {};
  let next = 0;
  const place = (k: string) => {
    const kids = RESEARCH.filter((r) => primary(r.key) === k).map((r) => r.key);
    kids.forEach(place);
    row[k] = kids.length ? row[kids[0]] : next++;
  };
  RESEARCH.filter((r) => !r.requires.length).forEach((r) => place(r.key));
  const pos: Record<string, { x: number; y: number }> = {};
  for (const r of RESEARCH) pos[r.key] = { x: depth[r.key] * (NODE_W + COL_GAP), y: row[r.key] * (NODE_H + ROW_GAP) };
  const cols = Math.max(...Object.values(depth)) + 1;
  return { pos, primary, w: cols * (NODE_W + COL_GAP) - COL_GAP, h: next * (NODE_H + ROW_GAP) - ROW_GAP };
})();

export function ResearchModal({ game }: { game: Game }) {
  const w = game.world;
  const hasBench = [...w.things.values()].some((t) => THING_BY_KEY[t.def].researchBench && !t.bp);
  const [sel, setSel] = useState<string>(() => w.research.current ?? RESEARCH.find((r) => w.canResearch(r.key))?.key ?? RESEARCH[0].key);
  const state = (k: string) => (w.isResearched(k) ? 'done' : w.research.current === k ? 'cur' : w.canResearch(k) ? 'can' : 'locked');
  const pts = (k: string) => Math.min(RESEARCH_BY_KEY[k].cost, Math.floor(w.research.progress[k] ?? 0));
  const prog = (k: string) => pts(k) / RESEARCH_BY_KEY[k].cost;
  const { pos } = LAYOUT;
  const r = RESEARCH_BY_KEY[sel];
  const st = state(sel);
  return (
    <div class="modal-back" onClick={() => game.openModal(null)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>研究</h2>
          <button class="close static" onClick={() => game.openModal(null)} aria-label="閉じる">✕</button>
        </div>
        <p class="muted small">
          テーマを選ぶと、研究机で「研究」の仕事をする住人が進めます。{!hasBench && '（まだ研究机がありません。建築タブから建てよう）'}
        </p>
        <div class="rtree-wrap">
          <div class="rtree" style={{ width: `${LAYOUT.w}px`, height: `${LAYOUT.h}px` }}>
            <svg width={LAYOUT.w} height={LAYOUT.h}>
              {RESEARCH.flatMap((c) =>
                c.requires.map((p) => {
                  const a = pos[p], b = pos[c.key];
                  const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2, mx = (x1 + x2) / 2;
                  const sub = LAYOUT.primary(c.key) !== p; // 2つ目以降の前提は点線
                  return <path d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`} class={`${w.isResearched(p) ? 'on' : ''} ${sub ? 'sub' : ''}`} />;
                }),
              )}
            </svg>
            {RESEARCH.map((n) => (
              <button
                class={`rnode ${state(n.key)} ${sel === n.key ? 'sel' : ''}`}
                style={{ left: `${pos[n.key].x}px`, top: `${pos[n.key].y}px`, width: `${NODE_W}px`, height: `${NODE_H}px` }}
                onClick={() => setSel(n.key)}
              >
                <b>{n.name}</b>
                <small>{state(n.key) === 'done' ? '✓ 完了' : `${state(n.key) === 'locked' ? '🔒 ' : state(n.key) === 'cur' ? '研究中 ' : ''}${pts(n.key)}/${n.cost}pt`}</small>
                {st !== 'done' && prog(n.key) > 0 && prog(n.key) < 1 && <i style={{ width: `${prog(n.key) * 100}%` }} />}
              </button>
            ))}
          </div>
        </div>
        <div class="rdetail">
          <div class="grow">
            <b>{r.name}</b> {st === 'done' && <span class="pos small">完了</span>}
            <div class="muted small">{r.desc}</div>
            {st === 'locked' && <div class="small neg">必要: {r.requires.map((k) => RESEARCH_BY_KEY[k].name).join('・')}</div>}
            {st !== 'done' && <div class="small muted">研究ポイント {pts(sel)} / {r.cost}（研究机で知識Lv4の住人が1時間に約{Math.round(TICKS_PER_HOUR * RESEARCH_PER_TICK)}pt）</div>}
          </div>
          {(st === 'can' || st === 'cur') && (
            <button
              class={`btn small-btn ${st === 'cur' ? 'danger' : ''}`}
              onClick={() => {
                w.research.current = st === 'cur' ? null : sel;
                game.changed.emit();
              }}
            >
              {st === 'cur' ? 'やめる' : '研究する'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** 研究完了のお知らせ。ここから次の研究を選べる */
export function ResearchDoneModal({ game }: { game: Game }) {
  const r = game.researchDone ? RESEARCH_BY_KEY[game.researchDone] : null;
  const close = () => {
    game.researchDone = null;
    game.openModal(null);
  };
  if (!r) return null;
  const next = () => {
    game.researchDone = null;
    game.openModal('research');
  };
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal research-done" onClick={(e) => e.stopPropagation()}>
        <div class="big">🎓</div>
        <h2>研究「{r.name}」が完了！</h2>
        <p>{r.desc}</p>
        <div class="btns">
          <button class="btn" onClick={next}>次の研究を選ぶ</button>
          <button class="btn ghost" onClick={close}>閉じる</button>
        </div>
      </div>
    </div>
  );
}
