/**
 * 生き物の体（部位の組み合わせ）。住人・敵・動物・魔物すべてがどれかの体を持つ。
 * 部位の耐久は「体の大きさ（size）」を掛けた値になる（大鬼は大きく、野うさぎは小さい）。
 */
export type PartRole = 'manip' | 'move' | 'sight';

export interface PartDef {
  key: string;
  name: string;
  /** 大きさ1のときの耐久 */
  max: number;
  /** 攻撃が当たる確率の重み */
  weight: number;
  /** 0になると死ぬ部位 */
  vital?: boolean;
  /** 働き: manip=作業・攻撃（腕）, move=移動（脚）, sight=命中（目） */
  role?: PartRole;
}

export interface BodyDef {
  key: string;
  name: string;
  parts: PartDef[];
}

export const BODIES: BodyDef[] = [
  {
    key: 'humanlike', name: '人型',
    parts: [
      { key: 'head', name: '頭', max: 35, weight: 10, vital: true },
      { key: 'torso', name: '胴', max: 60, weight: 34, vital: true },
      { key: 'larm', name: '左腕', max: 32, weight: 13, role: 'manip' },
      { key: 'rarm', name: '右腕', max: 32, weight: 13, role: 'manip' },
      { key: 'lleg', name: '左脚', max: 36, weight: 13, role: 'move' },
      { key: 'rleg', name: '右脚', max: 36, weight: 13, role: 'move' },
      { key: 'eyes', name: '目', max: 12, weight: 4, role: 'sight' },
    ],
  },
  {
    key: 'quadruped', name: '四つ足',
    parts: [
      { key: 'head', name: '頭', max: 30, weight: 12, vital: true },
      { key: 'torso', name: '胴', max: 55, weight: 36, vital: true },
      { key: 'flleg', name: '左前脚', max: 24, weight: 10, role: 'move' },
      { key: 'frleg', name: '右前脚', max: 24, weight: 10, role: 'move' },
      { key: 'hlleg', name: '左後脚', max: 24, weight: 10, role: 'move' },
      { key: 'hrleg', name: '右後脚', max: 24, weight: 10, role: 'move' },
      { key: 'tail', name: 'しっぽ', max: 12, weight: 8 },
      { key: 'eyes', name: '目', max: 10, weight: 4, role: 'sight' },
    ],
  },
  {
    key: 'bird', name: '鳥',
    parts: [
      { key: 'head', name: '頭', max: 25, weight: 12, vital: true },
      { key: 'torso', name: '胴', max: 50, weight: 38, vital: true },
      { key: 'lwing', name: '左の翼', max: 18, weight: 14 },
      { key: 'rwing', name: '右の翼', max: 18, weight: 14 },
      { key: 'lleg', name: '左脚', max: 15, weight: 9, role: 'move' },
      { key: 'rleg', name: '右脚', max: 15, weight: 9, role: 'move' },
      { key: 'eyes', name: '目', max: 8, weight: 4, role: 'sight' },
    ],
  },
  {
    key: 'slime', name: 'スライム',
    parts: [
      { key: 'body', name: 'ぷるぷるの体', max: 90, weight: 85, vital: true },
      { key: 'core', name: '核', max: 20, weight: 15, vital: true },
    ],
  },
];

export const BODY_BY_KEY = Object.fromEntries(BODIES.map((b) => [b.key, b])) as Record<string, BodyDef>;
