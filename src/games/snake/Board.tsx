import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { GridBoard } from "../../platform/ui/GridBoard";
import { alive, DIRS, G, isOver, MAX_STEPS, turnsOf, type SnakeAction, type SnakeState } from "./rules";
import "./style.css";

const ARROW = ["▲", "▶", "▼", "◀"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SnakeState, SnakeAction>) {
  const over = isOver(state);
  const live = alive(state);
  const actors = over ? [] : live.filter((p) => state.picks[p] === null);
  const mine = myPlayer !== null && live.includes(myPlayer) && !over;
  const canPick = !disabled && mine && state.picks[myPlayer!] === null;
  return (
    <GameFrame
      className="snake"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={state.outAt.map((o, p) => (o >= 0 ? "アウト" : !over && state.picks[p] !== null ? "選んだ" : undefined))}
      hint="進む向きを選んでね"
      canResign={!disabled && !over && mine}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {state.step} / {MAX_STEPS} 歩{myPlayer !== null && state.outAt[myPlayer] >= 0 ? `　${playerLabels[myPlayer]}はアウト。見ていてね` : ""}
      </p>
      <GridBoard
        cols={G.cols}
        rows={G.rows}
        fit="72cqh"
        className="sn-board"
        cell={(i) => {
          const p = state.cells[i];
          const head = state.heads.indexOf(i);
          return {
            seat: p,
            className: p >= 0 ? (head >= 0 ? "sn-head" : "sn-trail") + (head >= 0 && state.outAt[head] >= 0 ? " sn-out" : "") : "",
            content: head >= 0 ? <span className="sn-face">{ARROW[state.dirs[head]]}</span> : null,
          };
        }}
      />
      {mine && (
        <div className="sn-pad">
          {([0, 3, 1, 2] as const).map((d) => {
            const ok = turnsOf(state, myPlayer!).includes(d);
            const chosen = state.picks[myPlayer!] === d;
            return (
              <button
                key={d}
                type="button"
                className={`kit-btn sn-${DIRS[d].id}` + (chosen ? " is-selected" : "")}
                disabled={!canPick || !ok}
                onClick={() => onAction({ type: "turn", dir: d })}
                aria-label={DIRS[d].name}
              >
                {ARROW[d]}
              </button>
            );
          })}
        </div>
      )}
    </GameFrame>
  );
}
