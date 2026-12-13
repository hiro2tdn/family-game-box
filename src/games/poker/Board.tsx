import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { CardRow, PlayingCard } from "../../platform/ui/PlayingCard";
import { useCardPicks } from "../../platform/ui/useCardPicks";
import { actorsOf, BET, canBet, canRaise, card, HAND_NAMES, HANDS, scoreOf, toCall, type PokerAction, type PokerState } from "./rules";
import "./style.css";

const WHAT = { check: "チェック", bet: "ベット", call: "コール", raise: "レイズ", fold: "降りた", swap: "交換" } as const;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<PokerState, PokerAction>) {
  const actors = actorsOf(s);
  const me = myPlayer ?? 0;
  const canAct = !disabled && myPlayer !== null && actors.includes(me);
  const mine = s.hands[me] ?? [];
  const { picked, toggle } = useCardPicks({ among: mine, resetOn: [s.hand, s.phase] });
  const showing = s.phase === "show";
  const owe = toCall(s, me);
  const betting = s.phase === "bet1" || s.phase === "bet2";
  const myScore = mine.length === 5 ? HAND_NAMES[scoreOf(mine)[0]] : "";

  const status = (i: number) => {
    if (!s.inHand[i]) return s.chips[i] > 0 ? "" : "チップなし";
    if (showing) return s.winners.includes(i) ? "勝ち！" : s.folded[i] ? "降りた" : HAND_NAMES[scoreOf(s.hands[i])[0]];
    if (s.folded[i]) return "降りた";
    if (s.phase === "swap") return s.swapped[i] === null ? "交換中" : `${s.swapped[i]}枚交換`;
    return s.bets[i] ? `賭け${s.bets[i]}` : "";
  };
  const msg = s.over
    ? "おしまい！"
    : showing
      ? `${s.winners.map((w) => playerLabels[w]).join("・")}の勝ち！`
      : s.last
        ? `${playerLabels[s.last.seat]}：${WHAT[s.last.what]}${s.last.n ? ` ${s.last.n}枚` : ""}`
        : `${s.hand + 1}回目。参加料を出して配りました`;
  const phaseName = s.phase === "bet1" ? "1回目の賭け" : s.phase === "swap" ? "カード交換" : s.phase === "bet2" ? "2回目の賭け" : "見せ合い";

  return (
    <GameFrame
      className="poker"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={s.over || s.phase === "swap" || showing ? -1 : s.turn}
      actors={actors}
      scores={s.chips}
      unit="枚"
      notes={s.chips.map((_, i) => status(i))}
      hint={
        !canAct ? "" : showing ? "「次へ」を押してね" : s.phase === "swap" ? "替えるカードを選んで「交換する」" : owe > 0 ? `コールは${owe}枚` : "チェックかベット"
      }
      canResign={!disabled && !s.over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.hand + 1, HANDS)} / {HANDS} 回目・{phaseName}
      </p>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <div className="kit-table-area pk-table">
        <span className="pk-pot">場のチップ {s.pot + s.bets.reduce((a, b) => a + b, 0)} 枚</span>
        <div className="pk-others">
          {s.hands.map((h, i) =>
            i === me ? null : (
              <div key={i} className={`pk-other seat-c${i}` + (s.folded[i] ? " is-folded" : "")}>
                <span className="pk-name">{playerLabels[i]}</span>
                <div className="pk-mini">
                  {Array.from({ length: 5 }, (_, k) => (
                    <PlayingCard key={k} small card={showing && !s.folded[i] && s.inHand[i] && h[k] !== undefined ? card(h[k]) : null} />
                  ))}
                </div>
              </div>
            ),
          )}
        </div>
      </div>
      <p className="pk-mine">{myScore ? `自分の役：${myScore}` : " "}</p>
      <CardRow ids={mine} cardOf={card} can={() => canAct && s.phase === "swap"} picked={picked} onPick={toggle} />
      {/* ボタンはいつも3つの場所（交換と見せ合いのときは真ん中だけ）。大きさが変わらないように */}
      <div className="pk-btns">
        <button type="button" className={"kit-btn" + (betting ? "" : " is-hidden")} disabled={!canAct || !betting} onClick={() => onAction({ type: "fold" })}>
          降りる
        </button>
        <button
          type="button"
          className={"kit-btn" + (betting ? "" : " is-primary")}
          disabled={!canAct}
          onClick={() => onAction(showing ? { type: "next" } : s.phase === "swap" ? { type: "swap", cards: picked } : owe > 0 ? { type: "call" } : { type: "check" })}
        >
          {showing ? "次へ" : s.phase === "swap" ? (picked.length ? `${picked.length}枚交換` : "このまま") : owe > 0 ? `コール ${owe}` : "チェック"}
        </button>
        <button
          type="button"
          className={"kit-btn is-primary" + (betting ? "" : " is-hidden")}
          disabled={!canAct || !betting || !(owe > 0 ? canRaise(s, me) : canBet(s, me))}
          onClick={() => onAction(owe > 0 ? { type: "raise" } : { type: "bet" })}
        >
          {owe > 0 ? `レイズ +${BET}` : `ベット ${BET}`}
        </button>
      </div>
    </GameFrame>
  );
}
