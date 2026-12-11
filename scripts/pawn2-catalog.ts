/**
 * 新しい人型の絵（src/view/art/pawn2）の見本ページ。ゲームと同じく 4倍のテクスチャを縮めて並べる。
 * npx vite-node scripts/pawn2-catalog.ts <出力.html>
 * 大きさは iPhone の画面の実際の点の数（描画の解像度 2倍）: ふつうのズーム 74×104・最大ズーム 220×308
 */
import { writeFileSync } from 'node:fs';
import { pawn2Svg } from '../src/view/art/pawn2';
import { rollLook } from '../src/sim/looks';
import { SKIN_TONES, HAIR_STYLES, EYE_STYLES, EYE_COLORS, MOUTHS, type PawnLook } from '../src/data/looks';

type Dir = 'front' | 'side' | 'back';
const DIRS: Dir[] = ['front', 'side', 'back'];
const base: PawnLook = { ...rollLook(11, 5, 'kitsune', 'female'), hairColor: 0xee8a2c, eyeColor: 0xf0a020, skin: SKIN_TONES[1], height: 0, build: 0, eyes: 'round', mouth: 'smile' };
const url = (s: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const cell = (label: string, look: PawnLook, dir: Dir = 'front', sleep = false) => ({ label, src: url(pawn2Svg({ look, species: 'kitsune' }, { dir, sleep })) });

const rows: { title: string; big?: boolean; cells: { label: string; src: string }[] }[] = [];
rows.push({ title: '向き（ふつう）', big: true, cells: DIRS.map((d) => cell(d, base, d)) });
for (const d of ['front', 'side'] as Dir[]) rows.push({ title: `目の形（7種＋寝顔・${d}）`, big: true, cells: [...EYE_STYLES.map((e) => cell(e.name, { ...base, eyes: e.key }, d)), cell('寝顔', base, d, true)] });
for (const h of ['long', 'bob', 'pony']) rows.push({ title: `髪型 ${HAIR_STYLES.find((x) => x.key === h)!.name}（正面・横・後ろ）`, big: true, cells: DIRS.map((d) => cell(d, { ...base, hair: h }, d)) });
rows.push({ title: '目の色（8色）', cells: EYE_COLORS.map((c, i) => cell(`色${i + 1}`, { ...base, eyeColor: c })) });
rows.push({ title: '口（4種・正面と横）', cells: MOUTHS.flatMap((m) => [cell(m.name, { ...base, mouth: m.key }), cell(m.name, { ...base, mouth: m.key }, 'side')]) });
rows.push({ title: '肌の色（5種）', cells: SKIN_TONES.map((s, i) => cell(`肌${i + 1}`, { ...base, skin: s })) });
for (const d of DIRS) {
  const cs = [];
  for (const h of [-1, 0, 1]) for (const b of [-1, 0, 1]) cs.push(cell(`背${h} 体${b}`, { ...base, height: h, build: b }, d));
  rows.push({ title: `背丈 × 体つき（${d}）`, cells: cs });
}
const rnd = Array.from({ length: 8 }, (_, i) => rollLook(23, i * 7 + 3, 'kitsune', 'female'));
for (const d of DIRS) rows.push({ title: `ランダムな女性の見た目（${d}・毛色/目/肌/背丈/体つき）`, cells: rnd.map((l, i) => cell(`#${i + 1}`, l, d)) });

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:13px sans-serif;margin:10px;background:#333;color:#eee}
.row{display:flex;gap:10px;align-items:flex-end;margin:4px 0 12px;flex-wrap:wrap}
.cell{text-align:center;font-size:11px}
canvas{display:block;margin:2px auto}
h3{margin:8px 0 2px;font-size:14px}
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
writeFileSync(process.argv[2] ?? 'pawn2-catalog.html', html);
