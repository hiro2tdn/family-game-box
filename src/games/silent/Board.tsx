import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { MAX_HAND, ROUNDS, totalCards, type SilentAction, type SilentState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, disabled, playerLabels }: BoardProps<SilentState, SilentAction>) {
  const me = myPlayer ?? 0;
  const over = s.phase === "over";
  const hand = s.hands[me] ?? [];
  const actors = over ? [] : s.phase === "ready" ? s.ready.flatMap((x, p) => (x ? [] : [p])) : s.hands.flatMap((h, p) => (h.length ? [p] : []));
  const can = !disabled && !over && myPlayer !== null;
  const last = s.last;
  const msg = !last
    ? "話さずに、小さい数から順に出そう"
    : last.lost.length
      ? `ミス！ ${last.lost.map((l) => `${playerLabels[l.seat]}が ${l.cards.join("・")}`).join("、")} を持っていた`
      : `${playerLabels[last.seat]}が ${last.card} を出した`;
  const notes = s.hands.map((h, p) => (over ? undefined : s.phase === "ready" ? (s.ready[p] ? "準備OK" : "待っている") : `残り${h.length}枚`));
  const ready = s.phase === "ready";
  const mineReady = ready && s.ready[me];
  return (
    <GameFrame
      className="silent"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={notes}
      hint={ready ? (mineReady ? "みんなを待っています" : "準備ができたら「準備OK」") : "話さずに、間を合わせて出そう"}
      canResign={false}
      onResign={() => undefined}
    >
      <p className="kit-sub">
        ラウンド {Math.min(s.round + 1, ROUNDS)} / {ROUNDS}　うまく {s.good}・ミス {s.miss}（全部で{totalCards(s.players)}枚）
      </p>
      <p className="kit-msg sl-msg" aria-live="polite">
        {msg}
      </p>
      <div className="sl-pile">
        <span className="kit-sub">場のカード</span>
        <div className={"sl-card is-big" + (s.top ? "" : " is-empty")}>{s.top || ""}</div>
        <span className="kit-sub">{ready ? `ラウンド${s.round + 1}：1人${hand.length}枚` : " "}</span>
      </div>
      <p className="kit-sub">{playerLabels[me]}の手札</p>
      {/* 手札：いつも同じ高さ（カードがなくても段は残す） */}
      <div className="sl-hand">
        {Array.from({ length: MAX_HAND }, (_, k) => (
          <div key={k} className={"sl-card" + (hand[k] === undefined ? " is-gone" : "") + (k === 0 && !ready ? " is-next" : "")}>
            {hand[k] ?? ""}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="kit-btn is-primary is-big sl-go"
        disabled={!can || (ready ? mineReady : hand.length === 0)}
        onClick={() => onAction(ready ? { type: "ready" } : { type: "play", card: hand[0] })}
      >
        {ready ? (mineReady ? "待っています" : "準備OK") : hand.length ? `${hand[0]} を出す` : "出しきった"}
      </button>
    </GameFrame>
  );
}
