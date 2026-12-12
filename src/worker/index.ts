/**
 * Worker の入口。/api/* だけここで処理し、それ以外は静的ファイル（ゲーム画面）を返す。
 *
 * - GET  /api/rooms/:code/ws   部屋に WebSocket で入る（Durable Object へ転送。部屋がなければ作る）
 * - POST /api/rooms/:code/leave 合言葉の人を部屋から出す（別の部屋へ移るとき、前の部屋から抜ける）
 * - GET  /api/ice              WebRTC で使う STUN / TURN サーバーの情報
 * - POST /api/stats/like  いいねを知らせる
 * - GET  /api/stats       ゲームごとのいいね
 *
 * 部屋は合言葉ごとに別（同じ合言葉の人どうしが同じ部屋。src/shared/family.ts の groupOf）
 */
import { decodeKey, groupOf, KEY_HEADER, KEY_PARAM } from "../shared/family";
import { isRoomCode } from "../shared/room-protocol";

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
    if (ws && isRoomCode(ws[1])) return (await roomStub(env, ws[1], request)).fetch(request);
    const leave = path.match(/^\/api\/rooms\/(\d{4})\/leave$/);
    if (leave && isRoomCode(leave[1]) && request.method === "POST") return (await roomStub(env, leave[1], request)).fetch(request);

    if (path === "/api/ice") return iceServers(env);

    if (path.startsWith("/api/stats")) return stats(request, env, path);

    if (path.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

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
