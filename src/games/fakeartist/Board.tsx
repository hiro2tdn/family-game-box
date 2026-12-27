import { useEffect } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { toPath, usePen } from "../../platform/ui/usePen";
import { drawerOf, drawsTotal, MAX_POINTS, phaseOf, ROUNDS, SIZE, type FakeAction, type FakeState } from "./rules";
import "./style.css";

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<FakeState, FakeAction>) {
  const phase = phaseOf(s);
  const turn = phase === "draw" ? drawerOf(s) : phase === "guess" ? s.fake : -1;
  const me = myPlayer ?? -1;
  const myDraw = !disabled && phase === "draw" && turn === me;
  const iAmFake = me >= 0 && me === s.fake;
  // かいている途中・かきおえた（まだ送っていない）線は pending
  const { pending, setPending, drawing, penProps } = usePen({ size: SIZE, maxPoints: MAX_POINTS, canDraw: myDraw });
  // 番が変わったら、かきかけの線は消す
  useEffect(() => setPending(null), [s.strokes.length, setPending]);

  const voted = me >= 0 && s.votes[me] >= 0;
  // 選んだ人（ほかの人は、サーバーが預かっている人。だれを選んだかは、みんなが選ぶまで見えない）
  const votedBy = s.votes.map((v, i) => v >= 0 || held.includes(i));
  const votedCount = votedBy.filter(Boolean).length;
  const round = Math.min(ROUNDS, Math.floor(s.strokes.length / s.players) + 1);
  const notes = s.votes.map((_v, i) => (phase === "vote" ? (votedBy[i] ? "選んだ" : "考え中") : i === s.fake && phase === "guess" ? "お題を考え中" : undefined));

  const hint =
    phase === "draw"
      ? pending && !drawing.current
        ? "この線でよければ「この線でOK」"
        : "絵の上を指でなぞって、線を1本かく"
      : phase === "vote"
        ? "スパイだと思う人を選ぶ"
        : "お題を当てよう";

  return (
    <GameFrame
      className="fakeartist"
      labels={playerLabels}
      myPlayer={myPlayer}
      turn={phase === "draw" || phase === "guess" ? turn : -1}
      actors={phase === "vote" ? votedBy.flatMap((v, i) => (v ? [] : [i])) : undefined}
      notes={notes}
      hint={hint}
      canResign={false}
      onResign={() => myPlayer !== null && onResign(myPlayer)}
    >
      <div className={"fa-role" + (iAmFake ? " is-fake" : "")}>
        {iAmFake ? (
          <>
            <strong>{playerLabels[me]}はスパイ！</strong>
            <span>
              テーマは「{s.theme}」。お題は知らないけど、知っているふりをしてかこう
            </span>
          </>
        ) : (
          <>
            <span>お題（{s.theme}）</span>
            <strong>{s.word}</strong>
          </>
        )}
      </div>

      <svg
        {...penProps}
        className={"fa-paper" + (myDraw ? " can" : "")}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label="みんなの絵"
      >
        {s.strokes.map((st, k) => (
          <path key={k} className={`fa-line seat-c${st.seat}` + (k === s.strokes.length - 1 ? " is-last" : "")} d={toPath(st.points)} />
        ))}
        {pending && <path className={`fa-line is-pending seat-c${me}`} d={toPath(pending)} />}
      </svg>

      {phase === "draw" && (
        <div className="fa-actions">
          {myDraw ? (
            <>
              <button type="button" className="kit-btn" disabled={!pending} onClick={() => setPending(null)}>
                かきなおす
              </button>
              <button type="button" className="kit-btn is-primary" disabled={!pending || pending.length < 2} onClick={() => pending && onAction({ type: "stroke", points: pending })}>
                この線でOK
              </button>
            </>
          ) : (
            <p className="kit-msg">
              {ROUNDS}周の{round}周め（{s.strokes.length}/{drawsTotal(s)}本）・{playerLabels[turn]}がかいています
            </p>
          )}
        </div>
      )}

      {phase === "vote" && (
        <div className="kit-panel kit-center">
          {voted || disabled ? (
            <p className="kit-lead">
              ほかの人を待っています（{votedCount}/{s.players}）
            </p>
          ) : (
            <>
              <p className="kit-lead">スパイはだれ？</p>
              <div className="kit-row">
                {Array.from({ length: s.players }, (_, i) => i)
                  .filter((i) => i !== me)
                  .map((i) => (
                    <button key={i} type="button" className={`kit-btn seat-btn seat-c${i}`} onClick={() => onAction({ type: "vote", seat: i })}>
                      {playerLabels[i]}
                    </button>
                  ))}
              </div>
            </>
          )}
        </div>
      )}

      {phase === "guess" && (
        <div className="kit-panel kit-center">
          {iAmFake && !disabled ? (
            <>
              <p className="kit-lead">つかまった！ でもお題を当てれば逆転だ。お題はどれ？</p>
              <div className="fa-guess">
                {s.choices.map((w) => (
                  <button key={w} type="button" className="kit-btn" onClick={() => onAction({ type: "guess", word: w })}>
                    {w}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="kit-lead">スパイは{playerLabels[s.fake]}！ お題を当てられたら逆転されちゃう…</p>
          )}
        </div>
      )}
    </GameFrame>
  );
}
