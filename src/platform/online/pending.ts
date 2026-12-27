/**
 * 送った操作の控え。通信が切れたときに送った操作は、サーバーに届かないまま消えることがある
 * （時間を計るゲームの画面は1回だけ送るので、消えるとみんなが待ったまま進まなくなる）。
 * 届いたと分かる（サーバーの見え方の acked が、その操作の番号 n 以上になる）まで覚えておき、つなぎ直したら送り直す。
 * もう届いていた操作は、サーバーが番号 n を見て捨てる（hub.ts の act）ので、2回数えられることはない
 */
import type { ClientMessage, MatchView } from "./sync";

export type ActMessage = Extract<ClientMessage, { t: "act" }>;

/** 覚えておく操作の数の上限（これより古いものは捨てる） */
const KEEP_MAX = 20;

export class PendingActs {
  private list: ActMessage[] = [];
  private last = 0;

  /**
   * 今のゲームでの操作を、送る形にする。keep なら届いたと分かるまで覚えておく。
   * 番号は、ページを読み込み直したあとも前より大きくなるように、時刻から作る
   */
  make(match: MatchView, action: unknown, keep: boolean): ActMessage {
    this.last = Math.max(this.last + 1, (match.acked ?? 0) + 1, Date.now());
    const msg: ActMessage = { t: "act", id: match.id, step: match.step, action, n: this.last };
    if (keep) this.list = [...this.unsent(match), msg].slice(-KEEP_MAX);
    return msg;
  }

  /** つなぎ直したあと、サーバーの今のゲームを見て、送り直す操作（送った順。別のゲームや、終わったゲームのものは捨てる） */
  resend(match: MatchView | null): ActMessage[] {
    this.list = match && !match.result ? this.unsent(match) : [];
    return this.list;
  }

  private unsent(match: MatchView): ActMessage[] {
    return this.list.filter((m) => m.id === match.id && (m.n ?? 0) > (match.acked ?? 0));
  }
}
