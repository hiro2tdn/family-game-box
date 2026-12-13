import { eventSeed, raceRules } from "../../platform/kit/race";
import { seededRandom } from "../../platform/random";

/**
 * 色言葉（たたき合い）：カードが1枚ずつめくられる。「赤」「青」などの言葉が、いろいろな色で書いてある。
 * 言葉と文字の色が同じなら、一番早く「たたく！」を押した人に1点。違うのにたたいたら1点へる（そのときは、みんな押さないのが正解）
 */
export const COLORS = [
  { name: "赤", css: "#d4463c" },
  { name: "青", css: "#3f7fc8" },
  { name: "黄色", css: "#e0b000" },
  { name: "緑", css: "#3a9a5c" },
];
export interface Card {
  word: number;
  ink: number;
}
export const EVENTS = 16;
/** できごと k のカード（4割くらいが、言葉と色が同じ） */
export function cardOf(seed: number, event: number): Card {
  const rand = seededRandom(eventSeed(seed, event));
  const word = Math.floor(rand() * 4);
  const ink = rand() < 0.4 ? word : (word + 1 + Math.floor(rand() * 3)) % 4;
  return { word, ink };
}
export const isMatch = (c: Card) => c.word === c.ink;

export const rules = raceRules({
  id: "stroop",
  name: "色言葉",
  description: "めくられたカードの言葉と文字の色が同じなら、一番早くたたいた人に1点。違うのにたたいたら1点へる",
  category: "brain",
  howToPlay: [
    "カードが1枚ずつめくられます。「赤」「青」などの言葉が、いろいろな色で書いてあります。",
    "言葉と文字の色が同じなら「たたく！」。一番早くたたいた人に1点。違うのにたたいたら1点へります（違うときは、だれもたたかないのが正解）。",
  ],
  events: EVENTS,
  timeoutMs: 1800,
  answers: 1,
  judge: (seed, event) => isMatch(cardOf(seed, event)),
  cpuAnswer: (seed, event, rand) => (isMatch(cardOf(seed, event)) ? (rand() < 0.8 ? 0 : null) : rand() < 0.12 ? 0 : null),
});
