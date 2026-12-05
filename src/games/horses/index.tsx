import { roundsGame } from "../../platform/ui/RoundsBoard";
import { GOAL, HORSES, rules, WIN_POINTS } from "./rules";

const COLORS = ["#d4463c", "#3f7fc8", "#e0b020", "#3a9a5c"];

function Horse({ h, size = 22 }: { h: number; size?: number }) {
  return (
    <svg viewBox="0 0 40 30" width={size * 1.33} height={size} aria-hidden="true">
      <path d="M6 14 Q8 8 18 9 L28 9 L32 3 L37 6 L34 12 Q34 18 28 18 L12 18 Q8 18 6 14z" fill={COLORS[h]} stroke="#26324f" strokeWidth="1.5" />
      <path d="M12 18 L10 27 M16 18 L16 27 M26 18 L26 27 M30 17 L32 27" stroke="#26324f" strokeWidth="2" strokeLinecap="round" />
      <circle cx="33" cy="7" r="1" fill="#26324f" />
    </svg>
  );
}

export const horses = roundsGame(rules, {
  label: (p) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <Horse h={Number(p)} /> {HORSES[Number(p)]}
    </span>
  ),
  columns: 2,
  hint: () => "1着になるうまをえらんでね",
  extra: (s) => {
    const last = s.extra.lastRace?.[s.extra.lastRace.length - 1];
    return (
      <div className="kit-table-area" style={{ width: "min(100cqw, 360px)", boxSizing: "border-box", alignSelf: "center" }}>
        <p className="kit-sub">{last ? "前のレースのゴール" : "スタート"}</p>
        {HORSES.map((name, h) => (
          <div key={h} style={{ display: "flex", alignItems: "center", gap: 4, height: 26, width: "100%" }}>
            <span style={{ width: "5.6em", fontSize: "0.75rem", color: "#fff", whiteSpace: "nowrap" }}>
              {name} {WIN_POINTS[h]}点
            </span>
            <div style={{ flex: 1, position: "relative", height: 22, borderBottom: "1px dashed #ffffff66" }}>
              <span style={{ position: "absolute", left: `calc(${(Math.min(last?.[h] ?? 0, GOAL) / GOAL) * 85}%)`, bottom: 0 }}>
                <Horse h={h} />
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  },
});
