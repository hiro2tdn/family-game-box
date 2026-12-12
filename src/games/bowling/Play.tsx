import { useEffect, useRef, useState } from "react";
import { useClock, type ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { BALL_R, FRAMES, knock, PIN_R, PINS } from "./rules";

const W = 100;
const H = 110;
type Phase = "aim" | "power" | "roll" | "show";

export function Play({ onDone }: ChallengePlayProps) {
  const [frame, setFrame] = useState(0);
  const [throwNo, setThrowNo] = useState(0);
  const [standing, setStanding] = useState(() => PINS.map(() => true));
  const [phase, setPhase] = useState<Phase>("aim");
  const [aim, setAim] = useState(0);
  const [power, setPower] = useState(0);
  const [total, setTotal] = useState(0);
  const [msg, setMsg] = useState("");
  const t = useClock(phase === "aim" || phase === "power" || phase === "roll");
  const phaseAt = useRef(0);
  const sent = useRef(false);
  const swing = Math.sin((t - phaseAt.current) * 2.2);
  const gauge = (Math.sin((t - phaseAt.current) * 3.1 - Math.PI / 2) + 1) / 2;
  const rollT = Math.min(1, (t - phaseAt.current) / 0.9);
  useEffect(() => {
    if (phase === "roll" && rollT >= 1) {
      const after = knock(standing, aim, power);
      const fell = standing.filter(Boolean).length - after.filter(Boolean).length;
      const allDown = after.every((s) => !s);
      const bonus = allDown ? (throwNo === 0 ? 5 : 2) : 0;
      setTotal((x) => x + fell + bonus);
      setStanding(after);
      setMsg(allDown ? (throwNo === 0 ? "ストライク！ +5" : "スペア！ +2") : `${fell}本たおれた`);
      setPhase("show");
    }
  }, [phase, rollT]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== "show") return;
    const id = setTimeout(() => {
      const frameDone = throwNo === 1 || standing.every((s) => !s);
      if (frameDone) {
        if (frame + 1 >= FRAMES) {
          if (!sent.current) {
            sent.current = true;
            onDone(total);
          }
          return;
        }
        setFrame(frame + 1);
        setThrowNo(0);
        setStanding(PINS.map(() => true));
      } else setThrowNo(1);
      setMsg("");
      setPhase("aim");
    }, 1200);
    return () => clearTimeout(id);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = () => {
    if (phase === "aim") {
      setAim(swing);
      phaseAt.current = t;
      setPhase("power");
    } else if (phase === "power") {
      setPower(gauge);
      phaseAt.current = t;
      setPhase("roll");
    }
  };
  // ボール：手前から奥へ
  const ballY = phase === "roll" ? 100 - rollT * 95 : 100;
  const curAim = phase === "aim" ? swing : aim;
  const ballX = 50 + curAim * (100 - ballY) * 0.42;
  return (
    <>
      <p className="kit-sub">
        {frame + 1} / {FRAMES} 回め・{throwNo + 1}投め　合計 {total}本
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ height: "70cqh", maxWidth: "92cqw", touchAction: "manipulation" }} onPointerDown={tap} role="button" aria-label="止める">
        <rect x="18" y="0" width="64" height={H} fill="#e8c98f" />
        <rect x="14" y="0" width="4" height={H} fill="#8f876f" />
        <rect x="82" y="0" width="4" height={H} fill="#8f876f" />
        {PINS.map(([x, y], i) =>
          standing[i] ? (
            <g key={i}>
              <ellipse cx={x} cy={y + 1} rx={PIN_R} ry={PIN_R * 1.3} fill="rgba(0,0,0,0.18)" />
              <ellipse cx={x} cy={y} rx={PIN_R} ry={PIN_R * 1.3} fill="#fff" stroke="#d4463c" strokeWidth="0.8" />
              <ellipse cx={x} cy={y} rx={PIN_R} ry={PIN_R * 1.3} fill="url(#g-ball)" />
            </g>
          ) : null,
        )}
        {(phase === "aim" || phase === "power") && <line x1="50" y1="100" x2={50 + curAim * 60 * 0.42} y2="40" stroke="#26324f" strokeWidth="0.8" strokeDasharray="2 2" />}
        {phase !== "show" && (
          <g>
            <circle cx={ballX} cy={ballY} r={BALL_R} fill="#3f7fc8" stroke="#26324f" strokeWidth="0.8" />
            <circle cx={ballX} cy={ballY} r={BALL_R} fill="url(#g-ball)" />
          </g>
        )}
        {phase === "power" && (
          <g>
            <rect x="88" y="40" width="8" height="60" rx="2" fill="#fff" stroke="#26324f" strokeWidth="0.6" />
            <rect x="88" y={40 + 60 * (1 - gauge)} width="8" height={60 * gauge} rx="2" fill="#ec9a22" />
          </g>
        )}
        {msg && (
          <text x="50" y="62" textAnchor="middle" fontSize="8" fontWeight="700" fill="#d4463c">
            {msg}
          </text>
        )}
      </svg>
      <button type="button" className="kit-btn is-primary is-big" style={{ minWidth: 200 }} onPointerDown={tap} disabled={phase !== "aim" && phase !== "power"}>
        {phase === "aim" ? "向きを決める" : phase === "power" ? "強さを決める" : "…"}
      </button>
    </>
  );
}
