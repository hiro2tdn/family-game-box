import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { CAPTURE_WIN, G, isOver, type GomokuAction, type GomokuState } from "./rules";

export function Board(props: BoardProps<GomokuState, GomokuAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  return (
    <GameFrame className="gomoku" {...frame} scores={s.captured.slice(0, s.players)} unit="こ取った" hint="石をおくところをえらんでね">
      <p className="kit-msg">5つならべるか、{CAPTURE_WIN}こ取ったら勝ち</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="80cqh"
        cell={(i) => ({
          seat: s.board[i],
          can: myTurn && s.board[i] === -1,
          className: (s.last === i ? "is-last" : "") + (s.winLine?.includes(i) ? " is-ok" : ""),
          content: s.board[i] >= 0 ? <span className="kit-piece" /> : null,
        })}
        onCell={(at) => props.onAction({ type: "put", at })}
      />
    </GameFrame>
  );
}
