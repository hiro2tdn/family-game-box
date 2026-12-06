import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { bigLine, movesOf, type UltAction, type UltState } from "./rules";
import "./style.css";

/** 席0 は〇、席1 は× */
const Mark = ({ seat }: { seat: number }) =>
  seat === 0 ? (
    <svg viewBox="0 0 20 20" className="ut-mark seat-c0" aria-label="まる">
      <circle cx="10" cy="10" r="6.5" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" className="ut-mark seat-c1" aria-label="ばつ">
      <path d="M4 4 L16 16 M16 4 L4 16" />
    </svg>
  );

export function Board(props: BoardProps<UltState, UltAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const can = new Set(myTurn ? movesOf(s).map((m) => m.board * 9 + m.cell) : []);
  const active = new Set(s.winner !== null ? [] : movesOf(s).map((m) => m.board));
  const big = new Set(bigLine(s) ?? []);
  return (
    <GameFrame
      className="ultimate"
      {...frame}
      scores={[0, 1].map((p) => s.boards.filter((b) => b === p).length)}
      unit="マス"
      hint={s.next >= 0 ? "光っている小さなまるばつに打とう" : s.moves === 0 ? "最初は、真ん中の小さなまるばつ以外に打とう" : "どこに打ってもいいよ"}
    >
      <div className="ut-big">
        {s.cells.map((cells, b) => (
          <div key={b} className={"ut-small" + (active.has(b) ? " is-active" : "") + (big.has(b) ? " is-win" : "")}>
            {cells.map((p, k) => (
              <button
                key={k}
                type="button"
                className={"ut-cell" + (can.has(b * 9 + k) ? " can" : "") + (s.last?.board === b && s.last.cell === k ? " is-last" : "")}
                disabled={!can.has(b * 9 + k)}
                onClick={() => props.onAction({ type: "put", board: b, cell: k })}
              >
                {p >= 0 && <Mark seat={p} />}
              </button>
            ))}
            {s.boards[b] >= 0 && <div className={"ut-owner" + (s.boards[b] === 2 ? " is-draw" : "")}>{s.boards[b] < 2 && <Mark seat={s.boards[b]} />}</div>}
          </div>
        ))}
      </div>
    </GameFrame>
  );
}
