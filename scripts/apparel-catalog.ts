/**
 * 衣服のカタログをHTMLに書き出す（確認用）。
 * npx vite-node scripts/apparel-catalog.ts <出力.html>
 */
import { writeFileSync } from 'node:fs';
import { pawnSvg, PAWN_W, PAWN_H, type PawnOpt } from '../src/view/art/pawn';
import { rollLook } from '../src/sim/looks';
import { APPAREL } from '../src/data/apparel';
import { GEAR_BY_KEY, slotsOf } from '../src/data/gear';
import { emptyGear, putOn } from '../src/sim/apparel';
import { colonistApparel } from '../src/view/art/dress';
import type { Colonist } from '../src/sim/types';

const sc = Number(process.env.SC ?? 2);
const img = (s: string) => `<img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}" width="${PAWN_W * sc}" height="${PAWN_H * sc}">`;
let html = '<html><body style="background:#7a9a5a;font:12px sans-serif;margin:8px">';
const dirs: PawnOpt[] = [{}, { dir: 'back' }, { dir: 'side' }];
const fem = rollLook(3, 1, 'neko', 'female');
const male = { ...rollLook(5, 2, 'inu', 'male') };

function pawn(defs: string[], female: boolean, drafted = false): string[] {
  const c = { gear: emptyGear(), gender: female ? 'female' : 'male', look: female ? fem : male, drafted } as unknown as Colonist;
  for (const d of defs) putOn(c, { def: d, q: 0 });
  const art = { look: c.look, species: female ? 'neko' : 'inu', outfit: '#45305e', apparel: colonistApparel(c, '#45305e') };
  return dirs.map((o) => img(pawnSvg(art, o)));
}
const cell = (title: string, imgs: string[]) => `<div style="display:inline-block;margin:3px;background:#0002;padding:2px;text-align:center">${imgs.join('')}<br>${title}</div>`;

let cells: string[] = [cell('全裸 女', pawn([], true)), cell('全裸 男', pawn([], false))];
for (const a of APPAREL) {
  const female = a.sex !== 'male';
  const slots = slotsOf(a);
  const base = [female ? 'underF' : 'underM'];
  if (a.slot !== 'under') {
    if (!slots.includes('top')) base.push(female ? 'blouse' : 'dressshirt');
    if (!slots.includes('bottom')) base.push(female ? 'skirt' : 'pants');
  }
  cells.push(cell(a.name, pawn([...base, a.key], female)));
  if (!a.sex && a.slot !== 'head' && a.slot !== 'accessory') cells.push(cell(`${a.name}(男)`, pawn(['underM', ...(slots.includes('top') ? [] : ['dressshirt']), ...(slots.includes('bottom') ? [] : ['pants']), a.key], false)));
}
for (const ar of ['woolcoat', 'woodarmor', 'ironarmor']) cells.push(cell(`${GEAR_BY_KEY[ar].name}(徴兵)`, pawn(['underF', 'blouse', 'skirt', ar], true, true)));
html += cells.join('');
writeFileSync(process.argv[2] ?? 'apparel.html', html + '</body></html>');
