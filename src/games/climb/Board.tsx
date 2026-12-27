import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { canPlay, card, isJoker, powerOf, rankOf, ROUNDS, titlesOf, type ClimbAction, type ClimbState } from "./rules";
import "./style.css";

/** 手札の並び：弱い順（ジョーカーは最後） */
const byPower = (hand: readonly number[]) => [...hand].sort((a, b) => powerOf(rankOf(a)) - powerOf(rankOf(b)) || a - b);

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ClimbState, ClimbAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.over ? -1 : state.turn);
  const hand = myPlayer !== null ? byPower(state.hands[myPlayer]) : [];
  // 同じ数のカード（とジョーカー）だけいっしょに選べる（ほかの数をタップすると選び直す）
  const { picked: sel, toggle } = useCardPicks({
    among: hand,
    resetOn: [state.last, state.round],
    fits: (picked, id) => isJoker(id) || picked.every((x) => isJoker(x) || rankOf(x) === rankOf(id)),
  });
  const ok = myPlayer !== null && myTurn && canPlay(state, myPlayer, sel);
  const titles = titlesOf(state.players);
  const last = state.last;
  const mySwap = myPlayer !== null ? state.swaps.find((w) => w.to === myPlayer) : undefined;
  const message = state.swaps.length
    ? mySwap
      ? `交換でもらったカード：${mySwap.ids.map((id) => (isJoker(id) ? "ジョーカー" : rankOf(id))).join("・")}`
      : "大富豪と大貧民がカードを交換しました"
    : last
      ? last.ids
        ? `${playerLabels[last.seat]}が出しました${last.revolution ? "。革命！" : ""}${last.cleared === "eight" ? "。8切り！" : ""}`
        : last.cleared
          ? `${playerLabels[last.seat]}はパス。場が流れました`
          : `${playerLabels[last.seat]}はパス`
      : "★の3を持つ人から始めます";
  const placeOf = (seat: number) => state.finished.indexOf(seat);
  return (
    <GameFrame
      className="climb"
      {...frame}
      scores={state.points}
      unit="点"
      notes={state.hands.map((h, i) => (placeOf(i) >= 0 ? titles[placeOf(i)] : `手札 ${h.length}枚`))}
      hint={state.top ? `${state.top.ids.length}枚で、もっと強い数を出すかパス` : "同じ数のカードを好きなだけ出せます"}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <p className="kit-sub">
        {Math.min(state.round + 1, ROUNDS)}回目 / {ROUNDS}回{state.revolution ? "　革命中（弱い数ほど強い）" : ""}
      </p>
      <div className="kit-table-area cb-table">
        {state.top ? (
          <>
            <p className="kit-sub">{playerLabels[state.top.seat]}が出したカード</p>
            <div className="kit-row">
              {state.top.ids.map((id) => (
                <PlayingCard key={id} card={isJoker(id) ? null : card(id)} joker={isJoker(id)} />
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
      <CardRow ids={hand} cardOf={card} isJoker={isJoker} can={() => myTurn} picked={sel} onPick={toggle} />
    </GameFrame>
  );
}
