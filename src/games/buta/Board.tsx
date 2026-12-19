import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { sortHand } from "../../platform/kit/cards";
import { card, COUNT, isOver, ringLeft, type ButaAction, type ButaState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ButaState, ButaAction>) {
  const over = isOver(s);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : s.turn);
  const top = s.pile[s.pile.length - 1];
  const mine = myPlayer !== null ? sortHand(s.hands[myPlayer], card) : [];
  const last = s.last;
  const what = last ? `${card(last.id).rank}` : "";
  const message = !last
    ? "輪から1枚めくって、真ん中に出そう"
    : last.took > 0
      ? `${playerLabels[last.seat]}が${what}を出して、そろった！ ${last.took}枚引き取り`
      : `${playerLabels[last.seat]}が${last.from === "hand" ? "手札から" : "輪から"}${what}を出した`;
  return (
    <GameFrame
      className="buta"
      {...frame}
      scores={s.hands.map((h) => h.length)}
      unit="枚"
      hint={mine.length ? "輪のカードか、手札を1枚選んでね" : "輪のカードを1枚めくってね"}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <div className="bt-ring" role="group" aria-label={`輪のカード 残り${ringLeft(s)}枚`}>
        {s.ring.map((x, i) => {
          const angle = (i / COUNT) * 360;
          return (
            <button
              key={i}
              type="button"
              className={"bt-back" + (x === null ? " is-gone" : "") + (myTurn && x !== null ? " can" : "")}
              style={{ transform: `rotate(${angle}deg) translateY(calc(var(--ring) * -0.44)) rotate(${-angle}deg)` }}
              disabled={!myTurn || x === null}
              onClick={() => onAction({ type: "flip", at: i })}
              aria-label={`輪の${i + 1}枚目`}
            />
          );
        })}
        <div className="bt-pile">
          {top !== undefined ? <PlayingCard card={card(top)} small /> : <span className="bt-empty" />}
          <span className="kit-sub">山 {s.pile.length}枚</span>
        </div>
      </div>
      <p className="kit-sub">自分の手札 {mine.length}枚</p>
      <div className="bt-hand">
        <CardRow ids={mine} cardOf={card} small can={() => myTurn} onPick={(id) => onAction({ type: "play", id })} />
      </div>
    </GameFrame>
  );
}
