import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";

/**
 * ボウリング：左右に動くやじるしをタップでとめて、ねらう向きを決める。次に動くゲージで強さを決めて投げる。
 * たおれたピンの数が点。1回に2投（1投めのこりを2投めでねらう）。3回やる
 */
export const FRAMES = 3;
export const PIN_R = 2.2;
export const BALL_R = 2.6;
/** ピンの位置（たて長のレーンで、上が奥） */
export const PINS: [number, number][] = [
  [50, 40],
  [45, 33],
  [55, 33],
  [40, 26],
  [50, 26],
  [60, 26],
  [35, 19],
  [45, 19],
  [55, 19],
  [65, 19],
];
/**
 * 投げたボールでたおれるピン：ボールの通り道にかかるピンがたおれる。たおれたピンは、ボールから見て外がわのななめ後ろのピンをたおす
 * （まん中に当たったピンは両がわ）。れんさが1だん進むごとに、強さがもっといる（0.3・0.55・0.8）。決まった計算なので、同じ投げ方ならいつも同じ
 */
export function knock(standing: boolean[], aim: number, power: number): boolean[] {
  // aim：-1〜1。ボールは x = 50 + aim * (100 - y) * 0.42 の線を通る
  const xAt = (y: number) => 50 + aim * (100 - y) * 0.42;
  const down = standing.map((st, i) => st && Math.abs(PINS[i][0] - xAt(PINS[i][1])) <= BALL_R + PIN_R);
  let front = down.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
  for (const need of [0.3, 0.55, 0.8]) {
    if (power < need) break;
    const next: number[] = [];
    for (const j of front) {
      const [x2, y2] = PINS[j];
      const side = Math.sign(Math.round(x2 - xAt(y2)));
      PINS.forEach(([x, y], i) => {
        if (!standing[i] || down[i] || y2 - y < 5 || y2 - y > 8) return;
        const dx = x - x2;
        if (Math.abs(dx) === 5 && (side === 0 || Math.sign(dx) === side)) {
          down[i] = true;
          next.push(i);
        }
      });
    }
    front = next;
  }
  return standing.map((st, i) => st && !down[i]);
}
export const rules = challengeRules({
  id: "bowling",
  name: "ボウリング",
  category: "action",
  description: "向きと強さをタップで決めてボールを投げる。たくさんピンをたおした人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: ["左右に動くやじるしをタップしてとめると、ねらう向きが決まります。つぎに動くゲージをとめて強さを決めると、投げます。", `1回に2投（のこったピンを2投めでねらう）。${FRAMES}回やって、たおしたピンの数が点。1投めでぜんぶたおすと +5、2投めまででぜんぶなら +2。`],
  rounds: 2,
  min: 0,
  max: FRAMES * 15,
  unit: "本",
  cpuScore: (rand) => randInt(rand, 14, 32),
});
