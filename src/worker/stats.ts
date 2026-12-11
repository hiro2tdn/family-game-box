/**
 * 遊ばれた回数（Durable Object。全体で1つだけ。SQLite に保存する）。
 * 部屋のサーバーと同じく、ゲームの中身は知らない（ゲームの id を文字として数えるだけ）。
 *
 * - POST /play    ゲームを始めた（同じ id は1回だけ数える）
 * - POST /finish  最後まで遊んだ
 * - POST /like    ゲームの画面のいいね（ゲームごとに1つ。数えずに、後から来たもので置きかえる）
 * - GET  /summary ゲームごとの数（トップの「人気のゲーム」。一人で遊んだゲームは入れない）
 */
import { byPopularity, MIN_HUMANS, validFinish, validPlay, validLike, type GameStats } from "../shared/stats";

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
    // 前にあった評価（たのしかった？・高評価／低評価）はやめた。高評価だったゲームはいいねにして引きつぐ
    this.sql.exec(`DROP TABLE IF EXISTS ratings`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS likes (game TEXT PRIMARY KEY, at INTEGER NOT NULL)`);
    const old = this.sql.exec<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'game_ratings'",
    ).one().n;
    if (old > 0) {
      this.sql.exec("INSERT OR IGNORE INTO likes (game, at) SELECT game, at FROM game_ratings WHERE rating > 0");
      this.sql.exec("DROP TABLE game_ratings");
    }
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
      if (path === "/like") {
        const l = validLike(body);
        if (!l) return bad();
        if (l.liked) this.sql.exec("INSERT OR REPLACE INTO likes (game, at) VALUES (?, ?)", l.game, Date.now());
        else this.sql.exec("DELETE FROM likes WHERE game = ?", l.game);
        return ok();
      }
    }
    if (request.method === "GET" && path === "/summary") {
      const games = new Map<string, GameStats>();
      const entry = (game: string) => {
        let g = games.get(game);
        if (!g) games.set(game, (g = { game, plays: 0, finished: 0, liked: false }));
        return g;
      };
      for (const r of this.sql.exec<{ game: string; plays: number; finished: number }>(
        "SELECT game, COUNT(*) AS plays, SUM(finished) AS finished FROM plays WHERE humans >= ? GROUP BY game",
        MIN_HUMANS,
      )) {
        Object.assign(entry(r.game), { plays: r.plays, finished: r.finished });
      }
      for (const r of this.sql.exec<{ game: string }>("SELECT game FROM likes")) {
        entry(r.game).liked = true;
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
