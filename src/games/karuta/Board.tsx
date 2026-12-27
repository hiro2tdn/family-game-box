import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { useStartCountdown, useTimedRound } from "../../platform/ui/useTimedRound";
import { answerOf, countsOf, karutaOver, READS, TIMEOUT_MS, type KarutaAction, type KarutaState } from "./rules";
import "./style.css";

/** 札を取ったあと、だれが取ったかを見せる時間（ms）。そのあと次の名前が出る */
export const REVEAL_MS = 1600;

export function Board({ state: s, myPlayer, onAction, disabled, playerLabels, onResign }: BoardProps<KarutaState, KarutaAction>) {
  const over = karutaOver(s);
  const answer = answerOf(s);
  const myTap = myPlayer !== null ? s.taps[myPlayer] : null;
  const actors = over ? [] : s.taps.flatMap((t, p) => (t === null ? [p] : []));
  // 始めは共通の 3・2・1（まだ何も起きていないときだけ。途中から開いた画面では数えない）
  const fresh = s.read === 0 && s.taps.every((t) => t === null);
  const { count, ready } = useStartCountdown(fresh, !disabled && myPlayer !== null);

  // 前の回の結果を少し見せてから、名前を出す。時間切れや、だれかがもっと早く正しい札をタッチした（もう取れない）らパス
  const { phase, canAnswer: canTap, answer: tap } = useTimedRound<number>({
    round: s.read,
    active: !over && ready,
    revealMs: s.last ? REVEAL_MS : 0,
    limitMs: TIMEOUT_MS,
    mayAnswer: !disabled && myPlayer !== null && myTap === null,
    beatenAt: s.best,
    onAnswer: (card, ms) => onAction({ type: "tap", card, ms }),
  });
  const reading = phase === "live";

  // 上の読み札の欄：読んでいる名前／前の回の結果
  const last = s.last;
  const revealing = !reading && last !== null && (over || last.read === s.read - 1);
  let prompt = "";
  let sub = "";
  if (reading && answer !== null) {
    prompt = `「${PICTURES[answer].name}」`;
    sub = myTap === null ? "" : myTap.card === null ? "取れなかった…" : myTap.card === answer ? "タッチ！ みんなを待っています" : "お手つき！";
  } else if (revealing && last) {
    prompt = last.winner === null ? "だれも取れなかった" : `${playerLabels[last.winner]}が取った！`;
    sub = `「${PICTURES[last.card].name}」${last.ms !== null ? `　${(last.ms / 1000).toFixed(2)}秒` : ""}${last.wrong.length ? `　お手つき：${last.wrong.map((p) => playerLabels[p]).join("・")}` : ""}`;
  }
  const counts = countsOf(s);

  return (
    <GameFrame
      className="karuta"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      scores={counts}
      unit="枚"
      notes={s.taps.map((t) => (!over && reading && t !== null ? "タッチ" : undefined))}
      hint={canTap ? "名前の絵をタッチ！" : "次の札を待っています"}
      countdown={{ count, note: `${READS}回読みます。取った札の多い人の勝ち` }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.read + 1, READS)} / {READS} 枚目
      </p>
      <div className={"kr-read" + (revealing && last?.winner != null ? ` seat-c${last.winner} is-taken` : "")} aria-live="polite">
        <span className="kr-prompt">{prompt}</span>
        <span className="kr-sub">{sub}</span>
      </div>
      <div className="kr-field">
        {s.field.map((card, i) => {
          const owner = s.owner[i];
          const justTaken = revealing && last?.card === card;
          const gone = owner !== null && !justTaken;
          const wrongMine = reading && myTap?.card === card && card !== answer;
          return (
            <button
              key={card}
              type="button"
              className={
                "kit-btn kr-card" +
                (gone ? " is-gone" : "") +
                (justTaken ? (owner !== null && owner >= 0 ? ` seat-c${owner} is-taken` : " is-lost") : "") +
                (wrongMine ? " is-wrong" : "")
              }
              onPointerDown={() => tap(card)}
              disabled={gone}
              aria-label={PICTURES[card].name}
            >
              <PictureArt pic={PICTURES[card]} size={52} />
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}
