import { useState } from 'preact/hooks';
import type { Game } from '../game';
import { TRAITS, TRAIT_COUNT_ODDS, TRAIT_GROUPS } from '../data/traits';
import { Rng } from '../core/rng';
import { addTrait, hasTrait, removeTrait, rollTraitsWith } from '../sim/traits';

/** 特性の一覧（確認用）: 全特性の効果・出やすさ・持っている住人、住人への付け外し、生まれる数の分布 */
export function TraitsModal({ game }: { game: Game }) {
  const w = game.world;
  const [who, setWho] = useState(w.colonists[0]?.id ?? 0);
  const [sim, setSim] = useState<{ counts: number[]; freq: Record<string, number>; n: number } | null>(null);
  const [, bump] = useState(0);
  const close = () => game.openModal(null);
  const c = w.colonists.find((o) => o.id === who);
  const total = TRAITS.reduce((a, t) => a + t.weight, 0);
  const toggle = (key: string) => {
    if (!c) return;
    if (hasTrait(c, key)) removeTrait(c, key);
    else addTrait(c, key);
    w.version++;
    game.changed.emit();
    bump((x) => x + 1);
  };
  const simulate = () => {
    const n = 1000;
    const counts = [0, 0, 0, 0, 0, 0, 0];
    const freq: Record<string, number> = {};
    const rng = new Rng((Date.now() >>> 0) ^ 0x9e3779b1);
    for (let i = 0; i < n; i++) {
      const t = rollTraitsWith(rng);
      counts[Math.min(6, t.length)]++;
      for (const k of t) freq[k] = (freq[k] ?? 0) + 1;
    }
    setSim({ counts, freq, n });
  };
  let lastGroup: string | undefined = '-';
  return (
    <div class="modal-back" onClick={close}>
      <div class="modal looks" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>特性の一覧</h2>
          <button class="close static" onClick={close} aria-label="閉じる">✕</button>
        </div>
        <h3>特性の数</h3>
        <p class="small">
          自然に生まれる数：{TRAIT_COUNT_ODDS.map(([k, p]) => `${k}個 ${Math.round(p * 100)}%`).join(' / ')}（付け足す数に上限はなし）
        </p>
        <button class="btn" onClick={simulate}>1000人ぶん生成して確かめる</button>
        {sim && (
          <p class="small">
            結果：{sim.counts.map((v, k) => (v ? `${k}個 ${((v / sim.n) * 100).toFixed(1)}%` : '')).filter(Boolean).join(' / ')}
          </p>
        )}
        <h3>住人の特性を付け外し</h3>
        <div class="tools">
          {w.colonists.map((o) => (
            <button class={`tool ${o.id === who ? 'on' : ''}`} onClick={() => setWho(o.id)}>{o.name}（{o.traits.length}）</button>
          ))}
        </div>
        <p class="small muted">下の一覧の名前をタップすると、選んだ住人に付け外しします（同じ系統・反対の特性は入れ替わります）。</p>
        <table class="trait-table">
          <thead>
            <tr>
              <th>特性</th>
              <th>効果</th>
              <th>出やすさ</th>
            </tr>
          </thead>
          <tbody>
            {TRAITS.map((t) => {
              const head = t.group !== lastGroup ? (t.group ? TRAIT_GROUPS[t.group] : '単独の特性') : null;
              lastGroup = t.group;
              const owners = w.colonists.filter((o) => hasTrait(o, t.key));
              return (
                <>
                  {head && (
                    <tr>
                      <th colSpan={3}>{head}</th>
                    </tr>
                  )}
                  <tr>
                    <td>
                      <button class={`trait-tag ${c && hasTrait(c, t.key) ? 'on' : ''}`} onClick={() => toggle(t.key)}>{t.name}</button>
                    </td>
                    <td>
                      {t.desc}
                      {owners.length > 0 && <div class="who-has">持っている住人：{owners.map((o) => o.name).join('、')}</div>}
                    </td>
                    <td>
                      {((t.weight / total) * 100).toFixed(1)}%
                      {sim && <div class="muted">実測 {(((sim.freq[t.key] ?? 0) / sim.n) * 100).toFixed(1)}%</div>}
                    </td>
                  </tr>
                </>
              );
            })}
          </tbody>
        </table>
        <p class="small muted">出やすさ：1つめの特性として選ばれる確率。実測：1000人のうちその特性を持っていた割合。</p>
      </div>
    </div>
  );
}
