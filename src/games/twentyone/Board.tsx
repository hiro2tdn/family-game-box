import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow } from "../../platform/ui/PlayingCard";
import { card, ROUNDS, totalOf, type TwentyOneAction, type TwentyOneState } from "./rules";

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<TwentyOneState, TwentyOneAction>) {
  const over = state.round >= ROUNDS;
  const turn = over ? -1 : state.turn;
  const myTurn = !disabled && myPlayer !== null && turn === myPlayer;
  const mine = myPlayer !== null ? state.hands[myPlayer] : [];
  const t = totalOf(mine);
  return (
    <GameFrame
      className="twentyone"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={turn}
      scores={state.scores}
      unit="点"
      notes={state.hands.map((h, i) => (state.done[i] ? (totalOf(h) > 21 ? "アウト" : "とめた") : `${h.length}まい`))}
      hint={`今の合計は ${t}`}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(state.round + 1, ROUNDS)} / {ROUNDS} 回め
      </p>
      {state.prev && (
        <div className="kit-table-area">
          <p className="kit-sub">前の回：{state.prev.winners.length ? state.prev.winners.map((w) => playerLabels[w]).join("・") + " に1点" : "みんなアウト"}</p>
          <p className="kit-lead" style={{ fontSize: "0.8rem" }}>
            {state.prev.hands.map((h, i) => `${playerLabels[i]} ${totalOf(h)}`).join("　")}
          </p>
        </div>
      )}
      {!over && (
        <>
          <p className="kit-big" style={{ color: t > 21 ? "var(--alert)" : undefined }}>
            {t}
            <small style={{ fontSize: "1rem" }}>{t > 21 ? " アウト" : t === 21 ? " ぴったり！" : ""}</small>
          </p>
          <CardRow ids={mine} cardOf={card} />
          {myTurn && (
            <div className="kit-row">
              <button type="button" className="kit-btn is-primary is-big" onClick={() => onAction({ type: "hit" })}>
                ひく
              </button>
              <button type="button" className="kit-btn is-big" onClick={() => onAction({ type: "stand" })}>
                とめる
              </button>
            </div>
          )}
        </>
      )}
    </GameFrame>
  );
}
