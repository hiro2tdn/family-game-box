import { Component, type ReactNode } from "react";

/**
 * 中の画面でエラーが起きても、ほかの部分まで消えないようにする（React は、何もしないと画面全体を真っ白にする）。
 * ゲームの盤を包むと、下のメニューは残るので「準備に戻る」が押せる（MatchScreen.tsx）。アプリ全体も包む（main.tsx）。
 * 読み込み直すと、サーバーのゲームの続きから遊べる
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="online-center" role="alert">
        <p className="online-title">画面を表示できませんでした</p>
        <p className="online-text">ページを読み込み直してみてください</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>読み込み直す</button>
      </section>
    );
  }
}
