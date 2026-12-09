/**
 * タイトル画面の背景。起動のたびに一枚をランダムに選ぶ。
 * 今は SVG で描いた仮の絵。画像を用意したら public/title/ に置き、
 * TITLE_BACKGROUNDS に `${import.meta.env.BASE_URL}title/xxx.png` のように足す（縦長 9:19.5 くらいが目安）。
 */

const W = 390;
const H = 844;

/** 星や雪の位置を決める小さな擬似乱数（見た目だけ。ゲームの乱数は使わない） */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const svg = (body: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`;

/** ケモみみの子のシルエット（x,y は足元） */
function kemo(x: number, y: number, s: number, fill: string, flip = false): string {
  const t = `translate(${x} ${y}) scale(${flip ? -s : s} ${s})`;
  return `<g transform="${t}" fill="${fill}">
    <path d="M-9 -38 L-12 -52 L-3 -44 Z M9 -38 L12 -52 L3 -44 Z"/>
    <circle cx="0" cy="-36" r="10"/>
    <path d="M-8 -26 Q-10 -10 -9 0 L9 0 Q10 -10 8 -26 Z"/>
    <path d="M8 -6 Q22 -8 20 -22 Q24 -10 10 -2 Z"/>
  </g>`;
}

function stars(n: number, seed: number, maxY: number): string {
  const r = lcg(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const y = r() * maxY;
    const rad = 0.5 + r() * 1.3;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(2)}" fill="#fff" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`;
  }
  return out;
}

function pines(xs: number[], base: number, h: number, fill: string): string {
  return xs
    .map((x, i) => {
      const hh = h * (0.8 + ((i * 37) % 10) / 25);
      return `<path d="M${x} ${base - hh} L${x - hh * 0.32} ${base} L${x + hh * 0.32} ${base} Z" fill="${fill}"/>`;
    })
    .join('');
}

/** 月夜の開拓地 */
function nightScene(): string {
  return svg(`
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#070b1e"/><stop offset="0.55" stop-color="#1b2550"/><stop offset="1" stop-color="#3a3560"/>
      </linearGradient>
      <radialGradient id="moon" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0.6" stop-color="#fff6d8"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="fire" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffb24a" stop-opacity="0.9"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${stars(120, 7, 520)}
    <circle cx="290" cy="300" r="90" fill="url(#moon)" opacity="0.35"/>
    <circle cx="290" cy="300" r="44" fill="#fff4cf"/>
    <path d="M0 600 Q90 540 200 580 T390 560 L390 ${H} L0 ${H} Z" fill="#232347"/>
    ${pines([20, 48, 330, 362, 384], 600, 90, '#1a1a38')}
    <path d="M0 660 Q130 610 260 650 T390 640 L390 ${H} L0 ${H} Z" fill="#17172e"/>
    <g fill="#100f22">
      <rect x="60" y="610" width="90" height="56"/>
      <path d="M50 614 L105 572 L160 614 Z"/>
    </g>
    <rect x="76" y="626" width="18" height="16" fill="#ffc768"/>
    <rect x="116" y="626" width="18" height="16" fill="#ffc768"/>
    <circle cx="230" cy="690" r="60" fill="url(#fire)"/>
    <path d="M222 700 Q230 670 238 700 Z" fill="#ffcf6a"/>
    ${kemo(200, 708, 1.1, '#0b0a18')}
    ${kemo(262, 708, 1.0, '#0b0a18', true)}
    <rect y="720" width="${W}" height="${H - 720}" fill="#0b0a18"/>
  `);
}

/** 夕焼けの丘 */
function duskScene(): string {
  return svg(`
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2b1c40"/><stop offset="0.4" stop-color="#9a3f5a"/><stop offset="0.7" stop-color="#f08a4b"/><stop offset="1" stop-color="#ffd28a"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${stars(30, 21, 200)}
    <circle cx="140" cy="560" r="70" fill="#ffe2a0" opacity="0.9"/>
    <path d="M0 540 Q100 500 190 540 T390 520 L390 ${H} L0 ${H} Z" fill="#7a3b5e"/>
    <path d="M0 600 Q120 560 250 600 T390 590 L390 ${H} L0 ${H} Z" fill="#552a4a"/>
    ${pines([280, 300, 318, 340, 360], 600, 70, '#3e1f3a')}
    <path d="M0 680 Q160 630 390 680 L390 ${H} L0 ${H} Z" fill="#2e1830"/>
    <g stroke="#2e1830" stroke-width="3" fill="none">
      <path d="M40 690 L40 650 M90 676 L90 640 M140 668 L140 634"/>
      <path d="M40 660 L140 644"/>
    </g>
    ${kemo(250, 668, 1.15, '#1d0f20')}
    <g fill="#1d0f20"><ellipse cx="300" cy="664" rx="14" ry="8"/><circle cx="312" cy="656" r="6"/><path d="M308 651 L310 644 L314 650 Z"/></g>
    <rect y="720" width="${W}" height="${H - 720}" fill="#1d0f20"/>
  `);
}

/** 雪の森の小屋 */
function snowScene(): string {
  const r = lcg(99);
  let flakes = '';
  for (let i = 0; i < 140; i++) flakes += `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * H).toFixed(1)}" r="${(1 + r() * 2.2).toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`;
  return svg(`
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1c2f4a"/><stop offset="0.6" stop-color="#5b7a9c"/><stop offset="1" stop-color="#a9c1d6"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffcf7a" stop-opacity="0.7"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${pines([10, 40, 70, 300, 330, 360, 388], 590, 120, '#3c5674')}
    <path d="M0 590 Q120 560 220 585 T390 575 L390 ${H} L0 ${H} Z" fill="#dfe9f2"/>
    ${pines([30, 352], 660, 150, '#263c55')}
    <path d="M0 660 Q200 620 390 660 L390 ${H} L0 ${H} Z" fill="#eef4f9"/>
    <g>
      <rect x="150" y="600" width="110" height="62" fill="#5a3d2b"/>
      <path d="M138 606 L205 556 L272 606 Z" fill="#f4f8fb"/>
      <rect x="170" y="618" width="20" height="18" fill="#ffcf7a"/>
      <rect x="222" y="626" width="22" height="36" fill="#3a2518"/>
      <circle cx="180" cy="627" r="40" fill="url(#glow)"/>
    </g>
    ${kemo(120, 690, 1.05, '#24364c')}
    ${flakes}
  `);
}

export const TITLE_BACKGROUNDS: string[] = [nightScene(), duskScene(), snowScene()];

export function pickTitleBackground(): string {
  return TITLE_BACKGROUNDS[Math.floor(Math.random() * TITLE_BACKGROUNDS.length)];
}
