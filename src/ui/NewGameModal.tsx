import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from '../game';
import { BIOMES, BIOME_BY_KEY } from '../data/biomes';
import { TERRAINS } from '../data/terrain';
import { generateMap } from '../sim/map';

const randSeed = () => (Math.random() * 2 ** 32) >>> 0;

/** 季節ごとの気温の目安（昼の最高・夜の最低を丸めて） */
function tempRange(key: string): { summer: number; winter: number } {
  const b = BIOME_BY_KEY[key];
  return { summer: Math.round(b.tempMean + b.tempAmp + 5), winter: Math.round(b.tempMean - b.tempAmp - 5) };
}

function MapPreview({ seed, biome }: { seed: number; biome: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const map = useMemo(() => generateMap(seed, 100, 100, biome), [seed, biome]);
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
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(50, 50, 6, 0, Math.PI * 2);
    ctx.stroke();
  }, [map]);
  return <canvas ref={ref} width={100} height={100} class="map-preview" />;
}

export function NewGameModal({ game }: { game: Game }) {
  const first = game.firstRun;
  const [biome, setBiome] = useState(game.world.biome ?? 'temperate');
  const [seed, setSeed] = useState(randSeed);
  const close = () => game.openModal(null);
  const start = () => {
    if (!first && !confirm('今のコロニーを破棄して新しく始めますか？')) return;
    game.newGame(seed, biome);
    game.firstRun = false;
    game.openModal(null);
    game.setSpeed(1);
  };
  const b = BIOME_BY_KEY[biome];
  const tr = tempRange(biome);
  return (
    <div class="modal-back">
      <div class="modal newgame" onClick={(e) => e.stopPropagation()}>
        <div class="row-between">
          <h2>開拓地をえらぶ</h2>
          {!first && <button class="close static" onClick={close} aria-label="閉じる">✕</button>}
        </div>
        <div class="ng-top">
          <MapPreview seed={seed} biome={biome} />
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
        <p class="muted small">植物は0℃以下では育ちません。寒い土地では温調の魔晶で温めた部屋の中に畑を作るのも手です。</p>
        <button class="btn wide go" onClick={start}>この土地ではじめる</button>
      </div>
    </div>
  );
}
