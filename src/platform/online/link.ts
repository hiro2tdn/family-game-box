/**
 * オンライン対戦の接続を受け持つ。
 *
 * 1. 部屋（Durable Object）に WebSocket で入る。切れたら自動でつなぎ直す
 * 2. 相手がいれば、部屋経由で WebRTC の接続情報を交換する（host が申し込み、guest が応える）
 * 3. つながったら DataChannel で直接メッセージを送り合う（部屋のサーバーは通らない）
 */
import type { ClientToRoom, CreateRoomResponse, Role, RoomInfo, RoomToClient } from "../../shared/room-protocol";
import type { PeerMessage } from "./sync";

/** 接続の段階 */
export type LinkPhase =
  /** 部屋につないでいる */
  | "connecting"
  /** 部屋に入ったが、相手がいない */
  | "waiting"
  /** 相手がいて、直接の接続を作っている */
  | "linking"
  /** 相手と直接つながっている */
  | "connected";

export interface Welcome {
  role: Role;
  token: string;
  seat: number;
  room: RoomInfo;
}

export interface LinkHandlers {
  onWelcome: (w: Welcome) => void;
  onPhase: (phase: LinkPhase) => void;
  /** 直接つながった（または、つながり直した） */
  onOpen: () => void;
  onMessage: (msg: PeerMessage) => void;
  /** 相手が「トップへ」で部屋を出た */
  onPeerGone: () => void;
  /** 部屋に入れなかった（部屋がない、満員など） */
  onError: (message: string) => void;
}

/** 部屋を作る */
export async function createRoom(gameId: string, options: unknown): Promise<CreateRoomResponse> {
  const res = await fetch("/api/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameId, options }),
  });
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

export class OnlineLink {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private role: Role | null = null;
  private token: string | null;
  private iceServers: RTCIceServer[] | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private closed = false;
  private wsRetry = 0;
  private wsTimer: number | undefined;
  private peerRetryTimer: number | undefined;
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
    window.clearTimeout(this.peerRetryTimer);
    this.resetPeer();
    this.ws?.close();
  }

  /** 「トップへ」：部屋を閉じて、相手にも知らせる */
  leave() {
    this.sendRoom({ type: "leave" });
    // leave が届くよう、少し待ってから閉じる
    window.setTimeout(() => this.close(), 300);
  }

  send(msg: PeerMessage): boolean {
    if (this.dc?.readyState !== "open") return false;
    this.dc.send(JSON.stringify(msg));
    return true;
  }

  // ---- 部屋（WebSocket） ----
  private openSocket() {
    if (this.closed) return;
    this.setPhase(this.dc?.readyState === "open" ? "connected" : "connecting");
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const q = this.token ? `?token=${encodeURIComponent(this.token)}` : "";
    const ws = new WebSocket(`${proto}//${location.host}/api/rooms/${this.code}/ws${q}`);
    this.ws = ws;
    ws.onmessage = (e) => this.onRoomMessage(JSON.parse(String(e.data)) as RoomToClient);
    ws.onclose = (e) => {
      if (this.ws !== ws || this.closed) return;
      if (e.code === 4001) {
        // 同じ部屋・同じ役割が別の画面（タブ）で開かれた：取り合いにならないよう、こちらは止める
        this.closed = true;
        this.resetPeer();
        this.h.onError("この部屋は別の画面で開かれています。こちらの画面は閉じてください");
        return;
      }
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

  private onRoomMessage(msg: RoomToClient) {
    switch (msg.type) {
      case "welcome":
        this.role = msg.role;
        this.token = msg.token;
        this.h.onWelcome({ role: msg.role, token: msg.token, seat: msg.seat, room: msg.room });
        if (this.dc?.readyState === "open") this.setPhase("connected");
        else if (msg.peerPresent) {
          this.setPhase("linking");
          if (this.role === "host") void this.startPeer();
        } else this.setPhase("waiting");
        break;
      case "peer-joined":
        // 相手が入った（入り直した）：host から新しく接続を申し込む
        this.setPhase("linking");
        if (this.role === "host") void this.startPeer();
        break;
      case "peer-left":
        if (msg.final) {
          this.h.onPeerGone();
          this.close();
        } else if (this.dc?.readyState !== "open") {
          this.setPhase("waiting");
        }
        break;
      case "signal":
        void this.onSignal(msg.data as Signal);
        break;
      case "error":
        this.closed = true;
        this.h.onError(msg.message);
        break;
    }
  }

  // ---- 相手（WebRTC） ----
  private async newPeer(): Promise<RTCPeerConnection> {
    this.resetPeer();
    if (!this.iceServers) this.iceServers = await loadIceServers();
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pc = pc;
    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendRoom({ type: "signal", data: { candidate: e.candidate.toJSON() } });
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        if (this.phase === "connected") this.setPhase("linking");
        // しばらく戻らなければ host が申し込み直す
        window.clearTimeout(this.peerRetryTimer);
        this.peerRetryTimer = window.setTimeout(() => {
          if (this.pc === pc && pc.connectionState !== "connected" && this.role === "host") void this.startPeer();
        }, pc.connectionState === "failed" ? 500 : 4000);
      }
    };
    pc.ondatachannel = (e) => this.setupChannel(e.channel);
    return pc;
  }

  private async startPeer() {
    const pc = await this.newPeer();
    this.setupChannel(pc.createDataChannel("game", { ordered: true }));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendRoom({ type: "signal", data: { sdp: pc.localDescription!.toJSON() } });
  }

  private async onSignal(data: Signal) {
    try {
      if ("sdp" in data) {
        if (data.sdp.type === "offer") {
          // guest：申し込みが来たら、新しい接続を作って応える
          const pc = await this.newPeer();
          await pc.setRemoteDescription(data.sdp);
          await this.flushCandidates();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendRoom({ type: "signal", data: { sdp: pc.localDescription!.toJSON() } });
        } else if (this.pc && this.pc.signalingState === "have-local-offer") {
          await this.pc.setRemoteDescription(data.sdp);
          await this.flushCandidates();
        }
      } else if ("candidate" in data) {
        if (this.pc?.remoteDescription) await this.pc.addIceCandidate(data.candidate);
        else this.pendingCandidates.push(data.candidate);
      }
    } catch (e) {
      console.warn("signal error", e);
    }
  }

  private async flushCandidates() {
    const list = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const c of list) {
      try {
        await this.pc?.addIceCandidate(c);
      } catch {
        /* 古い接続の候補は無視 */
      }
    }
  }

  private setupChannel(dc: RTCDataChannel) {
    this.dc = dc;
    dc.onopen = () => {
      if (this.dc !== dc) return;
      this.setPhase("connected");
      this.h.onOpen();
    };
    dc.onclose = () => {
      if (this.dc !== dc || this.closed) return;
      this.setPhase(this.ws?.readyState === WebSocket.OPEN ? "linking" : "connecting");
    };
    dc.onmessage = (e) => {
      try {
        this.h.onMessage(JSON.parse(String(e.data)) as PeerMessage);
      } catch {
        /* 壊れたメッセージは無視 */
      }
    };
  }

  private resetPeer() {
    const dc = this.dc;
    const pc = this.pc;
    this.dc = null;
    this.pc = null;
    this.pendingCandidates = [];
    try {
      dc?.close();
      pc?.close();
    } catch {
      /* すでに閉じている */
    }
  }

  private setPhase(p: LinkPhase) {
    if (this.phase === p) return;
    this.phase = p;
    this.h.onPhase(p);
  }
}
