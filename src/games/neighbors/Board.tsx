import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { choicesOf, G, isOver, type NeighborsAction, type NeighborsState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<NeighborsState, NeighborsAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const can = new Set(over ? [] : choicesOf(state));
  return (
    <GameFrame
      className="neighbors"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={state.scores}
      unit="点"
      hint="光っているマスから1つ取ってね"
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg">{state.last >= 0 ? "前に取ったマス（赤い枠）のとなりから取れます" : "さいしょは、どこでも取れます"}</p>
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
