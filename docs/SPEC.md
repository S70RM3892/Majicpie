# Majicpie 大型更新の仕様書

受験勉強（英単語・化学）と麻雀を混ぜたブラウザゲーム。友達と息抜きに遊びながら暗記が進むことが目的。
今回の更新の狙いは「エンジョイ寄りに振り切る」こと: 役を大量に、演出を派手に、ごほうび（コイン・ガチャ・スキン）を濃く、それでいて暗記の量が増えること。

## 0. 全員が守ること

- 技術: Vite + React 19 + TypeScript（strict）+ vitest。依存パッケージは増やさない。画像・音声ファイルも足さない（絵は CSS/SVG/canvas、音は WebAudio で合成する）。
- **担当ファイル以外は編集しない。** 他の担当が同じ作業ツリーで同時に作業している。`git commit` / `git push` / `git stash` / `git checkout` はしない。
- 接続口（`src/fx/index.ts`、`src/meta/index.ts`、`src/study/index.ts`、`src/settings.ts`）の **export の名前と型は変えない**。足すのはよい（足したら最終報告に書く）。
- `npx tsc --noEmit` は作業ツリー全体を見るので、他の担当の途中の型エラーが出ることがある。自分の担当ファイルのエラーだけを直す。
- 見た目の方針（Astroneer 風）: 質感の画像・ぼかした光彩・半透明のガラス板・ネオンのグラデーション文字は使わない。大きな形を単色の面で塗り、厚みは「下にずらした濃い色の面」（`box-shadow: 0 6px 0 色`）で出す。角は丸く。書体は `M PLUS Rounded 1c`（500 と 800）。色は `src/styles.css` の `:root` の変数（`--ink --paper --orange --teal --purple --yellow --coral --green` など）を使う。派手さは「粒・動き・大きさ・色の面の切り替え」で出す。
- コメントと画面の文言は日本語。コードは既存の書き方（短い関数、説明は「なぜ」だけ）に合わせる。
- スマホの横向き（844×390）と PC（1280×720）の両方で崩れないこと。`@media (max-height: 500px)` が背の低い画面。
- `prefers-reduced-motion: reduce` と設定 `getPrefs().fx === 'low'` では、動きと粒を大きく減らす。
- 保存は `localStorage`。キーは `majicpie.<名前>.v1`。読めない・書けないときも落ちないこと。
- 終わったら最終報告に: 作った/変えたファイル、接続口に足した export、確認した内容（何を実際に動かして見たか）、できなかったこと・気になる点。

## 1. 今あるもの（読むべきファイル）

- `src/engine/`: 対局の純粋な処理。`types.ts`（型）、`game.ts`（`createGame` / `step` / `riichiDiscards` など）、`hand.ts`（`distance` / `waits`）、`score.ts`（`scoreWin` / `payments`）、`ai.ts`（`cpuAction` / `timeoutAction`）、`engine.test.ts`。
- ルール: 「組」= 関係のある牌の集まり。同じ組の 3 枚で面子、2 枚で雀頭。面子 N 個 + 雀頭で和了（N は 2〜4）。1 局は `6 + 4N` 組 × 4 種 × 2 枚。ツモるたびに 4 択の問題、誤答はツモ切り。ポン・ロンも正解が要る。リーチあり（1000 点供託、手を変えられない）。
- `src/data/decks.ts`: `decks = { english, englishHard, chemistry }`。牌は `TileDef { face, kind, answer, q?, lv? }`、組は `FamilyDef { id, label, members, related? }`。
- `src/stats.ts`: 問題の正誤の記録（`record` / `weakItems` / `weakFaces` / `weightsFor`）。
- `src/ui/Game.tsx`: 卓の画面。`src/App.tsx`: ホーム。`src/ui/Online.tsx`: 通信対戦。`src/ui/Textbook.tsx`: 教科書。`src/styles.css`: 全体の見た目。
- `src/settings.ts`: 便利設定（`getPrefs` / `setPrefs` / `usePrefs`）。

---

## 2. 担当 A: エンジン（役・点数・CPU の性格）

担当ファイル: `src/engine/*`（全部）。`src/online/serialize.ts` は必要なら触ってよい。

### 2.1 目的
「CPU が 1000 点でロンして終わる」のがつまらない。役を大量に入れて、手作りに意味を持たせる。点は派手に動いてよい。

### 2.2 型の変更（`types.ts`）
```ts
export type CpuStyle = 'gachi' | 'roman' | 'zako';
// PlayerConfig に追加
style?: CpuStyle;            // 無指定は 'gachi'
// GameConfig に追加
startScore?: number;         // 無指定は 25000
shibari?: boolean;           // true: 「和了」「ドラ」以外の役が 1 つ以上ないと和了れない。無指定は true
// Yaku を拡張
export interface Yaku {
  name: string;
  pts: number;               // 加点（倍率だけの役は 0）
  mult?: number;             // 倍率（例 2）。合計 = (pts の和) × (mult の積)
  tier: 0 | 1 | 2 | 3;       // 0=基本 1=良い 2=ロマン 3=役満級。演出の強さに使う
  desc: string;              // 条件の説明（1 行、画面に出す）
}
// GameState に追加
dora: number;                // この局のドラの組（ctx.families の添字）
// Player に追加
streak: number;              // 連続正解数（局をまたいで続く。誤答で 0）
wins: number;                // この対局で和了った回数（連荘の役に使う）
// RoundResult に追加
tier: number;                // 役の最大の tier
uraDora?: number;            // 裏ドラの組（リーチで和了ったときだけ）
```
古い保存データ（通信対戦の部屋）に新しい項目が無くても落ちないように、読むところは `?? 既定値` で受ける。

### 2.3 刻印（牌の柄）を役に使う
画面は組の番号から刻印を作っている: 形 `fam % 3`（0=丸 1=竹 2=菱）、色 `floor(fam / 3) % 3`（0=朱 1=緑 2=紺）、個数 `floor(fam / 9) % 3 + 1`。
これを `src/engine/emblem.ts` に `export function emblemOf(fam: number): { shape: 0|1|2; ink: 0|1|2; count: 1|2|3 }` として置き、役の判定に使う（画面側は後でこれを使うように統合担当が直す）。

### 2.4 役（`src/engine/yaku.ts` を新設。40 個以上）
`export const YAKU: { name; pts; mult?; tier; desc }[]`（教科書に一覧を出すための定義表）と、
`export function evaluate(s: GameState, winner: number, type: 'tsumo'|'ron', winTile: number): Yaku[]` を作る。
判定に使える材料: 手牌と副露の牌（組・face・kind・lv）、刻印、ドラ、リーチ/一発、巡目、誤答数、連続正解、山の残り、親かどうか、点数の順位、供託、和了牌、放銃者。

必ず入れるもの（名前は変えてよいが、麻雀の言葉に寄せて分かりやすく）:
- 基本: 和了 / ツモ / 門前 / リーチ / 一発 / ダブルリーチ（最初の手番で宣言）/ 全問正解 / 速攻 / ドラ（ドラの組の牌 1 枚ごと）/ 裏ドラ（リーチ和了のとき、もう 1 つ組を選ぶ）/ 親（親の和了）/ 連荘（同じ人が続けて和了）
- 形: 双子（同じ face の牌 2 枚が雀頭）/ 双子面子（面子の中に同じ face が 2 枚）/ 三色違い（面子の 3 枚が全部違う face）を全面子で / 一族（同じ組で面子 + 雀頭 = 5 枚）/ 二重面子（同じ組で 2 面子）/ 独占（1 つの組の 8 枚全部）/ 裸単騎（全部ポンして手牌 1 枚で待つ）
- 刻印: 一色（全部の牌が同じ色）/ 三色（3 色の面子がそろう）/ 同紋（全部同じ形）/ 三紋（3 つの形がそろう）/ 一二三（個数 1・2・3 の面子がそろう）/ 混色なし系は自由に
- 牌の属性: 同じ kind だけ（英単語なら「名詞一色」「動詞一色」など、化学なら「有機一色」的なもの。kind の種類はデッキを見て決める。牌の kind が全部同じなら成立、という汎用の 1 役 + 表示名を kind で変える、でよい）/ 難語（lv が B2 以上の牌だけ・英単語）/ 基礎（lv が A の牌だけ）
- 状況: 海底（山の最後の牌でツモ）/ 河底（最後の捨て牌でロン）/ 天和（親が最初のツモで和了）/ 地和（子が最初のツモで和了）/ 大逆転（和了る前が最下位）/ リベンジ（この局で誤答した牌と同じ組で和了）/ 博識（連続正解 10 / 20 / 30 以上で段階）/ 供託総取り（供託 2000 以上）/ 直撃（1 位からロン）/ 追っかけ（他人のリーチ後にリーチして和了）/ ノーミス完走（対局を通して誤答 0。最終局の和了のみ）
- 役満級（tier 3、数万点）: 天和・地和・独占・一色かつ門前かつ全問正解 のような重ね、ほか自由に 5 個以上。
- 自由に面白い役を足してよい。**暗記に効く役**（正解を続ける、苦手を克服する、難しい牌で和了る）を厚めに。

点の目安（開始 25000 点）: 並の和了 2000〜5000、良い手 8000〜12000、ロマン手 16000〜32000、役満級 48000 以上。`mult` は ×2 を中心に、役満級は固定の大きな `pts`。合計は 100 点単位。
ロンは放銃者が全額、ツモは 3 人で等分（100 点単位に切り上げ）— 今のまま。

### 2.5 1 役しばり（`shibari`）
`cfg.shibari !== false` のとき、「和了」「ドラ」「裏ドラ」以外の役が 1 つも無い和了はできない。`canTsumo` / ロンの判定に入れる。
画面用に `export function winPreview(s, player, tile, type): { ok: boolean; yaku: Yaku[]; total: number }` を出す（アシスト表示と「役なし」の案内に使う）。
注意: 役が状況に左右されすぎると理不尽になる。門前・リーチ・全問正解・速攻・刻印の役・形の役のどれかで普通に満たせること。CPU 同士の対局で流局だらけにならないこと（下の検証で確認）。

### 2.6 CPU の性格（`ai.ts`）
- `gachi`: 今の打ち方が基本。和了に最短。役が無いとき（しばり）は、役が付く形へ寄せる。リーチは得なときだけ。
- `roman`: 高い役を狙う。ポンはほぼしない。一色・一族・独占などに寄せ、聴牌したら必ずリーチ。安い手では和了らないことがある（見逃し）。
- `zako`: 手なりで雑。ときどき孤立牌を残して対子を切る。ポンしすぎる。問題の正答率は `skill` に加えて 0.75 倍。リーチはたまに。
`cpuAction(s, random)` の形は変えない（性格は `s.cfg.players[i].style` から読む）。

### 2.7 検証（`engine.test.ts` に足す）
- 既存のテストが全部通ること（点数の合計は `開始点 × 人数 = 全員の点 + 供託`）。
- 役ごとの単体テスト（手牌を直接組んで `evaluate` を呼ぶ）。主要な 15 役以上。
- CPU 同士の模擬対局（各性格の組み合わせ、面子 2/3/4、各 200 局以上）で次を計測し、最終報告に数字で書く: 和了の平均点・中央値・最大、流局率、役ごとの出現回数、1000 点台の和了の割合（**10% 未満**が目標）、性格ごとの勝率と平均順位（gachi > roman ≒ 平均、zako が最下位。roman は和了率が低く平均点が高い）。
- 目標から外れていたら点や条件を調整してから報告する。

---

## 3. 担当 B: 演出と効果音（`src/fx/*`）

担当ファイル: `src/fx/*` だけ（`index.ts` の中身、分割したファイル、`src/fx/fx.css`）。CSS は `index.ts` から `import './fx.css'` する。

### 3.1 目的
「演出ガッチガチに盛る」。ただし Astroneer 風の平たい絵柄のまま: ぼかした光彩ではなく、**単色の多角形の粒・太い線・画面の揺れ・色の面の切り替わり・大きな文字の叩きつけ**で派手にする。

### 3.2 作るもの
- `fx(name, opts)`: 1 回呼ぶと、その出来事に合った「粒 + 閃光/色の面 + 揺れ + 効果音 + 振動」が全部出る。全 `FxName` を実装する。
  - 粒は `<FxLayer/>` の中の全画面 canvas 1 枚に描く（`position: fixed; pointer-events: none; z-index: 70`）。粒は三角・四角・六角・輪・紙吹雪（回転する長方形）・星形など単色の図形。重力・回転・寿命つき。同時 600 粒までで 60fps を保つ。何も出ていないときは描画ループを止める。
  - 色は CSS 変数 `--fx1 --fx2 --fx3 --fx4`（スキンが上書きする。無ければ `--orange --teal --yellow --coral`）を読む。
  - 揺れは `document.body` ではなく `#root` に CSS クラスを一瞬付けて行う。
  - 強さの目安: `draw/discard/select` はごく小さく（音と粒 3〜6 個）。`correct` は気持ちよく（粒 20、短い上昇音）。`combo` は数に応じて増える。`wrong` は短い揺れと低い音。`pon/riichi/tenpai` は中。`win` は大、`bigwin` は特大（紙吹雪が数秒）、`yakuman` は最大（画面全体が色の面で何度も切り替わり、粒が長く降る）。`gachaN/R/SR/SSR` は段階的に豪華に。`coin` はコインが跳ねる。`levelup` `achievement` `fever` も作る。
- 効果音: WebAudio の発振器とノイズだけで合成する（ファイルなし）。牌を置く「カチ」、正解の上昇 2 音、連続正解で音程が上がる、誤答の低い「ブッ」、ポンの打撃、リーチの持続音 + 一打、和了のファンファーレ（短い旋律）、役満の長い旋律、コインの「チャリン」、ガチャの溜め + 開封。音量は `getPrefs().sound`。最初のユーザー操作まで `AudioContext` を作らない（自動再生の制限）。
- 振動: `navigator.vibrate` があり `getPrefs().haptics` のときだけ。
- `<Banner kind text sub color/>`: 画面中央を横切る帯。左右から単色の面が走り、太い文字が叩きつけられ、約 1.4 秒で消える。`pointer-events: none`。
- `<Combo n/>`: 連続正解の表示。n が増えるたびに弾む。5・10・20 で色と大きさが段階的に変わる。
- `<YakuReveal result onDone/>`: `result.yaku` を 1 つずつ（約 0.25 秒間隔、tier が高い役ほど間を取り大きく）叩きつけて見せ、`mult` の役は「×2」を別扱いで強調し、最後に合計を数え上げる（スロットのように桁が回る）。tier に応じて `fx('win'|'bigwin'|'yakuman')` を自分で呼ぶ。数え上げが終わったら `onDone`。押すと全部一気に出る（飛ばせる）。`Yaku` 型は担当 A が `{ name, pts, mult?, tier, desc }` に拡張する（今は `{ name, pts }` だけなので、`mult` `tier` `desc` は無いものとして `?? ` で受ける）。
- 設定の反映: `getPrefs().fx` が `low` なら粒は 1/5 で揺れなし、`normal` は 1/2、`max` は全部。`prefers-reduced-motion` は `low` と同じ扱い。

### 3.3 確認
`src/fx/demo.html` は作らない。代わりに、一時的な確認用のページを自分で書いて（リポジトリには残さない）Playwright（導入済み。`require('playwright')`、`chromium.launch()`）で各演出のスクリーンショットを撮り、目で見て確認する。`npm run build` が通ること。60fps の確認は `requestAnimationFrame` の間隔を測って報告する。

---

## 4. 担当 C: 育成・ごほうび・ガチャ・スキン（`src/meta/*` と `src/ui/Backdrop.tsx`）

担当ファイル: `src/meta/*`（`index.ts` の中身、分割したファイル、`src/meta/meta.css`）、`src/ui/Backdrop.tsx`。

### 4.1 目的
「ドパ要素」と「スキン超大量」。ただし**ごほうびの元は暗記と対局**にする（正解・連続正解・特訓・和了・ログイン）。課金は無い。

### 4.2 育成（`reward(ev)`）
- コインと経験値を与える。例: 問題の正解 +5 コイン（連続正解で増える、上限あり）、誤答 0、和了は `total / 100` コイン、役満級は大きなおまけ、対局の順位、特訓は正解数に比例、毎日の初回 `daily` はログイン日数に応じて増える。
- レベル: 経験値で上がる。必要量はゆるやかに増える。レベルが上がるとコインのおまけ。
- 実績 60 個以上（「正解 100 / 500 / 2000 / 10000」「連続正解 10 / 30 / 50」「役満級を出す」「全スキンの 25% / 50% / 100%」「7 日連続」「特訓 100 回」など）。達成でコイン。`yaku` の名前で判定するもの（「リーチで和了」「一発」など）は、担当 A の役の名前が確定していないので、基本の名前（和了・ツモ・門前・リーチ・一発・全問正解・速攻）だけ使い、それ以外は `tier` と回数で判定する。
- `counters` を更新する（ランキングが読む）。
- 演出は `import { fx } from '../fx'` を呼ぶ（コイン・レベルアップ・実績）。
- `useMeta()` は `useSyncExternalStore` で状態の変化に追従する。

### 4.3 スキン（120 個以上）
枠（`SkinSlot`）ごとに大量に作る。**絵のファイルは使わない。全部「CSS 変数の値の組」として定義する。**
`applySkins()` が `document.documentElement.style.setProperty` で書く。使ってよい/足してよい変数:
- `tile`（牌、30 個以上）: `--ivory`（表）`--ivory2`（厚み）`--tileBack` `--tileBack2`（背）`--tileInk`（文字。今は `--ink` を使っているので、統合担当が後で `--tileInk` を使うよう直す）。例: 象牙×橙（既定）、白×青、黒×金、抹茶、桜、氷、溶岩、ミント、キャラメル、夜、月、珊瑚、…。SSR は 2 色の背など凝ったもの。
- `table`（卓、25 個以上）: `--felt`（天板）`--felt2` `--felt3`（天板の面の色違い 2 つ）`--rim`（縁。今は `--paper`）`--rimEdge`。
- `world`（背景、25 個以上）: `Backdrop.tsx` を CSS 変数で塗るように直す（`--sky1 --sky2 --sky3`（空の 3 段）`--planet --planet2 --planet3 --ring --moon --ridgeA1..3 --ridgeB1..3 --ridgeC1..3`）。既定値は今の色。昼・夕・夜・雪・砂漠・海・溶岩・森・宇宙・桜・…。
- `cutin`（和了の帯、15 個以上）: `--cut1 --cut2 --cutBg`。
- `fx`（粒の色、15 個以上）: `--fx1 --fx2 --fx3 --fx4`。
- `frame`（アイコンの枠、15 個以上）: `--frame1 --frame2`。
レア度の比率の目安: N 45% / R 33% / SR 17% / SSR 5%。名前と一言の説明を全部に付ける（世界観は「惑星探査」。Astroneer の固有名は使わない）。配色は実際に見て気持ちいいものにする（文字が読めること: `--tileInk` と `--ivory` の明度差を確保）。
最初から持っているのは各枠の既定 1 個。

### 4.4 ガチャ（`<Gacha onExit/>`）
- 1 回 100 コイン、10 連 900 コイン（10 連は R 以上 1 個確定）。排出率は画面に明記する。被りはコインで一部返す。天井: 60 回で SSR 確定（あと何回かを表示）。
- 演出: カプセル（探査ポッド）が降ってくる → 溜め → 開く。レア度で色と粒が変わる（`fx('gachaN'|'gachaR'|'gachaSR'|'gachaSSR')`）。SSR は溜めが長く、途中で「昇格」の裏切り演出（R の色から SSR に変わる）が一定確率で入る。10 連は 1 個ずつめくり、まとめて飛ばすボタンもある。
- 結果はその場で「装備する」ができる。スキンの見本（牌・卓・背景の小さな絵）を CSS だけで描いて見せる。

### 4.5 着せ替え（`<Locker onExit/>`）、記録（`<Records onExit/>`）、`<CoinBar/>`
- Locker: 枠ごとのタブ、持っている/いないの一覧、見本、装備。持っていないものは影絵 + レア度だけ見せる。
- Records: レベル、累計の記録、実績の一覧（達成/未達成と進み具合）。
- CoinBar: レベル・経験値の棒・コイン。数字が増えるときに数え上げる。

### 4.6 確認
Playwright で一時的な確認ページ（リポジトリに残さない）を作り、ガチャ 1 回・10 連・着せ替えの切り替え（背景と牌の色が実際に変わること）をスクリーンショットで確認する。保存 → 再読み込みで状態が残ること。`npm run build` が通ること。

---

## 5. 担当 D: 暗記（`src/study/*`、`src/ui/Textbook.tsx`、`src/stats.ts`）

担当ファイル: `src/study/*`（`index.ts` の中身、分割したファイル、`src/study/study.css`）、`src/ui/Textbook.tsx`、`src/stats.ts`（既存の export は消さない・型を変えない。足すのはよい）。教科書の CSS は `study.css` に足す（`src/styles.css` は触らない）。

### 5.1 目的
このアプリの本当の目的は暗記。対局の外でも、短時間で濃く覚えられる「特訓」を作る。対局での誤答が特訓に流れ込み、特訓の成果が対局で効く、という循環を作る。

### 5.2 特訓（`<Drill deckKey onExit/>`）
- 出題の順番: 間隔反復。牌（face）ごとに「段階」と「次に出す日時」を持つ（正解で間隔が伸び、誤答で最初に戻る。Leitner 方式でよい: 段階 0〜5、間隔は 0 分 / 10 分 / 1 日 / 3 日 / 7 日 / 21 日）。期限が来た牌 → 対局で間違えた牌（`weakFaces`）→ まだ見ていない牌、の順に出す。
- 出題の形（設定で選べる。既定は混合）:
  1. 表 → 意味の 4 択（対局と同じ）
  2. 意味 → 表の 4 択（逆）
  3. 組当て: 牌を見て、どの組か 4 択
  4. 仲間外れ: 4 枚の牌のうち、1 枚だけ違う組。どれ?（対局で一番使う力）
  5. 面子づくり: 6 枚から同じ組の 3 枚を選ぶ
- 誤答の選択肢は、同じ `kind` を優先し、`related` の組と同じ答えの牌は選択肢に入れない（`src/engine/game.ts` の `makeQuiz` と同じ考え方）。
- 1 回の特訓は 10 / 20 / 30 問か「期限の分ぜんぶ」。途中でやめても記録は残る。
- 1 問ごとに正誤と正解（+ 同じ組の仲間の牌）を見せる。誤答は「もう一度」キューに入り、その回のうちに再出題する。
- 終わりに結果（正答率、覚えた数、次の復習の予定）と、間違えた牌の一覧。
- つなぎ込み: 正誤は `record(deckId, face, ok)`（`src/stats.ts`）にも入れる。ごほうびは `reward({ t: 'quiz', ok, streak })` と、終了時に `reward({ t: 'drill', correct, total })`（`src/meta`）。演出は `fx('correct'|'wrong'|'combo')` と `<Combo n/>`（`src/fx`）。
- キーボード（1〜4 / A〜D）でも答えられる。スマホ横・PC の両方で押しやすい大きさ。
- 化学は `TileDef.q`（牌ごとの問い）があるので、表 → 意味ではそれを問いとして出す。

### 5.3 習熟度
- `mastery(deckId, familyId)`: その組の牌の段階の平均を 0〜1 で。`dueCount(deckId)`: 今日が期限の牌の数。
- 教科書（`Textbook.tsx`）の組の一覧に、組ごとの習熟度の棒と、牌ごとの段階（小さな目盛り）を出す。並べ替え（既定 / 習熟度が低い順 / 苦手が多い順）。「この組を特訓」ボタン（その組 + 近い組だけで特訓を始める。`Drill` に絞り込みの prop を足してよい）。
- 教科書の先頭に「役の一覧」の章を足す。役の定義は担当 A が `src/engine/yaku.ts` に `export const YAKU: { name: string; pts: number; mult?: number; tier: number; desc: string }[]` として作る。**まだ無い可能性がある**ので、`import * as yakuMod from '../engine/yaku'` はせず、統合担当が後でつなぐ前提で、`Textbook` に `yaku?: { name: string; pts: number; mult?: number; tier: number; desc: string }[]` という prop を足し、渡されたときだけ章を出す（tier ごとに区切って表にする）。
- 既存の教科書の内容（和了の形、捨て方、リーチ、点、組の一覧、検索、苦手だけ、答えを隠す）は残す。`Textbook` の今の props（`deckKey` `melds` `onExit`）は変えない（足すのはよい）。

### 5.4 確認
- 間隔反復の処理は純粋な関数に分け、`src/study/srs.test.ts` で単体テストを書く（段階の進み方、期限の判定、出題順、誤答の選択肢に正解と紛らわしい牌が入らないこと）。
- Playwright で特訓を 1 回通し（5 種類の出題の形がすべて出ること）、教科書の習熟度の表示をスクリーンショットで確認する。`npm run build` が通ること。

---

## 6. 統合担当（この仕様を書いた側）がやること
- 便利設定の画面（対局中も開ける）、アシスト、CPU の性格の選択、1 役しばりの設定、ランキング（Supabase）、ホームの作り直し、`Game.tsx` / `App.tsx` / `Online.tsx` / `styles.css` への組み込み、全体の通し確認と公開。

---

# 第 3 版: 定着スタンプ・単語道場連携・デッキ追加・通信の拡張

目的は変わらない: 京大工学部情報学科の現役合格。ごほうびは「遅延後に思い出せたか」にだけ払う。
根拠: 再テストは再読より 2 日後・1 週間後の保持が高い（Roediger & Karpicke 2006, PMID 16507066）。
参加するだけの物的報酬は内発的動機を下げる（Deci, Koestner & Ryan 1999, PMID 10589297）。

## 全員の決まり（第 3 版）

- 自分の持ち場のファイルだけを書く。他の持ち場は読むだけ。足りない受け口は最終報告に書く（勝手に他人のファイルを直さない）。
- `npx tsc --noEmit` と `npx vitest run` を通す。他の担当の作業中のファイルが原因の一時的な失敗は、自分の原因でないと確かめたうえで無視してよい。
- git の commit / push / checkout / stash / reset はしない（統合担当がまとめて行う）。
- 見た目は Astroneer 風（平面・単色・質感なし・光彩なし・`box-shadow: 0 Npx 0 色` の厚み・M PLUS Rounded 1c）。文体は「だ・である」。絵文字は使わない。
- 既存の export の名前と型は変えない（足すのはよい）。localStorage の既存キーは壊さない（読めること）。
- Supabase: 共有プロジェクト `tango-dojo`（id `dhvwxjurzjrsdrfgoduh`）。単語道場の表（words, senses, cards, review_logs, settings, stars, test_runs, feedback, profiles, daily_stats）は**絶対に変更しない**。service role の鍵をクライアントに置かない。試験で作ったアカウント（名前が `mjtest-` で始まる）は必ず消す。
- 学習内容（化学・古文・数学・物理・英語）は正確さが最優先。あやふやなものは入れない。

## 先に置いた受け口（統合担当が追加済み）

- `src/engine/types.ts`: `Deck.typed?`, `PlayerConfig.weak?`, `GameConfig.mode?`
- `src/meta/index.ts`: `RewardEvent` に `stage` / `review` / `dojo`、`ProgressSnapshot`、`MetaState.stamps?`

## 担当 A: 定着スタンプとスキンの解放（`src/meta/**`）

コインとガチャをやめ、**定着スタンプ**だけでスキンが開くようにする。

1. 通貨: `MetaState.stamps`。増えるのは `reward({t:'stage'})` と `reward({t:'dojo'})` と箱だけ。
   - `stage`: 段階が上がるたびに `to` に応じて 1（to≤3）/ 2（to=4）/ 3（to=5）個。
   - `dojo`: 累計値が渡る。前回の値を `ext` に覚え、増分で与える（復習の正答 10 回ごとに 1 個、定着した語 1 語ごとに 1 個。1 回の同期での上限 200）。初回の同期は基準を覚えるだけで、与えるのは定着した語 20 語ごとに 1 個まで（上限 100）。
   - `quiz` / `round` / `game` / `drill` / `daily`: 経験値・記録・実績だけ。**コインもスタンプも 0**。実績とレベルアップの報酬も 0（表示は「達成」だけ）。
   - 累計は `ext.stampsEarned` / `ext.stampsSpent` に持ち、`stamps = earned - spent` を常に保つ（端末間の同期で使う）。
2. 移行: 既存の保存（`majicpie.meta.v1`）を読んだら 1 度だけ `stamps += floor(coins / 50)`、`coins = 0`、`ext.econ = 2`。持っているスキンは残す。
3. スキンの解放（`SkinDef.unlock` を全スキンに付ける）:
   - N / R: `{ k: 'stamp', cost }`（N 3〜6、R 10〜20）。交換で入手。
   - SR: `{ k: 'cond', ... }` 条件解放。`ProgressSnapshot` と道場の累計から判定する。例: 「段階 3 以上が 100 枚」「化学で全員段階 4 以上の組が 5 つ」「苦手を 20 枚克服」「綴りの正解 100 回」「道場で定着 300 語」。条件は全部で 12 種類以上、SR 全部に割り当てる。
   - SSR: `{ k: 'retest', stage: 4 | 5, count }`（7 日後 / 21 日後の再テストに合格した牌の数）。
   - `setProgressSource(fn: () => ProgressSnapshot)` を export する（統合担当が study から渡す）。未設定なら全部 0 として扱う。
   - `unlockState(id): { owned, can, progress: 0..1, text }` と `buy(id): boolean` と `claimable(): string[]` を export。
   - 条件を満たした SR / SSR は自動では入らず、画面で「受け取る」を押して入手（演出つき）。
4. 箱: `reward({t:'review'})` 20 回ごとに箱が 1 つたまる。箱は**決まった順番の中身**（スタンプ 2〜5 個、ときどき N スキン）。確率は使わない。`ext.reviews`, `ext.chests`, `ext.chestIdx`。
5. 画面: `Gacha`（export 名はそのまま）を「ごほうび」画面に作り直す。箱を開ける（演出は既存のものを流用、`fxCharge` を使う）、交換所（スロット別・所持 / 交換できる / まだ、の絞り込み）、条件つきスキンの進み具合。`Locker` は未所持スキンに解放条件を表示。`CoinBar` はスタンプの数を出す。`Records` はコインの表記をなくす。
6. `exportMeta(): string` / `importMeta(json: string): void`（端末間の同期用。合成の決まり: counters は大きい方、owned と achievements は和集合、`stampsEarned` / `stampsSpent` は大きい方、xp / level は大きい方、equipped は新しい側）。
7. 試験: `src/meta/economy.test.ts`（移行、stage の加算、dojo の増分、箱の順番、交換、条件、合成）。

## 担当 B: 暗記（`src/study/**`, `src/stats.ts`）

1. 採点の入口を 1 つにする: `answerCard(deckId, face, ok, source: 'drill' | 'game' | 'typed'): { from: number; to: number; wasDue: boolean }`。
   - **段階が上がるのは、期限が来ている牌か新しい牌に正解したときだけ**。期限前の牌に正解しても段階も期限も変えない（連打で稼げない）。誤答はいつでも段階 0。
   - 上がったら `reward({t:'stage', ...})`、期限の来た牌を解いたら `reward({t:'review'})` を呼ぶ（`../meta` から import）。
   - 今日まちがえた牌を覚える（`todayMisses(deckId): string[]`、日付が変わったら空）。
   - `Drill` の中の採点もこれを通す。
2. 綴りを打つ問題（`Format` に `'type'`）: `deck.typed` が true で段階 3 以上の牌に出す。意味と頭文字と文字数を見せ、綴りを打たせる。大文字小文字・前後の空白は無視。1 文字違いは「惜しい」と出して誤答にする。スマホで打ちやすい大きな入力欄、Enter で決定。`autoCapitalize="off" autoCorrect="off" spellCheck={false}`。`mix` では段階 3 以上の牌の半分ほどをこれにする。
3. `Drill` に `faces?: string[]`（この牌だけ）と `title?: string` を足す。「今日まちがえた牌の特訓」に使う。
4. `progress(): ProgressSnapshot`（型は `../meta` のもの）を export。`weakCleared` と `typedOk` と `reviews` は `majicpie.srs.v1` と別のキー（`majicpie.study.v2`）に数える。
5. `exportStudy(): string` / `importStudy(json: string): void`（同期用。牌ごとに出題回数 n の大きい方を採る。stats は ok / ng それぞれ大きい方）。`src/stats.ts` の記録も含める。
6. `dueFaces(deckId): string[]`（今日のうちに期限が来る牌）を export。
7. 試験: `src/study/*.test.ts` に足す（期限前は上がらない、typed の判定、合成、progress）。

## 担当 C1: 京大タグの英単語（`scripts/build-english.mjs`, `scripts/kyodai-groups.json`, `src/data/english.json`, `src/data/kyodai.test.ts`）

単語道場の `/home/user/s70rm3892/kioxia/src/data/builtin.json` には「京大」タグの語が 1353 語あるが、概念ラベル（`sense.core`）が無いので今は牌になっていない。

1. 京大タグの語を意味の近さで組に分けた `scripts/kyodai-groups.json`（`{ "組の名前": ["headword", ...] }`）を作る。組は 4〜8 語。**同じ組の語は、意味が本当に近いこと**（同義語・類義語・同じ場面で言い換えられる語）。無理に入れない。目標は 1353 語の 6 割以上、組は 150 以上。組の名前は日本語 2〜4 字の概念（例: 「曖昧」「促進」「衰退」）。他の組の名前と重ならないこと。
2. `build-english.mjs` を、既存の概念ラベルの組に加えて上の組を読むようにする。京大の組の id は `京:` + 名前。牌は `{ face, kind, answer: 最初の sense の meaning, lv, k: 1 }`。headword が 18 字を超える語は除く。`related` の計算（見出し語の共有、名前の漢字の共有）に京大の組も入れる。出力に `kyodai: true` を組ごとに付けてよい（`FamilyDef` に無い項目は足さず、id の接頭辞で見分ける）。
3. `node scripts/build-english.mjs /home/user/s70rm3892/kioxia/src/data/builtin.json` で `src/data/english.json` を作り直す。既存の組は変わらないこと（差分で確かめる）。
4. 試験 `src/data/kyodai.test.ts`: 京大の組が 150 以上、各組 4〜8 語、同じ組の中で answer が重ならない、face が重ならない。
5. `src/data/decks.ts` は統合担当が直す（報告に、京大の組の数と牌の数を書く）。

## 担当 C2: 化学の拡張と新しいデッキ（`src/data/chemistry.ts`, `src/data/kobun.ts`, `src/data/math.ts`, `src/data/physics.ts`, `src/data/decks.test.ts`）

`src/data/chemistry.ts` を手本に、同じ型（`Deck`）で作る。1 局に最大 22 組・各 4 牌を使うので、**各デッキは 4 牌以上の組が 32 以上**必要。組の中の牌は「同じ仲間」と説明できること。クイズは 4 択で、誤答は同じ `kind` の他の牌の `answer` から選ばれる。だから同じ `kind` には互いに紛らわしすぎず、かつ形のそろった `answer` が 8 個以上あること、同じ `kind` の中で `answer` が重ならないこと、ある牌の `answer` が別の牌の正解にもなってしまわないこと。

- 化学（拡張）: 無機の沈殿と色（例: 塩化銀 → 白、硫化銅(II) → 黒）、炎色反応、気体の製法と性質、有機の官能基と反応（エステル化、けん化、銀鏡反応、ヨードホルム反応など）、構造決定の頻出の手がかり、高分子、理論の公式。既存の組は残す。
- 古文単語 `kobun.ts`: 頻出の古文単語（現代語と意味がずれる語を優先）。組は「意味の系統」（例: 「美しい・かわいい」「つらい・苦しい」）や敬語の種類、助動詞の意味・接続。
- 数学 `math.ts`: 公式を牌にする（face = 左辺や名前、answer = 右辺）。組は単元（三角関数の加法定理、倍角、積分の基本、数列の和、ベクトル、極限、微分、確率、複素数平面など）。表記は牌に収まる短さで、Unicode の記号を使う（√, ², π, θ, ∫, Σ）。
- 物理 `physics.ts`: 公式と単位・法則（力学、熱、波、電磁気、原子）。

内容は高校の教科書・大学入試の標準に合うこと。事実に自信が持てないものは入れない。Web で確かめてよい。
試験 `src/data/decks.test.ts`: 全デッキについて、4 牌以上の組が 32 以上、組の中で face と answer が重ならない、同じ kind の answer が 8 個以上、`usableFamilies` を通して `createGame` が N=2,3,4 で作れる。
`src/data/decks.ts` は統合担当が直す。

## 担当 D: 通信と保存（`src/online/**` のうち account.ts / client.ts / config.ts 以外、`src/ui/Online.tsx`, `src/ui/Ranking.tsx`, `src/ui/online.css`（新規）, `supabase/migrations/**`）

1. スタンプと定型文: 対局中に定型の一言（8 個ほど: 「よろしく」「ナイス」「どんまい」「はやく」「それロン?」「つよい」「もう一局」「おつかれ」）と表情のスタンプ（文字と図形で作る。絵文字は使わない）を送れる。Supabase Realtime の broadcast（部屋ごとのチャンネル）で送り、DB には書かない。送った人の席の近くに 2.5 秒出す。連打は 1.5 秒に 1 回まで。`<RoomChat room me seats />` のような部品にして `Online.tsx` の対局画面に重ねる（`Game.tsx` は触らない）。
2. 再戦: 対局が終わったら全員に「もう一局」ボタン。人間の全員が押したら（または親が「始める」を押したら）同じ設定で新しい対局。
3. 観戦: 満席か対局中の部屋に、合言葉（部屋の番号）で「観戦」として入れる。席は取らない。`Game` に `spectate` を渡す（統合担当が `Game.tsx` に受け口を足す。今は `{...({ spectate: true } as object)}` で渡しておく）。観戦者は操作を送れない。
4. 週間リーグ: 表 `mj_weekly (user_id, week date, name, stage_ups int, reviews int, stamps int, games int, wins int, updated_at, primary key (user_id, week))`。RLS: 読むのはログイン済みの全員、書くのは自分の行だけ。値の範囲の check を付ける。`pushWeekly(uid, name, delta)` と `fetchWeekly(week, board, limit)`。週は月曜始まり（日本時間）。`Ranking.tsx` に「今週」のタブ（定着の段階上げ数、復習数、勝ち数）を足す。単語道場の `daily_stats`（読むだけ。`review_correct` の今週の合計）を名前つきで並べる板も足す（`profiles.name` と結合。読み取りのみ）。
5. 端末間の保存: 表 `mj_saves (user_id primary key, meta jsonb, study jsonb, updated_at)`。RLS は自分の行だけ（select / insert / update）。大きさの check（各 1 MB まで）。`src/online/cloud.ts`: `pullSave(uid)`, `pushSave(uid, {meta, study})`。合成そのものは A の `importMeta` と B の `importStudy` がやる（まだ無ければ `../meta` / `../study` から動的に探さず、引数で関数を受け取る形にする）。
6. 既存の全体ランキング（`mj_rank`）はそのまま。
7. migration は `supabase/migrations/2026121000xxxx_*.sql` に置き、MCP（`mcp__Supabase__apply_migration`）で適用してよい。**新しい `mj_` の表・関数だけを作る。既存の表は変えない**。適用後に `get_advisors`（security）を見る。
8. 2 つのブラウザでの通し試験（Playwright。`/tmp/claude-0/s/656940372152/scratchpad/online.cjs` が手本。`HTTPS_PROXY` と `proxy: { server, bypass: 'localhost' }`、`click({force:true})`）。プレビューは自分用のポート（4174）で立てる: `npm run build && npx vite preview --port 4174`。

## 担当 E: エンジン（`src/engine/**`）

1. 裏ドラ: 配牌の時点で `s.ura` を決めて状態に置くのをやめ、**和了った時に**その時点の乱数から決める（状態を見ても先に分からない）。`GameState.ura` は消してよい（`RoundResult.uraDora` は残す）。
2. 苦手の役: `PlayerConfig.weak`（face の表）を使う。「苦手克服」（和了った手に苦手の牌が 3 枚以上: 加点）と「弱点制覇」（和了った手の牌が全部苦手: 倍率、tier 2）。CPU には付かない。`YAKU` に足し、説明を付ける。
3. ロマン CPU の強さを面子の数ごとに調える（N=2 で強すぎ、N=4 で弱すぎ）。`sim.ts` で 4 人（gachi / roman / zako / gachi）を各 N で 300 局ほど回し、和了率と平均点を報告に書く。目安: roman の和了率は gachi の 0.6〜0.9 倍、平均の和了点は gachi の 1.5 倍以上。
4. 協力戦 `cfg.mode === 'coop'`: 全員が 1 つの組。誰かが和了れば組の得点。仲間の捨て牌へのロンは無し（ポンは可）。点のやりとりは無く、和了の点を `GameState.team: { score: number; target: number; lives: number }` に足す。クイズの誤答 1 回で lives が 1 減り（1 局 5 つ）、0 で流局。`rounds` 局で `target`（= 8000 × rounds）に届けば成功。`RoundResult.coop?: { score, target, cleared }`。CPU の仲間も同じ決まり。versus の動きは変えない。
5. 試験を足す（裏ドラが配牌時に状態に無い、苦手の役、協力戦の流れ、既存の 71 件が通る）。

## 統合担当

`src/App.tsx`, `src/ui/Game.tsx`, `src/ui/Textbook.tsx`, `src/ui/PrefsPanel.tsx`, `src/settings.ts`, `src/styles.css`, `src/data/decks.ts`, `src/dojo/**`（単語道場の進捗の読み取り）, `src/sleep.ts`（1 日の対局の上限と夜の知らせ）, PWA, 分割読み込み, 各担当の受け口の接続、通し試験、公開。
