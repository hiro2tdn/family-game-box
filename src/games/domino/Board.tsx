import { useState } from "react";
import { neighborsOf } from "../../platform/kit/grid";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { G, isOver, placesOf, type DominoAction, type DominoState } from "./rules";

export function Board(props: BoardProps<DominoState, DominoAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const [first, setFirst] = useState<number | null>(null);
  const places = myTurn ? placesOf(s) : [];
  const starts = new Set(places.flat());
  const pairOk = (a: number, b: number) => places.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const can = (i: number) => (first === null ? starts.has(i) : i === first || (neighborsOf(G, first).includes(i) && pairOk(first, i)) || starts.has(i));
  return (
    <GameFrame className="domino" {...frame} hint="となりあう2マスをえらんでね">
      <p className="kit-msg">{first === null ? "1マスめをえらんでね" : "となりの2マスめをえらんでね（同じマスでやめる）"}　のこり {placesOf(s).length} か所</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="76cqh"
        cell={(i) => {
          const c = s.cells[i];
          return {
            seat: c >= 0 ? c : undefined,
            can: myTurn && can(i),
            className: (c >= 0 ? "is-seat" : c === -2 ? "is-wall" : "") + (s.last?.includes(i) ? " is-last" : "") + (i === first ? " is-ok" : ""),
            label: c === -1 ? "あき" : "うまっている",
          };
        }}
        onCell={(i) => {
          if (first === null) setFirst(i);
          else if (i === first) setFirst(null);
          else if (neighborsOf(G, first).includes(i) && pairOk(first, i)) {
            setFirst(null);
            props.onAction({ type: "place", a: first, b: i });
          } else setFirst(i);
        }}
      />
    </GameFrame>
  );
}
