import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { dieRoll, mixSeed } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/** ふりつづけ：サイコロをふりつづけて点をためる。1が出たら、その番の点はなし。先に50点 */
export const GOAL = 50;
export interface PigState extends PartyBase {
  seed: number;
  totals: number[];
  /** この番でためている点 */
  pot: number;
  turn: number;
  /** ふった回数（サイコロのシードに使う） */
  rolls: number;
  /** 直前の目（0 ならまだ） */
  die: number;
  /** 直前のできごと */
  last: { seat: number; kind: "bust" | "bank"; points: number } | null;
}
export type PigAction = { type: "roll" } | { type: "stop" };

export const winnerOf = (s: PigState) => s.totals.findIndex((t) => t >= GOAL);

export const rules = defineRules<PigState, PigAction, Record<string, never>>({
  id: "pig",
  name: "ふりつづけ",
  category: "dice",
  description: "サイコロをふるたびに点がたまる。でも1が出たら、その番の点はぜんぶなし。どこでやめるか（2〜4人。足りない席は CPU）",
  howToPlay: [
    "自分の番に「ふる」でサイコロをふります。出た目がこの番の点にたまります。",
    "1が出たら、この番にためた点はなくなり、次の人の番です。",
    "「やめる」をおすと、ためた点が自分の点になります。",
    `先に${GOAL}点になった人の勝ちです。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, totals: Array(base.players).fill(0), pot: 0, turn: 0, rolls: 0, die: 0, last: null };
  },
  applyAction: (s, a, player) => {
    if (winnerOf(s) >= 0) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "roll") {
      const d = dieRoll(mixSeed(s.seed, s.rolls), 0);
      if (d === 1) return { ok: true, state: { ...s, die: d, rolls: s.rolls + 1, pot: 0, turn: nextSeat(s, s.turn), last: { seat: player, kind: "bust", points: s.pot } } };
      const pot = s.pot + d;
      // 50点にとどいたら、そのまま勝ち
      if (s.totals[player] + pot >= GOAL) {
        return { ok: true, state: { ...s, die: d, rolls: s.rolls + 1, pot: 0, totals: s.totals.map((t, i) => (i === player ? t + pot : t)), last: { seat: player, kind: "bank", points: pot } } };
      }
      return { ok: true, state: { ...s, die: d, rolls: s.rolls + 1, pot, last: null } };
    }
    if (a?.type === "stop") {
      if (s.pot === 0) return { ok: false, reason: "まだ1回もふっていません" };
      return { ok: true, state: { ...s, totals: s.totals.map((t, i) => (i === player ? t + s.pot : t)), pot: 0, die: 0, turn: nextSeat(s, s.turn), last: { seat: player, kind: "bank", points: s.pot } } };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => (winnerOf(s) >= 0 ? -1 : s.turn),
  getResult: (s) => (winnerOf(s) >= 0 ? rankResult(s.totals, (i) => labelOf(s.names, i), "点", `先に${GOAL}点`) : null),
  // CPU：15点ためたらやめる（負けそうなら、もう少しがんばる）
  cpuAction: (s, p) => {
    const lead = Math.max(...s.totals) - s.totals[p];
    const want = lead > 20 ? 22 : 15;
    return s.pot >= want || s.totals[p] + s.pot >= GOAL ? { type: "stop" } : { type: "roll" };
  },
});
