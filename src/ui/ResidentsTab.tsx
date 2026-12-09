import { JobMarks, ManaBar, ProfLabel, SpellControls } from './MagicPanel';
import { JOB_BY_KEY } from '../data/jobs';
import { SPELL_BY_KEY } from '../data/spells';
import type { Game } from '../game';
import { SPECIES_BY_KEY } from '../data/species';
import { WORK_TYPES } from '../data/work';
import { activityLabel, HOSTILE_RESPONSES } from '../sim/colonist';
import { HostileButtons } from './HostileButtons';
import { moodColor } from './Bar';
import { ITEM_BY_KEY } from '../data/items';
import { ANIMAL_BY_KEY, HUNGRY, TRAINS, TRAIN_KEYS } from '../data/animals';
import { animalStatus } from './animalStatus';
import { masterOf, trainLv } from '../sim/animals';
import { CatLayout, useCat } from './CatLayout';
import { ScheduleGrid } from './ScheduleModal';

/** 住人タブ: 住人 / 仕事の優先度 / 生活リズム / 家畜 */
export function ResidentsTab({ game }: { game: Game }) {
  const [cat, pick] = useCat(game, 'residents', 'colonists');
  const cats = [
    { key: 'colonists', name: '住人' },
    { key: 'work', name: '仕事' },
    { key: 'schedule', name: '生活リズム' },
    { key: 'magic', name: '魔法' },
    { key: 'hostile', name: '敵への対応' },
    { key: 'animals', name: '家畜' },
  ];
  return (
    <CatLayout cats={cats} active={cat} onPick={pick}>
      {cat === 'colonists' && <Colonists game={game} />}
      {cat === 'work' && <WorkSummary game={game} />}
      {cat === 'schedule' && <ScheduleGrid game={game} />}
      {cat === 'magic' && <MagicList game={game} />}
      {cat === 'hostile' && <HostileList game={game} />}
      {cat === 'animals' && <Animals game={game} />}
    </CatLayout>
  );
}

function Colonists({ game }: { game: Game }) {
  const w = game.world;
  return (
    <>
      <h3>住人 {w.colonists.length}人</h3>
      <ul class="people">
        {w.colonists.map((c) => (
          <li
            onClick={() => {
              game.focus.emit({ x: c.x, y: c.y });
              game.select({ kind: 'colonist', id: c.id });
            }}
          >
            <span class="dot" style={{ background: moodColor(c.needs.mood) }} />
            <b>{c.name}</b>
            <JobMarks m={c.magic} />
            <span class="muted small">{SPECIES_BY_KEY[c.species]?.name}</span>
            <span class="grow" />
            <span class="small">{c.emote ? `${c.emote.text} ` : ''}{activityLabel(c, w)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** 敵を見つけたときの対応（命令モード以外）。住人ごと・全員まとめて */
function HostileList({ game }: { game: Game }) {
  const w = game.world;
  return (
    <>
      <p class="muted small">命令モード以外で敵を見つけたときの動き。{HOSTILE_RESPONSES.map((r) => `${r.name}: ${r.desc}`).join('／')}</p>
      <ul class="people">
        <li>
          <b>全員</b>
          <span class="grow" />
          <HostileButtons game={game} cs={w.colonists} />
        </li>
        {w.colonists.map((c) => (
          <li>
            <b>{c.name}</b>
            <span class="grow" />
            <HostileButtons game={game} cs={[c]} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** 仕事の優先度: 表は広いのでポップアップで開く。ここでは住人ごとの最優先の仕事だけ */
function WorkSummary({ game }: { game: Game }) {
  const w = game.world;
  return (
    <>
      <div class="btn-row">
        <button class="btn" onClick={() => game.openModal('priorities')}>仕事の優先度を開く</button>
      </div>
      <p class="muted small">住人ごとのいちばん優先する仕事</p>
      <ul class="people">
        {w.colonists.map((c) => {
          const ps = WORK_TYPES.map((wt) => c.priorities[wt.key]).filter((p) => p > 0);
          const top = ps.length ? Math.min(...ps) : 0;
          const names = WORK_TYPES.filter((wt) => top && c.priorities[wt.key] === top).map((wt) => wt.name);
          return (
            <li onClick={() => game.openModal('priorities')}>
              <b>{c.name}</b>
              <span class="grow" />
              <span class="small">{names.length === WORK_TYPES.length ? 'すべて同じ' : names.join('・') || 'なし'}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Animals({ game }: { game: Game }) {
  const w = game.world;
  const tame = w.animals.filter((a) => a.tame && !a.gone && !a.summon);
  return (
    <>
      <h3>家畜 {tame.length}頭</h3>
      {tame.length === 0 && <p class="muted small">まだいません。野生の動物は 管理→野生動物 から手なずけ指定できます。</p>}
      <ul class="people livestock">
        {tame.map((a) => {
          const d = ANIMAL_BY_KEY[a.def];
          return (
            <li
              onClick={() => {
                game.focus.emit({ x: a.x, y: a.y });
                game.select({ kind: 'animal', id: a.id });
              }}
            >
              <div class="ls-row">
                <span class="dot" style={{ background: a.food < HUNGRY ? '#d0644a' : a.food < 0.6 ? '#e0b240' : '#5bb36a' }} />
                <b class="nowrap">{a.name}</b>
                <span class="muted small">
                  {d.name}
                  {masterOf(w, a) ? ` 👤${masterOf(w, a)!.name}` : ''}
                </span>
                <span class="grow" />
                <span class="small">{animalStatus(w, a)}</span>
                {d.produce && (
                  <span class="mini-bar" title={ITEM_BY_KEY[d.produce.item].name}>
                    <span style={{ width: `${a.produce * 100}%` }} />
                  </span>
                )}
              </div>
              <div class="ls-train">
                {TRAIN_KEYS.map((k) => {
                  const on = !!a.trainOn?.[k];
                  const lv = trainLv(a, k);
                  return (
                    <button
                      class={`train-chip ${on ? 'on' : ''} ${k === 'obedience' && lv <= 1 ? 'warn' : ''}`}
                      title={TRAINS[k].desc}
                      onClick={(e) => {
                        e.stopPropagation();
                        (a.trainOn ??= { obedience: true, combat: false, clean: false, growth: false })[k] = !on;
                        w.version++;
                        game.changed.emit();
                      }}
                    >
                      {TRAINS[k].icon}
                      {TRAINS[k].name} <b>{lv}</b>
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      {tame.length > 0 && <p class="muted small">調教の項目をタップでオン（色つき）/オフ。数字は今の段階（0〜5）。1回ごとに餌を使います</p>}
    </>
  );
}

/** 魔法: ジョブを持つ住人のマナ・ジョブ・魔法をまとめて見て操作する */
function MagicList({ game }: { game: Game }) {
  const w = game.world;
  const mages = w.colonists.filter((c) => c.magic && (c.magic.jobs.length || Object.keys(c.magic.spells).length));
  const others = w.colonists.filter((c) => !mages.includes(c));
  return (
    <>
      <h3>魔法 {mages.length}人</h3>
      {!mages.length && <p class="small muted">まだ魔法を使える住人がいません。研究「魔力の目覚め」で目覚めの種を作り、住人パネルの魔法の欄から使いましょう</p>}
      {mages.map((c) => {
        const m = c.magic!;
        const spells = Object.keys(m.spells).filter((k) => SPELL_BY_KEY[k]);
        return (
          <div class="magic-row">
            <div class="small" style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }} onClick={() => (game.focus.emit({ x: c.x, y: c.y }), game.select({ kind: 'colonist', id: c.id }))}>
              <b>{c.name}</b>
              <JobMarks m={m} />
              <span class="muted">{m.jobs.map((j) => `${JOB_BY_KEY[j].name}Lv${m.levels[j]?.level ?? 1}`).join('・') || 'ジョブなし'}</span>
            </div>
            <ManaBar m={m} tick={w.tick} />
            <div class="spells">
              {spells.map((k) => (
                <div class="small" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span>{SPELL_BY_KEY[k].icon}{SPELL_BY_KEY[k].name}</span>
                  <ProfLabel m={m} k={k} />
                  <SpellControls game={game} c={c} k={k} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {others.length > 0 && <p class="small muted">ジョブなし: {others.map((c) => c.name).join('・')}</p>}
    </>
  );
}
