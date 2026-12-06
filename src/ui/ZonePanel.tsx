import type { Game } from '../game';
import { CROPS, CROP_BY_KEY, type CropDef } from '../data/crops';
import { RESEARCH_BY_KEY } from '../data/research';
import { TERRAIN_BY_KEY } from '../data/terrain';

/** 作物の育ち方の説明 */
function cropNote(c: CropDef): string {
  const parts: string[] = [];
  if (c.fertSens < 0.5) parts.push('荒れた土地でもよく育つが、肥えた土地でもあまり変わらない');
  else if (c.fertSens > 1) parts.push('肥えた土地ほど速く育ち、たくさん取れる');
  else parts.push('肥えた土地ほど速く育つ');
  if (c.paddy) parts.push('浅瀬（水田）でも育ち、浅瀬がいちばんよく育つ');
  if (c.wood) parts.push('育ったら伐採して木材に');
  if (c.item === 'hay') parts.push('人は食べられない。家畜の餌（餌箱に優先して入る）・たいまつの燃料（木材より先に使う）に');
  return `${c.name}：${parts.join('。')}`;
}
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
            {CROPS.map((c) => {
              const locked = !w.isResearched(c.research);
              return (
                <button class={`tool ${zone.crop === c.key ? 'on' : ''}`} disabled={locked} onClick={act(() => w.setZoneCrop(zone, c.key))}>
                  {c.name}
                  <small>{locked ? `🔒${RESEARCH_BY_KEY[c.research!].name}` : `${c.growDays}日・${c.yield}${c.wood ? '（木材）' : ''}`}</small>
                </button>
              );
            })}
          </div>
          {CROP_BY_KEY[zone.crop ?? ''] && <p class="small">{cropNote(CROP_BY_KEY[zone.crop!])}</p>}
          {zone.crop !== 'rice' && zone.tiles.some((i) => w.map.tiles[i] === TERRAIN_BY_KEY.shallow.id) && (
            <p class="small warn">浅瀬のマスには米しか育ちません</p>
          )}
          <p class="muted small">日数と収穫量は肥沃度1.0（草地）・植物スキル8のとき。作物を変えても、いま育っている株は実ったら収穫します</p>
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
        <button class="btn small-btn" onClick={act(() => game.setTool({ kind: 'zone', zone: zone.kind, extend: zone.id }))}>＋ 拡張する</button>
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
