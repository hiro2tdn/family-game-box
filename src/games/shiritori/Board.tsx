import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { isOver, leftFor, OFFERS, offersOf, POOL, tailOf, TRAP_BONUS, TURNS_EACH, type ShiritoriAction, type ShiritoriState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ShiritoriState, ShiritoriAction>) {
  const over = isOver(s);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : s.turn);
  const offers = over ? [] : offersOf(s);
  /** そのことばを選んだら、次の人の候補がいくつ残るか */
  const nextLeft = (w: string) => leftFor({ used: [...s.used, POOL.indexOf(w)] }, tailOf(w)).length;
  const last = s.last;
  const round = Math.min(TURNS_EACH, Math.floor(s.turns / s.players) + 1);
  return (
    <GameFrame className="shiritori" {...frame} scores={s.scores} unit="点" hint={`「${tailOf(s.word)}」で始まることばを選んでね`}>
      <p className="kit-msg" aria-live="polite">
        {last
          ? `${playerLabels[last.seat]}「${last.word}」+${last.word.length}点` + (last.trap ? `。つながらない！ +${TRAP_BONUS}点` : "")
          : "しりとりスタート"}
      </p>
      <div className="sr-now">
        <span className="kit-sub">{last?.trap ? "新しいことばから" : "今のことば"}</span>
        <p className="sr-word">
          {s.word.slice(0, -1)}
          <strong>{s.word.slice(-1)}</strong>
        </p>
        <span className="kit-sub">
          {round}/{TURNS_EACH}回め
        </span>
      </div>
      <div className="sr-offers">
        {Array.from({ length: OFFERS }, (_, k) => {
          const w = offers[k];
          const n = w ? nextLeft(w) : 0;
          return (
            <button
              key={k}
              type="button"
              className={"sr-card" + (w ? "" : " is-gone") + (myTurn && w ? " can" : "")}
              disabled={!myTurn || !w}
              onClick={() => w && onAction({ type: "say", word: w })}
            >
              <span className="sr-text">{w ?? ""}</span>
              <span className={"sr-next" + (n === 0 ? " is-zero" : "")}>{w ? `次の候補 ${n}` : ""}</span>
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}
