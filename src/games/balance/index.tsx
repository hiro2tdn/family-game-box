import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { quizPlay } from "../../platform/ui/QuizPlay";
import { questionsOf, rules, SHAPES, TIME } from "./rules";

const COLORS = ["#d4463c", "#3a9a5c", "#3f7fc8"];
function Shape({ s, x, y }: { s: number; x: number; y: number }) {
  if (s === 0) return <circle cx={x} cy={y - 5} r="5" fill={COLORS[0]} stroke="#26324f" strokeWidth="1" />;
  if (s === 1) return <path d={`M${x} ${y - 10} L${x + 5.5} ${y} H${x - 5.5}z`} fill={COLORS[1]} stroke="#26324f" strokeWidth="1" />;
  return <rect x={x - 5} y={y - 10} width="10" height="10" fill={COLORS[2]} stroke="#26324f" strokeWidth="1" />;
}
/** てんびんの絵（tilt：-1 左が下、0 つりあい、1 右が下。null は「？」） */
function Scale({ left, right, tilt, w = 150 }: { left: number[]; right: number[]; tilt: number | null; w?: number }) {
  const a = (tilt ?? 0) * 8;
  return (
    <svg viewBox="0 0 100 46" width={w} aria-label={`左 ${left.map((s) => SHAPES[s]).join("・")}、右 ${right.map((s) => SHAPES[s]).join("・")}`}>
      <path d="M50 18 L44 44 H56z" fill="#c99a55" stroke="#26324f" strokeWidth="1" />
      <g transform={`rotate(${-a} 50 18)`}>
        <rect x="8" y="16.5" width="84" height="3" rx="1.5" fill="#7a4a1e" />
        {left.map((s, k) => <Shape key={k} s={s} x={22 - (left.length - 1) * 6 + k * 12} y={16.5} />)}
        {right.map((s, k) => <Shape key={k} s={s} x={78 - (right.length - 1) * 6 + k * 12} y={16.5} />)}
      </g>
      {tilt === null && <text x="50" y="12" textAnchor="middle" fontSize="10" fontWeight="700" fill="#d4463c">？</text>}
    </svg>
  );
}

const Play = quizPlay({
  time: TIME,
  questionsOf,
  view: (q) => ({
    prompt: (
      <div style={{ display: "grid", justifyItems: "center", gap: 2 }}>
        <div style={{ display: "flex", gap: 4 }}>
          {q.hints.map(([l, r], k) => <Scale key={k} left={l} right={r} tilt={0} w={165} />)}
        </div>
        <Scale left={q.left} right={q.right} tilt={null} w={220} />
      </div>
    ),
    choices: [
      { key: "left", ok: q.answer === "left", label: "左がおもい" },
      { key: "same", ok: q.answer === "same", label: "つりあう" },
      { key: "right", ok: q.answer === "right", label: "右がおもい" },
    ],
  }),
});
export const balance = challengeGame(rules, Play);
