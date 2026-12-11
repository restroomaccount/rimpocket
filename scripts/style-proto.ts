/**
 * 見た目の作り直しの見比べページ（手順2-1）。今の絵と試作を、ゲームと同じ大きさで並べる。
 * npx vite-node scripts/style-proto.ts <出力.html>
 *
 * ゲームと同じく SVG を 4倍（CHAR_RES）でテクスチャにしてから縮める。
 * 大きさは iPhone の画面の実際の点の数（描画の解像度 2倍）:
 *  - ふつうのズーム: 約37×52（CSS）→ 74×104
 *  - 最大ズーム: 約110×160（CSS）→ 220×308
 */
import { writeFileSync } from 'node:fs';
import { pawnSvg } from '../src/view/art/pawn';
import { rollLook } from '../src/sim/looks';
import { protoPawnSvg } from '../src/view/art/proto/foxProto';
import { baseFox5Svg } from '../src/view/art/proto/foxBase5';

const look = { ...rollLook(11, 5, 'kitsune', 'female'), hair: 'long', hairColor: 0xee8a2c };
const cur = pawnSvg({ look, species: 'kitsune', outfit: '#2a2430' });
const items: [string, string][] = [
  ['今の絵', cur],
  ['基準絵5 横', baseFox5Svg({ dir: 'side' })],
  ['試作 正面', protoPawnSvg()],
  ['試作 横', protoPawnSvg({ dir: 'side' })],
  ['試作 後ろ', protoPawnSvg({ dir: 'back' })],
  ['基準絵5の素体 横', baseFox5Svg({ nude: true, dir: 'side' })],
  ['素体 正面', protoPawnSvg({ nude: true })],
  ['素体 横', protoPawnSvg({ nude: true, dir: 'side' })],
  ['素体 後ろ', protoPawnSvg({ nude: true, dir: 'back' })],
];
const data = JSON.stringify(items.map(([t, s]) => [t, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s)]));

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:13px sans-serif;margin:10px;background:#333;color:#eee}
.row{display:flex;gap:14px;align-items:flex-end;margin:6px 0 14px}
.cell{text-align:center}
canvas{display:block;margin:2px auto}
h3{margin:8px 0 2px;font-size:14px}
</style></head><body><div id="root"></div><script>
const ITEMS=${data};
const BGS=[['草','#6f9a4e'],['木の床','#8a6a48'],['石','#77777f']];
const load=(src)=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src;});
(async()=>{
  const root=document.getElementById('root');
  const imgs=await Promise.all(ITEMS.map(([,s])=>load(s)));
  // ゲームと同じ: 4倍の解像度のテクスチャ
  const tex=imgs.map(i=>{const c=document.createElement('canvas');c.width=160;c.height=224;c.getContext('2d').drawImage(i,0,0,160,224);return c;});
  const sec=(title,w,h,bg,sil)=>{
    const t=document.createElement('h3');t.textContent=title;root.appendChild(t);
    const row=document.createElement('div');row.className='row';root.appendChild(row);
    tex.forEach((tx,k)=>{
      const cell=document.createElement('div');cell.className='cell';
      const c=document.createElement('canvas');c.width=w+16;c.height=h+16;const g=c.getContext('2d');
      g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
      if(sil){const s=document.createElement('canvas');s.width=w;s.height=h;const sg=s.getContext('2d');sg.drawImage(tx,0,0,w,h);sg.globalCompositeOperation='source-in';sg.fillStyle='#000';sg.fillRect(0,0,w,h);g.drawImage(s,8,8);}
      else g.drawImage(tx,8,8,w,h);
      cell.appendChild(c);const l=document.createElement('div');l.textContent=ITEMS[k][0];cell.appendChild(l);row.appendChild(cell);
    });
  };
  for(const [n,bg] of BGS) sec('ふつうのズーム（74×104・'+n+'）',74,104,bg,false);
  sec('最大ズーム（220×308）',220,308,'#6f9a4e',false);
  sec('影絵（シルエットで種族がわかるか）',74,104,'#ddd',true);
  document.body.dataset.done='1';
})();
</script></body></html>`;
writeFileSync(process.argv[2] ?? 'style-proto.html', html);
