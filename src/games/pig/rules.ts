import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { dieRoll, mixSeed } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { turnRules } from "../../platform/kit/turns";
import { hideSeed } from "../../platform/kit/hide";

/** 振りつづけ：サイコロを振りつづけて点をためる。1が出たら、その番の点はなし。先に50点 */
export const GOAL = 50;
/** 後の番の人ほど、最初に持っている点（先に振れる人が有利にならないように。2番目の人は2点、3番目は4点…） */
export const HEAD_START = 2;
export interface PigState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  totals: number[];
  /** この番でためている点 */
  pot: number;
  turn: number;
  /** 振った回数（サイコロのシードに使う） */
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
  name: "振りつづけ",
  category: "dice",
  description: "サイコロを振るたびに点がたまる。でも1が出たら、その番の点は全部なし。どこでやめるか",
  howToPlay: [
    "自分の番に「振る」でサイコロを振ります。出た目がこの番の点にたまります。",
    "1が出たら、この番にためた点はなくなり、次の人の番です。",
    "「やめる」を押すと、ためた点が自分の点になります。",
    `先に${GOAL}点になった人の勝ちです。`,
    `先に振る人が有利にならないように、2番目の人は${HEAD_START}点、3番目の人は${HEAD_START * 2}点…と、後の番の人ほど点を持って始まります。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, totals: Array.from({ length: base.players }, (_, i) => i * HEAD_START), pot: 0, turn: 0, rolls: 0, die: 0, last: null };
  },
  ...turnRules((s) => winnerOf(s) >= 0, (s, a, player) => {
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
      if (s.pot === 0) return { ok: false, reason: "まだ1回も振っていません" };
      return { ok: true, state: { ...s, totals: s.totals.map((t, i) => (i === player ? t + s.pot : t)), pot: 0, die: 0, turn: nextSeat(s, s.turn), last: { seat: player, kind: "bank", points: s.pot } } };
    }
    return { ok: false, reason: "その操作はできません" };
  }),
  view: hideSeed,
  getResult: (s) => (winnerOf(s) >= 0 ? rankResult(s.totals, (i) => labelOf(s.names, i), "点", `先に${GOAL}点`) : null),
  // CPU：15点ためたらやめる（負けそうなら、もう少しがんばる）
  cpuAction: (s, p) => {
    const lead = Math.max(...s.totals) - s.totals[p];
    const want = lead > 20 ? 22 : 15;
    return s.pot >= want || s.totals[p] + s.pot >= GOAL ? { type: "stop" } : { type: "roll" };
  },
});
