import { pickBest, randInt } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/** おかしの山とり：山から1〜3こずつ取る。山の最後の1こを取った人が、その山の星をもらう */
export const MAX_TAKE = 3;
export interface NimState extends PartyBase {
  piles: number[];
  stars: number[];
  turn: number;
  last: { seat: number; pile: number; take: number; star: boolean } | null;
}
export type NimAction = { type: "take"; pile: number; n: number };

export const isOver = (s: NimState) => s.piles.every((p) => p === 0);

function take(s: NimState, a: NimAction, player: number) {
  const piles = s.piles.map((p, i) => (i === a.pile ? p - a.n : p));
  const star = piles[a.pile] === 0;
  return {
    ...s,
    piles,
    stars: s.stars.map((x, i) => (i === player && star ? x + 1 : x)),
    turn: nextSeat(s, s.turn),
    last: { seat: player, pile: a.pile, take: a.n, star },
  };
}

export const rules = defineRules<NimState, NimAction, Record<string, never>>({
  id: "nim",
  name: "おかしの山とり",
  category: "board",
  description: "おかしの山から順番に1〜3こずつ取る。山の最後の1こを取ると星がもらえる。星の多い人の勝ち（2〜4人。足りない席は CPU）",
  howToPlay: [
    `自分の番に、どれか1つの山から1〜${MAX_TAKE}このおかしを取ります。取りたい数のところのおかしをタップしてね（上から数えて、そこまで取ります）。`,
    "山の最後の1こを取った人は、その山の星をもらえます。",
    "山がぜんぶなくなったら終わり。星の多い人の勝ちです。のこり4こにすると、次の人は最後を取れません。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    return { ...base, piles: Array.from({ length: base.players + 2 }, () => randInt(rand, 4, 10)), stars: Array(base.players).fill(0), turn: 0, last: null };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "take" || !Number.isInteger(a.pile) || !Number.isInteger(a.n)) return { ok: false, reason: "その操作はできません" };
    if (a.n < 1 || a.n > MAX_TAKE || !(s.piles[a.pile] >= a.n)) return { ok: false, reason: "その数は取れません" };
    return { ok: true, state: take(s, a, player) };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? rankResult(s.stars, (i) => labelOf(s.names, i), "こ", "もらった星の数") : null),
  // CPU：最後を取れるなら取る。次の人に最後を取らせる数（1〜3こ）はなるべくのこさない
  cpuAction: (s, _p, seed) => {
    const moves: NimAction[] = [];
    s.piles.forEach((n, pile) => {
      for (let k = 1; k <= Math.min(MAX_TAKE, n); k++) moves.push({ type: "take", pile, n: k });
    });
    return pickBest(moves, (m) => {
      const left = s.piles[m.pile] - m.n;
      return left === 0 ? 10 : left <= MAX_TAKE ? -5 : left % (MAX_TAKE + 1) === 0 ? 2 : 0;
    }, seededRandom(seed));
  },
});
