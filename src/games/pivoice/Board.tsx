import { useCallback, useEffect, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import { canListen, listen } from "../../platform/speech";
import type { BoardProps } from "../../platform/types";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { DECIMALS, DIGITS } from "../pi/digits";
import { judge, judgeAll } from "./hear";
import { bestOf, isOver, MISSES, runsOf, TRIES, type PiVoiceAction, type PiVoiceState } from "./rules";
import "./style.css";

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
  run: number;
  reach: number;
}

export function Board(props: BoardProps<PiVoiceState, PiVoiceAction>) {
  const { state, myPlayer, onAction, playerLabels } = props;
  const over = isOver(state);
  const { myTurn, frame } = turnFrame(props, over ? -1 : state.turn);
  const run = state.runs.length;
  const [mine, setMine] = useState<Ghost | null>(null);
  const others = useGhosts<Ghost>(myTurn ? mine : null);
  const bests = Array.from({ length: state.players }, (_, p) => bestOf(state, p)?.reach ?? 0);
  const ghost = over ? undefined : others[state.turn];
  const watched = ghost && ghost.run === run && Number.isInteger(ghost.reach) ? Math.max(state.reach, Math.min(DIGITS, ghost.reach)) : state.reach;
  /** 自分の、前の挑戦（つまずいた続きは、自分の画面にだけ出す） */
  const myLast = myPlayer === null ? undefined : runsOf(state, myPlayer).at(-1);
  const progress = useCallback((reach: number) => setMine({ run, reach }), [run]);

  return (
    <GameFrame
      className="pivoice"
      {...frame}
      scores={bests}
      unit="桁"
      notes={bests.map((_, p) => `${Math.min(TRIES, runsOf(state, p).length + (state.turn === p ? 1 : 0))}/${TRIES}回目`)}
      hint="円周率の続きを、声に出そう"
    >
      {over ? (
        <Records state={state} labels={playerLabels} />
      ) : myTurn ? (
        <Reciter key={run} state={state} lastReach={myLast?.reach ?? null} onAction={onAction} onProgress={progress} />
      ) : (
        <div className="kit-panel kit-center">
          <p className="kit-lead">{playerLabels[state.turn]}が挑戦中</p>
          <p className="kit-big piv-watch">
            {watched}
            <small>桁</small>
          </p>
          <Hearts misses={state.misses} />
          <p className="kit-sub">声が混ざらないように、静かに聞こう</p>
          <p className="kit-msg">{myLast && myLast.reach < DIGITS ? `前の回の続きは ${nextOf(myLast.reach)}` : ""}</p>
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

/** 自分の挑戦：マイク（使えなければ数字のボタン）で、円周率の続きを言う */
function Reciter({
  state,
  lastReach,
  onAction,
  onProgress,
}: {
  state: PiVoiceState;
  lastReach: number | null;
  onAction: (a: PiVoiceAction) => void;
  onProgress: (reach: number) => void;
}) {
  const [reach, setReach] = useState(state.reach);
  const [misses, setMisses] = useState(state.misses);
  const [keys, setKeys] = useState(state.typed || !canListen());
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState(
    lastReach !== null && lastReach < DIGITS
      ? `前の回の続きは ${nextOf(lastReach)}`
      : canListen()
        ? "「いち、よん、いち、ご…」と続けよう"
        : "マイクを使えないので、数字のボタンで",
  );
  // 聞き取りの知らせは描きかえを待たずに届くので、今の値は ref で持つ
  const now = useRef({ reach: state.reach, sent: state.reach, misses: state.misses, done: false });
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
  const send = (wrong: string | null, typed: boolean, stop = false): boolean => {
    const n = now.current;
    if (n.done) return true;
    if (wrong !== null) {
      n.misses++;
      setMisses(n.misses);
      setMsg(n.misses < MISSES ? `「${wrong}」と聞こえました。${n.reach + 1}桁目から、もう一度` : `「${wrong}」は違います。ここまで！`);
    }
    if (wrong === null && !stop && n.reach === n.sent) return false;
    n.sent = n.reach;
    n.done = stop || n.misses >= MISSES || n.reach >= DIGITS;
    cb.current.onAction({ type: "say", to: n.reach, wrong, typed, stop });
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
    setMsg("");
  };
  const done = now.current.done;

  return (
    <>
      <div className="piv-top">
        <p className="kit-lead piv-count">
          小数点以下 <strong>{reach}</strong> 桁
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
              <button key={d} type="button" className="kit-btn piv-key" disabled={done} onClick={() => press(d)}>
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
      <div className="piv-foot">
        <button type="button" className="kit-btn" disabled={done || !canListen()} onClick={swap}>
          {keys ? "マイクで話す" : "数字のボタン"}
        </button>
        <button type="button" className="kit-btn" disabled={done} onClick={() => send(null, keys, true)}>
          ここまで
        </button>
      </div>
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

/** ゲームの終わり：みんなの記録と、よい方の回でつまずいた続きの数字 */
function Records({ state, labels }: { state: PiVoiceState; labels: string[] }) {
  return (
    <div className="kit-panel kit-center">
      <table className="kit-table" aria-label="みんなの記録">
        <thead>
          <tr>
            <th />
            {Array.from({ length: TRIES }, (_, t) => (
              <th key={t}>{t + 1}回目</th>
            ))}
            <th>続き</th>
          </tr>
        </thead>
        <tbody>
          {labels.map((l, p) => {
            const best = bestOf(state, p);
            return (
              <tr key={p}>
                <th className={`seat-c${p} piv-name`}>
                  <span className="seat-dot" aria-hidden /> {l}
                </th>
                {runsOf(state, p).map((r, t) => (
                  <td key={t}>
                    {r.reach}
                    <small>桁{r.typed ? "（ボタン）" : ""}</small>
                  </td>
                ))}
                <td>{best && best.reach < DIGITS ? nextOf(best.reach) : "全部言えた！"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="kit-sub">「続き」は、よい方の回で言えなかった数字</p>
    </div>
  );
}
