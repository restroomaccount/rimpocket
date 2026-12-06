/**
 * 魔法。熟練度（Lv0〜10）は累計の使用回数 profUses で上がり、1段ごとに効果がはっきり伸びる。
 * 時間はゲーム内の時間（1時間 = 2500 tick）。
 */
export interface SpellDef {
  key: string;
  name: string;
  icon: string;
  /** 消費マナ */
  cost: number;
  /** cast = 使うと効果、toggle = オン/オフ */
  kind: 'cast' | 'toggle';
  /** 自動使用を選べるか / 覚えたときの初期値 */
  autoAllowed: boolean;
  autoDefault: boolean;
  /** 熟練度 Lv1..10 に必要な累計の使用回数 */
  profUses: number[];
  desc: string;
}

export const MAX_PROF = 10;

export const SPELLS: SpellDef[] = [
  {
    key: 'focus', name: '集中持続', icon: '🧘', cost: 5, kind: 'cast', autoAllowed: true, autoDefault: true,
    profUses: [8, 20, 36, 56, 80, 110, 145, 185, 230, 280],
    desc: 'しばらくのあいだマナの回復が速くなる',
  },
  {
    key: 'boost', name: '身体強化', icon: '💪', cost: 0, kind: 'toggle', autoAllowed: false, autoDefault: false,
    profUses: [25, 60, 110, 175, 255, 350, 460, 590, 740, 900],
    desc: 'オンの間、最大マナが減るかわりに体が強くなる（受けるダメージ減・近接ダメージ増・運べる量・移動速度）。オンにした回数（6時間に1回まで）と、オンのまま6時間ごとに1回と数える',
  },
  {
    key: 'clean', name: 'クリーニング', icon: '🫧', cost: 10, kind: 'cast', autoAllowed: true, autoDefault: false,
    profUses: [60, 150, 280, 450, 660, 920, 1230, 1600, 2030, 2500],
    desc: 'まわりの汚れを一度に落とす。自動ではコロニーゾーンの中で汚れが3マス以上あるときに使う',
  },
];
export const SPELL_BY_KEY = Object.fromEntries(SPELLS.map((s) => [s.key, s])) as Record<string, SpellDef>;

/** 熟練度ごとの効果 */
export function focusEffect(p: number) {
  return { bonus: 0.05 + 0.015 * p, hours: 24 + 3 * p, interval: 72 - 4 * p };
}
export function boostEffect(p: number) {
  return { manaPenalty: 30 - 2.5 * p, guard: 0.2 + 0.025 * p, melee: 0.2 + 0.04 * p, carry: 10 + 3 * p, move: 0.1 + 0.025 * p };
}
export function cleanEffect(p: number) {
  return { radius: p >= 9 ? 4 : p >= 6 ? 3 : p >= 3 ? 2 : 1, interval: 3 - 0.25 * p };
}
/** 熟練度ごとの間隔（時間）。toggle は 0 */
export function spellInterval(key: string, p: number): number {
  return key === 'focus' ? focusEffect(p).interval : key === 'clean' ? cleanEffect(p).interval : 0;
}
/** 熟練度の説明（UI用） */
export function spellEffectText(key: string, p: number): string {
  if (key === 'focus') {
    const e = focusEffect(p);
    return `${e.hours}時間、マナ回復+${e.bonus.toFixed(3).replace(/0$/, '')}/分（間隔${e.interval}時間）`;
  }
  if (key === 'boost') {
    const e = boostEffect(p);
    return `最大マナ−${e.manaPenalty}・受けるダメージ−${Math.round(e.guard * 100)}%・近接+${Math.round(e.melee * 100)}%・運搬+${e.carry}kg・移動+${Math.round(e.move * 100)}%`;
  }
  if (key === 'clean') {
    const e = cleanEffect(p);
    const n = e.radius * 2 + 1;
    const h = Math.floor(e.interval), m = Math.round((e.interval - h) * 60);
    return `${n}×${n}マスの汚れを落とす（間隔${h}時間${m ? `${m}分` : ''}）`;
  }
  return '';
}
