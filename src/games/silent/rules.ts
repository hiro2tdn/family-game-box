import { labelOf } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * だまって数ならべ（協力）：みんなで1つのチーム。1〜100の数のカードを配り、話さずに、小さい数から順に場に出していく。
 * 番はなく、だれでもいつでも、自分の一番小さいカードを出せる。出したカードより小さいカードをだれかが持っていたらミス（そのカードは捨てる）。
 * 5ラウンドで、うまく出せたカードが8割以上ならクリア。人どうしで遊ぶゲーム（2〜4人。CPU はいない）。cpuAction はテスト用
 */
export const ROUNDS = 5;
export const MAX_CARD = 100;
/** ラウンドごとの1人の枚数（人数ごと） */
export const DEAL: Record<number, number[]> = { 2: [2, 3, 4, 5, 6], 3: [2, 3, 3, 4, 4], 4: [1, 2, 2, 3, 3] };
/** クリアに必要な、うまく出せたカードの割合 */
export const CLEAR_RATE = 0.8;
/** 手札の一番多いとき（画面の枠の数） */
export const MAX_HAND = 6;

export interface SilentState {
  players: number;
  names: string[];
  seed: number;
  round: number;
  /** "ready"：ラウンドの前にみんなで「準備OK」。"play"：出していく。"over"：終わり */
  phase: "ready" | "play" | "over";
  ready: boolean[];
  /** 席ごとの手札（小さい順） */
  hands: number[][];
  /** このラウンドで最後に出たカード（まだなら 0） */
  top: number;
  good: number;
  miss: number;
  /** ラウンドごとの［うまく出せた, ミス］ */
  log: [number, number][];
  last: { seat: number; card: number; lost: { seat: number; cards: number[] }[] } | null;
}
export type SilentAction = { type: "ready" } | { type: "play"; card: number };

export const totalCards = (players: number) => DEAL[players].reduce((a, b) => a + b, 0) * players;

function deal(seed: number, round: number, players: number): number[][] {
  const deck = shuffled(Array.from({ length: MAX_CARD }, (_, i) => i + 1), seededRandom(mixSeed(seed, 100 + round)));
  const n = DEAL[players][round];
  return Array.from({ length: players }, (_, p) => deck.slice(p * n, (p + 1) * n).sort((a, b) => a - b));
}

export const rules = defineRules<SilentState, SilentAction, Record<string, never>>({
  id: "silent",
  name: "だまって数ならべ",
  category: "mind",
  description: "みんなで協力。話さずに、手札の数を小さい順に場に出していく。息を合わせてクリアしよう",
  howToPlay: [
    "みんなで1つのチームです。1〜100の数のカードが配られます。ほかの人のカードは見えません。",
    "番はありません。だれでも好きなときに、自分の一番小さいカードを出せます。みんなのカードを、小さい順に場に出していこう。",
    "話したり、合図したりしてはいけません。間の取り方だけで、息を合わせよう。",
    "出したカードより小さいカードをだれかが持っていたら、ミス。そのカードは捨てられます。",
    `ラウンドごとにカードが増えます。${ROUNDS}ラウンドで、うまく出せたカードが${CLEAR_RATE * 10}割以上ならクリア（みんなの勝ち）です。`,
    "CPU は入れられません。部屋の2〜4人で遊んでね。",
  ],
  minPlayers: 2,
  maxPlayers: 4,
  usesNames: true,
  playerNames: ["オレンジ", "青", "ピンク", "緑"],
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const n = Math.max(2, Math.min(4, players));
    return {
      players: n,
      names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
      seed,
      round: 0,
      phase: "ready",
      ready: Array(n).fill(false),
      hands: deal(seed, 0, n),
      top: 0,
      good: 0,
      miss: 0,
      log: [],
      last: null,
    };
  },
  applyAction: (s, a, player) => {
    if (s.phase === "over") return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type === "ready") {
      if (s.phase !== "ready" || s.ready[player]) return { ok: false, reason: "その操作はできません" };
      const ready = s.ready.map((x, p) => x || p === player);
      return { ok: true, state: ready.every(Boolean) ? { ...s, ready, phase: "play" } : { ...s, ready } };
    }
    if (a?.type !== "play" || s.phase !== "play") return { ok: false, reason: "その操作はできません" };
    // 出せるのは自分の一番小さいカードだけ
    if (s.hands[player][0] !== a.card) return { ok: false, reason: "一番小さいカードを出してね" };
    const lost = s.hands.flatMap((h, p) => (p !== player && h.some((c) => c < a.card) ? [{ seat: p, cards: h.filter((c) => c < a.card) }] : []));
    const missed = lost.reduce((n, l) => n + l.cards.length, 0);
    const hands = s.hands.map((h, p) => (p === player ? h.slice(1) : h.filter((c) => c > a.card)));
    const roundLog = s.log[s.round] ?? [0, 0];
    const log = [...s.log.slice(0, s.round), [roundLog[0] + 1, roundLog[1] + missed] as [number, number]];
    const next: SilentState = { ...s, hands, top: a.card, good: s.good + 1, miss: s.miss + missed, log, last: { seat: player, card: a.card, lost } };
    if (hands.some((h) => h.length > 0)) return { ok: true, state: next };
    // ラウンドおわり
    const round = s.round + 1;
    if (round >= ROUNDS) return { ok: true, state: { ...next, round, phase: "over" } };
    return { ok: true, state: { ...next, round, phase: "ready", ready: Array(s.players).fill(false), hands: deal(s.seed, round, s.players), top: 0 } };
  },
  getTurn: () => -1,
  getActors: (s) =>
    s.phase === "over" ? [] : s.phase === "ready" ? s.ready.flatMap((x, p) => (x ? [] : [p])) : s.hands.flatMap((h, p) => (h.length ? [p] : [])),
  getResult: (s) => {
    if (s.phase !== "over") return null;
    const total = totalCards(s.players);
    const details = [`うまく出せた ${s.good}枚・ミス ${s.miss}枚（全部で${total}枚）`, ...s.log.map(([g, m], r) => `ラウンド${r + 1}：うまく${g}・ミス${m}`)];
    const all = Array.from({ length: s.players }, (_, p) => p);
    if (s.good >= Math.ceil(total * CLEAR_RATE)) return { winner: null, winners: all, reason: `クリア！（${s.good}/${total}枚）`, details };
    return { winner: null, reason: `あと少し（${s.good}/${total}枚。クリアは${Math.ceil(total * CLEAR_RATE)}枚）`, details: [...details, `${all.map((p) => labelOf(s.names, p)).join("・")}のチーム`] };
  },
  // テスト用：準備OK を押し、自分のカードがみんなの中で一番小さければ出す（そうでなくても出す）
  cpuAction: (s, p) => (s.phase === "ready" ? { type: "ready" } : { type: "play", card: s.hands[p][0] }),
});
