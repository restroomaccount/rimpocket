import type { Game } from '../game';
import { CROPS } from '../data/crops';
import { ITEMS, STORE_CATEGORIES, storeCat } from '../data/items';
import { STORE_PRIORITY_NAME, storeAllows, type Zone } from '../sim/zones';

/** ゾーンの設定（マスを選んだときのパネル内） */
export function ZonePanel({ game, zone }: { game: Game; zone: Zone }) {
  const w = game.world;
  const act = (fn: () => void) => (e?: Event) => {
    e?.preventDefault();
    e?.stopPropagation();
    fn();
    game.changed.emit();
  };
  return (
    <div class="zone-box">
      <div class="row-between">
        <h3>{zone.name}</h3>
        <span class="muted small">{zone.tiles.length}マス</span>
      </div>

      {zone.kind === 'farm' && (
        <>
          <p class="small zone-label">育てる作物</p>
          <div class="tools">
            {CROPS.map((c) => (
              <button class={`tool ${zone.crop === c.key ? 'on' : ''}`} onClick={act(() => w.setZoneCrop(zone, c.key))}>
                {c.name}
                <small>約{c.growDays}日</small>
              </button>
            ))}
          </div>
          <p class="muted small">作物を変えても、いま育っている株は実ったら収穫します</p>
          <div class="btn-row">
            <button class="btn" onClick={act(() => w.setZoneSowing(zone, !!zone.noSow))}>
              {zone.noSow ? '種まきを再開' : '種まきを止める'}
            </button>
            {zone.noSow && <span class="small muted zone-note">種まき停止中（収穫はする）</span>}
          </div>
        </>
      )}

      {zone.kind === 'stockpile' && (
        <>
          <p class="small zone-label">優先度（高い備蓄所から順に置き、空けば低い所から運び直す）</p>
          <div class="seg">
            {STORE_PRIORITY_NAME.map((n, p) => (
              <button class={(zone.priority ?? 0) === p ? 'on' : ''} onClick={act(() => w.setZonePriority(zone, p))}>{n}</button>
            ))}
          </div>
          <StoreFilter game={game} zone={zone} act={act} />
        </>
      )}

      {zone.kind === 'pasture' && <p class="muted small">家畜はこの中で草を食べて過ごします</p>}

      <div class="btn-row">
        <button class="btn danger small-btn" onClick={act(() => w.deleteZone(zone))}>このゾーンを消す</button>
      </div>
    </div>
  );
}

function StoreFilter({ game, zone, act }: { game: Game; zone: Zone; act: (fn: () => void) => (e?: Event) => void }) {
  const w = game.world;
  const total = ITEMS.filter((it) => storeAllows(zone, it.key)).length;
  return (
    <>
      <div class="row-between zone-label">
        <span class="small">置くもの {total}/{ITEMS.length}</span>
        <span class="btn-row" style="margin:0">
          <button class="mini" onClick={act(() => w.setZoneAllow(zone, ITEMS.map((i) => i.key), true))}>すべて置く</button>
          <button class="mini" onClick={act(() => w.setZoneAllow(zone, ITEMS.map((i) => i.key), false))}>すべて外す</button>
        </span>
      </div>
      {STORE_CATEGORIES.map((cat) => {
        const items = ITEMS.filter((it) => storeCat(it.key) === cat.key);
        if (!items.length) return null;
        const keys = items.map((i) => i.key);
        const n = items.filter((it) => storeAllows(zone, it.key)).length;
        return (
          <details class="store-cat">
            <summary>
              <span class="grow">
                {cat.name} <span class={n === items.length ? 'muted' : n ? 'part-on' : 'neg'}>{n}/{items.length}</span>
              </span>
              <button class="mini" onClick={act(() => w.setZoneAllow(zone, keys, true))}>全部</button>
              <button class="mini" onClick={act(() => w.setZoneAllow(zone, keys, false))}>なし</button>
            </summary>
            <div class="store-items">
              {items.map((it) => {
                const on = storeAllows(zone, it.key);
                return (
                  <button class={`sitem ${on ? 'on' : ''}`} onClick={act(() => w.setZoneAllow(zone, [it.key], !on))}>
                    {on ? '✓ ' : ''}{it.name}
                  </button>
                );
              })}
            </div>
          </details>
        );
      })}
    </>
  );
}
