/**
 * Worker の入口。/api/* だけここで処理し、それ以外は静的ファイル（ゲーム画面）を返す。
 *
 * - GET  /api/rooms/:code/ws   部屋に WebSocket で入る（Durable Object へ転送。部屋がなければ作る）
 * - POST /api/rooms/:code/leave 合言葉の人を部屋から出す（別の部屋へ移るとき、前の部屋から抜ける）
 *
 * 部屋は合言葉ごとに別（同じ合言葉の人どうしが同じ部屋。src/shared/family.ts の groupOf）
 *
 * 部屋に入るときは、アプリの版（?v=）が今の版（dist/version.txt。vite.config.ts）と同じか確かめ、違えば入れずに
 * 読み込み直してもらう。部屋に入る・出るのは、1つの接続元（IP アドレス）から1分に60回まで（wrangler.jsonc の ratelimits）
 * （合言葉を次々に試して、ほかの家族の部屋を探すいたずらを防ぐ）
 */
import { decodeKey, groupOf, KEY_HEADER, KEY_PARAM } from "../shared/family";
import { isRoomCode, type RoomToClient } from "../shared/room-protocol";

export { Room } from "./room";
export { RoomIndex } from "./room-index";

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  ROOM_INDEX: DurableObjectNamespace;
  /** 部屋に入る・出る回数の制限（wrangler.jsonc の ratelimits。なければ制限しない） */
  CONNECT_LIMIT?: RateLimit;
  /** 画面の確認（e2e）用に動かしているときだけ "1"（playwright.config.ts）。たくさんの画面が同時に入るので、回数は制限しない */
  E2E?: string;
}

/** アプリの版。読むたびに静的ファイルを読まないよう、少しの間覚えておく */
let versionCache: { at: number; id: string | null } | null = null;
const VERSION_TTL_MS = 30_000;

/** 今の版（dist/version.txt）。読めなければ null（そのときは確かめない） */
async function currentVersion(env: Env, request: Request): Promise<string | null> {
  const now = Date.now();
  if (versionCache && now - versionCache.at < VERSION_TTL_MS) return versionCache.id;
  let id: string | null = null;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL("/version.txt", request.url)));
    if (res.ok) id = (await res.text()).trim() || null;
  } catch {
    id = null;
  }
  versionCache = { at: now, id };
  return id;
}

/** 部屋に入れない：WebSocket を開いて理由を送り、すぐ閉じる（部屋の Durable Object は起こさない） */
function refuse(msg: RoomToClient): Response {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify(msg));
  server.close(4000, msg.type);
  return new Response(null, { status: 101, webSocket: client });
}

/** 接続元ごとの回数の制限にかかっていないか */
async function withinLimit(env: Env, request: Request): Promise<boolean> {
  if (!env.CONNECT_LIMIT || env.E2E === "1") return true;
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  try {
    return (await env.CONNECT_LIMIT.limit({ key: ip })).success;
  } catch {
    return true;
  }
}

/** 部屋の Durable Object：部屋コードと、合言葉から作った名前の組で1つ（合言葉が違えば別の部屋） */
async function roomStub(env: Env, code: string, request: Request) {
  const url = new URL(request.url);
  const key = decodeKey(request.headers.get(KEY_HEADER) ?? url.searchParams.get(KEY_PARAM));
  return env.ROOMS.get(env.ROOMS.idFromName(`${code}:${await groupOf(key)}`));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    const ws = path.match(/^\/api\/rooms\/(\d{4})\/ws$/);
    if (ws && isRoomCode(ws[1])) {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
      const version = await currentVersion(env, request);
      if (version && url.searchParams.get("v") !== version) {
        return refuse({ type: "error", reason: "version", message: "アプリが新しくなりました。ページを読み込み直してください" });
      }
      if (!(await withinLimit(env, request))) return new Response("Too many requests", { status: 429 });
      return (await roomStub(env, ws[1], request)).fetch(request);
    }
    const leave = path.match(/^\/api\/rooms\/(\d{4})\/leave$/);
    if (leave && isRoomCode(leave[1]) && request.method === "POST") {
      if (!(await withinLimit(env, request))) return new Response("Too many requests", { status: 429 });
      return (await roomStub(env, leave[1], request)).fetch(request);
    }

    if (path.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

