import { dieRoll, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { ApplyResult, GameResult } from "../../platform/types";

import { SEAT_NAMES } from "../../platform/kit/party";
export { SEAT_NAMES };

export type SugorokuCourse = "short" | "long";
export interface SugorokuOptions {
  course: SugorokuCourse;
}
/** コースのマスの並び（縦長）。マスは cols×rows 個で、左下のスタートから右上（か左上）のゴールまで、じぐざぐにつながる */
export const COURSES: Record<SugorokuCourse, { cols: number; rows: number }> = {
  short: { cols: 4, rows: 6 },
  long: { cols: 5, rows: 8 },
};
export const COURSE_IDS = Object.keys(COURSES) as SugorokuCourse[];

/** しかけのマス：go＝進む、back＝戻る、rest＝1回休み、again＝もう1回ふれる */
export type Special = { kind: "go"; n: number } | { kind: "back"; n: number } | { kind: "rest" } | { kind: "again" };

export type SugorokuAction = { type: "roll" };

export interface SugorokuState {
  cols: number;
  rows: number;
  /** マスの数（スタート0〜ゴール length-1） */
  length: number;
  /** マスごとのしかけ（なければ null） */
  specials: (Special | null)[];
  players: number;
  names: string[];
  seed: number;
  /** これまでに振った回数（サイコロの目はシードとこの回数から決まる） */
  rolls: number;
  /** 席ごとのいるマス */
  pos: number[];
  /** 次の番を1回休む席 */
  rest: boolean[];
  turn: number;
  /** 直前に振った結果 */
  last: { player: number; die: number; from: number; to: number; special: Special | null; skipped: number[] } | null;
  /** ゴールした席（まだなら -1） */
  winner: number;
}

/** 後の番の人ほど、スタートの少し先から始まる（人数ごと、番の順に。先に振る人が有利にならないように） */
export const HEAD_START: Record<number, number[]> = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

export function createInitialState(options: SugorokuOptions, seed: number, players: number, names: string[]): SugorokuState {
  const { cols, rows } = COURSES[COURSE_IDS.includes(options?.course) ? options.course : "short"];
  const length = cols * rows;
  const n = Math.max(2, Math.min(4, players));
  return {
    cols,
    rows,
    length,
    specials: makeSpecials(length, seed),
    players: n,
    names: Array.from({ length: n }, (_, i) => names[i] ?? ""),
    seed,
    rolls: 0,
    pos: [...HEAD_START[n]],
    rest: Array(n).fill(false),
    turn: 0,
    last: null,
    winner: -1,
  };
}

/** しかけのマスをシードから決める（スタート・ゴールの近くには置かない。隣どうしにも置かない） */
export function makeSpecials(length: number, seed: number): (Special | null)[] {
  const rand = seededRandom(seed ^ 0x5bd1e995);
  const list: (Special | null)[] = Array(length).fill(null);
  const kinds: Special[] = [{ kind: "go", n: 2 }, { kind: "back", n: 3 }, { kind: "rest" }, { kind: "again" }, { kind: "go", n: 3 }, { kind: "back", n: 2 }];
  const want = Math.floor(length / 5);
  let k = 0;
  for (const p of shuffled(Array.from({ length: length - 5 }, (_, i) => i + 2), rand)) {
    if (k >= want) break;
    if (list[p - 1] || list[p + 1]) continue;
    list[p] = kinds[k % kinds.length];
    k++;
  }
  return list;
}

/** マスの場所（列・行。行0が一番上）。スタートは左下で、1段ごとに向きが変わる */
export function cellAt(s: { cols: number; rows: number }, i: number): { r: number; c: number } {
  const fromBottom = Math.floor(i / s.cols);
  const k = i % s.cols;
  return { r: s.rows - 1 - fromBottom, c: fromBottom % 2 === 0 ? k : s.cols - 1 - k };
}

export function applyAction(s: SugorokuState, action: SugorokuAction, player: number): ApplyResult<SugorokuState> {
  if (s.winner >= 0) return { ok: false, reason: "ゲームはもう終わっています" };
  if (player !== s.turn) return { ok: false, reason: "まだあなたの番ではありません" };
  if (action?.type !== "roll") return { ok: false, reason: "その操作はできません" };
  const die = dieRoll(s.seed, s.rolls);
  const goal = s.length - 1;
  const from = s.pos[player];
  let to = Math.min(goal, from + die);
  // しかけは、止まったマスの1回だけ（進んだ先・戻った先のしかけは使わない）
  const special = to < goal ? s.specials[to] : null;
  const rest = [...s.rest];
  let again = false;
  if (special?.kind === "go") to = Math.min(goal, to + special.n);
  if (special?.kind === "back") to = Math.max(0, to - special.n);
  if (special?.kind === "rest") rest[player] = true;
  if (special?.kind === "again") again = true;
  const pos = [...s.pos];
  pos[player] = to;
  const winner = to >= goal ? player : -1;
  // 次の番：休む人は飛ばす（飛ばしたら休みはおしまい）
  let turn = player;
  const skipped: number[] = [];
  if (winner < 0 && !again) {
    turn = (player + 1) % s.players;
    for (let i = 0; i < s.players && rest[turn]; i++) {
      rest[turn] = false;
      skipped.push(turn);
      turn = (turn + 1) % s.players;
    }
  }
  return { ok: true, state: { ...s, rolls: s.rolls + 1, pos, rest, turn, winner, last: { player, die, from, to, special, skipped } } };
}

export const getTurn = (s: SugorokuState) => (s.winner >= 0 ? -1 : s.turn);

export function getResult(s: SugorokuState): GameResult | null {
  if (s.winner < 0) return null;
  // ゴールした人の勝ち。詳しい記録は、ゴールまで残りのマスの少ない順
  const left = s.pos.map((p) => s.length - 1 - p);
  const r = rankResult(left, (i) => s.names[i] || SEAT_NAMES[i], "マス", "ゴール！", true);
  return { winner: s.winner, reason: "ゴール！", details: r.details?.map((d) => d.replace(/　0マス$/, "　ゴール").replace(/(\d+)マス$/, "残り$1マス")) };
}

/** しかけの短い名前（マスに書く） */
export function specialText(sp: Special): string {
  switch (sp.kind) {
    case "go":
      return `${sp.n}進む`;
    case "back":
      return `${sp.n}戻る`;
    case "rest":
      return "1回休み";
    case "again":
      return "もう1回";
  }
}
