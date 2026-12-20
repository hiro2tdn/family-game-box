import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * 覚えて並べ：みんなで1つの順番を作っていく。自分の番には、それまでの順番を全部押してから、好きなボタンを1つ足す。
 * 間違えたらミスが1つ（順番はそのまま、次の人へ）。ミスが LIVES 回で脱落。最後まで残った人の勝ち
 */
export const PADS = 4;
export const LIVES = 2;
/** 順番がこの長さになったら、残っている人みんなの勝ち */
export const MAX = 30;
/** 1回の番の時間（秒）：はじめの分と、1つごとに足す分 */
export const timeOf = (len: number) => 6 + len * 1.2;

export interface SimonState extends PartyBase {
  turn: number;
  seq: number[];
  /** 席ごとの残りのミスできる数（0 で脱落） */
  lives: number[];
  /** 脱落した順 */
  outOrder: number[];
  /** 直前のできごと */
  last: { seat: number; ok: boolean; added: number | null; pressed: number[] } | null;
}
export type SimonAction = { type: "play"; inputs: number[] };

const alive = (s: SimonState) => s.lives.map((l, i) => (l > 0 ? i : -1)).filter((i) => i >= 0);
export const isOver = (s: SimonState) => alive(s).length <= 1 || s.seq.length >= MAX;
/** 次の、脱落していない席 */
function nextAlive(s: SimonState, seat: number): number {
  for (let k = 1; k <= s.players; k++) {
    const q = (seat + k) % s.players;
    if (s.lives[q] > 0) return q;
  }
  return seat;
}
/** 押した順が合っているところまでの数 */
export const correctCount = (seq: readonly number[], inputs: readonly number[]) => {
  let k = 0;
  while (k < inputs.length && k < seq.length && inputs[k] === seq[k]) k++;
  return k;
};

export const rules = defineRules<SimonState, SimonAction, Record<string, never>>({
  id: "simon",
  name: "覚えて並べ",
  description: "みんなで1つの順番を作っていく。前の人までの順番を全部押してから、1つ足す。間違えたら負け",
  category: "deduce",
  howToPlay: [
    "4色のボタンを使って、みんなで1つの順番を作ります。自分の番には、それまでの順番を全部押してから、好きなボタンを1つ足します。",
    "ほかの人が押すボタンも光って見えます。よく見て覚えてね。時間が過ぎたり、間違えたりするとミスが1つ。",
    `ミスが${LIVES}回で脱落。順番はそのままで、次の人に回ります。最後まで残った人の勝ち（${MAX}個になったら、残っている人みんなの勝ち）。`,
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, turn: 0, seq: [], lives: Array(base.players).fill(LIVES), outOrder: [], last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "play" || !Array.isArray(a.inputs) || a.inputs.length > s.seq.length + 1 || !a.inputs.every((x) => Number.isInteger(x) && x >= 0 && x < PADS))
      return { ok: false, reason: "その操作はできません" };
    const inputs = [...a.inputs];
    const ok = inputs.length === s.seq.length + 1 && correctCount(s.seq, inputs) === s.seq.length;
    if (ok) return { ok: true, state: { ...s, seq: inputs, turn: nextAlive(s, player), last: { seat: player, ok, added: inputs[inputs.length - 1], pressed: inputs } } };
    const lives = s.lives.map((l, i) => (i === player ? l - 1 : l));
    const outOrder = lives[player] === 0 ? [...s.outOrder, player] : s.outOrder;
    const next = { ...s, lives, outOrder };
    return { ok: true, state: { ...next, turn: nextAlive(next, player), last: { seat: player, ok, added: null, pressed: inputs } } };
  }),
  getResult: (s) => {
    if (!isOver(s)) return null;
    const left = alive(s);
    const details = [`順番の長さ ${s.seq.length}個`, ...[...s.outOrder].reverse().map((p) => `脱落　${labelOf(s.names, p)}`)];
    if (left.length === 1) return { winner: left[0], reason: "最後まで残った", details };
    if (left.length === s.players) return { winner: null, reason: `${MAX}個まで全員が覚えた`, details };
    return { winner: null, winners: left, reason: `${MAX}個まで覚えた`, details };
  },
  // CPU：長くなるほど間違えやすい（強いほど間違えにくい）
  cpuAction: (s, _p, seed, level) => {
    const rand = seededRandom(seed);
    const keep = [0.94, 0.97, 0.99][level] ** s.seq.length;
    const add = Math.floor(rand() * PADS);
    if (rand() < keep) return { type: "play", inputs: [...s.seq, add] };
    const k = Math.floor(rand() * s.seq.length);
    return { type: "play", inputs: [...s.seq.slice(0, k), (s.seq[k] + 1) % PADS] };
  },
});
