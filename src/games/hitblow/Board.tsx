import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { answerOf, DIGITS, isOver, MAX_LAPS, type HitBlowAction, type HitBlowState } from "./rules";
import "./style.css";

/** 数字の札（null は空き） */
function Tile({ n, small }: { n: number | null; small?: boolean }) {
  return <span className={"hb-tile" + (small ? " is-small" : "") + (n === null ? " is-empty" : "")}>{n ?? ""}</span>;
}

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<HitBlowState, HitBlowAction>) {
  const over = isOver(state);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : state.turn);
  const [cur, setCur] = useState<number[]>([]);
  const lap = Math.min(MAX_LAPS, Math.floor(state.guesses.length / state.players) + 1);
  // 新しい予想が出たら、記録の一番下を見せる
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.guesses.length]);
  const submit = () => {
    onAction({ type: "guess", digits: cur });
    setCur([]);
  };
  return (
    <GameFrame className="hitblow" {...frame} hint="数字を3つ選んで「これ！」">
      <p className="kit-sub">
        {lap} / {MAX_LAPS} 周目
      </p>
      {/* 予想の記録の欄は、はじめから同じ高さ（増えても大きくならない。入りきらない分は中でスクロール） */}
      <div className="kit-panel hb-log" ref={logRef}>
        {state.guesses.length === 0 && <p className="kit-sub">まだ誰も予想していません</p>}
        {state.guesses.map((g, k) => (
          <div key={k} className="hb-row">
            <span className="hb-who" style={{ background: `var(--seat${g.seat})` }} />
            <span className="hb-name">{playerLabels[g.seat]}</span>
            {g.guess.map((n, j) => (
              <Tile key={j} n={n} small />
            ))}
            <span className={"hb-result" + (g.hit === DIGITS ? " is-win" : "")}>
              {g.hit === DIGITS ? "当たり！" : `${g.hit}ヒット ${g.blow}ブロー`}
            </span>
          </div>
        ))}
      </div>
      {over ? (
        <div className="kit-row">
          <span className="kit-lead">答え</span>
          {answerOf(state.seed).map((n, j) => (
            <Tile key={j} n={n} />
          ))}
        </div>
      ) : (
        // 入力の欄は、ほかの人の番でも場所を取っておく（大きさを変えない）
        <div className="hb-input" style={myTurn ? undefined : { visibility: "hidden" }}>
          <div className="kit-row" style={{ gap: 6 }}>
            {Array.from({ length: DIGITS }, (_, j) => (
              <button key={j} type="button" className="kit-btn hb-slot" disabled={!myTurn} onClick={() => setCur(cur.filter((_x, k) => k !== j))} aria-label="取り消す">
                <Tile n={cur[j] ?? null} />
              </button>
            ))}
          </div>
          <div className="hb-keys">
            {Array.from({ length: 10 }, (_, n) => (
              <button key={n} type="button" className="kit-btn hb-key" disabled={!myTurn || cur.includes(n) || cur.length >= DIGITS} onClick={() => setCur([...cur, n])}>
                {n}
              </button>
            ))}
          </div>
          <button type="button" className="kit-btn is-primary" disabled={!myTurn || cur.length < DIGITS} onClick={submit}>
            これ！
          </button>
        </div>
      )}
    </GameFrame>
  );
}
