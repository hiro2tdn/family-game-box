import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { phaseOf, TALK_SECONDS, wordOf, type WolfAction, type WolfState } from "./rules";
import "./style.css";

/** 話し合いの残り時間（この画面を開いてから数える。目安だけ） */
function useTalkLeft(running: boolean): number {
  const [left, setLeft] = useState(TALK_SECONDS);
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const id = setInterval(() => setLeft(Math.max(0, TALK_SECONDS - Math.floor((Date.now() - start) / 1000))), 500);
    return () => clearInterval(id);
  }, [running]);
  return left;
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<WolfState, WolfAction>) {
  const phase = phaseOf(s);
  const me = myPlayer ?? -1;
  const voted = me >= 0 && s.votes[me] >= 0;
  const votedCount = s.votes.filter((v) => v >= 0).length;
  const left = useTalkLeft(phase === "talk");
  const iAmWolf = me === s.wolf;
  const notes = s.votes.map((v, i) => (phase === "talk" ? (v >= 0 ? "選んだ" : "考え中") : i === s.wolf && phase === "guess" ? "お題を考え中" : undefined));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <GameFrame
      className="wordwolf"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={phase === "guess" ? s.wolf : -1}
      actors={phase === "talk" ? s.votes.flatMap((v, i) => (v < 0 ? [i] : [])) : undefined}
      notes={notes}
      hint={phase === "talk" ? "話し合って、人狼だと思う人を選ぶ" : "人狼がお題を当てます"}
      canResign={false}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="ww-word">
        <span>{me >= 0 ? `${playerLabels[me]}のお題` : "お題"}</span>
        <strong>{me >= 0 ? wordOf(s, me) : "？"}</strong>
        <small>お題の名前は言わずに話そう。自分が人狼かもしれないよ</small>
      </div>
      <p className="ww-timer" aria-label="話し合いの目安の残り時間">
        {phase === "talk" ? (left > 0 ? `話し合い 残り ${mm}:${ss}` : "そろそろ投票しよう") : ""}
      </p>
      {phase === "talk" && (
        <div className="kit-panel kit-center">
          {/* 投票したあとも、ボタンの場所は空けたまま隠す（枠の大きさが変わらないように） */}
          <p className="kit-lead">{voted || disabled ? `ほかの人を待っています（${votedCount}/${s.players}）` : "人狼はだれ？"}</p>
          <div className="kit-row" style={voted || disabled ? { visibility: "hidden" } : undefined}>
            {Array.from({ length: s.players }, (_, i) => i)
              .filter((i) => i !== me)
              .map((i) => (
                <button
                  key={i}
                  type="button"
                  className={`kit-btn seat-btn seat-c${i}`}
                  disabled={voted || disabled}
                  onClick={() => onAction({ type: "vote", seat: i })}
                >
                  {playerLabels[i]}
                </button>
              ))}
          </div>
        </div>
      )}
      {phase === "guess" && (
        <div className="kit-panel kit-center">
          {iAmWolf && !disabled ? (
            <>
              <p className="kit-lead">{playerLabels[me]}が人狼！ でもみんなのお題を当てれば逆転だ。みんなのお題はどれ？</p>
              <div className="ww-guess">
                {s.choices
                  .filter((w) => w !== s.wolfWord)
                  .map((w) => (
                    <button key={w} type="button" className="kit-btn" onClick={() => onAction({ type: "guess", word: w })}>
                      {w}
                    </button>
                  ))}
              </div>
            </>
          ) : (
            <p className="kit-lead">人狼は{playerLabels[s.wolf]}！ お題を当てられたら逆転されちゃう…</p>
          )}
        </div>
      )}
    </GameFrame>
  );
}
