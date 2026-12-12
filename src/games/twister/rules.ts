import { challengeRules } from "../../platform/kit/challenge";
import { seededRandom } from "../../platform/random";

/**
 * 指ツイスター：画面に丸が1つずつ出る。出た丸を PRESS_TIME 秒のうちに指で押さえ、押さえた丸からは指を離さない。
 * 押さえるたびに次の丸が出て、どんどん指が足りなくなる。指を離したり、間に合わなかったりしたら終わり。
 * 押さえられた丸の数が点（多いほどよい。全部で SPOTS 個）。スマホは机に置いて、両手で遊ぶ
 */
export const SPOTS = 10;
export const ROUNDS = 2;
export const PRESS_TIME = 3;
/** 押さえてから次の丸が出るまでの秒 */
export const NEXT_DELAY = 0.4;
/** 遊ぶところの大きさと、丸の半径（絵の中） */
export const FIELD = { w: 300, h: 400 };
export const RADIUS = 30;
/** 丸どうしの真ん中の、一番近いきょり */
export const GAP = 74;

export interface Point {
  x: number;
  y: number;
}

/** ラウンドの丸の場所（seed で決まる。どの画面でも同じ）。重ならず、画面からはみ出さない */
export function spotsOf(seed: number): Point[] {
  const rand = seededRandom(seed);
  const out: Point[] = [];
  const m = RADIUS + 6;
  let gap = GAP;
  while (out.length < SPOTS) {
    let placed = false;
    for (let k = 0; k < 200 && !placed; k++) {
      const p = { x: m + rand() * (FIELD.w - 2 * m), y: m + rand() * (FIELD.h - 2 * m) };
      if (out.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) {
        out.push(p);
        placed = true;
      }
    }
    // 置けないときは少しだけ近くてもよいことにする（決まった手順なので、どの画面でも同じ）
    if (!placed) gap -= 4;
  }
  return out;
}

export const rules = challengeRules({
  id: "twister",
  name: "指ツイスター",
  description: "出てくる丸を指で押さえつづける。指が足りなくなるまで、いくつ押さえられるかな",
  category: "action",
  howToPlay: [
    `スマホを机に置いて、両手で遊びます。丸が出たら${PRESS_TIME}秒のうちに指で押さえてね。押さえた丸から指を離してはいけません。`,
    `押さえるたびに次の丸が出ます。指を離したり、間に合わなかったりしたら終わり。押さえられた丸の数が点（全部で${SPOTS}個）。`,
  ],
  rounds: ROUNDS,
  min: 0,
  max: SPOTS,
  unit: "個",
  cpuScore: (rand) => 4 + Math.floor(rand() * 6),
});
