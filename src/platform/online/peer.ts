/**
 * 部屋の画面（OnlinePlay.tsx）が、部屋のサーバー（ゲームの判定役。src/worker/hub.ts）から受け取ったメッセージの扱い。
 * サーバーの持っているものが正なので、届いたものに合わせる（決まりの細かいところは sync.ts）
 */
import type { MutableRefObject } from "react";
import type { MemberId } from "../../shared/room-protocol";
import { findGame } from "../registry";
import { replay, tryAppend, type LogEntry, type Session } from "../session";
import { sound } from "../sound";
import type { AnyGameModule } from "../types";
import type { OnlineLink } from "./link";
import {
  classifyEntry,
  cleanLive,
  cleanSeats,
  cleanMembers,
  cleanName,
  cleanStamp,
  displayName,
  isColor,
  normalizeMatch,
  type Lobby,
  type Match,
  type ReadyState,
  type ServerMessage,
  type Votes,
} from "./sync";

/** 受け取った（保存してあった）ゲームが、この端末で再現できるなら、そのゲーム */
export function validMatch(m: unknown): Match | null {
  const match = normalizeMatch(m);
  if (!match) return null;
  const g = findGame(match.session.gameId);
  if (!g || !Array.isArray(match.session.log) || replay(g, match.session).error) return null;
  return match;
}

/** 履歴に1つ足したあとの音（勝負がついた／手を指した。音を出さない操作もある） */
export function entrySound(game: AnyGameModule, session: Session, entry: LogEntry) {
  if (replay(game, session).result) sound.end();
  else if (!game.quietAction?.(entry.kind === "action" ? entry.action : null)) sound.move();
}

/** メッセージの扱いに使う、部屋の画面の状態と操作 */
export interface ServerHandlerDeps {
  linkRef: MutableRefObject<OnlineLink | null>;
  matchRef: MutableRefObject<Match | null>;
  meRef: MutableRefObject<MemberId | null>;
  namesRef: MutableRefObject<string[]>;
  liveListeners: MutableRefObject<Set<(seat: number, data: unknown) => void>>;
  setRoster: (members: MemberId[]) => void;
  setProfiles: (names: string[], colors: number[]) => void;
  addGone: (member: MemberId) => void;
  setLobby: (l: Lobby) => void;
  setMatch: (m: Match | null) => void;
  setReady: (r: ReadyState) => void;
  setVotes: (v: Votes) => void;
  toast: (text: string, info?: boolean) => void;
  addStamp: (by: MemberId, stamp: number) => void;
  addVote: (seed: number, by: MemberId) => void;
}

/** 部屋のサーバーから届いたメッセージを扱う関数を作る */
export function createServerHandler(deps: ServerHandlerDeps) {
  const { linkRef, matchRef, meRef, namesRef, liveListeners } = deps;
  const profiles = (names: unknown, colors: unknown) => {
    if (!Array.isArray(names) || !Array.isArray(colors)) return;
    deps.setProfiles(
      names.map(cleanName),
      colors.map((c) => (isColor(c) ? c : -1)),
    );
  };
  return (msg: ServerMessage) => {
    const link = linkRef.current;
    if (!link || !msg || typeof msg !== "object") return;
    const cur = matchRef.current;
    switch (msg.t) {
      case "state": {
        // 部屋に入った（入り直した）：サーバーの部屋の状態に全部合わせる
        deps.setRoster(cleanMembers(msg.roster));
        profiles(msg.names, msg.colors);
        if (findGame(msg.lobby?.gameId)) deps.setLobby(msg.lobby);
        deps.setReady({ key: String(msg.ready?.key ?? ""), members: cleanMembers(msg.ready?.members) });
        deps.setVotes({ seed: typeof msg.votes?.seed === "number" ? msg.votes.seed : -1, members: cleanMembers(msg.votes?.members) });
        deps.setMatch(msg.match ? validMatch(msg.match) : null);
        break;
      }
      case "roster":
        deps.setRoster(cleanMembers(msg.members));
        profiles(msg.names, msg.colors);
        break;
      case "gone":
        if (typeof msg.member === "number") deps.addGone(msg.member);
        break;
      case "lobby":
        if (findGame(msg.lobby?.gameId)) deps.setLobby(msg.lobby);
        break;
      case "ready":
        if (typeof msg.key === "string") deps.setReady({ key: msg.key, members: cleanMembers(msg.members) });
        break;
      case "start": {
        const m = validMatch(msg.match);
        if (!m) return;
        // 画面がゲーム中に切り替わるので、お知らせは出さない。ゲームの途中のやり直しだけは、誰がやり直したかを伝える
        if (typeof msg.restartOf === "number" && typeof msg.by === "number" && msg.by !== meRef.current) {
          deps.toast(`${displayName(namesRef.current, msg.by)}がゲームをやり直しました`, true);
        }
        deps.setMatch(m);
        break;
      }
      case "sync": {
        const m = validMatch(msg.match);
        if (m) deps.setMatch(m);
        break;
      }
      case "setup":
        // 誰かが「ゲーム選択に戻る」を押した。画面がゲーム選択に切り替わるので、お知らせは出さない
        deps.setMatch(null);
        break;
      case "stamp": {
        const st = cleanStamp(msg.stamp);
        if (st !== null && typeof msg.by === "number") deps.addStamp(msg.by, st);
        break;
      }
      case "again":
        if (typeof msg.seed === "number" && typeof msg.by === "number") deps.addVote(msg.seed, msg.by);
        break;
      case "live": {
        // ゲーム中の様子：今のゲームのものだけを、その人の席で配る
        const data = cleanLive(msg.data);
        if (!cur || msg.seed !== cur.session.seed || typeof msg.by !== "number" || data === undefined) return;
        const seat = cur.seats[msg.by];
        if (typeof seat !== "number" || seat < 0) return;
        for (const fn of liveListeners.current) fn(seat, data);
        break;
      }
      case "entry": {
        if (!cur || msg.seed !== cur.session.seed) {
          // 手元のゲームが違う：サーバーのゲームを送ってもらう
          link.send({ t: "need-sync" });
          return;
        }
        const g = findGame(cur.session.gameId)!;
        const kind = classifyEntry(cur.session.log, msg.index, msg.entry);
        if (kind === "duplicate") return;
        const r = kind === "append" ? tryAppend(g, cur.session, msg.entry) : null;
        if (!r || !r.ok) {
          // 食い違い（同時に送った手の順番など）：サーバーのゲームを送ってもらう
          link.send({ t: "need-sync" });
          return;
        }
        deps.setMatch({ ...cur, session: r.session });
        entrySound(g, r.session, msg.entry);
        break;
      }
      case "held": {
        // みんなが同時にこっそり選ぶゲーム：選んだ席が変わった（何を選んだかは、みんなが選ぶまで届かない）
        if (!cur || msg.seed !== cur.session.seed) return;
        const seats = cleanSeats(msg.seats);
        const { held: _old, ...rest } = cur;
        deps.setMatch(seats.length ? { ...rest, held: seats } : rest);
        break;
      }
      case "entries": {
        // 預かっていた操作がそろった：index から後ろ（手元にある自分の選んだ操作）を、届いたもので置きかえる
        if (!cur || msg.seed !== cur.session.seed || !Array.isArray(msg.entries) || typeof msg.index !== "number") {
          link.send({ t: "need-sync" });
          return;
        }
        const g = findGame(cur.session.gameId)!;
        if (msg.index < 0 || msg.index > cur.session.log.length) {
          link.send({ t: "need-sync" });
          return;
        }
        let session: Session = { ...cur.session, log: cur.session.log.slice(0, msg.index) };
        for (const entry of msg.entries) {
          const r = tryAppend(g, session, entry);
          if (!r.ok) {
            link.send({ t: "need-sync" });
            return;
          }
          session = r.session;
        }
        const { held: _old, ...rest } = cur;
        deps.setMatch({ ...rest, session });
        const last = msg.entries[msg.entries.length - 1];
        if (last) entrySound(g, session, last);
        break;
      }
    }
  };
}
