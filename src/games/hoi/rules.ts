import { pick } from "../../platform/kit/cpu";
import { roundsRules } from "../../platform/kit/rounds";

/**
 * あっち向いてホイ：毎回ひとりが「指す人」（順番に交代）。指す人は上下左右のどれかを指し、ほかの人は同時に顔を向ける。
 * 指した向きと同じ向きを向いた人がいたら、指す人に1人につき1点。全員が同じ回数ずつ指したら終わり
 */
export const DIRS = ["up", "down", "left", "right"] as const;
export type Dir = (typeof DIRS)[number];
export const DIR_NAMES: Record<Dir, string> = { up: "上", down: "下", left: "左", right: "右" };
export const DIR_ARROWS: Record<Dir, string> = { up: "↑", down: "↓", left: "←", right: "→" };
/** ひとりが指す回数 */
export const TURNS = 3;
/** その回に指す人 */
export const pointerOf = (round: number, players: number) => round % players;

export const rules = roundsRules({
  id: "hoi",
  name: "あっち向いてホイ",
  category: "classic",
  description: "指す人と同じ向きを向いたらつかまる。指す人は順番に交代。つかまえた数の多い人の勝ち",
  howToPlay: [
    "毎回ひとりが「指す人」になります（順番に交代します）。",
    "指す人は上・下・左・右のどれかを指し、ほかの人はどれかに顔を向けます。",
    "指した向きと同じ向きを向いた人がいたら、つかまえた1人につき、指す人に1点。",
    `みんなが${TURNS}回ずつ指したら終わり。点の一番多い人の勝ち。`,
  ],
  rounds: (players) => players * TURNS,
  unit: "点",
  choices: () => [...DIRS],
  resolve: (s, picks) => {
    const p = pointerOf(s.round, s.players);
    const caught = picks.map((d, i) => i !== p && d === picks[p]);
    const n = caught.filter(Boolean).length;
    return {
      points: picks.map((_, i) => (i === p ? n : 0)),
      note: `${DIR_NAMES[picks[p] as Dir]}を指した！ ` + (n ? `${n}人つかまった` : "だれもつかまらなかった"),
    };
  },
  cpuPick: (_s, _seat, rand) => pick([...DIRS], rand),
});
