import { pickBest } from "../../platform/kit/cpu";
import { neighborsOf, type GridSize } from "../../platform/kit/grid";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * とおせんぼ：隣あう2マスをうめる板を、順番に置いていく。
 * 自分の番に、もうおけるところがなかったら負け（その前に置いた人の勝ち）
 */
export const G: GridSize = { cols: 5, rows: 6 };

export interface DominoState extends PartyBase {
  /** マスをうめた人（-1 は空き。最初からふさがったマスは -2） */
  cells: number[];
  turn: number;
  last: [number, number] | null;
  /** だれかが置けなくなったら、その人 */
  stuck: number;
  lastBy: number;
}
export type DominoAction = { type: "place"; a: number; b: number };

export function placesOf(s: DominoState): [number, number][] {
  const out: [number, number][] = [];
  s.cells.forEach((c, i) => {
    if (c !== -1) return;
    for (const j of neighborsOf(G, i)) if (j > i && s.cells[j] === -1) out.push([i, j]);
  });
  return out;
}
export const isOver = (s: DominoState) => s.stuck >= 0;

export const rules = defineRules<DominoState, DominoAction, Record<string, never>>({
  id: "domino",
  name: "とおせんぼ",
  category: "board",
  description: "隣あう2マスに板を置いていく。自分の番に置けるところがなかったら負け",
  howToPlay: [
    "自分の番には、空いているマスを2つ（縦か 横に隣あう）選んで、板をおきます。",
    "自分の番に、もう板を置けるところがなかったら負け。そのときは、最後に板を置いた人の勝ちです。",
    "1マスだけのすきまを作って、次の人が置けないようにするのがコツ。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const rand = seededRandom(seed);
    const cells = Array(G.cols * G.rows).fill(-1) as number[];
    // 最初から2〜3マスふさがっている（シードで決まる）
    const n = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k++) cells[Math.floor(rand() * cells.length)] = -2;
    return { ...partyBase(players, names), cells, turn: 0, last: null, stuck: -1, lastBy: -1 };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type !== "place") return { ok: false, reason: "今はできません" };
    const [i, j] = a.a < a.b ? [a.a, a.b] : [a.b, a.a];
    if (!placesOf(s).some(([x, y]) => x === i && y === j)) return { ok: false, reason: "そこには置けません" };
    const next: DominoState = { ...s, cells: s.cells.map((c, k) => (k === i || k === j ? player : c)), last: [i, j], lastBy: player, turn: nextSeat(s, player) };
    return { ok: true, state: placesOf(next).length ? next : { ...next, stuck: next.turn } };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) => (isOver(s) ? { winner: s.lastBy, reason: `${labelOf(s.names, s.stuck)}が置けなくなった（最後に置いたのは${labelOf(s.names, s.lastBy)}）` } : null),
  // CPU：残りがすぐ0になるなら勝てる手。そうでなければ、置いたあとに置ける場所が「奇数」になるよう考えつつ、ばらばらに
  cpuAction: (s, _p, seed) => {
    const list = placesOf(s);
    const [a, b] = pickBest(list, ([i, j]) => {
      const t = { ...s, cells: s.cells.map((c, k) => (k === i || k === j ? 0 : c)) };
      const left = placesOf(t).length;
      if (left === 0) return 1000;
      // 次の人だけがおけて、その次が置けない形（残り1〜2）はさける
      return left <= 2 ? -100 : -left * 0.1;
    }, seededRandom(seed));
    return { type: "place", a, b };
  },
});
