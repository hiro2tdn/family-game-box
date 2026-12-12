import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { canPlay, card, rankOf, type ClimbAction, type ClimbState } from "./rules";
import { sortHand } from "../../platform/kit/cards";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ClimbState, ClimbAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.winner >= 0 ? -1 : state.turn);
  const hand = myPlayer !== null ? sortHand(state.hands[myPlayer], card, "rank") : [];
  // 同じ数のカードだけいっしょに選べる（ほかの数をタップすると選び直す）
  const { picked: sel, toggle } = useCardPicks({ among: hand, resetOn: [state.last], fits: (picked, id) => !picked.length || rankOf(picked[0]) === rankOf(id) });
  const ok = myPlayer !== null && myTurn && canPlay(state, myPlayer, sel);
  const last = state.last;
  return (
    <GameFrame
      className="climb"
      {...frame}
      notes={state.hands.map((h) => `手札 ${h.length}枚`)}
      hint={state.top ? `${state.top.ids.length}枚で、${rankOf(state.top.ids[0]) + 1}以上を出すかパス` : "同じ数のカードを好きなだけ出せます"}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? (last.ids ? `${playerLabels[last.seat]}が出しました` : last.cleared ? `${playerLabels[last.seat]}はパス。場が流れました` : `${playerLabels[last.seat]}はパス`) : "数が大きいほど強いよ"}
      </p>
      <div className="kit-table-area" style={{ minHeight: 124 }}>
        {state.top ? (
          <>
            <p className="kit-sub">{playerLabels[state.top.seat]}が出したカード</p>
            <div className="kit-row">
              {state.top.ids.map((id) => (
                <PlayingCard key={id} card={card(id)} />
              ))}
            </div>
          </>
        ) : (
          <p className="kit-sub">場はからっぽ（好きに出せます）</p>
        )}
      </div>
      {myTurn && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary" style={{ minWidth: 124 }} disabled={!ok} onClick={() => onAction({ type: "play", ids: sel })}>
            出す{sel.length ? `（${sel.length}枚）` : ""}
          </button>
          <button type="button" className="kit-btn" disabled={!state.top} onClick={() => onAction({ type: "pass" })}>
            パス
          </button>
        </div>
      )}
      <CardRow ids={hand} cardOf={card} can={() => myTurn} picked={sel} onPick={toggle} />
    </GameFrame>
  );
}
