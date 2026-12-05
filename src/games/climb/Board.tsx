import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { canPlay, card, rankOf, type ClimbAction, type ClimbState } from "./rules";

const sortHand = (ids: number[]) => [...ids].sort((a, b) => rankOf(a) - rankOf(b) || card(a).suit - card(b).suit);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ClimbState, ClimbAction>) {
  const over = state.winner >= 0;
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [sel, setSel] = useState<number[]>([]);
  useEffect(() => setSel([]), [state.last]);
  const ok = myPlayer !== null && myTurn && canPlay(state, myPlayer, sel);
  const last = state.last;
  const toggle = (id: number) => {
    if (sel.includes(id)) setSel(sel.filter((x) => x !== id));
    else setSel(sel.length && rankOf(sel[0]) !== rankOf(id) ? [id] : [...sel, id]);
  };
  return (
    <GameFrame
      className="climb"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      notes={state.hands.map((h) => `手札 ${h.length}まい`)}
      hint={state.top ? `${state.top.ids.length}まいで、${rankOf(state.top.ids[0]) + 1}以上を出すかパス` : "同じ数のカードを好きなだけ出せます"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? (last.ids ? `${playerLabels[last.seat]}が出しました` : last.cleared ? `${playerLabels[last.seat]}はパス。場が流れました` : `${playerLabels[last.seat]}はパス`) : "数が大きいほど強いよ"}
      </p>
      <div className="kit-table-area">
        {state.top ? (
          <>
            <p className="kit-sub">{playerLabels[state.top.seat]}が出したカード</p>
            <div className="kit-row">
              {state.top.ids.map((id) => (
                <PlayingCard key={id} card={card(id)} />
              ))}
            </div>
          </>
        ) : (
          <p className="kit-sub">場はからっぽ（好きに出せます）</p>
        )}
      </div>
      {myTurn && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary" disabled={!ok} onClick={() => onAction({ type: "play", ids: sel })}>
            出す{sel.length ? `（${sel.length}まい）` : ""}
          </button>
          <button type="button" className="kit-btn" disabled={!state.top} onClick={() => onAction({ type: "pass" })}>
            パス
          </button>
        </div>
      )}
      <CardRow ids={myPlayer !== null ? sortHand(state.hands[myPlayer]) : []} cardOf={card} can={() => myTurn} picked={sel} onPick={toggle} />
    </GameFrame>
  );
}
