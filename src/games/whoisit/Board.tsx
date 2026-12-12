import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { SHIRTS, WhoArt } from "./art";
import { candidates, describe, QUESTIONS, questionWord, ready, type WhoAction, type WhoState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<WhoState, WhoAction>) {
  const me = myPlayer ?? 0;
  const foe = 1 - me;
  const choosing = s.secrets[me] === null;
  const both = ready(s);
  const over = s.winner !== null;
  const myTurn = !disabled && !over && myPlayer !== null && (choosing || (both && s.turn === me));
  const [sel, setSel] = useState<number | null>(null);
  const askedCount = s.asked[me].length;
  useEffect(() => setSel(null), [askedCount, choosing]);
  const left = both ? candidates(s, me) : s.cast.map((_, i) => i);
  const actors = over ? [] : both ? [s.turn] : s.secrets.flatMap((x, p) => (x === null ? [p] : []));
  const last = s.last;
  const lastSeat = last ? playerLabels[last.seat] : "";
  const msg = !both
    ? choosing
      ? "自分の子を1人選んで「この子にする」"
      : `${playerLabels[foe]}が子を選ぶのを待っています`
    : !last
      ? "質問して、相手の子をしぼりこもう"
      : last.q
        ? `${lastSeat}「${questionWord(last.q)}？」→ ${last.yes ? "はい" : "いいえ"}`
        : `${lastSeat}「この子だ！」→ ${last.right ? "当たり！" : "はずれ…"}`;
  const finalChance = both && !over && s.solved[0] !== null && me === 1;
  const hint = !myTurn ? "" : choosing ? "子を選んでね" : finalChance ? "最後のチャンス！当てれば引き分け" : "質問するか、子を選んで当てよう";
  // 自分の質問の答え（ボタンに ○・✕ を出す）
  const answerOf = (k: number) => s.asked[me].find((a) => a.q.kind === QUESTIONS[k].kind && a.q.v === QUESTIONS[k].v)?.yes;
  return (
    <GameFrame
      className="whoisit"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      notes={[0, 1].map((p) => (!both ? (s.secrets[p] !== null ? "選んだ" : "選んでいる") : `残り${candidates(s, p).length}人`))}
      hint={hint}
      canResign={!disabled && !over && both}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="wi-mine">
        <span className="wi-mine-art">{s.secrets[me] !== null && <WhoArt who={s.cast[s.secrets[me]!]} size="100%" />}</span>
        <span>
          {playerLabels[me]}の子：<strong>{s.secrets[me] !== null ? describe(s.cast[s.secrets[me]!]) : "まだ"}</strong>
        </span>
      </div>
      <p className="kit-msg" aria-live="polite">
        {msg}
      </p>
      <div className="wi-cast">
        {s.cast.map((w, i) => {
          const gone = !left.includes(i);
          const can = myTurn && !gone;
          return (
            <button
              key={i}
              type="button"
              className={"wi-who" + (gone ? " is-gone" : "") + (sel === i ? " is-selected" : "") + (over && s.secrets[foe] === i ? " is-answer" : "")}
              disabled={!can}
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
          const ans = answerOf(k);
          return (
            <button
              key={k}
              type="button"
              className="kit-btn wi-q"
              disabled={!myTurn || !both || ans !== undefined || finalChance}
              onClick={() => onAction({ type: "ask", q })}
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
        disabled={!myTurn || sel === null}
        onClick={() => sel !== null && onAction(choosing ? { type: "choose", who: sel } : { type: "guess", who: sel })}
      >
        {choosing || !both ? "この子にする" : "この子だ！"}
      </button>
    </GameFrame>
  );
}
