import { useCallback, useEffect, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import { canListen, listen } from "../../platform/speech";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { DECIMALS, DIGITS } from "./digits";
import { loadBest, saveBest, type Best } from "./best";
import { judge, judgeAll } from "./hear";
import { isOver, MISSES, runDone, type PiVoiceAction, type PiVoiceState, type Run } from "./voice";
import "./voice.css";

/** 声が聞こえないまま、この回数だけ聞き直す（思い出している間に、マイクを押し直さなくてよいように） */
const SILENT_RETRY = 2;
/** 間違えた所の、正しい続きとして見せる桁の数 */
const NEXT = 5;
/** 1行の桁の数 */
const ROW = 10;
/** ボタンのとき、この桁ごとに部屋へ送る（1つ押すごとには送らない） */
const SEND_EVERY = 5;

/** ほかの人の画面へ送る、今の様子（言えた桁の数だけ。数字は見せない） */
interface Ghost {
  reach: number;
}

export function VoiceBoard({ state, myPlayer, onAction, playerLabels, disabled, onResign }: BoardProps<PiVoiceState, PiVoiceAction>) {
  const over = isOver(state);
  const myRun = myPlayer === null ? undefined : state.runs[myPlayer];
  const playing = !disabled && !!myRun && !runDone(myRun);
  const [mine, setMine] = useState<Ghost | null>(null);
  const others = useGhosts<Ghost>(playing ? mine : null);
  /** 席 p の、今言えた桁の数（届いた記録より先の様子が分かっていれば、それ） */
  const reachOf = (p: number): number => {
    const run = state.runs[p];
    const live = p === myPlayer ? mine : others[p];
    return !runDone(run) && live && Number.isInteger(live.reach) ? Math.max(run.reach, Math.min(DIGITS, live.reach)) : run.reach;
  };
  /** このゲームを始める前の、自分の最高記録 */
  const [before] = useState(loadBest);
  const progress = useCallback((reach: number) => setMine({ reach }), []);

  return (
    <GameFrame
      className="pi-voice"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={-1}
      actors={state.runs.flatMap((r, p) => (runDone(r) ? [] : [p]))}
      canResign={!disabled && !over}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
      scores={state.runs.map((_, p) => reachOf(p))}
      unit="桁"
      notes={state.runs.map((r) => (runDone(r) ? "終わった" : undefined))}
      hint="円周率の続きを、1桁ずつ答えよう"
    >
      {over ? (
        <Records state={state} labels={playerLabels} mine={myRun} before={before} />
      ) : playing ? (
        <Reciter run={myRun} before={before} onAction={onAction} onProgress={progress} />
      ) : (
        <div className="kit-panel kit-center">
          {myRun && (
            <>
              <p className="kit-lead">{playerLabels[myPlayer!]}の記録</p>
              <p className="kit-big piv-watch">
                {myRun.reach}
                <small>桁</small>
              </p>
              {myRun.reach < DIGITS && <p className="kit-msg">続きは {nextOf(myRun.reach)}</p>}
            </>
          )}
          <p className="kit-sub">ほかの人が終わるのを待っています…</p>
        </div>
      )}
    </GameFrame>
  );
}

const nextOf = (reach: number) => DECIMALS.slice(reach, reach + NEXT);

/** 残りの間違えてよい回数 */
function Hearts({ misses }: { misses: number }) {
  return (
    <p className="piv-hearts" role="img" aria-label={`間違い ${misses}回（${MISSES}回で終わり）`}>
      {Array.from({ length: MISSES }, (_, i) => (
        <svg key={i} viewBox="0 0 24 22" width="22" height="20" className={i < MISSES - misses ? "" : "is-lost"} aria-hidden>
          <path d="M12 20 C2 13 1 8 3 4.5 C5.5 1 10 2 12 6 C14 2 18.5 1 21 4.5 C23 8 22 13 12 20 Z" />
        </svg>
      ))}
    </p>
  );
}

/** 自分の挑戦：数字のボタン（はじめ）かマイクで、円周率の続きを答える */
function Reciter({
  run,
  before,
  onAction,
  onProgress,
}: {
  run: Run;
  before: Best;
  onAction: (a: PiVoiceAction) => void;
  onProgress: (reach: number) => void;
}) {
  const [reach, setReach] = useState(run.reach);
  const [misses, setMisses] = useState(run.misses);
  const [keys, setKeys] = useState(true);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState("続きの数字を、1つずつ押そう");
  // 聞き取りの知らせは描きかえを待たずに届くので、今の値は ref で持つ
  const now = useRef({ reach: run.reach, sent: run.reach, misses: run.misses, typed: run.typed, done: false });
  const stopRef = useRef<(() => void) | null>(null);
  const cb = useRef({ onAction, onProgress });
  cb.current = { onAction, onProgress };
  useEffect(() => () => stopRef.current?.(), []);

  const silence = () => {
    stopRef.current?.();
    stopRef.current = null;
    setOn(false);
  };
  const forward = (to: number) => {
    if (to <= now.current.reach) return;
    now.current.reach = to;
    setReach(to);
    cb.current.onProgress(to);
  };
  /** 部屋に送る。この挑戦が終わったら true */
  const send = (wrong: string | null, typed: boolean): boolean => {
    const n = now.current;
    if (n.done) return true;
    if (wrong !== null) {
      n.misses++;
      setMisses(n.misses);
      setMsg(n.misses < MISSES ? `「${wrong}」と聞こえました。${n.reach + 1}桁目から、もう一度` : `「${wrong}」は違います。ここまで！`);
    }
    if (wrong === null && n.reach === n.sent) return false;
    n.sent = n.reach;
    n.typed ||= typed;
    saveBest(n.reach, n.typed);
    n.done = n.misses >= MISSES || n.reach >= DIGITS;
    cb.current.onAction({ type: "say", to: n.reach, wrong, misses: n.misses, typed: n.typed });
    if (n.done) silence();
    return n.done;
  };

  const hear = (silent = 0) => {
    const from = now.current.reach;
    setOn(true);
    stopRef.current = listen({
      onText: (texts) => forward(Math.max(...texts.map((t) => judge(from, t).reach))),
      onEnd: (end, texts) => {
        stopRef.current = null;
        if (end === "denied" || end === "failed") {
          setOn(false);
          if (end === "denied") setKeys(true);
          setMsg(end === "denied" ? "マイクを使えないので、数字のボタンで" : "うまく聞き取れません。もう一度押してね");
          return;
        }
        if (end === "ok") {
          const j = judgeAll(from, texts, now.current.reach);
          forward(j.reach);
          if (j.wrong === null) setMsg(now.current.reach > from ? "いい調子！ 続きをどうぞ" : "聞き取れませんでした。続きをどうぞ");
          if (send(j.wrong, false)) return;
        }
        const quiet = end === "silent" ? silent + 1 : 0;
        if (quiet > SILENT_RETRY) {
          setOn(false);
          setMsg("マイクを押すと、続きから言えます");
        } else hear(quiet);
      },
    });
  };
  const press = (d: string) => {
    const n = now.current;
    if (n.done) return;
    // 送る前にマイクに変えても、ボタンを使った記録として数える
    n.typed = true;
    if (d !== DECIMALS[n.reach]) {
      send(d, true);
      if (n.misses < MISSES) setMsg(`「${d}」は違います。${n.reach + 1}桁目から、もう一度`);
      return;
    }
    forward(n.reach + 1);
    setMsg("");
    if (n.reach % SEND_EVERY === 0 || n.reach >= DIGITS) send(null, true);
  };
  const swap = () => {
    // 話している途中の分は、合っていたところまで数える
    if (on) send(null, false);
    silence();
    setKeys(!keys);
    setMsg(keys ? "マイクを押して「いち、よん、いち、ご…」" : "");
  };
  const done = now.current.done;
  // 一度でもボタンを使った挑戦は、ボタンの記録とくらべる
  const typed = keys || now.current.typed;
  const best = Math.max(typed ? before.typed : before.voice, reach);

  return (
    <>
      <div className="piv-top">
        <p className="kit-lead piv-count">
          小数点以下 <strong>{reach}</strong> 桁
        </p>
        <p className="piv-best">
          {typed ? "ボタン最高" : "最高記録"}
          <strong>{best}桁</strong>
        </p>
        <Hearts misses={misses} />
      </div>
      <Trail reach={reach} />
      <p className="kit-msg piv-msg" aria-live="polite">
        {msg}
      </p>
      <div className="piv-input">
        {keys ? (
          <div className="piv-keys">
            {[..."1234567890"].map((d) => (
              <button
                key={d}
                type="button"
                className="kit-btn piv-key"
                disabled={done}
                // 指が触れた時に数える（離すのを待つと、両手で素早く押したときに抜ける）。click はキーボードなど、指でないときだけ
                onPointerDown={(e) => e.button === 0 && press(d)}
                onClick={(e) => e.detail === 0 && press(d)}
              >
                {d}
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            className={"kit-btn piv-mic" + (on ? " is-on" : "")}
            aria-pressed={on}
            disabled={done}
            onClick={() => {
              if (!on) return hear();
              send(null, false);
              silence();
              setMsg("マイクを押すと、続きから言えます");
            }}
          >
            <MicPicture />
            <span>{on ? "聞いています…" : "押して話す"}</span>
          </button>
        )}
      </div>
      <button type="button" className="kit-btn piv-swap" disabled={done || !canListen()} onClick={swap}>
        {keys ? "マイクで話す" : "数字のボタンで答える"}
      </button>
    </>
  );
}

function MicPicture() {
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden>
      <path d="M11 22 V24 A13 13 0 0 0 37 24 V22 M24 37 V43 M16 43 H32" fill="none" stroke="#26324f" strokeWidth="3" strokeLinecap="round" />
      <rect x="16" y="4" width="16" height="27" rx="8" fill="#d4463c" stroke="#26324f" strokeWidth="2.5" />
      <path d="M21 12 H27 M21 17 H27 M21 22 H27" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** 言えた数字（10桁で1行、最後の2行）。次の1桁は「?」 */
function Trail({ reach }: { reach: number }) {
  const row = Math.floor(Math.min(reach, DIGITS - 1) / ROW);
  const first = Math.max(0, row - 1);
  return (
    <div className="piv-trail" aria-label={`言えた数字 ${reach}桁`}>
      {[first, first + 1].map((r) => (
        <div key={r} className="piv-row">
          <span>{r === 0 ? "3." : ""}</span>
          {Array.from({ length: ROW }, (_, i) => r * ROW + i).map((i) => (
            <span key={i} className={i === reach ? "is-next" : ""}>
              {i < reach ? DECIMALS[i] : i === reach && i < DIGITS ? "?" : ""}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** ゲームの終わり：みんなの記録と、つまずいた続きの数字、自分の最高記録 */
function Records({ state, labels, mine, before }: { state: PiVoiceState; labels: string[]; mine: Run | undefined; before: Best }) {
  const old = mine?.typed ? before.typed : before.voice;
  return (
    <div className="kit-panel kit-center">
      <table className="kit-table" aria-label="みんなの記録">
        <thead>
          <tr>
            <th />
            <th>記録</th>
            <th>続き</th>
          </tr>
        </thead>
        <tbody>
          {labels.map((l, p) => {
            const r = state.runs[p];
            return (
              <tr key={p}>
                <th className={`seat-c${p} piv-name`}>
                  <span className="seat-dot" aria-hidden /> {l}
                </th>
                <td>
                  {r.reach}
                  <small>桁{r.typed ? "（ボタン）" : ""}</small>
                </td>
                <td>{r.reach < DIGITS ? nextOf(r.reach) : "全部言えた！"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {mine && (
        <p className="kit-lead piv-mine">
          {mine.reach > old && <strong className="piv-new">新記録！</strong>}
          {mine.typed ? "ボタンでの最高記録" : "自分の最高記録"} <strong>{Math.max(old, mine.reach)}桁</strong>
        </p>
      )}
      <p className="kit-sub piv-note">「続き」は、言えなかったところの数字です</p>
    </div>
  );
}
