/**
 * オンライン対戦の同期の決まりごと（通信を含まない純粋な関数。テストしやすいように分けている）
 *
 * 部屋に2人そろったら、まず「部屋の中の設定」（遊ぶゲーム・チーム・開始オプション）を決める。
 * 対局中は「履歴に1件足した」ことだけを送る。つながり直したときは、お互いに
 * 進み具合を伝え合い、進んでいる側が対局全体（マッチ）を送り直す。
 */
import type { LogEntry, Session } from "../session";

/** 部屋を作った人（host）の席。"random" なら対局開始時にランダムで決める */
export type HostSeatChoice = 0 | 1 | "random";

/** 部屋の中の設定（対局前に2人で決める） */
export interface Lobby {
  gameId: string;
  options: unknown;
  hostSeat: HostSeatChoice;
}

/** 進行中の対局。席は host 基準で持つ（guest の席は 1 - hostSeat） */
export interface Match {
  session: Session;
  hostSeat: number;
}

/** DataChannel で送り合うメッセージ */
export type PeerMessage =
  /** つながった直後に、手元の対局の進み具合を伝える（対局していなければ null） */
  | { t: "hello"; progress: Progress | null }
  /** 部屋の中の設定を変えた。相手の画面にも反映する */
  | { t: "lobby"; lobby: Lobby }
  /** この設定で対局をはじめる */
  | { t: "start"; match: Match }
  /** 履歴の index 番目に entry を追加した */
  | { t: "entry"; index: number; entry: LogEntry }
  /** 対局全体を送り直す（再接続時・食い違い時） */
  | { t: "sync"; match: Match }
  /** 食い違ったので全体を送ってほしい */
  | { t: "need-sync" }
  /** もう一局：部屋の中の設定に戻る */
  | { t: "setup" };

export interface Progress {
  len: number;
  seed: number;
}

/**
 * hello を受け取ったとき、自分が対局全体を送り直すべきか。
 * - 自分だけが対局中なら送る（相手はリロード等で対局を失っている）
 * - 同じ対局（シードが同じ）なら、履歴が長い側が送る
 * - 別の対局になっていたら、部屋を作った側（host）を正とする
 */
export function shouldSendSync(mine: Progress | null, theirs: Progress | null, isHost: boolean): boolean {
  if (!mine) return false;
  if (!theirs) return true;
  if (mine.seed === theirs.seed) return mine.len > theirs.len;
  return isHost;
}

/** 受け取った entry をどう扱うか */
export function classifyEntry(localLen: number, index: number): "append" | "duplicate" | "gap" {
  if (index === localLen) return "append";
  if (index < localLen) return "duplicate";
  return "gap";
}

/** 自分の席（host 基準の席から求める） */
export const seatOf = (isHost: boolean, hostSeat: number): number => (isHost ? hostSeat : 1 - hostSeat);

/** 対局開始時に host の席を決める。ランダムはシードから決める（決定的） */
export function resolveHostSeat(choice: HostSeatChoice, seed: number): number {
  if (choice === "random") return Math.floor(seed / 2) % 2;
  return choice;
}

/** 切断から何秒で対局を終わりにするか */
export const RECONNECT_LIMIT_MS = 60_000;
