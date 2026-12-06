import type { BoardProps } from "../../platform/types";
import { turnFrame } from "../../platform/ui/GameFrame";
import { PlayerChips, PlayerInfo } from "../../platform/ui/PlayerPanel";
import { COLS, countsOf, dropRow, firstOk, getTurn, ROWS, type ConnectAction, type ConnectState } from "./engine";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ConnectState, ConnectAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, getTurn(state));
  const counts = countsOf(state);
  const win = new Set((state.end?.line ?? []).map(([r, c]) => `${r},${c}`));
  const last = state.last;

  return (
    <div className="connect">
      <PlayerChips
        {...frame}
      />
      <div className="board-area">
        <div className="cn-board" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {Array.from({ length: COLS }, (_, c) => {
            const can = myTurn && dropRow(state.cells, c) >= 0 && firstOk(state, c);
            return (
              <button
                key={c}
                className={"cn-col" + (can ? " can" : "")}
                disabled={!can}
                onClick={() => can && onAction({ type: "drop", col: c })}
                aria-label={`左から${c + 1}列目に落とす`}
              >
                {Array.from({ length: ROWS }, (_, r) => {
                  const p = state.cells[r][c];
                  const isLast = !!last && last.r === r && last.c === c;
                  return (
                    <span key={r} className="cn-cell">
                      {p >= 0 && (
                        <span
                          className={`cn-disc seat-c${p}` + (isLast ? " is-last" : "") + (win.has(`${r},${c}`) ? " is-win" : "")}
                          style={isLast ? ({ "--fall": `${-(r + 1) * 100}%` } as React.CSSProperties) : undefined}
                        />
                      )}
                    </span>
                  );
                })}
              </button>
            );
          })}
        </div>
      </div>
      <PlayerInfo
        {...frame}
        hint={!firstOk(state, (COLS - 1) / 2) ? "最初の1個は、真ん中以外の列に落としてね" : `落としたい列をタップ（${counts[myPlayer ?? 0]}個置きました）`}
      />
    </div>
  );
}
