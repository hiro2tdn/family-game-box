/**
 * オンライン対戦の接続を受け持つ。
 *
 * 1. 部屋（Durable Object）に WebSocket で入る。切れたら自動でつなぎ直す
 * 2. 部屋を作った人（host）と、部屋コードで入った人（guest）それぞれの間で、
 *    部屋経由で WebRTC の接続情報を交換する（host が申し込み、guest が応える）
 * 3. つながったら DataChannel で直接メッセージを送り合う（部屋のサーバーは通らない）
 *
 * つながり方は「host を真ん中にした星形」。guest は host とだけつながり、
 * guest 同士のやりとりは host が中継する（OnlinePlay.tsx）。
 */
import {
  HOST_MEMBER,
  type ClientToRoom,
  type CreateRoomResponse,
  type MemberId,
  type Role,
  type RoomToClient,
} from "../../shared/room-protocol";
import type { PeerMessage } from "./sync";

/** 自分の接続の段階 */
export type LinkPhase =
  /** 部屋につないでいる */
  | "connecting"
  /** 部屋に入ったが、ほかにだれもいない（guest なら host がいない） */
  | "waiting"
  /** 相手がいて、直接の接続を作っている */
  | "linking"
  /** 直接つながっている（host は、guest のだれか1人以上と） */
  | "connected";

export interface Welcome {
  role: Role;
  member: MemberId;
  token: string;
}

export interface LinkHandlers {
  onWelcome: (w: Welcome) => void;
  onPhase: (phase: LinkPhase) => void;
  /** 直接つながっている相手が変わった（host：つながっている guest の一覧。guest：host とつながっていれば [0]） */
  onLinks: (members: MemberId[]) => void;
  /** member と直接つながった（または、つながり直した） */
  onOpen: (member: MemberId) => void;
  onMessage: (msg: PeerMessage, from: MemberId) => void;
  /** member が「部屋を出る」で部屋を出た。host が出たときは部屋が閉じる */
  onPeerGone: (member: MemberId) => void;
  /** 部屋に入れなかった（部屋がない、満員など） */
  onError: (message: string) => void;
}

/** 部屋を作る（遊ぶゲームは部屋の中で決める） */
export async function createRoom(): Promise<CreateRoomResponse> {
  const res = await fetch("/api/rooms", { method: "POST" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "部屋を作れませんでした。通信状態を確認して、もう一度ためしてください");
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

type Signal = { sdp: RTCSessionDescriptionInit } | { candidate: RTCIceCandidateInit };

/** 1人の相手との直接の接続 */
interface Peer {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  pendingCandidates: RTCIceCandidateInit[];
  retryTimer: number | undefined;
}

export class OnlineLink {
  private ws: WebSocket | null = null;
  private peers = new Map<MemberId, Peer>();
  /** 部屋の WebSocket につながっている、ほかの人 */
  private present = new Set<MemberId>();
  private role: Role | null = null;
  private token: string | null;
  private iceServers: RTCIceServer[] | null = null;
  private closed = false;
  private wsRetry = 0;
  private wsTimer: number | undefined;
  private phase: LinkPhase = "connecting";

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
    window.addEventListener("online", this.onBrowserOnline);
  }

  /** 画面を離れるときに呼ぶ（部屋は残るので、リロード後につなぎ直せる） */
  close() {
    this.closed = true;
    window.removeEventListener("online", this.onBrowserOnline);
    window.clearTimeout(this.wsTimer);
    for (const m of [...this.peers.keys()]) this.resetPeer(m);
    this.ws?.close();
  }

  /** 「部屋を出る」：部屋を出たことをみんなに知らせる（host なら部屋を閉じる） */
  leave() {
    this.sendRoom({ type: "leave" });
    // leave が届くよう、少し待ってから閉じる
    window.setTimeout(() => this.close(), 300);
  }

  /** 直接つながっている相手。to を省くと全員に送る */
  send(msg: PeerMessage, to?: MemberId): boolean {
    let sent = false;
    for (const [m, p] of this.peers) {
      if (to !== undefined && m !== to) continue;
      if (p.dc?.readyState !== "open") continue;
      p.dc.send(JSON.stringify(msg));
      sent = true;
    }
    return sent;
  }

  /** 直接つながっている相手の一覧 */
  links(): MemberId[] {
    return [...this.peers].filter(([, p]) => p.dc?.readyState === "open").map(([m]) => m);
  }

  // ---- 部屋（WebSocket） ----
  private openSocket() {
    if (this.closed) return;
    this.updatePhase();
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const q = this.token ? `?token=${encodeURIComponent(this.token)}` : "";
    const ws = new WebSocket(`${proto}//${location.host}/api/rooms/${this.code}/ws${q}`);
    this.ws = ws;
    ws.onmessage = (e) => this.onRoomMessage(JSON.parse(String(e.data)) as RoomToClient);
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closed) return;
      if (e.code === 4001) {
        // 同じ部屋・同じ人が別の画面（タブ）で開かれた：取り合いにならないよう、こちらは止める
        this.closed = true;
        for (const m of [...this.peers.keys()]) this.resetPeer(m);
        this.h.onError("この部屋は別の画面で開かれています。こちらの画面は閉じてください");
        return;
      }
      this.present.clear();
      this.updatePhase();
      // 少し待ってからつなぎ直す（だんだん間隔を空ける）
      const delay = Math.min(1000 * 2 ** this.wsRetry, 8000);
      this.wsRetry++;
      this.wsTimer = window.setTimeout(() => this.openSocket(), delay);
    };
    ws.onopen = () => (this.wsRetry = 0);
  }

  private onBrowserOnline = () => {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      window.clearTimeout(this.wsTimer);
      this.openSocket();
    }
  };

  private sendRoom(msg: ClientToRoom) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  /** 直接つなぐ相手か（host は guest 全員と、guest は host とだけ） */
  private wants(member: MemberId) {
    return this.role === "host" ? member !== HOST_MEMBER : member === HOST_MEMBER;
  }

  private onRoomMessage(msg: RoomToClient) {
    switch (msg.type) {
      case "welcome":
        this.role = msg.role;
        this.token = msg.token;
        this.h.onWelcome({ role: msg.role, member: msg.member, token: msg.token });
        this.present = new Set(msg.present.filter((m) => this.wants(m)));
        // host：まだつながっていない guest に申し込む
        if (this.role === "host") {
          for (const m of this.present) if (this.peers.get(m)?.dc?.readyState !== "open") void this.startPeer(m);
        }
        this.updatePhase();
        break;
      case "peer-joined":
        if (!this.wants(msg.member)) return;
        this.present.add(msg.member);
        // 相手が入った（入り直した）：host から新しく接続を申し込む
        if (this.role === "host") void this.startPeer(msg.member);
        this.updatePhase();
        break;
      case "peer-left":
        if (msg.final) {
          this.present.delete(msg.member);
          if (this.wants(msg.member)) this.resetPeer(msg.member);
          this.h.onPeerGone(msg.member);
          if (msg.member === HOST_MEMBER) this.close();
          this.emitLinks();
        } else if (this.wants(msg.member)) {
          this.present.delete(msg.member);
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
  private async newPeer(member: MemberId): Promise<Peer> {
    this.resetPeer(member);
    if (!this.iceServers) this.iceServers = await loadIceServers();
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer: Peer = { pc, dc: null, pendingCandidates: [], retryTimer: undefined };
    this.peers.set(member, peer);
    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendRoom({ type: "signal", to: member, data: { candidate: e.candidate.toJSON() } });
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(member) !== peer) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        this.updatePhase();
        // しばらく戻らなければ host が申し込み直す
        window.clearTimeout(peer.retryTimer);
        peer.retryTimer = window.setTimeout(
          () => {
            if (this.peers.get(member) === peer && pc.connectionState !== "connected" && this.role === "host") {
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
    const peer = await this.newPeer(member);
    this.setupChannel(member, peer, peer.pc.createDataChannel("game", { ordered: true }));
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    this.sendRoom({ type: "signal", to: member, data: { sdp: peer.pc.localDescription!.toJSON() } });
  }

  private async onSignal(from: MemberId, data: Signal) {
    try {
      if ("sdp" in data) {
        if (data.sdp.type === "offer") {
          // guest：申し込みが来たら、新しい接続を作って応える
          const peer = await this.newPeer(from);
          await peer.pc.setRemoteDescription(data.sdp);
          await this.flushCandidates(peer);
          const answer = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(answer);
          this.sendRoom({ type: "signal", to: from, data: { sdp: peer.pc.localDescription!.toJSON() } });
        } else {
          const peer = this.peers.get(from);
          if (peer && peer.pc.signalingState === "have-local-offer") {
            await peer.pc.setRemoteDescription(data.sdp);
            await this.flushCandidates(peer);
          }
        }
      } else if ("candidate" in data) {
        const peer = this.peers.get(from);
        if (peer?.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate);
        else if (peer) peer.pendingCandidates.push(data.candidate);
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
      try {
        this.h.onMessage(JSON.parse(String(e.data)) as PeerMessage, member);
      } catch {
        /* 壊れたメッセージは無視 */
      }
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
    else if (this.ws?.readyState !== WebSocket.OPEN || this.role === null) p = "connecting";
    else if (this.present.size === 0) p = "waiting";
    else p = "linking";
    if (this.phase === p) return;
    this.phase = p;
    this.h.onPhase(p);
  }
}
