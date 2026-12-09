import type { Game } from '../game';
import { HOSTILE_RESPONSES } from '../sim/colonist';
import type { Colonist, HostileResponse } from '../sim/types';

/** 敵を見つけたときの対応（無関心・逃走・戦闘）を選ぶボタン。cs: まとめて変える住人 */
export function HostileButtons({ game, cs }: { game: Game; cs: Colonist[] }) {
  const cur = (c: Colonist): HostileResponse => c.hostile ?? 'flee';
  const set = (k: HostileResponse) => {
    for (const c of cs) c.hostile = k;
    game.changed.emit();
  };
  return (
    <span class="seg hostile-seg">
      {HOSTILE_RESPONSES.map((r) => (
        <button class={cs.length && cs.every((c) => cur(c) === r.key) ? 'on' : ''} title={r.desc} onClick={(ev) => (ev.stopPropagation(), set(r.key))}>
          {r.name}
        </button>
      ))}
    </span>
  );
}
