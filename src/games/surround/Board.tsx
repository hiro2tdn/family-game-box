import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, isOver, MOVES, placeAt, pointsOf, type SurroundAction, type SurroundState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SurroundState, SurroundAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const last = state.last;
  return (
    <GameFrame
      className="surround"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={pointsOf(state)}
      unit="こ"
      notes={state.captured.map((c) => (c ? `取った ${c}` : undefined))}
      hint="石を置くマスをタップ"
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last?.took.length ? `${playerLabels[last.seat]}が ${last.took.length}こ取った！` : `のこり ${Math.max(0, Math.ceil((MOVES * state.players - state.moves) / state.players))} 回ずつ`}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="74cqh"
        className="sr-board"
        cell={(i) => {
          const p = state.cells[i];
          const can = myTurn && p < 0 && !!placeAt(state.cells, i, myPlayer!);
          return {
            can,
            className: last?.at === i ? "is-last" : last?.took.includes(i) ? "sr-took" : "",
            content: p >= 0 ? <span className={`kit-piece seat-c${p}`} /> : null,
          };
        }}
        onCell={(at) => onAction({ type: "place", at })}
      />
      {myTurn && (
        <button type="button" className="kit-btn" onClick={() => onAction({ type: "pass" })}>
          パス
        </button>
      )}
    </GameFrame>
  );
}
