/**
 * 男性の素体（区切り6）の見比べページ。女性と男性を 体つき3種 × 3方向 で並べる（素体と、服を着せたもの）。
 * npx vite-node scripts/pawn2-male.ts <出力.html> [服のキー,…]
 */
import { writeFileSync } from 'node:fs';
import { pawn2Svg } from '../src/view/art/pawn2';
import { rollLook } from '../src/sim/looks';
import { SKIN_TONES, EYE_STYLES, type PawnLook } from '../src/data/looks';

type Dir = 'front' | 'side' | 'back';
const DIRS: Dir[] = ['front', 'side', 'back'];
const fem: PawnLook = { ...rollLook(11, 5, 'kitsune', 'female'), hairColor: 0xee8a2c, eyeColor: 0xf0a020, skin: SKIN_TONES[1], height: 0, build: 0, eyes: 'round', mouth: 'smile', hair: 'short', ahoge: false };
const male: PawnLook = { ...fem, fem: false, eyes: 'normal' };
const wear = (process.argv[3] ?? 'tshirt,pants,shoes').split(',').filter(Boolean);
const url = (s: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const cell = (label: string, look: PawnLook, dir: Dir, nude: boolean, w: string[] = []) => ({ label, src: url(pawn2Svg({ look, species: 'kitsune', wear: w }, { dir, nude })) });

const rows: { title: string; big?: boolean; cells: { label: string; src: string }[] }[] = [];
const onlyFace = process.argv[4] === 'face' || process.argv[4]?.startsWith('hair') || process.argv[4]?.startsWith('outfits');
// 服の組み合わせ（outfits=a+b,c+d）: 男性の 3方向（大）と 体つき3種 × 3方向（小）
if (process.argv[4]?.startsWith('outfits=')) {
  const m: PawnLook = { ...male, hair: 'messy' };
  for (const o of process.argv[4].slice(8).split(',')) {
    const w = o.split('+');
    rows.push({ title: `服 ${o}（正面・横・後ろ）`, big: true, cells: DIRS.map((d) => cell(d, m, d, false, w)) });
    rows.push({ title: `服 ${o}（体つき）`, cells: [-1, 0, 1].flatMap((b) => DIRS.map((d) => cell(`体${b} ${d}`, { ...m, build: b }, d, false, w))) });
  }
}
// 髪型（hair=キー,…）: 3方向 × 耳の形4種と、毛色3色
if (process.argv[4]?.startsWith('hair=')) {
  for (const h of process.argv[4].slice(5).split(',')) {
    rows.push({ title: `髪型 ${h}（正面・横・後ろ）`, big: true, cells: DIRS.map((d) => cell(d, { ...male, hair: h }, d, false, wear)) });
    const ears: [string, string, number][] = [['kitsune', 'fox', 0xee8a2c], ['neko', 'cat', 0x2a2430], ['usagi', 'rabbitLop', 0xf4ecdc], ['inu', 'dogPrick', 0x8a5a34]];
    rows.push({ title: `髪型 ${h}（耳と毛色）`, big: true, cells: ears.flatMap(([sp, ear, hc]) => DIRS.map((d) => ({ label: `${ear} ${d}`, src: url(pawn2Svg({ look: { ...male, hair: h, ear, hairColor: hc }, species: sp, wear }, { dir: d })) }))) });
  }
}
// 顔: 目の形ごとに女性と男性（服を着せて、正面と横）
for (const d of (process.argv[4] === 'face' ? ['front', 'side'] : []) as Dir[]) {
  rows.push({ title: `顔（目の形ごと 女/男・${d}）`, big: true, cells: EYE_STYLES.flatMap((e) => [cell(`女 ${e.name}`, { ...fem, eyes: e.key }, d, false, wear), cell(`男 ${e.name}`, { ...male, eyes: e.key }, d, false, wear)]) });
}
for (const nude of onlyFace ? [] : [true, false]) {
  for (const d of DIRS) {
    const cs = [];
    for (const b of [-1, 0, 1]) cs.push(cell(`女 体${b}`, { ...fem, build: b }, d, nude, wear), cell(`男 体${b}`, { ...male, build: b }, d, nude, wear));
    rows.push({ title: `${nude ? '素体' : '服 ' + wear.join('+')}（${d}）`, big: true, cells: cs });
  }
}
const cs = [];
for (const h of [-1, 0, 1]) cs.push(cell(`女 背${h}`, { ...fem, height: h }, 'front', true), cell(`男 背${h}`, { ...male, height: h }, 'front', true));
rows.push({ title: '背丈（素体・正面）', cells: cs });

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:13px sans-serif;margin:10px;background:#333;color:#eee}
.row{display:flex;gap:8px;align-items:flex-end;margin:4px 0 10px;flex-wrap:wrap}
.cell{text-align:center;font-size:11px}
canvas{display:block;margin:2px auto}
h3{margin:6px 0 2px;font-size:14px}
</style></head><body><div id="root"></div><script>
const ROWS=${JSON.stringify(rows)};
const load=(src)=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src;});
(async()=>{
  const root=document.getElementById('root');
  for(const row of ROWS){
    const t=document.createElement('h3');t.textContent=row.title;root.appendChild(t);
    const sizes=row.big?[[74,104],[220,308]]:[[74,104]];
    for(const [w,h] of sizes){
      const r=document.createElement('div');r.className='row';root.appendChild(r);
      for(const c of row.cells){
        const img=await load(c.src);
        const tx=document.createElement('canvas');tx.width=160;tx.height=224;tx.getContext('2d').drawImage(img,0,0,160,224);
        const cv=document.createElement('canvas');cv.width=w+12;cv.height=h+12;const g=cv.getContext('2d');
        g.fillStyle='#6f9a4e';g.fillRect(0,0,cv.width,cv.height);g.imageSmoothingQuality='high';g.drawImage(tx,6,6,w,h);
        const d=document.createElement('div');d.className='cell';d.appendChild(cv);const l=document.createElement('div');l.textContent=c.label;d.appendChild(l);r.appendChild(d);
      }
    }
  }
  document.body.dataset.done='1';
})();
</script></body></html>`;
writeFileSync(process.argv[2] ?? 'pawn2-male.html', html);
