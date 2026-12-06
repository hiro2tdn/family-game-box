import { cardOf } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { isOver, JOKER, RANKS, rankOf, targetOf, type OldMaidAction, type OldMaidState } from "./rules";

const face = (id: number) => cardOf(id, RANKS);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<OldMaidState, OldMaidAction>) {
  const { over, myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, isOver(state) ? -1 : state.turn);
  const from = myPlayer !== null ? targetOf(state, myPlayer) : -1;
  const mine = myPlayer !== null ? [...state.hands[myPlayer]].sort((a, b) => rankOf(a) - rankOf(b)) : [];
  const last = state.last;
  return (
    <GameFrame
      className="oldmaid"
      {...frame}
      notes={state.hands.map((h, i) => (h.length ? `手札 ${h.length}枚` : `${state.out.indexOf(i) + 1}番にあがり`))}
      hint={`${from >= 0 ? playerLabels[from] : ""}の手札から1枚えらんでね`}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}が ${playerLabels[last.from]}から引きました${last.pair ? "。そろった！" : ""}` : "同じ数がそろったら、捨てます"}
      </p>
      {from >= 0 && !over && (
        <div className="kit-table-area">
          <p className="kit-sub">{playerLabels[from]}の手札</p>
          {/* 1段に重ねて並べる：枚数が減っても、場の高さもカードの大きさも変わらない */}
          <div className="pcard-hand" style={{ display: "grid", gap: 0, gridTemplateColumns: state.hands[from].length > 1 ? `repeat(${state.hands[from].length - 1}, minmax(0, 58px)) 54px` : "54px", justifyContent: "center" }}>
            {state.hands[from].map((_c, i) => (
              <PlayingCard key={i} card={null} can={myTurn} onClick={() => onAction({ type: "draw", index: i })} label={`${i + 1}枚目を引く`} />
            ))}
          </div>
        </div>
      )}
      <p className="kit-sub">{myPlayer !== null ? playerLabels[myPlayer] : ""}の手札</p>
      <CardRow ids={mine} cardOf={face} isJoker={(id) => id === JOKER} />
    </GameFrame>
  );
}
