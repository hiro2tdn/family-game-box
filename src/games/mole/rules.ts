import { eventSeed, raceRules } from "../../platform/kit/race";
import { seededRandom } from "../../platform/random";

/**
 * もぐらたたき（取り合い）：みんなの画面の同じあなから、同じもぐらが出てくる。一番早くたたいた人に1点。
 * いっしょにねこが出ることもある（ねこだけのことも）。ねこをたたいたら1点へる
 */
export const HOLES = 9;
export const EVENTS = 15;
export interface Pop {
  /** もぐらのあな（-1 ならもぐらはいない） */
  mole: number;
  /** ねこのあな（-1 ならねこはいない） */
  cat: number;
}
export function popOf(seed: number, event: number): Pop {
  const rand = seededRandom(eventSeed(seed, event));
  const a = Math.floor(rand() * HOLES);
  const b = (a + 1 + Math.floor(rand() * (HOLES - 1))) % HOLES;
  const r = rand();
  if (r < 0.15) return { mole: -1, cat: a };
  if (r < 0.6) return { mole: a, cat: b };
  return { mole: a, cat: -1 };
}

export const rules = raceRules({
  id: "mole",
  name: "もぐらたたき",
  description: "みんなの画面に同じもぐらが出る。一番早くたたいた人に1点。ねこをたたくと1点へる",
  category: "action",
  howToPlay: ["あなからもぐらが出たら、すばやくタップ！ 一番早くたたいた人に1点。", "ねこが出ることもあります。ねこをたたくと1点へります。"],
  events: EVENTS,
  timeoutMs: 1500,
  answers: HOLES,
  judge: (seed, event, answer) => popOf(seed, event).mole === answer,
  cpuAnswer: (seed, event, rand) => {
    const p = popOf(seed, event);
    const r = rand();
    if (p.mole >= 0 && r < 0.75) return p.mole;
    if (p.cat >= 0 && r > 0.92) return p.cat;
    return null;
  },
});
