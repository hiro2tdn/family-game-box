import { useEffect, useState } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { actorsOf, HANDS, isOver, maxTotal, type YubiAction, type YubiState } from "./rules";
import "./style.css";

/** 手の絵：up なら親指が上がっている。gone なら下ろした手（点線） */
function Hand({ up, gone }: { up: boolean; gone: boolean }) {
  if (gone) {
    return (
      <svg viewBox="0 0 40 48" className="ys-hand" aria-label="下ろした手">
        <rect x="6" y="18" width="28" height="26" rx="9" fill="none" stroke="#9aa3b5" strokeWidth="2" strokeDasharray="4 3" />
      </svg>
    );
  }
  const skin = "#f1c9a5";
  const ink = "#26324f";
  return (
    <svg viewBox="0 0 40 48" className="ys-hand" aria-label={up ? "親指を上げた手" : "親指を上げていない手"}>
      {up && <rect x="27" y="2" width="9" height="22" rx="4.5" fill={skin} stroke={ink} strokeWidth="2" />}
      <rect x="4" y="16" width="30" height="28" rx="8" fill={skin} stroke={ink} strokeWidth="2" />
      {[0, 1, 2, 3].map((k) => (
        <rect key={k} x={5 + k * 6.5} y="16" width="7" height="13" rx="3.5" fill={skin} stroke={ink} strokeWidth="1.6" />
      ))}
      {!up && <rect x="6" y="29" width="26" height="8" rx="4" fill={skin} stroke={ink} strokeWidth="1.8" />}
    </svg>
  );
}

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<YubiState, YubiAction>) {
  const over = isOver(s);
  // 出した席（ほかの人は、サーバーが預かっている席。何本上げたかは、みんなが出すまで見えない）
  const shown = (i: number) => s.ups[i] !== null || held.includes(i);
  const actors = actorsOf(s).filter((i) => !held.includes(i));
  const me = myPlayer ?? -1;
  const canAct = !disabled && actors.includes(me);
  const iCall = me === s.caller;
  const round = s.calls.reduce((a, b) => a + b, 0);
  const [up, setUp] = useState<number | null>(null);
  const [call, setCall] = useState<number | null>(null);
  // 次の回になったら、選んだものを消す
  useEffect(() => {
    setUp(null);
    setCall(null);
  }, [round]);
  const last = s.last;
  const total = maxTotal(s);
  const ready = up !== null && (!iCall || call !== null);
  const msg = last
    ? `${playerLabels[last.caller]}「${last.call}！」→ 合計 ${last.total}本。${last.hit ? "当たり！片手を下ろした" : "はずれ"}`
    : "いっせーの！で親指を上げよう";
  return (
    <GameFrame
      className="yubisuma"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={actors}
      scores={s.hands}
      unit="手"
      notes={s.ups.map((_u, i) => (over ? undefined : i === s.caller ? (shown(i) ? "言う番・出した" : "言う番") : shown(i) ? "出した" : undefined))}
      hint={iCall ? "親指の数と、合計の予想を選んでね" : "上げる親指の数を選んでね"}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <p className="kit-msg ys-msg" aria-live="polite">{msg}</p>
      <ul className="kit-panel ys-seats" aria-label="前の回の親指">
        {s.hands.map((h, i) => {
          const shown = last ? last.ups[i] : 0;
          // 前の回のときの手の数（当たって下ろした手は、下ろす前の数）
          const had = last && last.hit && last.caller === i ? h + 1 : h;
          return (
            <li key={i} className={`seat-c${i}` + (i === s.caller && !over ? " is-caller" : "")}>
              <span className="seat-dot" aria-hidden />
              <span className="ys-name">{playerLabels[i]}</span>
              <span className="ys-tag">{i === s.caller && !over ? "言う番" : ""}</span>
              <span className="ys-hands">
                {Array.from({ length: HANDS }, (_, k) => (
                  <Hand key={k} up={k < shown} gone={k >= had} />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      {!over && myPlayer !== null && (
        <div className="kit-panel ys-pick">
          <p className="kit-sub">上げる親指</p>
          <div className="ys-row">
            {Array.from({ length: HANDS + 1 }, (_, n) => (
              <button key={n} type="button" className={"kit-btn ys-btn" + (up === n ? " is-selected" : "")} disabled={!canAct || n > s.hands[me]} onClick={() => setUp(n)}>
                {n}本
              </button>
            ))}
          </div>
          <p className="kit-sub" style={{ visibility: iCall ? "visible" : "hidden" }}>合計の予想（言う番）</p>
          <div className="ys-row ys-calls" style={{ visibility: iCall ? "visible" : "hidden" }}>
            {Array.from({ length: s.players * HANDS + 1 }, (_, n) => (
              <button key={n} type="button" className={"kit-btn ys-num" + (call === n ? " is-selected" : "")} disabled={!canAct || !iCall || n > total} onClick={() => setCall(n)}>
                {n}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="kit-btn is-primary ys-go"
            disabled={!canAct || !ready}
            onClick={() => up !== null && onAction(iCall ? { type: "show", up, call: call ?? 0 } : { type: "show", up })}
          >
            {canAct ? "いっせーの！" : "みんなを待っています…"}
          </button>
        </div>
      )}
    </GameFrame>
  );
}
