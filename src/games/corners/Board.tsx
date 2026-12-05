import { useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { cornerOf } from "../../platform/kit/grid";
import { cellsOf, G, legal, ORIENTS, placed, type CornersAction, type CornersState } from "./rules";

function Mini({ cells, size = 7 }: { cells: [number, number][]; size?: number }) {
  const w = Math.max(...cells.map(([, c]) => c)) + 1;
  const h = Math.max(...cells.map(([r]) => r)) + 1;
  return (
    <svg width={w * size} height={h * size} aria-hidden="true">
      {cells.map(([r, c], k) => (
        <rect key={k} x={c * size} y={r * size} width={size - 1} height={size - 1} fill="var(--seat)" />
      ))}
    </svg>
  );
}

export function Board(props: BoardProps<CornersState, CornersAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.over ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const [piece, setPiece] = useState<number | null>(null);
  const [orient, setOrient] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const has = piece !== null && s.left[me].includes(piece);
  const preview = has && at !== null ? cellsOf(piece!, orient, at) : null;
  const ok = has && myTurn && legal(s, me, preview);
  const startCorner = s.board.includes(me) ? -1 : cornerOf(G, me);
  return (
    <GameFrame className={`corners seat-c${me}`} {...frame} scores={Array.from({ length: s.players }, (_x, p) => placed(s, p))} unit="マス" hint="ブロックをえらんで、マスを2回タッチ">
      <p className="kit-msg">{has ? (at === null ? "おきたいところをタッチ" : ok ? "もう一度タッチでおく" : "そこにはおけない（かどでつなげよう）") : "下からブロックをえらんでね"}</p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="54cqh"
        cell={(i) => {
          const b = s.board[i];
          const pv = preview?.includes(i);
          return {
            seat: b >= 0 ? b : pv ? me : undefined,
            can: myTurn && has,
            className: (b >= 0 ? "is-seat" : "") + (pv ? (ok ? " is-ok" : " is-ng") : "") + (s.last.includes(i) ? " is-last" : "") + (i === startCorner ? " is-dark" : ""),
          };
        }}
        onCell={(i) => {
          if (at === i && ok) {
            props.onAction({ type: "place", piece: piece!, orient, at: i });
            setPiece(null);
            setAt(null);
          } else setAt(i);
        }}
      />
      <div className="kit-row" style={{ gap: 4 }}>
        {s.left[me].map((k) => (
          <button key={k} type="button" className={"kit-btn" + (piece === k ? " is-selected" : "")} style={{ padding: 4, minWidth: 0, minHeight: 34 }} onClick={() => { setPiece(k); setOrient(0); }} disabled={!myTurn}>
            <Mini cells={ORIENTS[k][piece === k ? orient : 0]} />
          </button>
        ))}
        <button type="button" className="kit-btn" disabled={!has} onClick={() => setOrient((orient + 1) % ORIENTS[piece!].length)}>
          まわす
        </button>
      </div>
    </GameFrame>
  );
}
