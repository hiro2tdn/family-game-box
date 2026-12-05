import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { MyBar, PlayerChips } from "../../platform/ui/PlayerPanel";
import { getTurn, isOver, lineAt, scoresOf } from "./engine";
import type { BoxesAction, BoxesState } from "./types";
import "./style.css";

/** 点と点の間（SVG の中の長さ） */
const CELL = 100;
/** 盤のまわりの余白 */
const PAD = 24;

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<BoxesState, BoxesAction>) {
  const { cols, rows, lines, boxes, last } = state;
  const turn = getTurn(state);
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  /** 選んでいる線（もう一度タップすると引く） */
  const [picked, setPicked] = useState<number | null>(null);
  // 番が変わったり、ほかの人が線を引いたりしたら、選んでいた線は取り消す
  useEffect(() => setPicked(null), [lines, myTurn]);

  const scores = scoresOf(state);
  const width = cols * CELL + PAD * 2;
  const height = rows * CELL + PAD * 2;
  const pos = (n: number) => PAD + n * CELL;
  const made = new Set(last?.made ?? []);

  const tap = (line: number) => {
    if (!myTurn || lines[line] >= 0) return;
    if (picked === line) {
      setPicked(null);
      onAction({ type: "line", line });
    } else setPicked(line);
  };

  const lineEnds = (line: number) => {
    const { dir, r, c } = lineAt(state, line);
    return dir === "h"
      ? { x1: pos(c), y1: pos(r), x2: pos(c + 1), y2: pos(r) }
      : { x1: pos(c), y1: pos(r), x2: pos(c), y2: pos(r + 1) };
  };
  const lineName = (line: number) => {
    const { dir, r, c } = lineAt(state, line);
    return dir === "h" ? `上から${r + 1}本目のよこ線の、左から${c + 1}つ目` : `左から${c + 1}本目のたて線の、上から${r + 1}つ目`;
  };

  return (
    <div className="boxes">
      <PlayerChips labels={playerLabels} myPlayer={myPlayer} turn={turn} scores={scores} unit="こ" />
      <div className="board-area">
        <svg
          className="bx-board"
          viewBox={`0 0 ${width} ${height}`}
          // 縦長の盤を、残りの幅と高さに収まるいちばん大きな大きさで出す
          style={{ width: `min(100cqw, 100cqh * ${width / height})`, aspectRatio: `${width} / ${height}` }} role="group" aria-label="はこ取りの盤">
          {/* 取ったはこ */}
          {boxes.map((owner, b) => {
            if (owner < 0) return null;
            const r = Math.floor(b / cols);
            const c = b % cols;
            return (
              <g key={`b${b}`} className={`bx-box seat-c${owner}` + (made.has(b) ? " is-new" : "")}>
                <rect x={pos(c) + 4} y={pos(r) + 4} width={CELL - 8} height={CELL - 8} rx={10} />
                <text x={pos(c) + CELL / 2} y={pos(r) + CELL / 2} dominantBaseline="central" textAnchor="middle">
                  {[...(playerLabels[owner] ?? "")][0]}
                </text>
              </g>
            );
          })}
          {/* 線 */}
          {lines.map((owner, l) => {
            const e = lineEnds(l);
            if (owner >= 0) {
              return <line key={l} {...e} className={`bx-line seat-c${owner}` + (last?.line === l ? " is-last" : "")} />;
            }
            const sel = picked === l;
            return (
              <g key={l}>
                <line {...e} className={"bx-open" + (sel ? ` is-picked seat-c${myPlayer ?? 0}` : "")} />
                {myTurn && (
                  <line
                    {...e}
                    className="bx-hit"
                    role="button"
                    aria-label={lineName(l) + (sel ? "（もう一度タップで引く）" : "")}
                    onClick={() => tap(l)}
                  />
                )}
              </g>
            );
          })}
          {/* 点 */}
          {Array.from({ length: (cols + 1) * (rows + 1) }, (_, i) => (
            <circle key={`d${i}`} className="bx-dot" cx={pos(i % (cols + 1))} cy={pos(Math.floor(i / (cols + 1)))} r={9} />
          ))}
        </svg>
      </div>
      <MyBar
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={turn}
        scores={scores}
        unit="こ"
        hint={picked === null ? "線をえらんでタップ" : "もう一度タップで線を引きます"}
        canResign={!disabled && !isOver(state)}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      />
    </div>
  );
}
