import { useRef, useState } from 'preact/hooks';
import type { Game } from '../game';
import { SCHEDULE_KINDS, type ScheduleKind } from '../data/work';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import type { Colonist } from '../sim/types';

const COLOR = Object.fromEntries(SCHEDULE_KINDS.map((k) => [k.key, k.color])) as Record<ScheduleKind, string>;

/**
 * 生活リズムの表: 上で塗る予定（自由・仕事・睡眠・娯楽）を選び、マスをタップ／なぞって塗る。
 * 住人ごとに 0時〜23時 の24マス。⧉ で写して、ほかの住人の「貼る」で同じにできる
 */
export function ScheduleGrid({ game }: { game: Game }) {
  const w = game.world;
  const [brush, setBrush] = useState<ScheduleKind>('work');
  const [copied, setCopied] = useState<ScheduleKind[] | null>(null);
  const painting = useRef(false);
  const hour = Math.floor((w.tick % TICKS_PER_DAY) / TICKS_PER_HOUR);

  const paint = (c: Colonist, h: number) => {
    if (c.schedule[h] === brush) return;
    c.schedule[h] = brush;
    game.changed.emit();
  };
  /** 指の下のマスを塗る（なぞって連続で塗れるように） */
  const paintAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const cid = Number(el?.dataset.cid), h = Number(el?.dataset.h);
    const c = w.colonists.find((k) => k.id === cid);
    if (c && h >= 0) paint(c, h);
  };

  return (
    <div class="sched">
      <div class="seg sched-brush">
        {SCHEDULE_KINDS.map((k) => (
          <button class={brush === k.key ? 'on' : ''} onClick={() => setBrush(k.key)}>
            <span class="sched-dot" style={{ background: k.color }} />
            {k.name}
          </button>
        ))}
      </div>
      <div
        class="sched-grid"
        onPointerDown={(e) => {
          painting.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          paintAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => painting.current && paintAt(e.clientX, e.clientY)}
        onPointerUp={() => (painting.current = false)}
        onPointerCancel={() => (painting.current = false)}
      >
        <div class="sched-row sched-head">
          <span class="sched-name" />
          <div class="sched-cells">
            {Array.from({ length: 24 }, (_, h) => (
              <span class={`sched-h ${h === hour ? 'now' : ''}`}>{h % 3 === 0 ? h : ''}</span>
            ))}
          </div>
          <span class="sched-act" />
        </div>
        {w.colonists.map((c) => (
          <div class="sched-row">
            <span class="sched-name">{c.name}</span>
            <div class="sched-cells">
              {c.schedule.map((k, h) => (
                <span class={`sched-cell ${h === hour ? 'now' : ''}`} data-cid={c.id} data-h={h} style={{ background: COLOR[k] }} />
              ))}
            </div>
            <span class="sched-act">
              {copied && copied.join() !== c.schedule.join() ? (
                <button
                  class="mini-btn"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => ((c.schedule = [...copied]), game.changed.emit())}
                >
                  貼る
                </button>
              ) : (
                <button class="mini-btn ghost" onPointerDown={(e) => e.stopPropagation()} onClick={() => setCopied([...c.schedule])} aria-label="写す">
                  ⧉
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      <p class="muted small">
        その時間はその行動を優先します。睡眠: 休み足りなければ寝る／仕事: 遊ばず働く（眠気・空腹が限界なら別）／娯楽: 遊ぶ／自由: 欲求しだい。⧉で写して「貼る」で同じ予定に。
      </p>
    </div>
  );
}

export function ScheduleModal({ game }: { game: Game }) {
  return (
    <div class="modal-back" onClick={() => game.openModal(null)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>生活リズム</h2>
          <button class="close static" onClick={() => game.openModal(null)} aria-label="閉じる">✕</button>
        </div>
        <ScheduleGrid game={game} />
      </div>
    </div>
  );
}
