/** 襲撃してくる敵。humanoid は捕縛でき、武器を落とす */
export interface EnemyDef {
  key: string;
  name: string;
  humanoid: boolean;
  hp: number;
  speed: number;
  color: number;
  /** 素の攻撃（魔物）。humanoid は weapons から1つ持つ */
  attack?: { damage: number; range: number; cooldown: number; accuracy: number };
  weapons?: string[];
  armorChance?: number; // 防具を着ている確率
}

export const ENEMIES: EnemyDef[] = [
  { key: 'slime', name: 'スライム', humanoid: false, hp: 35, speed: 0.6, color: 0x7ad86a, attack: { damage: 5, range: 1.5, cooldown: 80, accuracy: 0.7 } },
  { key: 'wolf', name: '牙狼', humanoid: false, hp: 55, speed: 1.4, color: 0x7a7480, attack: { damage: 8, range: 1.5, cooldown: 70, accuracy: 0.75 } },
  { key: 'bandit', name: '盗賊', humanoid: true, hp: 100, speed: 1.0, color: 0xc0543c, weapons: ['woodsword', 'stonehammer', 'shortbow'], armorChance: 0.3 },
  { key: 'rogueMage', name: 'はぐれ魔術師', humanoid: true, hp: 80, speed: 0.95, color: 0x7a4ab0, weapons: ['staff'], armorChance: 0.1 },
];

export const ENEMY_BY_KEY = Object.fromEntries(ENEMIES.map((e) => [e.key, e])) as Record<string, EnemyDef>;

export const RAID_TYPES = [
  { key: 'monsters', name: '魔物の群れ', members: ['slime', 'slime', 'wolf'] },
  { key: 'bandits', name: '盗賊団', members: ['bandit', 'bandit', 'rogueMage'] },
];

export const BANDIT_NAMES = ['ガルド', 'ジン', 'ロウ', 'ベック', 'ザザ', 'キール', 'ドラン', 'ミスト', 'ヴァン', 'セラ'];
