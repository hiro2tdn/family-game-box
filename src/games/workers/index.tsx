import { roundsGame } from "../../platform/ui/RoundsBoard";
import { JOBS, rewardNow, rules } from "./rules";

export const workers = roundsGame(rules, {
  label: (p, s) => (
    <span>
      {JOBS[Number(p)]}
      {s.round < s.rounds && (
        <>
          <br />
          <small>{rewardNow(s.seed, s.round, s.extra)[Number(p)]}点</small>
        </>
      )}
    </span>
  ),
  columns: 2,
  hint: () => "おしごとをえらんでね",
});
