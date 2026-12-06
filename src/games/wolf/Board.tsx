import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { N, SHEEP, stepsFrom, WOLF, type WolfAction, type WolfState } from "./rules";
import "./style.css";

function Sheep() {
  return (
    <svg viewBox="0 0 40 40" className="wf-art" aria-hidden>
      <circle cx="20" cy="22" r="14" className="wf-body" />
      {[[10, 16], [16, 10], [24, 10], [30, 16], [30, 26], [10, 26]].map(([x, y], k) => (
        <circle key={k} cx={x} cy={y} r="6" className="wf-body" />
      ))}
      <ellipse cx="20" cy="23" rx="7" ry="8" fill="#3b3b3b" />
      <circle cx="17.5" cy="21" r="1.4" fill="#fff" />
      <circle cx="22.5" cy="21" r="1.4" fill="#fff" />
    </svg>
  );
}
function Wolf() {
  return (
    <svg viewBox="0 0 40 40" className="wf-art" aria-hidden>
      <path d="M8 8 L15 16 L25 16 L32 8 L32 24 Q20 38 8 24z" className="wf-body" />
      <path d="M14 28 Q20 34 26 28 L20 25z" fill="#f3efe2" />
      <circle cx="15" cy="21" r="2" fill="#fff" />
      <circle cx="25" cy="21" r="2" fill="#fff" />
      <circle cx="20" cy="27" r="1.8" fill="#26324f" />
    </svg>
  );
}

export function Board(props: BoardProps<WolfState, WolfAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const [sel, setSel] = useState<number | null>(null);
  // おおかみは1匹なので、選ばなくても進める
  useEffect(() => setSel(me === WOLF ? s.wolf : null), [s.moves, me, s.wolf]);
  const steps = new Set(sel !== null ? stepsFrom(s, sel) : []);
  const mine = (i: number) => (me === WOLF ? i === s.wolf : s.sheep.includes(i));
  return (
    <GameFrame
      className="wolf"
      {...frame}
      hint={me === WOLF ? "進むマスをタップ。一番下まで行けば勝ち" : sel !== null ? "進むマスをタップ" : "動かすひつじをタップ。おおかみをかこもう"}
    >
      <p className="kit-sub">{props.playerLabels[me]}は{me === SHEEP ? "ひつじ" : "おおかみ"}</p>
      <GridBoard
        cols={N}
        rows={N}
        fit="80cqh"
        className="wf-board"
        cell={(i) => {
          const dark = (Math.floor(i / N) + (i % N)) % 2 === 1;
          const can = myTurn && ((mine(i) && stepsFrom(s, i).length > 0) || steps.has(i));
          return {
            can,
            className: (dark ? "wf-dark" : "wf-light") + (sel === i && me === SHEEP ? " is-selected" : "") + (s.last && (s.last.to === i || s.last.from === i) ? " is-last" : ""),
            content:
              i === s.wolf ? (
                <span className={`wf-piece seat-c${WOLF}`}>
                  <Wolf />
                </span>
              ) : s.sheep.includes(i) ? (
                <span className={`wf-piece seat-c${SHEEP}`}>
                  <Sheep />
                </span>
              ) : steps.has(i) ? (
                <span className="kit-dot" />
              ) : null,
          };
        }}
        onCell={(i) => {
          if (sel !== null && steps.has(i)) props.onAction({ type: "move", from: sel, to: i });
          else if (me === SHEEP) setSel(s.sheep.includes(i) ? i : null);
        }}
      />
    </GameFrame>
  );
}
