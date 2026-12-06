import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { lineOf, movesOf, SIZES, top, type KabuseAction, type KabuseState } from "./rules";
import "./style.css";

type Sel = { kind: "hand"; size: number } | { kind: "cell"; at: number } | null;
const SIZE_NAMES = ["小", "中", "大"];

export function Board(props: BoardProps<KabuseState, KabuseAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const [sel, setSel] = useState<Sel>(null);
  useEffect(() => setSel(null), [s.moves]);
  const moves = myTurn ? movesOf(s, me) : [];
  const targets = new Set(
    moves
      .filter((m) => (sel?.kind === "hand" ? m.type === "put" && m.size === sel.size : sel?.kind === "cell" ? m.type === "move" && m.from === sel.at : false))
      .map((m) => m.to),
  );
  const win = s.winner !== null && s.winner >= 0 ? new Set(lineOf(s, s.winner) ?? []) : new Set<number>();
  const tap = (i: number) => {
    if (!myTurn) return;
    if (sel && targets.has(i)) {
      props.onAction(sel.kind === "hand" ? { type: "put", size: sel.size, to: i } : { type: "move", from: sel.at, to: i });
      return;
    }
    setSel(top(s, i)?.seat === me && moves.some((m) => m.type === "move" && m.from === i) ? { kind: "cell", at: i } : null);
  };
  const hand = (seat: number) => (
    // 番の側の手持ちの欄は席の色で濃く、待っている側は薄く（ここでも誰の番か分かる）
    <div className={`kb-hand seat-c${seat}` + (frame.turn < 0 || props.disabled ? "" : frame.turn === seat ? " is-turn" : " is-wait")}>
      {Array.from({ length: SIZES }, (_, size) => (
        <button
          key={size}
          type="button"
          className={"kb-handbtn" + (sel?.kind === "hand" && sel.size === size && seat === me ? " is-selected" : "")}
          disabled={!myTurn || seat !== me || s.hand[seat][size] <= 0}
          onClick={() => setSel({ kind: "hand", size })}
          aria-label={`${SIZE_NAMES[size]}のコマ 残り${s.hand[seat][size]}`}
        >
          <span className={`kb-piece kb-s${size} seat-c${seat}`} />
          <small>×{s.hand[seat][size]}</small>
        </button>
      ))}
    </div>
  );
  return (
    <GameFrame
      className="kabuse"
      {...frame}
      // ほかの人の札は出さない（相手の情報は盤の上の手持ちの欄。誰の番かは、自分の欄と手持ちの欄の色で分かる）
      hideChips
      hint={sel ? "置くマスをタップ" : "手持ちのこまか、動かすコマを選ぶ"}
    >
      {/* 手持ちのコマはそれぞれの側に出す（相手のは盤の上、自分のは盤の下） */}
      {hand(1 - me)}
      <div className="kb-board">
        {s.cells.map((stack, i) => {
          const t = stack[stack.length - 1];
          const can = myTurn && (targets.has(i) || (!sel && t?.seat === me) || (sel !== null && t?.seat === me));
          return (
            <button
              key={i}
              type="button"
              className={
                "kb-cell" +
                (targets.has(i) ? " can" : "") +
                (sel?.kind === "cell" && sel.at === i ? " is-selected" : "") +
                (s.last?.to === i ? " is-last" : "") +
                (win.has(i) ? " is-win" : "")
              }
              disabled={!can}
              onClick={() => tap(i)}
            >
              {t && <span className={`kb-piece kb-s${t.size} seat-c${t.seat}`} />}
              {stack.length > 1 && <small className="kb-depth">{stack.length}</small>}
            </button>
          );
        })}
      </div>
      {hand(me)}
    </GameFrame>
  );
}
