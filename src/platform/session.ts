import type { AnyGameModule, GameResult } from "./types";

/** 通信・保存の対象になるのは「開始条件＋指し手の履歴」だけ。 */
export type LogEntry =
  | { kind: "action"; player: number; action: unknown }
  | { kind: "resign"; player: number };

export interface Session {
  gameId: string;
  options: unknown;
  seed: number;
  log: LogEntry[];
}

export interface Replayed {
  state: unknown;
  result: GameResult | null;
  /** 直近で拒否された手があれば、その理由 */
  error: string | null;
}

export function newSession(game: AnyGameModule, options: unknown): Session {
  return makeSession(game.id, options, Math.floor(Math.random() * 0x7fffffff));
}

/** 決まったシードでセッションを作る（オンライン対戦で両端末が同じ初期状態から始めるため） */
export function makeSession(gameId: string, options: unknown, seed: number): Session {
  return { gameId, options, seed, log: [] };
}

/** 初期状態＋履歴から状態を再現する（両端末で同じ結果になる） */
export function replay(game: AnyGameModule, session: Session): Replayed {
  let state = game.createInitialState(session.options, session.seed);
  let result: GameResult | null = game.getResult(state);
  for (const entry of session.log) {
    if (result) break;
    if (entry.kind === "resign") {
      result = { winner: 1 - entry.player, reason: "投了" };
      break;
    }
    const r = game.applyAction(state, entry.action, entry.player);
    if (!r.ok) return { state, result, error: r.reason };
    state = r.state;
    result = game.getResult(state);
  }
  return { state, result, error: null };
}

/** 指し手を検証して履歴に追加する。不正なら理由を返す。 */
export function tryAppend(
  game: AnyGameModule,
  session: Session,
  entry: LogEntry,
): { ok: true; session: Session } | { ok: false; reason: string } {
  const next = { ...session, log: [...session.log, entry] };
  const r = replay(game, next);
  if (r.error) return { ok: false, reason: r.error };
  return { ok: true, session: next };
}
