import { roofName } from '../sim/roof';
import { worldTreeRadius, worldTreeStage } from '../sim/elf';
import { MagicSummary, MagicView, SpellBar } from './MagicPanel';
import { useState } from 'preact/hooks';
import { SNOW_LEVEL_NAME, SNOW_SPEED, snowLevel } from '../data/weather';
import { TRAIT_BY_KEY, TRAIT_GROUPS } from '../data/traits';
import { WOUNDS, armMult, bleedRate, bodyOf, eyeMult, hpPct, legMult, partHp, partMax, partsOf, type Health } from '../sim/health';
import type { Game } from '../game';
import { TERRAINS } from '../data/terrain';
import { SPECIES_BY_KEY } from '../data/species';
import { PawnImg, colonistArt, lookLabel } from './PawnImg';
import { AETHER_REACH, THING_BY_KEY, DIR_NAME, footprint, fuelOf, fuelsOf, hasStuff, maxHp, stuffOf, thingCost, thingName as stuffThingName, thingWork } from '../data/things';
import { resolveCost } from '../data/stuff';
import { CORPSE_BONES_DAYS, CORPSE_ROT_DAYS, ITEM_BY_KEY, MEAL_TIER_NAME, carryLimit, corpseStage, fmtKg, itemName, itemStuff, packKey, stackName, unpackDef } from '../data/items';
import { RECIPE_BY_KEY, ingredientName, productOf, recipeLabel, recipeSkill } from '../data/recipes';
import { GRAVE_DAYS } from '../data/things';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { summonerOf, summonHoursLeft, summonStats, summonStatus } from '../sim/summon';
import { BREATH_RANGE, UNDEAD_STAGE_MULT } from '../data/spells';
import { freeUndead, undeadStats, undeadStatus } from '../sim/necro';
import { fmtHours } from '../sim/magic';
import { buffOf } from '../sim/buffs';
import { INSP_BY_KEY } from '../data/inspirations';
import { fukuOn } from '../sim/miao';
import { catpawEffect, fukuEffect, worldtreeEffect } from '../data/spells';
import { fortuneOf } from '../sim/astro';
import { assignBed, bedOwner, canHunt, freeGraves, tameFeedCount } from '../sim/jobs';
import { BUTCHER_MEAT_MULT, CORPSE_SIGHT, corpseName, craftWork } from '../sim/colonist';
import { RESEARCH_BY_KEY } from '../data/research';
import { DIRECT_SPEED_SKILLS, SKILL_NAME, MAX_SKILL, SKILLS, skillSpeed, workLabel, xpToNext } from '../data/work';
import { activeThoughts, activityLabel, carryKg, colonistBuild, HOSTILE_RESPONSES } from '../sim/colonist';
import { HostileButtons } from './HostileButtons';
import type { Colonist, Designation, ItemStack, Thing } from '../sim/types';
import { reactorPerDay, type AetherNet } from '../sim/aether';
import { DARK_LIGHT, type World } from '../sim/world';
import { Bar, moodColor } from './Bar';
import { needsNote, STARVE_DAYS, STARVING, type OutsiderNeeds } from '../sim/outsider';
import { ANIMAL_BY_KEY, DIET_NAME, TAME_INTERVAL_HOURS, FEED_VALUE, HUNGRY, OBEDIENCE_DECAY_DAYS, TRAINS, TRAIN_KEYS, TRAIN_MAX, TROUGH_CAPACITY, eatsFeed, tameChance, trainChance } from '../data/animals';
import { animalStatus } from './animalStatus';
import { ZonePanel } from './ZonePanel';
import { ENEMY_BY_KEY } from '../data/enemies';
import { CLOTHES_SLOTS, ROLE_NAME, gearOf, gearStuff, SLOT_NAME, type Slot } from '../data/gear';
import { comfortRange, coveredBy } from '../sim/apparel';
import { orderPickup, setDrafted, setItemForbid, setThingForbid, unequip } from '../sim/colonist';
import { statsOf } from '../sim/combat';
import type { Enemy, PrisonerMode } from '../sim/enemies';
import { enemyProfile, hasLoot } from '../sim/enemies';
import { itemIcon } from '../view/art/icons';
import { carryOfBuild, invDrop, invMass, invOf, isKitFood, type HasInv } from '../sim/inventory';
import { opinion, relationLabel } from '../sim/social';
import { FACTION_BY_KEY, goodwillLabel, thingValue } from '../data/factions';
import { quality } from '../data/quality';
import { BEAUTY_TIERS, CLEAN_TIERS, FILTHS, IMPRESSIVE_TIERS, ROLE_NAME as ROOM_ROLE_NAME, SPACE_TIERS, WEALTH_TIERS, thingBeauty, tierLabel } from '../sim/roomStats';
import { leaderOf, type Visitor } from '../sim/visitors';

/** 占い（占星術士）の結果と残り */
function FortuneLine({ c, w }: { c: Colonist; w: World }) {
  const f = fortuneOf(c);
  if (!f || f.buff.until <= w.tick) return null;
  return (
    <div class="small" style={{ marginTop: '4px' }}>
      🔮 運勢: {f.def.icon}{f.def.name}（{f.def.text(f.v)}・残り{fmtHours((f.buff.until - w.tick) / TICKS_PER_HOUR)}）
    </div>
  );
}

/** ひらめき・猫の手（招き猫人）・福招き */
function LuckLine({ c, w }: { c: Colonist; w: World }) {
  const rest = (until: number) => fmtHours((until - w.tick) / TICKS_PER_HOUR);
  const insp = c.insp && c.insp.until > w.tick ? INSP_BY_KEY[c.insp.key] : undefined;
  const paw = buffOf(c, 'catpaw', w.tick);
  const fuku = fukuOn(w);
  if (!insp && !paw && !fuku) return null;
  return (
    <>
      {insp && <div class="small pos" style={{ marginTop: '4px' }}>💡 {insp.icon}{insp.name}（{insp.desc}・残り{rest(c.insp!.until)}）</div>}
      {paw && <div class="small" style={{ marginTop: '4px' }}>🐾 猫の手（作業速度+{Math.round(catpawEffect(paw.power).work * 100)}%・残り{rest(paw.until)}）</div>}
      {fuku && <div class="small muted" style={{ marginTop: '4px' }}>🎐 福招き（良いことが起きやすい・品質+{fukuEffect(fuku.p).quality}・残り{rest(fuku.until)}）</div>}
    </>
  );
}

/** よそ者の満腹・睡眠のゲージ */
function OutsiderBars({ u }: { u: OutsiderNeeds }) {
  return (
    <div class="bars">
      <Bar label="満腹" value={u.food ?? 0.8} color="#e0954a" />
      <Bar label="睡眠" value={u.rest ?? 1} color="#6c8fd8" />
    </div>
  );
}

function VisitorInfo({ game, v }: { game: Game; v: Visitor }) {
  const w = game.world;
  const f = FACTION_BY_KEY[v.faction];
  const gl = goodwillLabel(w.goodwill(v.faction));
  return (
    <>
      <h2>
        {v.name} <span class="muted small">{SPECIES_BY_KEY[v.species]?.name}・{f.name}の行商人{v.leaderId ? `（${leaderOf(w, v).name}の連れ）` : ''}</span>
      </h2>
      <p class="small">
        {v.state === 'arrive' ? 'こちらへ向かっている' : v.state === 'stay' ? '滞在中（取引できます）' : '帰るところ'} ・{' '}
        <span style={{ color: gl.color }}>{gl.label}</span>
        {needsNote(v) && <span class="muted"> ・{needsNote(v)}</span>}
      </p>
      <OutsiderBars u={v} />
      <MagicSummary m={v.magic} />
      <InvView game={game} u={v} />
      {v.state === 'stay' && (
        <button class="btn" onClick={() => game.startTrade(leaderOf(w, v))}>取引する{v.leaderId ? `（${leaderOf(w, v).name}と）` : ''}</button>
      )}
    </>
  );
}

const PMODE: { key: PrisonerMode; label: string; desc: string }[] = [
  { key: 'recruit', label: '勧誘', desc: '看守が話しかけて仲間に誘う' },
  { key: 'hold', label: '収容', desc: '食事と手当てだけする' },
  { key: 'release', label: '解放', desc: '回復したら帰す（所属勢力の友好度+15）' },
];

function PrisonerInfo({ game, e }: { game: Game; e: Enemy }) {
  const mode = e.pmode ?? 'recruit';
  const f = e.faction ? FACTION_BY_KEY[e.faction] : null;
  return (
    <>
      <p class="small muted">
        {f && `${f.name}の一員・`}
        {e.tended ? '手当て済み' : '医療係の手当て待ち'}
        {(e.food ?? 1) < 0.2 && <span class="neg"> ・おなかをすかせている（看守が食事を運びます）</span>}
      </p>
      <div class="seg">
        {PMODE.map((m) => (
          <button class={mode === m.key ? 'on' : ''} onClick={() => ((e.pmode = m.key), game.changed.emit())}>
            {m.label}
          </button>
        ))}
      </div>
      <p class="small muted">{PMODE.find((m) => m.key === mode)!.desc}{mode === 'recruit' && `。抵抗 ${Math.ceil(e.resistance ?? 0)}（0になると仲間になるか返事をくれる）`}</p>
    </>
  );
}

function Relations({ game, c }: { game: Game; c: Colonist }) {
  const others = game.world.colonists.filter((o) => o !== c);
  if (!others.length) return null;
  const sorted = [...others].sort((a, b) => (c.partner === b.id ? 1 : 0) - (c.partner === a.id ? 1 : 0) || opinion(c, b) - opinion(c, a));
  return (
    <>
      <h3>人間関係</h3>
      <div class="rels">
        {sorted.map((o) => {
          const r = relationLabel(c, o);
          const v = Math.round(opinion(c, o));
          return (
            <button class="rel" onClick={() => game.select({ kind: 'colonist', id: o.id })}>
              <span>{o.name}</span>
              <span class={`rel-tag ${r.cls}`}>{r.label}</span>
              <span class={v >= 0 ? 'pos small' : 'neg small'}>{v > 0 ? '+' : ''}{v}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

const ENEMY_STATE = { raid: '襲撃中', downed: 'ダウン', flee: '逃走中', prisoner: '捕虜' };

function EnemyInfo({ game, e }: { game: Game; e: Enemy }) {
  const d = ENEMY_BY_KEY[e.def];
  const w = game.world;
  const st = statsOf(e);
  const hasPrisonBed = !!w.freeBed(true, e.id);
  // 人型の敵は素性（年齢・性別・特性・スキル）を見せる（捕縛するかの判断に）
  const prof = d.humanoid && e.species ? enemyProfile(w, e) : null;
  return (
    <>
      <h2>
        {e.name} <span class="muted small">{e.species ? SPECIES_BY_KEY[e.species]?.name : d.humanoid ? d.name : '魔物'}・{ENEMY_STATE[e.state]}</span>
      </h2>
      {prof && (
        <>
          <p class="small muted">{GENDER_MARK[prof.gender]} {GENDER_NAME[prof.gender]} ・ {prof.age}歳</p>
          <TraitTags c={prof} />
        </>
      )}
      <div class="bars">
        <Bar label="体力" value={hpPct(e.health) / 100} color="#d0644a" />
        <Bar label="満腹" value={e.food ?? 0.8} color="#e0954a" />
        <Bar label="睡眠" value={e.rest ?? 1} color="#6c8fd8" />
      </div>
      {needsNote(e) && <p class="small muted">{needsNote(e)}{e.asleep && e.state !== 'prisoner' ? '（攻撃や近くの爆発で目を覚ます）' : ''}</p>}
      <MagicSummary m={e.magic} />
      <p class="muted small" style={{ display: e.state === 'prisoner' || e.state === 'downed' ? 'none' : undefined }}>
        {st.weaponName}（{ROLE_NAME[st.role]}・射程{st.range}）{e.armor && ` ・ ${gearOf({ def: e.armor, stuff: e.armorStuff }).name}`}
      </p>
      {hasLoot(e) && <p class="small neg">物資を奪った（倒せば取り返せます）</p>}
      {e.steal && !hasLoot(e) && <p class="small neg">物資を奪おうとしている</p>}
      <InvView game={game} u={e} />
      {e.state === 'downed' && (
        <p class="small neg">{e.tended ? '' : 'このまま放っておくと力尽きるか、起き上がって逃げていきます'}</p>
      )}
      {e.state === 'downed' && (
        <div class="btn-row">
          {d.humanoid && !e.finishWanted && (!e.captureWanted ? (
            <button class="btn" onClick={() => ((e.captureWanted = true), game.changed.emit())}>捕縛する</button>
          ) : (
            <button class="btn danger" onClick={() => ((e.captureWanted = false), game.changed.emit())}>捕縛指定を取消</button>
          ))}
          {!e.captureWanted && (!e.finishWanted ? (
            <button class="btn" onClick={() => ((e.finishWanted = true), game.changed.emit())}>🗡 トドメを刺す</button>
          ) : (
            <button class="btn danger" onClick={() => ((e.finishWanted = false), game.changed.emit())}>トドメの指定を取消</button>
          ))}
        </div>
      )}
      {e.finishWanted && <p class="small muted">看守の仕事をする住人がトドメを刺します（すぐに死体になります）</p>}
      {e.state === 'downed' && d.humanoid && !hasPrisonBed && (
        <p class="small muted">捕縛には空いている「捕虜用ベッド」が必要です（ベッドをタップして切り替え）</p>
      )}
      {e.captureWanted && hasPrisonBed && <p class="small muted">看守の仕事をする住人が運びます</p>}
      {e.state === 'prisoner' && <PrisonerInfo game={game} e={e} />}
      <HealthView h={e.health} kind={e.def} />
      {prof && (
        <>
          <h3>スキル <span class="muted small">（仲間になってもこのまま）</span></h3>
          <div class="skill-grid small">
            {SKILLS.map((sk) => (
              <span>
                {sk.name} <b>Lv{prof.skills[sk.key].level}</b>
                {!!prof.skills[sk.key].passion && <span title={PASSION_NAME[prof.skills[sk.key].passion!]}>{PASSION_MARK[prof.skills[sk.key].passion!]}</span>}
              </span>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function GearRow({ game, c, slot }: { game: Game; c: Colonist; slot: Slot }) {
  const g = c.gear[slot];
  const by = coveredBy(c, slot);
  const d = g && gearOf(g);
  const temp = d && (d.cold || d.heat) ? `（${[d.cold ? `寒${d.cold > 0 ? '+' : ''}${d.cold}` : '', d.heat ? `暑${d.heat > 0 ? '+' : ''}${d.heat}` : ''].filter(Boolean).join(' ')}）` : '';
  return (
    <div class="gear-row">
      <span class="muted small">{SLOT_NAME[slot]}</span>
      <span class="grow small">{g ? `${itemName(g.def, g.q, gearStuff(g))}${temp}` : by ? <span class="muted">（{c.gear[by] ? itemName(c.gear[by]!.def, 0, gearStuff(c.gear[by]!)) : ''}）</span> : 'なし'}</span>
      <button
        class="step mini"
        onClick={() => {
          game.equipTarget = { colonistId: c.id, slot };
          game.openModal('equip');
        }}
      >
        変更
      </button>
      {g && (
        <button class="step mini" onClick={() => (unequip(c, game.world, slot), game.changed.emit())}>
          外す
        </button>
      )}
    </div>
  );
}
import { GENDER_MARK, GENDER_NAME, PASSION_MARK, PASSION_NAME, birthdayLabel } from '../sim/bio';
import { fights, masterOf, trainLv, type Animal } from '../sim/animals';

/** 攻撃されたときの反撃のしやすさ */
function temperLabel(r: number): string {
  if (r <= 0) return '気性：おとなしい（逃げるだけ）';
  if (r < 0.3) return `気性：ややおとなしい（反撃${Math.round(r * 100)}%）`;
  if (r < 0.7) return `気性：気が強い（反撃${Math.round(r * 100)}%）`;
  return `気性：獰猛（反撃${Math.round(r * 100)}%）`;
}

/** 家畜の世話: 名前・主人・許可ゾーン・寝床・調教 */
function LivestockCare({ game, a }: { game: Game; a: Animal }) {
  const w = game.world;
  const d = ANIMAL_BY_KEY[a.def];
  const [editing, setEditing] = useState<string | null>(null);
  const set = (f: () => void) => () => (f(), w.version++, game.changed.emit());
  const master = masterOf(w, a);
  const bed = a.bedId ? w.things.get(a.bedId) : undefined;
  const bedKind = bed && !bed.bp ? THING_BY_KEY[bed.def].animalBed : undefined;
  // 調教: 飼育の仕事をする住人のうち、いちばん動物スキルの高い住人での成功率
  const trainers = w.colonists.filter((c) => c.priorities.animals > 0);
  const best = trainers.reduce<Colonist | null>((b, c) => (!b || c.skills.animals.level > b.skills.animals.level ? c : b), null);
  const chance = best ? trainChance(best.skills.animals.level, d.tameLevel) : 0;
  const commitName = () => {
    const n = (editing ?? '').trim();
    if (n) a.name = n.slice(0, 12);
    setEditing(null);
    w.version++;
    game.changed.emit();
  };
  return (
    <div class="care">
      <div class="care-row">
        <span class="care-k">名前</span>
        {editing === null ? (
          <>
            <b>{a.name}</b>
            <button class="btn small-btn ghost" onClick={() => setEditing(a.name)}>✏️ 変更</button>
          </>
        ) : (
          <>
            <input class="name-input" value={editing} maxLength={12} onInput={(e) => setEditing((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && commitName()} />
            <button class="btn small-btn" onClick={commitName}>OK</button>
          </>
        )}
      </div>
      <div class="care-row">
        <span class="care-k">主人</span>
        <select
          value={String(master?.id ?? 0)}
          onChange={(e) => {
            const id = Number((e.target as HTMLSelectElement).value);
            a.master = id || undefined;
            w.version++;
            game.changed.emit();
          }}
        >
          <option value="0">なし</option>
          {w.colonists.map((c) => (
            <option value={String(c.id)}>{c.name}</option>
          ))}
        </select>
      </div>
      <div class="care-row">
        <span class="care-k">ゾーン</span>
        <div class="seg grow">
          <button class={a.zone === 'none' ? 'on' : ''} onClick={set(() => (a.zone = 'none'))}>指定なし</button>
          <button class={a.zone !== 'none' ? 'on' : ''} onClick={set(() => (a.zone = 'pasture'))}>放牧</button>
        </div>
      </div>
      <p class="small muted">
        {a.zone === 'none' ? '拠点のまわりを自由に歩き、どこでも草を食べます' : w.pastureTiles().length ? '放牧地の中で過ごし、草を食べます' : <span class="neg">放牧地がありません（拠点のまわりで過ごし、草は食べられない）</span>}
        <br />
        寝床：{bedKind === 'bed' ? '家畜のベッド（眠り・傷の治りが早い）' : bedKind === 'spot' ? '家畜の寝床' : 'なし（その場で眠る）'}
        {a.asleep ? '・眠っている' : ''}
      </p>
      <h3 class="care-h">
        調教 <span class="muted small">（難易度 Lv{d.tameLevel}・{best ? `${best.name} Lv${best.skills.animals.level}で成功率${Math.round(chance * 100)}%` : '飼育の仕事をする住人がいない'}）</span>
      </h3>
      {TRAIN_KEYS.map((k) => {
        const t = TRAINS[k];
        const lv = trainLv(a, k);
        const on = !!a.trainOn?.[k];
        const wait = (a.trainAt?.[k] ?? 0) - w.tick;
        const max = lv >= TRAIN_MAX;
        return (
          <div class="train-row">
            <label class="check">
              <input type="checkbox" checked={on} onChange={set(() => ((a.trainOn ??= { obedience: true, combat: false, clean: false, growth: false })[k] = !on))} />
              {t.icon} {t.name}
            </label>
            <span class={`pips ${k === 'obedience' && lv <= 1 ? 'neg' : ''}`}>
              {'●'.repeat(lv)}
              <span class="muted">{'○'.repeat(TRAIN_MAX - lv)}</span>
            </span>
            <span class="small muted grow-r">{max ? '最大' : !on ? '' : wait > 0 ? `次は約${Math.max(1, Math.round(wait / TICKS_PER_HOUR))}時間後` : chance > 0 ? '調教待ち' : <span class="neg">スキル不足</span>}</span>
          </div>
        );
      })}
      <p class="small muted">
        {TRAIN_KEYS.map((k) => `${TRAINS[k].name}: ${TRAINS[k].desc}`).join(' / ')}。調教は項目ごとに半日おき、成功率は難易度ちょうどで15%・動物スキル1ごとに±5%。1回ごとに餌（{Object.keys(FEED_VALUE).filter((f) => eatsFeed(d.diet, f) && !ITEM_BY_KEY[f].human).map((f) => `${ITEM_BY_KEY[f].name}${tameFeedCount(f)}個`).join('・')}のどれか）を使い、失敗してもなくなる
        {trainLv(a, 'obedience') > 0 && a.obeyDecay !== undefined && `。服従が下がるまで約${Math.max(1, Math.round((1 - a.obeyDecay) * OBEDIENCE_DECAY_DAYS))}日`}
      </p>
      {trainLv(a, 'combat') > 0 && !master && <p class="small neg">共闘するには主人を決めてください</p>}
    </div>
  );
}

/** 召喚獣（呼んだ住人・残り時間・強さ・していること） */
function SummonInfo({ game, a }: { game: Game; a: Animal }) {
  const d = ANIMAL_BY_KEY[a.def];
  const w = game.world;
  const m = summonerOf(w, a);
  const st = summonStats(a);
  const left = summonHoursLeft(w, a);
  const total = (a.summon!.until - a.summon!.at) / TICKS_PER_HOUR;
  const role = a.def === 'fairy' ? 'コロニーゾーンの掃除と運搬をする。戦いはからきし'
    : a.def === 'golem' ? '採掘（指定した岩）と運搬をする。とても硬く、襲撃者に狙われやすい囮'
    : a.def === 'devil' ? '召喚士に付き従い、近くの敵と戦う'
    : '召喚士に付き従い、牙と炎の息で近くの敵を蹴散らす';
  return (
    <>
      <h2>
        {d.name} <span class="muted small">召喚獣{m ? `・${m.name}が召喚` : ''}・熟練度{a.summon!.p}</span>
      </h2>
      <p class="small activity">{summonStatus(w, a)}</p>
      <InvView game={game} u={a} kg={summonStats(a).carry} />
      <div class="btn-row">
        <button
          class={`btn small-btn ${game.followId === a.id ? 'on' : 'ghost'}`}
          onClick={() => ((game.followId = game.followId === a.id ? 0 : a.id), game.changed.emit())}
        >
          {game.followId === a.id ? '📍追従中' : '📍追従'}
        </button>
      </div>
      <div class="bars">
        <Bar label="残り時間" value={total > 0 ? left / total : 0} color="#b48cff" />
        <Bar label="体力" value={hpPct(a.health) / 100} color="#d0644a" />
      </div>
      <p class="muted small">
        あと{fmtHours(left)}で消える。{role}。召喚士が徴兵中は付き従って戦う
        <br />
        格闘：{d.attack.name} {Math.round(d.attack.damage * st.dmg * 10) / 10}・受けるダメージ×{Math.round(st.taken * 100) / 100}
        {st.breath > 0 && `・炎の息 ${Math.round(st.breath * 10) / 10}（${BREATH_RANGE}マス先の3×3）`}
        {st.carry > 0 && `・運搬${st.carry}kg`}
        <br />
        食べない・眠らない・資産に数えない。倒れると消える（死体は残らない）
      </p>
      <HealthView h={a.health} kind={a.def} />
    </>
  );
}

/** アンデッド（起こした闇魔導士・元の死体・強さ・命令） */
function UndeadInfo({ game, a }: { game: Game; a: Animal }) {
  const d = ANIMAL_BY_KEY[a.def];
  const w = game.world;
  const u = a.summon!.undead!;
  const m = summonerOf(w, a);
  const st = undeadStats(a);
  const stage = u.stage === 'fresh' ? '新鮮な死体' : u.stage === 'rotten' ? '腐った死体' : '白骨';
  const ordered = u.hold !== undefined || u.attack !== undefined;
  return (
    <>
      <h2>
        💀{a.name} <span class="muted small">{d.name}・{m ? `${m.name}が使役` : '主なし'}・熟練度{a.summon!.p}</span>
      </h2>
      <p class="small activity">{undeadStatus(w, a)}</p>
      <InvView game={game} u={a} />
      <div class="btn-row">
        <button class={`btn small-btn ${ordered ? '' : 'on'}`} disabled={!ordered} onClick={() => (freeUndead(a), game.changed.emit())}>
          🦴付き従う
        </button>
        <button
          class={`btn small-btn ${game.followId === a.id ? 'on' : 'ghost'}`}
          onClick={() => ((game.followId = game.followId === a.id ? 0 : a.id), game.changed.emit())}
        >
          {game.followId === a.id ? '📍追従中' : '📍追従'}
        </button>
      </div>
      <div class="bars">
        <Bar label="体力" value={hpPct(a.health) / 100} color="#8ab070" />
      </div>
      <p class="muted small">
        常に命令モード: 選んだまま敵をタップで攻撃、地面をタップでそこで待機。命令がなければ闇魔導士に付き従い、近くの敵と戦う
        <br />
        元: {u.orig ? `${u.orig}の` : ''}{stage}（強さ×{UNDEAD_STAGE_MULT[u.stage]}）{u.colonist ? '・住人の亡骸' : ''}
        <br />
        格闘：{d.attack.name} {Math.round(d.attack.damage * st.dmg * 10) / 10}・受けるダメージ×{Math.round(st.taken * 100) / 100}・傷の治り×{Math.round(st.heal * 10) / 10}
        <br />
        時間では消えない。食べない・眠らない・血を流さない・資産に数えない。ダウンすると崩れて消える（死体は残らない）
      </p>
      <HealthView h={a.health} kind={a.def} />
    </>
  );
}

function AnimalInfo({ game, a }: { game: Game; a: Animal }) {
  const d = ANIMAL_BY_KEY[a.def];
  const w = game.world;
  if (a.summon?.undead) return <UndeadInfo game={game} a={a} />;
  if (a.summon) return <SummonInfo game={game} a={a} />;
  const hunters = w.colonists.filter((c) => canHunt(c) && c.priorities.hunting > 0).length;
  // 手なずけ: いちばん動物スキルの高い住人での成功率
  const best = w.colonists.reduce<Colonist | null>((b, c) => (!b || c.skills.animals.level > b.skills.animals.level ? c : b), null);
  const chance = best ? tameChance(best.skills.animals.level, d.tameLevel) : 0;
  const foods = Object.keys(FEED_VALUE).filter((k) => eatsFeed(d.diet, k) && !ITEM_BY_KEY[k].human);
  const set = (f: () => void) => () => (f(), game.changed.emit());
  return (
    <>
      <h2>
        {a.tame ? a.name : d.name} <span class="muted small">{a.tame ? `${d.name}・家畜${masterOf(w, a) ? `・主人 ${masterOf(w, a)!.name}` : ''}` : a.caravan !== undefined ? '隊商の駄載獣' : '野生'}・{DIET_NAME[d.diet]}{d.fantasy ? '・幻獣' : ''}</span>
      </h2>
      {animalStatus(w, a) && <p class="small activity">{animalStatus(w, a)}</p>}
      <InvView game={game} u={a} kg={a.caravan !== undefined ? carryOfBuild(d.build) : undefined} />
      <div class="btn-row">
        <button
          class={`btn small-btn ${game.followId === a.id ? 'on' : 'ghost'}`}
          onClick={() => ((game.followId = game.followId === a.id ? 0 : a.id), game.changed.emit())}
        >
          {game.followId === a.id ? '📍追従中' : '📍追従'}
        </button>
      </div>
      <div class="bars">
        <Bar label="満腹" value={a.food} color="#e0954a" />
        <Bar label="体力" value={hpPct(a.health) / 100} color="#d0644a" />
        {!a.summon && <Bar label="睡眠" value={a.rest ?? 1} color="#6a8fd0" />}
        {a.tame && d.produce && <Bar label="産物" value={a.produce} color="#c9a0f0" />}
      </div>
      {a.tame && <LivestockCare game={game} a={a} />}
      <p class="muted small">
        {d.produce
          ? `産物：${ITEM_BY_KEY[d.produce.item].name}×${d.produce.count}（${d.produce.days}日ごと・${d.produce.mode === 'auto' ? '自動' : `${d.produce.verb}が必要`}）`
          : '産物なし'}
        ・解体するとお肉 約{d.meat * BUTCHER_MEAT_MULT}個{d.leather && d.leatherCount ? `・${ITEM_BY_KEY[d.leather].name} 約${d.leatherCount * BUTCHER_MEAT_MULT}個` : ''}
        <br />
        格闘：{d.attack.name} {d.attack.damage}・{temperLabel(d.revenge)}{d.predator ? '・捕食者（おなかがすくと小さい動物を襲う）' : ''}
        {a.tame && (fights(d) ? '・敵が来たら戦う' : '・敵が来たら逃げる')}
        {a.tame && trainLv(a, 'combat') > 0 && '・主人の徴兵中は共に戦う'}
      </p>
      <p class="muted small">体格 {d.build}（持てる重さ {fmtKg(carryOfBuild(d.build))}）</p>
      {!a.tame && a.caravan === undefined && (
        <p class="small">
          手なずけ：必要な動物スキル Lv{d.tameLevel}
          {best && (chance > 0 ? `（${best.name} Lv${best.skills.animals.level}なら成功率${Math.round(chance * 100)}%）` : <span class="neg">（足りる住人がいない）</span>)}
          <br />
          <span class="muted">1回ごとに餌（{foods.map((k) => `${ITEM_BY_KEY[k].name}${tameFeedCount(k)}個`).join('・')}のどれか）を使う。失敗しても餌はなくなり、次に試せるのは{TAME_INTERVAL_HOURS}時間後</span>
        </p>
      )}
      {!a.tame && a.caravan === undefined && (
        <div class="btn-row">
          {a.downed && !a.finishWanted && <button class="btn" onClick={set(() => (a.finishWanted = true))}>🗡 トドメを刺す</button>}
          {a.finishWanted && <button class="btn danger" onClick={set(() => (a.finishWanted = false))}>トドメの指定を取消</button>}
          {!a.tameWanted && !a.huntWanted && !a.finishWanted && <button class="btn" onClick={set(() => (a.tameWanted = true))}>手なずける</button>}
          {a.tameWanted && <button class="btn danger" onClick={set(() => (a.tameWanted = false))}>手なずけ指定を取消</button>}
          {!a.huntWanted && !a.tameWanted && !a.finishWanted && <button class="btn" onClick={set(() => (a.huntWanted = true))}>🎯 狩猟する</button>}
          {a.huntWanted && <button class="btn danger" onClick={set(() => (a.huntWanted = false))}>狩猟指定を取消</button>}
        </div>
      )}
      {a.finishWanted && <p class="small muted">狩猟の仕事をする住人がトドメを刺します（弓がなくてもできる）</p>}
      {a.huntWanted && !hunters && <p class="small neg">狩猟できる住人がいません（仕事「狩猟」が有効な住人が必要）</p>}
      {a.huntWanted && d.revenge >= 0.5 && <p class="small neg">⚠ 反撃してくることが多い動物です。弓・杖で離れて狩るか、強い武器で</p>}
      {!a.tame && a.caravan === undefined && <p class="small muted">しばらくすると去っていきます（手なずけ・狩猟の指定中は留まりますが、飢えると指定中でも去ります）。仕留めると死体が残り、解体場でお肉にできます</p>}
      {!a.tame && a.food <= STARVING && <p class="small neg">飢えて弱っている（餌を求めてマップを去ろうとしている）</p>}
      {a.tame && a.food <= STARVING && <p class="small neg">⚠ 飢えています（あと{fmtHours((STARVE_DAYS - (a.starve ?? 0)) * 24)}で死んでしまいます）。{d.diet === 'carnivore' ? '餌箱にお肉を' : '放牧地か餌箱を'}用意しよう</p>}
      {a.tame && a.food < HUNGRY && <p class="small neg">おなかがすいて産物が止まっています。{d.diet === 'carnivore' ? '餌箱にお肉を用意しよう' : '放牧地や餌箱を用意しよう'}</p>}
      {a.tame && (
        <p class="small muted">
          {d.diet === 'carnivore' ? '餌箱のお肉を食べます（草は食べない）' : d.diet === 'omnivore' ? '放牧地の草と、餌箱の野菜・お肉を食べます' : '放牧地の草（春夏は多め・冬はほぼなし）と、餌箱の野菜を食べます'}
        </p>
      )}
      <HealthView h={a.health} kind={a.def} />
    </>
  );
}

export function ContextPanel({ game }: { game: Game }) {
  const sel = game.selection!;
  const world = game.world;
  let body;
  if (sel.kind === 'colonist') {
    const c = world.colonists.find((c) => c.id === sel.id);
    if (!c) return null;
    body = <ColonistInfo game={game} c={c} />;
  } else if (sel.kind === 'animal') {
    const a = world.animals.find((a) => a.id === sel.id);
    if (!a) return null;
    body = <AnimalInfo game={game} a={a} />;
  } else if (sel.kind === 'visitor') {
    const v = world.visitors.find((v) => v.id === sel.id);
    if (!v) return null;
    body = <VisitorInfo game={game} v={v} />;
  } else if (sel.kind === 'enemy') {
    const e = world.enemies.find((e) => e.id === sel.id);
    if (!e) return null;
    body = <EnemyInfo game={game} e={e} />;
  } else {
    body = <TileInfo game={game} x={sel.x} y={sel.y} />;
  }
  return (
    <div class="pad context">
      <button class="close" onClick={() => game.select(null)} aria-label="閉じる">✕</button>
      {body}
    </div>
  );
}

/** 特性のタグ（タップで効果の説明） */
export function TraitTags({ c }: { c: { traits?: string[] } }) {
  const [open, setOpen] = useState<string | null>(null);
  const defs = (c.traits ?? []).map((k) => TRAIT_BY_KEY[k]).filter(Boolean);
  if (!defs.length) return null;
  const cur = open ? TRAIT_BY_KEY[open] : null;
  return (
    <div class="traits">
      <div class="trait-tags">
        {defs.map((d) => (
          <button class={`trait-tag ${open === d.key ? 'on' : ''}`} onClick={() => setOpen(open === d.key ? null : d.key)}>{d.name}</button>
        ))}
      </div>
      {cur && <p class="small trait-desc"><b>{cur.name}</b>{cur.group ? <span class="muted">（{TRAIT_GROUPS[cur.group]}）</span> : null}：{cur.desc}</p>}
    </div>
  );
}

function ColonistInfo({ game, c }: { game: Game; c: Colonist }) {
  const n = c.needs;
  return (
    <>
      <div class="who">
        <PawnImg art={colonistArt(c)} crop="face" scale={2.2} />
        <div>
          <h2>
            {c.name} <span class="muted small">{SPECIES_BY_KEY[c.species]?.name}</span>
          </h2>
          <p class="small muted">
            {GENDER_MARK[c.gender]} {GENDER_NAME[c.gender]} ・ {c.age}歳 ・ 誕生日 {birthdayLabel(c.birthday)}
          </p>
          <p class="small muted">{lookLabel(c.look)}</p>
        </div>
      </div>
      {SPECIES_BY_KEY[c.species]?.body && <p class="small muted">体質: {SPECIES_BY_KEY[c.species]!.body!.text}{c.affinity ? `・マナの親和 Lv${c.affinity}（最大マナと回復+${c.affinity * 4}%・作業速度+${c.affinity * 2}%・受けるダメージ−${c.affinity * 2}%。60日ごとに上がる）` : ''}</p>}
      <TraitTags c={c} />
      <p class="small activity">
        {c.emote && <span class="emote">{c.emote.text}</span>} {activityLabel(c, game.world)}
      </p>
      <div class="btn-row">
        {!c.downed && (
          <button class={`btn small-btn ${c.drafted ? 'danger' : ''}`} onClick={() => (setDrafted(c, game.world, !c.drafted), game.changed.emit())}>
            {c.drafted ? '命令モード解除' : '命令モード'}
          </button>
        )}
        <button class="btn small-btn" onClick={() => game.openModal('priorities')}>仕事の優先度</button>
        <button class="btn small-btn" onClick={() => game.openModal('schedule')}>生活リズム</button>
        <button
          class={`btn small-btn ${game.followId === c.id ? 'on' : 'ghost'}`}
          onClick={() => ((game.followId = game.followId === c.id ? 0 : c.id), game.changed.emit())}
        >
          {game.followId === c.id ? '📍追従中' : '📍追従'}
        </button>
      </div>
      {c.drafted && <p class="small hint">マップをタップで移動・敵をタップで攻撃。命令モード中は食事も睡眠もとりません</p>}
      <p class="small hostile-row">
        敵を見つけたら <HostileButtons game={game} cs={[c]} />
        <span class="muted"> {HOSTILE_RESPONSES.find((r) => r.key === (c.hostile ?? 'flee'))!.desc}</span>
      </p>
      <SpellBar game={game} c={c} />
      {c.downed && !c.tended && <p class="small neg">{bleedRate(c.health) > 0 ? '出血中！ 医療係が手当てしないと力尽きます' : '医療係の手当てを待っています'}</p>}
      <div class="bars">
        <Bar label="満腹" value={n.food} color="#e0954a" />
        <Bar label="睡眠" value={n.rest} color="#6c8fd8" />
        <Bar label="娯楽" value={n.joy} color="#d07ac0" />
        <Bar label="気分" value={n.mood} color={moodColor(n.mood)} />
        <Bar label="体力" value={n.hp / 100} color="#d0644a" />
        <Bar label="美観" value={n.beauty ?? 0.5} color="#e07aa0" />
        <Bar label="広さ" value={n.space ?? 0.5} color="#5ab0a0" />
      </div>
      <p class="muted small">体格 {Math.round(colonistBuild(c) * 100) / 100}（持てる重さ {fmtKg(carryKg(c))}）</p>
      <InvView game={game} u={c} kg={carryKg(c)} drop />
      <HealthView h={c.health} />
      <MagicView game={game} c={c} />
      <div class="cols">
        <div>
          <h3>スキル</h3>
          {SKILLS.map((s) => (
            <div class="small">
              {s.name} <b>Lv{c.skills[s.key].level}</b>
              {c.skills[s.key].level < MAX_SKILL && <XpBar ratio={c.skills[s.key].xp / xpToNext(c.skills[s.key].level)} />}
              {!!c.skills[s.key].passion && <span title={PASSION_NAME[c.skills[s.key].passion!]}>{PASSION_MARK[c.skills[s.key].passion!]}</span>}
              {DIRECT_SPEED_SKILLS.includes(s.key) && <span class="muted"> 速さ{Math.round(skillSpeed(c.skills[s.key].level, s.key) * 100)}%</span>}
            </div>
          ))}
        </div>
        <div>
          <h3>気持ち</h3>
          {activeThoughts(c, game.world).map((t) => {
            return (
              <div class="small">
                {t.label} <span class={t.mood >= 0 ? 'pos' : 'neg'}>{t.mood >= 0 ? '+' : ''}{Math.round(t.mood * 100)}</span>
              </div>
            );
          })}
          {activeThoughts(c, game.world).length === 0 && <div class="small muted">ふつう</div>}
          <FortuneLine c={c} w={game.world} />
          <LuckLine c={c} w={game.world} />
        </div>
      </div>
      <h3>
        装備 <span class="muted small">（{ROLE_NAME[statsOf(c).role]}・攻撃{Math.round(statsOf(c).damage)}・射程{statsOf(c).range}）</span>
      </h3>
      {(['weapon', 'armor'] as Slot[]).map((s) => <GearRow game={game} c={c} slot={s} />)}
      <h3>
        衣服 <span class="muted small">（快適温度 {comfortRange(c).join('〜')}℃）</span>
      </h3>
      {CLOTHES_SLOTS.map((s) => <GearRow game={game} c={c} slot={s} />)}
      <Relations game={game} c={c} />
    </>
  );
}

/** からだ: 部位ごとの耐久と怪我、血の量、能力への影響 */
function HealthView({ h, kind }: { h: Health; kind?: string }) {
  const bleed = bleedRate(h);
  const caps = [
    ['作業', armMult(h)],
    ['移動', legMult(h)],
    ['命中', eyeMult(h)],
  ].filter(([, v]) => (v as number) < 0.995) as [string, number][];
  return (
    <div class="health">
      <h3>
        からだ{kind && <span class="small muted">（{bodyOf(h).name}{(h.size ?? 1) !== 1 ? `・大きさ${h.size}` : ''}）</span>}
        {h.blood < 1 && <span class={`small ${bleed > 0 ? 'neg' : 'muted'}`}> 🩸血 {Math.round(h.blood * 100)}%{bleed > 0 && `（出血中 −${Math.round(bleed * 100)}%/日）`}</span>}
      </h3>
      <div class="parts">
        {partsOf(h).map((p) => {
          const lost = h.lost[p.key];
          const hp = partHp(h, p.key), r = hp / partMax(h, p.key);
          const inj = h.injuries.filter((i) => i.part === p.key);
          // 残りの耐久を名前の色で: 正常=緑・軽い損傷=黄・重い損傷=赤・失った=灰
          const st = lost === 'lost' ? 'gone' : lost === 'prosthetic' || r >= 0.999 ? 'ok' : r > 0.5 ? 'hurt' : 'bad';
          return (
            <div class={`part ${st}`}>
              <span class="pname">{p.name}</span>
              <span class="small muted pinj">
                {lost === 'lost' ? '失った' : lost === 'prosthetic' ? '魔導義肢 ' : ''}
                {inj.map((i) => `${WOUNDS[i.kind].name}${i.tq === undefined ? '' : '✚'}`).join(' ')}
              </span>
            </div>
          );
        })}
      </div>
      <div class="small muted">
        {caps.map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join('・')}
        {h.injuries.some((i) => i.tq !== undefined) && <span>{caps.length ? '　' : ''}✚ = 手当て済み</span>}
      </div>
    </div>
  );
}

/** 食べ物の鮮度と、このままの環境で腐るまでの目安 */
function freshness(w: World, i: number, s: ItemStack): string {
  const left = 1 - (s.age ?? 0);
  const rate = w.spoilRate(i);
  const label = left > 0.7 ? '新鮮' : left > 0.3 ? 'ふつう' : '傷みかけ';
  if (rate <= 0) return `${label}・冷凍（凍っていて傷まない）`;
  const days = (left * ITEM_BY_KEY[s.def].spoilDays!) / rate;
  return `${label}${rate < 1 ? '・冷蔵' : ''}（あと約${days < 1 ? `${Math.max(1, Math.round(days * 24))}時間` : `${Math.round(days)}日`}で腐る）`;
}

/** 魔力網の供給・使用（「供給500Et／使用180Et」） */
function netLine(net: AetherNet): string {
  return `魔力網：供給${net.supply}Et／使用${net.load}Et${net.demand > net.supply ? `／必要${net.demand}Et ⚠ 足りない` : ''}（魔力炉${net.reactors.length}・設備${net.devices.length}）`;
}
/** エーテル設備・魔力炉・魔導線の状態（それ以外は null）。active: 設備が動いているか */
function aetherStatus(w: World, th: Thing, active = false): string | null {
  const d = THING_BY_KEY[th.def];
  const a = w.aether;
  if (d.reactor) {
    const net = a.net(a.netAt[w.idx(th.x, th.y)]);
    const fuel = th.fuel ?? 0;
    const perDay = reactorPerDay(w, th);
    const use = perDay > 0 ? `1日に約${Math.round(perDay * 10) / 10}個（もつのは約${(fuel / perDay).toFixed(1)}日）` : '使われていない（燃料は減らない）';
    return `液化マナ ${fuel.toFixed(1)}/${d.reactor.max} ・ ${fuel > 0 ? `${d.reactor.output}Etを供給 ・ ${use}` : '燃料切れ（液化マナを補充する）'}${net ? ` ・ ${netLine(net)}` : ''}`;
  }
  if (d.layer === 'conduit') {
    const net = a.net(a.netAt[w.idx(th.x, th.y)]);
    return net ? `${netLine(net)} ・ 網から${AETHER_REACH}マス以内の設備にエーテルが届く` : '';
  }
  if (!d.et) return null;
  const net = a.net(a.netOf.get(th.id));
  if (!net) return `必要${d.et}Et ・ ⚠ 魔力網につながっていない（魔力炉・魔導線から${AETHER_REACH}マス以内に置く）`;
  const powered = a.powered.has(th.id);
  const state = !powered ? (w.etWants(th) ? '⚠ エーテル不足で停止' : '待機中') : d.benchSpeed ? `エーテル供給中：作業速度+${Math.round((d.benchSpeed - 1) * 100)}%` : active ? '稼働中' : '待機中';
  return `必要${d.et}Et ・ ${state} ・ ${netLine(net)}`;
}

function thingStatus(w: World, th: Thing): string {
  const d = THING_BY_KEY[th.def];
  // 魔石作業台: エーテルが来ているか（来ていなければふつうの速さ）
  const energy = d.benchSpeed && !th.bp ? `${aetherStatus(w, th)}${w.aether.powered.has(th.id) ? '' : '（ふつうの速さ）'} ・ ` : '';
  if (th.bp?.from) return th.bp.held ? '再設置の行き先（運んでいる途中）' : '再設置の行き先（取り外し待ち）';
  if (th.bp?.pack) return (th.bp.delivered[packKey(th.def)] ?? 0) ? '設置中（梱包品は運び込み済み）' : '設置待ち（しまってある家具を運び込む）';
  if (th.bp) {
    const mats = Object.entries(thingCost(th.def, stuffOf(th))).map(([k, n]) => `${ITEM_BY_KEY[k].name} ${th.bp!.delivered[k] ?? 0}/${n}`).join('・');
    const need = d.skill ?? 0;
    const skill = need ? `・建設Lv${need}以上${w.bestSkill('construction') < need ? '（建てられる住人がいない）' : ''}` : '';
    return `設計図（${mats}・${workLabel(thingWork(th.def, stuffOf(th)))}${skill}）${th.bp.progress > 0 ? ` 進捗${Math.round(th.bp.progress * 100)}%` : ''}`;
  }
  if (d.crop) return (th.growth ?? 0) >= 1 ? '収穫できる' : `成長中 ${Math.round((th.growth ?? 0) * 100)}%`;
  if (d.reactor || d.layer === 'conduit') return aetherStatus(w, th) ?? '';
  if (d.magic && d.magic.effect !== 'bench') {
    const active = w.activeMagic[d.magic.effect].includes(th);
    const note = { light: `周りを照らす（屋外は夜だけ・部屋の中はいつも${d.magic.heat ? '。周りを少し暖める' : ''}）`, climate: `部屋の温度を${d.magic.target ?? 21}℃に近づける（壁で囲んだ部屋の中に置く${d.magic.target !== undefined && d.magic.target <= 5 ? '。5℃以下で冷蔵・0℃以下で冷凍' : ''}）`, growth: '周りの作物の成長1.5倍', heal: '周りのベッドで深く眠れる', guard: `範囲${d.magic.radius}マスに入った敵を魔法で撃つ`, forge: d.forge ? `${w.forgeInterval(th).toFixed(1)}日ごとに魔石${d.forge.amount}個を生む（隣のマナ収集アンテナ1本ごとに${d.forge.boost}日短縮・いま${w.forgeAntennas(th)}本）。進み ${Math.floor((th.acc ?? 0) * 100)}%` : '' }[d.magic.effect];
    if (!d.magic.fuel) return `${aetherStatus(w, th, active)}（${note}）`;
    const fuels = fuelsOf(d);
    const fuel = fuels.length > 1 ? '燃料' : ITEM_BY_KEY[fuels[0]].name;
    const perDay = w.fuelPerDay(th);
    const use = perDay > 0 ? `1日に約${perDay < 1 ? perDay.toFixed(1) : Math.round(perDay * 10) / 10}個（もつのは約${((th.fuel ?? 0) / perDay).toFixed(1)}日）` : 'ここでは動かない';
    return `${fuel} ${(th.fuel ?? 0).toFixed(1)}/${d.magic.max} ・ ${active ? '稼働中' : (th.fuel ?? 0) <= 0 ? `${fuel}切れ` : '待機中'} ・ ${use}（${note}${fuels.length > 1 ? `。燃料は${fuels.map((k) => ITEM_BY_KEY[k].name).join('→')}の順に使う` : ''}）`;
  }
  if (d.seat) return w.isSeat(th) ? '座って食事ができる・娯楽「くつろぐ」（娯楽が1時間に18%回復）' : 'テーブルの方を向けて隣に置くと、座って食事・くつろげる（↻で向きを変える）';
  if (d.table) return 'テーブルの方を向いた椅子を隣に置くと、座って食事・くつろげる';
  if (d.joy) return `娯楽家具：${d.joy.label}（娯楽が1時間に${Math.round(d.joy.perHour * 100)}%回復${d.joy.thought ? '・入ると気分アップ' : ''}）`;
  if (d.antenna) return '魔石錬成釜の隣（上下左右）に置くと、釜の生産間隔が0.5日縮む（燃料は不要）';
  if (d.spring) return `1日に液化マナ 約${w.springRate(th).toFixed(1)}個が湧く（近くの魔石の鉱脈で増える）。置いてから1日ごとにまとめて出す ・ いま${Math.floor(th.acc ?? 0)}個たまっている${th.cool !== undefined ? `（あと${Math.max(0, (th.cool - w.tick) / TICKS_PER_HOUR).toFixed(1)}時間で出る）` : ''}`;
  if (d.trap) return (th.cool ?? 0) > w.tick ? `再装填中（敵が踏むとダメージ${d.trap.damage}前後）` : `準備よし（敵が踏むとダメージ${d.trap.damage}前後。住人はかからない）`;
  if (d.animalBed) {
    const user = w.animals.find((a) => a.tame && !a.gone && a.bedId === th.id);
    return `${d.animalBed === 'bed' ? '家畜が眠る場所（眠気の回復1.4倍・眠っている間の傷の治り1.6倍）' : '家畜が眠る場所（効果はなし。地面と同じ）'} ・ ${user ? `${user.name}が使っている` : '空き（夜になると家畜が使う）'}`;
  }
  if (d.trough) return `野菜 ${(th.feed ?? 0).toFixed(1)}/${TROUGH_CAPACITY}・お肉 ${(th.meatFeed ?? 0).toFixed(1)}/${TROUGH_CAPACITY}${th.manaFeed ? `・魔物の餌 ${th.manaFeed.toFixed(1)}/${TROUGH_CAPACITY}` : ''}（野菜は牧草を優先し、なければ小麦・じゃがいも・ベリー。お肉は肉食の家畜、魔物の餌は使役した魔物がいるときだけ飼育係が補充）`;
  if (d.researchBench) {
    const cur = w.research.current;
    return energy + (cur ? `研究中：${RESEARCH_BY_KEY[cur].name}` : '研究テーマ未選択（下の「研究ツリー」から選ぶ）');
  }
  if (d.workbench) {
    if (!th.craft) return energy + (d.workbench === 'butcher' ? '待機中（新鮮な死体があれば、料理係が運んできてお肉にする）' : '待機中（管理→生産管理の注文を上から作る）');
    const r = RECIPE_BY_KEY[th.craft.recipe];
    const rs = recipeSkill(r);
    const noOne = rs.level > w.bestSkill(rs.skill) ? ` ・ ⚠ ${SKILL_NAME[rs.skill]}Lv${rs.level}以上の住人がいないため止まっている` : '';
    const verb = d.workbench === 'craft' || d.workbench === 'sew' || d.workbench === 'magitech' ? '製作' : d.workbench === 'art' ? '彫刻' : d.workbench === 'butcher' ? '解体' : d.workbench === 'mill' ? '粉ひき' : '調理';
    if (r.butcher) {
      const cp = th.craft.corpse;
      return energy + (cp ? `${corpseName(cp.def, cp.keep?.corpse?.name)}を解体中（${workLabel(craftWork(th))}）${th.craft.progress > 0 ? ` ${Math.round(th.craft.progress * 100)}%` : ''}` : `${recipeLabel(r)}：死体を運んでくるのを待っている`) + noOne;
    }
    const ing = resolveCost(r.ingredients, th.craft.stuff);
    const mats = Object.entries(ing).map(([k, n]) => `${ingredientName(k)} ${w.deliveredAs(k, ing, th.craft!.delivered)}/${n}`).join('・');
    return energy + (`${ITEM_BY_KEY[productOf(r)] ? itemName(productOf(r), 0, th.craft.stuff) : recipeLabel(r)}を準備中（${mats}・${workLabel(craftWork(th))}）${th.craft.progress > 0 ? ` ${verb}${Math.round(th.craft.progress * 100)}%` : ''}`) + noOne;
  }
  if (th.def === 'worldtree') return `${['世界樹の苗', '世界樹の若木', '世界樹の大樹'][worldTreeStage(th)]}（育ち${Math.round((th.growth ?? 0) * 100)}%${(th.growth ?? 0) < 1 ? `・大樹まであと約${Math.ceil((1 - (th.growth ?? 0)) * worldtreeEffect(th.p ?? 0).growDays)}日` : ''}・耐久度${Math.ceil(w.thingHp(th))}/${w.thingMaxHp(th)}）。半径${worldTreeRadius(th)}マスの植物がよく育ち、住人の傷の治りと気分が上がる。育つほど範囲が広がる`;
  if (d.grave) {
    if (!th.buried) return '空いているお墓（死体を選んで「埋葬する」か、下の一覧から選ぶ）';
    const left = Math.max(0, GRAVE_DAYS - (w.tick - th.buried.at) / TICKS_PER_DAY);
    return `${th.buried.name}が眠っている（あと約${Math.ceil(left)}日で土に還り、また使えるようになる）`;
  }
  if (d.crematorium) {
    let n = 0;
    for (const s of w.items.values()) if (s.keep?.corpse?.order === 'cremate') n++;
    return `火葬を待っている死体：${n}体（製作係が運んで燃やす）`;
  }
  if (th.mature !== undefined) return `育っている途中 ${Math.round(th.mature * 100)}%（${th.def === 'tree' ? '今切ると木材は少なめ' : '育ちきると実がなる'}）`;
  if (th.def === 'bush') return (th.growth ?? 0) >= 1 ? '実がなっている（自動で採集）' : `成長中 ${Math.round((th.growth ?? 0) * 100)}%`;
  if (th.def === 'bed') {
    if (th.prisoner) {
      const p = w.enemies.find((e) => e.bedId === th.id);
      return `捕虜用ベッド${p ? `（${p.name}）` : '（空き）'}`;
    }
    const o = bedOwner(w, th);
    return o ? `${o.name}のベッド` : '持ち主なし（自分のベッドがない住人が使う）';
  }
  return '';
}

/** 明るさ（数値と判定。暗いと作業が遅く、気分も下がる） */
function lightLabel(l: number): string {
  const tier = l < DARK_LIGHT ? '暗い' : '明るい';
  return `明るさ${Math.round(l * 100)}%（${tier}）`;
}

/** 品質つきの名前（標準は付けない） */
function thingName(th: Thing): string {
  return `${quality(th.q).prefix}${stuffThingName(th)}`;
}

/** 美しさ・値打ち（家具・床など設置物） */
function decorLine(th: Thing): string {
  const d = THING_BY_KEY[th.def];
  if (th.bp || !d.cost) return '';
  const parts: string[] = [];
  const m = maxHp(th.def, stuffOf(th));
  if (m) parts.push(`耐久度${Math.ceil(th.hp ?? m)}/${m}`);
  if (d.quality) parts.push(`品質：${quality(th.q).name}`);
  if (d.beauty !== undefined && thingBeauty(th)) parts.push(`美しさ${fmtNum(thingBeauty(th))}`);
  parts.push(`値打ち${Math.round(thingValue(th.def, th.q, stuffOf(th)))}`);
  return parts.join('・');
}
const fmtNum = (v: number) => (Math.abs(v) >= 10 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));

/** 部屋の評価（見栄え・富・美しさ・広さ・清潔さ・役割） */
function RoomInfo({ game, i }: { game: Game; i: number }) {
  const w = game.world;
  const st = w.roomStatsAt(i);
  if (!st) return <p class="small muted">屋外 ・ このマスの美しさ {fmtNum(w.beautyAt(i))}</p>;
  const row = (label: string, v: string, tier: string) => (
    <div class="small">
      {label} <b>{v}</b> <span class="muted">{tier}</span>
    </div>
  );
  return (
    <div class="room-info">
      <h3>
        {ROOM_ROLE_NAME[st.role]} <span class="muted small">（{st.size}マス）</span>
      </h3>
      {row('見栄え', String(Math.floor(st.impressiveness)), tierLabel(IMPRESSIVE_TIERS, st.impressiveness))}
      <div class="cols">
        <div>
          {row('富', String(Math.round(st.wealth)), tierLabel(WEALTH_TIERS, st.wealth))}
          {row('美しさ', fmtNum(st.beauty), tierLabel(BEAUTY_TIERS, st.beauty))}
        </div>
        <div>
          {row('広さ', String(Math.floor(st.space)), tierLabel(SPACE_TIERS, st.space))}
          {row('清潔さ', st.cleanliness.toFixed(2), tierLabel(CLEAN_TIERS, st.cleanliness))}
        </div>
      </div>
    </div>
  );
}

const DES_NAME: Record<Designation, string> = { cut: '伐採', mine: '採掘', deconstruct: '解体', uninstall: '撤去（梱包）', deconduit: '魔導線解体', unfloor: '床を剥がす' };

function TileInfo({ game, x, y }: { game: Game; x: number; y: number }) {
  const w = game.world;
  const i = w.idx(x, y);
  const t = TERRAINS[w.map.get(x, y)];
  const main = w.mainAt(i), floor = w.floorAt(i), rug = w.rugAt(i), conduit = w.conduitAt(i);
  // 家具の下の絨毯（家具がなければ絨毯がマスの一番上）
  const rugDes = rug && w.designations.get(w.idx(rug.x, rug.y));
  // 複製: 建築メニューで今選べる物（材料で建てられて研究済み）なら同じ物を置く道具にする
  const dup = [main, rug, conduit, floor].find((th) => th && THING_BY_KEY[th.def].cost && !THING_BY_KEY[th.def].crafted && w.canBuild(th.def, stuffOf(th)));
  const item = w.items.get(i);
  const des = w.designations.get(i) ?? (main ? w.designations.get(w.idx(main.x, main.y)) : rugDes);
  const c = w.colonistAt(x, y);
  const zone = w.zoneAt(i);
  const act = (fn: () => void) => () => {
    fn();
    game.changed.emit();
  };
  const title = main ? thingName(main) : rug ? thingName(rug) : conduit ? thingName(conduit) : floor ? thingName(floor) : t.name;
  const filth = w.filth.get(i);
  return (
    <>
      <h2>{title}</h2>
      <p class="muted small">
        {t.name}{t.fertility ? `（肥沃度${t.fertility}）` : ''}{t.hp ? `（耐久度${Math.ceil(w.rockHpAt(i))}/${t.hp}）` : ''} ・ ({x}, {y}){zone ? ` ・ ${zone.name}` : ''}{w.inHome(i) ? ' ・ コロニーゾーン' : ''}{w.roofArea[i] === 1 ? ' ・ 屋根ゾーン' : w.roofArea[i] === 2 ? ' ・ 屋根取り外しゾーン' : ''} ・ {w.roomAt(i) ? '屋内' : '屋外'}{w.roof[i] ? `（${roofName(w, i)}）` : ''} {Math.round(w.tempAt(i))}℃ ・ {lightLabel(w.lightAt(i))}
      </p>
      {[main, rug, conduit, floor].filter(Boolean).map((th) => {
        const s = thingStatus(w, th!);
        const look = decorLine(th!);
        return s || look ? <p class="small">{thingName(th!)}：{[s, look].filter(Boolean).join(' ・ ')}</p> : null;
      })}
      {w.fires.map.has(i) && <p class="small neg">🔥 燃えている（勢い{Math.round(w.fires.map.get(i)!.size * 100)}%）{w.inHome(i) ? '・住人が消火に向かう' : '・コロニーゾーンの外なので消火しない'}</p>}
      {snowLevel(w.snow[i]) > 0 && <p class="small">❄ {SNOW_LEVEL_NAME[snowLevel(w.snow[i])]}（移動の速さ{Math.round((snowLevel(w.snow[i]) === 2 ? SNOW_SPEED.deep : SNOW_SPEED.thin) * 100)}%）</p>}
      {filth && <p class="small neg">汚れ：{FILTHS[filth.kind].name}（厚み{filth.n}）{w.inHome(i) ? '・掃除係が片づける' : '・コロニーゾーンの外なので掃除しない'}{w.roomAt(i) ? '' : '（屋外なので数日で消える）'}</p>}
      <RoomInfo game={game} i={i} />
      {item?.keep?.corpse && <CorpseInfoView game={game} i={i} s={item} />}
      {item && !item.keep?.corpse && (
        <p class="small">
          {stackName(item)}{ITEM_BY_KEY[item.def].mealTier ? `（${MEAL_TIER_NAME[ITEM_BY_KEY[item.def].mealTier!]}）` : ''} ×{item.count}
          {` ・ ${fmtKg(ITEM_BY_KEY[item.def].mass * item.count)}（1個${fmtKg(ITEM_BY_KEY[item.def].mass)}・1回で${carryLimit(item.def)}個まで運べる）`}
          {ITEM_BY_KEY[item.def].spoilDays && ` ・ ${freshness(w, i, item)}`}
          {item.keep?.fuel !== undefined && ` ・ ${ITEM_BY_KEY[fuelOf(THING_BY_KEY[unpackDef(item.def) ?? '']) ?? '']?.name ?? '燃料'} ${item.keep.fuel.toFixed(1)}`}
          {item.keep?.feed !== undefined && ` ・ 餌 ${Math.round(item.keep.feed)}`}
        </p>
      )}
      {item?.forbid && <p class="small neg">🚫 禁止中のアイテム（住人は持てない・運べない・使えない）</p>}
      {main?.forbid && <p class="small neg">🚫 禁止中の{main.def === 'door' ? 'ドア（住人・家畜は通れない）' : '設備（住人は使えない）'}</p>}
      {des && <p class="small">指定: {DES_NAME[des]}</p>}
      {rugDes && rugDes !== des && <p class="small">絨毯の指定: {DES_NAME[rugDes]}</p>}
      <div class="btn-row">
        {main && THING_BY_KEY[main.def].rotatable && (
          <button class="btn ghost" onClick={act(() => !w.rotateThing(main) && game.addLog('回した先に空きがないため回せません'))}>
            ↻ 回す（{main.def === 'bed' ? `枕：${DIR_NAME[((main.rot ?? 0) + 2) % 4]}` : THING_BY_KEY[main.def].size ? `横${footprint(main.def, main.rot)[0]}×縦${footprint(main.def, main.rot)[1]}` : `向き：${DIR_NAME[main.rot ?? 0]}`}）
          </button>
        )}
        {dup && (
          <button class="btn ghost" onClick={() => game.setTool({ kind: 'build', def: dup.def, rot: THING_BY_KEY[dup.def].rotatable ? dup.rot ?? 0 : undefined, ...(hasStuff(dup.def) ? { stuff: stuffOf(dup) } : {}) })}>
            ⧉ 複製
          </button>
        )}
        {main && w.canReinstall(main) && (
          <button class="btn ghost" onClick={() => game.setTool({ kind: 'build', def: main.def, rot: main.rot ?? 0, moveId: main.id })}>
            ⇄ {w.reinstallOf(main.id) ? '行き先を変える' : '再設置'}
          </button>
        )}
        {main?.craft && !main.bp && (
          <button class="btn danger" onClick={act(() => w.cancelCraft(main))}>作業を中止</button>
        )}
        {main && w.reinstallOf(main.id) && (
          <button class="btn danger" onClick={act(() => w.cancelBlueprint(w.reinstallOf(main.id)!))}>再設置をやめる</button>
        )}
        {main && ['plant', 'crop'].includes(THING_BY_KEY[main.def].category) && !des && (
          <button class="btn" onClick={act(() => w.designate('cut', x, y))}>伐採する</button>
        )}
        {t.minable && !des && <button class="btn" onClick={act(() => w.designate('mine', x, y))}>採掘する</button>}
        {((main && !main.bp && !['plant', 'crop'].includes(THING_BY_KEY[main.def].category)) || (rug && !rug.bp) || (conduit && !conduit.bp)) && !des && (
          <>
            {(main ?? rug) && w.canReinstall((main ?? rug)!) && <button class="btn" onClick={act(() => w.designate('uninstall', x, y))}>撤去する（梱包）</button>}
            <button class="btn ghost" onClick={act(() => w.designate('deconstruct', x, y))}>解体する</button>
          </>
        )}
        {conduit && !conduit.bp && (main || rug) && !des && <button class="btn ghost" onClick={act(() => w.designate('deconduit', x, y))}>魔導線を解体</button>}
        {floor && !floor.bp && !des && <button class="btn ghost" onClick={act(() => w.designate('unfloor', x, y))}>床を剥がす</button>}
        {main && rug && !rug.bp && !rugDes && (
          <>
            {w.canReinstall(rug) && <button class="btn" onClick={act(() => w.designateThing(rug, 'uninstall'))}>絨毯を撤去（梱包）</button>}
            <button class="btn ghost" onClick={act(() => w.designateThing(rug, 'deconstruct'))}>絨毯を解体</button>
          </>
        )}
        {item && unpackDef(item.def) && (
          <button class="btn" onClick={() => game.setTool({ kind: 'build', def: unpackDef(item.def)!, pack: true, stuff: itemStuff(item) })}>設置する</button>
        )}
        {(des || main?.bp || rug?.bp || floor?.bp || conduit?.bp) && <button class="btn danger" onClick={act(() => w.cancelAt(x, y))}>取り消し</button>}
        {item && (
          <button class={`btn ${item.forbid ? '' : 'ghost'}`} onClick={act(() => setItemForbid(w, i, !item.forbid))}>
            {item.forbid ? '✓ 禁止を解除' : '🚫 アイテムを禁止'}
          </button>
        )}
        {main && w.canForbid(main) && (
          <button class={`btn ${main.forbid ? '' : 'ghost'}`} onClick={act(() => setThingForbid(w, main, !main.forbid))}>
            {main.forbid ? '✓ 禁止を解除' : main.def === 'door' ? '🚫 ドアを禁止' : '🚫 設備を禁止'}
          </button>
        )}
        {main?.def === 'bed' && !main.bp && (
          <button
            class="btn"
            onClick={act(() => {
              main.prisoner = !main.prisoner;
              main.ownerId = undefined;
            })}
          >
            {main.prisoner ? '住人用に戻す' : '捕虜用にする'}
          </button>
        )}
        {main && !main.bp && THING_BY_KEY[main.def].workbench && (
          <button class="btn" onClick={() => game.openTargets(THING_BY_KEY[main.def].workbench!)}>📋 生産管理</button>
        )}
        {main && !main.bp && THING_BY_KEY[main.def].researchBench && (
          <button class="btn" onClick={() => game.openModal('research')}>🔬 研究ツリー</button>
        )}
        {c && <button class="btn" onClick={() => game.select({ kind: 'colonist', id: c.id })}>{c.name} を選択</button>}
      </div>
      {item && !item.forbid && w.colonists.some((o) => !o.downed) && (
        <label class="small row-between">
          <span>🤲 拾わせる（持ち物に入れる）</span>
          <select
            value=""
            onChange={(e) => {
              const el = e.target as HTMLSelectElement;
              const o = w.colonists.find((p) => p.id === Number(el.value));
              el.value = '';
              if (!o) return;
              const why = orderPickup(o, w, i);
              game.addLog(why ? `${o.name}: ${why}` : `${o.name}が${stackName(item)}を拾いに行く`);
              game.changed.emit();
            }}
          >
            <option value="">住人を選ぶ</option>
            {w.colonists.filter((o) => !o.downed).map((o) => (
              <option value={String(o.id)}>{o.name}</option>
            ))}
          </select>
        </label>
      )}
      {main?.def === 'bed' && !main.bp && !main.prisoner && w.colonists.length > 0 && (
        <label class="small row-between">
          <span>持ち主</span>
          <select
            value={String(bedOwner(w, main)?.id ?? '')}
            onChange={(e) => {
              const v = (e.target as HTMLSelectElement).value;
              assignBed(w, main, v ? Number(v) : undefined);
              game.changed.emit();
            }}
          >
            <option value="">なし</option>
            {w.colonists.map((o) => (
              <option value={String(o.id)}>{o.name}</option>
            ))}
          </select>
        </label>
      )}
      {main?.def === 'grave' && !main.bp && !main.buried && <CorpsePicker game={game} mode="bury" grave={main.id} />}
      {main && THING_BY_KEY[main.def].crematorium && !main.bp && <CorpsePicker game={game} mode="cremate" />}
      {zone && <ZonePanel game={game} zone={zone} />}
    </>
  );
}

/** インベントリ（持ち物）。住人は1つずつ下ろせる */
function InvView({ game, u, kg, drop }: { game: Game; u: HasInv & { x: number; y: number }; kg?: number; drop?: boolean }) {
  const inv = invOf(u);
  if (!inv.length && !u.carry && kg === undefined) return null;
  const tag = (s: ItemStack) => (s.stolen ? '（奪った物）' : s.pinned ? '（拾わせた物）' : '');
  return (
    <div class="inv">
      <h3>
        持ち物 <span class="muted small">{kg !== undefined ? `${fmtKg(invMass(u))} / ${fmtKg(kg)}` : fmtKg(invMass(u))}</span>
      </h3>
      {u.carry && (
        <ul class="inv-list">
          <li>
            <img class="ricon" src={itemIcon(u.carry.def)} alt="" />
            <span class="grow">
              {stackName(u.carry)}×{u.carry.count}
              <span class="muted small">（手に持っている）</span>
            </span>
          </li>
        </ul>
      )}
      {!inv.length && !u.carry && <p class="muted small">なし（運搬した物・作った物はここに入れて備蓄所へ運び、料理を2食まで持ち歩きます）</p>}
      <ul class="inv-list">
        {inv.map((s, k) => (
          <li>
            <img class="ricon" src={itemIcon(s.def)} alt="" />
            <span class="grow">
              {stackName(s)}×{s.count}
              <span class="muted small">{tag(s)}{!s.pinned && !s.stolen && isKitFood(s.def) ? '（食料）' : ''}</span>
            </span>
            {drop && (
              <button class="btn ghost small-btn" onClick={() => (invDrop(game.world, u, k), game.world.version++, game.changed.emit())}>
                下ろす
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 死体の呼び名（状態つき） */
export function corpseLabel(s: ItemStack): string {
  const k = s.keep!.corpse!;
  const st = corpseStage(k.rot);
  const base = k.name ? `${k.name}の${ITEM_BY_KEY[s.def].corpse?.kind === 'human' ? '' : `${corpseName(s.def)}の`}` : `${corpseName(s.def)}の`;
  return st === 'bones' ? `${base}白骨` : `${st === 'rotten' ? '腐った' : ''}${base}死体`;
}

/** 死体の詳細と、火葬・埋葬の指示 */
function CorpseInfoView({ game, i, s }: { game: Game; i: number; s: ItemStack }) {
  const w = game.world;
  const k = s.keep!.corpse!;
  const cd = ITEM_BY_KEY[s.def].corpse!;
  const st = corpseStage(k.rot);
  const rate = w.spoilRate(i);
  const next = st === 'fresh' ? CORPSE_ROT_DAYS - k.rot : st === 'rotten' ? CORPSE_BONES_DAYS - k.rot : 0;
  const when = st === 'bones' ? '' : rate <= 0 ? '・冷凍（凍っていて傷まない）' : `${rate < 1 ? '・冷蔵' : ''}・あと約${next < 1 ? `${Math.max(1, Math.round((next / rate) * 24))}時間` : `${Math.round(next / rate)}日`}で${st === 'fresh' ? '腐る' : '白骨になる'}`;
  const hasCrem = [...w.things.values()].some((th) => THING_BY_KEY[th.def].crematorium && !th.bp);
  const graves = freeGraves(w).length;
  const set = (order?: 'cremate' | 'bury') => () => {
    if (order) k.order = order;
    else delete k.order;
    delete k.grave;
    game.changed.emit();
  };
  return (
    <>
      <p class="small">
        {corpseLabel(s)} ・ {fmtKg(ITEM_BY_KEY[s.def].mass)} ・ 死後{k.rot < 1 ? `${Math.max(1, Math.round(k.rot * 24))}時間` : `${Math.floor(k.rot)}日`}
        {when}
      </p>
      <p class="small muted">
        {st === 'fresh' ? `新鮮なうちは解体場で${ITEM_BY_KEY[cd.item].name}（約${cd.meat * BUTCHER_MEAT_MULT}個）${cd.leather ? `と${ITEM_BY_KEY[cd.leather].name}（約${cd.leatherCount * BUTCHER_MEAT_MULT}個）` : ''}に${cd.kind === 'human' ? '。人の死体の解体は生産管理で注文' : ''}` : '腐った死体・白骨は解体できない'}
        {cd.kind === 'human' && `・近く（${CORPSE_SIGHT}マス・同じ部屋）で見た入植者の気分が下がる${st === 'fresh' ? '' : '（腐乱・白骨はより重い）'}`}
        {k.order === 'cremate' && '・火葬の指示あり'}
        {k.order === 'bury' && `・埋葬の指示あり${k.grave ? '（お墓を指定）' : ''}`}
      </p>
      <div class="btn-row">
        {k.order !== 'cremate' && (
          <button class="btn" disabled={!hasCrem} onClick={set('cremate')}>🔥 火葬する</button>
        )}
        {k.order !== 'bury' && (
          <button class="btn" disabled={!graves} onClick={set('bury')}>⚰ 埋葬する</button>
        )}
        {k.order && <button class="btn danger" onClick={set()}>指示を取り消す</button>}
      </div>
      {!hasCrem && !graves && !k.order && <p class="small muted">火葬場かお墓を建てると、火葬・埋葬を指示できます</p>}
    </>
  );
}

/** お墓・火葬場から死体を選ぶ（マップ上の指示のない死体） */
function CorpsePicker({ game, mode, grave }: { game: Game; mode: 'bury' | 'cremate'; grave?: number }) {
  const w = game.world;
  const pending = [...w.items.entries()].find(([, s]) => mode === 'bury' && s.keep?.corpse?.grave === grave);
  const list = [...w.items.entries()].filter(([, s]) => s.keep?.corpse && !s.keep.corpse.order);
  if (pending) return <p class="small">⚰ {corpseLabel(pending[1])}を埋葬する予定（運搬係が運んでくる）</p>;
  return (
    <div class="corpse-pick">
      <h3>{mode === 'bury' ? 'ここに埋葬する死体' : '火葬する死体'}</h3>
      {!list.length && <p class="small muted">指示を待っている死体はありません</p>}
      <ul class="recipes">
        {list.slice(0, 12).map(([, s]) => (
          <li>
            <div class="grow small">{corpseLabel(s)}</div>
            <button
              class="btn"
              onClick={() => {
                const k = s.keep!.corpse!;
                k.order = mode;
                if (grave) k.grave = grave;
                game.changed.emit();
              }}
            >
              {mode === 'bury' ? '埋葬' : '火葬'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 次のLvまでの経験値（小さな横棒） */
function XpBar({ ratio }: { ratio: number }) {
  const pct = Math.max(0, Math.min(100, Math.floor(ratio * 100)));
  return (
    <span title={`次のLvまで ${pct}%`} style={{ display: 'inline-block', width: '22px', height: '4px', margin: '0 4px 2px', verticalAlign: 'middle', background: '#0002', borderRadius: '2px', overflow: 'hidden' }}>
      <span style={{ display: 'block', width: `${pct}%`, height: '100%', background: '#d9822b' }} />
    </span>
  );
}
