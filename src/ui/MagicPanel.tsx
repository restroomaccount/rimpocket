import type { Game } from '../game';
import type { Colonist } from '../sim/types';
import { JOB_BY_KEY, JOB_SEEDS, jobCss, MAX_JOB_LEVEL, jobXpToNext } from '../data/jobs';
import { MAX_PROF, SPELL_BY_KEY, spellEffectText } from '../data/spells';
import { Bar } from './Bar';
import { TICKS_PER_HOUR } from '../core/time';
import { cannotCast, cannotTakeJob, fmtHours, castSpell, leaveJob, manaRegen, maxMana, nextProfUses, profOf, type MagicState } from '../sim/magic';
import { orderAwaken } from '../sim/colonist';
import { ITEM_BY_KEY } from '../data/items';

const MANA_COLOR = '#7a6ae8';

function ManaBar({ m, tick }: { m: MagicState; tick: number }) {
  const max = maxMana(m);
  return (
    <>
      <div class="bars"><Bar label="マナ" value={max > 0 ? m.mana / max : 0} color={MANA_COLOR} /></div>
      <p class="small muted" style={{ margin: '0 0 4px' }}>
        マナ {Math.floor(m.mana)}/{Math.round(max)} ・ 回復 +{manaRegen(m, tick).toFixed(3).replace(/\.?0+$/, '')}/分
        {(m.focusUntil ?? 0) > tick && <>（集中持続 残り{fmtHours((m.focusUntil! - tick) / TICKS_PER_HOUR)}）</>}
      </p>
    </>
  );
}

/** マップ上の目覚めの種（いちばん近いもの） */
function nearestSeed(game: Game, c: Colonist): { i: number; n: number } | null {
  const w = game.world;
  let best = -1, bd = Infinity, n = 0;
  for (const [i, s] of w.items) {
    if (!JOB_SEEDS[s.def] || cannotTakeJob(c, JOB_SEEDS[s.def])) continue;
    n += s.count;
    if (w.isReserved(`item:${i}`, c.id)) continue;
    const [x, y] = w.xy(i);
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < bd) (bd = d), (best = i);
  }
  return best >= 0 ? { i: best, n } : null;
}

/** 住人パネルの「魔法」欄 */
export function MagicView({ game, c }: { game: Game; c: Colonist }) {
  const w = game.world;
  const m = c.magic;
  const seed = nearestSeed(game, c);
  const busy = c.job?.kind === 'awaken';
  const useSeed = () => {
    if (!seed) return;
    const err = orderAwaken(c, w, seed.i);
    game.pushNotice(err ? `⚠ ${err}` : `🌱 ${c.name}が${ITEM_BY_KEY[w.items.get(seed.i)!.def].name}を使いに行く`);
    game.changed.emit();
  };
  const seedBtn = seed && !c.downed && (
    <button class="btn small-btn" disabled={busy} onClick={useSeed}>{busy ? '🌱 目覚めの種を使っている…' : `🌱 目覚めの種を使う（${seed.n}個）`}</button>
  );
  if (!m) {
    return (
      <>
        <h3>魔法 <span class="muted small">ジョブなし</span></h3>
        {seedBtn ? <div class="btn-row">{seedBtn}</div> : <p class="small muted">目覚めの種（研究「魔力の目覚め」）を使うとジョブに就き、魔法を覚えます</p>}
      </>
    );
  }
  const spells = Object.keys(m.spells).filter((k) => SPELL_BY_KEY[k]);
  return (
    <>
      <h3>魔法</h3>
      <ManaBar m={m} tick={w.tick} />
      {m.jobs.map((j) => {
        const st = m.levels[j];
        const pct = st.level >= MAX_JOB_LEVEL ? 100 : Math.floor((st.xp / jobXpToNext(st.level)) * 100);
        return (
          <div class="small" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span><span class="jobmark" style={{ background: jobCss(j) }}>{JOB_BY_KEY[j].mark}</span> ジョブ「<b>{JOB_BY_KEY[j].name}</b>」 Lv{st.level}</span>
            <span class="muted">（次のLvまで {pct}%）</span>
            <button
              class="btn small-btn ghost"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                if (!confirm(`${c.name}のジョブ「${JOB_BY_KEY[j].name}」を外しますか？\nレベルと覚えた魔法は残りますが、もう一度就くには目覚めの種が必要です`)) return;
                leaveJob(c, j);
                w.version++;
                game.changed.emit();
              }}
            >外す</button>
          </div>
        );
      })}
      {!m.jobs.length && <p class="small muted">ジョブなし（マナは回復しません）</p>}
      {seedBtn && <div class="btn-row">{seedBtn}</div>}
      {spells.map((k) => (
        <div class="spell" style={{ borderTop: '1px solid #0001', padding: '4px 0' }}>
          <div class="small" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span>{SPELL_BY_KEY[k].icon} <b>{SPELL_BY_KEY[k].name}</b></span>
            <ProfLabel m={m} k={k} />
            <SpellControls game={game} c={c} k={k} />
          </div>
          <div class="small muted">{spellEffectText(k, profOf(m, k))}</div>
        </div>
      ))}
    </>
  );
}

/** 熟練度の表示 */
export function ProfLabel({ m, k }: { m: MagicState; k: string }) {
  const p = profOf(m, k);
  return <span class="muted">熟練度{p}{p < MAX_PROF ? `（${m.spells[k].uses}/${nextProfUses(m, k)}回）` : '（最大）'}</span>;
}

/** 魔法の操作（自動のチェック・使う/オンオフのボタン） */
export function SpellControls({ game, c, k }: { game: Game; c: Colonist; k: string }) {
  const w = game.world;
  const m = c.magic!;
  const d = SPELL_BY_KEY[k];
  const s = m.spells[k];
  const why = cannotCast(c, w, k);
  return (
    <span style={{ marginLeft: 'auto', display: 'flex', gap: '4px', alignItems: 'center' }}>
      {d.autoAllowed && (
        <label class="small" style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <input type="checkbox" checked={s.auto} onChange={(ev) => ((s.auto = (ev.target as HTMLInputElement).checked), game.changed.emit())} />自動
        </label>
      )}
      {d.kind === 'toggle' ? (
        <button class={`btn small-btn ${s.on ? 'on' : ''}`} disabled={c.downed} onClick={() => (castSpell(c, w, k), game.changed.emit())}>{s.on ? 'オン' : 'オフ'}</button>
      ) : (
        <button class="btn small-btn" disabled={!!why || c.downed} onClick={() => (castSpell(c, w, k), game.changed.emit())}>
          {why ? why : `使う（マナ${d.cost}）`}
        </button>
      )}
    </span>
  );
}

/** ジョブのマーク（装飾付きの1文字） */
export function JobMarks({ m }: { m?: MagicState }) {
  if (!m?.jobs.length) return null;
  return (
    <>
      {m.jobs.map((j) => (
        <span class="jobmark" style={{ background: jobCss(j) }} title={`${JOB_BY_KEY[j].name} Lv${m.levels[j]?.level ?? 1}`}>{JOB_BY_KEY[j].mark}</span>
      ))}
    </>
  );
}

export { ManaBar };

/** 襲撃者・訪問者のジョブ（表示だけ） */
export function MagicSummary({ m }: { m?: MagicState }) {
  if (!m || !m.jobs.length) return null;
  const spells = Object.keys(m.spells).filter((k) => SPELL_BY_KEY[k]);
  return (
    <p class="small" style={{ color: MANA_COLOR }}>
      ✨ ジョブ {m.jobs.map((j) => `「${JOB_BY_KEY[j].name}」Lv${m.levels[j]?.level ?? 1}`).join('・')}
      {' '}・ マナ {Math.floor(m.mana)}/{Math.round(maxMana(m))}
      {spells.length > 0 && <> ・ 魔法 {spells.map((k) => `${SPELL_BY_KEY[k].name}${m.spells[k].on ? '（オン）' : ''}`).join('・')}</>}
    </p>
  );
}
