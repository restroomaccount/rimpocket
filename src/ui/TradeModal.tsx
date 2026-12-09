import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game';
import { FACTION_BY_KEY, goodwillLabel, itemValue } from '../data/factions';
import { ITEMS, ITEM_BY_KEY, itemStuff, stackName } from '../data/items';
import { TICKS_PER_HOUR } from '../core/time';
import { GIFT_CAP, buy, buyPrice, gift, giftGain, haggle, negotiatorOf, sell, sellPrice, sendNegotiator, silverAvailable, tradeStock, traderSilver, type Visitor } from '../sim/visitors';
import type { World } from '../sim/world';
import { addThought } from '../sim/colonist';

type Mode = 'buy' | 'sell' | 'gift';

const ITEM_INDEX = Object.fromEntries(ITEMS.map((d, i) => [d.key, i])) as Record<string, number>;

/** 備蓄所にある（予約されていない）品物を種類・品質ごとにまとめる */
function storedList(w: World): { def: string; q: number; count: number; stuff?: string; keep?: { stuff?: string } }[] {
  const m = new Map<string, { def: string; q: number; count: number; stuff?: string; keep?: { stuff?: string } }>();
  for (const [i, s] of w.items) {
    if (!w.isStockpile(i) || s.def === 'silver' || s.keep?.corpse || w.reservations.has(`item:${i}`)) continue;
    const stuff = itemStuff(s);
    const k = `${s.def}:${s.q ?? 0}:${stuff ?? ''}`;
    const e = m.get(k) ?? { def: s.def, q: s.q ?? 0, count: 0, ...(stuff ? { stuff, keep: { stuff } } : {}) };
    e.count += s.count;
    m.set(k, e);
  }
  // 並びは種類（定義順）→品質で固定。マップ上の置き場所の順に左右されないように
  const order = ['material', 'ingredient', 'meal', 'gear', 'furniture'];
  const rank = (s: { def: string }) => order.indexOf(ITEM_BY_KEY[s.def].group) * 10000 + ITEM_INDEX[s.def];
  return [...m.values()].sort((a, b) => rank(a) - rank(b) || a.q - b.q);
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function TradeModal({ game }: { game: Game }) {
  const w = game.world;
  const v = w.visitors.find((x) => x.id === game.tradeVisitorId);
  const [mode, setMode] = useState<Mode>('buy');
  const [msg, setMsg] = useState('');
  const close = () => game.openModal(null);
  if (!v || v.state === 'leave') {
    return (
      <div class="modal-back" onClick={close}>
        <div class="modal" onClick={(e) => e.stopPropagation()}>
          <p>行商人は帰ってしまった。</p>
          <button class="btn" onClick={close}>閉じる</button>
        </div>
      </div>
    );
  }
  const neg = negotiatorOf(w, v);
  if (!v.negotiating || !neg) return <TradeStartModal game={game} />;
  const f = FACTION_BY_KEY[v.faction];
  const gw = goodwillLabel(w.goodwill(v.faction));
  const run = (err: string | null, ok: string) => {
    setMsg(err ?? ok);
    if (!err && mode !== 'gift') for (const c of w.colonists) if (!c.thoughts.some((t) => t.key === 'shopping')) addThought(c, w, 'shopping');
    w.version++;
    game.changed.emit();
  };
  const hours = Math.max(0, Math.ceil((v.leaveAt - w.tick) / TICKS_PER_HOUR));
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>
            {v.name} <span class="muted small">{f.name}の行商人</span>
          </h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <p class="small">
          <span style={{ color: gw.color, fontWeight: 700 }}>{gw.label}（{w.goodwill(v.faction)}）</span>
          <span class="muted"> ・ あと{hours}時間ほど滞在</span>
        </p>
        <p class="small">
          交渉役：<b>{neg.name}</b>（社交Lv{neg.skills.social.level}・{haggleText(w, v)}）
        </p>
        <div class="trade-wallet">
          <span>🪙 こちら <b>{silverAvailable(w)}</b></span>
          <span>行商人 <b>{traderSilver(w, v)}</b></span>
        </div>
        <div class="seg">
          {(['buy', 'sell', 'gift'] as Mode[]).map((m) => (
            <button class={mode === m ? 'on' : ''} onClick={() => (setMode(m), setMsg(''))}>
              {{ buy: '買う', sell: '売る', gift: '贈る' }[m]}
            </button>
          ))}
        </div>
        {msg && <p class="small trade-msg">{msg}</p>}
        {mode === 'buy' && <BuyList w={w} v={v} run={run} />}
        {mode !== 'buy' && <StoreList key={mode} w={w} v={v} mode={mode} run={run} />}
        <p class="muted small">
          {mode === 'buy' && '買った品物と売上の銀貨は行商人の足元に置かれ、運搬係が備蓄所へ運びます。代金はマップ上の銀貨から払います。'}
          {mode === 'sell' && '売れるのは備蓄所にある品物だけです。友好度が高いほど高く売れます。'}
          {mode === 'gift' && `贈り物で友好度が上がります（この滞在であと+${Math.max(0, GIFT_CAP - v.gifted)}まで）。${f.key === 'tsukimi' ? '月見の里は料理を特に喜びます。' : ''}`}
        </p>
      </div>
    </div>
  );
}

/** 取引の1行（品物と、個数のカウンター・合計・確定ボタン） */
interface Row {
  key: string;
  def: string;
  q: number;
  stuff?: string;
  name: string;
  /** 在庫・備蓄の数 */
  have: number;
  /** 一度に取引できる最大（銀貨の残りなどで減る） */
  max: number;
  info: string;
  /** n 個のときの合計の表示 */
  total: (n: number) => string;
  /** 確定 */
  run: (n: number) => string | null;
  ok: (n: number) => string;
}

function BuyList({ w, v, run }: { w: World; v: Visitor; run: (err: string | null, ok: string) => void }) {
  const stock = tradeStock(w, v);
  if (!stock.length) return <p class="small">売り物はもうないようだ。</p>;
  const silver = silverAvailable(w);
  const rows: Row[] = stock.map((s) => {
    const stuff = itemStuff(s);
    const p = buyPrice(w, v, s.def, s.q ?? 0, stuff);
    return {
      key: `${s.def}:${s.q ?? 0}:${stuff ?? ''}`, def: s.def, q: s.q ?? 0, stuff, name: stackName(s), have: s.count,
      max: Math.min(s.count, Math.floor(silver / p + 1e-9)),
      info: `在庫${s.count} ・ 1個${fmt(p)}`,
      total: (n) => `🪙${Math.ceil(p * n)}`,
      run: (n) => buy(w, v, s.def, s.q ?? 0, n, stuff),
      ok: (n) => `${stackName(s)}×${n}を買った`,
    };
  });
  return <Rows rows={rows} verb="購入" run={run} short={(r) => (r.have > 0 ? '銀貨が足りません' : '')} />;
}

function StoreList({ w, v, mode, run }: { w: World; v: Visitor; mode: 'sell' | 'gift'; run: (err: string | null, ok: string) => void }) {
  const list = storedList(w);
  if (!list.length) return <p class="small">備蓄所に品物がありません。</p>;
  const tSilver = traderSilver(w, v);
  const rows: Row[] = list.map((s) => {
    const base = { key: `${s.def}:${s.q}:${s.stuff ?? ''}`, def: s.def, q: s.q, stuff: s.stuff, name: stackName(s), have: s.count };
    if (mode === 'sell') {
      const p = sellPrice(w, v, s.def, s.q, s.stuff);
      return {
        ...base,
        max: p > 0 ? Math.min(s.count, Math.floor(tSilver / p + 1e-9)) : s.count,
        info: `備蓄${s.count} ・ 1個${fmt(p)}`,
        total: (n) => `🪙${Math.floor(p * n)}`,
        run: (n) => sell(w, v, s.def, s.q, n, s.stuff),
        ok: (n) => `${stackName(s)}×${n}を売った`,
      };
    }
    return {
      ...base,
      max: s.count,
      info: `備蓄${s.count} ・ 価値${fmt(itemValue(s.def, s.q, s.stuff))}`,
      total: (n) => `友好+${giftGain(v, s.def, s.q, n, s.stuff)}`,
      run: (n) => gift(w, v, s.def, s.q, n, s.stuff),
      ok: (n) => `${stackName(s)}×${n}を贈った。喜んでいる！`,
    };
  });
  return <Rows rows={rows} verb={mode === 'sell' ? '売却' : '贈る'} run={run} short={() => (mode === 'sell' ? '行商人の銀貨が足りません' : '')} />;
}

/** 品物の一覧。行ごとに個数を決めて確定する（個数は行ごとに覚えておく） */
function Rows({ rows, verb, run, short }: { rows: Row[]; verb: string; run: (err: string | null, ok: string) => void; short: (r: Row) => string }) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  return (
    <ul class="research trade">
      {rows.map((r) => {
        const n = Math.max(0, Math.min(r.max, counts[r.key] ?? 1));
        const set = (x: number) => setCounts({ ...counts, [r.key]: Math.max(0, Math.min(r.max, x)) });
        return (
          <li class="trade-row">
            <div class="trade-head">
              <b>{r.name}</b>
              <span class="muted small">{r.info}</span>
            </div>
            {r.max > 0 ? (
              <div class="trade-ctl">
                <Counter n={n} max={r.max} set={set} />
                <span class="trade-total small">{n > 0 ? r.total(n) : ''}</span>
                <button
                  class="btn small-btn"
                  disabled={n <= 0}
                  onClick={() => {
                    const err = r.run(n);
                    if (!err) setCounts({ ...counts, [r.key]: 1 });
                    run(err, r.ok(n));
                  }}
                >
                  {verb}
                </button>
              </div>
            ) : (
              <div class="small neg">{short(r)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** 個数のカウンター（−/+ は押しっぱなしで連続。«=0 »=最大） */
function Counter({ n, max, set }: { n: number; max: number; set: (x: number) => void }) {
  return (
    <span class="counter">
      <button class="step" disabled={n <= 0} onClick={() => set(0)} aria-label="0個">«</button>
      <HoldButton disabled={n <= 0} label="−" step={(k) => set(n - k)} />
      <span class="counter-n">{n}</span>
      <HoldButton disabled={n >= max} label="＋" step={(k) => set(n + k)} />
      <button class="step" disabled={n >= max} onClick={() => set(max)} aria-label="最大">»</button>
    </span>
  );
}

/** 押しっぱなしで連続して増減するボタン（長く押すほど速く・大きく） */
function HoldButton({ label, step, disabled }: { label: string; step: (k: number) => void; disabled: boolean }) {
  const ref = useRef<{ timer: number; count: number; step: typeof step }>({ timer: 0, count: 0, step });
  ref.current.step = step;
  const stop = () => {
    clearTimeout(ref.current.timer);
    ref.current.timer = 0;
  };
  useEffect(() => stop, []);
  useEffect(() => void (disabled && stop()), [disabled]); // 端まで来たら止める（無効なボタンには指を離した知らせが来ない）
  const tick = () => {
    const h = ref.current;
    h.count++;
    h.step(h.count > 25 ? 10 : 1);
    h.timer = window.setTimeout(tick, h.count > 8 ? 60 : 110);
  };
  return (
    <button
      class="step"
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        stop();
        ref.current.count = 0;
        ref.current.step(1);
        ref.current.timer = window.setTimeout(tick, 380);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}

function haggleText(w: World, v: Visitor): string {
  const h = Math.round(haggle(w, v) * 100);
  return h > 0 ? `値段 ${h}% おトク` : h < 0 ? `値段 ${-h}% 不利` : '値段ふつう';
}

/** 交渉役を選ぶ。選んだ住人が行商人のところへ歩いて行き、着いたら取引の画面が開く */
export function TradeStartModal({ game }: { game: Game }) {
  const w = game.world;
  const v = w.visitors.find((x) => x.id === game.tradeVisitorId);
  const close = () => game.openModal(null);
  if (!v || v.state === 'leave') {
    return (
      <div class="modal-back" onClick={close}>
        <div class="modal" onClick={(e) => e.stopPropagation()}>
          <p>行商人は帰ってしまった。</p>
          <button class="btn" onClick={close}>閉じる</button>
        </div>
      </div>
    );
  }
  const able = w.colonists.filter((c) => !c.downed).sort((a, b) => b.skills.social.level - a.skills.social.level);
  const going = negotiatorOf(w, v);
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>だれが交渉する？</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <p class="muted small">選んだ住人が{v.name}のところへ行き、着いたら取引が始まります。社交のLvが高いほど安く買えて高く売れます（Lv5で ±0）。</p>
        {going && <p class="small">いま <b>{going.name}</b> が向かっています。</p>}
        <ul class="research trade">
          {able.map((c) => {
            const h = (c.skills.social.level - 5) * 1.5;
            return (
              <li>
                <div class="grow">
                  <b>{c.name}</b>
                  <div class="muted small">社交Lv{c.skills.social.level} ・ {h > 0 ? `${h}% おトク` : h < 0 ? `${-h}% 不利` : 'ふつう'}</div>
                </div>
                <button
                  class="btn small-btn"
                  onClick={() => {
                    sendNegotiator(w, v, c);
                    game.followId = c.id;
                    close();
                  }}
                >
                  {going === c ? '向かっている' : '任せる'}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
