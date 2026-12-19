import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// 文字の形（フォント）は、このサイトから配る（Google など、ほかのサーバーに読み込みに行かない）。
// 文字の種類ごとに小さく分かれていて、画面で使う文字のぶんだけ読み込まれる
import "@fontsource/dela-gothic-one/400.css";
import "@fontsource/zen-maru-gothic/500.css";
import "@fontsource/zen-maru-gothic/700.css";
// 共通の見た目を先に読み込む（各ゲームの見た目 style.css はそのあとに重ねる）
import "./styles.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
