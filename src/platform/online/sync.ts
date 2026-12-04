/**
 * オンライン対戦の同期の決まりごと（通信を含まない純粋な関数。テストしやすいように分けている）
 *
 * 通常は「履歴に1件足した」ことだけを送る。つながり直したときは、お互いに
 * 履歴の長さとシードを伝え合い、進んでいる側が全体（セッション）を送り直す。
 */
import type { LogEntry, Session } from "../session";

/** DataChannel で送り合うメッセージ */
export type PeerMessage =
  /** つながった直後に、手元の履歴の長さとシードを伝える */
  | { t: "hello"; len: number; seed: number }
  /** 履歴の index 番目に entry を追加した */
  | { t: "entry"; index: number; entry: LogEntry }
  /** 全体を送り直す（再接続時・食い違い時） */
  | { t: "sync"; session: Session }
  /** 食い違ったので全体を送ってほしい */
  | { t: "need-sync" }
  /** 対局前の設定（先手など）を変えた。相手の画面にも反映する */
  | { t: "options"; options: unknown }
  /** この設定・このシードで対局をはじめる */
  | { t: "start"; seed: number; options: unknown }
  /** もう一局：対局前の設定に戻る（同じ部屋のまま、先手などを選び直せる） */
  | { t: "setup" };

export interface Progress {
  len: number;
  seed: number;
}

/**
 * hello を受け取ったとき、自分が全体を送り直すべきか。
 * - 同じ対局（シードが同じ）なら、履歴が長い側が送る
 * - 別の対局（もう一局の知らせが届かなかった等）なら、部屋を作った側（host）を正とする
 */
export function shouldSendSync(mine: Progress, theirs: Progress, isHost: boolean): boolean {
  if (mine.seed === theirs.seed) return mine.len > theirs.len;
  return isHost;
}

/** 受け取った entry をどう扱うか */
export function classifyEntry(localLen: number, index: number): "append" | "duplicate" | "gap" {
  if (index === localLen) return "append";
  if (index < localLen) return "duplicate";
  return "gap";
}

/** 切断から何秒で対局を終わりにするか */
export const RECONNECT_LIMIT_MS = 60_000;
