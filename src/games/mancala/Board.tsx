import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { PITS, pitOf, storeOf, storesOf, type MancalaAction, type MancalaState } from "./rules";
import "./style.css";

/** 下の行が自分の穴（左→右）、右はしが自分の倉。上の行が相手の穴（右→左）、左はしが相手の倉 */
export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<MancalaState, MancalaAction>) {
  const turn = state.over ? -1 : state.turn;
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, turn);
  const me = myPlayer === 1 ? 1 : 0;
  const them = 1 - me;
  const last = state.last;
  const pit = (seat: number, i: number, col: number, row: number) => {
    const cell = pitOf(seat, i);
    const n = state.cells[cell];
    const can = myTurn && seat === me && n > 0;
    return (
      <button
        key={cell}
        type="button"
        className={"mc-pit" + (can ? " can" : "") + (last?.end === cell ? " is-end" : "") + (last?.from === cell ? " is-from" : "")}
        style={{ gridColumn: col, gridRow: row }}
        disabled={!can}
        onClick={() => onAction({ type: "sow", pit: i })}
        aria-label={`${playerLabels[seat]}の穴 ${n}個`}
      >
        <Seeds n={n} />
        <span className="mc-n">{n}</span>
      </button>
    );
  };
  const store = (seat: number, col: number) => (
    <span
      className={`mc-store seat-c${seat}` + (last?.end === storeOf(seat) ? " is-end" : "")}
      style={{ gridColumn: col }}
      aria-label={`${playerLabels[seat]}の倉 ${state.cells[storeOf(seat)]}個`}
    >
      {state.cells[storeOf(seat)]}
    </span>
  );
  return (
    <GameFrame className="mancala" {...frame} scores={storesOf(state)} unit="個" hint="たねをまく自分の穴を選んでね">
      <p className="kit-msg" aria-live="polite">
        {last
          ? `${playerLabels[last.seat]}がまきました${last.captured ? `。${last.captured}個取った！` : ""}${last.again ? "。倉に入ったのでもう1回！" : ""}`
          : "たねは 下の行を右へ → 倉 → 上の行を左へ と進みます"}
      </p>
      <span className={`mc-name seat-c${them}` + (turn === them ? " is-turn" : "")}>{playerLabels[them]}</span>
      <div className="mc-board">
        {store(them, 1)}
        {Array.from({ length: PITS }, (_, i) => pit(them, i, PITS + 1 - i, 1))}
        {Array.from({ length: PITS }, (_, i) => pit(me, i, i + 2, 2))}
        {store(me, PITS + 2)}
      </div>
      <span className={`mc-name seat-c${me}` + (turn === me ? " is-turn" : "")}>{playerLabels[me]}</span>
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
