import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { atGoal, canWall, distOf, G, isOver, stepsOf, type WallsAction, type WallsState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<WallsState, WallsAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [mode, setMode] = useState<"move" | "wall">("move");
  const steps = new Set(myTurn ? stepsOf(state, myPlayer!) : []);
  const last = state.last;
  return (
    <GameFrame
      className="walls"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={state.pos.map((x, p) => distOf(state.walls, p, x))}
      unit="歩"
      notes={state.wallsLeft.map((w) => `かべ ${w}`)}
      hint={mode === "move" ? "進むマスをタップ" : "かべを置くマスをタップ"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">数字はゴールまでの歩数。うすい色の辺がゴール</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="70cqh"
        className="wl-board"
        cell={(i) => {
          const p = state.pos.indexOf(i);
          const goal = myPlayer !== null && atGoal(myPlayer, i);
          const can = myTurn && (mode === "move" ? steps.has(i) : canWall(state, myPlayer!, i));
          return {
            can,
            seat: goal ? myPlayer! : undefined,
            className: (state.walls[i] ? "is-wall" : goal ? "wl-goal" : "") + (last?.at === i ? " is-last" : ""),
            content: p >= 0 ? <span className={`kit-piece seat-c${p}`} /> : can && mode === "move" ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(i) => onAction(mode === "move" ? { type: "move", to: i } : { type: "wall", at: i })}
      />
      {myTurn && (
        <div className="kit-row">
          <button type="button" className={"kit-btn" + (mode === "move" ? " is-selected" : "")} onClick={() => setMode("move")}>
            進む
          </button>
          <button type="button" className={"kit-btn" + (mode === "wall" ? " is-selected" : "")} disabled={state.wallsLeft[myPlayer!] <= 0} onClick={() => setMode("wall")}>
            かべを置く（のこり{state.wallsLeft[myPlayer!]}）
          </button>
          {steps.size === 0 && !state.walls.some((_w, i) => canWall(state, myPlayer!, i)) && (
            <button type="button" className="kit-btn" onClick={() => onAction({ type: "stay" })}>
              動けないのでまつ
            </button>
          )}
        </div>
      )}
    </GameFrame>
  );
}
