/**
 * 部屋の画面（OnlinePlay.tsx）の CPU の番：部屋につながっている人のうち番号の一番小さい人の端末が CPU の手を考え、
 * 少し間を置いてから指す（サーバーで考えると計算の時間がかかるため）。部屋のサーバーは、ルールに合う手かだけを確かめる。
 * 受け持つ人が入れかわる間に2人が同じ手を送っても、CPU の手は同じ種から決まるので同じ手になり、2つ目は捨てられる
 */
import { useEffect, type MutableRefObject } from "react";
import { mixSeed } from "../random";
import { tryAppend, type LogEntry, type Replayed } from "../session";
import { cleanCpuLevel, type AnyGameModule } from "../types";
import { entrySound } from "./peer";
import { cpuSeatsOf, type ClientMessage, type Match } from "./sync";

/** CPU が手を指すまでの間（すぐ指すと、何が起きたか追いにくいため。考えている時間を含む） */
const CPU_DELAY_MS = 700;

/**
 * CPU を受け持つ端末（runner）のときだけ、CPU の席の番になったら手を指して、サーバーに送る。
 * みんなが同時に選ぶゲーム（getActors のあるゲーム）は、まだえらんでいない CPU の席を1つずつ受け持つ
 * （サーバーが預かっている席（match.held）は、もう選んでいる）
 */
export function useCpuTurn(p: {
  runner: boolean;
  match: Match | null;
  game: AnyGameModule | undefined;
  replayed: Replayed | null;
  matchRef: MutableRefObject<Match | null>;
  setMatch: (m: Match | null) => void;
  send: (msg: ClientMessage) => void;
}) {
  const { runner, match, game, replayed, matchRef, setMatch, send } = p;
  useEffect(() => {
    if (!runner || !match || !game?.cpuAction || !replayed || replayed.result) return;
    const cpus = cpuSeatsOf(match);
    const turn = game.getActors
      ? (game.getActors(replayed.state).find((s) => cpus.includes(s) && !match.held?.includes(s)) ?? -1)
      : game.getTurn(replayed.state);
    if (!cpus.includes(turn)) return;
    let timer = 0;
    // 人の手が画面に出てから考えはじめる。考えた時間も「間」に含める
    timer = window.setTimeout(() => {
      const begin = Date.now();
      const base = mixSeed(match.session.seed, match.session.log.length);
      const level = cleanCpuLevel(match.session.cpuLevel);
      const action = game.cpuAction!(replayed.state, turn, game.getActors ? mixSeed(base, turn) : base, level);
      timer = window.setTimeout(() => {
        const cur = matchRef.current;
        if (cur !== match) return;
        const entry: LogEntry = { kind: "action", player: turn, action };
        const r = tryAppend(game, cur.session, entry);
        if (!r.ok) return;
        setMatch({ ...cur, session: r.session });
        send({ t: "entry", index: cur.session.log.length, entry, seed: cur.session.seed });
        entrySound(game, r.session, entry);
      }, Math.max(0, (game.getActors ? CPU_DELAY_MS / 2 : CPU_DELAY_MS) - (Date.now() - begin)));
    }, 50);
    return () => window.clearTimeout(timer);
  }, [runner, match, game, replayed, matchRef, setMatch, send]);
}
