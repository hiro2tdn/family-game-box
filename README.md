# かぞくゲームボックス（仮）

家族だけで遊ぶ、オンライン対戦のミニゲーム集。第1弾は「ほしぞら将棋」。

## 使い方

```bash
npm install
npm run dev      # 開発サーバー
npm test         # ルールエンジンのテスト
npm run build    # 型チェック + 本番ビルド
```

## ゲームの追加方法

1. `src/games/<id>/` に `GameModule`（`src/platform/types.ts`）を満たすモジュールを作る
2. `src/platform/registry.ts` の `GAMES` に1行足す
