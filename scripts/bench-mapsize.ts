// マップサイズごとのシミュレーションの重さを測る: npx vite-node scripts/bench-mapsize.ts [日数]
import { World } from '../src/sim/world';

const days = Number(process.argv[2] ?? 1);
for (const size of [100, 125, 200, 250, 325, 400]) {
  let t0 = performance.now();
  const w = World.create(12345, 'temperate', size);
  const gen = performance.now() - t0;
  const ticks = days * 60000;
  let worst = 0;
  t0 = performance.now();
  for (let i = 0; i < ticks; i++) {
    const s = performance.now();
    w.step();
    worst = Math.max(worst, performance.now() - s);
  }
  const ms = performance.now() - t0;
  const save = JSON.stringify(w.serialize?.() ?? {}).length;
  console.log(`${size}x${size}: 生成 ${gen.toFixed(0)}ms / 1tick平均 ${(ms / ticks).toFixed(3)}ms 最悪 ${worst.toFixed(1)}ms / things ${w.things.size} animals ${w.animals.length} / save ${(save / 1024).toFixed(0)}KB`);
}
