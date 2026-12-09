import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from '../game';
import { BIOMES, BIOME_BY_KEY } from '../data/biomes';
import { TERRAINS } from '../data/terrain';
import { generateMap } from '../sim/map';
import { DEFAULT_MAP_SIZE, MAP_SIZES, MAP_SIZE_BY_KEY } from '../data/mapSizes';

const randSeed = () => (Math.random() * 2 ** 32) >>> 0;

/** 季節ごとの気温の目安（昼の最高・夜の最低を丸めて） */
function tempRange(key: string): { summer: number; winter: number } {
  const b = BIOME_BY_KEY[key];
  return { summer: Math.round(b.tempMean + b.tempAmp + 5), winter: Math.round(b.tempMean - b.tempAmp - 5) };
}

function MapPreview({ seed, biome, size }: { seed: number; biome: string; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const map = useMemo(() => generateMap(seed, size, size, biome), [seed, biome, size]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(map.width, map.height);
    for (let i = 0; i < map.tiles.length; i++) {
      const c = TERRAINS[map.tiles[i]].color;
      img.data[i * 4] = (c >> 16) & 255;
      img.data[i * 4 + 1] = (c >> 8) & 255;
      img.data[i * 4 + 2] = c & 255;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // 開始地点
    ctx.strokeStyle = '#ff4a3a';
    ctx.lineWidth = Math.max(2, map.width / 50);
    ctx.beginPath();
    ctx.arc(map.width / 2, map.height / 2, Math.max(6, map.width / 16), 0, Math.PI * 2);
    ctx.stroke();
  }, [map]);
  return <canvas ref={ref} width={size} height={size} class="map-preview" />;
}

/** 開拓地選び（タイトルの「新規ゲーム」から） */
export function NewGameModal({ game, onBack, hasAutosave }: { game: Game; onBack: () => void; hasAutosave: boolean }) {
  const [biome, setBiome] = useState('temperate');
  const [seed, setSeed] = useState(randSeed);
  const [sizeKey, setSizeKey] = useState(DEFAULT_MAP_SIZE);
  const size = MAP_SIZE_BY_KEY[sizeKey];
  const start = () => {
    game.newGame(seed, biome, size.size);
    game.enterGame(1);
  };
  const b = BIOME_BY_KEY[biome];
  const tr = tempRange(biome);
  return (
    <div class="modal-back">
      <div class="modal newgame" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>開拓地をえらぶ</h2>
          <button class="close static" onClick={onBack} aria-label="もどる">✕</button>
        </div>
        <div class="ng-top">
          <MapPreview seed={seed} biome={biome} size={size.size} />
          <div class="ng-info">
            <b>{b.icon} {b.name}</b>
            <div class="small">難しさ {'★'.repeat(b.difficulty)}{'☆'.repeat(3 - b.difficulty)}</div>
            <div class="small muted">夏 〜{tr.summer}℃ ／ 冬 {tr.winter}℃〜</div>
            <button class="btn small-btn" onClick={() => setSeed(randSeed())}>🎲 別の土地</button>
          </div>
        </div>
        <p class="small">{b.desc}</p>
        <div class="biomes">
          {BIOMES.map((x) => (
            <button class={`biome ${x.key === biome ? 'on' : ''}`} onClick={() => setBiome(x.key)}>
              <span class="bi">{x.icon}</span>
              <span>{x.name}</span>
              <span class="stars">{'★'.repeat(x.difficulty)}</span>
            </button>
          ))}
        </div>
        <div class="ng-label small">マップの広さ</div>
        <div class="mapsizes">
          {MAP_SIZES.map((m) => (
            <button class={`mapsize ${m.key === sizeKey ? 'on' : ''}`} onClick={() => setSizeKey(m.key)}>
              <b>{m.name}</b>
              <span>{m.size}</span>
            </button>
          ))}
        </div>
        <p class="small muted">{size.size}×{size.size}マス。広いほど動物や木が多く、襲撃者や旅人はマップの端から長い道のりを歩いてきます。{size.note ? `（${size.note}）` : ''}</p>
        <p class="muted small">植物は0℃以下では育ちません。寒い土地では温調の魔晶で温めた部屋の中に畑を作るのも手です。</p>
        {hasAutosave && <p class="small warn-note">自動セーブの枠は新しいコロニーで上書きされます。今のコロニーを残したいときは、先にロードしてスロットにセーブしてください。</p>}
        <button class="btn wide go" onClick={start}>この土地ではじめる</button>
      </div>
    </div>
  );
}
