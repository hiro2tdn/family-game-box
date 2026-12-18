/**
 * オンライン対戦の接続を受け持つ。
 *
 * 部屋（Durable Object）に WebSocket で入り、ゲームのメッセージもすべてその WebSocket でやりとりする。
 * 部屋のサーバーがゲームの判定役で（src/worker/hub.ts）、スマホはサーバーに操作などを送り、サーバーから届いたものに合わせる。
 * スマホどうしが直接つながることはないので、相手に自分の IP アドレスが渡らず、どんな回線でもつながる。
 * 切れたら自動でつなぎ直す。つなぎ直すと、サーバーが今の部屋の状態を全部送ってくれる。
 */
import { type ClientToRoom, type JoinErrorReason, type MemberId, type RoomToClient } from "../../shared/room-protocol";
import { BUILD_ID } from "../build";
import { keyQuery } from "../family";
import type { ClientMessage, ServerMessage } from "./sync";

/** 自分の接続の段階 */
export type LinkPhase =
  /** 部屋につないでいる（切れて、つなぎ直している） */
  | "connecting"
  /** 部屋につながっている */
  | "connected";

export interface Welcome {
  member: MemberId;
  token: string;
}

export interface LinkHandlers {
  onWelcome: (w: Welcome) => void;
  onPhase: (phase: LinkPhase) => void;
  /** 部屋のサーバーからのゲームのメッセージ */
  onMessage: (msg: ServerMessage) => void;
  /** 部屋に入れなかった（満員・アプリの版が古いなど） */
  onError: (reason: JoinErrorReason | "elsewhere", message: string) => void;
}

/**
 * 生存確認の間隔と、見切りをつけるまでの時間。
 * スマホは画面を消したりアプリを切り替えたりすると、通信が切れても「つながったまま」に見えることがある。
 * 定期的に部屋のサーバーへ ping を送り、返事がなければ切れたとみなしてつなぎ直す。
 * サーバーも、ping が届かなくなった人を「切れた」として、ほかの人に知らせる（room.ts の STALE_MS）。
 */
/** 確かめる処理を動かす間隔 */
const TICK_MS = 2000;
/** この間隔で ping を送る */
export const ROOM_PING_MS = 6000;
/** ping を送ってから返事を待つ時間 */
const ROOM_PONG_WAIT_MS = 5000;
/** この間タイマーが動いていなければ、画面が止まっていた（スリープなど）とみなす */
const SUSPEND_GAP_MS = TICK_MS * 5;

/** 生存確認の文字列（サーバーが自動で pong を返す） */
const ROOM_PING = "ping";
const ROOM_PONG = "pong";

export class OnlineLink {
  private ws: WebSocket | null = null;
  private welcomed = false;
  private token: string | null;
  private closed = false;
  private wsRetry = 0;
  private wsTimer: number | undefined;
  private phase: LinkPhase = "connecting";
  private tickTimer: number | undefined;
  private lastTick = Date.now();
  private lastPing = 0;
  private pongTimer: number | undefined;

  constructor(
    private code: string,
    token: string | null,
    private h: LinkHandlers,
  ) {
    this.token = token;
  }

  start() {
    this.openSocket();
    window.addEventListener("online", this.checkNow);
    window.addEventListener("pageshow", this.checkNow);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.tickTimer = window.setInterval(this.tick, TICK_MS);
  }

  /** 画面を離れるときに呼ぶ（部屋は残るので、リロード後につなぎ直せる） */
  close() {
    this.closed = true;
    window.removeEventListener("online", this.checkNow);
    window.removeEventListener("pageshow", this.checkNow);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.clearInterval(this.tickTimer);
    window.clearTimeout(this.pongTimer);
    window.clearTimeout(this.wsTimer);
    this.ws?.close();
  }

  /** 「部屋を出る」：部屋を出たことをみんなに知らせる */
  leave() {
    this.sendRoom({ type: "leave" });
    // leave が届くよう、少し待ってから閉じる
    window.setTimeout(() => this.close(), 300);
  }

  /** 部屋のサーバーへ送る。つながっていなければ送れない（false） */
  send(msg: ClientMessage): boolean {
    if (!this.welcomed) return false;
    return this.sendRoom({ type: "game", msg });
  }

  private openSocket() {
    if (this.closed) return;
    this.welcomed = false;
    this.updatePhase();
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const q = `?${keyQuery()}&v=${encodeURIComponent(BUILD_ID)}` + (this.token ? `&token=${encodeURIComponent(this.token)}` : "");
    const ws = new WebSocket(`${proto}//${location.host}/api/rooms/${this.code}/ws${q}`);
    this.ws = ws;
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      const text = String(e.data);
      if (text === ROOM_PONG) {
        window.clearTimeout(this.pongTimer);
        return;
      }
      try {
        this.onRoomMessage(JSON.parse(text) as RoomToClient);
      } catch (err) {
        console.warn("room message error", err);
      }
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closed) return;
      if (e.code === 4001) {
        // 同じ部屋・同じ人が別の画面（タブ）で開かれた：取り合いにならないよう、こちらは止める
        this.closed = true;
        this.welcomed = false;
        this.updatePhase();
        this.h.onError("elsewhere", "この部屋は別の画面で開かれています。こちらの画面は閉じてください");
        return;
      }
      this.socketLost(false);
    };
    ws.onopen = () => {
      this.wsRetry = 0;
      this.lastPing = Date.now();
    };
  }

  /** 接続が切れた（または返事がなく見切った）。つなぎ直す */
  private socketLost(now: boolean) {
    const ws = this.ws;
    this.ws = null;
    this.welcomed = false;
    window.clearTimeout(this.pongTimer);
    window.clearTimeout(this.wsTimer);
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      try {
        ws.close();
      } catch {
        /* すでに閉じている */
      }
    }
    this.updatePhase();
    if (this.closed) return;
    if (now) {
      this.wsRetry = 0;
      this.openSocket();
      return;
    }
    // 少し待ってからつなぎ直す（だんだん間隔を空ける）
    const delay = Math.min(1000 * 2 ** this.wsRetry, 8000);
    this.wsRetry++;
    this.wsTimer = window.setTimeout(() => this.openSocket(), delay);
  }

  /** 接続が生きているか確かめる。返事がなければつなぎ直す */
  private ping() {
    const ws = this.ws;
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      // つなぎ直し待ちなら、待たずにすぐつなぐ
      if (!this.closed) this.socketLost(true);
      return;
    }
    if (ws.readyState !== WebSocket.OPEN) return;
    this.lastPing = Date.now();
    window.clearTimeout(this.pongTimer);
    try {
      ws.send(ROOM_PING);
    } catch {
      this.socketLost(true);
      return;
    }
    this.pongTimer = window.setTimeout(() => {
      if (this.ws === ws && !this.closed) this.socketLost(true);
    }, ROOM_PONG_WAIT_MS);
  }

  /** 定期的な生存確認 */
  private tick = () => {
    if (this.closed) return;
    const now = Date.now();
    const suspended = now - this.lastTick > SUSPEND_GAP_MS;
    this.lastTick = now;
    if (suspended || now - this.lastPing >= ROOM_PING_MS) this.ping();
  };

  /** 画面に戻ってきた・ネットにつながった：待たずに確かめる */
  private checkNow = () => {
    if (this.closed) return;
    this.lastTick = Date.now();
    this.ping();
  };

  private onVisibility = () => {
    if (document.visibilityState === "visible") this.checkNow();
  };

  private sendRoom(msg: ClientToRoom): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  private onRoomMessage(msg: RoomToClient) {
    switch (msg.type) {
      case "welcome":
        this.token = msg.token;
        this.welcomed = true;
        this.h.onWelcome({ member: msg.member, token: msg.token });
        this.updatePhase();
        break;
      case "game":
        if (this.welcomed) this.h.onMessage(msg.msg as ServerMessage);
        break;
      case "error":
        this.closed = true;
        this.h.onError(msg.reason, msg.message);
        break;
    }
  }

  private updatePhase() {
    const p: LinkPhase = this.welcomed && this.ws?.readyState === WebSocket.OPEN ? "connected" : "connecting";
    if (this.phase === p) return;
    this.phase = p;
    this.h.onPhase(p);
  }
}
