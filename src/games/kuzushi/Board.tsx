import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { colScore, COLS, DEPTH, dieOf, isOver, scoreOf, type KuzushiAction, type KuzushiState } from "./rules";
import "./style.css";

/** 1人分の盤（縦3列）。big なら自分の盤（列を押せる） */
function Mat({ board, seat, size, last, onCol, can }: { board: number[][]; seat: number; size: number; last?: number; onCol?: (c: number) => void; can?: (c: number) => boolean }) {
  return (
    <div className={`kz-mat seat-c${seat}`}>
      {Array.from({ length: COLS }, (_, c) => {
        const col = board[c];
        const body = (
          <>
            {Array.from({ length: DEPTH }, (_, k) => (
              <span key={k} className="kz-slot" style={{ width: size, height: size }}>
                {col[k] ? <Die value={col[k]} size={size} /> : null}
              </span>
            ))}
            <span className="kz-col-score">{colScore(col)}</span>
          </>
        );
        const cls = "kz-col" + (last === c ? " is-last" : "");
        return onCol ? (
          <button key={c} type="button" className={cls + (can?.(c) ? " can" : "")} disabled={!can?.(c)} onClick={() => onCol(c)} aria-label={`${c + 1}列め`}>
            {body}
          </button>
        ) : (
          <div key={c} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<KuzushiState, KuzushiAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(s) ? -1 : s.turn);
  const others = Array.from({ length: s.players }, (_, i) => (myPlayer ?? -1) + 1 + i)
    .map((i) => ((i % s.players) + s.players) % s.players)
    .filter((i) => i !== myPlayer);
  const last = s.last;
  return (
    <GameFrame className="kuzushi" {...frame} scores={s.boards.map(scoreOf)} unit="点" hint="サイコロを置く列を選んでね">
      <div className="kz-others">
        {others.map((p, k) => (
          <div key={p} className="kz-other">
            <Mat board={s.boards[p]} seat={p} size={18} last={last?.seat === p ? last.col : undefined} />
            <span className="kz-tag">{k === 0 && myPlayer !== null ? "くずせる" : ""}</span>
          </div>
        ))}
      </div>
      <p className="kit-msg" aria-live="polite">
        {last
          ? `${playerLabels[last.seat]}が ${last.value} を置いた` + (last.broken.length ? `。${playerLabels[last.broken[0]]}の ${last.value} がくずれた！` : "")
          : "次の人の、同じ列の同じ目をくずせるよ"}
      </p>
      <div className="kz-die">
        {!isOver(s) && <Die value={dieOf(s)} size={52} label={`${playerLabels[s.turn]}のサイコロ ${dieOf(s)}`} />}
        <span className="kit-sub">{isOver(s) ? "" : `${playerLabels[s.turn]}のサイコロ`}</span>
      </div>
      {myPlayer !== null && (
        <Mat
          board={s.boards[myPlayer]}
          seat={myPlayer}
          size={46}
          last={last?.seat === myPlayer ? last.col : undefined}
          can={(c) => myTurn && s.boards[myPlayer][c].length < DEPTH}
          onCol={(col) => onAction({ type: "put", col })}
        />
      )}
    </GameFrame>
  );
}
