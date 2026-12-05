import { SUITS } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { card, HAND, isOver, playable, TRUMP, type TricksAction, type TricksState } from "./rules";

const sortHand = (ids: number[]) => [...ids].sort((a, b) => card(a).suit - card(b).suit || card(a).rank - card(b).rank);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TricksState, TricksAction>) {
  const over = isOver(state);
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const can = new Set(myTurn && myPlayer !== null ? playable(state, myPlayer) : []);
  const shown = state.table.length ? state.table : (state.prev?.cards ?? []);
  const played = state.won.reduce((a, b) => a + b, 0);
  return (
    <GameFrame
      className="tricks"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={state.won}
      unit="回"
      hint={state.table.length ? "同じマークがあれば、それを出してね" : "好きなカードを出してね（最初）"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(played + 1, HAND)} / {HAND} 回め　切り札：<span style={{ color: SUITS[TRUMP].color }}>{SUITS[TRUMP].mark}{SUITS[TRUMP].name}</span>
      </p>
      <div className="kit-table-area">
        <p className="kit-sub">{state.table.length ? "この回に出たカード" : state.prev ? `前の回は ${playerLabels[state.prev.winner]} が取りました` : "最初の人がカードを出します"}</p>
        <div className="kit-row">
          {shown.map((x) => (
            <div key={x.id} className={`kit-played seat-c${x.seat}`}>
              <PlayingCard card={card(x.id)} />
              <span><span className="seat-dot" aria-hidden />{playerLabels[x.seat]}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="kit-sub">あなたの手札</p>
      <CardRow ids={myPlayer !== null ? sortHand(state.hands[myPlayer]) : []} cardOf={card} can={(id) => can.has(id)} onPick={(id) => can.has(id) && onAction({ type: "play", id })} />
    </GameFrame>
  );
}
