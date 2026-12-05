/**
 * オンライン対戦の接続を受け持つ。
 *
 * 1. 部屋（Durable Object）に WebSocket で入る。切れたら自動でつなぎ直す
 * 2. 中継役（hub。部屋のサーバーが決める）と、ほかの人それぞれの間で、
 *    部屋経由で WebRTC の接続情報を交換する（中継役が申し込み、ほかの人が応える）
 * 3. つながったら DataChannel で直接メッセージを送り合う（部屋のサーバーは通らない）
 *
 * つながり方は「中継役を真ん中にした星形」。ほかの人は中継役とだけつながり、
 * そのほかの人どうしのやりとりは中継役が中継する（OnlinePlay.tsx）。
 * 中継役が部屋を出たり戻ってこなかったりすると、部屋のサーバーが別の人に引き継ぎ、つなぎ直す。
 * 中継役かどうかで、できることは変わらない。
 */
import { type ClientToRoom, type CreateRoomResponse, type MemberId, type RoomToClient } from "../../shared/room-protocol";
import type { PeerMessage } from "./sync";

/** 自分の接続の段階 */
export type LinkPhase =
  /** 部屋につないでいる */
  | "connecting"
  /** 部屋に入ったが、他に誰もいない（中継役でなければ、中継役がいない） */
  | "waiting"
  /** 相手がいて、直接の接続を作っている */
  | "linking"
  /** 直接つながっている（中継役は、ほかの誰か1人以上と） */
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
  /** 直接つながっている相手が変わった（中継役：つながっている人の一覧。ほかの人：中継役とつながっていれば [中継役]） */
  onLinks: (members: MemberId[]) => void;
  /** member と直接つながった（または、つながり直した） */
  onOpen: (member: MemberId) => void;
  onMessage: (msg: PeerMessage, from: MemberId) => void;
  /** member が「部屋を出る」で部屋を出た */
  onPeerGone: (member: MemberId) => void;
  /** 部屋に入れなかった（満員など） */
  onError: (message: string) => void;
}

/** 部屋を作る（遊ぶゲームは部屋の中で決める） */
export async function createRoom(): Promise<CreateRoomResponse> {
  const res = await fetch("/api/rooms", { method: "POST" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "部屋を作れませんでした。通信状態を確認して、もう一度試してください");
  }
  return (await res.json()) as CreateRoomResponse;
}

async function loadIceServers(): Promise<RTCIceServer[]> {
  try {
    const res = await fetch("/api/ice");
    const body = (await res.json()) as { iceServers: RTCIceServer[] };
    return body.iceServers;
  } catch {
    return [{ urls: ["stun:stun.cloudflare.com:3478"] }];
  }
}

/**
 * 部屋経由で送り合う接続情報。id は中継役が申し込みごとに作る番号で、
 * 古い申し込みの答えや候補が新しい接続に混ざらないようにする。
 * restart は中継役への「つなぎ直して」のお願い。
 */
type Signal =
  | { sdp: RTCSessionDescriptionInit; id?: string }
  | { candidate: RTCIceCandidateInit; id?: string }
  | { restart: true };

/** 1人の相手との直接の接続 */
interface Peer {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  /** この接続の申し込みの番号 */
  id: string;
  pendingCandidates: RTCIceCandidateInit[];
  retryTimer: number | undefined;
  /** 最後にこの相手から何か届いた時刻 */
  lastHeard: number;
}

/**
 * 生存確認の間隔と、見切りをつけるまでの時間。
 * スマホは画面を消したりアプリを切り替えたりすると、通信が切れても「つながったまま」に見えることがある。
 * 定期的に確かめ合い、返事がなければ切れたとみなしてつなぎ直す。
 */
/** 直接の接続：この間隔で確かめ合う */
const PEER_PING_MS = 4000;
/** 直接の接続：これだけ何も届かなければ切れたとみなす */
const PEER_SILENT_MS = 15000;
/** 部屋の WebSocket：この間隔で確かめる */
const ROOM_PING_MS = 20000;
/** 部屋の WebSocket：確かめてから返事を待つ時間 */
const ROOM_PONG_WAIT_MS = 5000;
/** この間タイマーが動いていなければ、画面が止まっていた（スリープなど）とみなす */
const SUSPEND_GAP_MS = PEER_PING_MS * 3;

/** 部屋の WebSocket の生存確認の文字列（サーバーが自動で pong を返す） */
const ROOM_PING = "ping";
const ROOM_PONG = "pong";

/** 直接の接続の生存確認（OnlinePlay には渡さない） */
type Heartbeat = { t: "ping" } | { t: "pong" };
const isHeartbeat = (m: unknown): m is Heartbeat =>
  !!m && typeof m === "object" && ((m as { t?: unknown }).t === "ping" || (m as { t?: unknown }).t === "pong");

const newId = () => Math.random().toString(36).slice(2, 10);

export class OnlineLink {
  private ws: WebSocket | null = null;
  private peers = new Map<MemberId, Peer>();
  /** 部屋の WebSocket につながっている、他の人（中継役でなければ、使うのは中継役だけ） */
  private present = new Set<MemberId>();
  private me: MemberId | null = null;
  private name = "";
  private hub: MemberId | null = null;
  private token: string | null;
  private iceServers: RTCIceServer[] | null = null;
  private closed = false;
  private wsRetry = 0;
  private wsTimer: number | undefined;
  private phase: LinkPhase = "connecting";
  private heartbeatTimer: number | undefined;
  private lastTick = Date.now();
  private lastRoomPing = 0;
  private pongTimer: number | undefined;
  /** 相手ごとの、最後に接続を作り直そうとした時刻（つながらないまま止まらないように） */
  private attempts = new Map<MemberId, number>();
  /** 相手ごとの、接続を作った回数（いちばん新しいものだけを使う） */
  private gens = new Map<MemberId, number>();

  constructor(
    private code: string,
    token: string | null,
    private h: LinkHandlers,
  ) {
    this.token = token;
  }

  start() {
    void loadIceServers().then((s) => (this.iceServers = s));
    this.openSocket();
    window.addEventListener("online", this.checkNow);
    window.addEventListener("pageshow", this.checkNow);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.heartbeatTimer = window.setInterval(this.tick, PEER_PING_MS);
  }

  /** 画面を離れるときに呼ぶ（部屋は残るので、リロード後につなぎ直せる） */
  close() {
    this.closed = true;
    window.removeEventListener("online", this.checkNow);
    window.removeEventListener("pageshow", this.checkNow);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.clearInterval(this.heartbeatTimer);
    window.clearTimeout(this.pongTimer);
    window.clearTimeout(this.wsTimer);
    for (const m of [...this.peers.keys()]) this.resetPeer(m);
    this.ws?.close();
  }

  /** 「部屋を出る」：部屋を出たことをみんなに知らせる */
  leave() {
    this.sendRoom({ type: "leave" });
    // leave が届くよう、少し待ってから閉じる
    window.setTimeout(() => this.close(), 300);
  }

  /** 自分の名前を部屋に知らせる（トップの部屋の一覧に出る）。つなぎ直したときも送り直す */
  setName(name: string) {
    this.name = name;
    this.sendRoom({ type: "name", name });
  }

  /** 直接つながっている相手。to を省くと全員に送る */
  send(msg: PeerMessage, to?: MemberId): boolean {
    let sent = false;
    for (const [m, p] of this.peers) {
      if (to !== undefined && m !== to) continue;
      if (this.sendRaw(p, msg)) sent = true;
    }
    return sent;
  }

  /** 直接つながっている相手の一覧 */
  links(): MemberId[] {
    return [...this.peers].filter(([, p]) => p.dc?.readyState === "open").map(([m]) => m);
  }

  /** 部屋のサーバーから見て、部屋にいるほかの人（まだつながっていない人も含む） */
  presentMembers(): MemberId[] {
    return [...this.present];
  }

  // ---- 部屋（WebSocket） ----
  private openSocket() {
    if (this.closed) return;
    this.updatePhase();
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const q = this.token ? `?token=${encodeURIComponent(this.token)}` : "";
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
        for (const m of [...this.peers.keys()]) this.resetPeer(m);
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
    if (suspended) {
      // 画面が止まっていた：すぐに確かめ直す
      this.checkNow();
      return;
    }
    if (now - this.lastRoomPing >= ROOM_PING_MS) this.pingRoom();
    for (const [m, p] of [...this.peers]) {
      if (p.dc?.readyState !== "open") continue;
      if (now - p.lastHeard > PEER_SILENT_MS) this.revive(m);
      else this.sendRaw(p, { t: "ping" });
    }
    // 部屋にいるのに直接つながらないまま時間がたった相手：もう一度つなぎ直す
    if (this.ws?.readyState === WebSocket.OPEN) {
      for (const m of this.wanted()) {
        if (this.peers.get(m)?.dc?.readyState === "open") continue;
        if (now - (this.attempts.get(m) ?? 0) > PEER_SILENT_MS) this.revive(m);
      }
    }
  };

  /** 画面に戻ってきた・ネットにつながった：待たずに、すべての接続を確かめる */
  private checkNow = () => {
    if (this.closed) return;
    const now = Date.now();
    this.lastTick = now;
    this.pingRoom();
    for (const p of this.peers.values()) {
      if (p.dc?.readyState !== "open") continue;
      // 止まっていた間に届かなかった分は数えず、少しだけ返事を待つ
      p.lastHeard = Math.max(p.lastHeard, now - PEER_SILENT_MS + PEER_PING_MS * 2);
      this.sendRaw(p, { t: "ping" });
    }
  };

  private onVisibility = () => {
    if (document.visibilityState === "visible") this.checkNow();
  };

  /** 直接の接続から返事がない：中継役は申し込み直し、ほかの人は中継役にお願いする */
  private revive(member: MemberId) {
    this.attempts.set(member, Date.now());
    if (this.amHub()) {
      void this.startPeer(member);
    } else {
      this.resetPeer(member);
      this.emitLinks();
      this.updatePhase();
      this.sendRoom({ type: "signal", to: member, data: { restart: true } satisfies Signal });
    }
  }

  private sendRaw(peer: Peer, msg: PeerMessage | Heartbeat): boolean {
    if (peer.dc?.readyState !== "open") return false;
    try {
      peer.dc.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  private sendRoom(msg: ClientToRoom) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private amHub() {
    return this.me !== null && this.me === this.hub;
  }

  /** 直接つなぐ相手か（中継役はほかの人全員と、ほかの人は中継役とだけ） */
  private wants(member: MemberId) {
    if (this.me === null || member === this.me) return false;
    return this.amHub() || member === this.hub;
  }

  /** 部屋にいて、直接つなぐ相手 */
  private wanted(): MemberId[] {
    return [...this.present].filter((m) => this.wants(m));
  }

  /** 中継役が決まった・変わった：つなぐ相手を入れかえる */
  private applyHub() {
    for (const m of [...this.peers.keys()]) if (!this.wants(m)) this.resetPeer(m);
    const now = Date.now();
    for (const m of this.wanted()) {
      if (this.peers.get(m)?.dc?.readyState === "open") continue;
      this.attempts.set(m, now);
      // 中継役：まだつながっていない人に申し込む
      if (this.amHub()) void this.startPeer(m);
    }
    this.emitLinks();
    this.updatePhase();
  }

  private onRoomMessage(msg: RoomToClient) {
    switch (msg.type) {
      case "welcome":
        this.me = msg.member;
        this.hub = msg.hub;
        this.token = msg.token;
        this.h.onWelcome({ member: msg.member, token: msg.token, hub: msg.hub });
        if (this.name) this.sendRoom({ type: "name", name: this.name });
        this.present = new Set(msg.present.filter((m) => m !== msg.member));
        this.applyHub();
        break;
      case "hub":
        if (this.hub === msg.member) return;
        this.hub = msg.member;
        this.h.onHub(msg.member);
        this.applyHub();
        break;
      case "peer-joined":
        this.present.add(msg.member);
        if (!this.wants(msg.member)) return;
        this.attempts.set(msg.member, Date.now());
        // 相手が入った（入り直した）：中継役から新しく接続を申し込む
        if (this.amHub()) void this.startPeer(msg.member);
        this.updatePhase();
        break;
      case "peer-left":
        this.present.delete(msg.member);
        if (msg.final) {
          if (this.peers.has(msg.member)) this.resetPeer(msg.member);
          this.h.onPeerGone(msg.member);
          this.emitLinks();
        }
        this.updatePhase();
        break;
      case "signal":
        if (this.wants(msg.from)) void this.onSignal(msg.from, msg.data as Signal);
        break;
      case "error":
        this.closed = true;
        this.h.onError(msg.message);
        break;
    }
  }

  // ---- 相手（WebRTC） ----
  private async newPeer(member: MemberId, id: string): Promise<Peer | null> {
    const gen = (this.gens.get(member) ?? 0) + 1;
    this.gens.set(member, gen);
    this.attempts.set(member, Date.now());
    this.resetPeer(member);
    if (!this.iceServers) this.iceServers = await loadIceServers();
    // 待っている間に、より新しい接続を作り始めていたら、こちらはやめる
    if (this.closed || this.gens.get(member) !== gen) return null;
    this.resetPeer(member);
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer: Peer = { pc, dc: null, id, pendingCandidates: [], retryTimer: undefined, lastHeard: Date.now() };
    this.peers.set(member, peer);
    pc.onicecandidate = (e) => {
      if (e.candidate && this.peers.get(member) === peer) {
        this.sendRoom({ type: "signal", to: member, data: { candidate: e.candidate.toJSON(), id } satisfies Signal });
      }
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(member) !== peer) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        this.updatePhase();
        // しばらく戻らなければ中継役が申し込み直す
        window.clearTimeout(peer.retryTimer);
        peer.retryTimer = window.setTimeout(
          () => {
            if (this.peers.get(member) === peer && pc.connectionState !== "connected" && this.amHub()) {
              void this.startPeer(member);
            }
          },
          pc.connectionState === "failed" ? 500 : 4000,
        );
      }
    };
    pc.ondatachannel = (e) => this.setupChannel(member, peer, e.channel);
    return peer;
  }

  private async startPeer(member: MemberId) {
    try {
      const id = newId();
      // 前の接続が切れたことを画面に伝える（すぐに新しい接続を作る）
      const had = this.peers.get(member)?.dc?.readyState === "open";
      const peer = await this.newPeer(member, id);
      if (had) {
        this.emitLinks();
        this.updatePhase();
      }
      if (!peer) return;
      this.setupChannel(member, peer, peer.pc.createDataChannel("game", { ordered: true }));
      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      if (this.peers.get(member) !== peer) return;
      this.sendRoom({ type: "signal", to: member, data: { sdp: peer.pc.localDescription!.toJSON(), id } satisfies Signal });
    } catch (e) {
      console.warn("offer error", e);
    }
  }

  private async onSignal(from: MemberId, data: Signal) {
    try {
      if ("restart" in data) {
        // 中継役：「つなぎ直して」と頼まれた
        if (this.amHub()) void this.startPeer(from);
      } else if ("sdp" in data) {
        if (data.sdp.type === "offer") {
          // 中継役が変わった直後に、前の中継役から申し込みが届くことがある。中継役は申し込みに応えない
          if (this.amHub()) return;
          // 中継役でない人：申し込みが来たら、新しい接続を作って応える
          const id = data.id ?? newId();
          const peer = await this.newPeer(from, id);
          if (!peer) return;
          await peer.pc.setRemoteDescription(data.sdp);
          await this.flushCandidates(peer);
          const answer = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(answer);
          if (this.peers.get(from) !== peer) return;
          this.sendRoom({ type: "signal", to: from, data: { sdp: peer.pc.localDescription!.toJSON(), id } satisfies Signal });
        } else {
          const peer = this.peers.get(from);
          // 古い申し込みへの答えは使わない
          if (peer && (!data.id || data.id === peer.id) && peer.pc.signalingState === "have-local-offer") {
            await peer.pc.setRemoteDescription(data.sdp);
            await this.flushCandidates(peer);
          }
        }
      } else if ("candidate" in data) {
        const peer = this.peers.get(from);
        if (!peer || (data.id && data.id !== peer.id)) return;
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate);
        else peer.pendingCandidates.push(data.candidate);
      }
    } catch (e) {
      console.warn("signal error", e);
    }
  }

  private async flushCandidates(peer: Peer) {
    const list = peer.pendingCandidates;
    peer.pendingCandidates = [];
    for (const c of list) {
      try {
        await peer.pc.addIceCandidate(c);
      } catch {
        /* 古い接続の候補は無視 */
      }
    }
  }

  private setupChannel(member: MemberId, peer: Peer, dc: RTCDataChannel) {
    peer.dc = dc;
    dc.onopen = () => {
      if (peer.dc !== dc || this.peers.get(member) !== peer) return;
      peer.lastHeard = Date.now();
      this.updatePhase();
      this.emitLinks();
      this.h.onOpen(member);
    };
    dc.onclose = () => {
      if (peer.dc !== dc || this.closed) return;
      this.updatePhase();
      this.emitLinks();
    };
    dc.onmessage = (e) => {
      if (this.peers.get(member) !== peer) return;
      peer.lastHeard = Date.now();
      let msg: unknown;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return; // 壊れたメッセージは無視
      }
      if (isHeartbeat(msg)) {
        if (msg.t === "ping") this.sendRaw(peer, { t: "pong" });
        return;
      }
      this.h.onMessage(msg as PeerMessage, member);
    };
  }

  private resetPeer(member: MemberId) {
    const peer = this.peers.get(member);
    if (!peer) return;
    this.peers.delete(member);
    window.clearTimeout(peer.retryTimer);
    try {
      peer.dc?.close();
      peer.pc.close();
    } catch {
      /* すでに閉じている */
    }
  }

  private emitLinks() {
    this.h.onLinks(this.links());
  }

  private updatePhase() {
    let p: LinkPhase;
    if (this.links().length > 0) p = "connected";
    else if (this.ws?.readyState !== WebSocket.OPEN || this.me === null) p = "connecting";
    else if (this.wanted().length === 0) p = "waiting";
    else p = "linking";
    if (this.phase === p) return;
    this.phase = p;
    this.h.onPhase(p);
  }
}
