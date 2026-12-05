import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { roundsGame } from "../../platform/ui/RoundsBoard";
import { KIND_PICS, KINDS, rules } from "./rules";

const Pic = ({ k, size = 26 }: { k: number; size?: number }) => <PictureArt pic={PICTURES[KIND_PICS[k]]} size={size} />;

export const draft = roundsGame(rules, {
  label: (p) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
      <Pic k={Number(p)} /> {KINDS[Number(p)]}
    </span>
  ),
  columns: 2,
  hint: () => "とるカードをえらんでね",
  extra: (s, me) => (
    <div className="kit-panel" style={{ display: "grid", gap: 4, width: "min(100cqw, 360px)" }}>
      {me !== null && s.round < s.rounds && (
        <div className="kit-row" style={{ gap: 2 }}>
          <span className="kit-sub">手札</span>
          {s.extra.hands[me].map((k, i) => <Pic key={i} k={k} size={30} />)}
        </div>
      )}
      {s.extra.taken.map((t, i) => (
        <div key={i} className={`kit-row seat-c${i}`} style={{ gap: 1, justifyContent: "flex-start", minHeight: 22 }}>
          <span className="seat-dot" style={{ display: "inline-block", width: 9, height: 9, marginRight: 4 }} />
          {[...t].sort().map((k, j) => <Pic key={j} k={k} size={20} />)}
        </div>
      ))}
      <p className="kit-sub" style={{ fontSize: "0.68rem" }}>りんご2まい5点・ほし2点・ケーキ3まい10点・はないちばん6点</p>
    </div>
  ),
});
