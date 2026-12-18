import type { CpuLevel, GameResult, GameRules } from "./types";

/** 履歴の再現に使う、ゲームのルールの部分（画面つきのゲームでも、ルールだけでもよい） */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rules = Pick<GameRules<any, any, any>, "createInitialState" | "applyAction" | "getResult">;

/** 通信・保存の対象になるのは「開始条件＋操作の履歴」だけ。 */
export type LogEntry =
  | { kind: "action"; player: number; action: unknown }
  | { kind: "resign"; player: number };

export interface Session {
  gameId: string;
  options: unknown;
  seed: number;
  /** 遊ぶ人数（人だけ。なければ 2） */
  players?: number;
  /** 遊ぶ人が入力した名前（席の順。名前がない席・CPU の席は ""。名前を使うゲームだけ） */
  names?: string[];
  /** CPU の強さ（CPU が入るゲームだけ。なければ「普通」） */
  cpuLevel?: CpuLevel;
  log: LogEntry[];
}

export interface Replayed {
  state: unknown;
  result: GameResult | null;
  /** 直近で拒否された手があれば、その理由 */
  error: string | null;
}

/** 決まったシードでセッションを作る（オンライン対戦で両端末が同じ初期状態から始めるため） */
export function makeSession(gameId: string, options: unknown, seed: number, players = 2, names?: string[]): Session {
  return names?.some((x) => x) ? { gameId, options, seed, players, names, log: [] } : { gameId, options, seed, players, log: [] };
}

export const playerCount = (session: Session): number => session.players ?? 2;

/** 初期状態＋履歴から状態を再現する（両端末で同じ結果になる） */
export function replay(game: Rules, session: Session): Replayed {
  const n = playerCount(session);
  let state = game.createInitialState(session.options, session.seed, n, session.names ?? []);
  let result: GameResult | null = game.getResult(state);
  for (const entry of session.log) {
    if (result) break;
    if (entry.kind === "resign") {
      // 2人なら相手の勝ち。3人以上なら、降参した人以外みんなの勝ち
      const others = Array.from({ length: n }, (_, i) => i).filter((i) => i !== entry.player);
      result = n === 2 ? { winner: others[0], reason: "降参" } : { winner: null, winners: others, reason: "降参" };
      break;
    }
    const r = game.applyAction(state, entry.action, entry.player);
    if (!r.ok) return { state, result, error: r.reason };
    state = r.state;
    result = game.getResult(state);
  }
  return { state, result, error: null };
}

/** 操作を検証して履歴に追加する。不正なら理由を返す。 */
export function tryAppend(
  game: Rules,
  session: Session,
  entry: LogEntry,
): { ok: true; session: Session } | { ok: false; reason: string } {
  const base = replay(game, session);
  if (base.error) return { ok: false, reason: base.error };
  // 勝負がついたあとの操作は足さない（足しても再現では無視されるが、履歴だけが伸びて結果の画面が出し直しになる）
  if (base.result) return { ok: false, reason: "ゲームはもう終わっています" };
  if (!entry || typeof entry !== "object") return { ok: false, reason: "その操作はできません" };
  if (entry.kind !== "resign") {
    const r = game.applyAction(base.state, entry.action, entry.player);
    if (!r.ok) return { ok: false, reason: r.reason };
  }
  return { ok: true, session: { ...session, log: [...session.log, entry] } };
}
