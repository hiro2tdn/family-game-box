import { useEffect, useState } from "react";
import { cardOf } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { bookCount, isOver, RANKS, rankOf, type GoFishAction, type GoFishState } from "./rules";

const face = (id: number) => cardOf(id, RANKS);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<GoFishState, GoFishAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [rank, setRank] = useState<number | null>(null);
  useEffect(() => setRank(null), [state.last]);
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  const last = state.last;
  const targets = state.hands.map((h, q) => (q !== myPlayer && h.length ? q : -1)).filter((q) => q >= 0);
  return (
    <GameFrame
      className="gofish"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={bookCount(state)}
      unit="組"
      notes={state.hands.map((h) => `手札 ${h.length}まい`)}
      hint={rank === null ? "聞きたい数のカードをタップ" : "だれに聞く？"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="kit-table-area">
        <p className="kit-sub">山 {state.pile.length}まい</p>
        <p className="kit-lead" aria-live="polite">
          {last
            ? `${playerLabels[last.seat]}「${playerLabels[last.target]}、${last.rank} ある？」→ ${last.got ? `${last.got}まい もらった！` : last.drew ? "ないよ。山からひいた" : "ないよ"}${last.again ? "（もう1回）" : ""}`
            : "同じ数を4まいあつめよう"}
        </p>
      </div>
      {myTurn && rank !== null && (
        <div className="kit-row">
          {targets.map((q) => (
            <button key={q} type="button" className={`kit-btn seat-btn seat-c${q}`} onClick={() => onAction({ type: "ask", target: q, rank })}>
              {playerLabels[q]}に「{rank} ある？」
            </button>
          ))}
        </div>
      )}
      <p className="kit-sub">あなたの手札（そろえた組：{myPlayer !== null ? state.books[myPlayer].join("・") || "まだ" : ""}）</p>
      <CardRow ids={mine} cardOf={face} can={() => myTurn} picked={mine.filter((c) => rankOf(c) === rank)} onPick={(c) => setRank(rankOf(c))} />
    </GameFrame>
  );
}
