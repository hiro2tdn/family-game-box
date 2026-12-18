/**
 * オンライン対戦の接続を受け持つ。
 *
 * 部屋（Durable Object）に WebSocket で入り、ゲームのメッセージもすべてその WebSocket で送る。
 * 部屋のサーバーは宛先の人へそのまま中継するだけ（中身は読まない）。スマホどうしが直接つながることはないので、
 * 相手に自分の IP アドレスが渡らず、どんな回線でもつながる。
 *
 * やりとりの形は「中継役（hub。部屋のサーバーが決める）を真ん中にした星形」。
 * ほかの人は中継役とだけやりとりし、そのほかの人どうしのやりとりは中継役が中継する（OnlinePlay.tsx）。
 * 中継役が部屋を出たり戻ってこなかったりすると、部屋のサーバーが別の人に引き継ぐ。
 * 中継役かどうかで、できることは変わらない。
 *
 * 「つながっている相手」（links）は、部屋の WebSocket につながっていて、やりとりする相手（中継役はほかの全員、ほかの人は中継役）。
 */
import { type ClientToRoom, type MemberId, type RoomToClient } from "../../shared/room-protocol";
import { keyQuery } from "../family";
import type { PeerMessage } from "./sync";

/** 自分の接続の段階 */
export type LinkPhase =
  /** 部屋につないでいる */
  | "connecting"
  /** 部屋に入ったが、やりとりする相手がいない（中継役でなければ、中継役がいない） */
  | "waiting"
  /** 相手とつながっている（中継役は、ほかの誰か1人以上と） */
  | "connected";

export interface Welcome {
  member: MemberId;
  token: string;
  hub: MemberId;
}

export interface LinkHandlers {
  onWelcome: (w: Welcome) => void;
  /** 中継役が変わった */
  onHub: (hub: MemberId) => void;
  onPhase: (phase: LinkPhase) => void;
  /** つながっている相手が変わった（中継役：つながっている人の一覧。ほかの人：中継役とつながっていれば [中継役]） */
  onLinks: (members: MemberId[]) => void;
  /** member とつながった（または、つながり直した） */
  onOpen: (member: MemberId) => void;
  onMessage: (msg: PeerMessage, from: MemberId) => void;
  /** member が「部屋を出る」で部屋を出た */
  onPeerGone: (member: MemberId) => void;
  /** 部屋に入れなかった（満員など） */
  onError: (message: string) => void;
}

/**
 * 生存確認の間隔と、見切りをつけるまでの時間。
 * スマホは画面を消したりアプリを切り替えたりすると、通信が切れても「つながったまま」に見えることがある。
 * 定期的に部屋のサーバーへ ping を送り、返事がなければ切れたとみなしてつなぎ直す。
 * サーバーも、ping が届かなくなった人を「切れた」として、ほかの人に知らせる（room.ts の STALE_MS）。
 */
/** 確かめる処理を動かす間隔 */
const TICK_MS = 2000;
/** 部屋の WebSocket：この間隔で ping を送る */
export const ROOM_PING_MS = 6000;
/** 部屋の WebSocket：ping を送ってから返事を待つ時間 */
const ROOM_PONG_WAIT_MS = 5000;
/** この間タイマーが動いていなければ、画面が止まっていた（スリープなど）とみなす */
const SUSPEND_GAP_MS = TICK_MS * 5;

/** 部屋の WebSocket の生存確認の文字列（サーバーが自動で pong を返す） */
const ROOM_PING = "ping";
const ROOM_PONG = "pong";

export class OnlineLink {
  private ws: WebSocket | null = null;
  /** 部屋の WebSocket につながっている、他の人 */
  private present = new Set<MemberId>();
  /** onLinks・onOpen で最後に知らせた、つながっている相手 */
  private linked = new Set<MemberId>();
  private me: MemberId | null = null;
  private name = "";
  private hub: MemberId | null = null;
  private token: string | null;
  private closed = false;
  private wsRetry = 0;
  private wsTimer: number | undefined;
  private phase: LinkPhase = "connecting";
  private tickTimer: number | undefined;
  private lastTick = Date.now();
  private lastRoomPing = 0;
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

  /** 自分の名前を部屋に知らせる。つなぎ直したときも送り直す */
  setName(name: string) {
    this.name = name;
    this.sendRoom({ type: "name", name });
  }

  /** つながっている相手に送る。to を省くと、つながっている全員に送る */
  send(msg: PeerMessage, to?: MemberId): boolean {
    const links = this.links();
    const targets = to === undefined ? links : links.filter((m) => m === to);
    if (targets.length === 0) return false;
    return this.sendRoom({ type: "relay", to: targets, data: msg });
  }

  /** つながっている相手の一覧 */
  links(): MemberId[] {
    if (this.ws?.readyState !== WebSocket.OPEN || this.me === null) return [];
    return [...this.present].filter((m) => this.wants(m)).sort((a, b) => a - b);
  }

  /** 部屋のサーバーから見て、部屋にいるほかの人（やりとりしない相手も含む） */
  presentMembers(): MemberId[] {
    return [...this.present];
  }

  // ---- 部屋（WebSocket） ----
  private openSocket() {
    if (this.closed) return;
    this.updatePhase();
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const q = `?${keyQuery()}` + (this.token ? `&token=${encodeURIComponent(this.token)}` : "");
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
        this.present.clear();
        this.refreshLinks();
        this.h.onError("この部屋は別の画面で開かれています。こちらの画面は閉じてください");
        return;
      }
      this.socketLost(false);
    };
    ws.onopen = () => {
      this.wsRetry = 0;
      this.lastRoomPing = Date.now();
    };
  }

  /** 部屋の WebSocket が切れた（または返事がなく見切った）。つなぎ直す */
  private socketLost(now: boolean) {
    const ws = this.ws;
    this.ws = null;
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
    this.present.clear();
    this.refreshLinks();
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

  /** 部屋の WebSocket が生きているか確かめる。返事がなければつなぎ直す */
  private pingRoom() {
    const ws = this.ws;
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      // つなぎ直し待ちなら、待たずにすぐつなぐ
      if (!this.closed) this.socketLost(true);
      return;
    }
    if (ws.readyState !== WebSocket.OPEN) return;
    this.lastRoomPing = Date.now();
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
    if (suspended || now - this.lastRoomPing >= ROOM_PING_MS) this.pingRoom();
  };

  /** 画面に戻ってきた・ネットにつながった：待たずに確かめる */
  private checkNow = () => {
    if (this.closed) return;
    this.lastTick = Date.now();
    this.pingRoom();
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

  private amHub() {
    return this.me !== null && this.me === this.hub;
  }

  /** やりとりする相手か（中継役はほかの人全員と、ほかの人は中継役とだけ） */
  private wants(member: MemberId) {
    if (this.me === null || member === this.me) return false;
    return this.amHub() || member === this.hub;
  }

  /**
   * つながっている相手を数え直して、変わっていれば知らせる。
   * reopen の人は、つながったままでも「つながり直した」として onOpen を出す（入り直した人とは最初からやりとりし直す）
   */
  private refreshLinks(reopen?: MemberId) {
    const now = this.links();
    const opened = now.filter((m) => !this.linked.has(m) || m === reopen);
    const changed = now.length !== this.linked.size || now.some((m) => !this.linked.has(m));
    this.linked = new Set(now);
    this.updatePhase();
    if (changed || opened.length > 0) this.h.onLinks(now);
    for (const m of opened) {
      // onLinks などの中で、つながりが変わっていたら知らせない
      if (this.linked.has(m)) this.h.onOpen(m);
    }
  }

  private onRoomMessage(msg: RoomToClient) {
    switch (msg.type) {
      case "welcome":
        this.me = msg.member;
        this.hub = msg.hub;
        this.token = msg.token;
        this.present = new Set(msg.present.filter((m) => m !== msg.member));
        // つなぎ直した：前につながっていた相手とも、最初からやりとりし直す
        this.linked.clear();
        this.h.onWelcome({ member: msg.member, token: msg.token, hub: msg.hub });
        if (this.name) this.sendRoom({ type: "name", name: this.name });
        this.refreshLinks();
        break;
      case "hub":
        if (this.hub === msg.member) return;
        this.hub = msg.member;
        this.h.onHub(msg.member);
        this.refreshLinks();
        break;
      case "peer-joined":
        this.present.add(msg.member);
        this.refreshLinks(msg.member);
        break;
      case "peer-left":
        this.present.delete(msg.member);
        if (msg.final) this.h.onPeerGone(msg.member);
        this.refreshLinks();
        break;
      case "relay":
        if (this.linked.has(msg.from)) this.h.onMessage(msg.data as PeerMessage, msg.from);
        break;
      case "error":
        this.closed = true;
        this.h.onError(msg.message);
        break;
    }
  }

  private updatePhase() {
    let p: LinkPhase;
    if (this.ws?.readyState !== WebSocket.OPEN || this.me === null) p = "connecting";
    else if (this.links().length > 0) p = "connected";
    else p = "waiting";
    if (this.phase === p) return;
    this.phase = p;
    this.h.onPhase(p);
  }
}
