# ファミリーゲームボックス

家族だけで遊ぶ、オンライン対戦のミニゲーム集。それぞれのスマホから部屋を作って・入って遊ぶ。第1弾は「いぬねこ将棋」。

- 本番：https://family-game-box.hiro2tdn.workers.dev/
- 仕様：全体は [docs/spec.md](docs/spec.md)、ゲームごとは [docs/games/](docs/games/)（いぬねこ将棋：[docs/games/inuneko.md](docs/games/inuneko.md)、リバーシ：[docs/games/reversi.md](docs/games/reversi.md)）
- 開発ルールとコードの地図：[CLAUDE.md](CLAUDE.md)

## 使い方

```bash
npm ci           # package-lock.json のとおりに部品を入れる
npm run dev      # 画面だけの開発サーバー（/api は動かないので、オンライン対戦は PR のプレビューで確認）
npm test         # ルールと同期のテスト（Vitest）
npm run lint     # コードの書き方の確認（ESLint）
npm run e2e      # 画面のテスト（Playwright。部屋のサーバーも手元で動かす）
npm run build    # 型チェック（画面・Worker）＋ 本番ビルド
```

## 構成

- 画面：Vite ＋ React ＋ TypeScript（`src/`）
- 部屋管理：Cloudflare Workers ＋ Durable Objects（`src/worker/`）
- 対戦の通信：WebRTC（DataChannel）でブラウザ同士が直接つながる
- デプロイ：main への push で Cloudflare Workers Builds が自動デプロイ。PR ごとにプレビュー URL ができる
