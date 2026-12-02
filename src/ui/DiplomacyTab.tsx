import type { Game } from '../game';
import { FACTIONS, goodwillLabel } from '../data/factions';
import { callTrader, canCallTrader, traderPresent } from '../sim/visitors';

export function DiplomacyTab({ game }: { game: Game }) {
  const w = game.world;
  const trader = traderPresent(w);
  return (
    <div class="pad">
      {w.pendingEvents.length > 0 && (
        <button class="btn wide" onClick={() => game.openModal('events')}>✉ 判断待ちの出来事が{w.pendingEvents.length}件あります</button>
      )}
      {trader && (
        <p class="small">
          🛒 {trader.name}（行商人）が{trader.state === 'stay' ? '来ています。' : '向かっています。'}
          {trader.state === 'stay' && (
            <button class="btn small-btn" onClick={() => ((game.tradeVisitorId = trader.id), game.openModal('trade'))}>取引する</button>
          )}
        </p>
      )}
      <h3>周辺の勢力</h3>
      <ul class="factions">
        {FACTIONS.map((f) => {
          const g = w.goodwill(f.key);
          const gl = goodwillLabel(g);
          const why = canCallTrader(w, f.key);
          return (
            <li>
              <div class="row-between">
                <b>
                  <i class="dot" style={{ background: `#${f.color.toString(16).padStart(6, '0')}` }} />
                  {f.name}
                </b>
                <span style={{ color: gl.color, fontWeight: 700 }} class="small">
                  {gl.label} {g > 0 ? '+' : ''}{g}
                </span>
              </div>
              <div class="gw-bar">
                <span class="gw-mid" />
                <span class="gw-fill" style={{ left: g < 0 ? `${50 + g / 2}%` : '50%', width: `${Math.abs(g) / 2}%`, background: gl.color }} />
              </div>
              <p class="muted small">{f.desc}</p>
              {f.raids && <p class="small">{g < 0 ? '⚔ 敵対中: 盗賊団として襲ってきます。捕虜を解放すると友好度+15' : '🕊 敵対していません。襲ってきません'}</p>}
              {f.trades && (
                <div class="btn-row">
                  <button class="btn small-btn" disabled={!!why} onClick={() => (callTrader(w, f.key), game.changed.emit())}>
                    行商人を呼ぶ（友好度-5）
                  </button>
                  {why && <span class="muted small">{why}</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p class="muted small">
        友好度は、取引・贈り物・頼みごとに応える・捕虜の解放で上がります。友好的な勢力は時々贈り物をくれます。
      </p>
    </div>
  );
}
