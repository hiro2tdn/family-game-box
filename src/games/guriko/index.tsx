import { roundsGame } from "../../platform/ui/RoundsBoard";
import { GOAL, HAND_NAMES, STEPS, rules, type Hand } from "./rules";
import "./style.css";

/** 階段（左下から右上へ GOAL 段）。席ごとのコマを今の段に置く */
function Stairs({ pos, labels }: { pos: number[]; labels: string[] }) {
  const W = 320;
  const H = 170;
  const dx = (W - 40) / GOAL;
  const dy = (H - 40) / GOAL;
  const x = (i: number) => 20 + i * dx;
  const y = (i: number) => H - 14 - i * dy;
  let d = `M ${x(0)} ${H - 6}`;
  for (let i = 0; i <= GOAL; i++) d += ` L ${x(i)} ${y(i)} L ${x(i) + dx} ${y(i)}`;
  d += ` L ${x(GOAL) + dx} ${H - 6} Z`;
  return (
    <svg className="gr-stairs" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={pos.map((p, i) => `${labels[i]} ${p}段`).join("、")}>
      <path d={d} fill="#f3e3c3" stroke="#26324f" strokeWidth={1.5} strokeLinejoin="round" />
      {[10, 20].map((k) => (
        <text key={k} x={x(k) + dx / 2} y={y(k) + 12} className="gr-mark" textAnchor="middle">
          {k}
        </text>
      ))}
      <g transform={`translate(${x(GOAL) + dx / 2} ${y(GOAL) - 4})`}>
        <line x1={0} y1={0} x2={0} y2={-22} stroke="#26324f" strokeWidth={1.5} />
        <path d="M 0 -22 L 14 -17 L 0 -12 Z" fill="#e0b000" stroke="#26324f" strokeWidth={1.2} />
      </g>
      {pos.map((p, i) => {
        // 同じ段のコマは上に重ねる
        const k = pos.slice(0, i).filter((q) => q === p).length;
        return <circle key={i} className={`seat-c${i} gr-piece`} cx={x(p) + dx / 2} cy={y(p) - 6 - k * 10} r={5.5} />;
      })}
    </svg>
  );
}

export const guriko = roundsGame(rules, {
  label: (p) => (
    <span className="gr-hand">
      {HAND_NAMES[p as Hand]}
      <small>{STEPS[p as Hand]}段</small>
    </span>
  ),
  columns: 3,
  hint: () => "出す手を選んでね",
  extra: (s, _me, labels) => (
    <div className="gr-area">
      <Stairs pos={s.scores} labels={labels} />
      <p className="kit-sub">{GOAL}段に着いたら勝ち</p>
    </div>
  ),
});
