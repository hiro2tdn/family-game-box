import { pickBest } from "../../platform/kit/cpu";
import { roundsRules, type RoundsState } from "../../platform/kit/rounds";
import { shuffled } from "../../platform/random";
import { hideAll, hideHands } from "../../platform/kit/hide";

/**
 * 回転ずし：手札から1枚取って自分の皿に置き、残りの手札を隣の人へ回す。手札がなくなるまで続けて1皿目の点を数える。全部で3皿。
 * たまご1点・サーモン2点・マグロ3点、えびは2枚で5点、いくらは3枚で10点、巻きずしは本数が一番多い人6点・2番目3点（3人以上）、
 * プリンは3皿目のあとで一番多い人+6点・一番少ない人-6点（3人以上）
 */
export const KINDS = ["tamago", "salmon", "maguro", "ebi", "ikura", "maki1", "maki2", "maki3", "pudding"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Record<Kind, string> = {
  tamago: "たまご",
  salmon: "サーモン",
  maguro: "マグロ",
  ebi: "えび",
  ikura: "いくら",
  maki1: "巻き1本",
  maki2: "巻き2本",
  maki3: "巻き3本",
  pudding: "プリン",
};
const COUNTS: Record<Kind, number> = { tamago: 8, salmon: 10, maguro: 6, ebi: 14, ikura: 14, maki1: 6, maki2: 12, maki3: 8, pudding: 10 };
export const DISHES = 3;
export const handSizeOf = (players: number) => (players <= 2 ? 10 : players === 3 ? 9 : 7);
export const makiOf = (k: Kind) => (k === "maki1" ? 1 : k === "maki2" ? 2 : k === "maki3" ? 3 : 0);

export interface SushiExtra {
  hands: Kind[][];
  /** 今の皿に取ったもの */
  plates: Kind[][];
  /** これまでに取ったプリンの数 */
  puddings: number[];
  /** 次の皿で配るカード */
  deck: Kind[];
}

/** 一番多い人たちと2番目の人たちに点を分ける（同点は割って切り捨て） */
function majority(vals: number[], first: number, second: number): number[] {
  const pts = vals.map(() => 0);
  const top = Math.max(...vals);
  if (top <= 0) return pts;
  const firsts = vals.flatMap((v, i) => (v === top ? [i] : []));
  firsts.forEach((i) => (pts[i] += Math.floor(first / firsts.length)));
  if (firsts.length > 1 || second <= 0) return pts;
  const rest = vals.filter((v) => v < top && v > 0);
  if (!rest.length) return pts;
  const sec = Math.max(...rest);
  const seconds = vals.flatMap((v, i) => (v === sec ? [i] : []));
  seconds.forEach((i) => (pts[i] += Math.floor(second / seconds.length)));
  return pts;
}

/** 1皿の点（巻きずしの比べあいを含む） */
export function dishPoints(plates: Kind[][]): number[] {
  const count = (p: Kind[], k: Kind) => p.filter((x) => x === k).length;
  const base = plates.map((p) => count(p, "tamago") + count(p, "salmon") * 2 + count(p, "maguro") * 3 + Math.floor(count(p, "ebi") / 2) * 5 + Math.floor(count(p, "ikura") / 3) * 10);
  const maki = majority(
    plates.map((p) => p.reduce((a, k) => a + makiOf(k), 0)),
    6,
    plates.length >= 3 ? 3 : 0,
  );
  return base.map((v, i) => v + maki[i]);
}

/** プリンの点（3皿目のあと） */
export function puddingPoints(puddings: number[]): number[] {
  const plus = majority(puddings, 6, 0);
  if (puddings.length < 3) return plus;
  const low = Math.min(...puddings);
  if (low === Math.max(...puddings)) return plus;
  const lows = puddings.flatMap((v, i) => (v === low ? [i] : []));
  return plus.map((v, i) => (lows.includes(i) ? v - Math.floor(6 / lows.length) : v));
}

const deal = (deck: Kind[], players: number, size: number) => ({
  hands: Array.from({ length: players }, (_, i) => deck.slice(i * size, (i + 1) * size)),
  deck: deck.slice(players * size),
});

export const dishOf = (s: RoundsState<SushiExtra>) => Math.min(DISHES - 1, Math.floor(s.round / handSizeOf(s.players)));

export const rules = roundsRules<SushiExtra>({
  id: "sushi",
  name: "回転ずし",
  category: "cards",
  description: "手札から1枚取って、残りを隣へ回す。ネタの組み合わせで点を集める",
  howToPlay: [
    "手札から好きなネタを1枚取って自分の皿に置き、残りの手札は隣の人へ回します。手札がなくなったら1皿終わり。全部で3皿です。",
    "たまご1点・サーモン2点・マグロ3点。えびは2枚で5点、いくらは3枚で10点。",
    "巻きずしは、1皿ごとに、取った巻きの本数（カードの巻きの数）の合計が一番多い人が6点（3人以上なら2番目の人が3点）。",
    "プリンは最後まで取っておき、3皿目のあとで一番多い人が+6点（3人以上なら一番少ない人は-6点）。点の合計が多い人の勝ち。",
  ],
  rounds: (n) => DISHES * handSizeOf(n),
  unit: "点",
  init: (n, rand) => {
    const deck = shuffled(
      KINDS.flatMap((k) => Array<Kind>(COUNTS[k]).fill(k)),
      rand,
    );
    const d = deal(deck, n, handSizeOf(n));
    return { hands: d.hands, deck: d.deck, plates: Array.from({ length: n }, () => []), puddings: Array(n).fill(0) };
  },
  // 山と、ほかの人の手札は隠す（"" はどの皿でもない）
  view: (s, seat) => ({ ...s.extra, deck: hideAll(s.extra.deck, "" as Kind), hands: hideHands(s.extra.hands, seat, "" as Kind) }),
  choices: (s, seat) => KINDS.filter((k) => s.extra.hands[seat].includes(k)),
  resolve: (s, picks) => {
    const n = s.players;
    const kinds = picks.map(String) as Kind[];
    const plates = s.extra.plates.map((p, i) => [...p, kinds[i]]);
    const left = s.extra.hands.map((h, i) => {
      const at = h.indexOf(kinds[i]);
      return h.filter((_, k) => k !== at);
    });
    // 残りの手札を隣（次の席）へ回す
    const hands = left.map((_, i) => left[(i - 1 + n) % n]);
    if (hands[0].length > 0) return { points: kinds.map(() => 0), extra: { ...s.extra, hands, plates }, note: "手札を隣へ回した" };
    // 皿の終わり：点を数えて、プリンを取っておき、次の皿を配る
    const dish = dishOf(s);
    const puddings = s.extra.puddings.map((v, i) => v + plates[i].filter((k) => k === "pudding").length);
    let points = dishPoints(plates);
    let note = `${dish + 1}皿目の点を数えた`;
    if (dish + 1 >= DISHES) {
      const pp = puddingPoints(puddings);
      points = points.map((v, i) => v + pp[i]);
      note += "（プリンの点つき）";
    }
    const d = dish + 1 < DISHES ? deal(s.extra.deck, n, handSizeOf(n)) : { hands: hands, deck: s.extra.deck };
    return { points, extra: { hands: d.hands, deck: d.deck, plates: plates.map(() => []), puddings }, note };
  },
  // CPU（テスト用）：そろいそうなものと点の高いものを取る（少しばらつかせる）
  cpuPick: (s, seat, rand) => {
    const plate = s.extra.plates[seat];
    const has = (k: Kind) => plate.filter((x) => x === k).length;
    const value = (k: Kind) =>
      k === "tamago" ? 1 : k === "salmon" ? 2 : k === "maguro" ? 3 : k === "ebi" ? (has("ebi") % 2 === 1 ? 5 : 2.2) : k === "ikura" ? (has("ikura") % 3 === 2 ? 10 : has("ikura") % 3 === 1 ? 4 : 2.5) : k === "pudding" ? 2 : makiOf(k) * 1.2;
    return pickBest(KINDS.filter((k) => s.extra.hands[seat].includes(k)), (k) => value(k) + rand() * 1.5, rand);
  },
});
