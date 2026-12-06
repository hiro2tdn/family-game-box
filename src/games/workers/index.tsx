import { roundsGame } from "../../platform/ui/RoundsBoard";
import { JOBS, rewardNow, rules } from "./rules";

export const workers = roundsGame(rules, {
  label: (p, s) => (
    <span>
      {JOBS[Number(p)]}
      <br />
      {/* 最後のラウンドのあとも2段目の場所は取っておく（欄の高さを変えない） */}
      {s.round < s.rounds ? <small>{rewardNow(s.seed, s.round, s.extra)[Number(p)]}点</small> : <small style={{ visibility: "hidden" }}>0点</small>}
    </span>
  ),
  columns: 2,
  hint: () => "おしごとを選んでね",
});
