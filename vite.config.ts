import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * アプリの版（作るたびに変わる）。画面に埋め込み、同じものを dist/version.txt にも書く。
 * 部屋のサーバー（src/worker/index.ts）は version.txt と、スマホが送ってくる版を比べ、違えば読み込み直してもらう
 * （古い画面のままのスマホと、新しいルールのサーバーで、判定が食い違わないように）
 */
const BUILD_ID = Date.now().toString(36);

const versionFile = (): Plugin => ({
  name: "version-file",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.txt", source: BUILD_ID });
  },
});

export default defineConfig({
  plugins: [react(), versionFile()],
  // ハッシュ付きのファイルの置き場所（public/_headers と src/worker/index.ts も同じ名前を使う）
  build: { assetsDir: "static" },
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
});
