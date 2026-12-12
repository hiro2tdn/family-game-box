/**
 * Worker の入口。/api/* だけここで処理し、それ以外は静的ファイル（ゲーム画面）を返す。
 *
 * - GET  /api/auth             合言葉が合っているか（合っていれば 204、違えば 401）
 * - GET  /api/rooms            今遊んでいる部屋の一覧（トップに、家族の部屋にいる人を出す）
 * - GET  /api/rooms/:code/ws   部屋に WebSocket で入る（Durable Object へ転送。部屋がなければ作る）
 * - POST /api/rooms/:code/leave 合言葉の人を部屋から出す（別の部屋へ移るとき、前の部屋から抜ける）
 * - GET  /api/ice              WebRTC で使う STUN / TURN サーバーの情報
 * - POST /api/stats/like  いいねを知らせる
 * - GET  /api/stats       ゲームごとのいいね
 *
 * /api/* はどれも、家族の合言葉（FAMILY_PASSWORD）を知っている人だけが使える（src/shared/family.ts）
 */
import { decodeKey, KEY_HEADER, KEY_PARAM, keyMatches } from "../shared/family";
import { isRoomCode, type RoomToClient } from "../shared/room-protocol";

import { indexStub } from "./room-index";
import { statsStub } from "./stats";

export { Room } from "./room";
export { RoomIndex } from "./room-index";
export { Stats } from "./stats";

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  ROOM_INDEX: DurableObjectNamespace;
  STATS: DurableObjectNamespace;
  /** Cloudflare TURN の鍵（任意。設定すると直結できない環境でも中継で遊べる） */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  /** 家族の合言葉（秘密の設定。設定していなければ合言葉なしで使える） */
  FAMILY_PASSWORD?: string;
}

const roomStub = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path.startsWith("/api/")) {
      const given = decodeKey(request.headers.get(KEY_HEADER) ?? url.searchParams.get(KEY_PARAM));
      if (!(await keyMatches(given, env.FAMILY_PASSWORD))) return unauthorized(request);
    }
    if (path === "/api/auth") return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

    if (path === "/api/rooms" && request.method === "GET") return indexStub(env.ROOM_INDEX).fetch("https://index/list");

    const ws = path.match(/^\/api\/rooms\/(\d{4})\/ws$/);
    if (ws && isRoomCode(ws[1])) return roomStub(env, ws[1]).fetch(request);
    const leave = path.match(/^\/api\/rooms\/(\d{4})\/leave$/);
    if (leave && isRoomCode(leave[1]) && request.method === "POST") return roomStub(env, leave[1]).fetch(request);

    if (path === "/api/ice") return iceServers(env);

    if (path.startsWith("/api/stats")) return stats(request, env, path);

    if (path.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

const WRONG_KEY = "合言葉が変わりました。「もう一度」を押して、新しい合言葉を入れてください";

/**
 * 合言葉が違うとき。WebSocket は、つないでから理由を送って閉じる
 * （つなぐ前に断ると、ブラウザには理由がわからず、つなぎ直しを続けてしまう）
 */
function unauthorized(request: Request): Response {
  if (request.headers.get("Upgrade") === "websocket") {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    server.send(JSON.stringify({ type: "error", reason: "auth", message: WRONG_KEY } satisfies RoomToClient));
    server.close(4000, "auth");
    return new Response(null, { status: 101, webSocket: client });
  }
  return Response.json({ error: "wrong key" }, { status: 401, headers: { "cache-control": "no-store" } });
}

async function stats(request: Request, env: Env, path: string): Promise<Response> {
  const stub = statsStub(env.STATS);
  if (path === "/api/stats/like" && request.method === "POST") {
    return stub.fetch("https://stats/like", { method: "POST", body: await request.text() });
  }
  if (path === "/api/stats" && request.method === "GET") {
    const res = await stub.fetch("https://stats/summary");
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  return Response.json({ error: "not found" }, { status: 404 });
}

async function iceServers(env: Env): Promise<Response> {
  const stun = [{ urls: ["stun:stun.cloudflare.com:3478"] }];
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return Response.json({ iceServers: stun });
  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
      },
    );
    if (!res.ok) return Response.json({ iceServers: stun });
    const data = (await res.json()) as { iceServers: { urls: string[] | string }[] };
    // ブラウザでは 53 番ポートがふさがれていてタイムアウト待ちになるので除く
    const servers = data.iceServers.map((s) => ({
      ...s,
      urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53\b/.test(u)),
    }));
    return Response.json({ iceServers: servers });
  } catch {
    return Response.json({ iceServers: stun });
  }
}
