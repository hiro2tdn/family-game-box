/**
 * 1つの部屋 = 1つの Durable Object。
 * 役割は「部屋の情報を覚える」「2人の WebSocket をつなぎ、WebRTC の接続情報を中継する」だけ。
 * 対局のデータ（指し手）はここを通らず、ブラウザ同士が直接やりとりする。
 */
import type { ClientToRoom, JoinErrorReason, Role, RoomInfo, RoomToClient } from "../shared/room-protocol";

/** 誰もつながっていない状態がこれだけ続いたら部屋を片付ける */
const IDLE_MS = 6 * 60 * 60 * 1000;

interface StoredRoom extends RoomInfo {
  hostToken: string;
  guestToken: string | null;
  lastActive: number;
  closed: boolean;
}

interface Attachment {
  role: Role | "rejected";
}

const WS_OPEN = 1;

export class Room {
  constructor(
    private ctx: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/create" && request.method === "POST") return this.create(request);
    if (url.pathname.endsWith("/ws")) return this.connect(request, url);
    return new Response("Not found", { status: 404 });
  }

  // ---- 部屋を作る ----
  private async create(request: Request): Promise<Response> {
    const existing = await this.load();
    if (existing && !existing.closed && Date.now() - existing.lastActive < IDLE_MS) {
      return new Response("in use", { status: 409 });
    }
    const body = (await request.json()) as { code: string; gameId: string; options: unknown };
    const room: StoredRoom = {
      code: body.code,
      gameId: body.gameId,
      options: body.options,
      seed: crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff,
      hostSeat: crypto.getRandomValues(new Uint8Array(1))[0] % 2,
      hostToken: crypto.randomUUID(),
      guestToken: null,
      lastActive: Date.now(),
      closed: false,
    };
    await this.ctx.storage.deleteAll();
    await this.ctx.storage.put("room", room);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    return Response.json({ code: room.code, token: room.hostToken }, { status: 201 });
  }

  // ---- WebSocket で入室する ----
  private async connect(request: Request, url: URL): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    const room = await this.load();
    const token = url.searchParams.get("token") ?? "";

    const reject = (reason: JoinErrorReason, message: string) => {
      this.ctx.acceptWebSocket(server, ["rejected"]);
      server.serializeAttachment({ role: "rejected" } satisfies Attachment);
      this.send(server, { type: "error", reason, message });
      server.close(4000, reason);
      return new Response(null, { status: 101, webSocket: client });
    };

    if (!room) return reject("not-found", "その部屋コードの部屋はありません");
    if (room.closed) return reject("closed", "この部屋は終了しています");

    let role: Role;
    if (token && token === room.hostToken) role = "host";
    else if (token && token === room.guestToken) role = "guest";
    else if (!room.guestToken) {
      role = "guest";
      room.guestToken = crypto.randomUUID();
    } else return reject("full", "この部屋はもう2人そろっています");

    // 同じ役割の古い接続（リロード前など）が残っていれば閉じる
    for (const old of this.ctx.getWebSockets(role)) {
      try {
        old.close(4001, "replaced");
      } catch {
        /* すでに閉じている */
      }
    }

    room.lastActive = Date.now();
    await this.ctx.storage.put("room", room);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);

    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role } satisfies Attachment);

    const peer = this.peerOf(role);
    const info: RoomInfo = { code: room.code, gameId: room.gameId, options: room.options, seed: room.seed, hostSeat: room.hostSeat };
    this.send(server, {
      type: "welcome",
      role,
      token: role === "host" ? room.hostToken : room.guestToken!,
      seat: role === "host" ? room.hostSeat : 1 - room.hostSeat,
      room: info,
      peerPresent: peer !== null,
    });
    if (peer) this.send(peer, { type: "peer-joined" });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const role = this.roleOf(ws);
    if (!role || typeof message !== "string") return;
    let msg: ClientToRoom;
    try {
      msg = JSON.parse(message) as ClientToRoom;
    } catch {
      return;
    }
    if (msg.type === "signal") {
      const peer = this.peerOf(role);
      if (peer) this.send(peer, { type: "signal", data: msg.data });
    } else if (msg.type === "leave") {
      // 「トップへ」で部屋を出た：相手に知らせて部屋を閉じる
      const room = await this.load();
      if (room) {
        room.closed = true;
        room.lastActive = Date.now();
        await this.ctx.storage.put("room", room);
      }
      const peer = this.peerOf(role);
      if (peer) this.send(peer, { type: "peer-left", final: true });
      for (const s of this.ctx.getWebSockets()) {
        try {
          s.close(1000, "room closed");
        } catch {
          /* すでに閉じている */
        }
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    const role = this.roleOf(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {
      /* すでに閉じている */
    }
    if (!role) return;
    const room = await this.load();
    if (room && !room.closed) {
      room.lastActive = Date.now();
      await this.ctx.storage.put("room", room);
      // 一時的な切断（再接続を待つ）。置き換えられた古い接続のときは知らせない
      if (code !== 4001 && this.ctx.getWebSockets(role).every((s) => s === ws || s.readyState !== WS_OPEN)) {
        const peer = this.peerOf(role);
        if (peer) this.send(peer, { type: "peer-left", final: false });
      }
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, "error");
  }

  /** 誰もいないまましばらく経った部屋を片付ける */
  async alarm(): Promise<void> {
    const room = await this.load();
    const active = this.ctx.getWebSockets().some((s) => s.readyState === WS_OPEN);
    if (!room) return;
    if (!active && Date.now() - room.lastActive >= IDLE_MS) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  // ---- 小さな道具 ----
  private load(): Promise<StoredRoom | undefined> {
    return this.ctx.storage.get<StoredRoom>("room");
  }

  private roleOf(ws: WebSocket): Role | null {
    const a = ws.deserializeAttachment() as Attachment | null;
    return a && a.role !== "rejected" ? a.role : null;
  }

  private peerOf(role: Role): WebSocket | null {
    const other: Role = role === "host" ? "guest" : "host";
    return this.ctx.getWebSockets(other).find((s) => s.readyState === WS_OPEN) ?? null;
  }

  private send(ws: WebSocket, msg: RoomToClient) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 相手が閉じていれば送れなくてよい */
    }
  }
}
