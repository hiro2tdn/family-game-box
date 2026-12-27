import { roundsGame } from "../../platform/ui/RoundsBoard";
import { penaltyOf, ROW_LEN, rowPenalty, rules } from "./rules";
import "./style.css";

/** 数字カード（失点の数だけ小さな印） */
function NumCard({ v, hit, empty }: { v?: number; hit?: boolean; empty?: boolean }) {
  if (empty || v === undefined) return <span className="rw-card is-empty" aria-hidden />;
  const p = penaltyOf(v);
  return (
    <span className={`rw-card p${Math.min(p, 5)}` + (p > 5 ? " is-many" : "") + (hit ? " is-new" : "")}>
      <span className="rw-num">{v}</span>
      <span className="rw-pips" aria-label={`失点${p}`}>
        {"●".repeat(Math.min(p, 7))}
      </span>
    </span>
  );
}

export const rowcards = roundsGame(rules, {
  label: (p) => <NumCard v={Number(p)} />,
  columns: 4,
  lastInRow: true,
  hint: () => "出すカードを選んでね",
  notes: (s, picked) => s.extra.hands.map((h, i) => `残り${h.length}枚${picked[i] && s.round < s.rounds ? "・選んだ" : ""}`),
  extra: (s) => {
    const fresh = new Set(s.extra.moves.map((m) => m.card));
    return (
      <div className="rw-rows" aria-label="場の列">
        {s.extra.rows.map((r, i) => (
          <div key={i} className="rw-row">
            {Array.from({ length: ROW_LEN }, (_, k) => (
              <NumCard key={k} v={r[k]} empty={k >= r.length} hit={fresh.has(r[k])} />
            ))}
            <span className="rw-out" aria-hidden>
              ✕
            </span>
            <span className="rw-sum">{rowPenalty(r)}</span>
          </div>
        ))}
      </div>
    );
  },
});
