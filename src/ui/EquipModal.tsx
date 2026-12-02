import type { Game } from '../game';
import { GEAR_BY_KEY, ROLE_NAME, SLOT_NAME } from '../data/gear';
import { itemName } from '../data/items';
import { orderEquip } from '../sim/colonist';

function gearDesc(def: string): string {
  const g = GEAR_BY_KEY[def];
  const parts: string[] = [];
  if (g.role) parts.push(`${ROLE_NAME[g.role]} 攻撃${g.damage} 射程${g.range}`);
  if (g.armor) parts.push(`防御${Math.round(g.armor * 100)}%`);
  if (g.evasion) parts.push(`回避+${Math.round(g.evasion * 100)}%`);
  if (g.moveMult && g.moveMult !== 1) parts.push(`移動${g.moveMult > 1 ? '+' : ''}${Math.round((g.moveMult - 1) * 100)}%`);
  if (g.magicMult) parts.push(`魔法+${Math.round((g.magicMult - 1) * 100)}%`);
  return parts.join('・');
}

/** マップ上にある装備から選んで、住人に取りに行かせる */
export function EquipModal({ game }: { game: Game }) {
  const t = game.equipTarget;
  const w = game.world;
  const c = t && w.colonists.find((c) => c.id === t.colonistId);
  if (!t || !c) return null;
  const items = [...w.items.entries()].filter(([i, s]) => GEAR_BY_KEY[s.def]?.slot === t.slot && !w.isReserved(`item:${i}`, c.id));
  const close = () => game.openModal(null);
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>{c.name}の{SLOT_NAME[t.slot]}</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <p class="muted small">選ぶと住人が取りに行って装備します。装備は工作台で作るか、倒した盗賊が落とします。</p>
        {items.length === 0 && <p class="small">マップ上に使える{SLOT_NAME[t.slot]}がありません。</p>}
        <ul class="research">
          {items.map(([i, s]) => (
            <li>
              <div class="grow">
                <b>{itemName(s.def, s.q)}</b>
                <div class="muted small">{gearDesc(s.def)}</div>
              </div>
              <button
                class="btn small-btn"
                onClick={() => {
                  orderEquip(c, w, i);
                  close();
                }}
              >
                装備する
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
