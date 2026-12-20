import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { phaseOf, TALK_SECONDS, wordOf, type WolfAction, type WolfState } from "./rules";
import "./style.css";

const HIDDEN = { visibility: "hidden" } as const;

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

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<WolfState, WolfAction>) {
  const phase = phaseOf(s);
  const me = myPlayer ?? -1;
  const voted = me >= 0 && s.votes[me] >= 0;
  // 選んだ人（ほかの人は、サーバーが預かっている人。だれを選んだかは、みんなが選ぶまで見えない）
  const votedBy = s.votes.map((v, i) => v >= 0 || held.includes(i));
  const votedCount = votedBy.filter(Boolean).length;
  const left = useTalkLeft(phase === "talk");
  // スパイが、みんなのお題を当てるところ
  const guessing = phase === "guess" && me === s.wolf && !disabled;
  const notes = s.votes.map((_v, i) => (phase === "talk" ? (votedBy[i] ? "選んだ" : "考え中") : i === s.wolf && phase === "guess" ? "お題を考え中" : undefined));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <GameFrame
      className="wordwolf"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={phase === "guess" ? s.wolf : -1}
      actors={phase === "talk" ? votedBy.flatMap((v, i) => (v ? [] : [i])) : undefined}
      notes={notes}
      hint={phase === "talk" ? "話し合って、スパイだと思う人を選ぶ" : "スパイがお題を当てます"}
      canResign={false}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className="ww-word">
        <span>{me >= 0 ? `${playerLabels[me]}のお題` : "お題"}</span>
        <strong>{me >= 0 ? wordOf(s, me) : "？"}</strong>
        <small>お題の名前は言わずに話そう。自分がスパイかもしれないよ</small>
      </div>
      <p className="ww-timer" aria-label="話し合いの目安の残り時間">
        {phase === "talk" ? (left > 0 ? `話し合い 残り ${mm}:${ss}` : "そろそろ投票しよう") : ""}
      </p>
      {phase !== "over" && (
        // 投票・スパイの答え・ほかの人への知らせを同じ場所に重ねて、使わないものは隠す（枠の大きさが変わらないように）
        <div className="kit-panel kit-center ww-stack">
          <div className="ww-layer" style={phase === "talk" ? undefined : HIDDEN}>
            <p className="kit-lead">{voted || disabled ? `ほかの人を待っています（${votedCount}/${s.players}）` : "スパイはだれ？"}</p>
            <div className="kit-row" style={voted || disabled ? HIDDEN : undefined}>
              {Array.from({ length: s.players }, (_, i) => i)
                .filter((i) => i !== me)
                .map((i) => (
                  <button
                    key={i}
                    type="button"
                    className={`kit-btn seat-btn seat-c${i}`}
                    disabled={phase !== "talk" || voted || disabled}
                    onClick={() => onAction({ type: "vote", seat: i })}
                  >
                    {playerLabels[i]}
                  </button>
                ))}
            </div>
          </div>
          <div className="ww-layer" style={phase === "guess" && guessing ? undefined : HIDDEN}>
            <p className="kit-lead">{playerLabels[s.wolf]}がスパイ！ でもみんなのお題を当てれば逆転だ。みんなのお題はどれ？</p>
            <div className="ww-guess">
              {/* 言葉は、スパイがつかまって答えるときだけ届く。それまでは同じ数の空のボタンで場所を取っておく（大きさが変わらないように） */}
              {(s.choices.some((w) => w) ? s.choices.filter((w) => w !== s.wolfWord) : s.choices.slice(1)).map((w, i) => (
                <button key={w || i} type="button" className="kit-btn" disabled={!guessing || !w} onClick={() => onAction({ type: "guess", word: w })}>
                  {w || "\u00a0"}
                </button>
              ))}
            </div>
          </div>
          <div className="ww-layer" style={phase === "guess" && !guessing ? undefined : HIDDEN}>
            <p className="kit-lead">スパイは{playerLabels[s.wolf]}！ お題を当てられたら逆転されちゃう…</p>
          </div>
        </div>
      )}
    </GameFrame>
  );
}
