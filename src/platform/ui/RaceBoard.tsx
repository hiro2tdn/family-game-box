import { useEffect, useRef, useState, type ComponentType } from "react";
import { raceOver, raceRules, type RaceAction, type RaceState } from "../kit/race";
import { defineGame, type BoardProps } from "../types";
import { useCountdown } from "./Countdown";
import { GameFrame } from "./GameFrame";

/** 結果を見せる時間（ms）。そのあと次のできごとが出る */
export const RACE_REVEAL_MS = 1500;

/**
 * 「早い者勝ち」型のゲームの、できごとの絵（ゲームごとに作る）。
 * - 出ている間（reveal が null）：canAnswer なら onAnswer(答えの番号) を1回だけ呼べる。mine は自分の答え（まだなら undefined、パスは null）
 * - 結果を見せている間（reveal あり）：そのできごとの正しい答えと、みんなの答えを見せる
 */
export interface RaceEventProps {
  /** そのできごとの種（RaceState の eventSeed。結果を見せている間は、そのできごとの種） */
  seed: number;
  event: number;
  canAnswer: boolean;
  onAnswer: (answer: number) => void;
  mine: number | null | undefined;
  reveal: NonNullable<RaceState["last"]> | null;
  labels: string[];
}

/** 「早い者勝ち」型のゲームのモジュール（rules.ts の raceRules と、できごとの絵 Event を合わせる） */
export function raceGame(rules: ReturnType<typeof raceRules>, Event: ComponentType<RaceEventProps>, hint = "早く押した人の勝ち！") {
  const spec = rules.spec;
  function RaceBoard({ state: s, myPlayer, onAction, disabled, playerLabels, onResign }: BoardProps<RaceState, RaceAction>) {
    const over = raceOver(s);
    const myTap = myPlayer !== null ? s.taps[myPlayer] : null;
    const actors = over ? [] : s.taps.flatMap((t, p) => (t === null ? [p] : []));
    // 始めは共通の 3・2・1（まだ何も起きていないときだけ）
    const fresh = s.event === 0 && s.taps.every((t) => t === null);
    const [go, setGo] = useState(!fresh);
    const count = useCountdown("start", fresh && !go && !disabled && myPlayer !== null, () => setGo(true));
    const ready = go || !fresh;

    // できごとを出した時刻（この画面の時計）。前の結果を少し見せてから出す
    const [shown, setShown] = useState<{ event: number; at: number } | null>(null);
    useEffect(() => {
      if (over || !ready) return;
      const delay = s.last && s.last.event === s.event - 1 ? RACE_REVEAL_MS : 0;
      const id = window.setTimeout(() => setShown({ event: s.event, at: performance.now() }), delay);
      return () => window.clearTimeout(id);
    }, [s.event, over, ready]); // eslint-disable-line react-hooks/exhaustive-deps
    const live = !over && shown?.event === s.event;
    const canAnswer = live && !disabled && myPlayer !== null && myTap === null;

    // 1回に1つだけ送る（時間切れ・もう勝てないときのパスと、答えが重ならないように）
    const sent = useRef(-1);
    const send = (answer: number | null, ms: number) => {
      if (sent.current === s.event) return;
      sent.current = s.event;
      onAction({ type: "tap", answer, ms: Math.round(ms) });
    };
    useEffect(() => {
      if (!canAnswer || !shown) return;
      const id = window.setInterval(() => {
        const ms = performance.now() - shown.at;
        const beaten = s.taps.some((t) => t && t.answer !== null && spec.judge(s.eventSeed, s.event, t.answer) && t.ms < ms);
        if (ms >= spec.timeoutMs || beaten) send(null, Math.min(ms, spec.timeoutMs));
      }, 80);
      return () => window.clearInterval(id);
    });

    const last = s.last;
    const revealing = !live && last !== null && (over || last.event === s.event - 1);
    let line = "";
    let sub = "";
    if (revealing && last) {
      line = last.winner === null ? "だれも取れなかった" : `${playerLabels[last.winner]}が取った！`;
      sub = `${last.ms !== null ? `${(last.ms / 1000).toFixed(2)}秒` : ""}${last.wrong.length ? `　お手つき：${last.wrong.map((p) => playerLabels[p]).join("・")}` : ""}`;
    } else if (live) {
      line = myTap === undefined || myTap === null ? "" : myTap.answer === null ? "パス" : "押した！ みんなを待っています";
    }
    const ev = revealing && last ? last.event : Math.min(s.event, s.events - 1);
    return (
      <GameFrame
        className={`race race-${spec.id}`}
        labels={playerLabels}
        myPlayer={myPlayer}
        turn={-1}
        actors={actors}
        scores={s.points}
        unit="点"
        notes={s.taps.map((t) => (!over && live && t !== null ? "押した" : undefined))}
        hint={canAnswer ? hint : "次を待っています"}
        countdown={{ count, note: `${spec.events}回やります。早く正しく押した人に1点` }}
        canResign={!disabled && !over}
        onResign={() => myPlayer !== null && onResign(myPlayer)}
      >
        <p className="kit-sub">
          {Math.min(s.event + 1, s.events)} / {s.events} 回目
        </p>
        <div className={"race-line" + (revealing && last?.winner != null ? ` seat-c${last.winner} is-taken` : "")} aria-live="polite">
          <span className="race-main">{line}</span>
          <span className="race-sub">{sub}</span>
        </div>
        <Event
          seed={revealing && last ? last.eventSeed : s.eventSeed}
          event={ev}
          canAnswer={canAnswer}
          onAnswer={(a) => canAnswer && shown && send(a, performance.now() - shown.at)}
          mine={myTap === null ? undefined : myTap.answer}
          reveal={revealing ? last : null}
          labels={playerLabels}
        />
      </GameFrame>
    );
  }
  return defineGame({ ...rules, Board: RaceBoard });
}
