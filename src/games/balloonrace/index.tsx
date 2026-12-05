import { roundsGame } from "../../platform/ui/RoundsBoard";
import { LEVELS, RANGES, rules } from "./rules";

export const balloonrace = roundsGame(rules, {
  label: (p) => (
    <span>
      {LEVELS[Number(p)]}
      <br />
      <small>風 {RANGES[Number(p)].join("〜")}</small>
    </span>
  ),
  columns: 3,
  hint: () => "ききゅうの高さをえらんでね",
  extra: (s) => {
    const max = Math.max(10, ...s.extra.dist);
    return (
      <div className="kit-panel" style={{ width: "min(100cqw, 340px)", display: "grid", gap: 4 }}>
        {s.extra.dist.map((d, i) => (
          <div key={i} className={`seat-c${i}`} style={{ position: "relative", height: 26, borderBottom: "1px dashed #c9c2a9" }}>
            <svg viewBox="0 0 20 26" width="20" height="26" style={{ position: "absolute", left: `calc(${(d / max) * 88}%)` }} aria-hidden="true">
              <circle cx="10" cy="9" r="8" fill="var(--seat)" stroke="#26324f" strokeWidth="1.2" />
              <path d="M5 15 L8 21 H12 L15 15" fill="none" stroke="#26324f" strokeWidth="1" />
              <rect x="7.5" y="20" width="5" height="5" rx="1" fill="#c99a55" stroke="#26324f" strokeWidth="0.8" />
            </svg>
            <span style={{ position: "absolute", right: 0, top: 4, fontSize: "0.75rem", fontWeight: 700 }}>{d}km</span>
          </div>
        ))}
      </div>
    );
  },
});
