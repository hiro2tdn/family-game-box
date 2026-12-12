import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useFrame, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { FIELD, NEXT_DELAY, PRESS_TIME, RADIUS, SPOTS, spotsOf } from "./rules";
import "./style.css";

const COLORS = ["#f0605a", "#4f9be8", "#f4c93c", "#5cc98a", "#b07ad9"];
/** 押すとき、丸の少し外でも押さえたことにする（倍） */
const HIT = 1.3;
/** 押さえたあと、丸の真ん中からこれだけ（絵の中のきょり）ずれたら離したことにする */
const SLIP = RADIUS * 2.2;

type End = "lift" | "slip" | "late" | "all";
const END_TEXT: Record<End, string> = { lift: "指が離れた！", slip: "指がずれた！", late: "間に合わなかった！", all: "全部押さえた！" };

export function Play({ seed, onDone }: ChallengePlayProps) {
  const spots = useMemo(() => spotsOf(seed), [seed]);
  const svgRef = useRef<SVGSVGElement>(null);
  /** 丸ごとの、押さえている指（まだなら null） */
  const held = useRef<(number | null)[]>(Array(SPOTS).fill(null));
  const sim = useRef({ t: 0, shownAt: 0, count: 0, over: false });
  const [view, setView] = useState({ count: 0, shown: true, left: PRESS_TIME });
  const [end, setEnd] = useState<End | null>(null);

  const finish = (why: End) => {
    const s = sim.current;
    if (s.over) return;
    s.over = true;
    setEnd(why);
    setView((v) => ({ ...v, count: s.count }));
    setTimeout(() => onDone(s.count), 1500);
  };

  useFrame((dt) => {
    const s = sim.current;
    if (s.over) return;
    s.t += dt;
    const shown = s.t >= s.shownAt;
    const left = PRESS_TIME - (s.t - s.shownAt);
    if (shown && left <= 0) finish("late");
    setView({ count: s.count, shown, left: Math.max(0, Math.min(PRESS_TIME, left)) });
  }, end === null);

  /** 画面の場所から、絵の中の場所へ */
  const toField = (x: number, y: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((x - r.left) / r.width) * FIELD.w, y: ((y - r.top) / r.height) * FIELD.h };
  };

  // 指を離した・ずらしたかは、画面のどこでも見る（丸の外へ動いた指も）
  useEffect(() => {
    const spotOf = (id: number) => held.current.indexOf(id);
    const up = (e: PointerEvent) => {
      if (spotOf(e.pointerId) >= 0) finish("lift");
    };
    const move = (e: PointerEvent) => {
      const i = spotOf(e.pointerId);
      if (i < 0 || !svgRef.current) return;
      const p = toField(e.clientX, e.clientY);
      if (Math.hypot(p.x - spots[i].x, p.y - spots[i].y) > SLIP) finish("slip");
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("pointermove", move);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 丸の場所はラウンドの中で変わらない
  }, [spots]);

  const down = (e: RPointerEvent) => {
    const s = sim.current;
    if (s.over || s.t < s.shownAt || s.count >= SPOTS) return;
    e.preventDefault();
    const p = toField(e.clientX, e.clientY);
    const target = spots[s.count];
    if (Math.hypot(p.x - target.x, p.y - target.y) > RADIUS * HIT) return;
    held.current[s.count] = e.pointerId;
    s.count++;
    if (s.count >= SPOTS) {
      setView((v) => ({ ...v, count: s.count }));
      finish("all");
      return;
    }
    s.shownAt = s.t + NEXT_DELAY;
  };

  const ring = 2 * Math.PI * (RADIUS + 7);
  return (
    <>
      <p className="tw-count">
        押さえた丸 <strong>{view.count}</strong> / {SPOTS}
      </p>
      <svg
        ref={svgRef}
        className="tw-stage"
        viewBox={`0 0 ${FIELD.w} ${FIELD.h}`}
        onPointerDown={down}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={`押さえた丸 ${view.count}個`}
      >
        <rect width={FIELD.w} height={FIELD.h} rx="16" fill="#fff8e6" />
        {spots.map((p, i) => {
          const isHeld = i < view.count;
          const isNow = i === view.count && view.shown && end === null;
          if (!isHeld && !isNow) return null;
          return (
            <g key={i}>
              {isNow && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={RADIUS + 7}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth="4"
                  strokeDasharray={ring}
                  strokeDashoffset={ring * (1 - view.left / PRESS_TIME)}
                  transform={`rotate(-90 ${p.x} ${p.y})`}
                />
              )}
              <circle cx={p.x} cy={p.y} r={RADIUS} fill={COLORS[i % COLORS.length]} stroke="var(--ink)" strokeWidth="3" opacity={isHeld ? 0.55 : 1} />
              <text x={p.x} y={p.y + 7} textAnchor="middle" fontSize="20" fontWeight="bold" fill="#fff">
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="kit-msg">{end ? `${END_TEXT[end]} ${view.count}個` : view.count === 0 ? "丸を指で押さえてね" : "指は離さないで！"}</p>
    </>
  );
}
