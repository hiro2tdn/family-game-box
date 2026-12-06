/**
 * 1つの部屋 = 1つの Durable Object。
 * 役割は「誰が入っているかを覚える」「みんなの WebSocket をつなぎ、WebRTC の接続情報を宛先の人へ中継する」
 * 「通信の中継役（hub）を決める」だけ。
 * 遊ぶゲームや席、ゲームのデータ（操作）はここを通らず、ブラウザ同士が直接やりとりする。
 *
 * 部屋の人はみんな同じことができる（部屋を作った人も、あとから入った人も同じ）。入れるのは4人まで。
 * 誰が部屋を出ても部屋は閉じない。誰もつながっていない状態が続いた部屋は開放し（部屋コードを空ける）、
 * あとからその部屋コードで入れば、新しい部屋として使い直す。
 * つながっている人と名前が変わるたびに、部屋の一覧（RoomIndex。トップに出す）へ知らせる。
 */
import { indexStub } from "./room-index";
import {
  cleanName,
  MAX_MEMBERS,
  type ClientToRoom,
  type JoinErrorReason,
  type MemberId,
  type RoomToClient,
} from "../shared/room-protocol";

/** 誰もつながっていない状態がこれだけ続いたら部屋を開放する（リロードや一時的な切断では開放しない） */
const RELEASE_MS = 60_000;
/** 中継役の接続が切れてから、これだけ戻らなければ、つながっている人に中継役を引き継ぐ */
const HANDOFF_MS = 15_000;
/** 部屋がいっぱいのとき、これだけ前から戻ってこない人の枠は、新しく来た人に譲る */
const RECLAIM_MS = 60_000;
/**
 * ブラウザは20秒ごとに "ping" を送る。これだけ届いていない接続は、開いたままでも、もういないものとみなす
 * （アプリを裏に回したスマホなどは、接続が切れないまま止まっていることがある）
 */
const STALE_MS = 70_000;

interface StoredRoom {
  code: string;
  /** 合言葉。番号 i の人が members[i]。部屋を出た人の枠は null（後から来た人が使う） */
  members: (string | null)[];
  /** 最後に接続が切れた時刻（members と同じ並び。つながっている人は null） */
  leftAt: (number | null)[];
  /** 中継役の番号（誰もいなければ null） */
  hub: MemberId | null;
  /** 中継役の接続が切れた時刻（つながっていれば null） */
  hubLostAt: number | null;
  /** 名前（members と同じ並び。入れていない人は ""） */
  names: string[];
  lastActive: number;
}

/** 前の保存形式（部屋を作った人が host として固定だったころ） */
interface LegacyRoom {
  code: string;
  hostToken: string;
  guests?: (string | null)[];
  guestToken?: string | null;
  lastActive: number;
  closed: boolean;
}

interface Attachment {
  member: MemberId | null;
  /** つながった時刻 */
  since?: number;
}

const WS_OPEN = 1;
const tagOf = (m: MemberId) => `m${m}`;

const emptyRoom = (code: string): StoredRoom => ({
  code,
  members: [],
  leftAt: [],
  hub: null,
  hubLostAt: null,
  names: [],
  lastActive: Date.now(),
});

interface Env {
  ROOM_INDEX: DurableObjectNamespace;
}

export class Room {
  /** ping が届かなくなって、こちらから閉じた接続（閉じ終わるまで、つながっていないものとして扱う） */
  private stale = new WeakSet<WebSocket>();

  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {
    // ブラウザからの生存確認（"ping"）には、部屋を起こさずに "pong" を返す
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/create" && request.method === "POST") return this.create(request);
    if (url.pathname.endsWith("/ws")) return this.connect(request, url);
    if (url.pathname.endsWith("/leave") && request.method === "POST") return this.leaveByToken(request);
    return new Response("Not found", { status: 404 });
  }

  // ---- 部屋を作る（使われていない部屋コードなら、作った人を番号0にする） ----
  private async create(request: Request): Promise<Response> {
    const existing = await this.load();
    if (existing && (this.anyOnline() || (existing.members.some((t) => t) && Date.now() - existing.lastActive < RELEASE_MS))) {
      return new Response("in use", { status: 409 });
    }
    const body = (await request.json()) as { code: string };
    const room = emptyRoom(body.code);
    const token = crypto.randomUUID();
    room.members = [token];
    room.leftAt = [Date.now()];
    room.hub = 0;
    await this.ctx.storage.deleteAll();
    await this.save(room);
    return Response.json({ code: room.code, token }, { status: 201 });
  }

  // ---- 合言葉で部屋を出る（別の部屋を作った・別の部屋に入ったときに、前の部屋から抜ける） ----
  private async leaveByToken(request: Request): Promise<Response> {
    const { token } = (await request.json().catch(() => ({}))) as { token?: unknown };
    const room = await this.load();
    const member = room && typeof token === "string" && token ? room.members.indexOf(token) : -1;
    if (room && member >= 0) {
      this.dropMember(room, member, Date.now());
      await this.save(room);
      await this.report(room);
    }
    return new Response(null, { status: 204 });
  }

  // ---- WebSocket で入室する ----
  private async connect(request: Request, url: URL): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    const code = url.pathname.match(/(\d{4})\/ws$/)?.[1] ?? "";
    // 片付けたあとの部屋や、まだない部屋でも、その部屋コードの部屋として使う
    const room = (await this.load()) ?? emptyRoom(code);
    const token = url.searchParams.get("token") ?? "";
    const now = Date.now();

    const reject = (reason: JoinErrorReason, message: string) => {
      this.ctx.acceptWebSocket(server, ["rejected"]);
      server.serializeAttachment({ member: null } satisfies Attachment);
      this.send(server, { type: "error", reason, message });
      server.close(4000, reason);
      return new Response(null, { status: 101, webSocket: client });
    };

    // 開いたままでも、しばらく ping が届いていない接続は閉じて、その時から戻ってこないものとして数える
    this.closeStale(room, now);

    // 接続が切れたのに、切れた時刻が残っていない人（サーバーの入れかえ（更新）で接続が消えたときなど）は、
    // 今から「戻ってこない」時間を数える。そうしないと、その枠がいつまでも譲られない
    for (let i = 0; i < MAX_MEMBERS; i++) {
      if (room.members[i] && room.leftAt[i] == null && !this.isOnline(i)) room.leftAt[i] = now;
    }

    let member = token ? room.members.indexOf(token) : -1;
    if (member < 0) {
      // 新しく入る人：空いている枠のうち小さい番号を使う
      member = -1;
      for (let i = 0; i < MAX_MEMBERS; i++) {
        if (!room.members[i]) {
          member = i;
          break;
        }
      }
      if (member < 0) {
        // いっぱい：しばらく戻ってこない人の枠を譲ってもらう
        member = this.reclaimable(room, now);
        if (member < 0) {
          await this.save(room);
          return reject(
            "full",
            `この部屋はもう${MAX_MEMBERS}人そろっています。接続が切れたままの人がいれば、1分ほどで入れるようになります`,
          );
        }
        this.dropMember(room, member, now);
      }
      room.members[member] = crypto.randomUUID();
    }
    const myToken = room.members[member]!;
    room.leftAt[member] = null;

    // 中継役がいない・戻ってこないなら、この人が中継役になる
    let hubChanged = false;
    if (room.hub === member) {
      room.hubLostAt = null;
    } else if (
      room.hub === null ||
      !room.members[room.hub] ||
      (!this.isOnline(room.hub) && now - (room.hubLostAt ?? 0) >= HANDOFF_MS)
    ) {
      room.hub = member;
      room.hubLostAt = null;
      hubChanged = true;
    }

    // 同じ人の古い接続（リロード前など）が残っていれば閉じる
    for (const old of this.ctx.getWebSockets(tagOf(member))) {
      try {
        old.close(4001, "replaced");
      } catch {
        /* すでに閉じている */
      }
    }

    room.lastActive = now;
    await this.save(room);

    this.ctx.acceptWebSocket(server, [tagOf(member)]);
    server.serializeAttachment({ member, since: now } satisfies Attachment);

    const others = this.othersOf(member);
    this.send(server, {
      type: "welcome",
      member,
      token: myToken,
      code: room.code,
      present: others.map((o) => o.member),
      hub: room.hub!,
    });
    for (const o of others) {
      if (hubChanged) this.send(o.ws, { type: "hub", member: room.hub! });
      this.send(o.ws, { type: "peer-joined", member });
    }
    await this.report(room);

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
      // 「部屋を出る」：その人の枠を空けて、他の人に知らせる（中継役なら、残っている人に引き継ぐ）
      const room = await this.load();
      if (!room || !room.members[member]) return;
      this.dropMember(room, member, Date.now());
      await this.save(room, ws);
      try {
        ws.close(1000, "left");
      } catch {
        /* すでに閉じている */
      }
      await this.report(room, ws);
    } else if (msg.type === "name") {
      const room = await this.load();
      if (!room || !room.members[member]) return;
      const name = cleanName(msg.name);
      if ((room.names[member] ?? "") === name) return;
      room.names[member] = name;
      await this.ctx.storage.put("room", room);
      await this.report(room);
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
    if (!room) return;
    const now = Date.now();
    room.lastActive = now;
    // 一時的な切断（再接続を待つ）。置き換えられた古い接続や、部屋を出たときは知らせない
    const stillIn = !!room.members[member];
    if (stillIn && code !== 4001 && !this.isOnline(member, ws)) {
      room.leftAt[member] = now;
      if (room.hub === member) room.hubLostAt = now;
      for (const o of this.othersOf(member)) this.send(o.ws, { type: "peer-left", member, final: false });
    }
    await this.save(room, ws);
    await this.report(room, ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, "error");
  }

  /** 中継役が戻ってこなければ引き継ぐ。誰もつながらないまましばらく経った部屋は開放する */
  async alarm(): Promise<void> {
    const room = await this.load();
    if (!room) return;
    const now = Date.now();
    // ping が届かなくなった接続（アプリを閉じた・裏に回したスマホなど）を閉じて、一覧から外す
    if (this.closeStale(room, now)) {
      if (!this.anyOnline()) room.lastActive = now;
      await this.report(room);
    }
    if (!this.anyOnline() && now - room.lastActive >= RELEASE_MS) {
      await this.ctx.storage.deleteAll();
      await this.report(emptyRoom(room.code));
      return;
    }
    if (room.hub !== null && room.hubLostAt !== null && !this.isOnline(room.hub) && now - room.hubLostAt >= HANDOFF_MS) {
      const next = this.pickHub(room, room.hub);
      if (next !== null && this.isOnline(next)) this.setHub(room, next);
      // 誰もつながっていなければ、次に入ってきた人が中継役になる（connect で決める）
      else room.hubLostAt = null;
    }
    await this.save(room);
  }

  // ---- 小さな道具 ----

  /** その人を部屋から外す（部屋を出た・枠を譲った）。中継役なら、残っている人に引き継ぐ */
  private dropMember(room: StoredRoom, member: MemberId, now: number) {
    room.members[member] = null;
    room.leftAt[member] = null;
    room.names[member] = "";
    room.lastActive = now;
    if (room.hub === member) {
      const next = this.pickHub(room, member);
      if (next === null) {
        room.hub = null;
        room.hubLostAt = null;
      } else {
        this.setHub(room, next);
        if (!this.isOnline(next)) room.hubLostAt = room.leftAt[next] ?? now;
      }
    }
    for (const o of this.othersOf(member)) this.send(o.ws, { type: "peer-left", member, final: true });
    for (const s of this.ctx.getWebSockets(tagOf(member))) {
      try {
        s.close(1000, "left");
      } catch {
        /* すでに閉じている */
      }
    }
  }

  /** 次の中継役：つながっている人のうち番号の小さい人。いなければ、部屋に残っている人 */
  private pickHub(room: StoredRoom, except: MemberId): MemberId | null {
    const inRoom = room.members.map((t, i) => (t && i !== except ? i : -1)).filter((i) => i >= 0);
    return inRoom.find((m) => this.isOnline(m)) ?? inRoom[0] ?? null;
  }

  private setHub(room: StoredRoom, member: MemberId) {
    room.hub = member;
    room.hubLostAt = null;
    for (const o of this.othersOf(-1)) this.send(o.ws, { type: "hub", member });
  }

  /** いっぱいのとき、譲ってもらえる枠（一番長く戻ってこない人）。なければ -1 */
  private reclaimable(room: StoredRoom, now: number): MemberId {
    let best = -1;
    for (let i = 0; i < MAX_MEMBERS; i++) {
      const t = room.leftAt[i];
      if (!room.members[i] || this.isOnline(i) || t === null || t === undefined || now - t < RECLAIM_MS) continue;
      if (best < 0 || t < (room.leftAt[best] ?? Infinity)) best = i;
    }
    return best;
  }

  /** 接続から最後に便り（つないだ・ping）があった時刻 */
  private lastSeen(ws: WebSocket): number {
    const since = (ws.deserializeAttachment() as Attachment | null)?.since ?? 0;
    return Math.max(since, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
  }

  /**
   * ping がしばらく届いていない接続を閉じる。その人のほかの接続も生きていなければ、最後に届いた時刻から戻ってこないものとする。
   * 閉じた接続があれば true
   */
  private closeStale(room: StoredRoom, now: number): boolean {
    const lost = new Map<MemberId, number>();
    let closed = false;
    for (const ws of this.ctx.getWebSockets()) {
      const member = this.memberOf(ws);
      if (member === null || !this.open(ws)) continue;
      const seen = this.lastSeen(ws);
      if (now - seen < STALE_MS) continue;
      closed = true;
      this.stale.add(ws);
      try {
        ws.close(1000, "stale");
      } catch {
        /* すでに閉じている */
      }
      lost.set(member, Math.max(lost.get(member) ?? 0, seen));
    }
    for (const [member, seen] of lost) {
      if (!room.members[member] || this.isOnline(member)) continue;
      room.leftAt[member] = seen;
      if (room.hub === member) room.hubLostAt = seen;
      for (const o of this.othersOf(member)) this.send(o.ws, { type: "peer-left", member, final: false });
    }
    return closed;
  }

  /** 接続が開いているか（ping が届かなくなって閉じたものは除く） */
  private open(ws: WebSocket): boolean {
    return ws.readyState === WS_OPEN && !this.stale.has(ws);
  }

  /** その人の接続が開いているか（except の接続は数えない） */
  private isOnline(member: MemberId, except?: WebSocket): boolean {
    return this.ctx.getWebSockets(tagOf(member)).some((s) => s !== except && this.open(s));
  }

  /** 誰かつながっているか（except の接続は数えない） */
  private anyOnline(except?: WebSocket): boolean {
    return this.ctx.getWebSockets().some((s) => s !== except && this.open(s) && this.memberOf(s) !== null);
  }

  /**
   * 保存して、次に確かめる時刻（中継役の引き継ぎ・部屋の開放・ping が届かなくなった接続の見切り）を決める。
   * except は閉じかけの接続
   */
  private async save(room: StoredRoom, except?: WebSocket) {
    await this.ctx.storage.put("room", room);
    let at = Infinity;
    if (!this.anyOnline(except)) at = room.lastActive + RELEASE_MS;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && this.open(ws) && this.memberOf(ws) !== null) at = Math.min(at, this.lastSeen(ws) + STALE_MS);
    }
    if (room.hubLostAt !== null) at = Math.min(at, room.hubLostAt + HANDOFF_MS);
    if (at === Infinity) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 1000));
  }

  /** 部屋の一覧に、今つながっている人と名前を知らせる。except は閉じかけの接続 */
  private async report(room: StoredRoom, except?: WebSocket) {
    const members: { member: MemberId; name: string }[] = [];
    for (let m = 0; m < MAX_MEMBERS; m++) {
      if (room.members[m] && this.isOnline(m, except)) members.push({ member: m, name: room.names[m] ?? "" });
    }
    try {
      await indexStub(this.env.ROOM_INDEX).fetch("https://index/update", {
        method: "POST",
        body: JSON.stringify({ code: room.code, members }),
      });
    } catch {
      /* 一覧に出せなくても部屋は使える */
    }
  }

  private async load(): Promise<StoredRoom | undefined> {
    const raw = await this.ctx.storage.get<StoredRoom | LegacyRoom>("room");
    if (!raw) return undefined;
    if ("members" in raw && Array.isArray(raw.members)) {
      raw.leftAt ??= [];
      raw.names ??= [];
      return raw;
    }
    // 前の保存形式を読みかえる（閉じた部屋は、空の部屋として使い直す）
    const old = raw as LegacyRoom;
    const room = emptyRoom(old.code);
    room.lastActive = old.lastActive;
    if (!old.closed) {
      const guests = Array.isArray(old.guests) ? old.guests : old.guestToken ? [old.guestToken] : [];
      room.members = [old.hostToken, ...guests];
      room.leftAt = room.members.map(() => old.lastActive);
      room.hub = 0;
    }
    return room;
  }

  private memberOf(ws: WebSocket): MemberId | null {
    const a = ws.deserializeAttachment() as (Attachment & { role?: string }) | null;
    if (!a) return null;
    if (typeof a.member === "number") return a.member;
    // 2人までだったころの接続
    if (a.role === "host") return 0;
    if (a.role === "guest") return 1;
    return null;
  }

  /** 今つながっている、他の人 */
  private othersOf(member: MemberId): { member: MemberId; ws: WebSocket }[] {
    const list: { member: MemberId; ws: WebSocket }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.memberOf(ws);
      if (m === null || m === member || !this.open(ws)) continue;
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
