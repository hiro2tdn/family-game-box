/** 部屋の画面（OnlinePlay.tsx）の CPU の番：中継役の端末が CPU の手を考え、少し間を置いてから指す */
import { useEffect, type MutableRefObject } from "react";
import { mixSeed } from "../random";
import { tryAppend, type LogEntry, type Replayed } from "../session";
import { cleanCpuLevel, type AnyGameModule } from "../types";
import { entrySound } from "./peer";
import { cpuSeatsOf, type Match, type PeerMessage } from "./sync";

/** CPU が手を指すまでの間（すぐ指すと、何が起きたか追いにくいため。考えている時間を含む） */
const CPU_DELAY_MS = 700;

/**
 * 中継役のときだけ、CPU の席の番になったら手を指して、みんなに送る。
 * みんなが同時に選ぶゲーム（getActors のあるゲーム）は、まだえらんでいない CPU の席を1つずつ受け持つ
 */
export function useCpuTurn(p: {
  isHub: boolean;
  match: Match | null;
  game: AnyGameModule | undefined;
  replayed: Replayed | null;
  matchRef: MutableRefObject<Match | null>;
  setMatch: (m: Match | null) => void;
  share: (msg: PeerMessage) => void;
}) {
  const { isHub, match, game, replayed, matchRef, setMatch, share } = p;
  useEffect(() => {
    if (!isHub || !match || !game?.cpuAction || !replayed || replayed.result) return;
    const cpus = cpuSeatsOf(match);
    const turn = game.getActors
      ? (game.getActors(replayed.state).find((s) => cpus.includes(s)) ?? -1)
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
        share({ t: "entry", index: cur.session.log.length, entry, seed: cur.session.seed });
        entrySound(game, r.session, entry);
      }, Math.max(0, (game.getActors ? CPU_DELAY_MS / 2 : CPU_DELAY_MS) - (Date.now() - begin)));
    }, 50);
    return () => window.clearTimeout(timer);
  }, [isHub, match, game, replayed, matchRef, setMatch, share]);
}
