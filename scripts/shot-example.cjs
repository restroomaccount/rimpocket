const { chromium, devices } = require('playwright');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:4173/');
  await p.waitForTimeout(2500);
  await p.click('.splash');                       // 起動画面をタップ
  await p.click('.wood:has-text("新規ゲーム")');   // タイトル→開拓地選び
  await p.click('.btn.go');
  await p.waitForTimeout(800);
  await p.click('.tabs button:has-text("システム")');
  await p.click('button:has-text("デバッグ")');
  await p.click('.tool:has-text("盗賊団を呼ぶ")');
  await p.click('.tool:has-text("ぴよ鳥を呼ぶ")');
  await p.click('.tool:has-text("月見の里の行商人")');
  await p.evaluate(() => { const w = game.world; w.colonists[0].drafted = true; for (const q of ['lleg', 'rleg', 'larm', 'torso']) w.hurtColonist(w.colonists[1], 19, 'cut', q); });
  await p.click('.panel-grip'); await p.click('.panel-grip'); // ふつう→大→小
  await p.mouse.move(195, 300);
  for (let i = 0; i < 4; i++) await p.mouse.wheel(0, 300);
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + '/far1.png' });
  for (let i = 0; i < 6; i++) await p.mouse.wheel(0, 400);
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + '/far2.png' });
  console.log(errs);
  await b.close();
})();
