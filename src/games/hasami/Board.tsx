import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { GOAL, N, stepsFrom, type HasamiAction, type HasamiState } from "./rules";
import "./style.css";
import { facingMe } from "../../platform/kit/grid";

export function Board(props: BoardProps<HasamiState, HasamiAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  // 自分のコマが手前（下）に来るように、席1は盤を180度回す
  const real = facingMe(me, N * N);
  const { sel, targets: steps, canTap, tap } = usePieceMove({
    active: myTurn,
    resetKey: s.moves,
    targetsFrom: (i) => (s.board[i] === me ? stepsFrom(s, i) : []),
    onMove: (from, to) => props.onAction({ type: "move", from, to }),
  });
  const caught = new Set(s.last?.caught ?? []);
  return (
    <GameFrame className="hasami" {...frame} scores={s.taken} unit="個取った" hint={sel !== null ? "動かすマスをタップ" : "動かすコマをタップ"}>
      <p className="kit-sub">相手のコマをはさんで、先に{GOAL}個取ったら勝ち</p>
      <GridBoard
        cols={N}
        rows={N}
        fit="78cqh"
        className="hs-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          return {
            can: canTap(i),
            className: (sel === i ? "is-selected" : "") + (s.last?.to === i || s.last?.from === i ? " is-last" : "") + (caught.has(i) ? " hs-caught" : ""),
            content: p >= 0 ? <span className={`kit-piece seat-c${p}`} /> : steps.has(i) ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(v) => tap(real(v))}
      />
    </GameFrame>
  );
}
