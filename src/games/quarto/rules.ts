import { pick, pickBest } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { defineRules } from "../../platform/types";

/**
 * とくちょうならべ：16このこまは「色・高さ・形・あな」の4つのとくちょうがそれぞれちがう。
 * 自分の番には、前の人がえらんだこまを 4×4 の盤におき、次の人がおくこまをえらんでわたす。
 * たて・よこ・ななめの4つが、どれか1つのとくちょうでそろったら、おいた人の勝ち
 */
export const N = 4;
/** こまの番号 0〜15 の、4つのビットがとくちょう（1：赤／青、2：高い／低い、4：まる／しかく、8：あなあり／なし） */
export const FEATURES = ["色", "高さ", "形", "あな"];
export const LINES: number[][] = [
  ...[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => r * N + c)),
  ...[0, 1, 2, 3].map((c) => [0, 1, 2, 3].map((r) => r * N + c)),
  [0, 5, 10, 15],
  [3, 6, 9, 12],
];

export interface QuartoState extends PartyBase {
  board: number[];
  /** つぎにおくこま（-1 なら、まだえらんでいない） */
  piece: number;
  phase: "give" | "place";
  turn: number;
  winner: number;
  /** そろった列（勝ったとき） */
  line: number[] | null;
}
export type QuartoAction = { type: "give"; piece: number } | { type: "place"; at: number };

export const unused = (s: QuartoState) => Array.from({ length: 16 }, (_, k) => k).filter((k) => k !== s.piece && !s.board.includes(k));
/** その列が、どれか1つのとくちょうでそろっているか */
export function sameLine(board: number[], line: number[]): boolean {
  if (line.some((i) => board[i] < 0)) return false;
  const and = line.reduce((a, i) => a & board[i], 15);
  const or = line.reduce((a, i) => a | board[i], 0);
  return and !== 0 || or !== 15;
}
export const isOver = (s: QuartoState) => s.winner >= 0 || s.board.every((b) => b >= 0);

export const rules = defineRules<QuartoState, QuartoAction, Record<string, never>>({
  id: "quarto",
  name: "とくちょうならべ",
  category: "board",
  description: "こまをおいて、色・高さ・形・あなのどれかが同じ4つをならべる。おくこまは前の人がえらぶ（2〜4人。足りない席は CPU）",
  howToPlay: [
    "16このこまは「色（赤・青）」「高さ」「形（まる・しかく）」「あな（あり・なし）」がみんなちがいます。",
    "自分の番には、前の人がえらんだこまを盤のあいているところにおき、次の人がおくこまをえらんでわたします。",
    "たて・よこ・ななめの4つが、どれか1つのとくちょうでそろったら、おいた人の勝ち。だれのこまでもかまいません。",
    "わたすこまで、次の人にそろえさせないのがコツ。盤がうまったら引き分け。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, _seed, players, names) => ({ ...partyBase(players, names), board: Array(16).fill(-1), piece: -1, phase: "give", turn: 0, winner: -1, line: null }),
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (player !== s.turn) return { ok: false, reason: "あなたの番ではありません" };
    if (a?.type === "place" && s.phase === "place") {
      if (!Number.isInteger(a.at) || a.at < 0 || a.at >= 16 || s.board[a.at] >= 0) return { ok: false, reason: "そこにはおけません" };
      const board = s.board.map((b, i) => (i === a.at ? s.piece : b));
      const line = LINES.find((l) => l.includes(a.at) && sameLine(board, l)) ?? null;
      return { ok: true, state: { ...s, board, piece: -1, phase: "give", winner: line ? player : -1, line } };
    }
    if (a?.type === "give" && s.phase === "give") {
      if (!unused(s).includes(a.piece)) return { ok: false, reason: "そのこまはわたせません" };
      return { ok: true, state: { ...s, piece: a.piece, phase: "place", turn: nextSeat(s, player) } };
    }
    return { ok: false, reason: "いまはできません" };
  },
  getTurn: (s) => (isOver(s) ? -1 : s.turn),
  getResult: (s) =>
    s.winner >= 0
      ? { winner: s.winner, reason: `${labelOf(s.names, s.winner)}が4つそろえた` }
      : isOver(s)
        ? { winner: null, reason: "盤がうまった（引き分け）" }
        : null,
  // CPU：そろえられるならそろえる。わたすときは、次の人がそろえられないこまをえらぶ
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const empty = s.board.map((_b, i) => i).filter((i) => s.board[i] < 0);
    const winsWith = (piece: number) => empty.some((at) => {
      const board = s.board.map((b, i) => (i === at ? piece : b));
      return LINES.some((l) => l.includes(at) && sameLine(board, l));
    });
    if (s.phase === "place") {
      return {
        type: "place",
        at: pickBest(empty, (at) => {
          const board = s.board.map((b, i) => (i === at ? s.piece : b));
          if (LINES.some((l) => l.includes(at) && sameLine(board, l))) return 100;
          // 置いたあとに、わたせる安全なこまが多いほどよい
          const after = { ...s, board, piece: -1 };
          const free = after.board.map((_b, i) => i).filter((i) => after.board[i] < 0);
          const safe = unused(after).filter((pc) => !free.some((at2) => {
            const b2 = board.map((b, i) => (i === at2 ? pc : b));
            return LINES.some((l) => l.includes(at2) && sameLine(b2, l));
          }));
          return safe.length;
        }, rand),
      };
    }
    const options = unused(s);
    const safe = options.filter((pc) => !winsWith(pc));
    return { type: "give", piece: pick(safe.length ? safe : options, rand) };
  },
});
