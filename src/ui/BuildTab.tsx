import { Sheet } from './Sheet';
import { NIGHT_LIGHT_SHARE } from '../sim/world';
import { workLabel } from '../data/work';
import type { Game, Tool } from '../game';
import { useState } from 'preact/hooks';
import { AETHER_REACH, BUILDABLE, BUILD_CATS, DIR_NAME, THING_BY_KEY, baseBeauty, buildCat, footprint, fuelsOf, hasStuff, maxHp, thingName, thingWork, type ThingDef } from '../data/things';
import { STUFF_BY_KEY, STUFF_GROUP_BY_KEY, isStuffGroup, stuffGroupOf } from '../data/stuff';

/** 置く前の燃料・エーテルの見込み（明かりは屋外なら夜だけ） */
function energyText(d: ThingDef): string | null {
  if (d.reactor) return `燃料：${ITEM_BY_KEY[d.reactor.fuel].name}（最大${d.reactor.max}）・${d.reactor.output}Etを供給（全力で1日${d.reactor.perDay}個。負荷に比例）`;
  if (d.layer === 'conduit') return `魔力炉とつないで魔力網を広げる（壁や家具の下にも置ける）。網から${AETHER_REACH}マス以内の設備にエーテルが届く`;
  if (d.et) return `必要エーテル ${d.et}Et（魔力網から${AETHER_REACH}マス以内に置く）${d.magic?.effect === 'light' ? '・屋外は夜だけ' : d.magic?.effect === 'climate' ? '・部屋の中で動く' : ''}`;
  const m = d.magic;
  if (!m?.fuel || !m.perDay) return null;
  const fuel = `燃料：${fuelsOf(d).map((k) => ITEM_BY_KEY[k].name).join('か')} 1日`;
  if (m.effect === 'light') return `${fuel}約${Math.round(m.perDay * NIGHT_LIGHT_SHARE * 10) / 10}個（屋外・夜だけ）〜${m.perDay}個（部屋の中）`;
  return `${fuel}${m.perDay}個`;
}
import { buildIcon, itemIcon, miscIcon } from '../view/art/icons';
import type { World } from '../sim/world';
import { CatLayout, useCat } from './CatLayout';
import { ITEMS, ITEM_BY_KEY, unpackDef } from '../data/items';
import { TEMPLATES } from '../data/templates';
import { ZONE_KIND_NAME } from '../sim/zones';
import { RESEARCH_BY_KEY } from '../data/research';
import { ROOF_SUPPORT_RANGE } from '../sim/roof';

function toolName(t: Tool): string {
  switch (t.kind) {
    case 'build': return `${THING_BY_KEY[t.def] ? thingName({ def: t.def, stuff: t.stuff }) : ''}${t.moveId ? 'の再設置' : t.pack ? 'を設置' : ''}`;
    case 'designate': return { cut: '伐採指定', mine: '採掘指定', deconstruct: '解体指定', uninstall: '撤去指定', deconduit: '魔導線解体', unfloor: '床を剥がす' }[t.type];
    case 'cancel': return '指定の取り消し';
    case 'zone': return t.zone === 'clear' ? 'ゾーン削除' : `${ZONE_KIND_NAME[t.zone]}${t.extend ? 'の拡張' : ''}`;
    case 'template': return TEMPLATES.find((x) => x.key === t.key)?.name ?? '';
    case 'home': return t.on ? 'コロニーゾーンの拡張' : 'コロニーゾーンの縮小';
    case 'roof': return `${t.area === 1 ? '屋根ゾーン' : '屋根取り外しゾーン'}の${t.on ? '拡張' : '削除'}`;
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
  a?.kind === 'build' && b.kind === 'build' ? a.def === b.def && !!a.pack === !!b.pack && !a.moveId && (!a.pack || a.stuff === b.stuff) : JSON.stringify(a) === JSON.stringify(b);

type Card = { t: Tool; label: string; icon: string; sub?: string; lock?: string; /** 必要な建設スキル */ skill?: number };
const matName = (k: string) => (isStuffGroup(k) ? STUFF_GROUP_BY_KEY[k].name : ITEM_BY_KEY[k]?.name ?? k);
const costText = (cost?: Record<string, number>) => Object.entries(cost ?? {}).map(([k, n]) => `${matName(k)}${n}`).join(' ');

/** カテゴリ（名前だけ）→ そのカテゴリの設置物（アイコン・名前・素材のカード） */
const CATEGORIES: { key: string; name: string; cards: (w: World) => Card[] }[] = [
  {
    key: 'orders', name: '指定',
    cards: () => [
      { t: { kind: 'designate', type: 'cut' }, label: '伐採', icon: miscIcon('cut'), sub: '木や作物を切る' },
      { t: { kind: 'designate', type: 'mine' }, label: '採掘', icon: miscIcon('mine'), sub: '岩山を掘る' },
      { t: { kind: 'designate', type: 'uninstall' }, label: '撤去', icon: miscIcon('uninstall'), sub: '家具を梱包する' },
      { t: { kind: 'designate', type: 'deconstruct' }, label: '解体', icon: miscIcon('deconstruct'), sub: '材料が半分戻る（床は剥がさない）' },
      { t: { kind: 'designate', type: 'deconduit' }, label: '魔導線解体', icon: miscIcon('deconduit'), sub: '魔導線だけを解体' },
      { t: { kind: 'designate', type: 'unfloor' }, label: '床を剥がす', icon: miscIcon('unfloor'), sub: '床だけを剥がす' },
      { t: { kind: 'cancel' }, label: '取消', icon: miscIcon('cancel'), sub: '指定・建設予定' },
    ],
  },
  ...BUILD_CATS.map((c) => ({
    key: c.key, name: c.name,
    cards: () => BUILDABLE.filter((b) => buildCat(b) === c.key).map((b): Card => ({
      t: { kind: 'build', def: b.key }, label: b.name, icon: buildIcon(b.key), sub: costText(b.cost) || '材料なし', lock: b.research, skill: b.skill,
    })),
  })),
  {
    key: 'packs', name: '梱包家具',
    cards: (w) => ITEMS.filter((it) => unpackDef(it.key)).flatMap((it): Card[] => {
      const def = unpackDef(it.key)!;
      return w.packStuffs(def).map(([stuff, n]) => ({ t: { kind: 'build', def, pack: true, stuff }, label: thingName({ def, stuff }), icon: itemIcon(it.key, stuff), sub: `${n}個` }));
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
      { t: { kind: 'roof', area: 1, on: true }, label: '屋根ゾーン', icon: miscIcon('roof'), sub: '屋根を張る' },
      { t: { kind: 'roof', area: 1, on: false }, label: '屋根ゾーン削除', icon: miscIcon('roofClear') },
      { t: { kind: 'roof', area: 2, on: true }, label: '屋根取り外しゾーン', icon: miscIcon('unroof'), sub: '屋根を外す' },
      { t: { kind: 'roof', area: 2, on: false }, label: '屋根取り外しゾーン削除', icon: miscIcon('unroofClear') },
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
  // 材質を選ぶシート（材質のある設置物のカードを押したとき）
  const [stuffFor, setStuffFor] = useState<string | null>(null);
  const tap = (c: Card, on: boolean) => {
    if (on) return game.setTool(null);
    if (c.t.kind === 'build' && !c.t.pack && hasStuff(c.t.def)) return setStuffFor(c.t.def);
    game.setTool(c.t);
  };
  return (
    <CatLayout cats={CATEGORIES} active={cat?.key ?? null} onPick={pick} top={<ToolBanner game={game} />}>
      {!cat && <p class="muted small">左のカテゴリを選ぶと、置けるものが表示されます</p>}
      {cat && (
        <div class="bcards">
          {cat.cards(w).map((c) => {
            const locked = !!c.lock && !w.isResearched(c.lock);
            const on = same(tool, c.t);
            return (
              <button class={`bcard ${on ? 'on' : ''} ${locked ? 'locked' : ''}`} disabled={locked} onClick={() => tap(c, on)}>
                <img src={c.icon} alt="" />
                {!!c.skill && <i class={`bskill ${w.bestSkill('construction') < c.skill ? 'warn' : ''}`}>Lv{c.skill}</i>}
                <span class="bname">{c.label}</span>
                <small>{locked ? `🔒${RESEARCH_BY_KEY[c.lock!].name}` : c.sub ?? ''}</small>
              </button>
            );
          })}
        </div>
      )}
      {stuffFor && <StuffSheet game={game} def={stuffFor} onClose={() => setStuffFor(null)} />}
    </CatLayout>
  );
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** 材質を選ぶシート: 素材ごとの在庫・耐久・美しさ・工数。選ぶと設置モードへ */
export function StuffSheet({ game, def, onClose }: { game: Game; def: string; onClose: () => void }) {
  const w = game.world;
  const d = THING_BY_KEY[def];
  const g = stuffGroupOf(d.cost)!;
  const need = d.cost![g];
  const cur = game.tool?.kind === 'build' && game.tool.def === def ? game.tool.stuff : undefined;
  const pref = cur ?? game.stuffPref[def] ?? d.stuff;
  const pick = (stuff: string) => {
    game.setStuffPref(def, stuff);
    const t = game.tool;
    game.setTool({ kind: 'build', def, stuff, ...(t?.kind === 'build' && t.def === def && t.rot ? { rot: t.rot } : {}) });
    onClose();
  };
  return (
    <Sheet>
    <div class="modal-back" onClick={onClose}>
      <div class="modal stuff-sheet" onClick={(e) => e.stopPropagation()}>
        <h3>{d.name}の材質</h3>
        <p class="small muted">{STUFF_GROUP_BY_KEY[g].name}から1種類を{need}個（ほかの材料：{costText(Object.fromEntries(Object.entries(d.cost!).filter(([k]) => k !== g))) || 'なし'}）</p>
        <div class="stuff-list">
          {STUFF_GROUP_BY_KEY[g].members.map((m) => {
            const lock = d.stuffResearch?.[m];
            const locked = !!lock && !w.isResearched(lock);
            const have = w.countIngredient(m);
            const hp = maxHp(def, m);
            return (
              <button class={`stuff-row ${m === pref ? 'on' : ''}`} disabled={locked} onClick={() => pick(m)}>
                <span class="stuff-swatch" style={{ background: STUFF_BY_KEY[m].color[0], borderColor: STUFF_BY_KEY[m].color[1] }} />
                <span class="stuff-name">
                  <b>{ITEM_BY_KEY[m].name}</b>
                  <small class={have < need ? 'warn' : 'muted'}>在庫 {have}</small>
                </span>
                <small class="stuff-stats">
                  {locked
                    ? `🔒${RESEARCH_BY_KEY[lock!].name}`
                    : [hp ? `耐久${hp}` : '', d.beauty !== undefined ? `美しさ${r1(baseBeauty(def, m))}` : '', workLabel(thingWork(def, m))].filter(Boolean).join('・')}
                </small>
              </button>
            );
          })}
        </div>
        <button class="btn" onClick={onClose}>やめる</button>
      </div>
    </div>
    </Sheet>
  );
}

/** 必要な建設スキル（足りる住人がいなければ警告） */
function SkillNote({ game, def }: { game: Game; def: string }) {
  const need = THING_BY_KEY[def].skill ?? 0;
  if (!need) return null;
  const best = game.world.bestSkill('construction');
  return <span class={`small ${best < need ? 'warn' : ''}`}> ・ 建設Lv{need}以上{best < need ? `（建てられる住人がいない：最高Lv${best}）` : ''}</span>;
}

/** 道具を選んでいるときの帯（何を置くか・向き・確定・終了） */
export function ToolBanner({ game }: { game: Game }) {
  const tool = game.tool;
  const [sheet, setSheet] = useState<string | null>(null);
  return (
    <>
      {sheet && <StuffSheet game={game} def={sheet} onClose={() => setSheet(null)} />}
      {tool && (
        <div class="tool-banner">
          <div>
            <b>{toolName(tool)}</b>
            {tool.kind === 'build' && !tool.pack && !tool.moveId && <span class="small"> {workLabel(thingWork(tool.def, tool.stuff))}</span>}
            {tool.kind === 'build' && !tool.pack && !tool.moveId && <SkillNote game={game} def={tool.def} />}
            {tool.kind === 'build' && energyText(THING_BY_KEY[tool.def]) && <span class="small"> ・ {energyText(THING_BY_KEY[tool.def])}</span>}
            <div class="small">
              {tool.kind === 'build' && game.pending
                ? (game.pendingProblem() ? `⚠ ${game.pendingProblem()}` : 'もう一度タップか「置く」で確定（別の所をタップで移動）')
                : tool.kind === 'template'
                  ? 'マップをタップで配置'
                : tool.kind === 'home'
                  ? `なぞって${tool.on ? '広げる' : '外す'}（中は掃除・修理する。建築やゾーンを置くと自動で広がる）`
                : tool.kind === 'roof'
                  ? tool.area === 1
                    ? tool.on ? `なぞって広げる（住人が屋根を張る。壁・扉・柱・岩山から屋根をつないで${ROOF_SUPPORT_RANGE}マスまで。壁で囲むと自動で置かれる）` : 'なぞって屋根ゾーンを消す（張った屋根はそのまま）'
                    : tool.on ? 'なぞって広げる（住人が屋根を外す。崩れないよう外側から外し、崩落が起きる所は外さない。厚い岩盤は外せない）' : 'なぞって屋根取り外しゾーンを消す'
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
          {tool.kind === 'build' && !tool.pack && !tool.moveId && hasStuff(tool.def) && (
            <button class="btn small-btn ghost" onClick={() => setSheet(tool.def)}>
              材質：{ITEM_BY_KEY[tool.stuff ?? THING_BY_KEY[tool.def].stuff!]?.name}
            </button>
          )}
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
