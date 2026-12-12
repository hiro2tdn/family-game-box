import { DIRS4, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { G, isOver, piecesOf, pushFrom, type PushAction, type PushState } from "./rules";
import "./style.css";

const ARROW = ["▲", "▼", "◀", "▶"];

/** こま from の隣の、動ける向きのマス → 向き */
function arrowsOf(cells: number[], from: number): Map<number, number> {
  const arrows = new Map<number, number>();
  const { r, c } = rcOf(G, from);
  DIRS4.forEach(([dr, dc], dir) => {
    if (inGrid(G, r + dr, c + dc) && pushFrom(cells, from, dir)) arrows.set(idxOf(G, r + dr, c + dc), dir);
  });
  return arrows;
}

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PushState, PushAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const { sel, canTap, tap } = usePieceMove({
    active: myTurn,
    resetKey: state.moves,
    targetsFrom: (i) => (state.cells[i] === myPlayer ? [...arrowsOf(state.cells, i).keys()] : []),
    onMove: (from, to) => onAction({ type: "push", from, dir: arrowsOf(state.cells, from).get(to)! }),
  });
  // 選んだこまの隣：動ける向きの矢印
  const arrows = sel !== null ? arrowsOf(state.cells, sel) : new Map<number, number>();
  const last = state.last;
  return (
    <GameFrame
      className="pushout"
      {...frame}
      scores={Array.from({ length: state.players }, (_, p) => piecesOf(state, p))}
      unit="個"
      notes={state.pushed.map((x) => (x ? `押し出した ${x}` : undefined))}
      hint={sel === null ? "動かすコマを選んでね" : "矢印のマスへ動かすよ"}
    >
      <p className="kit-msg" aria-live="polite">
        {last?.out.length ? `${playerLabels[last.seat]}のおしで、${last.out.map((p) => playerLabels[p]).join("・")}のコマが外へ！` : "はしのこまはおしだされやすいよ"}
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
            can: canTap(i),
            className: dir !== undefined ? "po-arrow" : "",
            content: p >= 0 ? <span className={`kit-piece seat-c${p}` + (sel === i ? " po-sel" : "")}>{dir !== undefined ? ARROW[dir] : ""}</span> : dir !== undefined ? ARROW[dir] : null,
          };
        }}
        onCell={tap}
      />
    </GameFrame>
  );
}
