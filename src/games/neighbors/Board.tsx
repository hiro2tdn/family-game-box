import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { choicesOf, G, isOver, type NeighborsAction, type NeighborsState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<NeighborsState, NeighborsAction>) {
  const { over, myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const can = new Set(over ? [] : choicesOf(state));
  return (
    <GameFrame
      className="neighbors"
      {...frame}
      scores={state.scores}
      unit="点"
      hint="光っているマスから1つ取ってね"
    >
      <p className="kit-msg">{state.owner.every((o) => o < 0) ? "スタート（赤い枠）の隣から取れます" : "前に取ったマス（赤い枠）の隣から取れます"}</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="80cqh"
        cell={(i) => {
          const o = state.owner[i];
          return {
            seat: o,
            can: myTurn && can.has(i),
            className: (o >= 0 ? "is-seat" : can.has(i) && !myTurn ? "" : "") + (state.last === i ? " is-last" : ""),
            content: <span style={{ opacity: o >= 0 ? 0.45 : 1 }}>{state.values[i]}</span>,
          };
        }}
        onCell={(at) => onAction({ type: "take", at })}
      />
    </GameFrame>
  );
}
