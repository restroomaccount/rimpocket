/**
 * 住人が装備している衣服 → 絵の部品（Apparel）。
 * - 衣服は def の色。tint: 'o' は住人の服の色（IDから決まる暗めの色）、'a' は住人の差し色（パステル）
 * - 防具は徴兵中だけ一番上に描く
 * - 何も着ていなければ空（素体のまま）
 */
import { GEAR_BY_KEY, CLOTHES_SLOTS } from '../../data/gear';
import { STUFF_BY_KEY } from '../../data/stuff';
import type { Colonist } from '../../sim/types';
import type { Apparel } from './body';
import { hex, mix } from './svg';

const WHITE = '#f8f4f0';
const SOCK = '#2a2430';
const SHOE = '#3a2834';

/** 部品: [絵のキー, 重ね順, 色, 差し色, 3つめの色] */
type Part = [key: string, layer: number, color?: string, accent?: string, accent2?: string];
interface Pal {
  /** 衣服の色 */
  c: string;
  /** 住人の服の色（暗め） */
  o: string;
  /** 住人の差し色（パステル） */
  a: string;
  fem: boolean;
  /** 材質（防具の塗り分け） */
  stuff?: string;
}

/** 重ね順: 下着0 < 靴下1 < 靴2 < 下3 < 上4 < ワンピース5 < 外套6 < 飾り7 < 防具8 */
const DRESS: Record<string, (p: Pal) => Part[]> = {
  // 下着
  underM: (p) => [['briefs', 0, p.c]],
  underF: (p) => [['cami', 0, p.c, p.a], ['panties', 0, p.c, p.a]],
  trunks: (p) => [['swimTrunks', 0, p.c, WHITE]],
  bikini: (p) => [['bikiniTop', 0, p.c, WHITE], ['bikiniBottom', 0, p.c, WHITE]],
  lingerie: (p) => [['lingerieTop', 0, p.c, '#e8c8e0'], ['lingerieBottom', 0, p.c, '#e8c8e0']],
  // 上
  dressshirt: (p) => [['wshirt', 4, p.c, p.o]],
  tunic: (p) => [['tunic', 4, p.c]],
  blouse: (p) => [['blouse', 4, p.a]],
  vestshirt: (p) => [['shirt', 4, WHITE], ['vest', 4.5, dk(p.o, 0.15), p.a]],
  hoodie: (p) => [['hoodie', 4, p.c]],
  sweater: (p) => [['sweater', 4.2, p.c]],
  duffle: (p) => [['duffle', 6, p.c]],
  longcoat: (p) => [['shirt', 4, WHITE], ['coat', 6, p.o, p.a]],
  // 下
  pants: (p) => [['socks', 1, SOCK], ['shoes', 2, SHOE], ['pants', 3, p.c]],
  shorts: (p) => [['socks', 1, SOCK], ['shoes', 2, SHOE], ['shorts', 3, p.c]],
  skirt: (p) => [['kneesocks', 1, SOCK, p.a], ['shoes', 2, SHOE], ['skirt', 3, p.c, p.a]],
  shortsknee: (p) => [['kneesocks', 1, SOCK, p.a], ['shoes', 2, SHOE], ['hotpants', 3, p.c]],
  woolpants: (p) => [['boots', 2, SHOE], ['pants', 3, p.c]],
  hakama: (p) => [['socks', 1, WHITE], ['shoes', 2, '#4a3a2a', '#c84a4a'], ['hakama', 3, p.c]],
  jumperskirt: (p) => [['kneesocks', 1, WHITE, p.a], ['shoes', 2, SHOE], ['jumperSkirt', 3.5, p.o, p.a]],
  // 上下
  onepiece: (p) => [['socks', 1, WHITE], ['shoes', 2, SHOE], ['onepiece', 5, p.c, p.a]],
  bigtee: (p) => [['socks', 1, WHITE], ['shoes', 2, SHOE], ['bigtee', 5, p.c, p.a]],
  witchdress: (p) => [['kneesocks', 1, SOCK], ['shoes', 2, SHOE], ['witchDress', 5, p.o, p.a]],
  gothicdress: (p) => [['kneesocks', 1, SOCK], ['shoes', 2, SHOE], ['gothicDress', 5, p.o, p.a]],
  butler: (p) => [['shoes', 2, SHOE], ['pants', 3, p.c], ['shirt', 4, WHITE], ['tailcoat', 6, p.c, p.a], ['gloves', 7, WHITE]],
  maid: (p) => [['kneesocks', 1, WHITE, p.a], ['shoes', 2, SHOE], ['maidDress', 5, p.c, p.a], ['apron', 5.5, WHITE]],
  yukata: (p) => [['socks', 1, WHITE], ['shoes', 2, '#a87a4a', '#c84a4a'], ['kimonoSkirt', 4.8, p.c, WHITE, WHITE], ['kimono', 5, p.c, p.fem ? '#f0c8d8' : '#c8b890']],
  furisode: (p) => [['socks', 1, WHITE], ['shoes', 2, '#a87a4a', '#c84a4a'], ['kimonoSkirt', 4.8, p.c, '#f8d860', '#f8d0e0'], ['furisode', 5, p.c, '#f8d860']],
  montsuki: (p) => [['socks', 1, WHITE], ['shoes', 2, '#4a3a2a', WHITE], ['hakama', 3, '#6a6a78'], ['kimono', 5, p.c, '#4a4a58']],
  wedding: (p) => [['shoes', 2, WHITE], ['weddingDress', 5, p.c, p.a]],
  tuxedo: (p) => [['shoes', 2, SHOE], ['pants', 3, p.c], ['shirt', 4, WHITE], ['tuxJacket', 6, p.c]],
  santa: (p) => [['boots', 2, SHOE], ...(p.fem ? [] : [['pants', 3, p.c] as Part]), ['santa', 5, p.c]],
  // 装飾品
  muffler: (p) => [['muffler', 7, p.c]],
  parasol: (p) => [['parasol', 7.5, p.c, p.a]],
  // 防具
  coat: (p) => [['furVest', 8, p.c]],
  leatherarmor: (p) => [['leatherArmor', 8, STUFF_BY_KEY[p.stuff ?? '']?.color[0] ?? p.c]],
  plate: (p) => [[p.stuff === 'wood' ? 'woodPlate' : 'ironPlate', 8, PLATE_COLOR[p.stuff ?? ''] ?? STUFF_BY_KEY[p.stuff ?? '']?.color[0] ?? p.c]],
};

/** 頭にのせるもの（体の部品ではなく、頭の絵に重ねる） */
const HEAD_ITEMS: Record<string, (p: Pal) => Part> = {
  strawhat: (p) => ['strawhat', 9, p.c, '#c84a4a'],
  knitcap: (p) => ['knitcap', 9, p.c],
  beret: (p) => ['beret', 9, p.c],
  flowercrown: (p) => ['flowercrown', 9, p.c, p.a],
  witchhat: (p) => ['witchhat', 9, p.c, '#9a6cf0'],
  veil: (p) => ['veil', 9, p.c, p.a],
  headdress: (p) => ['headdress', 9, p.c, '#2a2228'],
};

/** 鎧の材質ごとの色（木・鉄は元の絵の色。ほかは材質の色） */
const PLATE_COLOR: Record<string, string> = { wood: '#9a6a3a', iron: '#9aa0ac' };

const dk = (c: string, t: number) => mix(parseInt(c.slice(1), 16), 0x140c18, t);

/** 住人の着ている衣服の絵の部品（drafted なら防具も） */
export function colonistApparel(c: Colonist, outfit: string): Apparel[] {
  const base: Pal = { c: '', o: outfit, a: hex(c.look.accent), fem: c.look.fem };
  const out: Apparel[] = [];
  const add = (def: string, stuff?: string) => {
    const d = GEAR_BY_KEY[def];
    if (!d) return;
    const p = { ...base, c: hex(d.color), stuff: stuff ?? d.stuff };
    const parts = [...(DRESS[def]?.(p) ?? []), ...(HEAD_ITEMS[def] ? [HEAD_ITEMS[def](p)] : [])];
    for (const [key, layer, color, accent, accent2] of parts) out.push({ key, layer, color: color ?? p.c, accent: accent ?? p.a, ...(accent2 ? { accent2 } : {}) });
  };
  for (const s of CLOTHES_SLOTS) {
    const g = c.gear[s];
    if (g) add(g.def);
  }
  if (c.drafted && c.gear.armor) add(c.gear.armor.def, c.gear.armor.stuff);
  return out;
}

/** 住人の着ている服のキー（新しい絵 pawn2 用。drafted なら防具も「キー:材質」で） */
export function colonistWear(c: Colonist): string[] {
  const out: string[] = [];
  for (const s of CLOTHES_SLOTS) {
    const g = c.gear[s];
    if (g) out.push(g.def);
  }
  if (c.drafted && c.gear.armor) out.push(c.gear.armor.stuff ? `${c.gear.armor.def}:${c.gear.armor.stuff}` : c.gear.armor.def);
  return out;
}

/** 見た目が変わったかを調べるキー */
export function apparelSig(c: Colonist): string {
  let s = c.drafted && c.gear.armor ? `${c.gear.armor.def}@${c.gear.armor.stuff ?? ''}` : '';
  for (const k of CLOTHES_SLOTS) s += `|${c.gear[k]?.def ?? ''}`;
  return s;
}
