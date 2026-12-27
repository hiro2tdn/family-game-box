import { labelOf, partyBase, type PartyBase } from "../../platform/kit/party";
import { seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import type { ApplyResult, GameResult } from "../../platform/types";
import { DIGITS } from "./digits";

/**
 * 「1桁ずつ答える」（円周率チャレンジ）：円周率の続きを、数字のボタン（はじめ）かマイクで1桁ずつ答え、何桁まで言えるかを競う。
 * みんな同時に、それぞれのペースで言う（時間の制限はない）。挑戦は1人1回。
 * 声の聞き取りと判定はその人のスマホでして（hear.ts）、言い終わるごとに、どこまで合っていたかを送る
 */

/** この回数まちがえたら終わり（聞きまちがいもあるので、1回では終わらない） */
export const MISSES = 3;

/** 1人の挑戦 */
export interface Run {
  /** 言えた桁の数 */
  reach: number;
  /** まちがえた回数 */
  misses: number;
  /** 数字のボタンを使った */
  typed: boolean;
}
export interface PiVoiceState extends PartyBase {
  /** runs[席]：みんなの挑戦（途中のものも） */
  runs: Run[];
}
/**
 * to は今までに言えた桁の数。wrong は違う数字が聞こえたとき、その数字。misses はこれを入れたまちがいの回数
 * （同じ数字を続けてまちがえても別の操作になるように。まったく同じ操作は、サーバーが二度押しとして捨てる）
 */
export interface PiVoiceAction {
  type: "say";
  to: number;
  wrong: string | null;
  misses: number;
  typed: boolean;
}

/** その挑戦が終わったか（決まった回数まちがえたか、全部言えた） */
export const runDone = (r: Run): boolean => r.misses >= MISSES || r.reach >= DIGITS;
export const isOver = (s: PiVoiceState): boolean => s.runs.every(runDone);

const REFUSED = { ok: false, reason: "その操作はできません" } as const;

/** 選んだ答え方が「1桁ずつ答える」のときのルール（rules.ts から呼ぶ） */
export const voiceRules = {
  createInitialState: (_seed: number, players: number, names: string[]): PiVoiceState => {
    const base = partyBase(players, names, 1);
    return { ...base, runs: Array.from({ length: base.players }, () => ({ reach: 0, misses: 0, typed: false })) };
  },
  applyAction: (s: PiVoiceState, a: PiVoiceAction, player: number): ApplyResult<PiVoiceState> => {
    const run = s.runs[player];
    if (!run || a?.type !== "say") return REFUSED;
    if (runDone(run)) return { ok: false, reason: "挑戦はもう終わっています" };
    if (!Number.isInteger(a.to) || a.to < run.reach || a.to > DIGITS) return REFUSED;
    if (a.wrong !== null && !(typeof a.wrong === "string" && /^\d$/.test(a.wrong))) return REFUSED;
    const misses = run.misses + (a.wrong !== null ? 1 : 0);
    if (a.misses !== misses) return REFUSED;
    const next: Run = { reach: a.to, misses, typed: run.typed || a.typed === true };
    return { ok: true, state: { ...s, runs: s.runs.map((r, i) => (i === player ? next : r)) } };
  },
  /** まだ挑戦の途中の席 */
  getActors: (s: PiVoiceState): number[] => s.runs.flatMap((r, i) => (runDone(r) ? [] : [i])),
  // 合っている間は何度も送るので鳴らさない（音がマイクに入らないように）
  quietAction: (a: PiVoiceAction): boolean => a.wrong === null && a.to < DIGITS,
  getResult: (s: PiVoiceState): GameResult | null =>
    isOver(s)
      ? rankResult(
          s.runs.map((r) => r.reach),
          (i) => labelOf(s.names, i),
          "桁",
          "1回勝負",
        )
      : null,
  cpuAction: (s: PiVoiceState, player: number, seed: number): PiVoiceAction => {
    const rand = seededRandom(seed);
    const run = s.runs[player];
    const to = Math.min(DIGITS, run.reach + Math.floor(rand() * 12));
    const wrong = rand() < 0.5 ? String(Math.floor(rand() * 10)) : null;
    return { type: "say", to, wrong, misses: run.misses + (wrong !== null ? 1 : 0), typed: false };
  },
};
