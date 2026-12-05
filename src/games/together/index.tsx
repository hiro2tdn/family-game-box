import { PICTURES, PictureArt } from "../../platform/ui/Pictures";
import { roundsGame } from "../../platform/ui/RoundsBoard";
import { rules } from "./rules";

export const together = roundsGame(rules, {
  label: (p) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <PictureArt pic={PICTURES[Number(p)]} size={30} />
      {PICTURES[Number(p)].name}
    </span>
  ),
  columns: 2,
  hint: () => "みんながえらびそうなものは？",
  extra: (s) => (s.round < s.rounds ? <p className="kit-lead">お題：{s.extra.topics[s.round]}</p> : null),
});
