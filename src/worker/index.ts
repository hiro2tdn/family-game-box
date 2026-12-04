/**
 * Worker の入口。/api/* だけここで処理し、それ以外は静的ファイル（ゲーム画面）を返す。
 *
 * - POST /api/rooms            部屋を作る（4桁コードを発行）
 * - GET  /api/rooms/:code/ws   部屋に WebSocket で入る（Durable Object へ転送）
 * - GET  /api/ice              WebRTC で使う STUN / TURN サーバーの情報
 */
import { isRoomCode, randomRoomCode, type CreateRoomRequest } from "../shared/room-protocol";

export { Room } from "./room";

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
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

    const ws = path.match(/^\/api\/rooms\/(\d{4})\/ws$/);
    if (ws && isRoomCode(ws[1])) return roomStub(env, ws[1]).fetch(request);

    if (path === "/api/ice") return iceServers(env);

    if (path.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function createRoom(request: Request, env: Env): Promise<Response> {
  let body: CreateRoomRequest;
  try {
    body = (await request.json()) as CreateRoomRequest;
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (typeof body?.gameId !== "string") return Response.json({ error: "bad request" }, { status: 400 });

  // 使われていないコードが見つかるまで何度か試す
  for (let i = 0; i < 30; i++) {
    const code = randomRoomCode();
    const res = await roomStub(env, code).fetch("https://room/create", {
      method: "POST",
      body: JSON.stringify({ code, gameId: body.gameId, options: body.options }),
    });
    if (res.status === 201) return new Response(res.body, { status: 201, headers: { "content-type": "application/json" } });
  }
  return Response.json({ error: "部屋がいっぱいです。少し待ってからもう一度ためしてください" }, { status: 503 });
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
