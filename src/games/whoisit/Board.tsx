import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { SHIRTS, WhoArt } from "./art";
import { candidates, describe, QUESTIONS, questionWord, ready, type Outcome, type Question, type WhoAction, type WhoState } from "./rules";
import "./style.css";

const sameQ = (a: Question, b: Question) => a.kind === b.kind && a.v === b.v;
/** 前のラウンドの1人分の結果の言葉 */
const outcomeText = (o: Outcome) => ("q" in o ? `「${questionWord(o.q)}？」→ ${o.yes ? "はい" : "いいえ"}` : `「この子だ！」→ ${o.right ? "当たり！" : "はずれ…"}`);

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<WhoState, WhoAction>) {
  const me = myPlayer ?? 0;
  const foe = 1 - me;
  const both = ready(s);
  const over = s.winner !== null;
  const choosing = s.secrets[me] === null;
  const myPick = both ? s.picks[me] : null;
  const picked = (p: number) => (both ? s.picks[p] !== null : s.secrets[p] !== null) || held.includes(p);
  const canAct = !disabled && !over && myPlayer !== null && !picked(me);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [s.round, choosing]);
  const left = both ? candidates(s, me) : s.cast.map((_, i) => i);
  const foeLeft = both ? candidates(s, foe) : s.cast.map((_, i) => i);
  const mySecret = s.secrets[me];
  const actors = over ? [] : [0, 1].filter((p) => !picked(p));
  const hint = !canAct
    ? over || disabled
      ? ""
      : `${playerLabels[foe]}を待っています`
    : choosing
      ? "自分の子を1人選んで「この子にする」"
      : "質問するか、子を選んで「この子だ！」";
  // 自分の質問の答え（ボタンに ○・✕ を出す）
  const answerOf = (q: Question) => s.asked[me].find((a) => sameQ(a.q, q))?.yes;
  const myGuess = myPick && "guess" in myPick ? myPick.guess : null;
  const shownSel = myGuess ?? sel;
  return (
    <GameFrame
      className="whoisit"
      hideChips
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={[0, 1].map((p) => (!both ? (picked(p) ? "選んだ" : "選んでいる") : `残り${candidates(s, p).length}人`))}
      hint={hint}
      canResign={!disabled && !over && both}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="wi-top">
        <div className="wi-panel wi-mine">
          <span className="wi-cap">{playerLabels[me]}の子</span>
          <span className="wi-mine-art">{mySecret !== null && <WhoArt who={s.cast[mySecret]} size="100%" />}</span>
          <span className="wi-mine-desc">{mySecret !== null ? describe(s.cast[mySecret]) : "まだ選んでいない"}</span>
        </div>
        <div className={`wi-panel wi-foe seat-c${foe}` + (actors.includes(foe) ? " is-thinking" : "")}>
          <span className="wi-cap wi-foe-cap">
            <span className="wi-foe-name">
              {playerLabels[foe]}の推理 <strong className="wi-num">残り{foeLeft.length}人</strong>
            </span>
            <span className="wi-state">{over ? "" : actors.includes(foe) ? "考え中" : "選んだ"}</span>
          </span>
          <div className="wi-mini" aria-label={`${playerLabels[foe]}から見た残りの子`}>
            {s.cast.map((w, i) => (
              <span key={i} className={"wi-mini-who" + (foeLeft.includes(i) ? "" : " is-gone") + (mySecret === i ? " is-mine" : "")}>
                <WhoArt who={w} size="100%" />
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="wi-log" aria-live="polite">
        {!both ? (
          <>
            <p>{choosing ? "自分の子を1人選ぼう（相手には見えない）" : `${playerLabels[foe]}が子を選ぶのを待っています`}</p>
            <p>2人そろったら、同時に質問していこう</p>
          </>
        ) : !s.last ? (
          <>
            <p>2人同時に1つずつ質問して、相手の子をしぼりこもう</p>
            <p>{myPick ? `${playerLabels[foe]}を待っています` : "質問か「この子だ！」を選んでね"}</p>
          </>
        ) : (
          [me, foe].map((p) => (
            <p key={p} className={`seat-c${p}`}>
              <strong>{playerLabels[p]}</strong>
              {outcomeText(s.last![p])}
            </p>
          ))
        )}
      </div>
      <div className="wi-cast">
        {s.cast.map((w, i) => {
          const gone = !left.includes(i);
          return (
            <button
              key={i}
              type="button"
              className={
                "wi-who" +
                (gone ? " is-gone" : "") +
                (shownSel === i ? " is-selected" : "") +
                (over && s.secrets[foe] === i ? " is-answer" : "")
              }
              disabled={!canAct || gone}
              aria-label={describe(w)}
              onClick={() => setSel(sel === i ? null : i)}
            >
              <WhoArt who={w} size="100%" />
            </button>
          );
        })}
      </div>
      {/* 質問のボタン（選ぶあいだは見えないが、場所はとっておく） */}
      <div className={"wi-questions" + (both ? "" : " is-hidden")}>
        {QUESTIONS.map((q, k) => {
          const ans = answerOf(q);
          const pending = !!myPick && "q" in myPick && sameQ(myPick.q, q);
          return (
            <button
              key={k}
              type="button"
              className={"kit-btn wi-q" + (pending ? " is-pending" : "")}
              disabled={!canAct || !both || ans !== undefined}
              onClick={() => onAction({ type: "ask", q, round: s.round })}
            >
              {q.kind === "c" && <span className="wi-dot" style={{ background: SHIRTS[q.v] }} aria-hidden />}
              {questionWord(q)}
              <span className="wi-ans">{ans === undefined ? "" : ans ? "○" : "✕"}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="kit-btn is-primary wi-go"
        disabled={!canAct || sel === null}
        onClick={() => sel !== null && onAction(choosing ? { type: "choose", who: sel } : { type: "guess", who: sel, round: s.round })}
      >
        {choosing || !both ? "この子にする" : "この子だ！"}
      </button>
    </GameFrame>
  );
}
