/**
 * 語り部: 「次に何を起こすか」をまとめて決める。
 * 出来事の中身は events.ts の EVENTS（cat で脅威/その他に分かれる）。ここはタイミングと可否だけを持つ。
 * - 脅威の番: 初回4.5日目、以後5〜8日おき。コロニーが立て直せていない（襲撃中・半数以上ダウン）なら数時間ずつ先送り
 * - その他の番: 初回2日目、以後1.5〜3.5日おき。襲撃の最中は先送り
 * 全員ダウンしたときの救済はしない（立て直せていなければ脅威が来ないだけ）。
 * 規模（脅威ポイント）と適応は wealth.ts。適応はここで時間とともに戻す。
 */
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../core/time';
import { fireRandomEvent, tickEventState } from './events';
import { recoverAdaptation } from './wealth';
import type { World } from './world';

/** 次の脅威までの日数（最小・幅） */
export const THREAT_GAP_DAYS: [number, number] = [5, 3];
/** 次のその他の出来事までの日数（最小・幅） */
export const MISC_GAP_DAYS: [number, number] = [1.5, 2];
/** 脅威を起こせないときに先送りする時間 */
const POSTPONE = 3 * TICKS_PER_HOUR;

/** いまは脅威を起こさない方がよいか（理由。起こしてよければ null） */
export function threatBlocked(w: World): string | null {
  if (w.activeRaid() > 0) return '襲撃の最中';
  const down = w.colonists.filter((c) => c.downed).length;
  if (!w.colonists.length || down * 2 > w.colonists.length) return 'コロニーが立て直せていない';
  return null;
}

/** 語り部の1回分（60tickごと） */
export function tickStoryteller(w: World): void {
  tickEventState(w);
  recoverAdaptation(w, 60);
  if (w.tick >= w.nextThreatAt) {
    if (threatBlocked(w)) w.nextThreatAt = w.tick + POSTPONE;
    else {
      w.nextThreatAt = w.tick + (THREAT_GAP_DAYS[0] + w.rng.next() * THREAT_GAP_DAYS[1]) * TICKS_PER_DAY;
      fireRandomEvent(w, undefined, 'threat');
    }
  }
  if (w.tick >= w.nextEventAt) {
    if (w.activeRaid() > 0) w.nextEventAt = w.tick + POSTPONE;
    else {
      w.nextEventAt = w.tick + (MISC_GAP_DAYS[0] + w.rng.next() * MISC_GAP_DAYS[1]) * TICKS_PER_DAY;
      fireRandomEvent(w, undefined, 'misc');
    }
  }
}
