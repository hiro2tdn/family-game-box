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
  hint: () => "取るカードを選んでね",
  extra: (s, me) => (
    <div className="kit-panel" style={{ display: "grid", gap: 4, width: "min(100cqw, 360px)" }}>
      {/* 手札の段は最後まで場所を取っておく（欄の大きさを変えない） */}
      {me !== null && (
        <div className="kit-row" style={{ gap: 2, minHeight: 30, visibility: s.round < s.rounds ? undefined : "hidden" }}>
          <span className="kit-sub">手札</span>
          {s.round < s.rounds && s.extra.hands[me].map((k, i) => <Pic key={i} k={k} size={30} />)}
        </div>
      )}
      {s.extra.taken.map((t, i) => (
        <div key={i} className={`kit-row seat-c${i}`} style={{ gap: 1, justifyContent: "flex-start", minHeight: 22 }}>
          <span className="seat-dot" style={{ display: "inline-block", width: 9, height: 9, marginRight: 4 }} />
          {[...t].sort().map((k, j) => <Pic key={j} k={k} size={20} />)}
        </div>
      ))}
      <p className="kit-sub" style={{ fontSize: "0.68rem" }}>りんご2枚5点・星2点・ケーキ3枚10点・はな一番6点</p>
    </div>
  ),
});
