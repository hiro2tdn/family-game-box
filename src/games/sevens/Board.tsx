import { SUITS } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { card, playableOf, RANKS, type SevensAction, type SevensState } from "./rules";
import "./style.css";

const sortHand = (ids: number[]) => [...ids].sort((a, b) => card(a).suit - card(b).suit || card(a).rank - card(b).rank);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SevensState, SevensAction>) {
  const over = state.winner >= 0;
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const options = myPlayer !== null ? playableOf(state, myPlayer) : [];
  const last = state.last;
  return (
    <GameFrame
      className="sevens"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      notes={state.hands.map((h, i) => `手札${h.length}・パス${state.passes[i]}`)}
      hint={options.length ? "光っているカードを出せます" : "出せるカードがないので、パス"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? (last.id === null ? `${playerLabels[last.seat]}はパス` : `${playerLabels[last.seat]}が ${SUITS[card(last.id).suit].name}の${card(last.id).rank} を出しました`) : "7のとなりから、ならべていこう"}
      </p>
      <div className="sv-rows">
        {state.rows.map(([lo, hi], suit) => (
          <div key={suit} className="sv-row" style={{ "--suit": SUITS[suit].color } as React.CSSProperties}>
            <span className="sv-mark">{SUITS[suit].mark}</span>
            {Array.from({ length: RANKS }, (_, k) => k + 1).map((r) => (
              <span key={r} className={"sv-cell" + (r >= lo && r <= hi ? " is-on" : "") + (last?.id === suit * RANKS + r - 1 ? " is-last" : "")}>
                {r >= lo && r <= hi ? r : ""}
              </span>
            ))}
          </div>
        ))}
      </div>
      {myTurn && (
        <button type="button" className="kit-btn" disabled={options.length > 0 && myPlayer !== null && state.passes[myPlayer] <= 0} onClick={() => onAction({ type: "pass" })}>
          パス{options.length && myPlayer !== null ? `（のこり${state.passes[myPlayer]}回）` : ""}
        </button>
      )}
      <CardRow
        ids={myPlayer !== null ? sortHand(state.hands[myPlayer]) : []}
        cardOf={card}
        can={(id) => myTurn && options.includes(id)}
        onPick={(id) => onAction({ type: "play", id })}
      />
    </GameFrame>
  );
}
