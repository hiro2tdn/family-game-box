import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, goalOf, homeCount, isOver, MAX_MOVES, reachOf, type HalmaAction, type HalmaState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<HalmaState, HalmaAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [state.moves]);
  const reach = new Set(sel !== null ? reachOf(state.cells, sel) : []);
  const goalSeat = new Map<number, number>();
  for (let p = 0; p < state.players; p++) for (const i of goalOf(p)) goalSeat.set(i, p);
  const last = state.last;
  return (
    <GameFrame
      className="halma"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={Array.from({ length: state.players }, (_, p) => homeCount(state, p))}
      unit="こ"
      hint={sel === null ? "動かすこまをえらんでね" : "行き先をえらんでね"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">のこり {Math.max(0, Math.ceil((MAX_MOVES * state.players - state.moves) / state.players))} 回ずつ　色のついたすみが行き先</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="78cqh"
        className="hm-board"
        cell={(i) => {
          const p = state.cells[i];
          const g = goalSeat.get(i);
          const mine = myTurn && p === myPlayer;
          return {
            seat: g,
            can: mine || (myTurn && reach.has(i)),
            className: (g !== undefined ? "hm-goal" : (Math.floor(i / G.cols) + (i % G.cols)) % 2 ? "is-dark" : "") + (reach.has(i) ? " hm-reach" : "") + (last && (last.to === i || last.from === i) ? " is-last" : ""),
            content: p >= 0 ? <span className={`kit-piece seat-c${p}` + (sel === i ? " hm-sel" : "")} /> : reach.has(i) ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(i) => {
          if (state.cells[i] === myPlayer) setSel(sel === i ? null : i);
          else if (sel !== null && reach.has(i)) onAction({ type: "move", from: sel, to: i });
        }}
      />
    </GameFrame>
  );
}
