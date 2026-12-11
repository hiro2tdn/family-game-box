/**
 * 遊ばれた回数を、サーバー（/api/stats）に知らせる・読む（ブラウザ側）。
 * 知らせられなくても遊ぶのには困らないので、失敗は無視する。
 */
import { useEffect, useState } from "react";
import type { FinishReport, GameStats, LikeReport, PlayReport } from "../shared/stats";

function post(path: string, body: unknown): Promise<boolean> {
  return fetch(`/api/stats/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  })
    .then((r) => r.ok)
    .catch(() => false);
}

export const reportPlay = (p: PlayReport) => void post("play", p);
export const reportFinish = (f: FinishReport) => void post("finish", f);
export const reportLike = (l: LikeReport) => void post("like", l);

/** ゲームごとの数（id → 数）。読めなかったら空 */
export function useGameStats(): Map<string, GameStats> | null {
  const [stats, setStats] = useState<Map<string, GameStats> | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/stats")
      .then((r) => r.json() as Promise<{ games?: GameStats[] }>)
      .then((b) => alive && setStats(new Map((b.games ?? []).map((g) => [g.game, g]))))
      .catch(() => alive && setStats(new Map()));
    return () => {
      alive = false;
    };
  }, []);
  return stats;
}
