import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideSeed } from "../../platform/kit/hide";

/**
 * 棒倒し：砂山の真ん中に棒が立っている。順番に砂を1〜3すくい取る（取った砂がその人の点）。
 * 砂が「倒れる量」（シードで決まる。だれにも見えない）より少なくなると棒が倒れ、倒した人はその山で取った砂がなしになる。
 * 棒は倒れそうになるほど傾くので、それを見て取る量を決める。人数と同じ数の山をやって（最初に取る人は山ごとに交代）、砂の多い人の勝ち
 */
export const SAND = 30;
/** 倒れる量（残りの砂がこれより少なくなると倒れる）。山ごとにシードで決める */
export const FALL_MIN = 4;
export const FALL_MAX = 14;
/** 傾きの段階（0：まっすぐ 〜 3：今にも倒れそう）。残りが倒れる量のどれだけ上か */
export function leanOf(sand: number, fall: number): number {
  const gap = sand - fall;
  return gap >= 8 ? 0 : gap >= 5 ? 1 : gap >= 2 ? 2 : 3;
}

export interface BouState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 今の山（0 から。players で終わり） */
  hill: number;
  sand: number;
  /** 倒れる量（view で隠す） */
  fall: number;
  /** 棒の傾き（画面に出す） */
  lean: number;
  /** この山で取った砂 */
  got: number[];
  totals: number[];
  turn: number;
  last: { seat: number; take: number; fell: boolean } | null;
}
export type BouAction = { type: "take"; n: number };

const fallOf = (seed: number, hill: number) => FALL_MIN + Math.floor(seededRandom(mixSeed(seed, 300 + hill))() * (FALL_MAX - FALL_MIN + 1));
const startHill = (s: BouState, hill: number): BouState => {
  const fall = fallOf(s.seed, hill);
  return { ...s, hill, sand: SAND, fall, lean: leanOf(SAND, fall), got: Array(s.players).fill(0), turn: hill % s.players };
};
export const isOver = (s: BouState) => s.hill >= s.players;

export const rules = defineRules<BouState, BouAction, Record<string, never>>({
  id: "bou",
  name: "棒倒し",
  category: "dice",
  description: "砂山の棒を倒さないように、順番に砂を取る。たくさん取れば点になるけど、倒したらその山の砂はなし",
  howToPlay: [
    `砂山（砂${SAND}）の真ん中に棒が立っています。自分の番に、砂を1〜3すくって取ります。1すくいが1点です。`,
    "砂がある量より少なくなると、棒が倒れます。その量はだれにもわかりません。棒は倒れそうになるほど傾きます。",
    "棒を倒した人は、その山で取った砂がなしになります。倒れたら次の山です。",
    "人数と同じ数の山をやります（最初に取る人は山ごとに交代）。点の合計が一番多い人の勝ちです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const s: BouState = { ...base, seed, hill: 0, sand: SAND, fall: 0, lean: 0, got: [], totals: Array(base.players).fill(0), turn: 0, last: null };
    return startHill(s, 0);
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "take" || ![1, 2, 3].includes(a.n)) return { ok: false, reason: "1〜3を選んでね" };
    const take = Math.min(a.n, s.sand);
    const sand = s.sand - take;
    const got = s.got.map((g, i) => (i === player ? g + take : g));
    if (sand < s.fall) {
      // 倒した：この山の砂は、倒した人以外が持って帰る
      const totals = s.totals.map((t, i) => (i === player ? t : t + got[i]));
      const next = startHill({ ...s, totals, last: { seat: player, take, fell: true } }, s.hill + 1);
      return { ok: true, state: next };
    }
    return { ok: true, state: { ...s, sand, got, lean: leanOf(sand, s.fall), turn: nextSeat(s, s.turn), last: { seat: player, take, fell: false } } };
  }),
  view: (s) => ({ ...hideSeed(s), fall: isOver(s) ? s.fall : HIDDEN }),
  getResult: (s) => (isOver(s) ? rankResult(s.totals, (i) => labelOf(s.names, i), "点", `${s.players}山の合計`) : null),
  // CPU：傾きを見て、まっすぐなら3、少し傾いたら2、それより傾いたら1
  cpuAction: (s) => ({ type: "take", n: s.lean === 0 ? 3 : s.lean === 1 ? 2 : 1 }),
});
