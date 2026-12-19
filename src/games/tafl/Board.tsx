import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { facingMe } from "../../platform/kit/grid";
import { ATTACK, CORNERS, DEFEND, EMPTY, KING, N, sideOf, stepsFrom, THRONE, type TaflAction, type TaflState } from "./rules";
import "./style.css";

/** 王様のコマ（かんむり） */
function King() {
  return (
    <svg viewBox="0 0 40 40" className="tf-king" aria-hidden>
      <circle cx={20} cy={20} r={17} className="tf-king-body" />
      <path d="M 10 26 L 11 14 L 16 20 L 20 11 L 24 20 L 29 14 L 30 26 Z" fill="#f1c40f" stroke="#26324f" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}

export function Board(props: BoardProps<TaflState, TaflAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const real = facingMe(me, N * N);
  const { sel, targets: steps, canTap, tap } = usePieceMove({
    active: myTurn,
    resetKey: s.moves,
    targetsFrom: (i) => (sideOf(s.board[i]) === me ? stepsFrom(s, i) : []),
    onMove: (from, to) => props.onAction({ type: "move", from, to }),
  });
  const caught = new Set(s.last?.caught ?? []);
  const labels = props.playerLabels;
  return (
    <GameFrame className="tafl" {...frame} hint={sel !== null ? "動かすマスをタップ" : "動かすコマをタップ"}>
      <p className="kit-sub">
        {labels[ATTACK]}：せめる側　{labels[DEFEND]}：守る側
      </p>
      <p className="kit-msg" aria-live="polite">
        {s.last && s.last.caught.length > 0 ? `${s.last.caught.length}個取った！` : "王様が隅に着けば守る側、王様を取ればせめる側の勝ち"}
      </p>
      <GridBoard
        cols={N}
        rows={N}
        fit="70cqh"
        className="tf-board"
        cell={(v) => {
          const i = real(v);
          const p = s.board[i];
          const corner = CORNERS.includes(i);
          return {
            can: canTap(i),
            className:
              (corner ? "tf-corner" : i === THRONE ? "tf-throne" : "") +
              (sel === i ? " is-selected" : "") +
              (s.last?.to === i || s.last?.from === i ? " is-last" : "") +
              (caught.has(i) ? " tf-caught" : ""),
            label: p === KING ? "王様" : p === ATTACK ? "せめる側のコマ" : p === DEFEND ? "守る側のコマ" : corner ? "隅" : i === THRONE ? "王座" : undefined,
            content:
              p === KING ? (
                <span className="tf-piece seat-c1">
                  <King />
                </span>
              ) : p !== EMPTY ? (
                <span className={`kit-piece seat-c${p}`} />
              ) : steps.has(i) ? (
                <span className="kit-dot" />
              ) : null,
          };
        }}
        onCell={(v) => tap(real(v))}
      />
    </GameFrame>
  );
}
