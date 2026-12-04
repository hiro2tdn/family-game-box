/**
 * 1つの部屋 = 1つの Durable Object。
 * 役割は「誰が入っているかを覚える」「みんなの WebSocket をつなぎ、WebRTC の接続情報を宛先の人へ中継する」だけ。
 * 遊ぶゲームや席、対局のデータ（指し手）はここを通らず、ブラウザ同士が直接やりとりする。
 *
 * 入れるのは、部屋を作った人（host・番号0）と、部屋コードで入った人（guest・番号1〜5）の6人まで。
 */
import {
  HOST_MEMBER,
  MAX_MEMBERS,
  type ClientToRoom,
  type JoinErrorReason,
  type MemberId,
  type RoomToClient,
} from "../shared/room-protocol";

/** 誰もつながっていない状態がこれだけ続いたら部屋を片付ける */
const IDLE_MS = 6 * 60 * 60 * 1000;

interface StoredRoom {
  code: string;
  hostToken: string;
  /** guest の合言葉。番号 i+1 の人が guests[i]。部屋を出た人の枠は null（後から来た人が使う） */
  guests: (string | null)[];
  lastActive: number;
  closed: boolean;
  /** 2人までだったころの保存形式（読み込み時に guests へ移す） */
  guestToken?: string | null;
}

interface Attachment {
  member: MemberId | null;
}

const WS_OPEN = 1;
const tagOf = (m: MemberId) => `m${m}`;

export class Room {
  constructor(
    private ctx: DurableObjectState,
    _env: unknown,
  ) {
    // ブラウザからの生存確認（"ping"）には、部屋を起こさずに "pong" を返す
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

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
    const body = (await request.json()) as { code: string };
    const room: StoredRoom = {
      code: body.code,
      hostToken: crypto.randomUUID(),
      guests: [],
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
      server.serializeAttachment({ member: null } satisfies Attachment);
      this.send(server, { type: "error", reason, message });
      server.close(4000, reason);
      return new Response(null, { status: 101, webSocket: client });
    };

    if (!room) return reject("not-found", "その部屋コードの部屋はありません");
    if (room.closed) return reject("closed", "この部屋は終了しています");

    let member: MemberId;
    if (token && token === room.hostToken) member = HOST_MEMBER;
    else if (token && room.guests.includes(token)) member = room.guests.indexOf(token) + 1;
    else {
      // 新しく入る人：空いている枠を使う
      let slot = room.guests.indexOf(null);
      if (slot < 0) {
        if (room.guests.length >= MAX_MEMBERS - 1) return reject("full", `この部屋はもう${MAX_MEMBERS}人そろっています`);
        slot = room.guests.length;
        room.guests.push(null);
      }
      room.guests[slot] = crypto.randomUUID();
      member = slot + 1;
    }
    const myToken = member === HOST_MEMBER ? room.hostToken : room.guests[member - 1]!;

    // 同じ人の古い接続（リロード前など）が残っていれば閉じる
    for (const old of this.ctx.getWebSockets(tagOf(member))) {
      try {
        old.close(4001, "replaced");
      } catch {
        /* すでに閉じている */
      }
    }

    room.lastActive = Date.now();
    await this.ctx.storage.put("room", room);
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);

    this.ctx.acceptWebSocket(server, [tagOf(member)]);
    server.serializeAttachment({ member } satisfies Attachment);

    const others = this.othersOf(member);
    this.send(server, {
      type: "welcome",
      role: member === HOST_MEMBER ? "host" : "guest",
      member,
      token: myToken,
      code: room.code,
      present: others.map((o) => o.member),
    });
    for (const o of others) this.send(o.ws, { type: "peer-joined", member });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const member = this.memberOf(ws);
    if (member === null || typeof message !== "string") return;
    let msg: ClientToRoom;
    try {
      msg = JSON.parse(message) as ClientToRoom;
    } catch {
      return;
    }
    if (msg.type === "signal") {
      const to = this.othersOf(member).find((o) => o.member === msg.to);
      if (to) this.send(to.ws, { type: "signal", from: member, data: msg.data });
    } else if (msg.type === "leave") {
      const room = await this.load();
      if (!room) return;
      room.lastActive = Date.now();
      if (member === HOST_MEMBER) {
        // 部屋を作った人が「部屋を出る」で出た：部屋を閉じる
        room.closed = true;
        await this.ctx.storage.put("room", room);
        for (const o of this.othersOf(member)) this.send(o.ws, { type: "peer-left", member, final: true });
        for (const s of this.ctx.getWebSockets()) {
          try {
            s.close(1000, "room closed");
          } catch {
            /* すでに閉じている */
          }
        }
        return;
      }
      // 部屋コードで入った人が出た：その人の枠を空けて、他の人に知らせる
      room.guests[member - 1] = null;
      await this.ctx.storage.put("room", room);
      for (const o of this.othersOf(member)) this.send(o.ws, { type: "peer-left", member, final: true });
      try {
        ws.close(1000, "left");
      } catch {
        /* すでに閉じている */
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    const member = this.memberOf(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {
      /* すでに閉じている */
    }
    if (member === null) return;
    const room = await this.load();
    if (room && !room.closed) {
      room.lastActive = Date.now();
      await this.ctx.storage.put("room", room);
      // 一時的な切断（再接続を待つ）。置き換えられた古い接続や、部屋を出たときは知らせない
      const stillIn = member === HOST_MEMBER || room.guests[member - 1] !== null;
      if (
        stillIn &&
        code !== 4001 &&
        this.ctx.getWebSockets(tagOf(member)).every((s) => s === ws || s.readyState !== WS_OPEN)
      ) {
        for (const o of this.othersOf(member)) this.send(o.ws, { type: "peer-left", member, final: false });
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
  private async load(): Promise<StoredRoom | undefined> {
    const room = await this.ctx.storage.get<StoredRoom>("room");
    if (room && !Array.isArray(room.guests)) {
      room.guests = room.guestToken ? [room.guestToken] : [];
      delete room.guestToken;
    }
    return room;
  }

  private memberOf(ws: WebSocket): MemberId | null {
    const a = ws.deserializeAttachment() as (Attachment & { role?: string }) | null;
    if (!a) return null;
    if (typeof a.member === "number") return a.member;
    // 2人までだったころの接続
    if (a.role === "host") return HOST_MEMBER;
    if (a.role === "guest") return 1;
    return null;
  }

  /** 今つながっている、他の人 */
  private othersOf(member: MemberId): { member: MemberId; ws: WebSocket }[] {
    const list: { member: MemberId; ws: WebSocket }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.memberOf(ws);
      if (m === null || m === member || ws.readyState !== WS_OPEN) continue;
      if (!list.some((x) => x.member === m)) list.push({ member: m, ws });
    }
    return list;
  }

  private send(ws: WebSocket, msg: RoomToClient) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 相手が閉じていれば送れなくてよい */
    }
  }
}
