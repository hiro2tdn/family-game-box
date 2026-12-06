import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { QuartoPiece } from "./Piece";
import { isOver, N, unused, type QuartoAction, type QuartoState } from "./rules";

export function Board(props: BoardProps<QuartoState, QuartoAction>) {
  const s = props.state;
  const { myTurn, frame } = turnFrame(props, isOver(s) ? -1 : s.turn);
  const placing = myTurn && s.phase === "place";
  const giving = myTurn && s.phase === "give";
  const left = unused(s);
  return (
    <GameFrame className="quarto" {...frame} hint={s.phase === "place" ? "コマを盤におこう" : "次の人に渡すコマを選ぼう"}>
      <div className="kit-row" style={{ alignItems: "center", minHeight: 48 }}>
        {s.piece >= 0 ? (
          <>
            <span className="kit-sub">置くコマ</span>
            <QuartoPiece id={s.piece} size={44} />
          </>
        ) : (
          <span className="kit-sub">{isOver(s) ? "" : giving ? "次の人に渡すコマを、下から選んでね" : "わたすこまをえらんでいます"}</span>
        )}
      </div>
      <GridBoard
        cols={N}
        rows={N}
        fit="44cqh"
        cell={(i) => ({
          can: placing && s.board[i] < 0,
          className: s.line?.includes(i) ? "is-ok" : "",
          content: s.board[i] >= 0 ? <QuartoPiece id={s.board[i]} size={44} /> : null,
          label: `マス ${i + 1}`,
        })}
        onCell={(at) => props.onAction({ type: "place", at })}
      />
      <div className="kit-panel" style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 2, width: "min(100cqw, 360px)" }}>
        {/* 16個の場所はいつも同じ：使ったコマの場所は空けておく（ほかのコマが動いたり、欄が小さくなったりしない） */}
        {Array.from({ length: 16 }, (_, pc) =>
          left.includes(pc) ? (
            <button key={pc} type="button" className="kit-btn" style={{ padding: 1, minWidth: 0 }} disabled={!giving} onClick={() => props.onAction({ type: "give", piece: pc })}>
              <QuartoPiece id={pc} size={32} />
            </button>
          ) : (
            <span key={pc} aria-hidden style={{ minHeight: 48 }} />
          ),
        )}
      </div>
    </GameFrame>
  );
}
