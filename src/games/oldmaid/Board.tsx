import { cardOf } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { isOver, JOKER, RANKS, rankOf, targetOf, type OldMaidAction, type OldMaidState } from "./rules";

const face = (id: number) => cardOf(id, RANKS);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<OldMaidState, OldMaidAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const from = myPlayer !== null ? targetOf(state, myPlayer) : -1;
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  const last = state.last;
  return (
    <GameFrame
      className="oldmaid"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      notes={state.hands.map((h, i) => (h.length ? `手札 ${h.length}まい` : `${state.out.indexOf(i) + 1}ばんにあがり`))}
      hint={`${from >= 0 ? playerLabels[from] : ""}の手札から1枚えらんでね`}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}が ${playerLabels[last.from]}からひきました${last.pair ? "。そろった！" : ""}` : "同じ数がそろったら、すてます"}
      </p>
      {from >= 0 && !over && (
        <div className="kit-table-area">
          <p className="kit-sub">{playerLabels[from]}の手札</p>
          <div className="pcard-hand is-tight">
            {state.hands[from].map((_c, i) => (
              <PlayingCard key={i} card={null} can={myTurn} onClick={() => onAction({ type: "draw", index: i })} label={`${i + 1}枚目をひく`} />
            ))}
          </div>
        </div>
      )}
      <p className="kit-sub">あなたの手札</p>
      <CardRow ids={mine} cardOf={face} isJoker={(id) => id === JOKER} />
    </GameFrame>
  );
}
