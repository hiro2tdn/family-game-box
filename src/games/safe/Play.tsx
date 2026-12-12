import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { TimeBar, useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { cluesOf, DIAL, DIGITS, HOLD, numberAt, TIME } from "./rules";
import "./style.css";

/** ダイヤルの真ん中と半径（絵の中） */
const C = 120;
const R = 100;

/** 角度の差（-180〜180） */
const diff = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;
const deg = (y: number, x: number) => (Math.atan2(y, x) * 180) / Math.PI;

export function Play({ seed, round, onDone }: ChallengePlayProps) {
  const clues = useMemo(() => cluesOf(seed, round), [seed, round]);
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const sim = useRef({ t: 0, dial: 0, solved: 0, hold: 0, over: false });
  const [view, setView] = useState({ t: 0, dial: 0, solved: 0, hold: 0 });
  const [result, setResult] = useState<number | null>(null);

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t += dt;
    if (numberAt(s.dial) === clues[s.solved].answer) {
      s.hold += dt;
      if (s.hold >= HOLD) {
        s.solved++;
        s.hold = 0;
      }
    } else s.hold = 0;
    let end: number | null = null;
    if (s.solved >= DIGITS) end = Math.round(s.t * 10) / 10;
    else if (s.t >= TIME) end = TIME;
    setView({ t: s.t, dial: s.dial, solved: s.solved, hold: s.hold });
    if (end !== null) {
      s.over = true;
      setResult(end);
      setTimeout(() => onDone(end), 1500);
    }
  }, result === null);

  /** ダイヤルの真ん中（画面の場所） */
  const center = () => {
    const r = stage.current!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const onDown = (e: RPointerEvent) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: RPointerEvent) => {
    const ps = pointers.current;
    const old = ps.get(e.pointerId);
    if (!old || sim.current.over) return;
    const now = { x: e.clientX, y: e.clientY };
    let turn = 0;
    if (ps.size >= 2) {
      // 2本の指：2本を結ぶ線の向きが変わった分だけ回す
      const other = [...ps.entries()].find(([id]) => id !== e.pointerId)![1];
      turn = diff(deg(now.y - other.y, now.x - other.x), deg(old.y - other.y, old.x - other.x));
    } else {
      // 1本の指：ダイヤルの真ん中のまわりを回った分だけ
      const c = center();
      if (Math.hypot(now.x - c.x, now.y - c.y) > 12) turn = diff(deg(now.y - c.y, now.x - c.x), deg(old.y - c.y, old.x - c.x));
    }
    sim.current.dial += turn;
    ps.set(e.pointerId, now);
  };
  const onUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  const current = numberAt(view.dial);
  const opened = result !== null && view.solved >= DIGITS;
  return (
    <>
      <TimeBar left={TIME - view.t} total={TIME} />
      <div className="sf-clues">
        {clues.map((c, i) => (
          <div key={i} className={"sf-clue" + (i === view.solved && result === null ? " is-now" : "") + (i < view.solved ? " is-done" : "")}>
            <small>{i + 1}つめ</small>
            <span>{i <= view.solved || result !== null ? c.text : "？"}</span>
            <strong>{i < view.solved ? c.answer : "－"}</strong>
          </div>
        ))}
      </div>
      <div
        ref={stage}
        className="sf-stage"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 240 250" aria-label={`ダイヤル ${current}`}>
          <path d={`M${C - 10} 2 h20 l-10 14 z`} fill="var(--alert)" />
          <g transform={`translate(0 10) rotate(${view.dial} ${C} ${C})`}>
            <circle cx={C} cy={C} r={R} fill="#3a4660" stroke="var(--ink)" strokeWidth="4" />
            {Array.from({ length: DIAL }, (_, k) => {
              const a = ((k * 360) / DIAL - 90) * (Math.PI / 180);
              const big = k % 5 === 0;
              const r1 = R - 4;
              const r2 = R - (big ? 16 : 10);
              return (
                <g key={k}>
                  <line x1={C + r1 * Math.cos(a)} y1={C + r1 * Math.sin(a)} x2={C + r2 * Math.cos(a)} y2={C + r2 * Math.sin(a)} stroke="#fff" strokeWidth={big ? 3 : 1.5} />
                  {big && (
                    <text x={C + (R - 30) * Math.cos(a)} y={C + (R - 30) * Math.sin(a) + 5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#fff" transform={`rotate(${(k * 360) / DIAL} ${C + (R - 30) * Math.cos(a)} ${C + (R - 30) * Math.sin(a)})`}>
                      {k}
                    </text>
                  )}
                </g>
              );
            })}
            <circle cx={C} cy={C} r={R * 0.42} fill="#56637f" stroke="#2a3348" strokeWidth="3" />
            <rect x={C - 6} y={C - R * 0.4} width="12" height={R * 0.8} rx="5" fill="#2a3348" />
          </g>
          <text x={C} y={C + 16} textAnchor="middle" fontSize="34" fontWeight="bold" fill={view.hold > 0 ? "#9ff5c4" : "#fff"}>
            {current}
          </text>
        </svg>
      </div>
      <p className="kit-msg">
        {result !== null ? (opened ? `開いた！ ${result.toFixed(1)}秒` : "時間切れ") : view.hold > 0 ? "そのまま…" : "指でひねって、答えに合わせよう"}
      </p>
    </>
  );
}
