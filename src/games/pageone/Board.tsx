import { sortHand, SUITS } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { card, leadSuitOf, PENALTY, playable, type PageAction, type PageState } from "./rules";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PageState, PageAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, s.over ? -1 : s.turn);
  const hand = myPlayer !== null ? sortHand(s.hands[myPlayer], card) : [];
  const can = new Set(myTurn && myPlayer !== null ? playable(s, myPlayer) : []);
  const { picked, toggle } = useCardPicks({ among: hand, resetOn: [s.turn, s.hands], max: 1 });
  const id = picked[0];
  const ok = id !== undefined && can.has(id);
  const mustDraw = myTurn && can.size === 0;
  const shown = s.table.length ? s.table : (s.prev?.cards ?? []);
  const suit = leadSuitOf(s);
  const last = s.last;
  const message = !last
    ? "最初の親は好きなカードを出します"
    : last.kind === "draw"
      ? `${playerLabels[last.seat]}が山から1枚引きました`
      : last.kind === "penalty"
        ? `${playerLabels[last.seat]}は「ページワン！」を言わなかったので${PENALTY}枚引きました`
        : last.call && s.hands[last.seat].length === 1
          ? `${playerLabels[last.seat]}「ページワン！」`
          : `${playerLabels[last.seat]}が出しました`;
  return (
    <GameFrame
      className="pageone"
      {...frame}
      notes={s.hands.map((h) => `手札 ${h.length}枚`)}
      hint={suit < 0 ? "親です。好きなカードを出してね" : mustDraw ? "出せるカードがないので山から引いてね" : `${SUITS[suit].name}のカードを出してね`}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <div className="kit-table-area" style={{ minHeight: 146 }}>
        <p className="kit-sub">
          {s.table.length
            ? `親のマーク：${SUITS[suit].mark}　山 ${s.stock.length}枚`
            : s.prev
              ? `${playerLabels[s.prev.winner]}が一番強いので次の親`
              : `山 ${s.stock.length}枚`}
        </p>
        <div className="kit-row">
          {shown.map((x) => (
            <div key={x.id} className={`kit-played seat-c${x.seat}`}>
              <PlayingCard card={card(x.id)} />
              <span>
                <span className="seat-dot" aria-hidden />
                {playerLabels[x.seat]}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="kit-row" style={{ visibility: myTurn ? "visible" : "hidden" }}>
        {mustDraw ? (
          <button type="button" className="kit-btn is-primary" style={{ minWidth: 248 }} onClick={() => onAction({ type: "draw" })}>
            山から1枚引く
          </button>
        ) : (
          <>
            <button type="button" className="kit-btn is-primary" style={{ minWidth: 120 }} disabled={!ok} onClick={() => onAction({ type: "play", id })}>
              出す
            </button>
            <button type="button" className="kit-btn" style={{ minWidth: 120 }} disabled={!ok} onClick={() => onAction({ type: "play", id, call: true })}>
              ページワン！
            </button>
          </>
        )}
      </div>
      <CardRow ids={hand} cardOf={card} can={(x) => can.has(x)} picked={picked} onPick={(x) => can.has(x) && toggle(x)} most={12} />
    </GameFrame>
  );
}
