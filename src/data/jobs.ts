/**
 * ジョブ（魔法の素質）。住人は最大2つまで持てる。レベル1〜999。
 * - 最大マナ・回復速度はジョブごとの初期値 ×（1 + 0.02×(Lv−1)）。2つ持てば合計
 * - spells: そのレベルに達すると覚える魔法（ジョブを外しても忘れない）
 * - 回復速度の単位は「ゲーム内の1分あたり」（1日 = 1440分）
 */
export interface JobDef {
  key: string;
  name: string;
  /** 識別用の1文字（マップ・住人のチップに装飾付きで出す） */
  mark: string;
  /** マークの色 */
  color: number;
  /** 最大マナ（Lv1） */
  mana: number;
  /** マナ回復（Lv1、1分あたり） */
  regen: number;
  /** Lv → 覚える魔法 */
  spells: Record<number, string>;
  desc: string;
}

export const JOBS: JobDef[] = [
  { key: 'apprentice', name: '見習い', mark: '見', color: 0x4a9ad8, mana: 30, regen: 0.05, spells: { 1: 'focus', 5: 'boost', 10: 'clean' }, desc: '魔法に目覚めたばかりの者。小さな魔法をいくつか覚える' },
];
/** マークの色（CSS） */
export const jobCss = (key: string): string => `#${(JOB_BY_KEY[key]?.color ?? 0x888888).toString(16).padStart(6, '0')}`;
export const JOB_BY_KEY = Object.fromEntries(JOBS.map((j) => [j.key, j])) as Record<string, JobDef>;

/** 持てるジョブの数 */
export const MAX_JOBS = 2;
export const MAX_JOB_LEVEL = 999;
/** 1レベルごとの最大マナ・回復速度の伸び（初期値に対して） */
export const JOB_LEVEL_GROWTH = 0.02;
/** 次のレベルまでの経験値 */
export function jobXpToNext(level: number): number {
  return 800 + 200 * level;
}
/** スキル経験値のうちジョブに入る割合 */
export const SKILL_TO_JOB_XP = 0.1;
/** 魔法を使ったときのジョブ経験値: 固定 + 消費マナ×係数 */
export const CAST_XP_BASE = 500;
export const CAST_XP_PER_MANA = 100;
/**
 * 効果が続く魔法は、続く時間で経験値に倍率（この時間で×1）。
 * 集中持続: 使ったとき ×(持続時間÷24時間)。身体強化: オンにしたとき×1（6時間に1回まで）、オンのまま6時間ごとに ×(6÷24)
 */
export const SUSTAIN_XP_HOURS = 24;

/** ジョブを授けるアイテム（使うとそのジョブに就く） */
export const JOB_SEEDS: Record<string, string> = { awakenseed: 'apprentice' };
/** 襲撃者・訪問者がジョブを持つ確率と、そのレベルの範囲 */
export const OUTSIDER_JOB_CHANCE = 0.02;
export const OUTSIDER_JOB_LEVEL: [number, number] = [1, 15];
