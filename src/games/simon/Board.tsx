import { useEffect, useRef, useState } from "react";
import { useGhosts } from "../../platform/live";
import type { BoardProps } from "../../platform/types";
import { TimeBar, useClock } from "../../platform/ui/ChallengeBoard";
import { GameFrame, turnFrame } from "../../platform/ui/GameFrame";
import { correctCount, isOver, LIVES, PADS, timeOf, type SimonAction, type SimonState } from "./rules";
import "./style.css";

const PAD_COLORS = ["#d4463c", "#3f7fc8", "#e0b000", "#3a9a5c"];
const PAD_NAMES = ["赤", "青", "黄", "緑"];

export function Board({ state, myPlayer, onAction, onResign, disabled, playerLabels }: BoardProps<SimonState, SimonAction>) {
  const over = isOver(state);
  const { myTurn, frame } = turnFrame({ myPlayer, disabled, playerLabels, onResign }, over ? -1 : state.turn);
  const key = `${state.seq.length}:${state.lives.join("")}:${state.turn}`;
  return (
    <GameFrame
      className="simon"
      {...frame}
      scores={state.lives.map((l) => "●".repeat(l) + "○".repeat(LIVES - l))}
      notes={state.lives.map((l) => (l === 0 ? "脱落" : undefined))}
      hint="順番を押して、1つ足す"
    >
      <Turn key={key} turnKey={key} state={state} myTurn={myTurn} over={over} onAction={onAction} labels={playerLabels} />
    </GameFrame>
  );
}

function Turn({
  turnKey,
  state,
  myTurn,
  over,
  onAction,
  labels,
}: {
  turnKey: string;
  state: SimonState;
  myTurn: boolean;
  over: boolean;
  onAction: (a: SimonAction) => void;
  labels: string[];
}) {
  const len = state.seq.length;
  const [inputs, setInputs] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const sent = useRef(false);
  const t = useClock(myTurn && !over);
  const limit = timeOf(len);
  const send = (xs: number[]) => {
    if (sent.current) return;
    sent.current = true;
    window.setTimeout(() => onAction({ type: "play", inputs: xs }), 350);
  };
  useEffect(() => {
    if (myTurn && !over && t >= limit) send(inputs);
  });
  const flash = (p: number) => {
    setLit(p);
    window.setTimeout(() => setLit((x) => (x === p ? null : x)), 220);
  };
  const press = (p: number) => {
    if (!myTurn || over || sent.current) return;
    flash(p);
    const xs = [...inputs, p];
    setInputs(xs);
    // 間違えたら、その場でおしまい。全部押して1つ足したら送る
    if (correctCount(state.seq, xs) < Math.min(xs.length, len) || xs.length === len + 1) send(xs);
  };
  // 番の人の押したボタンを、ほかの人の画面でも光らせる
  const ghosts = useGhosts<{ key: string; n: number; last: number }>(myTurn && inputs.length > 0 ? { key: turnKey, n: inputs.length, last: inputs[inputs.length - 1] } : null);
  const g = ghosts[state.turn];
  const seen = useRef(0);
  useEffect(() => {
    if (myTurn || !g || g.key !== turnKey || g.n <= seen.current || typeof g.last !== "number") return;
    seen.current = g.n;
    flash(g.last);
  }, [g, myTurn, turnKey]);
  const watched = !myTurn && g && g.key === turnKey ? g.n : 0;
  const done = myTurn ? inputs.length : watched;

  const last = state.last;
  let msg: string;
  if (over) msg = `順番の長さ ${len}個`;
  else if (myTurn) msg = inputs.length < len ? `順番を押してね（${inputs.length} / ${len}）` : "好きなボタンを1つ足してね";
  else if (last && !last.ok) msg = `${labels[last.seat]}が間違えた！ ${state.lives[last.seat] === 0 ? "脱落" : "ミス1つ"}`;
  else if (last && last.added !== null) msg = `${labels[last.seat]}が「${PAD_NAMES[last.added]}」を足した`;
  else msg = `${labels[state.turn]}の番`;
  return (
    <>
      <p className="kit-big">
        {len}
        <small style={{ fontSize: "1rem" }}>個</small>
      </p>
      <div className="sm-dots" aria-label={`${done}個押した`}>
        {Array.from({ length: Math.min(len + 1, 31) }, (_, k) => (
          <span key={k} className={"sm-dot" + (k < done ? " is-done" : "")} />
        )).slice(-20)}
      </div>
      <p className="kit-lead" aria-live="polite">
        {msg}
      </p>
      <div className="sm-pads">
        {PAD_COLORS.map((c, p) => (
          <button
            key={p}
            type="button"
            className={"sm-pad" + (lit === p ? " is-lit" : "")}
            style={{ backgroundColor: c }}
            disabled={!myTurn || over}
            onPointerDown={() => press(p)}
            aria-label={PAD_NAMES[p]}
          />
        )).slice(0, PADS)}
      </div>
      <div className="sm-ctl" style={myTurn && !over ? undefined : { visibility: "hidden" }}>
        <TimeBar left={limit - t} total={limit} />
      </div>
    </>
  );
}
