import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { countOf, N, stepsFrom, type BreakAction, type BreakState } from "./rules";
import "./style.css";

export function Board(props: BoardProps<BreakState, BreakAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const flip = me === 1;
  const real = (v: number) => (flip ? N * N - 1 - v : v);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [s.moves]);
  const steps = new Set(sel !== null ? stepsFrom(s, sel) : []);
  return (
    <GameFrame className="breakthrough" {...frame} scores={[countOf(s, 0), countOf(s, 1)]} unit="こ" hint={sel !== null ? "進むマスをタップ" : "動かすこまをタップ"}>
      <p className="kit-sub">いちばん奥（上）の列にたどり着いたら勝ち</p>
      <GridBoard
        cols={N}
        rows={N}
        fit="78cqh"
        className="bt-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          const row = Math.floor(v / N);
          const can = myTurn && ((p === me && stepsFrom(s, i).length > 0) || steps.has(i));
          return {
            can,
            seat: row === 0 ? me : row === N - 1 ? 1 - me : undefined,
            className: (row === 0 || row === N - 1 ? "is-seat" : "") + (sel === i ? " is-selected" : "") + (s.last && (s.last.to === i || s.last.from === i) ? " is-last" : ""),
            content: p >= 0 ? <span className={`kit-piece seat-c${p}`} /> : steps.has(i) ? <span className="kit-dot" /> : null,
          };
        }}
        onCell={(v) => {
          const i = real(v);
          if (sel !== null && steps.has(i)) props.onAction({ type: "move", from: sel, to: i });
          else setSel(s.board[i] === me ? i : null);
        }}
      />
    </GameFrame>
  );
}
