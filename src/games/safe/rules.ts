import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { seededRandom } from "../../platform/random";

/**
 * 金庫破り：金庫のダイヤル（0〜39）を指で回して、ヒントの計算の答えに合わせる。答えの数で HOLD 秒止めると「カチッ」と次へ。
 * 3つ全部合わせたら金庫が開く。開くまでの秒が点（少ないほどよい。TIME 秒で時間切れ）。
 * ダイヤルは2本の指でひねって回す（1本の指で、ダイヤルのまわりをなぞっても回る）
 */
export const DIAL = 40;
export const DIGITS = 3;
export const TIME = 45;
export const HOLD = 0.8;
export const ROUNDS = 2;

export interface Clue {
  text: string;
  answer: number;
}

/** 答えが 1〜39 になる計算を1つ（hard なら3つの数の計算） */
function clueOf(rand: () => number, hard: boolean): Clue {
  for (;;) {
    const kind = randInt(rand, 0, 2);
    const a = randInt(rand, 2, 9);
    const b = randInt(rand, 2, 9);
    const c = randInt(rand, 1, 9);
    let text: string;
    let answer: number;
    if (kind === 0) {
      const x = randInt(rand, 5, 25);
      [text, answer] = hard ? [`${x}＋${b}＋${c}`, x + b + c] : [`${x}＋${b}`, x + b];
    } else if (kind === 1) {
      const x = randInt(rand, 15, 39);
      [text, answer] = hard ? [`${x}－${b}－${c}`, x - b - c] : [`${x}－${b}`, x - b];
    } else {
      [text, answer] = hard ? [`${a}×${b}－${c}`, a * b - c] : [`${a}×${b}`, a * b];
    }
    if (answer >= 1 && answer < DIAL) return { text, answer };
  }
}

/** ラウンドの番号（seed で決まる。どの画面でも同じ）。となりどうしは違う数。2回めは計算が少しむずかしい */
export function cluesOf(seed: number, round: number): Clue[] {
  const rand = seededRandom(seed);
  const out: Clue[] = [];
  while (out.length < DIGITS) {
    const c = clueOf(rand, round > 0);
    if (out.length === 0 || out[out.length - 1].answer !== c.answer) out.push(c);
  }
  return out;
}

/** ダイヤルの回り具合（度。時計回りが正）から、上の印に来ている数 */
export function numberAt(deg: number): number {
  const k = Math.round(-deg / (360 / DIAL));
  return ((k % DIAL) + DIAL) % DIAL;
}

export const rules = challengeRules({
  id: "safe",
  name: "金庫破り",
  description: "ダイヤルを指でひねって回し、計算の答えに合わせて金庫を開ける。早く開けた人の勝ち",
  category: "brain",
  howToPlay: [
    `ヒントの計算の答えに、金庫のダイヤルを合わせてね。上の印に答えの数が来たら、そのまま少し止めると「カチッ」。${DIGITS}つ全部合わせると開きます。`,
    "ダイヤルは2本の指でひねって回します（1本の指でダイヤルのまわりをなぞっても回るよ）。",
    `開くまでの秒が点（少ないほどよい。${TIME}秒で時間切れ）。2回めは計算が少しむずかしくなります。`,
  ],
  rounds: ROUNDS,
  min: 0,
  max: TIME,
  lowerWins: true,
  unit: "秒",
  format: (v) => v.toFixed(1),
  cpuScore: (rand, round) => 12 + round * 4 + rand() * 12,
});
