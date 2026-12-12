import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { MILLS, movesOf, onBoard, POINTS, type MillAction, type MillState } from "./rules";
import "./style.css";

const X = (c: number) => 8 + c * 14;

export function Board(props: BoardProps<MillState, MillAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const moves = myTurn ? movesOf(s, me) : [];
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [s.moves]);
  const targets = new Set(
    moves.flatMap((m) => (m.type === "place" ? [m.to] : m.type === "remove" ? [m.at] : m.from === sel ? [m.to] : [])),
  );
  const froms = new Set(moves.flatMap((m) => (m.type === "move" ? [m.from] : [])));
  const tap = (i: number) => {
    if (!myTurn) return;
    if (s.removing && targets.has(i)) props.onAction({ type: "remove", at: i });
    else if (s.hand[me] > 0 && targets.has(i)) props.onAction({ type: "place", to: i });
    else if (sel !== null && targets.has(i)) props.onAction({ type: "move", from: sel, to: i });
    else setSel(froms.has(i) ? i : null);
  };
  const hint = s.removing ? "取る相手のコマをタップ" : s.hand[me] > 0 ? "コマを置く点をタップ" : sel !== null ? "動かす先をタップ" : "動かすコマをタップ";
  return (
    <GameFrame
      className="mill"
      {...frame}
      scores={[0, 1].map((p) => onBoard(s, p) + s.hand[p])}
      unit="個"
      notes={s.hand.map((h) => (h > 0 ? `手持ち ${h}` : undefined))}
      hint={hint}
    >
      <p className="kit-msg">{s.removing ? (s.turn === me ? "3つ並んだ！ 相手のコマを1つ取ろう" : "3つ並べられた…") : "線の上に3つ並べると、相手のコマを取れる"}</p>
      <svg className="ml-board" viewBox="0 0 100 100" role="img" aria-label="盤">
        <rect x="1" y="1" width="98" height="98" rx="6" className="ml-bg" />
        {MILLS.map((m, k) => {
          const [a, , b] = m.map((i) => POINTS[i]);
          return <line key={k} x1={X(a[1])} y1={X(a[0])} x2={X(b[1])} y2={X(b[0])} className="ml-line" />;
        })}
        {POINTS.map(([r, c], i) => {
          const p = s.board[i];
          const can = myTurn && (targets.has(i) || froms.has(i));
          return (
            <g key={i} onClick={() => can && tap(i)} className={can ? "ml-can" : ""}>
              <circle cx={X(c)} cy={X(r)} r="6" className="ml-hit" />
              {p >= 0 ? (
                <>
                  <circle cx={X(c)} cy={X(r) + 1} r="4.6" className="ml-shadow" />
                  <circle
                    cx={X(c)}
                    cy={X(r)}
                    r="4.6"
                    className={`ml-piece seat-c${p}` + (sel === i ? " is-selected" : "") + (s.last?.to === i ? " is-last" : "") + (s.removing && targets.has(i) ? " is-target" : "")}
                  />
                  <circle cx={X(c)} cy={X(r)} r="4.2" fill="url(#g-ball)" className="kit-light" />
                </>
              ) : (
                <circle cx={X(c)} cy={X(r)} r={targets.has(i) ? 2.4 : 1.6} className={targets.has(i) ? "ml-dot is-target" : "ml-dot"} />
              )}
              {s.last?.removed === i && p < 0 && <circle cx={X(c)} cy={X(r)} r="4" className="ml-removed" />}
            </g>
          );
        })}
      </svg>
    </GameFrame>
  );
}
