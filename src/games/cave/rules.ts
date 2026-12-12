import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * 宝の洞窟探検：洞窟の奥へ1枚ずつカードをめくって進む。宝石のカードは、洞窟にいる人で山分け（余りは道に残る）。
 * めくるたびに、洞窟にいる人はみんな同時に「進む」か「帰る」を決める。帰った人は、持っている宝石と、道に残った宝石を持ち帰れる。
 * 同じ危険のカードが2回出たら、洞窟にいる人は持っている宝石を全部落として逃げ帰る。探検を4回して、持ち帰った宝石の多い人の勝ち
 */
export const EXPEDITIONS = 4;
/** 宝石のカード（宝石の数） */
export const TREASURES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
/** 危険の種類（カードは -1, -2, -3。それぞれ3枚） */
export const DANGERS = ["へび", "落石", "こうもり"];
export const DANGER_COPIES = 3;
export const DECK: number[] = [...TREASURES, ...DANGERS.flatMap((_, k) => Array(DANGER_COPIES).fill(-(k + 1)))];

export interface CaveState extends PartyBase {
  seed: number;
  /** 何回目の探検か（0 から。EXPEDITIONS で終わり） */
  exp: number;
  /** この探検の山札（めくる順） */
  deck: number[];
  /** めくったカード（この探検の） */
  path: number[];
  /** 道に残った宝石 */
  onPath: number;
  /** 持っている宝石（洞窟の中で。帰るまでは落とすかもしれない） */
  carried: number[];
  /** 持ち帰った宝石（点） */
  banked: number[];
  inCave: boolean[];
  /** 今の決め（まだなら null。洞窟の外の人はいつも null） */
  picks: ("go" | "home" | null)[];
  /** 起きたこと（画面に出す） */
  log: string;
}
export type CaveAction = { type: "go" } | { type: "home" };

export const isOver = (s: CaveState) => s.exp >= EXPEDITIONS;
export const actorsOf = (s: CaveState): number[] => (isOver(s) ? [] : s.inCave.flatMap((c, i) => (c && s.picks[i] === null ? [i] : [])));
export const cardName = (c: number) => (c > 0 ? `宝石${c}個` : DANGERS[-c - 1]);

/** 探検を始める（山札をまぜて、最初の1枚をめくる） */
function startExpedition(s: CaveState, exp: number, log: string): CaveState {
  if (exp >= EXPEDITIONS) return { ...s, exp, inCave: Array(s.players).fill(false), picks: Array(s.players).fill(null), carried: Array(s.players).fill(0), log };
  const fresh: CaveState = {
    ...s,
    exp,
    deck: shuffled(DECK, seededRandom(mixSeed(s.seed, 100 + exp))),
    path: [],
    onPath: 0,
    carried: Array(s.players).fill(0),
    inCave: Array(s.players).fill(true),
    picks: Array(s.players).fill(null),
    log: "",
  };
  return reveal(fresh, log ? `${log} ${exp + 1}回目の探検へ出発。` : "");
}

/** 次のカードをめくる */
function reveal(s: CaveState, before: string): CaveState {
  const join = (a: string, b: string) => (a && b ? `${a} ${b}` : a || b);
  const inside = s.inCave.flatMap((c, i) => (c ? [i] : []));
  if (s.path.length >= s.deck.length) {
    // 山札がなくなった：洞窟にいる人はみんな持ち帰る
    const banked = s.banked.map((b, i) => (s.inCave[i] ? b + s.carried[i] : b));
    return startExpedition({ ...s, banked }, s.exp + 1, join(before, "洞窟の一番奥に着いた！みんな宝石を持ち帰った。"));
  }
  const card = s.deck[s.path.length];
  const path = [...s.path, card];
  if (card > 0) {
    const share = Math.floor(card / inside.length);
    const carried = s.carried.map((c, i) => (s.inCave[i] ? c + share : c));
    return { ...s, path, carried, onPath: s.onPath + (card % inside.length), log: join(before, `宝石${card}個！ 1人${share}個ずつ。`) };
  }
  if (s.path.includes(card)) {
    // 同じ危険が2回目：洞窟にいる人は宝石を落とす
    return startExpedition({ ...s, path }, s.exp + 1, join(before, `また${DANGERS[-card - 1]}だ！ 洞窟にいた人は宝石を落として逃げ帰った。`));
  }
  return { ...s, path, log: join(before, `${DANGERS[-card - 1]}が出た！ もう1回出たら大変。`) };
}

export const rules = defineRules<CaveState, CaveAction, Record<string, never>>({
  id: "cave",
  name: "宝の洞窟探検",
  category: "mind",
  description: "洞窟の奥へ進むほど宝石がたまる。でも同じ危険が2回出たら全部落とす。帰るタイミングの読み合い",
  howToPlay: [
    "カードを1枚ずつめくって洞窟の奥へ進みます。宝石のカードは、洞窟にいる人で山分け。割り切れない分は道に残ります。",
    "めくるたびに、洞窟にいる人はみんな同時に「進む」か「帰る」を選びます。帰った人は持っている宝石を持ち帰れます。道に残った宝石も、そのとき帰った人で山分けできます。",
    `危険のカード（${DANGERS.join("・")}）は、同じものが2回出たら、洞窟にいる人は持っている宝石を全部落として探検が終わります。みんなが帰っても探検は終わります。`,
    `探検は${EXPEDITIONS}回。持ち帰った宝石の多い人の勝ち。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const s: CaveState = {
      ...base,
      seed,
      exp: 0,
      deck: [],
      path: [],
      onPath: 0,
      carried: Array(base.players).fill(0),
      banked: Array(base.players).fill(0),
      inCave: Array(base.players).fill(true),
      picks: Array(base.players).fill(null),
      log: "",
    };
    return startExpedition(s, 0, "");
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type !== "go" && a?.type !== "home") return { ok: false, reason: "その操作はできません" };
    if (!s.inCave[player]) return { ok: false, reason: "もう洞窟から帰っています" };
    if (s.picks[player] !== null) return { ok: false, reason: "もう決めました" };
    const picks = s.picks.map((p, i) => (i === player ? a.type : p));
    if (s.inCave.some((c, i) => c && picks[i] === null)) return { ok: true, state: { ...s, picks } };
    // みんな決めた：帰る人が持ち帰る（道の宝石は帰る人で山分け）
    const home = picks.flatMap((p, i) => (p === "home" ? [i] : []));
    let next: CaveState = { ...s, picks: Array(s.players).fill(null) };
    let log = "";
    if (home.length > 0) {
      const extra = Math.floor(s.onPath / home.length);
      next = {
        ...next,
        banked: s.banked.map((b, i) => (home.includes(i) ? b + s.carried[i] + extra : b)),
        carried: s.carried.map((c, i) => (home.includes(i) ? 0 : c)),
        inCave: s.inCave.map((c, i) => c && !home.includes(i)),
        onPath: s.onPath % home.length,
      };
      log = `${home.map((i) => labelOf(s.names, i)).join("・")}が帰った。`;
    }
    if (!next.inCave.some((c) => c)) return { ok: true, state: startExpedition(next, s.exp + 1, `${log} みんな帰ったので探検おしまい。`) };
    return { ok: true, state: reveal(next, log) };
  },
  getTurn: () => -1,
  getActors: actorsOf,
  getResult: (s) => (isOver(s) ? rankResult(s.banked, (i) => labelOf(s.names, i), "個", "持ち帰った宝石の数") : null),
  // CPU：持っている宝石が多いほど、危ないカードが残っているほど帰りやすい
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const left = s.deck.length - s.path.length;
    const seen = DANGERS.map((_, k) => -(k + 1)).filter((d) => s.path.includes(d));
    const risky = seen.reduce((n, d) => n + DANGER_COPIES - s.path.filter((c) => c === d).length, 0);
    const risk = left > 0 ? risky / left : 1;
    const value = s.carried[p] + s.onPath / Math.max(1, s.inCave.filter((c) => c).length);
    const goHome = value > 0 && rand() < risk * 1.6 + value / 30 - 0.1;
    return { type: goHome ? "home" : "go" };
  },
});
