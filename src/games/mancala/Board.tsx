import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { PITS, storeOf, storesOf, type MancalaAction, type MancalaState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<MancalaState, MancalaAction>) {
  const turn = state.over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const last = state.last;
  return (
    <GameFrame
      className="mancala"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={storesOf(state)}
      unit="こ"
      hint="たねをまく穴をえらんでね"
      canResign={!disabled && !state.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}がまきました${last.captured ? `。${last.captured}こ取った！` : ""}${last.again ? "。倉に入ったのでもう1回！" : ""}` : "たねは 上の行 → 下の行 → また上 と進みます"}
      </p>
      <div className="mc-ring">
        {Array.from({ length: state.players }, (_, seat) => (
          <div key={seat} className={`mc-row seat-c${seat}` + (turn === seat ? " is-turn" : "")}>
            <span className="mc-name">{playerLabels[seat]}</span>
            {Array.from({ length: PITS }, (_, i) => {
              const cell = seat * (PITS + 1) + i;
              const n = state.cells[cell];
              const can = myTurn && seat === myPlayer && n > 0;
              return (
                <button
                  key={i}
                  type="button"
                  className={"mc-pit" + (can ? " can" : "") + (last?.end === cell ? " is-end" : "") + (last?.from === cell ? " is-from" : "")}
                  disabled={!can}
                  onClick={() => onAction({ type: "sow", pit: i })}
                  aria-label={`${playerLabels[seat]}の穴 ${n}こ`}
                >
                  <Seeds n={n} />
                  <span className="mc-n">{n}</span>
                </button>
              );
            })}
            <span className={"mc-store" + (last?.end === storeOf(seat) ? " is-end" : "")} aria-label={`${playerLabels[seat]}の倉 ${state.cells[storeOf(seat)]}こ`}>
              {state.cells[storeOf(seat)]}
            </span>
          </div>
        ))}
      </div>
    </GameFrame>
  );
}

/** たねの絵（多いときは数だけ） */
function Seeds({ n }: { n: number }) {
  const shown = Math.min(n, 9);
  return (
    <span className="mc-seeds" aria-hidden>
      {Array.from({ length: shown }, (_, k) => (
        <i key={k} />
      ))}
    </span>
  );
}
