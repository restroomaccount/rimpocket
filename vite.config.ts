/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { execSync } from 'node:child_process';

/** 遊んでいる版を確かめられるよう、コミットとビルド時刻を埋め込む */
function buildLabel(): string {
  let hash = 'dev';
  try {
    hash = execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    /* git が無い環境 */
  }
  const t = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
  return `${hash} (${t} JST)`;
}

export default defineConfig({
  base: './',
  plugins: [preact()],
  define: { __BUILD__: JSON.stringify(buildLabel()) },
  // 何日分もシミュレーションするテストがあるので、遅い CI でも切れないように長めに
  test: { testTimeout: 30_000 },
});
