import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { countOf, movesOf, N, type CheckersAction, type CheckersState } from "./rules";
import "./style.css";
import { facingMe } from "../../platform/kit/grid";

export function Board(props: BoardProps<CheckersState, CheckersAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const real = facingMe(me, N * N);
  const moves = myTurn ? movesOf(s, me) : [];
  const [sel, setSel] = useState<number | null>(null);
  // 続けて取るときは、そのコマを選んだままにする
  useEffect(() => setSel(s.chain >= 0 ? s.chain : null), [s.moves, s.chain]);
  const froms = new Set(moves.map((m) => m.from));
  const tos = new Set(moves.filter((m) => m.from === sel).map((m) => m.to));
  const mustJump = moves.length > 0 && Math.abs(Math.floor(moves[0].to / N) - Math.floor(moves[0].from / N)) === 2;
  return (
    <GameFrame
      className="checkers"
      {...frame}
      scores={[countOf(s, 0), countOf(s, 1)]}
      unit="個"
      hint={s.chain >= 0 ? "続けてとびこえよう" : mustJump ? "取れるコマがあるよ。必ず取ります" : sel !== null ? "進むマスをタップ" : "動かすコマをタップ"}
    >
      <GridBoard
        cols={N}
        rows={N}
        fit="80cqh"
        className="ck-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          const dark = (Math.floor(i / N) + (i % N)) % 2 === 1;
          const can = myTurn && (froms.has(i) || tos.has(i));
          return {
            can,
            className:
              (dark ? "ck-dark" : "ck-light") +
              (sel === i ? " is-selected" : "") +
              (s.last && (s.last.to === i || s.last.from === i) ? " is-last" : "") +
              (s.last?.jumped === i ? " ck-jumped" : ""),
            content: p ? <span className={`kit-piece seat-c${p.seat}`}>{p.king ? "★" : ""}</span> : tos.has(i) ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(v) => {
          const i = real(v);
          if (sel !== null && tos.has(i)) props.onAction({ type: "move", from: sel, to: i });
          else if (s.chain < 0) setSel(froms.has(i) ? i : null);
        }}
      />
    </GameFrame>
  );
}
