import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { GOAL, N, stepsFrom, type HasamiAction, type HasamiState } from "./rules";
import "./style.css";

export function Board(props: BoardProps<HasamiState, HasamiAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  // 自分のこまが手前（下）に来るように、席1は盤を180度回す
  const flip = me === 1;
  const real = (v: number) => (flip ? N * N - 1 - v : v);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [s.moves]);
  const steps = new Set(sel !== null ? stepsFrom(s, sel) : []);
  const caught = new Set(s.last?.caught ?? []);
  return (
    <GameFrame className="hasami" {...frame} scores={s.taken} unit="こ" hint={sel !== null ? "動かすマスをタップ" : "動かすこまをタップ"}>
      <p className="kit-sub">相手のこまをはさんで、先に{GOAL}こ取ったら勝ち</p>
      <GridBoard
        cols={N}
        rows={N}
        fit="78cqh"
        className="hs-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          const mine = myTurn && p === me && stepsFrom(s, i).length > 0;
          const can = mine || (myTurn && steps.has(i));
          return {
            can,
            className: (sel === i ? "is-selected" : "") + (s.last?.to === i || s.last?.from === i ? " is-last" : "") + (caught.has(i) ? " hs-caught" : ""),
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
