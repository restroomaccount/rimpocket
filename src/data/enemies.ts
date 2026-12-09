/** 襲撃してくる敵。humanoid は捕縛でき、武器を落とす */
export interface EnemyDef {
  key: string;
  name: string;
  humanoid: boolean;
  /** 体（部位の組み合わせ）と大きさ（部位の耐久の倍率。住人は1） */
  body: string;
  bodySize: number;
  /** 体格（人型は1。持てる重さ = 40×体格 kg） */
  build: number;
  speed: number;
  color: number;
  /** 素の攻撃（魔物）。humanoid は weapons から1つ持つ */
  attack?: { damage: number; range: number; cooldown: number; accuracy: number };
  weapons?: string[];
  armorChance?: number; // 防具を着ている確率
  armors?: string[]; // 着ている防具の候補（省略時はふわ毛の服）
  /** 倒したときに落とす魔石の数（魔物） */
  manastone?: number;
  /** 襲撃の規模を何体分として数えるか（強い敵ほど大きい。省略時 1。デバッグ・テストの体数指定用） */
  weight?: number;
  /** 脅威ポイントのコスト（素の強さ。武器・防具のぶんは enemyPoints で足す） */
  points: number;
  /** 魔物の食べ物: meat=動物の死体を食べ、おなかがすくと動物も狙う・graze=肥えた地面で養分をとる（人型は持ち物の食料） */
  diet?: 'meat' | 'graze';
}

export const ENEMIES: EnemyDef[] = [
  { key: 'slime', points: 20, name: 'スライム', humanoid: false, body: 'slime', bodySize: 0.5, build: 0.5, speed: 0.6, color: 0x7ad86a, diet: 'graze', manastone: 1, attack: { damage: 5, range: 1.5, cooldown: 80, accuracy: 0.7 } },
  { key: 'wolf', points: 35, name: '牙狼', humanoid: false, body: 'quadruped', bodySize: 0.9, build: 1, speed: 1.4, color: 0x7a7480, diet: 'meat', manastone: 1, attack: { damage: 8, range: 1.5, cooldown: 70, accuracy: 0.75 } },
  { key: 'bandit', points: 30, name: '盗賊', humanoid: true, body: 'humanlike', bodySize: 1, build: 1, speed: 1.0, color: 0xc0543c, weapons: ['club', 'knife', 'spear', 'smallbow', 'club', 'sword:wood', 'hammer', 'shortbow'], armorChance: 0.3 },
  { key: 'ogre', points: 120, name: '大鬼', humanoid: false, body: 'humanlike', bodySize: 2.4, build: 3, speed: 0.7, color: 0x9a5a4a, diet: 'meat', weight: 3, manastone: 5, attack: { damage: 18, range: 1.5, cooldown: 130, accuracy: 0.7 } },
  {
    key: 'raider', points: 50, name: '黒爪の精鋭', humanoid: true, body: 'humanlike', bodySize: 1.15, build: 1, speed: 1.0, color: 0x3a3440, weight: 1.5,
    weapons: ['sword:iron', 'crossbow', 'longbow'], armorChance: 0.7, armors: ['plate:wood', 'plate:iron'],
  },
  { key: 'rogueMage', points: 30, name: 'はぐれ魔術師', humanoid: true, body: 'humanlike', bodySize: 0.9, build: 1, speed: 0.95, color: 0x7a4ab0, weapons: ['twigstaff', 'twigstaff', 'staff'], armorChance: 0.1 },
];

export const ENEMY_BY_KEY = Object.fromEntries(ENEMIES.map((e) => [e.key, e])) as Record<string, EnemyDef>;

export interface RaidType {
  key: string;
  name: string;
  members: string[];
  /** 黒爪団の襲撃（敵対しているときだけ来る） */
  bandits?: boolean;
  /** 脅威ポイントがこれ以上のときから来る */
  minPoints: number;
}

export const RAID_TYPES: RaidType[] = [
  { key: 'monsters', name: '魔物の群れ', members: ['slime', 'slime', 'wolf'], minPoints: 0 },
  { key: 'bandits', name: '盗賊団', members: ['bandit', 'bandit', 'rogueMage'], bandits: true, minPoints: 100 },
  { key: 'ogres', name: '大鬼の群れ', members: ['ogre', 'wolf', 'wolf'], minPoints: 220 },
  { key: 'elite', name: '黒爪の精鋭部隊', members: ['raider', 'bandit', 'raider', 'rogueMage'], bandits: true, minPoints: 260 },
];

/** その脅威ポイントで来うる襲撃の種類 */
export function raidCandidates(points: number, banditsHostile: boolean): RaidType[] {
  return RAID_TYPES.filter((r) => points >= r.minPoints && (!r.bandits || banditsHostile));
}

/** 武器・防具ぶんの脅威ポイント（値打ちの2割） */
export const GEAR_POINTS_PER_VALUE = 0.2;

export const BANDIT_NAMES = ['ガルド', 'ジン', 'ロウ', 'ベック', 'ザザ', 'キール', 'ドラン', 'ミスト', 'ヴァン', 'セラ'];
