import type { Priority, SkillKey, WorkType } from '../data/work';

export interface ItemStack {
  def: string;
  count: number;
}

/** マップ上の物体。bp があれば未完成の設計図 */
export interface Thing {
  id: number;
  def: string;
  x: number;
  y: number;
  growth?: number; // 植物の成長 0..1
  ownerId?: number; // ベッドの持ち主
  bp?: { delivered: Record<string, number>; progress: number };
}

export type Designation = 'cut' | 'mine' | 'deconstruct';

export type JobKind =
  | 'wander' | 'idle' | 'eat' | 'sleep'
  | 'cut' | 'harvest' | 'mine' | 'build' | 'deliver' | 'deconstruct' | 'haul';

/** 実行中の仕事（セーブ可能なプレーンデータ） */
export interface Job {
  kind: JobKind;
  stage: number;
  target: number; // 対象タイル番号
  targetId?: number; // 対象 Thing
  dest?: number; // 運搬先タイル
  def?: string; // 運ぶアイテム
  count?: number;
  work: number;
  reserve: string[];
  fails: number;
}

export interface Needs {
  food: number; // 満腹度 0..1
  rest: number; // 睡眠 0..1
  mood: number; // 気分 0..1
  hp: number; // 体力 0..100
}

export interface Colonist {
  id: number;
  name: string;
  species: string;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  moveProgress: number;
  stepTicks: number; // 今の1歩にかかるtick
  path: number[];
  needs: Needs;
  skills: Record<SkillKey, { level: number; xp: number }>;
  priorities: Record<WorkType, Priority>;
  thoughts: { key: string; until: number }[];
  job: Job | null;
  carry: ItemStack | null;
  thinkCooldown: number;
  asleep: boolean;
  emote: { text: string; until: number } | null;
}
