/**
 * 遊ばれた回数（Durable Object。全体で1つだけ。SQLite に保存する）。
 * 部屋のサーバーと同じく、ゲームの中身は知らない（ゲームの id を文字として数えるだけ）。
 *
 * - POST /play    ゲームを始めた（同じ id は1回だけ数える）
 * - POST /finish  最後まで遊んだ
 * - GET  /summary ゲームごとの数（トップの「人気のゲーム」。一人で遊んだゲームは入れない）
 */
import { byPopularity, MIN_HUMANS, validFinish, validPlay, type GameStats } from "../shared/stats";

export class Stats {
  private sql: SqlStorage;

  constructor(
    ctx: DurableObjectState,
    _env: unknown,
  ) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS plays (
      id TEXT PRIMARY KEY, game TEXT NOT NULL, humans INTEGER NOT NULL, cpus INTEGER NOT NULL,
      at INTEGER NOT NULL, finished INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS plays_game ON plays (game)`);
    // 前にあった評価（たのしかった？）はやめたので、保存していたものを消す
    this.sql.exec(`DROP TABLE IF EXISTS ratings`);
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (request.method === "POST") {
      const body = await request.json().catch(() => null);
      if (path === "/play") {
        const p = validPlay(body);
        if (!p) return bad();
        this.sql.exec(
          "INSERT OR IGNORE INTO plays (id, game, humans, cpus, at) VALUES (?, ?, ?, ?, ?)",
          p.id, p.game, p.humans, p.cpus, Date.now(),
        );
        return ok();
      }
      if (path === "/finish") {
        const f = validFinish(body);
        if (!f) return bad();
        this.sql.exec("UPDATE plays SET finished = 1 WHERE id = ?", f.id);
        return ok();
      }
    }
    if (request.method === "GET" && path === "/summary") {
      const games = this.sql
        .exec<{ game: string; plays: number; finished: number }>(
          "SELECT game, COUNT(*) AS plays, SUM(finished) AS finished FROM plays WHERE humans >= ? GROUP BY game",
          MIN_HUMANS,
        )
        .toArray()
        .map((r): GameStats => ({ game: r.game, plays: r.plays, finished: r.finished }));
      return Response.json({ games: byPopularity(games) });
    }
    return new Response("Not found", { status: 404 });
  }
}

const ok = () => new Response(null, { status: 204 });
const bad = () => Response.json({ error: "bad request" }, { status: 400 });

/** 回数の Durable Object（全体で1つ） */
export const statsStub = (ns: DurableObjectNamespace) => ns.get(ns.idFromName("stats"));
