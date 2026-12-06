// スマホやブラウザの「戻る」（Android の戻るボタン、iPhone の左端からのスワイプ）を、
// 画面の「‹」の戻るボタンと同じ動きにする（docs/spec/screens.md の 2.7）。
//
// 部屋にいる間は、ブラウザの履歴に「部屋の中」の印を1つ重ねておく。
// 「戻る」でその印が外れたら、すぐに重ね直して、画面の戻る操作を呼ぶ。
// こうすると、「戻る」で部屋の画面からサイトの外へ出てしまうことがない。
import { useEffect, useRef } from "react";

const MARK = "kazoku-game-box:room";

const isMarked = (state: unknown) =>
  typeof state === "object" && state !== null && (state as Record<string, unknown>)[MARK] === true;

/** 部屋を出るところ（出たあとに届く「戻る」の知らせは、部屋の中のものとして扱わない） */
let leaving = false;

/** 部屋にいる間、「戻る」で onBack を呼ぶ。url は部屋の画面のアドレス */
export function useBrowserBack(url: string, onBack: () => void) {
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  });
  useEffect(() => {
    leaving = false;
    // 読み込み直したときは、印がもう重なっている
    if (!isMarked(history.state)) history.pushState({ [MARK]: true }, "", url);
    const onPop = () => {
      if (leaving) return;
      history.pushState({ [MARK]: true }, "", url);
      onBackRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [url]);
}

/** 部屋を出るとき：重ねた印を外して、アドレスをトップに戻す */
export function leaveBrowserBack() {
  const toTop = () => history.replaceState(null, "", location.pathname);
  if (!isMarked(history.state)) {
    toTop();
    return;
  }
  leaving = true;
  const done = () => {
    window.removeEventListener("popstate", done);
    leaving = false;
    toTop();
  };
  window.addEventListener("popstate", done);
  history.back();
}
