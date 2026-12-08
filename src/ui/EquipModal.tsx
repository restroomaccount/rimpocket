import type { Game } from '../game';
import { GEAR_BY_KEY, ROLE_NAME, gearOf, SLOT_NAME, canWear, slotsOf } from '../data/gear';
import { stackName } from '../data/items';
import { quality } from '../data/quality';
import { orderEquip } from '../sim/colonist';

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

function gearDesc(def: string, q = 0, stuff?: string): string {
  const g = gearOf({ def, stuff });
  const parts: string[] = [];
  if (g.covers) parts.push(slotsOf(g).map((s) => SLOT_NAME[s]).join('＋'));
  if (g.role) parts.push(`${ROLE_NAME[g.role]} 攻撃${g.damage} 射程${g.range}`);
  if (g.armor) parts.push(`防御${Math.round(g.armor * 100)}%`);
  const k = quality(q).insul;
  if (g.cold) parts.push(`耐寒${signed(Math.round(g.cold > 0 ? g.cold * k : g.cold / k))}℃`);
  if (g.heat) parts.push(`耐暑${signed(Math.round(g.heat > 0 ? g.heat * k : g.heat / k))}℃`);
  if (g.evasion) parts.push(`回避+${Math.round(g.evasion * 100)}%`);
  if (g.moveMult && g.moveMult !== 1) parts.push(`移動${g.moveMult > 1 ? '+' : ''}${Math.round((g.moveMult - 1) * 100)}%`);
  if (g.magicMult) parts.push(`魔法+${Math.round((g.magicMult - 1) * 100)}%`);
  if (g.fancy) parts.push('ハレの日の服');
  if (g.sex) parts.push(g.sex === 'female' ? '女性用' : '男性用');
  return parts.join('・');
}

/** マップ上にある装備から選んで、住人に取りに行かせる */
export function EquipModal({ game }: { game: Game }) {
  const t = game.equipTarget;
  const w = game.world;
  const c = t && w.colonists.find((c) => c.id === t.colonistId);
  if (!t || !c) return null;
  const items = [...w.items.entries()].filter(([i, s]) => {
    const d = GEAR_BY_KEY[s.def];
    return d && slotsOf(d).includes(t.slot) && canWear(d, c.gender) && !w.isReserved(`item:${i}`, c.id);
  });
  const clothes = t.slot !== 'weapon' && t.slot !== 'armor';
  const close = () => game.openModal(null);
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>{c.name}の{SLOT_NAME[t.slot]}</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <p class="muted small">
          選ぶと住人が取りに行って{clothes ? '着替えます。衣服は裁縫台で作るか、行商人から買えます。' : '装備します。装備は工作台で作るか、倒した盗賊が落とします。'}
        </p>
        {items.length === 0 && <p class="small">マップ上に使える{SLOT_NAME[t.slot]}がありません。</p>}
        <ul class="research">
          {items.map(([i, s]) => (
            <li>
              <div class="grow">
                <b>{stackName(s)}</b>
                <div class="muted small">{gearDesc(s.def, s.q, s.keep?.stuff)}</div>
              </div>
              <button
                class="btn small-btn"
                onClick={() => {
                  orderEquip(c, w, i);
                  close();
                }}
              >
                {clothes ? '着る' : '装備する'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
