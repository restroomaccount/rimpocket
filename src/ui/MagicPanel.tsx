import type { Game } from '../game';
import { TAIL_MAX } from '../data/jobs';
import type { Colonist } from '../sim/types';
import { JOB_BY_KEY, OBLIVION, SCROLLS, isRaceJob, jobCss, magicItemIcon, MAX_JOB_LEVEL, jobXpToNext } from '../data/jobs';
import { MAX_PROF, ORDER_SPELLS, SPELL_BY_KEY, spellEffectText } from '../data/spells';
import { Bar } from './Bar';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { beginCast, hasPerk, tailsOf, callingIn, cannotCast, cannotUseMagicItem, spellCost, fmtHours, isMagicItem, jobOfItem, manaRegen, maxMana, nextProfUses, profOf, type MagicState } from '../sim/magic';
import { orderAwaken } from '../sim/colonist';
import { ITEM_BY_KEY } from '../data/items';

const MANA_COLOR = '#7a6ae8';

/** 自分にかけた状態効果（爆裂魔導士の囁き・詠唱・祈り・疲れ、魔剣士のエンハンス）の残り */
const BUFF_LABEL: Record<string, string> = { whisper: '🗣囁き', chant: '📿詠唱', shield: '🛡シールド', exhaust: '😵疲れ', enhance: '⚡エンハンス', autorepair: '🔧オートリペア', indomitable: '🦁不屈の構え', rally: '🦁奮起', catpaw: '🐾猫の手', onibi: '🌀鬼火の輪', think: '💭思考加速', mochizuki: '🌕望月', sprint: '💨疾走', howl: '🗯遠吠え', packhunt: '🐾群れ狩り', wolfform: '🐺狼化', allhands: '📣総出', nest: '🪺巣作り', thousand: '🐭千の手', overlord: '👑魔王の威光' };
function BuffLine({ c, tick }: { c: Colonist; tick: number }) {
  const list = (c.buffs ?? []).filter((b) => BUFF_LABEL[b.key] && b.until > tick);
  if (!list.length) return null;
  return (
    <p class="small muted" style={{ margin: '0 0 4px' }}>
      {list.map((b) => `${BUFF_LABEL[b.key]}${b.key === 'shield' ? `${Math.ceil(b.amt ?? 0)}` : ''} 残り${fmtHours((b.until - tick) / TICKS_PER_HOUR)}`).join(' ・ ')}
    </p>
  );
}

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

/** マップ上の、その住人が使える魔法のアイテム（種類ごとに、いちばん近いもの） */
function nearestSeeds(game: Game, c: Colonist): { def: string; i: number; n: number }[] {
  const w = game.world;
  const found = new Map<string, { def: string; i: number; n: number; d: number }>();
  for (const [i, s] of w.items) {
    if (!isMagicItem(s.def) || cannotUseMagicItem(c, s.def)) continue;
    const f = found.get(s.def) ?? { def: s.def, i: -1, n: 0, d: Infinity };
    found.set(s.def, f);
    f.n += s.count;
    if (w.isReserved(`item:${i}`, c.id)) continue;
    const [x, y] = w.xy(i);
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < f.d) (f.d = d), (f.i = i);
  }
  return [...found.values()].filter((f) => f.i >= 0);
}

/** 住人パネルの「魔法」欄 */
export function MagicView({ game, c }: { game: Game; c: Colonist }) {
  const w = game.world;
  const m = c.magic;
  const seeds = nearestSeeds(game, c);
  const busy = c.job?.kind === 'awaken';
  const useSeed = (i: number) => {
    const def = w.items.get(i)!.def;
    if (def === OBLIVION && !confirm(`${c.name}の天職「${JOB_BY_KEY[callingIn(c.magic)!].name}」を忘れますか？\nレベルと、その天職で覚えた魔法（熟練度も）がすべて消えます`)) return;
    const err = orderAwaken(c, w, i);
    game.pushNotice(err ? `⚠ ${err}` : `✨ ${c.name}が${ITEM_BY_KEY[def].name}を使いに行く`);
    game.changed.emit();
  };
  const what = (def: string) => (SCROLLS[def] ? `魔法「${SPELL_BY_KEY[SCROLLS[def]].name}」` : def === OBLIVION ? '天職を忘れる' : JOB_BY_KEY[jobOfItem(c, def)!].name);
  const seedBtn = seeds.length > 0 && !c.downed && (
    <>
      {seeds.map((sd) => (
        <button class="btn small-btn" disabled={busy} onClick={() => useSeed(sd.i)}>
          {busy ? '✨ 魔法のアイテムを使っている…' : `${magicItemIcon(sd.def)} ${ITEM_BY_KEY[sd.def].name}を使う（${sd.n}個・${what(sd.def)}）`}
        </button>
      ))}
    </>
  );
  if (!m) {
    return (
      <>
        <h3>魔法 <span class="muted small">ジョブなし</span></h3>
        {seedBtn ? <div class="btn-row">{seedBtn}</div> : <p class="small muted">目覚めの種（研究「魔力の目覚め」）を使うと魔法に目覚め、種族職に就きます。目覚めたあとは天職の書（行商人・頼みごとのお礼）で天職に就き、魔法の巻物で汎用魔法を覚えられます</p>}
      </>
    );
  }
  const spells = Object.keys(m.spells).filter((k) => SPELL_BY_KEY[k]);
  return (
    <>
      <h3>魔法</h3>
      <ManaBar m={m} tick={w.tick} />
      <BuffLine c={c} tick={w.tick} />
      {hasPerk(m, 'tails') && <p class="small muted" style={{ margin: '0 0 4px' }}>🦊 尻尾 {tailsOf(m)}本{tailsOf(m) >= TAIL_MAX ? '（九尾）' : ''}</p>}
      {hasPerk(m, 'nineLives') && <p class="small muted" style={{ margin: '0 0 4px' }}>🐈 九つの命: {(m.nineUntil ?? 0) > w.tick ? `あと${Math.ceil((m.nineUntil! - w.tick) / TICKS_PER_DAY)}日で戻る` : '使える'}</p>}
      {m.spells.distortion && w.distortion && w.distortion.until > w.tick && (
        <p class="small muted" style={{ margin: '0 0 4px' }}>🌌 ディストーション 残り{fmtHours((w.distortion.until - w.tick) / TICKS_PER_HOUR)}（良い出来事が起きやすい）</p>
      )}
      {m.jobs.map((j) => {
        const st = m.levels[j];
        const pct = st.level >= MAX_JOB_LEVEL ? 100 : Math.floor((st.xp / jobXpToNext(st.level)) * 100);
        return (
          <>
          <div class="small" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span><span class="jobmark" style={{ background: jobCss(j) }}>{JOB_BY_KEY[j].mark}</span> {isRaceJob(j) ? '種族職' : '天職'}「<b>{JOB_BY_KEY[j].name}</b>」 Lv{st.level}</span>
            <span class="muted">（次のLvまで {pct}%）</span>
          </div>
          {JOB_BY_KEY[j].perks && (
            <p class="small" style={{ margin: '0 0 4px 26px' }}>
              {JOB_BY_KEY[j].perks!.map((k, n) => (
                <span class={k.lv <= st.level ? '' : 'muted'}>{n ? ' ・ ' : ''}{k.lv <= st.level ? '✔' : `Lv${k.lv}`} {k.text}</span>
              ))}
            </p>
          )}
          </>
        );
      })}
      {!m.jobs.length && <p class="small muted">ジョブなし（マナは回復しません）</p>}
      {m.jobs.length > 0 && !callingIn(m) && <p class="small muted">天職なし（天職の書を読むと就けます）</p>}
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

/** 魔法の操作（自動のチェック・使う/オンオフ/狙うのボタン） */
export function SpellControls({ game, c, k }: { game: Game; c: Colonist; k: string }) {
  const m = c.magic!;
  const d = SPELL_BY_KEY[k];
  const s = m.spells[k];
  return (
    <span style={{ marginLeft: 'auto', display: 'flex', gap: '4px', alignItems: 'center' }}>
      {d.autoAllowed && (
        <label class="small" style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <input type="checkbox" checked={s.auto} onChange={(ev) => ((s.auto = (ev.target as HTMLInputElement).checked), game.changed.emit())} />自動
        </label>
      )}
      <SpellButton game={game} c={c} k={k} />
    </span>
  );
}

/** 魔法を使うボタン（自分にかける魔法は詠唱を始める・狙う魔法は命令モードで狙いを選ぶ） */
export function SpellButton({ game, c, k, short }: { game: Game; c: Colonist; k: string; short?: boolean }) {
  const w = game.world;
  const m = c.magic!;
  const d = SPELL_BY_KEY[k];
  const s = m.spells[k];
  const why = cannotCast(c, w, k);
  const label = short ? `${d.icon}${d.name} ` : '';
  const cost = k === 'explosion' ? `${Math.round(spellCost(c, k))}〜全部` : `${Math.round(spellCost(c, k) * 10) / 10}`;
  if (d.kind === 'toggle') {
    return (
      <button class={`btn small-btn ${s.on ? 'on' : ''}`} disabled={c.downed || !!m.cast} onClick={() => (beginCast(c, w, k), game.changed.emit())}>
        {label}{short ? (s.on ? '(オン)' : '(オフ)') : s.on ? 'オン' : 'オフ'}
      </button>
    );
  }
  if (d.target !== 'self') {
    const aiming = game.spellAim?.casterId === c.id && game.spellAim.key === k;
    if (!c.drafted && !why) return <button class="btn small-btn" disabled>{label}{short ? '' : '命令モードで狙う'}</button>;
    return (
      <button
        class={`btn small-btn ${aiming ? 'on' : ''}`}
        disabled={!!why || c.downed}
        onClick={() => ((game.spellAim = aiming ? null : { casterId: c.id, key: k }), game.changed.emit())}
      >
        {label}{why ? (short ? `(${why})` : why) : aiming ? '…タップで指定' : short ? `(${cost})` : `狙う（マナ${cost}）`}
      </button>
    );
  }
  return (
    <button class="btn small-btn" disabled={!!why || c.downed} onClick={() => (beginCast(c, w, k), game.changed.emit())}>
      {label}{why ? (short ? `(${why})` : why) : short ? `(${cost})` : `使う（マナ${cost}）`}
    </button>
  );
}

/** 命令モードの住人パネルに出す魔法のボタン（詠唱の進みも） */
export function SpellBar({ game, c }: { game: Game; c: Colonist }) {
  const m = c.magic;
  if (!m || !c.drafted) return null;
  const keys = Object.keys(m.spells).filter((k) => SPELL_BY_KEY[k] && (SPELL_BY_KEY[k].target !== 'self' || SPELL_BY_KEY[k].combat || k === 'hyper' || k === 'boost' || k === 'dryad' || ORDER_SPELLS.includes(k)));
  if (!keys.length) return null;
  const aim = game.spellAim?.casterId === c.id ? SPELL_BY_KEY[game.spellAim.key] : null;
  const from = game.spellAim?.from;
  return (
    <>
      <div class="btn-row" style={{ flexWrap: 'wrap' }}>
        <span class="small" style={{ color: MANA_COLOR, alignSelf: 'center' }}>マナ {Math.floor(m.mana)}/{Math.round(maxMana(m))}（ ）内は消費マナ</span>
        {keys.map((k) => <SpellButton game={game} c={c} k={k} short />)}
      </div>
      {aim && <p class="small hint">{aim.target === 'warp' ? (from ? '送り先をタップ（見えている場所だけ）' : '送る範囲の中心をタップ') : aim.target === 'pawn' ? '敵をタップ' : aim.target === 'ally' ? (aim.key === 'shadowwarp' ? '背後へ回る相手（住人・敵・動物）をタップ' : 'かける相手（住人・敵・動物）をタップ') : aim.target === 'line' ? '撃つ方向をタップ' : aim.key === 'blink' || aim.key === 'holycharge' ? '移る場所をタップ' : aim.key === 'bumpsand' || aim.key === 'airwall' ? '壁の真ん中をタップ（自分から見て横向きにできる）' : aim.key === 'resurrect' ? '住人の死体をタップ' : '範囲の中心をタップ'}（射程の外なら近づいてから使う）</p>}
      {m.cast && <p class="small hint">詠唱中: {SPELL_BY_KEY[m.cast.key].icon}{SPELL_BY_KEY[m.cast.key].name}</p>}
    </>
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
