import { roundsRules } from "../../platform/kit/rounds";
import { diceRoll, mixSeed } from "../../platform/random";

/**
 * ふってかく：毎回サイコロを2つふる（みんな同じ目）。その合計を、自分の8つのマスのどこかに書く。
 * 左から右へ大きくなるならびを長く作れた人の勝ち
 */
export const SLOTS = 8;
export const rollOf = (seed: number, round: number) => diceRoll(mixSeed(seed, 700 + round), 2);
export interface RollExtra {
  sheets: (number | null)[][];
}
/** 点：左から右へ、前に書いた数より大きいところごとに2点。ぜんぶうまって、ぜんぶ大きくなっていたら +6 */
export function sheetScore(sheet: (number | null)[]): number {
  const xs = sheet.filter((v): v is number => v !== null);
  let p = 0;
  for (let i = 1; i < sheet.length; i++) {
    const a = sheet[i - 1];
    const b = sheet[i];
    if (a !== null && b !== null && b > a) p += 2;
  }
  return p + (xs.length === SLOTS && xs.every((v, i) => i === 0 || v > xs[i - 1]) ? 6 : 0);
}
export const rules = roundsRules<RollExtra>({
  id: "rollwrite",
  name: "ふってかく",
  category: "dice",
  description: "2つのサイコロの合計を、自分の8つのマスのどこかに書く。左から右へ大きくなるならびを作ろう（2〜4人。足りない席は CPU）",
  howToPlay: [
    `サイコロの合計（2〜12）を、${SLOTS}つのマスのあいているところに書きます。サイコロの目はみんな同じ。`,
    "となりどうし（左より右が大きい）になっているところごとに2点。ぜんぶ左から右へ大きくなっていたら、さらに6点。8回で点の多い人の勝ち。",
  ],
  rounds: SLOTS,
  unit: "点",
  init: (n) => ({ sheets: Array.from({ length: n }, () => Array(SLOTS).fill(null)) }),
  choices: (s, seat) => s.extra.sheets[seat].map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0),
  resolve: (s, picks) => {
    const [a, b] = rollOf(s.seed, s.round);
    const sheets = s.extra.sheets.map((sh, i) => sh.map((v, k) => (k === Number(picks[i]) ? a + b : v)));
    return { points: sheets.map((sh, i) => sheetScore(sh) - sheetScore(s.extra.sheets[i])), extra: { sheets }, note: `サイコロ ${a}＋${b}＝${a + b}` };
  },
  // CPU：数の大きさに合ったあたりのマス（2→左、12→右）に近い、あいたマス
  cpuPick: (s, seat, rand) => {
    const [a, b] = rollOf(s.seed, s.round);
    const want = ((a + b - 2) / 10) * (SLOTS - 1);
    const free = s.extra.sheets[seat].map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
    return free.reduce((best, i) => (Math.abs(i - want) + rand() * 0.3 < Math.abs(best - want) ? i : best), free[0]);
  },
});
