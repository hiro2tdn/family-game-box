/**
 * 1つの部屋 = 1つの Durable Object。
 * 役割は「誰が入っているかを覚える」「みんなの WebSocket をつなぐ」と、ゲームの判定役（hub.ts）に
 * 入った・出た・届いたメッセージを渡すこと。ゲームの中身は hub.ts と、ゲームのルール（src/platform/rules.ts）が受け持つ。
 *
 * 部屋の人はみんな同じことができる（部屋を作った人も、あとから入った人も同じ）。入れるのは4人まで。
 * 誰が部屋を出ても部屋は閉じない。誰もつながっていない状態が続いた部屋は開放し（保存したものを消す）、
 * あとからその部屋に入れば、新しい部屋として使い直す。
 */
import { MAX_MEMBERS, MESSAGE_MAX, type ClientToRoom, type JoinErrorReason, type MemberId, type RoomToClient } from "../shared/room-protocol";
import type { ClientMessage, ServerMessage } from "../platform/online/sync";
import { cleanHubState, GameHub, type HubState } from "./hub";

/** 誰もつながっていない状態がこれだけ続いたら部屋を開放する（リロードや一時的な切断では開放しない） */
const RELEASE_MS = 60_000;
/** 部屋がいっぱいのとき、これだけ前から戻ってこない人の枠は、新しく来た人に譲る */
const RECLAIM_MS = 60_000;
/**
 * ブラウザは6秒ごとに "ping" を送る（link.ts の ROOM_PING_MS）。これだけ届いていない接続は、開いたままでも、もういないものとみなす
 * （アプリを裏に回したスマホなどは、接続が切れないまま止まっていることがある）
 */
const STALE_MS = 20_000;
/** 1つの接続から1秒に受け付けるメッセージの数（これを超えた分は捨てる。いたずらでサーバーが詰まらないように） */
const MESSAGES_PER_SECOND = 40;

interface StoredRoom {
  code: string;
  /** 再接続用の合言葉。番号 i の人が members[i]。部屋を出た人の枠は null（後から来た人が使う） */
  members: (string | null)[];
  /** 最後に接続が切れた時刻（members と同じ並び。つながっている人は null） */
  leftAt: (number | null)[];
  lastActive: number;
}

interface Attachment {
  member: MemberId | null;
  /** つながった時刻 */
  since?: number;
}

interface Env {
  /** 画面の確認（e2e）用に動かしているときだけ "1"（playwright.config.ts） */
  E2E?: string;
}

const WS_OPEN = 1;
const tagOf = (m: MemberId) => `m${m}`;

/** 部屋を作ったしるし（ストレージのキー。部屋を片付けても消さない） */
const CREATED = "created";

const emptyRoom = (code: string): StoredRoom => ({ code, members: [], leftAt: [], lastActive: Date.now() });

export class Room {
  /** ping が届かなくなって、こちらから閉じた接続（閉じ終わるまで、つながっていないものとして扱う） */
  private stale = new WeakSet<WebSocket>();
  /** 接続ごとの、今の1秒に届いたメッセージの数 */
  private rate = new WeakMap<WebSocket, { at: number; n: number }>();
  private hub: GameHub;

  constructor(
    private ctx: DurableObjectState,
    env: Env,
  ) {
    // ブラウザからの生存確認（"ping"）には、部屋を起こさずに "pong" を返す
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    const e2e = env?.E2E === "1";
    this.hub = new GameHub(
      {
        online: () => this.onlineMembers(),
        send: (to, msg) => this.sendGame(to, msg),
        load: async () => cleanHubState(await ctx.storage.get("game"), e2e),
        save: (s: HubState) => ctx.storage.put("game", s),
        newSeed: () => crypto.getRandomValues(new Uint32Array(1))[0] % 0x7fffffff,
      },
      e2e,
    );
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/ws")) return this.connect(request, url);
    if (url.pathname.endsWith("/leave") && request.method === "POST") return this.leaveByToken(request);
    if (url.pathname.endsWith("/create") && request.method === "POST") return this.create();
    return new Response("Not found", { status: 404 });
  }

  // ---- 部屋を作る（その部屋コードの部屋がもうあれば 409。作った部屋はずっと使える） ----
  private async create(): Promise<Response> {
    if (await this.ctx.storage.get(CREATED)) return new Response(null, { status: 409 });
    await this.ctx.storage.put(CREATED, Date.now());
    return new Response(null, { status: 201 });
  }

  // ---- 再接続用の合言葉で部屋を出る（別の部屋に入ったときに、前の部屋から抜ける） ----
  private async leaveByToken(request: Request): Promise<Response> {
    const { token } = (await request.json().catch(() => ({}))) as { token?: unknown };
    const room = await this.load();
    const member = room && typeof token === "string" && token ? room.members.indexOf(token) : -1;
    if (room && member >= 0) {
      this.dropMember(room, member, Date.now());
      await this.save(room);
      await this.hub.left(member, true);
    }
    return new Response(null, { status: 204 });
  }

  // ---- WebSocket で入室する ----
  private async connect(request: Request, url: URL): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    const code = url.pathname.match(/\/([^/]+)\/ws$/)?.[1] ?? "";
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

    // 作られていない部屋コード（打ちまちがい・あてずっぽう）では入れない
    if (!(await this.ctx.storage.get(CREATED))) return reject("noroom", "部屋が見つかりません。部屋コードを確かめてください");

    // 開いたままでも、しばらく ping が届いていない接続は閉じて、その時から戻ってこないものとして数える
    const lost = this.closeStale(room, now);

    // 接続が切れたのに、切れた時刻が残っていない人（サーバーの入れかえ（更新）で接続が消えたときなど）は、
    // 今から「戻ってこない」時間を数える。そうしないと、その枠がいつまでも譲られない
    for (let i = 0; i < MAX_MEMBERS; i++) {
      if (room.members[i] && room.leftAt[i] == null && !this.isOnline(i)) room.leftAt[i] = now;
    }

    let member = token ? room.members.indexOf(token) : -1;
    let reclaimed: MemberId | null = null;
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
        reclaimed = member;
      }
      room.members[member] = crypto.randomUUID();
    }
    const myToken = room.members[member]!;
    room.leftAt[member] = null;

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
    this.send(server, { type: "welcome", member, token: myToken, code: room.code });

    for (const m of lost) await this.hub.left(m, false);
    if (reclaimed !== null) await this.hub.left(reclaimed, true);
    await this.hub.join(member);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const member = this.memberOf(ws);
    if (member === null || typeof message !== "string" || message.length > MESSAGE_MAX) return;
    // 送りすぎ：1秒に MESSAGES_PER_SECOND を超えた分は捨てる
    const now = Date.now();
    const r = this.rate.get(ws);
    if (r && now - r.at < 1000) {
      if (++r.n > MESSAGES_PER_SECOND) return;
    } else {
      this.rate.set(ws, { at: now, n: 1 });
    }
    let msg: ClientToRoom;
    try {
      msg = JSON.parse(message) as ClientToRoom;
    } catch {
      return;
    }
    if (msg.type === "game") {
      try {
        await this.hub.message(member, msg.msg as ClientMessage);
      } catch (e) {
        // ゲームのルールで思わぬことが起きても、部屋は止めない
        console.warn("game message error", e);
      }
    } else if (msg.type === "leave") {
      // 「部屋を出る」：その人の枠を空けて、他の人に知らせる
      const room = await this.load();
      if (!room || !room.members[member]) return;
      this.dropMember(room, member, Date.now());
      await this.save(room, ws);
      try {
        ws.close(1000, "left");
      } catch {
        /* すでに閉じている */
      }
      await this.hub.left(member, true);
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
    const lost = stillIn && code !== 4001 && !this.isOnline(member, ws);
    if (lost) room.leftAt[member] = now;
    await this.save(room, ws);
    if (lost) await this.hub.left(member, false);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, "error");
  }

  /** ping が届かなくなった接続を見切る。誰もつながらないまましばらく経った部屋は開放する */
  async alarm(): Promise<void> {
    const room = await this.load();
    if (!room) return;
    const now = Date.now();
    // ping が届かなくなった接続（アプリを閉じた・裏に回したスマホなど）を閉じる
    const lost = this.closeStale(room, now);
    if (lost.length > 0 && !this.anyOnline()) room.lastActive = now;
    if (!this.anyOnline() && now - room.lastActive >= RELEASE_MS) {
      // 部屋は片付けても、部屋コードはずっと使えるように残す
      const created = await this.ctx.storage.get(CREATED);
      await this.ctx.storage.deleteAll();
      if (created) await this.ctx.storage.put(CREATED, created);
      this.hub.reset();
      return;
    }
    await this.save(room);
    for (const m of lost) await this.hub.left(m, false);
  }

  // ---- 小さな道具 ----

  /** その人を部屋から外す（部屋を出た・枠を譲った）。判定役には呼んだ側が知らせる */
  private dropMember(room: StoredRoom, member: MemberId, now: number) {
    room.members[member] = null;
    room.leftAt[member] = null;
    room.lastActive = now;
    for (const s of this.ctx.getWebSockets(tagOf(member))) {
      try {
        s.close(1000, "left");
      } catch {
        /* すでに閉じている */
      }
    }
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
   * そうして切れた人を返す（判定役には呼んだ側が知らせる）
   */
  private closeStale(room: StoredRoom, now: number): MemberId[] {
    const lost = new Map<MemberId, number>();
    for (const ws of this.ctx.getWebSockets()) {
      const member = this.memberOf(ws);
      if (member === null || !this.open(ws)) continue;
      const seen = this.lastSeen(ws);
      if (now - seen < STALE_MS) continue;
      this.stale.add(ws);
      try {
        ws.close(1000, "stale");
      } catch {
        /* すでに閉じている */
      }
      lost.set(member, Math.max(lost.get(member) ?? 0, seen));
    }
    const gone: MemberId[] = [];
    for (const [member, seen] of lost) {
      if (!room.members[member] || this.isOnline(member)) continue;
      room.leftAt[member] = seen;
      gone.push(member);
    }
    return gone;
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

  /** 今つながっている人（番号の小さい順） */
  private onlineMembers(): MemberId[] {
    const set = new Set<MemberId>();
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.memberOf(ws);
      if (m !== null && this.open(ws)) set.add(m);
    }
    return [...set].sort((a, b) => a - b);
  }

  /**
   * 保存して、次に確かめる時刻（部屋の開放・ping が届かなくなった接続の見切り）を決める。
   * except は閉じかけの接続
   */
  private async save(room: StoredRoom, except?: WebSocket) {
    await this.ctx.storage.put("room", room);
    let at = Infinity;
    if (!this.anyOnline(except)) at = room.lastActive + RELEASE_MS;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && this.open(ws) && this.memberOf(ws) !== null) at = Math.min(at, this.lastSeen(ws) + STALE_MS);
    }
    if (at === Infinity) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 1000));
  }

  private async load(): Promise<StoredRoom | undefined> {
    const raw = await this.ctx.storage.get<Partial<StoredRoom>>("room");
    if (!raw || !Array.isArray(raw.members)) return undefined;
    return { code: raw.code ?? "", members: raw.members, leftAt: raw.leftAt ?? [], lastActive: raw.lastActive ?? Date.now() };
  }

  private memberOf(ws: WebSocket): MemberId | null {
    const a = ws.deserializeAttachment() as Attachment | null;
    return a && typeof a.member === "number" ? a.member : null;
  }

  /** その人のつながっている接続（あれば1つ） */
  private socketOf(member: MemberId): WebSocket | undefined {
    return this.ctx.getWebSockets(tagOf(member)).find((s) => this.open(s));
  }

  private sendGame(to: MemberId, msg: ServerMessage) {
    const ws = this.socketOf(to);
    if (ws) this.send(ws, { type: "game", msg });
  }

  private send(ws: WebSocket, msg: RoomToClient) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 相手が閉じていれば送れなくてよい */
    }
  }
}
