/**
 * 新しい人型の絵（pawn2）の衣服カタログ。服ごとに 体つき3種 × 正面・横・後ろ を、ふつうのズームと最大ズームで並べる。
 * npx vite-node scripts/pawn2-apparel.ts <出力.html> [服のキー,...]
 */
import { writeFileSync } from 'node:fs';
import { pawn2Svg } from '../src/view/art/pawn2';
import { rollLook } from '../src/sim/looks';
import { SKIN_TONES, type PawnLook } from '../src/data/looks';
import { PAWN2_WEAR } from '../src/view/art/pawn2/clothes';

type Dir = 'front' | 'side' | 'back';
const DIRS: Dir[] = ['front', 'side', 'back'];
const base: PawnLook = { ...rollLook(11, 5, 'kitsune', 'female'), hair: 'long', hairColor: 0xee8a2c, eyeColor: 0xf0a020, skin: SKIN_TONES[1], height: 0, build: 0, eyes: 'round', mouth: 'smile' };
const url = (s: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const only = process.argv[3]?.split(',');
const keys = only ?? [...Object.keys(PAWN2_WEAR).filter((k) => !k.startsWith('_')), '_socks+_shoes', '_kneesocks+_shoes', '_boots'];
const rows: { title: string; big?: boolean; cells: { label: string; src: string }[] }[] = [];
const cell = (label: string, look: PawnLook, dir: Dir, wear: string[]) => ({ label, src: url(pawn2Svg({ look, species: 'kitsune', wear }, { dir })) });
for (const k of keys) {
  const wear = k.split('+');
  for (const b of [-1, 0, 1]) rows.push({ title: `${k}（体つき ${b}）`, big: true, cells: DIRS.map((d) => cell(d, { ...base, build: b }, d, wear)) });
  rows.push({ title: `${k}（髪型ちがい）`, cells: ['bob', 'pony', 'twin', 'short'].flatMap((h) => DIRS.map((d) => cell(`${h} ${d}`, { ...base, hair: h }, d, wear))) });
}
rows.push({ title: '素体', cells: DIRS.map((d) => cell(d, base, d, [])) });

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
    const r=document.createElement('div');r.className='row';root.appendChild(r);
    for(const [w,h] of sizes){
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
writeFileSync(process.argv[2] ?? 'pawn2-apparel.html', html);
