import { pickBest } from "../../platform/kit/cpu";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * いろあつめ：山札をめくって、人数分の列のどれかにならべる。または、カードののった列をまるごと取る（取ったらその回はおやすみ）。
 * みんなが列を取ったら次の回。山札がなくなったらおわり。いちばん多い色2つは「まい数の三角数」の点、ほかの色は1まい −1点。★は1まい2点
 */
export const COLORS = ["#d4463c", "#ec9a22", "#3a9a5c", "#3f7fc8", "#8a5cc8"];
export const COLOR_NAMES = ["あか", "オレンジ", "みどり", "あお", "むらさき"];
export const STAR = 5;
export const ROW_MAX = 3;
export interface ColorsState extends PartyBase {
  deck: number[];
  rows: number[][];
  /** その回にもう取った列（-1 はまだ） */
  takenBy: number[];
  /** 席ごとの、その回に取ったか */
  done: boolean[];
  collected: number[][];
  turn: number;
  /** めくったカード（-1 はなし） */
  drawn: number;
  over: boolean;
  log: string;
}
export type ColorsAction = { type: "flip" } | { type: "place"; row: number } | { type: "take"; row: number };

const tri = (n: number) => (n * (n + 1)) / 2;
export function scoreOf(col: number[]): number {
  const counts = COLORS.map((_c, k) => col.filter((x) => x === k).length).sort((a, b) => b - a);
  return tri(Math.min(6, counts[0])) + tri(Math.min(6, counts[1])) - counts.slice(2).reduce((a, b) => a + b, 0) + col.filter((x) => x === STAR).length * 2;
}
const openRows = (s: ColorsState) => s.rows.map((r, i) => (s.takenBy[i] < 0 && r.length < ROW_MAX ? i : -1)).filter((i) => i >= 0);
const takeRows = (s: ColorsState) => s.rows.map((r, i) => (s.takenBy[i] < 0 && r.length > 0 ? i : -1)).filter((i) => i >= 0);
export const canFlip = (s: ColorsState) => s.drawn < 0 && s.deck.length > 0 && openRows(s).length > 0;
export const placeRows = (s: ColorsState) => (s.drawn >= 0 ? openRows(s) : []);
export const takeableRows = (s: ColorsState) => (s.drawn < 0 ? takeRows(s) : []);

function nextTurn(s: ColorsState, from: number): number {
  for (let k = 1; k <= s.players; k++) {
    const t = (from + k) % s.players;
    if (!s.done[t]) return t;
  }
  return from;
}

/**
 * 番を進めたあとの始末：まだ取っていない人がいるのに、めくれず取れる列もないときは、のこった人は空の列を取る（何ももらわない）。
 * みんなが取ったら次の回（さいごに取った人から）。山札がなければおわり
 */
function settle(st: ColorsState, lastTaker: number): ColorsState {
  let last = lastTaker;
  while (!st.done.every(Boolean) && !canFlip(st) && !takeRows(st).length) {
    const empty = st.rows.findIndex((_r, i) => st.takenBy[i] < 0);
    last = st.turn;
    st = { ...st, takenBy: st.takenBy.map((t, i) => (i === empty ? st.turn : t)), done: st.done.map((d, i) => d || i === st.turn) };
    st = { ...st, turn: nextTurn(st, st.turn) };
  }
  if (!st.done.every(Boolean)) return st;
  if (!st.deck.length) return { ...st, over: true };
  return { ...st, rows: st.rows.map(() => []), takenBy: st.takenBy.map(() => -1), done: st.done.map(() => false), turn: last >= 0 ? last : st.turn };
}

export const rules = defineRules<ColorsState, ColorsAction, Record<string, never>>({
  id: "colors",
  name: "いろあつめ",
  category: "cards",
  description: "めくったカードを列にならべるか、列をまるごと取るか。集める色は2つにしぼろう（3〜4人。足りない席は CPU）",
  howToPlay: [
    `自分の番には「めくる」か「列を取る」。めくったカードは、人数分ある列（1列に${ROW_MAX}まいまで）のどれかにならべます。`,
    "列を取ると、そのカードは自分のものになり、その回はおやすみ。みんなが列を取ったら、次の回（取った列はなくなり、新しい列が出ます）。",
    "点：いちばん多い色2つは、まい数に合わせて 1・3・6・10・15・21点。ほかの色は1まい1点へります。★は1まい2点。",
    "山札がなくなったら、その回でおわり。点の多い人の勝ち。",
    PARTY_HOWTO,
  ],
  ...partyRules(3),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names, 3);
    const deck = shuffled([...Array.from({ length: 5 }, (_c, k) => Array(8).fill(k)).flat(), ...Array(5).fill(STAR)], seededRandom(seed));
    return { ...base, deck, rows: Array.from({ length: base.players }, () => []), takenBy: Array(base.players).fill(-1), done: Array(base.players).fill(false), collected: Array.from({ length: base.players }, () => []), turn: 0, drawn: -1, over: false, log: "" };
  },
  applyAction: (s, a, player) => {
    if (s.over) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "flip") {
      if (!canFlip(s)) return { ok: false, reason: "いまはめくれません" };
      return { ok: true, state: { ...s, drawn: s.deck[0], deck: s.deck.slice(1) } };
    }
    if (a?.type === "place") {
      if (!placeRows(s).includes(a.row)) return { ok: false, reason: "その列にはおけません" };
      const rows = s.rows.map((r, i) => (i === a.row ? [...r, s.drawn] : r));
      return { ok: true, state: settle({ ...s, rows, drawn: -1, turn: nextTurn(s, player), log: "" }, -1) };
    }
    if (a?.type === "take") {
      if (!takeableRows(s).includes(a.row)) return { ok: false, reason: "その列は取れません" };
      const collected = s.collected.map((c, i) => (i === player ? [...c, ...s.rows[a.row]] : c));
      const takenBy = s.takenBy.map((t, i) => (i === a.row ? player : t));
      const done = s.done.map((d, i) => d || i === player);
      return { ok: true, state: settle({ ...s, collected, takenBy, done, log: `${labelOf(s.names, player)}が列を取った`, turn: nextTurn({ ...s, done }, player) }, player) };
    }
    return { ok: false, reason: "その操作はできません" };
  },
  getTurn: (s) => (s.over ? -1 : s.turn),
  getResult: (s) => (s.over ? rankResult(s.collected.map(scoreOf), (i) => labelOf(s.names, i), "点", "集めた色の点") : null),
  // CPU：取ったときに点がふえる列があれば取る（2まい以上）。めくったら、いちばん点が上がる（下がらない）列へ
  cpuAction: (s, p, seed) => {
    const rand = seededRandom(seed);
    const gain = (cards: number[]) => scoreOf([...s.collected[p], ...cards]) - scoreOf(s.collected[p]);
    if (s.drawn >= 0) {
      const rows = placeRows(s);
      // 自分がほしい列には良いカード、ほかの列にはいらないカードを
      return { type: "place", row: pickBest(rows, (r) => gain([...s.rows[r], s.drawn]) - gain(s.rows[r]) - s.rows[r].length * 0.2, rand) };
    }
    const takes = takeableRows(s);
    const best = takes.length ? pickBest(takes, (r) => gain(s.rows[r]), rand) : -1;
    if (best >= 0 && (!canFlip(s) || (gain(s.rows[best]) >= 3 && s.rows[best].length >= 2) || s.rows[best].length >= ROW_MAX)) return { type: "take", row: best };
    if (canFlip(s)) return { type: "flip" };
    return { type: "take", row: best };
  },
});
