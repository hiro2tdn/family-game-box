import type { BoardProps } from "../../platform/types";
import { facingMe } from "../../platform/kit/grid";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { G, goalOf, homeCount, isOver, MAX_MOVES, reachOf, startsFar, type HalmaAction, type HalmaState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<HalmaState, HalmaAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const { sel, targets: reach, canTap, tap } = usePieceMove({
    active: myTurn,
    resetKey: state.moves,
    targetsFrom: (i) => (state.cells[i] === myPlayer ? reachOf(state.cells, i) : []),
    onMove: (from, to) => onAction({ type: "move", from, to }),
  });
  const goalSeat = new Map<number, number>();
  for (let p = 0; p < state.players; p++) for (const i of goalOf(p)) goalSeat.set(i, p);
  // 自分のコマがいつも手前（下）から始まるように、奥から始まる席は盤を180度回す
  const real = facingMe(myPlayer !== null && startsFar(myPlayer) ? 1 : 0, G.cols * G.rows);
  const last = state.last;
  return (
    <GameFrame
      className="halma"
      {...frame}
      scores={Array.from({ length: state.players }, (_, p) => homeCount(state, p))}
      unit="個ゴール"
      hint={sel === null ? "動かすコマを選んでね" : "行き先を選んでね"}
    >
      <p className="kit-sub">残り {Math.max(0, Math.ceil((MAX_MOVES * state.players - state.moves) / state.players))} 回ずつ　色のついたすみが行き先</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="78cqh"
        className="hm-board"
        cell={(v) => {
          const i = real(v);
          const p = state.cells[i];
          const g = goalSeat.get(i);
          return {
            seat: g,
            can: canTap(i),
            className: (g !== undefined ? "hm-goal" : (Math.floor(i / G.cols) + (i % G.cols)) % 2 ? "is-dark" : "") + (reach.has(i) ? " hm-reach" : "") + (last && (last.to === i || last.from === i) ? " is-last" : ""),
            content: p >= 0 ? <span className={`kit-piece seat-c${p}` + (sel === i ? " hm-sel" : "")} /> : reach.has(i) ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(v) => tap(real(v))}
      />
    </GameFrame>
  );
}
