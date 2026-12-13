import { sortHand } from "../../platform/kit/cards";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { actorsOf, card, HANDS, PASS, passWord, playable, type TricksAction, type TricksState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TricksState, TricksAction>) {
  const actors = actorsOf(state);
  const canAct = !disabled && myPlayer !== null && actors.includes(myPlayer);
  const hand = myPlayer !== null ? sortHand(state.hands[myPlayer], card) : [];
  const can = new Set(canAct && !state.passing && myPlayer !== null ? playable(state, myPlayer) : []);
  const { picked, toggle } = useCardPicks({ among: hand, resetOn: [state.hand, state.passing], max: PASS });
  const shown = state.table.length ? state.table : (state.prev?.cards ?? []);
  const lh = state.lastHand;
  const sub = state.passing
    ? `${PASS}枚を${passWord(state.players, state.hand)}渡します`
    : state.table.length
      ? "この回に出たカード"
      : state.prev
        ? `前の回は ${playerLabels[state.prev.winner]} が取りました`
        : lh && lh.moon >= 0
          ? `ムーン！ ${playerLabels[lh.moon]}がハートを全部取りました`
          : "★の2を持つ人から始めます";
  return (
    <GameFrame
      className="tricks"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={state.over || state.passing ? -1 : state.turn}
      actors={state.passing ? actors : undefined}
      scores={state.score.map((x, i) => x + state.taken[i])}
      unit="点"
      notes={state.passing ? state.picks.map((p) => (p ? "渡すカードを選んだ" : "選んでいる")) : undefined}
      hint={state.passing ? `渡すカードを${PASS}枚選んでね` : state.table.length ? "同じマークがあれば、それを出してね" : "カードを出してね（最初）"}
      canResign={!disabled && !state.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(state.hand + 1, HANDS)} / {HANDS} 回目の配り　{state.hearts ? "ハートが出ました" : "ハートはまだ出ていません"}
      </p>
      <div className="kit-table-area" style={{ minHeight: 146 }}>
        <p className="kit-sub">{sub}</p>
        <div className="kit-row">
          {!state.passing &&
            shown.map((x) => (
              <div key={x.id} className={`kit-played seat-c${x.seat}`}>
                <PlayingCard card={card(x.id)} />
                <span><span className="seat-dot" aria-hidden />{playerLabels[x.seat]}</span>
              </div>
            ))}
        </div>
      </div>
      <div className="kit-row" style={{ visibility: state.passing && canAct ? "visible" : "hidden" }}>
        <button type="button" className="kit-btn is-primary" style={{ minWidth: 200 }} disabled={picked.length !== PASS} onClick={() => onAction({ type: "pass", ids: picked })}>
          {picked.length}枚選んだ　渡す
        </button>
      </div>
      <CardRow
        ids={hand}
        cardOf={card}
        can={(id) => (state.passing ? canAct : can.has(id))}
        picked={state.passing ? picked : undefined}
        onPick={(id) => (state.passing ? canAct && toggle(id) : can.has(id) && onAction({ type: "play", id }))}
      />
    </GameFrame>
  );
}
