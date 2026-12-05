/**
 * Worker の入口。/api/* だけここで処理し、それ以外は静的ファイル（ゲーム画面）を返す。
 *
 * - GET  /api/rooms            今遊んでいる部屋の一覧（トップに出す）
 * - POST /api/rooms            部屋を作る（4桁コードを発行。ゲームは部屋の中で決める）
 * - GET  /api/rooms/:code/ws   部屋に WebSocket で入る（Durable Object へ転送）
 * - GET  /api/ice              WebRTC で使う STUN / TURN サーバーの情報
 * - POST /api/stats/play|finish|rate  遊んだ回数・最後まで遊んだ・評価を知らせる
 * - GET  /api/stats            ゲームごとの遊ばれた回数と評価（人気の順）
 * - GET  /api/stats/feedback   開発用：評価の悪い順のゲームと、ひとこと（?game=<id> でしぼれる。
 *                              秘密情報 STATS_KEY を設定したら ?key=<STATS_KEY> が必要）
 */
import { isRoomCode, randomRoomCode } from "../shared/room-protocol";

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
  /** 任意。設定すると /api/stats/feedback に ?key= が必要になる */
  STATS_KEY?: string;
  /** Cloudflare TURN の鍵（任意。設定すると直結できない環境でも中継で遊べる） */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}

const roomStub = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/rooms" && request.method === "POST") return createRoom(request, env);
    if (path === "/api/rooms" && request.method === "GET") return indexStub(env.ROOM_INDEX).fetch("https://index/list");

    const ws = path.match(/^\/api\/rooms\/(\d{4})\/ws$/);
    if (ws && isRoomCode(ws[1])) return roomStub(env, ws[1]).fetch(request);

    if (path === "/api/ice") return iceServers(env);

    if (path.startsWith("/api/stats")) return stats(request, env, path);

    if (path.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function createRoom(_request: Request, env: Env): Promise<Response> {
  // 使われていないコードが見つかるまで何度か試す
  for (let i = 0; i < 30; i++) {
    const code = randomRoomCode();
    const res = await roomStub(env, code).fetch("https://room/create", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
    if (res.status === 201) return new Response(res.body, { status: 201, headers: { "content-type": "application/json" } });
  }
  return Response.json({ error: "部屋がいっぱいです。少し待ってからもう一度試してください" }, { status: 503 });
}

async function stats(request: Request, env: Env, path: string): Promise<Response> {
  const stub = statsStub(env.STATS);
  const m = path.match(/^\/api\/stats\/(play|finish|rate)$/);
  if (m && request.method === "POST") {
    return stub.fetch(`https://stats/${m[1]}`, { method: "POST", body: await request.text() });
  }
  if (path === "/api/stats" && request.method === "GET") {
    const res = await stub.fetch("https://stats/summary");
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json", "cache-control": "max-age=60" } });
  }
  if (path === "/api/stats/feedback" && request.method === "GET") {
    const url = new URL(request.url);
    if (env.STATS_KEY && url.searchParams.get("key") !== env.STATS_KEY) return Response.json({ error: "forbidden" }, { status: 403 });
    const game = url.searchParams.get("game");
    return stub.fetch(`https://stats/feedback${game ? `?game=${encodeURIComponent(game)}` : ""}`);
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
