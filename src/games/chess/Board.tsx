import { useState, type ReactElement } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { usePieceMove } from "../../platform/ui/usePieceMove";
import { isPromotion, KIND_NAMES, N, pointsOf, PROMOTE_KINDS, stepsFrom, type ChessAction, type ChessState, type Kind } from "./rules";
import "./style.css";
import { facingMe } from "../../platform/kit/grid";

/** コマの絵（オリジナル）。体は席の色、台は共通 */
const BASE = <rect x="9" y="30" width="22" height="5" rx="1.5" className="ch-body" />;
const ART: Record<Kind, ReactElement> = {
  P: (
    <>
      <path d="M13 30 Q14 22 20 19 Q26 22 27 30z" className="ch-body" />
      <circle cx="20" cy="14" r="5.5" className="ch-body" />
    </>
  ),
  R: <path d="M11 8 H15 V11 H18 V8 H22 V11 H25 V8 H29 V15 L26 17 V27 L29 30 H11 L14 27 V17 L11 15z" className="ch-body" />,
  N: (
    <>
      <path d="M12 30 C12 24 17 22 18 19 C14 20 11 19.5 9.5 16.5 L17 9 L18 4.5 L21.5 8.5 C28 10 31 17 29 30z" className="ch-body" />
      <circle cx="18" cy="12.5" r="1.4" className="ch-eye" />
    </>
  ),
  B: (
    <>
      <path d="M13 30 Q16 25 17 23 H23 Q24 25 27 30z" className="ch-body" />
      <path d="M20 7 C27 11 26.5 19 23.5 23 H16.5 C13.5 19 13 11 20 7z" className="ch-body" />
      <circle cx="20" cy="5.5" r="2.2" className="ch-body" />
      <path d="M22.5 11 L18.5 16.5" className="ch-line" />
    </>
  ),
  Q: (
    <>
      <path d="M9.5 12 L14 22 L15 9 L18 21 L20 7.5 L22 21 L25 9 L26 22 L30.5 12 L27 30 H13z" className="ch-body" />
      {[[9.5, 11], [15, 8], [20, 6.5], [25, 8], [30.5, 11]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2" className="ch-body" />
      ))}
    </>
  ),
  K: (
    <>
      <path d="M12 30 L10.5 18 Q20 11 29.5 18 L28 30z" className="ch-body" />
      <path d="M18.5 2.5 H21.5 V5.5 H24.5 V8.5 H21.5 V13 H18.5 V8.5 H15.5 V5.5 H18.5z" className="ch-body" />
    </>
  ),
};

function PieceArt({ seat, kind }: { seat: number; kind: Kind }) {
  return (
    <span className={`ch-piece seat-c${seat}`}>
      <svg viewBox="0 0 40 38" aria-hidden>
        {ART[kind]}
        {BASE}
      </svg>
    </span>
  );
}

export function Board(props: BoardProps<ChessState, ChessAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, s.winner !== null ? -1 : s.turn);
  const me = props.myPlayer ?? 0;
  const real = facingMe(me, N * N);
  // ポーンが一番奥に着く手：なるコマを、着くマスの列に縦にならべて選ぶ（そのほかのマスを押すとやめる）
  const [promo, setPromo] = useState<{ from: number; to: number; moves: number } | null>(null);
  const pending = promo && promo.moves === s.moves && myTurn ? promo : null;
  const { sel, targets: steps, canTap, tap } = usePieceMove({
    active: myTurn,
    resetKey: s.moves,
    targetsFrom: (i) => (s.board[i]?.seat === me ? stepsFrom(s, i) : []),
    onMove: (from, to) => (isPromotion(s.board, from, to) ? setPromo({ from, to, moves: s.moves }) : props.onAction({ type: "move", from, to })),
  });
  /** 見た目の位置 v に出す、なるコマの候補（なければ null） */
  const choiceAt = (v: number): Kind | null => {
    if (!pending) return null;
    const vt = Array.from({ length: N * N }, (_, k) => k).find((k) => real(k) === pending.to) as number;
    const row = Math.floor(v / N);
    return v % N === vt % N && row < PROMOTE_KINDS.length ? PROMOTE_KINDS[row] : null;
  };
  const checkedKing = s.check ? s.board.findIndex((p) => p?.seat === s.turn && p.kind === "K") : -1;
  const last = s.last;
  const msg = s.check
    ? s.turn === me
      ? "チェック！キングを守ろう"
      : "チェック！"
    : last?.took
      ? `${KIND_NAMES[last.took]}が取られた！`
      : "相手のキングを逃げられなくしたら勝ち";
  return (
    <GameFrame className="chess" {...frame} scores={[pointsOf(s, 0), pointsOf(s, 1)]} unit="点" hint={pending ? "なるコマを選んでね" : sel !== null ? "進むマスをタップ" : "動かすコマをタップ"}>
      <p className={"kit-msg" + (s.check ? " ch-check" : "")}>{msg}</p>
      <GridBoard
        cols={N}
        rows={N}
        fit="80cqh"
        className="ch-board"
        cell={(v) => {
          const i = real(v);
          const choice = choiceAt(v);
          if (pending)
            return {
              can: true,
              className: (choice ? "ch-promo" : "ch-dim") + ((Math.floor(i / N) + (i % N)) % 2 === 1 ? " ch-dark" : " ch-light"),
              label: choice ? `${KIND_NAMES[choice]}になる` : undefined,
              content: choice ? <PieceArt seat={me} kind={choice} /> : s.board[i] && <PieceArt seat={s.board[i]!.seat} kind={s.board[i]!.kind} />,
            };
          const p = s.board[i];
          const dark = (Math.floor(i / N) + (i % N)) % 2 === 1;
          return {
            can: canTap(i),
            className:
              (dark ? "ch-dark" : "ch-light") +
              (sel === i ? " is-selected" : "") +
              (i === checkedKing ? " ch-checked" : "") +
              (last && (last.to === i || last.from === i) ? " is-last" : ""),
            label: p ? KIND_NAMES[p.kind] : undefined,
            content: (
              <>
                {p && <PieceArt seat={p.seat} kind={p.kind} />}
                {steps.has(i) && <span className={p ? "ch-take" : "kit-dot"} />}
              </>
            ),
          };
        }}
        onCell={(v) => {
          if (pending) {
            const choice = choiceAt(v);
            setPromo(null);
            if (choice) props.onAction({ type: "move", from: pending.from, to: pending.to, promote: choice as (typeof PROMOTE_KINDS)[number] });
            return;
          }
          tap(real(v));
        }}
      />
    </GameFrame>
  );
}
