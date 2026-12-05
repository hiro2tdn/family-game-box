import { roundsGame } from "../../platform/ui/RoundsBoard";
import { BUCKETS, ROWS, rules, SLOTS } from "./rules";

const COLORS = ["var(--seat0)", "var(--seat1)", "var(--seat2)", "var(--seat3)"];

export const plinko = roundsGame(rules, {
  label: (p) => `${Number(p) + 1}`,
  columns: 7,
  hint: () => "落とす場所をえらんでね",
  extra: (s) => {
    const X = (x: number) => 7 + x * 14;
    const Y = (r: number) => 8 + r * 11;
    return (
      <svg viewBox={`0 0 ${SLOTS * 14} ${ROWS * 11 + 26}`} style={{ width: "min(100cqw, 340px)", maxHeight: "40cqh", background: "#f3efe2", borderRadius: 10 }}>
        {Array.from({ length: ROWS }, (_, r) => Array.from({ length: SLOTS }, (_, x) => <circle key={`${r}-${x}`} cx={X(x) + (r % 2 ? 0 : 0)} cy={Y(r) + 5} r="1.3" fill="#8f876f" />))}
        {BUCKETS.map((b, x) => (
          <g key={x}>
            <rect x={X(x) - 6.5} y={Y(ROWS) + 2} width="13" height="12" rx="2" fill={b >= 8 ? "#f2c230" : "#fff"} stroke="#26324f" strokeWidth="0.6" />
            <text x={X(x)} y={Y(ROWS) + 11} textAnchor="middle" fontSize="7" fontWeight="700" fill="#26324f">
              {b}
            </text>
          </g>
        ))}
        {s.extra.last?.map((path, i) => (
          <polyline key={i} points={path.map((x, r) => `${X(x) + (i - 1.5) * 1.2},${Y(r)}`).join(" ")} fill="none" stroke={COLORS[i]} strokeWidth="1.4" strokeLinejoin="round" opacity="0.85" />
        ))}
        {Array.from({ length: SLOTS }, (_, x) => (
          <text key={x} x={X(x)} y="5" textAnchor="middle" fontSize="4.5" fill="#26324f">
            {x + 1}
          </text>
        ))}
      </svg>
    );
  },
});
