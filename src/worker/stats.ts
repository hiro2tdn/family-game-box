/**
 * 遊ばれた回数と評価（Durable Object。全体で1つだけ。SQLite に保存する）。
 * 部屋のサーバーと同じく、ゲームの中身は知らない（ゲームの id を文字として数えるだけ）。
 *
 * - POST /play    ゲームを始めた（同じ id は1回だけ数える）
 * - POST /finish  最後まで遊んだ
 * - POST /rate    評価（同じ id・同じ人なら上書き）
 * - GET  /summary ゲームごとの数（トップの「人気のゲーム」）
 * - GET  /feedback 開発用：直したほうがよさそうな順のゲームと、ひとこと（?game= でしぼれる）
 */
import {
  byPopularity,
  feedbackOrder,
  validFinish,
  validPlay,
  validRate,
  type FeedbackComment,
  type GameStats,
  type Rating,
} from "../shared/stats";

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
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ratings (
      id TEXT NOT NULL, voter INTEGER NOT NULL, game TEXT NOT NULL, rating TEXT NOT NULL,
      comment TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, PRIMARY KEY (id, voter))`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS plays_game ON plays (game)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS ratings_at ON ratings (at)`);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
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
        this.sql.exec(
          `INSERT INTO ratings (id, voter, game, rating, comment, at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (id, voter) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, at = excluded.at`,
          r.id, r.voter, r.game, r.rating, r.comment ?? "", Date.now(),
        );
        return ok();
      }
    }
    if (request.method === "GET" && path === "/summary") {
      return Response.json({ games: byPopularity(this.summary()) });
    }
    if (request.method === "GET" && path === "/feedback") {
      const game = url.searchParams.get("game");
      const games = feedbackOrder(this.summary()).filter((g) => !game || g.game === game);
      const rows = game
        ? this.sql.exec("SELECT game, rating, comment, at FROM ratings WHERE comment != '' AND game = ? ORDER BY at DESC LIMIT 500", game)
        : this.sql.exec("SELECT game, rating, comment, at FROM ratings WHERE comment != '' ORDER BY at DESC LIMIT 500");
      const comments = rows.toArray() as unknown as FeedbackComment[];
      return Response.json({ games, comments }, { headers: { "cache-control": "no-store" } });
    }
    return new Response("Not found", { status: 404 });
  }

  /** ゲームごとの数（遊ばれたか、評価があるゲームだけ） */
  private summary(): GameStats[] {
    const map = new Map<string, GameStats>();
    const get = (game: string) => {
      let g = map.get(game);
      if (!g) map.set(game, (g = { game, plays: 0, finished: 0, good: 0, ok: 0, bad: 0 }));
      return g;
    };
    for (const r of this.sql.exec<{ game: string; plays: number; finished: number }>(
      "SELECT game, COUNT(*) AS plays, SUM(finished) AS finished FROM plays GROUP BY game",
    )) {
      const g = get(r.game);
      g.plays = r.plays;
      g.finished = r.finished;
    }
    for (const r of this.sql.exec<{ game: string; rating: Rating; n: number }>(
      "SELECT game, rating, COUNT(*) AS n FROM ratings GROUP BY game, rating",
    )) {
      const g = get(r.game);
      if (r.rating === "good" || r.rating === "ok" || r.rating === "bad") g[r.rating] = r.n;
    }
    return [...map.values()];
  }
}

const ok = () => new Response(null, { status: 204 });
const bad = () => Response.json({ error: "bad request" }, { status: 400 });

/** 数と評価の Durable Object（全体で1つ） */
export const statsStub = (ns: DurableObjectNamespace) => ns.get(ns.idFromName("stats"));
