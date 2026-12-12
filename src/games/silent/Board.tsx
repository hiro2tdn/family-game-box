import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { MAX_HAND, ROUNDS, totalCards, type SilentAction, type SilentState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, disabled, playerLabels }: BoardProps<SilentState, SilentAction>) {
  const me = myPlayer ?? 0;
  const over = s.phase === "over";
  const hand = s.hands[me] ?? [];
  const actors = over ? [] : s.hands.flatMap((h, p) => (h.length ? [p] : []));
  // ラウンドの始めは共通の 3・2・1（ボタンは押さない。まだだれも出していないときだけ。途中から開いたときは数えない）
  const count = useCountdown(s.round, s.top === 0 && s.phase === "play");
  const counting = count > 0 && !over;
  const can = !disabled && !over && myPlayer !== null;
  const last = s.last;
  const msg = !last
    ? "話さずに、小さい数から順に出そう"
    : last.lost.length
      ? `ミス！ ${last.lost.map((l) => `${playerLabels[l.seat]}が ${l.cards.join("・")}`).join("、")} を持っていた`
      : `${playerLabels[last.seat]}が ${last.card} を出した`;
  const notes = s.hands.map((h) => (over ? undefined : `残り${h.length}枚`));
  return (
    <GameFrame
      className="silent"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={notes}
      hint="話さずに、間を合わせて出そう"
      countdown={{ count, note: `ラウンド${s.round + 1}：1人${hand.length}枚` }}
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
      </div>
      <p className="kit-sub">{playerLabels[me]}の手札</p>
      {/* 手札：いつも同じ高さ（カードがなくても段は残す） */}
      <div className="sl-hand">
        {Array.from({ length: MAX_HAND }, (_, k) => (
          <div key={k} className={"sl-card" + (hand[k] === undefined ? " is-gone" : "") + (k === 0 && !counting ? " is-next" : "")}>
            {hand[k] ?? ""}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="kit-btn is-primary is-big sl-go"
        disabled={!can || counting || hand.length === 0}
        onClick={() => onAction({ type: "play", card: hand[0] })}
      >
        {hand.length ? `${hand[0]} を出す` : "出しきった"}
      </button>
    </GameFrame>
  );
}
