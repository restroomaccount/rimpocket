import { ANIMAL_BY_KEY, HUNGRY } from '../data/animals';
import { TICKS_PER_HOUR } from '../core/time';
import { fightsWithMaster, type Animal } from '../sim/animals';
import type { World } from '../sim/world';
import { STARVING } from '../sim/outsider';

/** 一覧・詳細に出す家畜の様子 */
export function animalStatus(w: World, a: Animal): string {
  if (a.downed) return a.finishWanted ? '倒れている・トドメ待ち' : a.tame ? '倒れている（回復待ち）' : '倒れている';
  const enemyName = (id: number) => w.colonists.find((c) => c.id === id)?.name ?? w.enemies.find((e) => e.id === id)?.name ?? (() => { const o = w.animals.find((o) => o.id === id); return o ? (o.tame ? o.name : ANIMAL_BY_KEY[o.def].name) : '相手'; })();
  if (a.angryAt && (a.angryUntil ?? 0) > w.tick) return `💢 怒って${enemyName(a.angryAt)}に反撃している`;
  if (a.fightId) return `${enemyName(a.fightId)}と戦っている`;
  if (a.preyId) return `獲物の${enemyName(a.preyId)}を狙っている`;
  if (a.caravan !== undefined) {
    if (a.asleep) return '眠っている';
    const L = w.visitors.find((v) => v.id === a.caravan);
    return L ? `${L.name}の隊商の駄載獣（荷物を運んでいる）` : '隊商の駄載獣（帰るところ）';
  }
  if (!a.tame) {
    if (a.huntWanted) return (a.fleeUntil ?? 0) > w.tick ? '狩猟指定・逃げている' : '狩猟指定';
    if (a.tameWanted && (a.tameRetryAt ?? 0) > w.tick) return `手なずけ待ち（次は約${Math.max(1, Math.round((a.tameRetryAt! - w.tick) / TICKS_PER_HOUR * 60))}分後）`;
    if (a.tameWanted) return '手なずけ待ち';
    return a.asleep ? '眠っている' : '';
  }
  if (a.asleep) return '眠っている';
  if (a.heldBy) {
    const c = w.colonists.find((c) => c.id === a.heldBy);
    return c?.job?.kind === 'train' ? '調教されている' : 'お世話されている';
  }
  if (fightsWithMaster(w, a)) return `${fightsWithMaster(w, a)!.name}のそばで待機`;
  if (a.trough !== undefined) return '餌箱へ向かっている';
  if (a.food <= STARVING) return '⚠ 飢えている（このままだと死んでしまう）';
  if (a.food < HUNGRY) return 'おなかぺこぺこ';
  if (a.path.length) return 'おさんぽ中';
  return w.isPasture(w.idx(a.x, a.y)) ? '草をもぐもぐ' : 'のんびり';
}
