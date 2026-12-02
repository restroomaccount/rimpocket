# RimPocket（仮）

ケモみみ種族が暮らす、スマホ縦画面のコロニー見守りシム（ブラウザゲーム）。

## 技術構成
- TypeScript + Vite
- マップ描画: PixiJS v8 / UI: Preact + CSS
- シミュレーションは描画から独立した純TS（`src/sim`）。固定tick: 1日 = 60,000tick、1倍速 = 60tick/秒（1日16分40秒）
- セーブ: IndexedDB（自動セーブ 1分ごと＋画面非表示時）＋テキスト書き出し/読み込み

## ディレクトリ
```
src/core   時間・乱数・保存などの基盤
src/sim    ゲーム状態とルール（描画非依存）
src/data   地形・種族などのデータ定義
src/view   PixiJS によるマップ描画・カメラ・入力
src/ui     下部パネル・HUD（Preact）
tests      シミュレーションのテスト（Vitest）
```

## 開発
```
npm install
npm run dev     # 開発サーバー
npm test        # テスト
npm run build   # dist/ に本番ビルド
```
main に push すると GitHub Actions で GitHub Pages に自動公開されます。

## マイルストーン
- [x] M1: 縦画面UI骨格、マップ（ズーム/パン/タップ選択）、時間・速度切替、セーブ/ロード
- [x] M2: 住人自律AI・欲求・仕事優先度・基本建築・最小食料循環
- [ ] M3a: 農業・料理・スキル / M3b: 家畜・研究・季節気温・魔法インフラ
- [ ] M4a: 戦闘・ダウン・捕縛 / M4b: 人間関係・イベント・外交
- [ ] M5: バイオーム生成・操作性調整・素材差し替え
