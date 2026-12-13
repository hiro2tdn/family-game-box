import type { BoardProps } from "../../platform/types";
import { Die } from "../../platform/ui/Die";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { LAPS, nameOf, TRIES, type ChinAction, type ChinState } from "./rules";
import "./style.css";

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<ChinState, ChinAction>) {
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, s.over ? -1 : s.turn);
  const last = s.last;
  // 回が終わった直後は、その回の役で見せる
  const justSettled = s.settled !== null && last?.final && s.hands.every((h) => h === null || s.over);
  const shownHands = justSettled && s.settled ? s.settled.hands : s.hands;
  const dealer = justSettled && s.settled ? s.settled.dealer : s.dealer;
  const message = !last
    ? `${playerLabels[s.dealer]}が親です。親から振ります`
    : last.final
      ? `${playerLabels[last.seat]}は「${nameOf(last.hand)}」`
      : `${playerLabels[last.seat]}は目なし。もう1回（${s.tries} / ${TRIES}）`;
  const settle =
    justSettled && s.settled
      ? s.settled.delta.map((d, i) => (d ? `${playerLabels[i]} ${sign(d)}` : "")).filter(Boolean).join("　") || "点は動きませんでした"
      : `${playerLabels[s.dealer]}が親（${Math.min(s.round + 1, s.players * LAPS)} / ${s.players * LAPS}回目）`;
  return (
    <GameFrame
      className="chinchiro"
      {...frame}
      scores={s.points}
      unit="点"
      notes={shownHands.map((h, i) => `${i === dealer ? "親" : "子"}・${h ? nameOf(h) : "まだ"}`)}
      hint={s.tries ? "もう1回振ってね" : "サイコロを振ってね"}
    >
      <p className="kit-msg" aria-live="polite">
        {message}
      </p>
      <p className="kit-sub">{settle}</p>
      <div className="cc-bowl" aria-label={last ? `サイコロ ${last.dice.join("・")}` : "サイコロ"}>
        {[0, 1, 2].map((k) => (
          <span key={k} className="cc-slot">
            {last ? <Die value={last.dice[k]} size={56} /> : null}
          </span>
        ))}
      </div>
      <div className="kit-row" style={{ visibility: myTurn ? "visible" : "hidden" }}>
        <button type="button" className="kit-btn is-primary" style={{ minWidth: 200 }} onClick={() => onAction({ type: "roll" })}>
          振る{s.tries ? `（${s.tries + 1}回目）` : ""}
        </button>
      </div>
    </GameFrame>
  );
}
