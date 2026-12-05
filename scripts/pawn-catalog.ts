/**
 * ポーンの見た目カタログをHTMLに書き出す（確認用）。
 * npx vite-node scripts/pawn-catalog.ts <出力.html>
 */
import { writeFileSync } from 'node:fs';
import { pawnSvg, PAWN_W, PAWN_H, type PawnOpt } from '../src/view/art/pawn';
import { rollLook } from '../src/sim/looks';
import { SPECIES } from '../src/data/species';
import { HAIR_STYLES, EYE_STYLES, BANGS } from '../src/data/looks';

const OUT = ['#2e2a38', '#2a3352', '#45305e', '#5a2a3c', '#2c4038', '#4a3530'];
const img = (s: string, scale = Number(process.env.SC ?? 2)) => `<img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}" width="${PAWN_W * scale}" height="${PAWN_H * scale}">`;
let html = '<html><body style="background:#7a9a5a;font:12px sans-serif;margin:8px">';
const row = (title: string, cells: string[]) => (html += `<div style="margin:4px 0"><b>${title}</b><br>${cells.join('')}</div>`);

for (const sp of SPECIES) {
  const cells: string[] = [];
  for (let i = 0; i < 8; i++) {
    const g = i % 2 ? 'male' : 'female';
    const look = rollLook(7, i * 13 + sp.key.length, sp.key, g as 'male');
    cells.push(img(pawnSvg({ look, species: sp.key, outfit: OUT[i % 6] })));
  }
  row(sp.name, cells);
}
const base = rollLook(3, 1, 'neko', 'female');
row('女性の髪型', HAIR_STYLES.filter((h) => h.w[0]).map((h, i) => img(pawnSvg({ look: { ...base, hair: h.key, hairColor: 0xe0822b }, species: 'kitsune', outfit: OUT[i % 6] }))));
row('男性の髪型', HAIR_STYLES.filter((h) => h.w[1]).map((h, i) => img(pawnSvg({ look: { ...base, fem: false, eyes: 'normal', hair: h.key, hairColor: 0x6a4a30 }, species: 'inu', outfit: OUT[i % 6] }))));
row('前髪', BANGS.map((b) => img(pawnSvg({ look: { ...base, bangs: b.key }, species: 'neko', outfit: OUT[1] }))));
row('服', ['gothic', 'lolita', 'witch'].map((k, i) => img(pawnSvg({ look: { ...base, outfit: k }, species: 'neko', outfit: OUT[i] }))).concat(['vest', 'coat'].map((k, i) => img(pawnSvg({ look: { ...base, fem: false, eyes: 'normal', hair: 'short', outfit: k }, species: 'inu', outfit: OUT[i + 3] })))));
row('目', EYE_STYLES.map((e) => img(pawnSvg({ look: { ...base, eyes: e.key, fem: !['normal', 'hoso'].includes(e.key) }, species: 'neko', outfit: OUT[3] }))));
const dirs: PawnOpt[] = [{ nude: true }, { nude: true, dir: 'back' }, { nude: true, dir: 'side' }, {}, { dir: 'back' }, { dir: 'side' }, { sleep: true }, { bath: true }, { hood: '#5a3a30', mask: '#2a2228' }, { hood: '#5a3a30', dir: 'back' }, { hood: '#5a3a30', dir: 'side' }, { pack: '#9a6a3a' }, { pack: '#9a6a3a', dir: 'side' }];
for (const sp of SPECIES) {
  const look = rollLook(11, 5, sp.key, 'female');
  row(`${sp.name} 向き`, dirs.map((o) => img(pawnSvg({ look: { ...look, hair: 'twin' }, species: sp.key, outfit: OUT[2] }, o))));
}
writeFileSync(process.argv[2] ?? 'catalog.html', html + '</body></html>');
