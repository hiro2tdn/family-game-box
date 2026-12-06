/**
 * 遊ばれた回数（Durable Object。全体で1つだけ。SQLite に保存する）。
 * 部屋のサーバーと同じく、ゲームの中身は知らない（ゲームの id を文字として数えるだけ）。
 *
 * - POST /play    ゲームを始めた（同じ id は1回だけ数える）
 * - POST /finish  最後まで遊んだ
 * - POST /rate    結果の画面の評価（1回のゲームにつき1つ。後から来たもので置きかえる。0 は取り消し）
 * - GET  /summary ゲームごとの数（トップの「人気のゲーム」。一人で遊んだゲームは入れない）
 */
import { byPopularity, MIN_HUMANS, validFinish, validPlay, validRate, type GameStats } from "../shared/stats";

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
    // 前にあった評価（たのしかった？）はやめたので、保存していたものを消す（今の評価は likes に入れる）
    this.sql.exec(`DROP TABLE IF EXISTS ratings`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS likes (
      id TEXT PRIMARY KEY, game TEXT NOT NULL, rating INTEGER NOT NULL, at INTEGER NOT NULL)`);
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
      if (path === "/rate") {
        const r = validRate(body);
        if (!r) return bad();
        if (r.rating === 0) this.sql.exec("DELETE FROM likes WHERE id = ?", r.id);
        else
          this.sql.exec(
            "INSERT INTO likes (id, game, rating, at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET rating = excluded.rating, at = excluded.at",
            r.id, r.game, r.rating, Date.now(),
          );
        return ok();
      }
    }
    if (request.method === "GET" && path === "/summary") {
      const games = new Map<string, GameStats>();
      const entry = (game: string) => {
        let g = games.get(game);
        if (!g) games.set(game, (g = { game, plays: 0, finished: 0, good: 0, bad: 0 }));
        return g;
      };
      for (const r of this.sql.exec<{ game: string; plays: number; finished: number }>(
        "SELECT game, COUNT(*) AS plays, SUM(finished) AS finished FROM plays WHERE humans >= ? GROUP BY game",
        MIN_HUMANS,
      )) {
        Object.assign(entry(r.game), { plays: r.plays, finished: r.finished });
      }
      // 評価は一人で遊んだゲームのものも入れる
      for (const r of this.sql.exec<{ game: string; good: number; bad: number }>(
        "SELECT game, SUM(rating > 0) AS good, SUM(rating < 0) AS bad FROM likes GROUP BY game",
      )) {
        Object.assign(entry(r.game), { good: r.good, bad: r.bad });
      }
      return Response.json({ games: byPopularity([...games.values()]) });
    }
    return new Response("Not found", { status: 404 });
  }
}

const ok = () => new Response(null, { status: 204 });
const bad = () => Response.json({ error: "bad request" }, { status: 400 });

/** 回数の Durable Object（全体で1つ） */
export const statsStub = (ns: DurableObjectNamespace) => ns.get(ns.idFromName("stats"));
