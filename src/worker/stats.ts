/**
 * いいね（Durable Object。全体で1つだけ。SQLite に保存する）。
 * 部屋のサーバーと同じく、ゲームの中身は知らない（ゲームの id を文字として持つだけ）。
 *
 * - POST /like    ゲームの画面のいいね（ゲームごとに1つ。数えずに、後から来たもので置きかえる）
 * - GET  /summary ゲームごとのいいね
 *
 * 遊ばれた回数を数えるのはやめた（前に数えていた分は消す）。
 */
import { validLike, type GameStats } from "../shared/stats";

export class Stats {
  private sql: SqlStorage;

  constructor(
    ctx: DurableObjectState,
    _env: unknown,
  ) {
    this.sql = ctx.storage.sql;
    // 前にあった遊ばれた回数と評価（たのしかった？・高評価／低評価）はやめた。高評価だったゲームはいいねにして引きつぐ
    this.sql.exec(`DROP TABLE IF EXISTS plays`);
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
    if (request.method === "POST" && path === "/like") {
      const l = validLike(await request.json().catch(() => null));
      if (!l) return bad();
      if (l.liked) this.sql.exec("INSERT OR REPLACE INTO likes (game, at) VALUES (?, ?)", l.game, Date.now());
      else this.sql.exec("DELETE FROM likes WHERE game = ?", l.game);
      return ok();
    }
    if (request.method === "GET" && path === "/summary") {
      const games: GameStats[] = [];
      for (const r of this.sql.exec<{ game: string }>("SELECT game FROM likes ORDER BY game")) {
        games.push({ game: r.game, liked: true });
      }
      return Response.json({ games });
    }
    return new Response("Not found", { status: 404 });
  }
}

const ok = () => new Response(null, { status: 204 });
const bad = () => Response.json({ error: "bad request" }, { status: 400 });

/** いいねの Durable Object（全体で1つ） */
export const statsStub = (ns: DurableObjectNamespace) => ns.get(ns.idFromName("stats"));
