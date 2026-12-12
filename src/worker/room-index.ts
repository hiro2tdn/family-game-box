/**
 * 部屋の一覧（Durable Object。全体で1つだけ）。今は使っていない（部屋が合言葉ごとに分かれ、ほかの部屋の人を出さないため）。
 * Durable Object の種類を消すには移行の設定がいるので、残してある。
 * 部屋（Room）は、つながっている人が変わるたびにここへ知らせる。トップの「遊んでいる部屋」はここから返す。
 * 誰もつながっていない部屋は一覧に出さない。
 */
import type { RoomSummary } from "../shared/room-protocol";

/** 知らせがこれより古い部屋は出さない（部屋が知らせそびれたときの保険） */
const STALE_MS = 24 * 60 * 60 * 1000;

interface Entry extends RoomSummary {
  updated: number;
}

export class RoomIndex {
  constructor(
    private ctx: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/update" && request.method === "POST") {
      const body = (await request.json()) as RoomSummary;
      const key = `r:${body.code}`;
      if (body.members.length === 0) await this.ctx.storage.delete(key);
      else await this.ctx.storage.put(key, { ...body, updated: Date.now() } satisfies Entry);
      return new Response(null, { status: 204 });
    }
    if (url.pathname === "/list") {
      const now = Date.now();
      const rooms: RoomSummary[] = [];
      for (const [key, e] of await this.ctx.storage.list<Entry>({ prefix: "r:" })) {
        if (now - e.updated > STALE_MS) {
          await this.ctx.storage.delete(key);
          continue;
        }
        rooms.push({ code: e.code, members: e.members });
      }
      rooms.sort((a, b) => a.code.localeCompare(b.code));
      return Response.json({ rooms }, { headers: { "cache-control": "no-store" } });
    }
    return new Response("Not found", { status: 404 });
  }
}

/** 一覧の Durable Object（全体で1つ） */
export const indexStub = (ns: DurableObjectNamespace) => ns.get(ns.idFromName("index"));
