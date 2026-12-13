import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import "./style.css";
import { activeOf, card, fromOf, isJoker, rankOf, type BabaAction, type BabaState } from "./rules";

/** 手札の並び：数の順（ジョーカーは最後） */
const byRank = (hand: readonly number[]) => [...hand].sort((a, b) => (rankOf(a) || 99) - (rankOf(b) || 99) || a - b);

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<BabaState, BabaAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, s.over ? -1 : s.turn);
  const from = s.over ? -1 : fromOf(s, s.turn);
  const theirs = from >= 0 ? s.hands[from] : [];
  const last = s.last;
  const mine = myPlayer !== null ? byRank(s.hands[myPlayer]) : [];
  const message = !last
    ? "そろった2枚は捨てました。前の人から1枚引きます"
    : last.seat === myPlayer
      ? `${playerLabels[last.from]}から ${isJoker(last.id) ? "ジョーカー" : `${card(last.id).rank}`} を引きました${last.pair !== null ? "。そろったので捨てました" : ""}`
      : last.from === myPlayer
        ? `${playerLabels[last.seat]}に ${isJoker(last.id) ? "ジョーカー" : `${card(last.id).rank}`} を引かれました`
        : `${playerLabels[last.seat]}が${playerLabels[last.from]}から引きました${last.pair !== null ? "。そろって捨てました" : ""}`;
  return (
    <GameFrame
      className="babanuki"
      {...frame}
      notes={s.hands.map((h, i) => (s.done.includes(i) ? `上がり（${s.done.indexOf(i) + 1}位）` : `手札 ${h.length}枚`))}
      hint={`${from >= 0 ? playerLabels[from] : ""}のカードを1枚選んで引いてね`}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <div className="kit-table-area" style={{ minHeight: 150 }}>
        <p className="kit-sub">{from >= 0 ? `${playerLabels[s.turn]}が${playerLabels[from]}の手札から引きます` : `残り ${activeOf(s).length}人`}</p>
        <div className="baba-backs">
          {theirs.map((_, at) => (
            <PlayingCard key={at} card={null} small can={myTurn} onClick={myTurn ? () => onAction({ type: "draw", at }) : undefined} label={`${at + 1}枚目`} />
          ))}
        </div>
      </div>
      <CardRow ids={mine} cardOf={card} isJoker={isJoker} most={14} />
    </GameFrame>
  );
}
