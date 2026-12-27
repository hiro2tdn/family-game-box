import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useCountdown } from "./Countdown";
import { challengeRules, roundSeed, settingsOf, shotOf, totalsOf, type ChallengeAction, type ChallengeOptions, type ChallengeSpec, type ChallengeState } from "../kit/challenge";
import { LiveContext, useGhosts, type LiveChannel } from "../live";
import { defineGame, type BoardProps, type OptionsEditorProps } from "../types";
import { ChoiceGroup } from "./ChoiceGroup";
import { GameFrame } from "./GameFrame";

/**
 * チャレンジの中身（ゲームごとに作る）。seed で課題を決め、終わったら onDone(点) を1回だけ呼ぶ。
 * shot は終わったときの様子（任意。ゲームの Shot 部品が、ラウンドの結果でみんなの分を並べて絵にする）
 */
export interface ChallengePlayProps {
  seed: number;
  round: number;
  /** ゲームの準備で選んだ設定（spec.settings のあるゲームだけ。設定の key ごとの値） */
  settings?: ChallengeOptions;
  onDone: (score: number, shot?: unknown) => void;
  /** 今のラウンドの、ここまでの点を知らせる（spec.liveScore のゲームだけ。みんなの札に出る） */
  onProgress: (score: number) => void;
}

/**
 * ラウンドの結果の絵（任意。ゲームごとに作る）。shot はその人が送った様子（送らなかった人や CPU は null なので、何も描かないか空の絵）。
 * seed・round はそのラウンドの課題。決まった大きさの枠（.ch-shot）の中にちょうど収まるように描く
 */
export interface ChallengeShotProps {
  shot: unknown;
  seed: number;
  round: number;
  seat: number;
}

/** ラウンドが終わったあと、みんなの結果の絵を並べて見せる時間（そのあと次のラウンドの 3・2・1） */
export const LINEUP_MS = 4500;

/**
 * 「みんなで同時にチャレンジ」型のゲームの共通の画面。
 * ラウンドの始め → 共通の 3・2・1（Countdown.tsx。ボタンは押さない。ゲームの前にみんな「準備OK」を押しているので）→ 中身（Play）→ 点を送る → みんなを待つ、をくり返す。
 * それまでのラウンドの点は表で見られる（今のラウンドの点は、みんなが終わるまで見せない）
 */
export function makeChallengeBoard(spec: ChallengeSpec, Play: ComponentType<ChallengePlayProps>, Shot?: ComponentType<ChallengeShotProps>) {
  const fmt = spec.format ?? ((v: number) => String(v));
  return function ChallengeBoard({ state, myPlayer, onAction, disabled, playerLabels, onResign }: BoardProps<ChallengeState, ChallengeAction>) {
    const over = state.round >= state.rounds;
    const row = over ? null : state.scores[state.round];
    const actors = row ? row.map((x, p) => (x === null ? p : -1)).filter((p) => p >= 0) : [];
    const mine = myPlayer !== null && row ? row[myPlayer] : null;
    const canPlay = !disabled && myPlayer !== null && row !== null && mine === null;
    // 結果の絵があるゲームは、ラウンドが終わったら少しの間みんなの絵を並べる（この画面で見ていたときだけ。開き直した画面では出さない）
    const [lineup, setLineup] = useState<number | null>(null);
    const seenRound = useRef(state.round);
    useEffect(() => {
      const prev = seenRound.current;
      seenRound.current = state.round;
      if (!Shot || state.round <= prev) return;
      setLineup(state.round - 1);
      if (state.round >= state.rounds) return;
      const id = window.setTimeout(() => setLineup(null), LINEUP_MS);
      return () => window.clearTimeout(id);
    }, [state.round, state.rounds]);
    const showLineup = lineup !== null && !over;
    // ラウンドの始めは共通の 3・2・1（ラウンドが変わるたびに。数え終わるまで中身は出さない。中身の時計は出たときから動く）
    const [goRound, setGoRound] = useState(-1);
    const count = useCountdown(state.round, canPlay && !showLineup, () => setGoRound(state.round));
    const playing = canPlay && !showLineup && goRound === state.round && count === 0;
    // ゴースト用の道は、ラウンドごとに分ける（前のラウンドの様子が混ざらないように）
    const parentLive = useContext(LiveContext);
    const live = useMemo(() => roundLive(parentLive, state.round), [parentLive, state.round]);
    // 挑戦の途中の点（spec.liveScore のゲームだけ）。ラウンドの番号をつけて、前のラウンドのものは使わない
    const [progress, setProgress] = useState<Progress | null>(null);
    const ghosts = useGhosts<Progress>(playing ? progress : null, !!spec.liveScore);
    const onProgress = useCallback((score: number) => setProgress({ round: state.round, score }), [state.round]);
    /** 席 p の、今のラウンドのここまでの点（終わっていれば、その点） */
    const nowOf = (p: number): number => {
      if (!spec.liveScore || !row) return 0;
      const live = p === myPlayer ? progress : ghosts[p];
      return row[p] ?? (live && live.round === state.round && Number.isFinite(live.score) ? Math.max(spec.min, Math.min(spec.max, live.score)) : 0);
    };
    /** 最後に終わったラウンド（ゲームの終わりにも、その絵を並べる） */
    const lastRound = over ? state.rounds - 1 : lineup;

    // 点は、みんなが終わったラウンドの分だけ（今のラウンドの点は、みんなが終わるまで見せない）
    const totals = totalsOf({ ...state, scores: state.scores.slice(0, state.round) });
    return (
      <GameFrame
        className={`challenge ch-${spec.id}`}
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={-1}
        actors={actors}
        scores={totals.map((t, p) => fmt(t + nowOf(p)))}
        unit={spec.unit}
        notes={totals.map((_, i) => (row && row[i] !== null ? "終わった" : undefined))}
        hint="チャレンジ中！"
        countdown={{
          count,
          note: (
            <>
              {state.rounds === 1 ? "1回勝負" : `ラウンド ${state.round + 1} / ${state.rounds}`}
              <small>{spec.howToPlay[0]}</small>
            </>
          ),
        }}
        canResign={!disabled && !over}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      >
        {spec.history && canPlay && !showLineup && <ScoreTable state={state} labels={playerLabels} fmt={fmt} unit={spec.unit} compact />}
        {playing ? (
          <LiveContext.Provider value={live}>
            <Play
              key={state.round}
              seed={roundSeed(state)}
              round={state.round}
              settings={state.settings}
              onProgress={onProgress}
              onDone={(v, shot) => onAction(shot === undefined ? { type: "score", value: v } : { type: "score", value: v, shot })}
            />
          </LiveContext.Provider>
        ) : showLineup && Shot ? (
          <div className="kit-panel kit-center">
            <p className="kit-lead">ラウンド {lineup + 1} の結果</p>
            <Lineup state={state} round={lineup} labels={playerLabels} fmt={fmt} unit={spec.unit} Shot={Shot} />
          </div>
        ) : canPlay ? null : (
          <div className="kit-panel kit-center">
            {over && Shot && lastRound !== null && (
              <Lineup state={state} round={lastRound} labels={playerLabels} fmt={fmt} unit={spec.unit} Shot={Shot} />
            )}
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

/** ほかの人の画面へ送る、挑戦の途中の点 */
interface Progress {
  round: number;
  score: number;
}

/** ゴースト用の道を、ラウンドごとに分ける（送るときにラウンドをつけ、受け取るときは同じラウンドのものだけ） */
function roundLive(parent: LiveChannel | null, round: number): LiveChannel | null {
  if (!parent) return null;
  return {
    send: (d) => parent.send({ r: round, d }),
    subscribe: (fn) =>
      parent.subscribe((seat, data) => {
        const m = data as { r?: unknown; d?: unknown } | null;
        if (m && typeof m === "object" && m.r === round) fn(seat, m.d);
      }),
  };
}

/** あるラウンドの、みんなの結果の絵（名前・点・絵）を並べる */
function Lineup({
  state,
  round,
  labels,
  fmt,
  unit,
  Shot,
}: {
  state: ChallengeState;
  round: number;
  labels: string[];
  fmt: (v: number) => string;
  unit: string;
  Shot: ComponentType<ChallengeShotProps>;
}) {
  const seed = roundSeed(state, round);
  return (
    <ul className={"ch-lineup" + (labels.length > 2 ? " is-many" : "")} aria-label={`ラウンド ${round + 1} のみんなの結果`}>
      {labels.map((l, p) => {
        const v = state.scores[round]?.[p];
        return (
          <li key={p} className={`ch-card seat-c${p}`}>
            <span className="ch-card-name">
              <span className="seat-dot" aria-hidden /> {l}
            </span>
            <span className="ch-shot">
              <Shot shot={shotOf(state, round, p)} seed={seed} round={round} seat={p} />
            </span>
            <span className="ch-card-score">
              {v === null || v === undefined ? "－" : fmt(v)}
              <small>{unit}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ScoreTable({ state, labels, fmt, unit, compact }: { state: ChallengeState; labels: string[]; fmt: (v: number) => string; unit: string; compact?: boolean }) {
  return (
    <table className={"kit-table is-scores" + (compact ? " is-compact" : "")} aria-label="これまでのみんなの結果">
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
            <th>{state.rounds === 1 ? "結果" : `${r + 1}回め`}</th>
            {row.map((x, p) => (
              <td key={p}>{r < state.round ? `${fmt(x ?? 0)}` : r === state.round && x !== null ? "✓" : "－"}</td>
            ))}
          </tr>
        ))}
      </tbody>
      {/* 1回だけのゲームは、合計の行はいらない */}
      {state.rounds > 1 && <tfoot>
        <tr>
          <th>合計</th>
          {/* 合計は、みんなが終わったラウンドの分だけ（今のラウンドの点は、みんなが終わるまで見せない） */}
          {totalsOf({ ...state, scores: state.scores.slice(0, state.round) }).map((t, p) => (
            <td key={p}>
              {fmt(t)}
              <small>{unit}</small>
            </td>
          ))}
        </tr>
      </tfoot>}
    </table>
  );
}

/** チャレンジ型のゲームのモジュール（rules.ts の challengeRules と、中身の Play を合わせる） */
export function challengeGame(
  rules: ReturnType<typeof challengeRules>,
  Play: ComponentType<ChallengePlayProps>,
  Shot?: ComponentType<ChallengeShotProps>,
) {
  const { settings } = rules.spec;
  const Board = makeChallengeBoard(rules.spec, Play, Shot);
  if (!settings) return defineGame({ ...rules, Board });
  const OptionsEditor = ({ options, onChange }: OptionsEditorProps<ChallengeOptions>) => {
    const now = settingsOf(settings, options);
    return (
      <>
        {settings.map((x) => (
          <ChoiceGroup key={x.key} legend={x.legend} choices={x.choices} value={now[x.key]} onChange={(v) => onChange({ ...now, [x.key]: v })} />
        ))}
      </>
    );
  };
  return defineGame({ ...rules, Board, OptionsEditor });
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

/** 1コマごとに onFrame(前のコマからの秒) を呼ぶ（running の間だけ）。onFrame は毎回新しくてよい */
export function useFrame(onFrame: (dt: number) => void, running = true) {
  const fn = useRef(onFrame);
  fn.current = onFrame;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      fn.current(dt);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running]);
}
