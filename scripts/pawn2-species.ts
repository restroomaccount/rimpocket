/**
 * 種族ごとの見本ページ（見た目の作り直し 手順5）。種族を並べて、種族らしさ（シルエット・耳・尻尾・毛色）を見比べる。
 * npx vite-node scripts/pawn2-species.ts <出力.html> [種族キー,…]
 * - そろえた条件（同じ髪型・服・体つき）で 女性/男性 × 正面・横・後ろ、その影絵（黒一色。影だけで種族がわかるか）
 * - ランダムな見た目（ゲームと同じ rollLook）を種族ごとに8人
 * 大きさは iPhone の画面の実際の点の数: ふつうのズーム 74×104・最大ズーム 220×308
 */
import { writeFileSync } from 'node:fs';
import { pawn2Svg } from '../src/view/art/pawn2';
import { rollLook } from '../src/sim/looks';
import { SKIN_TONES, type PawnLook } from '../src/data/looks';
import { SPECIES, SPECIES_BY_KEY } from '../src/data/species';

type Dir = 'front' | 'side' | 'back';
const DIRS: Dir[] = ['front', 'side', 'back'];
const keys = (process.argv[3] ?? SPECIES.map((s) => s.key).join(',')).split(',').filter((k) => SPECIES_BY_KEY[k]);
const url = (s: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const WEAR = ['dressshirt', 'pants'];

/** そろえた見た目（種族の1つめの毛色・1つめの耳） */
function plain(sp: string, fem: boolean): PawnLook {
  const d = SPECIES_BY_KEY[sp];
  const l = rollLook(11, 5, sp, fem ? 'female' : 'male');
  return {
    ...l, fem, skin: SKIN_TONES[1], height: 0, build: 0, ahoge: false, mouth: 'smile',
    eyes: fem ? 'round' : 'normal', eyeColor: 0xb07a30, hair: fem ? 'bob' : 'messy', bangs: 'airy',
    hairColor: d.hairColors[fem ? 0 : 4 % d.hairColors.length], ear: d.ears[0][0], earSize: 1, earTip: undefined,
  };
}
interface Cell { label: string; src: string }
const cell = (label: string, look: PawnLook, species: string, dir: Dir, wear = WEAR): Cell => ({ label, src: url(pawn2Svg({ look, species, wear }, { dir })) });

const rows: { title: string; big?: boolean; sil?: boolean; cells: Cell[] }[] = [];
for (const fem of [true, false]) {
  const who = fem ? '女性' : '男性';
  for (const d of DIRS) {
    const cs = keys.map((k) => cell(`${SPECIES_BY_KEY[k].name}`, plain(k, fem), k, d));
    rows.push({ title: `${who}・${d}（同じ髪型と服）`, big: d === 'front', cells: cs });
    rows.push({ title: `${who}・${d} の影絵`, sil: true, cells: cs });
  }
}
for (const k of keys) {
  const sp = SPECIES_BY_KEY[k];
  const ls = Array.from({ length: 8 }, (_, i) => rollLook(31, i * 13 + 7, k, i % 2 ? 'male' : 'female'));
  rows.push({ title: `${sp.name}: ランダムな見た目（ゲームと同じ決め方。服はシャツとズボン）`, cells: ls.map((l, i) => cell(`#${i + 1} ${l.fem ? '女' : '男'}`, l, k, 'front')) });
}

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
        const tx=document.createElement('canvas');tx.width=160;tx.height=224;const tg=tx.getContext('2d');tg.drawImage(img,0,0,160,224);
        if(row.sil){tg.globalCompositeOperation='source-in';tg.fillStyle='#111';tg.fillRect(0,0,160,224);}
        const cv=document.createElement('canvas');cv.width=w+12;cv.height=h+12;const g=cv.getContext('2d');
        g.fillStyle=row.sil?'#e8e4dc':'#6f9a4e';g.fillRect(0,0,cv.width,cv.height);g.imageSmoothingQuality='high';g.drawImage(tx,6,6,w,h);
        const d=document.createElement('div');d.className='cell';d.appendChild(cv);const l=document.createElement('div');l.textContent=c.label;d.appendChild(l);r.appendChild(d);
      }
    }
  }
  document.body.dataset.done='1';
})();
</script></body></html>`;
writeFileSync(process.argv[2] ?? 'pawn2-species.html', html);
