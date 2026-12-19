import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { BoardProps } from "../../platform/types";
import { GameFrame } from "../../platform/ui/GameFrame";
import { drawerOf, drawsTotal, MAX_POINTS, phaseOf, ROUNDS, SIZE, type FakeAction, type FakeState } from "./rules";
import "./style.css";

/** 点を足す間（これより近い点は足さない） */
const MIN_STEP = 10;

/** 点がふえすぎたら、1つおきに間引く */
const thin = (p: number[]) => (p.length / 2 > MAX_POINTS ? p.filter((_, i) => Math.floor(i / 2) % 2 === 0 || i >= p.length - 2) : p);

const toPath = (p: number[]) => {
  if (p.length === 2) return `M${p[0]} ${p[1]} l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += ` L${p[i]} ${p[i + 1]}`;
  return d;
};

export function Board({ state: s, myPlayer, onAction, onResign, disabled, playerLabels, held = [] }: BoardProps<FakeState, FakeAction>) {
  const phase = phaseOf(s);
  const turn = phase === "draw" ? drawerOf(s) : phase === "guess" ? s.fake : -1;
  const me = myPlayer ?? -1;
  const myDraw = !disabled && phase === "draw" && turn === me;
  const iAmFake = me >= 0 && me === s.fake;
  const svgRef = useRef<SVGSVGElement>(null);
  /** かいている途中・かきおえた（まだ送っていない）線 */
  const [pending, setPending] = useState<number[] | null>(null);
  const drawing = useRef(false);
  // 番が変わったら、かきかけの線は消す
  useEffect(() => setPending(null), [s.strokes.length]);

  const at = (e: RPointerEvent): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    const k = (v: number) => Math.max(0, Math.min(SIZE, Math.round(v)));
    return [k(((e.clientX - r.left) / r.width) * SIZE), k(((e.clientY - r.top) / r.height) * SIZE)];
  };
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (!myDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    setPending(at(e));
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    const [x, y] = at(e);
    setPending((p) => {
      if (!p) return [x, y];
      const lx = p[p.length - 2];
      const ly = p[p.length - 1];
      return Math.hypot(x - lx, y - ly) < MIN_STEP ? p : thin([...p, x, y]);
    });
  };
  const up = () => {
    drawing.current = false;
  };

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
        ? "にせものだと思う人を選ぶ"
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
            <strong>{playerLabels[me]}はにせもの！</strong>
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
        ref={svgRef}
        className={"fa-paper" + (myDraw ? " can" : "")}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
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
              <p className="kit-lead">にせものはだれ？</p>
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
            <p className="kit-lead">にせものは{playerLabels[s.fake]}！ お題を当てられたら逆転されちゃう…</p>
          )}
        </div>
      )}
    </GameFrame>
  );
}
