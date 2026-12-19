import { DUO_HOWTO, duoBase, duoRules, slips, type DuoBase } from "../../platform/kit/duo";
import { labelOf } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideAll, hideHands, hideSeed } from "../../platform/kit/hide";

/**
 * 花札こいこい（2人・定番）：48枚（12か月×4枚）。手札8枚・場8枚で始める。
 * 番が来たら手札を1枚出し、場に同じ月の札があれば取る（なければ場に置く）。続けて山から1枚めくり、同じように取るか置く。
 * 取った札で役ができたら「あがり」（その回の点をもらって終わり）か「こいこい」（続けてもっと役を狙う）を選ぶ。
 * 相手がこいこいしたあとにあがると点が倍。手札がなくなるまでだれもあがらなければ、その回は0点。ROUNDS 回やって点の多い人の勝ち
 */
export type Kind = "hikari" | "tane" | "tan" | "kasu";
export interface Fuda {
  month: number;
  kind: Kind;
  /** 赤短（あかよろし）・青短・ふつうの赤い短冊 */
  ribbon?: "aka" | "ao" | "red";
  /** とくべつな札（役に使う） */
  tag?: "rain" | "sake" | "moon" | "sakura" | "ino" | "shika" | "cho";
}
const K = (month: number, kind: Kind, extra: Partial<Fuda> = {}): Fuda => ({ month, kind, ...extra });
export const FUDA: Fuda[] = [
  K(1, "hikari"), K(1, "tan", { ribbon: "aka" }), K(1, "kasu"), K(1, "kasu"),
  K(2, "tane"), K(2, "tan", { ribbon: "aka" }), K(2, "kasu"), K(2, "kasu"),
  K(3, "hikari", { tag: "sakura" }), K(3, "tan", { ribbon: "aka" }), K(3, "kasu"), K(3, "kasu"),
  K(4, "tane"), K(4, "tan", { ribbon: "red" }), K(4, "kasu"), K(4, "kasu"),
  K(5, "tane"), K(5, "tan", { ribbon: "red" }), K(5, "kasu"), K(5, "kasu"),
  K(6, "tane", { tag: "cho" }), K(6, "tan", { ribbon: "ao" }), K(6, "kasu"), K(6, "kasu"),
  K(7, "tane", { tag: "ino" }), K(7, "tan", { ribbon: "red" }), K(7, "kasu"), K(7, "kasu"),
  K(8, "hikari", { tag: "moon" }), K(8, "tane"), K(8, "kasu"), K(8, "kasu"),
  K(9, "tane", { tag: "sake" }), K(9, "tan", { ribbon: "ao" }), K(9, "kasu"), K(9, "kasu"),
  K(10, "tane", { tag: "shika" }), K(10, "tan", { ribbon: "ao" }), K(10, "kasu"), K(10, "kasu"),
  K(11, "hikari", { tag: "rain" }), K(11, "tane"), K(11, "tan", { ribbon: "red" }), K(11, "kasu"),
  K(12, "hikari"), K(12, "kasu"), K(12, "kasu"), K(12, "kasu"),
];
export const MONTH_NAMES = ["", "松", "梅", "桜", "藤", "菖蒲", "牡丹", "萩", "芒", "菊", "紅葉", "柳", "桐"];
export const KIND_NAMES: Record<Kind, string> = { hikari: "光", tane: "タネ", tan: "短冊", kasu: "カス" };
export const ROUNDS = 4;
const VALUE: Record<Kind, number> = { hikari: 20, tane: 10, tan: 5, kasu: 1 };

export interface Yaku {
  name: string;
  points: number;
}
/** 取った札の役 */
export function yakuOf(ids: readonly number[]): Yaku[] {
  const f = ids.map((i) => FUDA[i]);
  const has = (tag: Fuda["tag"]) => f.some((x) => x.tag === tag);
  const out: Yaku[] = [];
  const lights = f.filter((x) => x.kind === "hikari");
  const rain = lights.some((x) => x.tag === "rain");
  if (lights.length === 5) out.push({ name: "五光", points: 10 });
  else if (lights.length === 4) out.push(rain ? { name: "雨四光", points: 7 } : { name: "四光", points: 8 });
  else if (lights.length === 3 && !rain) out.push({ name: "三光", points: 5 });
  if (has("sakura") && has("sake")) out.push({ name: "花見で一杯", points: 5 });
  if (has("moon") && has("sake")) out.push({ name: "月見で一杯", points: 5 });
  if (has("ino") && has("shika") && has("cho")) out.push({ name: "猪鹿蝶", points: 5 });
  const tans = f.filter((x) => x.kind === "tan");
  const aka = tans.filter((x) => x.ribbon === "aka").length;
  const ao = tans.filter((x) => x.ribbon === "ao").length;
  if (aka === 3) out.push({ name: "赤短", points: 5 });
  if (ao === 3) out.push({ name: "青短", points: 5 });
  const tane = f.filter((x) => x.kind === "tane").length;
  if (tane >= 5) out.push({ name: "タネ", points: tane - 4 });
  if (tans.length >= 5) out.push({ name: "短冊", points: tans.length - 4 });
  const kasu = f.filter((x) => x.kind === "kasu").length;
  if (kasu >= 10) out.push({ name: "カス", points: kasu - 9 });
  return out;
}
export const TAG_NAMES: Record<NonNullable<Fuda["tag"]>, string> = { rain: "雨", sake: "盃", moon: "月", sakura: "幕", ino: "猪", shika: "鹿", cho: "蝶" };
/** 札の呼び名（例：桜の光） */
export function fudaName(id: number): string {
  const f = FUDA[id];
  const what = f.kind === "tan" ? (f.ribbon === "aka" ? "赤短" : f.ribbon === "ao" ? "青短" : "短冊") : f.tag ? TAG_NAMES[f.tag] : KIND_NAMES[f.kind];
  return `${MONTH_NAMES[f.month]}の${what}`;
}
export const pointsOf = (ids: readonly number[]) => yakuOf(ids).reduce((a, y) => a + y.points, 0);

export interface KoiState extends DuoBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  round: number;
  /** 親（その回に先に出す人） */
  dealer: number;
  deck: number[];
  hands: number[][];
  field: number[];
  taken: number[][];
  turn: number;
  /** 役ができて、あがるかこいこいするか決めているところ */
  deciding: boolean;
  /** その回のこいこいした回数 */
  koi: number[];
  /** こいこいしたときの点（これより増えたら、また決める） */
  bar: number[];
  scores: number[];
  /** 回の終わり（結果を見ている） */
  ended: { winner: number | null; points: number; yaku: Yaku[]; doubled: boolean } | null;
  ready: boolean[];
  last: { seat: number; played: number; playTook: number[]; drawn: number; drawTook: number[] } | null;
  moves: number;
  over: boolean;
}
export type KoiAction = { type: "play"; card: number; take?: number } | { type: "koi" } | { type: "stop" } | { type: "next" };

export const matchesOf = (field: readonly number[], card: number) => field.filter((c) => FUDA[c].month === FUDA[card].month);

/** 札を1枚場に出す（取る札 take は、同じ月が2枚のときだけ選ぶ） */
function lay(field: number[], card: number, take: number | undefined): { field: number[]; took: number[] } {
  const m = matchesOf(field, card);
  if (m.length === 0) return { field: [...field, card], took: [] };
  if (m.length === 1 || m.length === 3) return { field: field.filter((c) => !m.includes(c)), took: [card, ...m] };
  const pick = take !== undefined && m.includes(take) ? take : m.reduce((b, c) => (VALUE[FUDA[c].kind] > VALUE[FUDA[b].kind] ? c : b));
  return { field: field.filter((c) => c !== pick), took: [card, pick] };
}

function deal(s: KoiState, round: number, dealer: number): KoiState {
  const deck = shuffled(
    FUDA.map((_, i) => i),
    seededRandom(mixSeed(s.seed, round)),
  );
  const hands = [deck.splice(0, 8), deck.splice(0, 8)];
  const field = deck.splice(0, 8);
  return {
    ...s,
    round,
    dealer,
    deck,
    hands,
    field,
    taken: [[], []],
    turn: dealer,
    deciding: false,
    koi: [0, 0],
    bar: [0, 0],
    ended: null,
    ready: [false, false],
    last: null,
  };
}

function endRound(s: KoiState, winner: number | null): KoiState {
  const yaku = winner === null ? [] : yakuOf(s.taken[winner]);
  const doubled = winner !== null && s.koi[1 - winner] > 0;
  const points = winner === null ? 0 : pointsOf(s.taken[winner]) * (doubled ? 2 : 1);
  const scores = s.scores.map((v, i) => (i === winner ? v + points : v));
  return { ...s, scores, deciding: false, ended: { winner, points, yaku, doubled }, ready: [false, false], turn: -1 };
}

export const actorsOf = (s: KoiState) => (s.over ? [] : s.ended ? [0, 1].filter((i) => !s.ready[i]) : [s.turn]);

export function play(s: KoiState, seat: number, a: { card: number; take?: number }): KoiState {
  const hand = s.hands[seat].filter((c) => c !== a.card);
  const first = lay(s.field, a.card, a.take);
  const deck = [...s.deck];
  const drawn = deck.shift()!;
  const second = lay(first.field, drawn, undefined);
  const took = [...first.took, ...second.took];
  const taken = s.taken.map((t, i) => (i === seat ? [...t, ...took] : t));
  const st: KoiState = { ...s, deck, field: second.field, hands: s.hands.map((h, i) => (i === seat ? hand : h)), taken, last: { seat, played: a.card, playTook: first.took, drawn, drawTook: second.took }, moves: s.moves + 1 };
  if (pointsOf(taken[seat]) > st.bar[seat]) return { ...st, deciding: true };
  return pass(st);
}
function pass(s: KoiState): KoiState {
  const next = 1 - s.turn;
  if (s.hands[0].length === 0 && s.hands[1].length === 0) return endRound(s, null);
  return { ...s, turn: next, deciding: false };
}

export const rules = defineRules<KoiState, KoiAction, Record<string, never>>({
  id: "koikoi",
  name: "花札こいこい",
  ...duoRules(),
  category: "classic",
  description: "同じ月の札を合わせて取り、役を作る。あがるか、こいこいで続けるか",
  howToPlay: [
    "花札48枚（12か月×4枚）。手札8枚・場8枚で始めます。",
    "番が来たら手札を1枚出します。場に同じ月の札があれば、2枚とも取ります（なければ場に置きます）。続けて山から1枚めくり、同じように取るか置きます。",
    "取った札で役ができたら、「あがり」（その回の点をもらって終わり）か「こいこい」（続けて役をふやす）を選びます。相手がこいこいしたあとにあがると点が2倍。",
    "役：五光10・四光8・雨四光7・三光5・花見で一杯5・月見で一杯5・猪鹿蝶5・赤短5・青短5、タネ5枚1・短冊5枚1・カス10枚1（1枚ふえるごとに+1）。",
    `手札がなくなるまでだれもあがらなければ0点。${ROUNDS}回やって、点の多い人の勝ち。`,
    DUO_HOWTO,
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, _players, names) => {
    const s0 = { ...duoBase(names), seed, scores: [0, 0], moves: 0, over: false } as KoiState;
    return deal(s0, 0, 0);
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (!actorsOf(s).includes(player)) return { ok: false, reason: "まだ番ではありません" };
    if (s.ended) {
      if (a?.type !== "next") return { ok: false, reason: "その操作はできません" };
      const ready = s.ready.map((r, i) => r || i === player);
      if (!ready.every(Boolean)) return { ok: true, state: { ...s, ready } };
      if (s.round + 1 >= ROUNDS) return { ok: true, state: { ...s, ready, over: true } };
      return { ok: true, state: deal({ ...s, ready }, s.round + 1, 1 - s.dealer) };
    }
    if (s.deciding) {
      if (a?.type === "stop") return { ok: true, state: endRound(s, player) };
      if (a?.type === "koi") {
        const st = { ...s, koi: s.koi.map((k, i) => (i === player ? k + 1 : k)), bar: s.bar.map((b, i) => (i === player ? pointsOf(s.taken[player]) : b)) };
        // 手札がもうなければ、こいこいしてもあがりと同じにする
        if (s.hands[player].length === 0) return { ok: true, state: endRound(st, player) };
        return { ok: true, state: pass(st) };
      }
      return { ok: false, reason: "あがるか、こいこいするか選んでね" };
    }
    if (a?.type !== "play" || !s.hands[player].includes(a.card)) return { ok: false, reason: "その札は出せません" };
    if (a.take !== undefined && !matchesOf(s.field, a.card).includes(a.take)) return { ok: false, reason: "その札は取れません" };
    return { ok: true, state: play(s, player, a) };
  },
  getTurn: (s) => (s.over || s.ended ? -1 : s.turn),
  getActors: actorsOf,
  // 山と、相手の手札は隠す（めくった札は場に出るので見える）
  view: (s, seat) => ({ ...hideSeed(s), deck: hideAll(s.deck, HIDDEN), hands: hideHands(s.hands, seat, HIDDEN) }),
  getResult: (s) => {
    if (!s.over) return null;
    const [a, b] = s.scores;
    return { winner: a === b ? null : a > b ? 0 : 1, reason: "点の合計", details: [0, 1].map((p) => `${labelOf(s.names, p)}　${s.scores[p]}点`) };
  },
  // CPU：役に近づく札・点の高い札を取る手を選ぶ。役ができたら、点と残りの手札であがるか決める（弱いと雑）
  cpuAction: (s, p, seed, level = 1) => {
    const rand = seededRandom(seed);
    if (s.ended) return { type: "next" };
    if (s.deciding) {
      const pts = pointsOf(s.taken[p]);
      const theirs = pointsOf(s.taken[1 - p]);
      const keep = level === 0 ? rand() < 0.3 : pts < 4 && s.hands[p].length >= 3 && theirs < 3 && rand() < (level === 2 ? 0.4 : 0.5);
      return keep ? { type: "koi" } : { type: "stop" };
    }
    const moves = s.hands[p].flatMap((card) => {
      const m = matchesOf(s.field, card);
      return m.length === 2 ? m.map((take) => ({ card, take })) : [{ card, take: undefined as number | undefined }];
    });
    if (slips(level, rand)) {
      const m = moves[Math.floor(rand() * moves.length)];
      return { type: "play", card: m.card, take: m.take };
    }
    const base = pointsOf(s.taken[p]);
    let best = moves[0];
    let bestV = -Infinity;
    for (const m of moves) {
      const got = lay(s.field, m.card, m.take).took;
      const after = [...s.taken[p], ...got];
      // 置いた札を相手に取られやすいか（同じ月が相手に回る）
      const leaves = got.length === 0 ? VALUE[FUDA[m.card].kind] * 0.3 : 0;
      const v = (pointsOf(after) - base) * 30 + got.reduce((x, c) => x + VALUE[FUDA[c].kind], 0) - leaves + rand() * (level === 2 ? 1 : 4);
      if (v > bestV) {
        bestV = v;
        best = m;
      }
    }
    return { type: "play", card: best.card, take: best.take };
  },
});
