import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { ANIMALS, COLS, denOf, isWater, ROWS, stepsFrom, trapsOf, type JungleAction, type JungleState } from "./rules";
import "./style.css";
import { facingMe } from "../../platform/kit/grid";

export function Board(props: BoardProps<JungleState, JungleAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const real = facingMe(me, COLS * ROWS);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [s.moves]);
  const steps = new Set(sel !== null ? stepsFrom(s, sel) : []);
  const traps = new Set([...trapsOf(0), ...trapsOf(1)]);
  const last = s.last;
  return (
    <GameFrame className="jungle" {...frame} hint={sel !== null ? "進むマスをタップ" : "動かす動物をタップ"}>
      <p className="kit-msg">
        {last && last.took > 0 ? `${ANIMALS[last.took]}が取られた！` : "数字が強さ。ねずみ(1)はぞう(8)に勝てる"}
      </p>
      <GridBoard
        cols={COLS}
        rows={ROWS}
        fit="82cqh"
        className="jg-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          const can = myTurn && ((p?.seat === me && stepsFrom(s, i).length > 0) || steps.has(i));
          const den = i === denOf(0) || i === denOf(1);
          return {
            can,
            className:
              (isWater(i) ? "jg-water" : den ? "jg-den" : traps.has(i) ? "jg-trap" : "") +
              (sel === i ? " is-selected" : "") +
              (last && (last.to === i || last.from === i) ? " is-last" : ""),
            label: p ? `${ANIMALS[p.rank]}（${p.rank}）` : undefined,
            content: p ? (
              <span className={`jg-piece seat-c${p.seat}`}>
                <b>{p.rank}</b>
                <small>{ANIMALS[p.rank]}</small>
              </span>
            ) : den ? (
              <span className="jg-mark">★</span>
            ) : steps.has(i) ? (
              <span className="kit-dot" />
            ) : null,
          };
        }}
        onCell={(v) => {
          const i = real(v);
          if (sel !== null && steps.has(i)) props.onAction({ type: "move", from: sel, to: i });
          else setSel(s.board[i]?.seat === me ? i : null);
        }}
      />
    </GameFrame>
  );
}
