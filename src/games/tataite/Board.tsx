import { useEffect, useRef, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { useCountdown } from "../../platform/ui/Countdown";
import { GameFrame } from "../../platform/ui/GameFrame";
import { ACT_MS, boutsOf, HANDS, isOver, pairOf, rpsWinner, type Act, type TataiteAction, type TataiteState } from "./rules";
import "./style.css";

/** 「ポン！」のあと押せるようになるまで（ms） */
const PON_MS = 350;

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<TataiteState, TataiteAction>) {
  const over = isOver(s);
  const me = disabled ? null : myPlayer;
  const fresh = s.bout === 0 && s.tries === 0 && s.last === null && s.hands.every((h) => h === null);
  const [go, setGo] = useState(!fresh);
  const count = useCountdown("start", fresh && !go && me !== null, () => setGo(true));
  const ready = go || !fresh;
  const pair = pairOf(s);
  const k = me !== null ? pair.indexOf(me) : -1;
  const playing = !over && k >= 0 && ready;
  const key = `${s.bout}:${s.tries}`;

  // ジャンケンの結果が出た時刻（この画面の時計）
  const [shown, setShown] = useState<{ key: string; at: number } | null>(null);
  useEffect(() => {
    if (s.acts === null) return;
    const id = window.setTimeout(() => setShown({ key, at: performance.now() }), PON_MS);
    return () => window.clearTimeout(id);
  }, [key, s.acts === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = s.acts !== null && shown?.key === key;
  const myAct = k >= 0 && s.acts ? s.acts[k] : null;
  const canAct = playing && live && myAct === undefined;
  const canHand = playing && s.acts === null && s.hands[k] === null;

  const sent = useRef("");
  const act = (a: Act | null) => {
    if (!canAct || !shown || sent.current === key) return;
    sent.current = key;
    onAction({ type: "act", act: a, ms: Math.round(performance.now() - shown.at) });
  };
  useEffect(() => {
    if (!canAct || !shown) return;
    const id = window.setTimeout(() => act(null), Math.max(0, ACT_MS - (performance.now() - shown.at)));
    return () => window.clearTimeout(id);
  });

  const w = s.acts !== null && s.hands[0] !== null && s.hands[1] !== null ? rpsWinner(s.hands[0], s.hands[1]) : -1;
  const last = s.last;
  const lastHere = last && last.bout === s.bout ? last : last && s.acts === null && s.hands.every((h) => h === null) ? last : null;
  let line: string;
  let sub = "";
  if (over) line = "おしまい！";
  else if (s.acts !== null) {
    line = live ? (k === w ? "勝った！ たたけ！" : k >= 0 ? "負けた！ かぶれ！" : `${playerLabels[pair[w === 1 ? 1 : 0]]}の勝ち！`) : "ポン！";
  } else if (lastHere && lastHere.result) {
    const name = lastHere.scorer !== null ? playerLabels[lastHere.scorer] : "";
    line = { draw: "あいこ！", hit: `ピコッ！ ${name}の1点`, safe: "セーフ！", foul: `まちがい！ ${name}の1点`, none: "引き分け" }[lastHere.result];
    sub = canHand ? "ジャンケンの手を選んでね" : "";
  } else line = k >= 0 ? "ジャン ケン…" : "見る番です";

  // 2人の絵：結果が出たら手を見せる。押したら、たたく（ハンマー）／かぶる（ヘルメット）
  const handShown = (j: 0 | 1) => (s.acts !== null ? s.hands[j] : lastHere && lastHere.result === "draw" ? lastHere.hands[j] : null);
  const actShown = (j: 0 | 1): Act | null | undefined => (s.acts ? s.acts[j]?.act : undefined);
  return (
    <GameFrame
      className="tataite"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={over ? [] : pair}
      scores={s.points}
      unit="点"
      notes={Array.from({ length: s.players }, (_, p) => (!over && !pair.includes(p) ? "見る番" : undefined))}
      hint={canHand ? "ジャンケンの手を選ぶ" : canAct ? (k === w ? "たたく！" : "かぶる！") : "相手を待っています"}
      countdown={{ count, note: "勝ったらたたく、負けたらかぶる" }}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-sub">
        {Math.min(s.bout + 1, boutsOf(s.players).length)} / {boutsOf(s.players).length} 勝負目
      </p>
      <div className="tt-line" aria-live="polite">
        <span className="tt-main">{line}</span>
        <span className="tt-sub">{sub || " "}</span>
      </div>
      <div className="tt-stage">
        {([0, 1] as const).map((j) => {
          const p = pair[j];
          const h = handShown(j);
          const a = actShown(j);
          return (
            <div key={j} className={`tt-side seat-c${p}` + (j === 1 ? " is-right" : "")}>
              <svg viewBox="0 0 100 100" aria-label={playerLabels[p]}>
                <Fighter act={a ?? null} flip={j === 1} />
              </svg>
              <span className="tt-hand">{h !== null && h !== undefined ? HANDS[h] : (s.hands[j] !== null || held.includes(pair[j])) && s.acts === null ? "出した" : " "}</span>
              <span className="tt-name">{playerLabels[p]}</span>
            </div>
          );
        })}
      </div>
      <div className="tt-pad">
        {s.acts === null ? (
          HANDS.map((h, i) => (
            <button key={h} type="button" className={"kit-btn tt-btn" + (k >= 0 && s.hands[k] === i ? " is-picked" : "")} disabled={!canHand} onClick={() => canHand && onAction({ type: "hand", hand: i })}>
              {h}
            </button>
          ))
        ) : (
          <>
            <button type="button" className="kit-btn is-primary tt-btn tt-hit" disabled={!canAct} onPointerDown={() => act("hit")}>
              たたく
            </button>
            <button type="button" className="kit-btn tt-btn tt-cover" disabled={!canAct} onPointerDown={() => act("cover")}>
              かぶる
            </button>
            <span className="tt-btn tt-spacer" />
          </>
        )}
      </div>
    </GameFrame>
  );
}

/** 勝負する人（オリジナルの絵）。act が hit ならピコピコハンマー、cover ならヘルメット */
function Fighter({ act, flip }: { act: Act | null; flip: boolean }) {
  return (
    <g transform={flip ? "translate(100 0) scale(-1 1)" : undefined}>
      <ellipse cx="44" cy="90" rx="26" ry="5" fill="#00000014" />
      <path d="M24 88 C24 66 64 66 64 88 Z" style={{ fill: "var(--seat)" }} stroke="#26324f" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="44" cy="50" r="18" fill="#ffe2c4" stroke="#26324f" strokeWidth="2.5" />
      <circle cx="50" cy="48" r="2.2" fill="#26324f" />
      <path d="M48 58 Q53 61 57 57" fill="none" stroke="#26324f" strokeWidth="2" strokeLinecap="round" />
      {act === "cover" && <path d="M24 46 C24 22 64 22 64 46 Z M20 46 H68" fill="#f2b630" stroke="#26324f" strokeWidth="2.5" strokeLinejoin="round" />}
      {act === "hit" && (
        <g transform="rotate(-30 70 60)">
          <rect x="66" y="40" width="5" height="34" rx="2" fill="#f2b630" stroke="#26324f" strokeWidth="2" />
          <rect x="58" y="26" width="22" height="16" rx="5" fill="#e0473d" stroke="#26324f" strokeWidth="2.5" />
        </g>
      )}
    </g>
  );
}
