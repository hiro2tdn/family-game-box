import { Die } from "../../platform/ui/Die";
import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rollOf, rules, SLOTS } from "./rules";

export const rollwrite = roundsGame(rules, {
  label: (p) => `${Number(p) + 1}`,
  columns: SLOTS,
  hint: () => "書くマスをえらんでね",
  extra: (s, me) => {
    const roll = s.round < s.rounds ? rollOf(s.seed, s.round) : null;
    return (
      <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
        {roll && (
          <div className="kit-row" style={{ gap: 8 }}>
            <Die value={roll[0]} />
            <Die value={roll[1]} />
            <span className="kit-big">＝{roll[0] + roll[1]}</span>
          </div>
        )}
        {s.extra.sheets.map((sh, i) => (
          <div key={i} className={`seat-c${i}`} style={{ display: "flex", gap: 2, alignItems: "center", opacity: i === me ? 1 : 0.75 }}>
            <span className="seat-dot" style={{ display: "inline-block", width: 9, height: 9, marginRight: 3 }} />
            {sh.map((v, k) => (
              <span key={k} style={{ width: i === me ? 34 : 22, height: i === me ? 34 : 22, display: "grid", placeItems: "center", background: "#fff", border: "2px solid #26324f", borderRadius: 5, fontWeight: 700, fontSize: i === me ? "1rem" : "0.7rem" }}>
                {v ?? (i === me ? <small style={{ color: "#bbb" }}>{k + 1}</small> : "")}
              </span>
            ))}
          </div>
        ))}
      </div>
    );
  },
});
