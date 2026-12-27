/**
 * ゲームの結果（勝ち負け・もう一度したい人・スタンプ）。盤の下の遊ぶ人の欄の位置から上に重ねて出す（OnlinePlay.tsx が置く）。
 * 閉じると欄と同じ高さの1行（見出しだけ）になって、盤が全部見える。「もう一度」は下のメニューの右
 */
import type { ReactNode } from "react";
import type { GameResult } from "../types";

const ToggleIcon = () => (
  <svg className="result-toggle-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden>
    <path d="M6 9.5 L12 15.5 L18 9.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** 結果の見出し（「（自分の名前）の勝ち」など） */
export function ResultTitle({ result, seat, labels, twoSeats, solo }: { result: GameResult; seat: number; labels: string[]; twoSeats: boolean; solo: boolean }) {
  // 一人で遊ぶゲーム（CPU もいない）には、勝ち負けがない
  if (solo) return <p className="result-title">ゲーム終了</p>;
  /** 見出しの色（2席のゲームだけ席の色。3席以上は席の色が2つにおさまらないので付けない） */
  const color = (s: number | null) => (s === null || !twoSeats ? "" : ` result-p${s}`);
  if (result.winners) {
    const won = result.winners.includes(seat);
    return <p className={"result-title" + (won ? color(seat) : "")}>{`${labels[seat]}の${won ? "勝ち" : "負け"}`}</p>;
  }
  return <p className={"result-title" + color(result.winner)}>{result.winner === null ? "引き分け" : `${labels[result.winner]}の勝ち`}</p>;
}

export function ResultPanel(p: {
  result: GameResult;
  title: ReactNode;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** もう一度したい人の並びとスタンプ（2人以上で遊んだときだけ） */
  again?: ReactNode;
}) {
  if (!p.open) {
    return (
      <div className="result-panel is-closed" role="region" aria-label="結果">
        {p.title}
        <button type="button" className="result-toggle is-up" onClick={() => p.onOpen(true)} aria-label="結果を開く" title="開く">
          <ToggleIcon />
        </button>
      </div>
    );
  }
  return (
    <div className="result-panel" role="region" aria-label="結果">
      <button type="button" className="result-toggle" onClick={() => p.onOpen(false)} aria-label="結果を閉じる" title="閉じる">
        <ToggleIcon />
      </button>
      {p.title}
      <p className="result-reason">{p.result.reason}</p>
      {p.result.details && p.result.details.length > 0 && (
        <ul className="result-details">
          {p.result.details.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      )}
      {p.again}
    </div>
  );
}
