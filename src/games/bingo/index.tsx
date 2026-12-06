import { roundsGame } from "../../platform/ui/RoundsBoard";
import { N, rules } from "./rules";

function Card({ nums, called, size }: { nums: number[]; called: number[]; size: number }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${N}, ${size}px)`, gap: 2, background: "#26324f", padding: 2, borderRadius: 6 }}>
      {nums.map((x) => (
        <span key={x} style={{ height: size, display: "grid", placeItems: "center", borderRadius: 3, fontSize: size * 0.48, fontWeight: 700, background: called.includes(x) ? "#f2c230" : "#fff" }}>
          {x}
        </span>
      ))}
    </div>
  );
}

export const bingo = roundsGame(rules, {
  label: (p) => String(p),
  columns: 7,
  hint: () => "よぶ数を選んでね",
  extra: (s, me, labels) => (
    <div className="kit-row" style={{ alignItems: "flex-start", gap: 10 }}>
      {me !== null && (
        <div>
          <p className="kit-sub">{labels[me]}</p>
          <Card nums={s.extra.cards[me]} called={s.extra.called} size={28} />
        </div>
      )}
      <div className="kit-row" style={{ gap: 4, maxWidth: 160 }}>
        {s.extra.cards.map((c, k) =>
          k === me ? null : (
            <div key={k} className={`seat-c${k}`}>
              <span className="seat-dot" style={{ display: "inline-block", width: 8, height: 8 }} />
              <Card nums={c} called={s.extra.called} size={14} />
            </div>
          ),
        )}
      </div>
    </div>
  ),
});
