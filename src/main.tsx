import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// 文字の形（フォント）は、このサイトから配る（Google など、ほかのサーバーに読み込みに行かない）。
// 文字の種類ごとに小さく分かれていて、画面で使う文字のぶんだけ読み込まれる
import "@fontsource/line-seed-jp/400.css";
import "@fontsource/line-seed-jp/700.css";
import "@fontsource/line-seed-jp/800.css";
// 共通の見た目を先に読み込む（各ゲームの見た目 style.css はそのあとに重ねる）
import "./styles.css";
import { App } from "./App";
import { ErrorBoundary } from "./platform/ui/ErrorBoundary";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
