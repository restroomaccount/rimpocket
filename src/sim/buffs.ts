/**
 * 時間つきの状態効果（土台A の最小版）。住人・敵・動物が buffs を持てる。
 * 今あるもの: regen（リジェネレート。power = 傷の治る速さの倍率）。
 * 同じ key は重ねず、強いほう・長いほうに上書きする。セーブにはポーンと一緒に入る。
 */
export interface Buff {
  key: string;
  /** 切れる tick */
  until: number;
  power: number;
  /** 残りの量（祈りのシールドなど） */
  amt?: number;
  /** 種類（占いの結果など） */
  kind?: string;
}

export interface Buffed {
  buffs?: Buff[];
}

/** 効いている状態効果（なければ undefined） */
export function buffOf(u: Buffed, key: string, tick: number): Buff | undefined {
  return u.buffs?.find((b) => b.key === key && b.until > tick);
}
/** 効いている状態効果の強さ（なければ dflt） */
export function buffPower(u: Buffed, key: string, tick: number, dflt = 0): number {
  return buffOf(u, key, tick)?.power ?? dflt;
}

/** 状態効果をかける（切れたものは掃除する） */
export function addBuff(u: Buffed, key: string, tick: number, ticks: number, power: number): void {
  const list = (u.buffs ?? []).filter((b) => b.until > tick && b.key !== key);
  const old = buffOf(u, key, tick);
  list.push({ key, until: Math.max(old?.until ?? 0, tick + ticks), power: Math.max(old?.power ?? 0, power) });
  u.buffs = list;
}

/** 切れた状態効果を消す（空になったら項目ごと） */
export function pruneBuffs(u: Buffed, tick: number): void {
  if (!u.buffs) return;
  u.buffs = u.buffs.filter((b) => b.until > tick);
  if (!u.buffs.length) delete u.buffs;
}
