import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { card, pointsOf, rankOf, type SumAction, type SumState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SumState, SumAction>) {
  const turn = state.over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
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
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={pointsOf(state)}
      unit="点"
      notes={state.sweeps.map((x) => (x ? `そうじ ${x}回` : undefined))}
      hint={hand === null ? "出すカードをえらんでね" : "取る場のカードをえらんで「取る」"}
      canResign={!disabled && !state.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg" aria-live="polite">
        {last ? `${playerLabels[last.seat]}が ${rankOf(last.id)} を出して${last.took.length ? `${last.took.length + 1}まい取った${last.sweep ? "。そうじ！" : ""}` : "場に置いた"}` : `山 ${state.pile.length}まい`}
      </p>
      <div className="kit-table-area">
        <p className="kit-sub">場{hand !== null ? `（えらんだ合計 ${total} / ${rankOf(hand)}）` : ""}</p>
        <CardRow ids={state.table} cardOf={card} can={() => myTurn && hand !== null} picked={take} onPick={(id) => setTake(take.includes(id) ? take.filter((x) => x !== id) : [...take, id])} />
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
      <p className="kit-sub">あなたの手札</p>
      <CardRow ids={myPlayer !== null ? state.hands[myPlayer] : []} cardOf={card} can={() => myTurn} picked={hand !== null ? [hand] : []} onPick={(id) => { setHand(id); setTake([]); }} />
    </GameFrame>
  );
}
