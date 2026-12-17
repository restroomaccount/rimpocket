# RimPocket 開発メモ（Claude 向け）

ケモみみ種族のコロニー見守りシム。スマホ縦画面専用のブラウザゲーム。RimWorld に着想。
概要・ディレクトリ・マイルストーンは `README.md`、残作業は `docs/TODO.md`、種族の拡張計画は `docs/races-plan.md` を参照。

## 進め方
- **ユーザーへの応答は常に日本語。**
- 分担：Claude が開発、ユーザーはプレイして判断する。仕様の大きな分岐はユーザーに選んでもらう。
- 1つの区切り（機能・マイルストーン）ごとに：実装 → `npm test` → `npm run build` → スクショ確認 → commit → main に push → デプロイ確認 → 日本語で報告。
- 報告には「何ができるようになったか」「確認したこと」「気になった点（バランス等）」を書く。
- 作業が終わったら `README.md` のマイルストーンと `docs/TODO.md` を更新する。

## 技術構成と約束事
- TypeScript + Vite / PixiJS v8（マップ）/ Preact（UI）。テストは Vitest（`tests/sim.test.ts`）。
- **シミュレーションと描画は分離**：`src/sim` は純データとルールのみ（Pixi/Preact を import しない）。`src/view` は World を読むだけ。
- 固定 tick：1日 = 60,000 tick、1倍速 = 60 tick/秒。
- 工数（建築・料理・製作の `work`）は RimWorld と同じ単位：工数1 = 作業速度100%で60 tick（`WORK_UNIT`）。工数50 ≒ 72分。
- 乱数はシード付き（`src/core/rng.ts`）で決定的。**ロード時の正規化や描画で RNG を消費しない**（相性など見た目用はハッシュで決める）。
- 定義はデータ駆動で `src/data` に置く（地形・種族・アイテム・研究・勢力・バイオーム…）。
- 仕事は段階ステートマシン＋予約（`src/sim/jobs.ts` で探し、`src/sim/colonist.ts` で実行）。
- セーブ：IndexedDB の自動セーブ＋テキスト書き出し。形式を変えたら `src/sim/world.ts` の `SAVE_VERSION`（現在 59）を上げ、古いセーブの移行処理を load に書く。
- 通知：`world.notice()` → `game.pushNotice`。メッセージや操作が必要な表示（行商人・判断待ち・襲撃アラート）は**画面右下**にまとめる（`Notices` in `src/ui/App.tsx`）。
- 見た目：SVG で描いた絵を起動時に 2倍解像度でテクスチャ化（`src/view/art/svg.ts`, `textures.ts`、`T(key)` で取得）。地形は 25×25 マスのチャンクに焼き込み、スプライトはテクスチャキーで差分更新、カリング有効。性能目標は iPhone 13 相当で 60fps。
- 人型キャラ（住人・行商人・人型の敵）の呼び出し口は `pawnSvg`（`src/view/art/pawn.ts`、40×56）。装備の衣服（`src/data/apparel.ts`）→ 服のキーの一覧は `colonistWear`（`src/view/art/dress.ts`）。防具は徴兵中だけ描く。衣服の見本は `npx vite-node scripts/pawn2-apparel.ts <出力.html>`。見た目 `PawnLook`（`src/data/looks.ts`）は `rollLook`（`src/sim/looks.ts`、シードとIDのハッシュで乱数を消費しない）で決め、住人はセーブに持つ。テクスチャは見た目ごとに `charT` で必要になったときに作る。見本は デバッグ→見た目カタログ（衣服は デバッグ→衣服カタログ）、または `npx vite-node scripts/pawn-catalog.ts <出力.html>`。
- 見た目の作り直し: ゲームの人型の絵は `src/view/art/pawn2/`（基準絵 `src/view/art/proto/foxBase5.ts` の描き方）に切り替え済み。`pawnSvg`（`pawn.ts`）が pawn2 を呼ぶ。服は服のキーの一覧 `wear`（住人は `colonistWear`）で渡す。前の絵（`oldPawnSvg`・`body.ts`）は消した。服の絵は `src/view/art/pawn2/clothes*.ts`（男性専用は `clothesMale.ts`）。進め方は `docs/races-plan.md` の「見た目の方針」。髪型の作り方と決めごとは `docs/hair-howto.md`。絵の細かい調整中はコミットまでにして、区切りごとにテスト・ビルド・push。
- マップは新規ゲームで 125〜400 マス四方（`src/data/mapSizes.ts`、標準250。テストの `World.create` は100）。地形は見えている塊だけ焼き、動かない絵は `ChunkLayer`（25×25マスの入れ物）に入れる。全マス・全物を毎フレームなめる処理を足さない（`docs/TODO.md`「マップの広さの仕様メモ」）。
- 遠景ズーム（scale 0.5→0.38）でポーンは丸マーカーに切り替わる：入植者=青、敵=赤、その他=緑（`drawMarkers` in `src/view/mapView.ts`）。

## ジョブ・魔法の追加手順
計画と未決事項は `docs/jobs-plan.md`、今の仕様は `docs/TODO.md` の「魔法とジョブの仕様メモ」。1ジョブ＝1セッションが目安。始める前に jobs-plan の「疑問」と、魔法の範囲・対象（住人だけか、家畜・捕虜・敵も含むか）をユーザーに確認し、オン/オフの魔法の代償（最大マナ・回復速度・両方）を提案する。
1. `src/data/spells.ts`: `SPELLS` に定義（`target` self/pawn/tile/line・`castSec` 1〜10・`combat`・`autoAllowed/autoDefault`・`profUses`10段）、熟練度ごとの効果関数 `xxxEffect(p)`、`spellRange`・`spellRadius`・`spellCooldownTicks`・`spellEffectText` に分岐を足す。
2. `src/data/jobs.ts`: `JOBS` にジョブ（`mark` 1文字・`color`・`mana`・`regen`・`spells: {Lv: key}`）。就くアイテムは `JOB_SEEDS` と `src/data/items.ts`・値打ち `ITEM_VALUE`（`factions.ts`）・絵 `ITEM_ART`（`src/view/art/svg.ts`）。
3. 効果: 自分にかける魔法は `castSpell`（`src/sim/magic.ts`）、狙う魔法は `applySpell`（`src/sim/spellcast.ts`。ダメージは `spellHit`、敵の一覧は `foesOf`）。戦闘で自動使用するなら `AUTO_ORDER` と `tryCombatSpell`。
4. 演出: `Effect.kind`（`src/sim/world.ts`）を足し、`mapView.ts` の「攻撃エフェクト」で描く。
5. UI は `MagicPanel.tsx`（`SpellButton`・命令モードの `SpellBar`）が定義から自動で出る。新しい対象の種類を足したら `mapView.ts` の `handleTap`（`game.spellAim`）と `drawMagicOverlay` も。
6. デバッグタブにジョブに就くボタン・アイテムを足す。テストは `tests/sim.test.ts` の「魔法とジョブ（その2）」にならう（`archmage` で全部の魔法を覚えた住人、`openGround` で更地、`placeFoe` で敵を置き、`castSpell` で詠唱なしに効果を確かめる）。
7. セーブに新しい状態を足したら `SAVE_VERSION` を上げる。最後に jobs-plan の状態・TODO の仕様メモ・README を更新。

## 確認の手順
```
npm test
npm run build
npx vite preview --port 4173   # 別プロセスで起動
node scripts/shot-example.cjs <出力先ディレクトリ>
```
- スクショは Playwright（プリインストール済み）で `devices['iPhone 13']`。`scripts/shot-example.cjs` はデバッグタブを使って襲撃などを起こし、ズームアウトして撮る例。
- ページ上では `window.game` からゲーム状態を直接いじれる（デバッグ用）。
- 初回起動（セーブなし）では開拓地選びのモーダルが出るので、`.btn.go` を押して開始する。
- デプロイ確認：`gh run list -L 1` → `gh run watch <id> --exit-status`。公開先 https://restroomaccount.github.io/rimpocket/

## コミット
- main に直接コミットして push（GitHub Actions がテスト・ビルドして Pages に公開）。
- メッセージは日本語で要点を1行＋必要なら本文。
