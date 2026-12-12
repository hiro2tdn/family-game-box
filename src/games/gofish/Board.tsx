import { useEffect, useState } from "react";
import { cardOf } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { bookCount, isOver, RANKS, rankOf, type GoFishAction, type GoFishState } from "./rules";

const face = (id: number) => cardOf(id, RANKS);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<GoFishState, GoFishAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const [rank, setRank] = useState<number | null>(null);
  useEffect(() => setRank(null), [state.last]);
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  const last = state.last;
  const targets = state.hands.map((h, q) => (q !== myPlayer && h.length ? q : -1)).filter((q) => q >= 0);
  return (
    <GameFrame
      className="gofish"
      {...frame}
      scores={bookCount(state)}
      unit="組"
      notes={state.hands.map((h) => `手札 ${h.length}枚`)}
      hint={rank === null ? "聞きたい数のカードをタップ" : "だれに聞く？"}
    >
      <div className="kit-table-area" style={{ minHeight: 104 }}>
        <p className="kit-sub">山 {state.pile.length}枚</p>
        <p className="kit-lead" aria-live="polite">
          {last
            ? `${playerLabels[last.seat]}「${playerLabels[last.target]}、${last.rank} ある？」→ ${last.got ? `${last.got}枚 もらった！` : last.drew ? "ないよ。山から引いた" : "ないよ"}${last.again ? "（もう1回）" : ""}`
            : "同じ数を4枚あつめよう"}
        </p>
      </div>
      {myTurn && rank !== null && (
        <div className="kit-row">
          {targets.map((q) => (
            <button key={q} type="button" className={`kit-btn seat-btn seat-c${q}`} onClick={() => onAction({ type: "ask", target: q, rank })}>
              {playerLabels[q]}に「<span style={{ display: "inline-block", minWidth: "1.3em" }}>{rank}</span> ある？」
            </button>
          ))}
        </div>
      )}
      <p className="kit-sub">{myPlayer !== null ? playerLabels[myPlayer] : ""}の手札（そろえた組：{myPlayer !== null ? state.books[myPlayer].join("・") || "まだ" : ""}）</p>
      <CardRow most={14} ids={mine} cardOf={face} can={() => myTurn} picked={mine.filter((c) => rankOf(c) === rank)} onPick={(c) => setRank(rankOf(c))} />
    </GameFrame>
  );
}
