import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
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
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && !disabled && myPlayer !== null, () => setGo(true));
  const ready = go || !fresh;

  // 名前を出した時刻（この画面の時計）。前の回の結果を少し見せてから出す
  const [shown, setShown] = useState<{ read: number; at: number } | null>(null);
  useEffect(() => {
    if (over || !ready) return;
    const delay = s.last && s.last.read === s.read - 1 ? REVEAL_MS : 0;
    const id = window.setTimeout(() => setShown({ read: s.read, at: performance.now() }), delay);
    return () => window.clearTimeout(id);
  }, [s.read, over, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const reading = !over && shown?.read === s.read;
  const canTap = reading && !disabled && myPlayer !== null && myTap === null;

  // 1回に1つだけ送る（時間切れ・もう勝てないときのパスと、タッチが重ならないように）
  const sent = useRef(-1);
  const send = (card: number | null, ms: number) => {
    if (sent.current === s.read) return;
    sent.current = s.read;
    onAction({ type: "tap", card, ms: Math.round(ms) });
  };
  // 時間切れ、または、だれかがもっと早く正しい札をタッチした（もう取れない）ら、パス
  useEffect(() => {
    if (!canTap || !shown) return;
    const id = window.setInterval(() => {
      const ms = performance.now() - shown.at;
      const beaten = s.taps.some((t) => t && t.card === answer && t.ms < ms);
      if (ms >= TIMEOUT_MS || beaten) send(null, Math.min(ms, TIMEOUT_MS));
    }, 100);
    return () => window.clearInterval(id);
  });

  const tap = (card: number) => {
    if (!canTap || !shown) return;
    send(card, performance.now() - shown.at);
  };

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
