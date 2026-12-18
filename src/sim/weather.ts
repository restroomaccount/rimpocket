import { TICKS_PER_HOUR } from '../core/time';
import { BIOME_BY_KEY } from '../data/biomes';
import { TERRAINS } from '../data/terrain';
import { THING_BY_KEY, thingName } from '../data/things';
import {
  LIGHTNING_BURN, LIGHTNING_DAMAGE, SKIES, SKY_BY_KEY, SNOW_BACK_TEMP, SNOW_MAX, SNOW_TEMP, isRainy, type SkyKind,
} from '../data/weather';
import { hurtAnimal } from './animals';
import { emote } from './colonist';
import { ignite } from './fire';
import type { World } from './world';

/** 今の天気（until で次の天気に変わる） */
export interface Sky {
  kind: SkyKind;
  until: number;
  /** 大火事の救済で降らせた雨（気温が低くても雪に変わらない） */
  relief?: boolean;
}

/** 天気の更新間隔（tick）。雷もこの間隔で判定する */
export const SKY_STEP = 60;
/** 積雪の更新間隔（tick） */
export const SNOW_STEP = 250;
/** 雪の1回あたりの積もり方（薄雪まで約2時間・深雪まで約6時間） */
export const SNOW_RATE = 1;
/** 雷の見た目が残る時間（tick） */
export const STRIKE_SHOW = 50;

/** 次の天気を選ぶ（気温とバイオームの雨の多さで重みが変わる） */
export function rollSky(w: World): SkyKind {
  const t = w.outdoor();
  const rain = BIOME_BY_KEY[w.biome]?.rain ?? 1;
  const weights = SKIES.map((s): [SkyKind, number] => {
    if (s.key === 'clear') return [s.key, s.weight];
    if (s.key === 'snow') return [s.key, t <= SNOW_TEMP ? (SKY_BY_KEY.rain.weight + SKY_BY_KEY.drizzle.weight) * rain : 0];
    if (s.key === 'rain' || s.key === 'drizzle') return [s.key, t <= SNOW_TEMP ? 0 : s.weight * rain];
    return [s.key, t <= 0 ? 0 : s.weight * rain]; // 雷雨・暴風雨は凍える日には起きない
  });
  const total = weights.reduce((a, [, n]) => a + n, 0);
  let r = w.rng.next() * total;
  for (const [k, n] of weights) if ((r -= n) < 0) return k;
  return 'clear';
}

export function setSky(w: World, kind: SkyKind, hours?: number): void {
  const d = SKY_BY_KEY[kind];
  const prev = w.sky.kind;
  const h = hours ?? d.hours[0] + w.rng.next() * (d.hours[1] - d.hours[0]);
  w.sky = { kind, until: w.tick + Math.round(h * TICKS_PER_HOUR) };
  if (prev === kind) return;
  w.version++;
  const msg = SKY_MESSAGE[kind];
  if (kind === 'thunder' || kind === 'rainstorm') w.notice(`${d.icon} ${msg}`);
  else w.onLog(`${d.icon} ${msg}`);
}

const SKY_MESSAGE: Record<SkyKind, string> = {
  clear: '空が晴れわたった',
  rain: '雨が降りだした',
  drizzle: '霧雨が降りだした（遠くが見えにくい）',
  snow: '雪が降りだした',
  thunder: '雷雨になった！ 落雷に気をつけて',
  rainstorm: '暴風雨になった！ 遠くが見えにくい',
};

/** 天気の移り変わりと雷（SKY_STEP ごと） */
export function tickSky(w: World): void {
  if (w.tick >= w.sky.until) setSky(w, rollSky(w));
  // 気温で雨と雪が入れ替わる
  const t = w.outdoor();
  const k = w.sky.kind;
  if (k === 'snow' && t > SNOW_BACK_TEMP) (w.sky.kind = 'rain'), w.onLog('☂ 雪が雨に変わった'), w.version++;
  else if ((k === 'rain' || k === 'drizzle') && t <= SNOW_TEMP && !w.sky.relief) (w.sky.kind = 'snow'), w.onLog('❄ 雨が雪に変わった'), w.version++;
  // 雷
  const per = SKY_BY_KEY[w.sky.kind].lightning;
  if (per > 0 && w.rng.next() < (per * SKY_STEP) / TICKS_PER_HOUR) {
    const i = w.rng.int(w.width * w.height);
    if (!w.roofed(i)) strikeLightning(w, i); // 屋根の下には落ちない
  }
  if (w.strikes.length && w.strikes[0].at + STRIKE_SHOW < w.tick) w.strikes = w.strikes.filter((s) => s.at + STRIKE_SHOW >= w.tick);
}

/** 落雷: 落ちたマスの物・自然の壁の耐久度を削り、火をつける。そこにいる者はやけどする */
export function strikeLightning(w: World, i: number): void {
  const [x, y] = w.xy(i);
  w.strikes.push({ i, at: w.tick });
  const th = w.mainAt(i);
  let hit = '';
  if (th && !th.bp && w.thingHp(th) > 0) {
    hit = thingName(th);
    w.damageThing(th, LIGHTNING_DAMAGE, '落雷');
  } else if (TERRAINS[w.map.tiles[i]].hp) w.damageRock(i, LIGHTNING_DAMAGE);
  const burn = () => LIGHTNING_BURN[0] + w.rng.int(LIGHTNING_BURN[1] - LIGHTNING_BURN[0] + 1);
  const hurt: string[] = [];
  for (const c of w.colonists) {
    if (c.x !== x || c.y !== y || c.carriedBy) continue;
    w.hurtColonist(c, burn(), 'burn');
    if (!c.downed) emote(c, w, 'ビリビリ！', 120);
    hurt.push(c.name);
  }
  for (const e of w.enemies) if (e.x === x && e.y === y && !e.gone && !e.carriedBy) w.hurtEnemy(e, burn(), 'burn');
  for (const a of w.animals) if (a.x === x && a.y === y && !a.gone) hurtAnimal(w, a, burn(), undefined, 'burn');
  ignite(w, i, 0.7, true);
  if (hurt.length) w.notice(`⚡ ${hurt.join('・')}に雷が落ちた！`);
  else if (w.inHome(i)) w.notice(`⚡ 拠点に雷が落ちた${hit ? `（${hit}）` : ''}`);
}

/** 雪が積もるマス: 屋根のない通れる地面。浅瀬・水と壁の上には積もらない */
export function snowable(w: World, i: number): boolean {
  const t = TERRAINS[w.map.tiles[i]];
  if (!t.passable || t.key === 'shallow') return false;
  const m = w.mainGrid[i];
  if (m) {
    const th = w.things.get(m)!;
    if (!th.bp && THING_BY_KEY[th.def].blocks) return false;
  }
  return !w.roofed(i);
}

/** 積雪の更新（SNOW_STEP ごと）: 雪の日は積もり、0℃を超えると解ける（雨だと早い） */
export function tickSnow(w: World): void {
  const snowing = w.sky.kind === 'snow';
  const t = w.outdoor();
  const melt = (t > 0 ? t * 0.08 : 0) + (t > 0 && isRainy(w.sky.kind) ? 1 : 0);
  if (!snowing && !w.snowAny) return;
  let any = false;
  const s = w.snow;
  for (let i = 0; i < s.length; i++) {
    const before = s[i];
    if (!snowing && !before) continue;
    let v = before;
    if (!snowable(w, i)) v = 0;
    else {
      if (snowing) v = Math.min(SNOW_MAX, v + SNOW_RATE);
      if (melt) v = Math.max(0, v - melt);
    }
    if (v !== before) w.setSnow(i, v);
    if (v) any = true;
  }
  w.snowAny = any;
}

