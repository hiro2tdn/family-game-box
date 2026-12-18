/**
 * Worker の入口。/api/* だけここで処理し、それ以外は静的ファイル（ゲーム画面）を返す。
 *
 * - GET  /api/rooms/:code/ws   部屋に WebSocket で入る（Durable Object へ転送。部屋がなければ作る）
 * - POST /api/rooms/:code/leave 合言葉の人を部屋から出す（別の部屋へ移るとき、前の部屋から抜ける）
 *
 * 部屋は合言葉ごとに別（同じ合言葉の人どうしが同じ部屋。src/shared/family.ts の groupOf）
 */
import { decodeKey, groupOf, KEY_HEADER, KEY_PARAM } from "../shared/family";
import { isRoomCode } from "../shared/room-protocol";

export { Room } from "./room";
export { RoomIndex } from "./room-index";

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
  ROOM_INDEX: DurableObjectNamespace;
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

    if (path.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

