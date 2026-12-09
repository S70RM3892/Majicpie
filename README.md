# Majicpie 受験麻雀

受験勉強の知識で打つ麻雀。ブラウザで動く。英単語版と化学版がある。

## ルール

- 同じ「組」の牌 3 枚で面子、2 枚で雀頭。面子を規定数（2〜4）と雀頭 1 つそろえると和了。
  - 英単語: 組は同じ概念の語（同義語・派生語）
  - 化学: 組は同じ性質・同じ分類の物質（黄色の沈殿、還元剤、二糖 など）
- ツモるたびに 4 択の問題が出る。間違えるとその牌はツモ切り。
- ポン・ロンも、その牌の問題に正解しないと成立しない。
- 役: 和了 1000 / ツモ 500 / 門前 1000 / 全問正解 500 / 速攻 500
- 間違えた牌は端末に記録され、その牌を含む組が次の対局から出やすくなる。

## 開発

```sh
npm install
npm run dev     # 開発サーバー
npm test        # エンジンとデータの検査
npm run build   # dist/ に出力
```

- `src/engine/` ルール（画面に依存しない。種から再現できる）
- `src/data/chemistry.ts` 化学の牌（手書き）
- `src/data/english.json` 英単語の牌。Kioxia の単語データから作る:
  `npm run data:english -- <Kioxia の src/data/builtin.json>`
- `src/ui/` 画面

`main` に push すると GitHub Pages に公開される（リポジトリの Settings → Pages で Source を GitHub Actions にする）。
