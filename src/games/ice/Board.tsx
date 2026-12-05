import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { breakable, G, isOver, movesOf, type IceAction, type IceState } from "./rules";
import "./style.css";

function Penguin() {
  return (
    <svg viewBox="0 0 40 40" width="80%" height="80%" aria-hidden="true">
      <ellipse cx="20" cy="23" rx="12" ry="14" fill="var(--seat)" stroke="#26324f" strokeWidth="2" />
      <ellipse cx="20" cy="26" rx="7.5" ry="9.5" fill="#fff" />
      <circle cx="16.5" cy="16" r="1.8" fill="#26324f" />
      <circle cx="23.5" cy="16" r="1.8" fill="#26324f" />
      <path d="M17.5 20 h5 l-2.5 3z" fill="#ec9a22" />
    </svg>
  );
}

export function Board(props: BoardProps<IceState, IceAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const can = new Set(myTurn ? (s.phase === "move" ? movesOf(s, s.turn) : breakable(s)) : []);
  return (
    <GameFrame className="ice" {...frame} hint={s.phase === "move" ? "うごくところをえらんでね" : "わるこおりをえらんでね"}>
      <p className="kit-msg">{isOver(s) ? "" : s.phase === "move" ? "1歩うごく（ななめもOK）" : "こおりを1まいわる"}</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="78cqh"
        className="ice-board"
        cell={(i) => {
          const who = s.at.findIndex((a, k) => a === i && s.alive[k]);
          return {
            seat: who,
            can: can.has(i),
            className: s.ice[i] ? "is-ice" : "is-hole",
            content: who >= 0 ? <Penguin /> : null,
            label: s.ice[i] ? "こおり" : "われたところ",
          };
        }}
        onCell={(i) => props.onAction(s.phase === "move" ? { type: "move", to: i } : { type: "break", at: i })}
      />
    </GameFrame>
  );
}
