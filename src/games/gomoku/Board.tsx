import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { N, type GomokuAction, type GomokuState } from "./rules";
import "./style.css";

export function Board(props: BoardProps<GomokuState, GomokuAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.over ? -1 : s.turn);
  const line = new Set(s.line);
  return (
    <GameFrame className="gomoku" {...frame} scores={[0, 1].map((p) => s.board.filter((x) => x === p).length)} unit="個" hint="空いているマスに石を置いてね">
      <GridBoard
        cols={N}
        rows={N}
        className="gm-board"
        cell={(i) => {
          const v = s.board[i];
          return {
            can: myTurn && v === -1,
            className: (i === s.last ? "is-last" : "") + (line.has(i) ? " is-line" : ""),
            content: v >= 0 ? <span className={`gm-stone seat-c${v}`} /> : null,
            label: v >= 0 ? `${props.playerLabels[v]}の石` : "空き",
          };
        }}
        onCell={(at) => props.onAction({ type: "put", at })}
      />
    </GameFrame>
  );
}
