import { useState } from 'preact/hooks';
import type { Game } from '../game';
import { APPAREL, TIER_RESEARCH, type ApparelTier } from '../data/apparel';
import { GEAR, GEAR_BY_KEY, canWear, slotsOf, type GearDef } from '../data/gear';
import { ITEM_BY_KEY } from '../data/items';
import { RESEARCH_BY_KEY } from '../data/research';
import { comfortRange, emptyGear, putOn } from '../sim/apparel';
import type { Colonist } from '../sim/types';
import { colonistApparel } from '../view/art/dress';
import { OUTFITS } from '../view/art/textures';
import type { PawnOpt } from '../view/art/pawn';
import { PawnImg } from './PawnImg';

const CATS: { key: string; name: string; test: (d: GearDef) => boolean }[] = [
  { key: 'under', name: '下着', test: (d) => d.slot === 'under' },
  { key: 'head', name: '頭', test: (d) => d.slot === 'head' },
  { key: 'top', name: '上', test: (d) => d.slot === 'top' && !d.covers },
  { key: 'bottom', name: '下', test: (d) => d.slot === 'bottom' },
  { key: 'whole', name: '上下', test: (d) => !!d.covers },
  { key: 'acc', name: '装飾品', test: (d) => d.slot === 'accessory' && APPAREL.some((a) => a.key === d.key) },
  { key: 'armor', name: '防具', test: (d) => d.slot === 'armor' },
];
const TIER_NAME: Record<ApparelTier, string> = { simple: '簡素', complex: '複雑', special: '特別' };
const DIRS: PawnOpt[] = [{}, { dir: 'back' }, { dir: 'side' }];
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** 衣服カタログ（確認用）: すべての衣服を 正面・後ろ・横 で。住人をモデルにでき、そのまま着せられる */
export function ApparelModal({ game }: { game: Game }) {
  const w = game.world;
  const [cat, setCat] = useState('whole');
  const [modelId, setModelId] = useState(w.colonists[0]?.id ?? 0);
  const [, bump] = useState(0);
  const close = () => game.openModal(null);
  const model = w.colonists.find((c) => c.id === modelId) ?? w.colonists[0];
  if (!model) return null;
  const outfit = OUTFITS[(Math.imul(model.id, 2654435761) >>> 0) % OUTFITS.length];
  const fem = model.gender === 'female' || (model.gender === 'none' && model.look.fem);

  /** 見本: 下着＋足りない枠はふつうの服で埋めて、その服を着せた姿 */
  const dressed = (def: string): Colonist => {
    const d = GEAR_BY_KEY[def];
    const c = { ...model, gear: emptyGear(), drafted: d.slot === 'armor' } as Colonist;
    const slots = slotsOf(d);
    const base = d.slot === 'under' ? [] : [fem ? 'underF' : 'underM'];
    if (d.slot !== 'under') {
      if (!slots.includes('top')) base.push(fem ? 'blouse' : 'dressshirt');
      if (!slots.includes('bottom')) base.push(fem ? 'skirt' : 'pants');
    }
    for (const k of [...base, def]) putOn(c, { def: k, q: 0 });
    return c;
  };
  const wearNow = (def: string) => {
    putOn(model, { def, q: 0 }); // デバッグ: 脱いだ服は消える
    game.changed.emit();
    bump((n) => n + 1);
  };
  const list = GEAR.filter(CATS.find((x) => x.key === cat)!.test);
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal looks" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>衣服カタログ</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <h3>モデル</h3>
        <div class="tools">
          {w.colonists.map((c) => (
            <button class={`tool ${c.id === model.id ? 'on' : ''}`} onClick={() => setModelId(c.id)}>{c.name}</button>
          ))}
        </div>
        <p class="muted small">
          {model.name}（{fem ? '女性' : '男性'}）の今の快適温度 {comfortRange(model).join('〜')}℃。「着せる」でその場で着替えます（デバッグ用。脱いだ服は消えます）。
        </p>
        <div class="tools">
          {CATS.map((x) => (
            <button class={`tool ${cat === x.key ? 'on' : ''}`} onClick={() => setCat(x.key)}>{x.name}</button>
          ))}
        </div>
        {list.map((d) => {
          const a = APPAREL.find((x) => x.key === d.key);
          const ok = canWear(d, model.gender);
          const c = ok ? dressed(d.key) : null;
          const art = c && { look: c.look, species: c.species, outfit, apparel: colonistApparel(c, outfit) };
          const info = [
            a && `${TIER_NAME[a.tier]}（${RESEARCH_BY_KEY[TIER_RESEARCH[a.tier]]?.name}）`,
            d.cold ? `耐寒${signed(d.cold)}` : '',
            d.heat ? `耐暑${signed(d.heat)}` : '',
            d.armor ? `防御${Math.round(d.armor * 100)}%` : '',
            d.magicMult ? `魔法+${Math.round((d.magicMult - 1) * 100)}%` : '',
            d.fancy ? 'ハレの日' : '',
            d.sex ? (d.sex === 'female' ? '女性用' : '男性用') : '共用',
            a && Object.entries(a.cost).map(([k, n]) => `${ITEM_BY_KEY[k]?.name ?? k}${n}`).join('・'),
          ].filter(Boolean).join('・');
          const worn = Object.values(model.gear).some((g) => g?.def === d.key);
          return (
            <div class="look-row">
              {art ? DIRS.map((o) => <PawnImg art={art} opt={o} scale={1.6} />) : <div class="muted small">（{model.name}は着られない）</div>}
              <div class="small">
                <b>{d.name}</b>
                <br />
                {info}
                {d.slot === 'armor' && <><br /><span class="muted">絵は徴兵中だけ</span></>}
                <br />
                {ok && (
                  <button class="btn small-btn" disabled={worn} onClick={() => wearNow(d.key)}>
                    {worn ? '着ている' : '着せる'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
