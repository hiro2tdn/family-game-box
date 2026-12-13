import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { PlayingCard } from "../../platform/ui/PlayingCard";
import { actorsOf, card, HANDS, isBlackjack, POINTS, totalOf, type JackAction, type JackState, type Outcome } from "./rules";
import "./style.css";

const WORD: Record<Outcome, string> = { blackjack: "ブラックジャック！", win: "勝ち", push: "引き分け", lose: "負け" };
const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** カードの列（いつも同じ大きさ。多いときは重ねる） */
function Cards({ ids, hide }: { ids: readonly number[]; hide?: boolean }) {
  return (
    <div className={"bj-cards" + (ids.length > 6 ? " is-many" : "")}>
      {ids.map((id, i) => (
        <PlayingCard key={i} card={hide && i > 0 ? null : card(id)} small />
      ))}
    </div>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<JackState, JackAction>) {
  const actors = actorsOf(s);
  const canAct = !disabled && myPlayer !== null && actors.includes(myPlayer);
  const me = myPlayer ?? 0;
  const mine = s.hands[me];
  const outcome = s.outcomes[me];
  const status = (i: number) => {
    const o = s.outcomes[i];
    if (o) return `${WORD[o]} ${sign(POINTS[o])}`;
    const t = totalOf(s.hands[i]);
    return t > 21 ? `${t}　こえた` : s.stood[i] ? `${t}　止めた` : `${t}　考え中`;
  };
  return (
    <GameFrame
      className="blackjack"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      scores={s.points}
      unit="点"
      notes={s.hands.map((_, i) => status(i))}
      hint={s.shown ? "「次へ」を押してね" : "引くか止めるか選んでね"}
      canResign={!disabled && !s.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.hand + 1, HANDS)} / {HANDS} 回目
      </p>
      <div className="kit-table-area bj-dealer">
        <p className="kit-sub">ディーラー　{s.shown ? `${totalOf(s.dealer) > 21 ? `${totalOf(s.dealer)}　こえた` : totalOf(s.dealer)}${isBlackjack(s.dealer) ? "（ブラックジャック）" : ""}` : "1枚は伏せてあります"}</p>
        <Cards ids={s.dealer} hide={!s.shown} />
      </div>
      <p className="kit-msg" aria-live="polite">
        {outcome ? `${WORD[outcome]}（${sign(POINTS[outcome])}点）` : totalOf(mine) > 21 ? "21をこえました" : `自分の合計 ${totalOf(mine)}`}
      </p>
      <Cards ids={mine} />
      <div className="kit-row" style={{ visibility: canAct ? "visible" : "hidden" }}>
        {s.shown ? (
          <button type="button" className="kit-btn is-primary" style={{ minWidth: 248 }} onClick={() => onAction({ type: "next" })}>
            {s.hand + 1 >= HANDS ? "結果を見る" : "次へ"}
          </button>
        ) : (
          <>
            <button type="button" className="kit-btn is-primary" style={{ minWidth: 120 }} onClick={() => onAction({ type: "hit" })}>
              引く
            </button>
            <button type="button" className="kit-btn" style={{ minWidth: 120 }} onClick={() => onAction({ type: "stand" })}>
              止める
            </button>
          </>
        )}
      </div>
    </GameFrame>
  );
}
