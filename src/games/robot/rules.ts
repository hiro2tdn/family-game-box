import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { DIRS4, idxOf, inGrid, rcOf } from "../../platform/kit/grid";
import { seededRandom, shuffled } from "../../platform/random";

/**
 * プログラムロボ：「まえ」「みぎ」「ひだり」のめいれいをならべてから「じっこう」。ロボットがめいれいどおりに動いて、ほしを集める。
 * かべや外にぶつかったら、そこでとまる。3もんやって、集めたほしの数が点
 */
export const G = { cols: 5, rows: 5 };
export const PUZZLES = 3;
export const MAX_CMDS = 12;
export type Cmd = "F" | "L" | "R";
/** 向き：0 うえ・1 みぎ・2 した・3 ひだり */
const STEP = [DIRS4[0], DIRS4[3], DIRS4[1], DIRS4[2]];
export interface Puzzle {
  start: number;
  dir: number;
  stars: number[];
  walls: number[];
  /** 作るときに使ったお手本（めいれいの数のめやす） */
  par: number;
}
/** めいれいを1つずつ実行したときの、場所と向きのならび（ぶつかったらとまる） */
export function run(p: Puzzle, cmds: Cmd[]): { at: number; dir: number; bump: boolean }[] {
  let at = p.start;
  let dir = p.dir;
  const out = [{ at, dir, bump: false }];
  for (const c of cmds) {
    if (c === "L") dir = (dir + 3) % 4;
    else if (c === "R") dir = (dir + 1) % 4;
    else {
      const { r, c: cc } = rcOf(G, at);
      const [dr, dc] = STEP[dir];
      if (!inGrid(G, r + dr, cc + dc) || p.walls.includes(idxOf(G, r + dr, cc + dc))) {
        out.push({ at, dir, bump: true });
        break;
      }
      at = idxOf(G, r + dr, cc + dc);
    }
    out.push({ at, dir, bump: false });
  }
  return out;
}
export const starsGot = (p: Puzzle, cmds: Cmd[]) => p.stars.filter((s) => run(p, cmds).some((x) => x.at === s)).length;

export function puzzlesOf(seed: number): Puzzle[] {
  const rand = seededRandom(seed);
  return Array.from({ length: PUZZLES }, (_, k) => {
    for (;;) {
      const start = idxOf(G, G.rows - 1, Math.floor(rand() * G.cols));
      const p0: Puzzle = { start, dir: 0, stars: [], walls: [], par: 0 };
      const cmds: Cmd[] = [];
      const len = 6 + k * 2;
      while (cmds.length < len) {
        const c: Cmd = rand() < 0.62 ? "F" : rand() < 0.5 ? "L" : "R";
        const trial = [...cmds, c];
        const r = run(p0, trial);
        if (r[r.length - 1].bump) continue;
        cmds.push(c);
      }
      const visited = [...new Set(run(p0, cmds).map((x) => x.at))].filter((i) => i !== start);
      if (visited.length < 3) continue;
      const stars = shuffled(visited, rand).slice(0, 3);
      const free = Array.from({ length: G.cols * G.rows }, (_, i) => i).filter((i) => i !== start && !visited.includes(i));
      const walls = shuffled(free, rand).slice(0, 3 + k);
      return { start, dir: 0, stars, walls, par: cmds.length };
    }
  });
}
export const rules = challengeRules({
  id: "robot",
  name: "プログラムロボ",
  category: "brain",
  description: "めいれいをならべてロボットを動かし、ほしを集める。プログラミングのパズル（2〜4人。足りない席は CPU）",
  howToPlay: [
    "「まえ」は1マスすすむ、「みぎ」「ひだり」はその場で向きをかえます。めいれいをならべてから「じっこう」をおしてね。",
    `かべや外にぶつかったら、そこでとまります。じっこうは1もん1回だけ。${PUZZLES}もんやって、集めたほしの数が点（めいれいは${MAX_CMDS}こまで）。問題はみんな同じ。`,
  ],
  rounds: 2,
  min: 0,
  max: PUZZLES * 3,
  unit: "こ",
  cpuScore: (rand) => randInt(rand, 3, 8),
});
