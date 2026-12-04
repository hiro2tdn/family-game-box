import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// 共通の見た目を先に読み込む（各ゲームの見た目 style.css はそのあとに重ねる）
import "./styles.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
