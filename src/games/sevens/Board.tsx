import { SUITS, sortHand } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { card, idOf, isActive, playableOf, RANKS, type SevensAction, type SevensState } from "./rules";
import "./style.css";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SevensState, SevensAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.over ? -1 : state.turn);
  const options = myPlayer !== null ? playableOf(state, myPlayer) : [];
  const last = state.last;
  return (
    <GameFrame
      className="sevens"
      {...frame}
      notes={state.hands.map((h, i) => (state.done.includes(i) ? "上がり" : state.out.includes(i) ? "失格" : `手札${h.length}・パス${state.passes[i]}`))}
      hint={options.length ? "光っているカードを出せます" : myPlayer !== null && state.passes[myPlayer] > 0 ? "出せるカードがないので、パス" : "出せるカードもパスもないので、失格"}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? (last.id === null ? (last.out ? `${playerLabels[last.seat]}は失格。手札を並べました` : `${playerLabels[last.seat]}はパス`) : `${playerLabels[last.seat]}が ${SUITS[card(last.id).suit].name}の${card(last.id).rank} を出しました`) : "7の隣から、並べていこう"}
      </p>
      <div className="sv-rows">
        {[0, 1, 2, 3].map((suit) => (
          <div key={suit} className="sv-row" style={{ "--suit": SUITS[suit].color } as React.CSSProperties}>
            <span className="sv-mark">{SUITS[suit].mark}</span>
            {Array.from({ length: RANKS }, (_, k) => k + 1).map((r) => (
              <span key={r} className={"sv-cell" + (state.table[idOf(suit, r)] ? " is-on" : "") + (last?.id === idOf(suit, r) ? " is-last" : "")}>
                {state.table[idOf(suit, r)] ? r : ""}
              </span>
            ))}
          </div>
        ))}
      </div>
      {myPlayer !== null && (
        // 自分の番でない間も場所は取っておく（盤が動かないように）
        <button type="button" className="kit-btn sv-pass" style={{ visibility: myTurn && isActive(state, myPlayer) ? "visible" : "hidden" }} disabled={options.length > 0 && state.passes[myPlayer] <= 0} onClick={() => onAction({ type: "pass" })}>
          {state.passes[myPlayer] > 0 ? `パス（残り${state.passes[myPlayer]}回）` : options.length ? "パスはもうできません" : "失格（手札を並べる）"}
        </button>
      )}
      <CardRow
        ids={myPlayer !== null ? sortHand(state.hands[myPlayer], card) : []}
        cardOf={card}
        oneRow
        can={(id) => myTurn && options.includes(id)}
        onPick={(id) => onAction({ type: "play", id })}
      />
    </GameFrame>
  );
}
