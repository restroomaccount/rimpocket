import { HUNGRY } from '../data/animals';
import { TICKS_PER_HOUR } from '../core/time';
import type { Animal } from '../sim/animals';
import type { World } from '../sim/world';

/** 一覧・詳細に出す家畜の様子 */
export function animalStatus(w: World, a: Animal): string {
  if (a.downed) return a.finishWanted ? '倒れている・トドメ待ち' : a.tame ? '倒れている（回復待ち）' : '倒れている';
  if (!a.tame) {
    if (a.huntWanted) return (a.fleeUntil ?? 0) > w.tick ? '狩猟指定・逃げている' : '狩猟指定';
    if (a.tameWanted && (a.tameRetryAt ?? 0) > w.tick) return `手なずけ待ち（次は約${Math.max(1, Math.round((a.tameRetryAt! - w.tick) / TICKS_PER_HOUR * 60))}分後）`;
    return a.tameWanted ? '手なずけ待ち' : '野生（そのうち去る）';
  }
  if (a.heldBy) return 'お世話されている';
  if (a.trough !== undefined) return '餌箱へ向かっている';
  if (a.food < HUNGRY) return 'おなかぺこぺこ';
  if (a.path.length) return 'おさんぽ中';
  return w.isPasture(w.idx(a.x, a.y)) ? '草をもぐもぐ' : 'のんびり';
}
