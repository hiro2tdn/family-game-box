import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { CardRow } from "../../platform/ui/PlayingCard";
import { captures, card, GOAL, rankOf, type SumAction, type SumState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SumState, SumAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.over ? -1 : state.turn);
  const mine = myPlayer !== null ? state.hands[myPlayer] : [];
  const handPick = useCardPicks({ among: mine, resetOn: [state.last], max: 1 });
  const hand = handPick.picked[0] ?? null;
  // 取る場のカード（出すカードを選び直したら、選び直す）
  const tablePick = useCardPicks({ among: state.table, resetOn: [state.last, hand] });
  const take = tablePick.picked;
  const total = take.reduce((a, id) => a + rankOf(id), 0);
  const options = hand !== null ? captures(state.table, rankOf(hand)) : [];
  const fits = options.some((o) => o.length === take.length && o.every((id) => take.includes(id)));
  const last = state.last;
  const ld = state.lastDeal;
  // 配り直した直後は、前の配りで増えた点
  const justDealt = ld !== null && state.piles.every((p) => p.length === 0) && state.table.length === 4 && mine.length === 3;
  const message = justDealt
    ? `前の配り：${ld.points.map((p, i) => `${playerLabels[i]} +${p}`).join("、")}`
    : last
      ? `${playerLabels[last.seat]}が ${rankOf(last.id)} を出して${last.took.length ? `${last.took.length + 1}枚取った${last.scopa ? "。スコパ！" : ""}` : "場に置いた"}`
      : `${GOAL}点先取`;
  return (
    <GameFrame
      className="sumcapture"
      {...frame}
      scores={state.score}
      unit="点"
      notes={state.piles.map((p, i) => `取った ${p.length}枚${state.scopas[i] ? `・スコパ ${state.scopas[i]}` : ""}`)}
      hint={hand === null ? "出すカードを選んでね" : options.length ? "取る場のカードを選んで「取る」" : "取れないので「場に置く」"}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      {/* 場：カードはいつも小さく、2段ぶんの高さを取っておく（カードが増えたり減ったりしても、場の大きさは変わらない） */}
      <div className="kit-table-area" style={{ minHeight: 170, justifyContent: "flex-start" }}>
        <p className="kit-sub">場{hand !== null ? `（選んだ合計 ${total} / ${rankOf(hand)}）` : `（山 ${state.pile.length}枚）`}</p>
        <CardRow small ids={state.table} cardOf={card} can={() => myTurn && hand !== null && options.length > 0} picked={take} onPick={tablePick.toggle} />
      </div>
      {myTurn && hand !== null && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary" disabled={!fits} onClick={() => onAction({ type: "play", id: hand, take })}>
            取る
          </button>
          <button type="button" className="kit-btn" disabled={options.length > 0} onClick={() => onAction({ type: "play", id: hand, take: [] })}>
            場に置く
          </button>
        </div>
      )}
      <p className="kit-sub">{myPlayer !== null ? playerLabels[myPlayer] : ""}の手札</p>
      <CardRow ids={mine} cardOf={card} can={() => myTurn} picked={handPick.picked} onPick={handPick.toggle} />
    </GameFrame>
  );
}
