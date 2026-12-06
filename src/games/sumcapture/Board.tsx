import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { card, pointsOf, rankOf, type SumAction, type SumState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SumState, SumAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, state.over ? -1 : state.turn);
  const [hand, setHand] = useState<number | null>(null);
  const [take, setTake] = useState<number[]>([]);
  useEffect(() => {
    setHand(null);
    setTake([]);
  }, [state.last]);
  const total = take.reduce((a, id) => a + rankOf(id), 0);
  const last = state.last;
  return (
    <GameFrame
      className="sumcapture"
      {...frame}
      scores={pointsOf(state)}
      unit="点"
      notes={state.sweeps.map((x) => (x ? `そうじ ${x}回` : undefined))}
      hint={hand === null ? "出すカードを選んでね" : "取る場のカードを選んで「取る」"}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}が ${rankOf(last.id)} を出して${last.took.length ? `${last.took.length + 1}枚取った${last.sweep ? "。そうじ！" : ""}` : "場に置いた"}` : `山 ${state.pile.length}枚`}
      </p>
      {/* 場：カードはいつも小さく、2段ぶんの高さを取っておく（カードが増えたり減ったりしても、場の大きさは変わらない） */}
      <div className="kit-table-area" style={{ minHeight: 170, justifyContent: "flex-start" }}>
        <p className="kit-sub">場{hand !== null ? `（選んだ合計 ${total} / ${rankOf(hand)}）` : ""}</p>
        <CardRow small ids={state.table} cardOf={card} can={() => myTurn && hand !== null} picked={take} onPick={(id) => setTake(take.includes(id) ? take.filter((x) => x !== id) : [...take, id])} />
      </div>
      {myTurn && hand !== null && (
        <div className="kit-row">
          <button type="button" className="kit-btn is-primary" disabled={!take.length || total !== rankOf(hand)} onClick={() => onAction({ type: "play", id: hand, take })}>
            取る
          </button>
          <button type="button" className="kit-btn" onClick={() => onAction({ type: "play", id: hand, take: [] })}>
            場に置く
          </button>
        </div>
      )}
      <p className="kit-sub">{myPlayer !== null ? playerLabels[myPlayer] : ""}の手札</p>
      <CardRow ids={myPlayer !== null ? state.hands[myPlayer] : []} cardOf={card} can={() => myTurn} picked={hand !== null ? [hand] : []} onPick={(id) => { setHand(id); setTake([]); }} />
    </GameFrame>
  );
}
