import { roundsRules } from "../../platform/kit/rounds";
import { dieRoll, mixSeed } from "../../platform/random";

/**
 * おうまさんよそう：4頭のうまのレース。どのうまが勝つか、みんな同時によそうする。
 * レースはサイコロ（シードで決まる）で進む。1着を当てたら3点、2着なら1点。うまの強さはちがう（速いうまは点が少ない）
 */
export const HORSES = ["あか", "あお", "きいろ", "みどり"];
export const GOAL = 12;
/** うまごとの、1回に進むサイコロの目（1〜6）に足す数。強いうまほど当てたときの点が少ない */
export const BONUS = [1, 0, 0, -1];
export const WIN_POINTS = [2, 3, 3, 5];
export interface HorseExtra {
  /** レースのようす（前のレースの、うまの位置の流れ。画面で見せる） */
  lastRace: number[][] | null;
}
/** レース：みんなが同時に進み、さきに GOAL に着いたうまから順位がつく（同じときは前にいる方、それも同じなら番号の小さい方） */
export function race(seed: number): { order: number[]; frames: number[][] } {
  const pos = [0, 0, 0, 0];
  const frames = [pos.slice()];
  for (let t = 0; t < 40 && pos.some((p) => p < GOAL); t++) {
    for (let h = 0; h < 4; h++) if (pos[h] < GOAL) pos[h] = Math.min(GOAL + 3, pos[h] + Math.max(0, Math.ceil(dieRoll(mixSeed(seed, t * 4 + h), 0) / 2) + BONUS[h] * (t % 2)));
    frames.push(pos.slice());
  }
  const finishT = (h: number) => frames.findIndex((f) => f[h] >= GOAL);
  const order = [0, 1, 2, 3].sort((a, b) => finishT(a) - finishT(b) || frames[finishT(a)][b] - frames[finishT(a)][a] || a - b);
  return { order, frames };
}

export const rules = roundsRules<HorseExtra>({
  id: "horses",
  name: "おうまさんよそう",
  category: "dice",
  description: "4頭のうまのレース。どのうまが1着になるか、みんなでよそうする（2〜4人。足りない席は CPU）",
  howToPlay: [
    "どのうまが1着になるか、1頭えらびます。レースはサイコロで進みます。",
    `1着を当てたら、そのうまの点（あか${WIN_POINTS[0]}・あお${WIN_POINTS[1]}・きいろ${WIN_POINTS[2]}・みどり${WIN_POINTS[3]}点）。2着なら1点。あかは強く、みどりは弱いうまです。`,
    "5レースで点の多い人の勝ち。",
  ],
  rounds: 5,
  unit: "点",
  init: () => ({ lastRace: null }),
  choices: () => [0, 1, 2, 3],
  resolve: (s, picks) => {
    const r = race(mixSeed(s.seed, 100 + s.round));
    return {
      points: picks.map((p) => (p === r.order[0] ? WIN_POINTS[Number(p)] : p === r.order[1] ? 1 : 0)),
      extra: { lastRace: r.frames },
      note: `1着 ${HORSES[r.order[0]]}・2着 ${HORSES[r.order[1]]}`,
    };
  },
  cpuPick: (_s, _p, rand) => {
    const x = rand();
    return x < 0.35 ? 0 : x < 0.6 ? 1 : x < 0.85 ? 2 : 3;
  },
});
