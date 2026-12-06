import { useEffect, useRef, useState, type ComponentType } from "react";
import { challengeRules, roundSeed, totalsOf, type ChallengeAction, type ChallengeSpec, type ChallengeState } from "../kit/challenge";
import { defineGame, type BoardProps } from "../types";
import { GameFrame } from "./GameFrame";

/** チャレンジの中身（ゲームごとに作る）。seed で課題を決め、終わったら onDone(点) を1回だけ呼ぶ */
export interface ChallengePlayProps {
  seed: number;
  round: number;
  onDone: (score: number) => void;
}

/**
 * 「みんなで同時にチャレンジ」型のゲームの共通の画面。
 * ラウンドの始め →「スタート」→ 3・2・1 → 中身（Play）→ 点を送る → みんなを待つ、をくり返す。
 * それまでのラウンドの点は表で見られる（今のラウンドの点は、みんなが終わるまで見せない）
 */
export function makeChallengeBoard(spec: ChallengeSpec, Play: ComponentType<ChallengePlayProps>) {
  const fmt = spec.format ?? ((v: number) => String(v));
  return function ChallengeBoard({ state, myPlayer, onAction, disabled, playerLabels, onResign }: BoardProps<ChallengeState, ChallengeAction>) {
    const over = state.round >= state.rounds;
    const row = over ? null : state.scores[state.round];
    const actors = row ? row.map((x, p) => (x === null ? p : -1)).filter((p) => p >= 0) : [];
    const mine = myPlayer !== null && row ? row[myPlayer] : null;
    const canPlay = !disabled && myPlayer !== null && row !== null && mine === null;
    const [phase, setPhase] = useState<"ready" | "count" | "play">("ready");
    const [count, setCount] = useState(3);
    // ラウンドが変わったら、始めの画面に戻す
    useEffect(() => setPhase("ready"), [state.round]);
    useEffect(() => {
      if (phase !== "count") return;
      if (count <= 0) {
        setPhase("play");
        return;
      }
      const t = setTimeout(() => setCount((c) => c - 1), 700);
      return () => clearTimeout(t);
    }, [phase, count]);

    // 点は、みんなが終わったラウンドの分だけ（今のラウンドの点は、みんなが終わるまで見せない）
    const totals = totalsOf({ ...state, scores: state.scores.slice(0, state.round) });
    return (
      <GameFrame
        className={`challenge ch-${spec.id}`}
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={-1}
        actors={actors}
        scores={totals.map(fmt)}
        unit={spec.unit}
        notes={row ? row.map((x) => (x !== null ? "終わった" : undefined)) : undefined}
        hint={phase === "play" ? "チャレンジ中！" : "スタートを押してね"}
        canResign={!disabled && !over}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      >
        {canPlay && phase === "play" ? (
          <Play key={state.round} seed={roundSeed(state)} round={state.round} onDone={(v) => onAction({ type: "score", value: v })} />
        ) : canPlay && phase === "count" ? (
          <p className="kit-countdown" aria-live="assertive">
            {count > 0 ? count : "スタート！"}
          </p>
        ) : canPlay ? (
          <div className="kit-panel kit-center">
            <p className="kit-sub">
              ラウンド {state.round + 1} / {state.rounds}
            </p>
            <p className="kit-lead">{spec.howToPlay[0]}</p>
            <button
              type="button"
              className="kit-btn is-primary is-big"
              onClick={() => {
                setCount(3);
                setPhase("count");
              }}
            >
              スタート
            </button>
          </div>
        ) : (
          <div className="kit-panel kit-center">
            {!over && mine !== null && (
              <p className="kit-lead">
                {playerLabels[myPlayer!]}は <strong>{fmt(mine)}{spec.unit}</strong>。ほかの人が終わるのを待っています…
              </p>
            )}
            <ScoreTable state={state} labels={playerLabels} fmt={fmt} unit={spec.unit} />
          </div>
        )}
      </GameFrame>
    );
  };
}

function ScoreTable({ state, labels, fmt, unit }: { state: ChallengeState; labels: string[]; fmt: (v: number) => string; unit: string }) {
  return (
    <table className="kit-table">
      <thead>
        <tr>
          <th />
          {labels.map((l, p) => (
            <th key={p} className={`seat-c${p}`}>
              <span className="seat-dot" aria-hidden /> {l}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {state.scores.map((row, r) => (
          <tr key={r}>
            <th>{r + 1}回め</th>
            {row.map((x, p) => (
              <td key={p}>{r < state.round ? `${fmt(x ?? 0)}` : r === state.round && x !== null ? "✓" : "－"}</td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th>合計</th>
          {totalsOf(state).map((t, p) => (
            <td key={p}>
              {fmt(t)}
              <small>{unit}</small>
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

/** チャレンジ型のゲームのモジュール（rules.ts の challengeRules と、中身の Play を合わせる） */
export function challengeGame(rules: ReturnType<typeof challengeRules>, Play: ComponentType<ChallengePlayProps>) {
  return defineGame({ ...rules, Board: makeChallengeBoard(rules.spec, Play) });
}

/** 経過時間（秒）。running の間だけ進む（画面の書きかえごとに増える） */
export function useClock(running = true): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = performance.now() - t * 1000;
    let id = 0;
    const tick = () => {
      setT((performance.now() - start) / 1000);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  return t;
}

/** 残り時間の棒 */
export function TimeBar({ left, total }: { left: number; total: number }) {
  const r = Math.max(0, Math.min(1, left / total));
  return (
    <div className="kit-timebar" role="timer" aria-label={`残り ${Math.ceil(left)} 秒`}>
      <span style={{ width: `${r * 100}%` }} className={r < 0.25 ? "is-low" : ""} />
      <em>{Math.max(0, Math.ceil(left))}</em>
    </div>
  );
}

/** 制限時間つきのチャレンジ：time 秒たったら onEnd を1回呼ぶ。残り秒を返す */
export function useTimeLimit(time: number, onEnd: () => void, running = true): number {
  const t = useClock(running);
  const ended = useRef(false);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!ended.current && t >= time) {
      ended.current = true;
      end.current();
    }
  }, [t, time]);
  return time - t;
}
