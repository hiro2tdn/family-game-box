import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/** ふうせんわり：下からのぼってくるふうせんのうち、上に出ている色のふうせんだけをわる。色はときどきかわる */
export const TIME = 30;
export const COLORS = ["#d4463c", "#3f7fc8", "#f2c230", "#3a9a5c"];
export const COLOR_NAMES = ["あか", "あお", "きいろ", "みどり"];
export const CHANGE = 6;
export interface Balloon {
  at: number;
  x: number;
  color: number;
  speed: number;
}
export function balloonsOf(seed: number): Balloon[] {
  const rand = seededRandom(seed);
  const out: Balloon[] = [];
  for (let at = 0.2; at < TIME; at += 0.28 + rand() * 0.3) out.push({ at, x: 0.1 + rand() * 0.8, color: Math.floor(rand() * COLORS.length), speed: 0.28 + rand() * 0.18 + at * 0.006 });
  return out;
}
/** その時間に わる色 */
export const targetAt = (seed: number, t: number) => Math.floor(seededRandom(seed + Math.floor(t / CHANGE) * 7919)() * COLORS.length);
export const rules = challengeRules({
  id: "pop",
  name: "ふうせんわり",
  category: "action",
  description: "のぼってくるふうせんのうち、言われた色だけをタッチでわる。ちがう色をわると点がへる（2〜4人。足りない席は CPU）",
  howToPlay: [`上に出ている色のふうせんをタッチしてわってね。1つ1点。ちがう色は1点へります。`, `わる色は${CHANGE}びょうごとにかわります。時間は${TIME}びょう。ふうせんの出かたはみんな同じ。`],
  rounds: 2,
  min: -60,
  max: 80,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 10, 22),
});
