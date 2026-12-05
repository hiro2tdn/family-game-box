import { useEffect, useState } from "react";
import { DIRS4, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, isOver, piecesOf, pushFrom, type PushAction, type PushState } from "./rules";
import "./style.css";

const ARROW = ["▲", "▼", "◀", "▶"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PushState, PushAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [state.moves]);
  // えらんだこまのとなり：動ける向きの矢印
  const arrows = new Map<number, number>();
  if (sel !== null) {
    const { r, c } = rcOf(G, sel);
    DIRS4.forEach(([dr, dc], dir) => {
      if (inGrid(G, r + dr, c + dc) && pushFrom(state.cells, sel, dir)) arrows.set(idxOf(G, r + dr, c + dc), dir);
    });
  }
  const last = state.last;
  return (
    <GameFrame
      className="pushout"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={Array.from({ length: state.players }, (_, p) => piecesOf(state, p))}
      unit="こ"
      notes={state.pushed.map((x) => (x ? `おしだした ${x}` : undefined))}
      hint={sel === null ? "動かすこまをえらんでね" : "矢印のマスへ動かすよ"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last?.out.length ? `${playerLabels[last.seat]}のおしで、${last.out.map((p) => playerLabels[p]).join("・")}のこまが外へ！` : "はしのこまはおしだされやすいよ"}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="74cqh"
        className="po-ring"
        cell={(i) => {
          const p = state.cells[i];
          const dir = arrows.get(i);
          return {
            can: (myTurn && p === myPlayer) || dir !== undefined,
            className: dir !== undefined ? "po-arrow" : "",
            content: p >= 0 ? <span className={`kit-piece seat-c${p}` + (sel === i ? " po-sel" : "")}>{dir !== undefined ? ARROW[dir] : ""}</span> : dir !== undefined ? ARROW[dir] : null,
          };
        }}
        onCell={(i) => {
          const dir = arrows.get(i);
          if (sel !== null && dir !== undefined) onAction({ type: "push", from: sel, dir });
          else if (state.cells[i] === myPlayer) setSel(sel === i ? null : i);
        }}
      />
    </GameFrame>
  );
}
