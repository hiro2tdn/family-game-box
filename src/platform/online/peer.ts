/**
 * 部屋の画面（OnlinePlay.tsx）が、部屋のサーバー（ゲームの判定役。src/worker/hub.ts）から受け取ったメッセージの扱い。
 * サーバーの持っているものが正なので、届いたものに合わせる（決まりの細かいところは sync.ts）。
 * ゲームは、サーバーが作ったその人の見え方（MatchView）がそのまま届くので、スマホで作り直すことはしない。
 * CPU の操作は、前の操作が画面に出てから少し間を置いて出す（すぐ出すと、何が起きたか追いにくいため）
 */
import type { MutableRefObject } from "react";
import { cleanLooks, type Look } from "../../shared/avatar";
import type { MemberId } from "../../shared/room-protocol";
import { findGame } from "../registry";
import { sound } from "../sound";
import type { OnlineLink } from "./link";
import {
  cleanLive,
  cleanSeats,
  cleanMembers,
  cleanName,
  cleanStamp,
  cleanView,
  displayName,
  isColor,
  type Lobby,
  type MatchView,
  type ReadyState,
  type ServerMessage,
  type Votes,
} from "./sync";

/** CPU の操作を出すまでの間（前の操作が画面に出てから。みんなが同時に動くゲームは半分） */
export const CPU_DELAY_MS = 700;

/** 受け取った（保存してあった）ゲームが、この端末のゲームの一覧にあるなら、そのゲーム */
export function validMatch(m: unknown): MatchView | null {
  const match = cleanView(m);
  return match && findGame(match.gameId) ? match : null;
}

/** メッセージの扱いに使う、部屋の画面の状態と操作 */
export interface ServerHandlerDeps {
  linkRef: MutableRefObject<OnlineLink | null>;
  matchRef: MutableRefObject<MatchView | null>;
  meRef: MutableRefObject<MemberId | null>;
  namesRef: MutableRefObject<string[]>;
  liveListeners: MutableRefObject<Set<(seat: number, data: unknown) => void>>;
  setRoster: (members: MemberId[]) => void;
  setProfiles: (names: string[], colors: number[], looks: (Look | null)[]) => void;
  addGone: (member: MemberId) => void;
  setLobby: (l: Lobby) => void;
  setMatch: (m: MatchView | null) => void;
  setReady: (r: ReadyState) => void;
  setVotes: (v: Votes) => void;
  toast: (text: string, info?: boolean) => void;
  addStamp: (by: MemberId, stamp: number) => void;
  addVote: (id: number, by: MemberId) => void;
  /** つなぎ直して、サーバーの今のゲームに合わせた：届いていなかった操作を送り直す */
  resendActs: () => void;
}

/** 部屋のサーバーから届いたメッセージを扱う関数を作る（dispose で、出すのを待っている CPU の操作を捨てる） */
export function createServerHandler(deps: ServerHandlerDeps) {
  const { linkRef, matchRef, meRef, namesRef, liveListeners } = deps;
  const profiles = (names: unknown, colors: unknown, looks: unknown) => {
    if (!Array.isArray(names) || !Array.isArray(colors)) return;
    deps.setProfiles(
      names.map(cleanName),
      colors.map((c) => (isColor(c) ? c : -1)),
      cleanLooks(looks),
    );
  };

  // ---- ゲームが進んだことを、順に画面に出す（CPU の操作は間を置く） ----
  /** 出すのを待っているもの（届いた順）。wait は、前のものを出してから待つ時間 */
  const queue: { wait: number; run: () => void }[] = [];
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const pump = () => {
    timer = null;
    while (queue.length) {
      const left = shownAt + queue[0].wait - Date.now();
      if (left > 0) {
        timer = setTimeout(pump, left);
        return;
      }
      queue.shift()!.run();
      shownAt = Date.now();
    }
  };
  const later = (wait: number, run: () => void) => {
    queue.push({ wait, run });
    if (!timer) pump();
  };
  /** 待っているものを捨てる（ゲーム全体が届いたとき） */
  const drop = () => {
    queue.length = 0;
    if (timer) clearTimeout(timer);
    timer = null;
  };
  /** ゲーム全体を、すぐに画面に出す */
  const showNow = (m: MatchView | null) => {
    drop();
    deps.setMatch(m);
    shownAt = Date.now();
  };

  const onMessage = (msg: ServerMessage) => {
    const link = linkRef.current;
    if (!link || !msg || typeof msg !== "object") return;
    switch (msg.t) {
      case "state": {
        // 部屋に入った（入り直した）：サーバーの部屋の状態に全部合わせる
        deps.setRoster(cleanMembers(msg.roster));
        profiles(msg.names, msg.colors, msg.looks);
        if (findGame(msg.lobby?.gameId)) deps.setLobby(msg.lobby);
        deps.setReady({ key: String(msg.ready?.key ?? ""), members: cleanMembers(msg.ready?.members) });
        deps.setVotes({ id: typeof msg.votes?.id === "number" ? msg.votes.id : -1, members: cleanMembers(msg.votes?.members) });
        showNow(msg.match ? validMatch(msg.match) : null);
        deps.resendActs();
        break;
      }
      case "roster":
        deps.setRoster(cleanMembers(msg.members));
        profiles(msg.names, msg.colors, msg.looks);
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
        showNow(m);
        break;
      }
      case "sync": {
        const m = validMatch(msg.match);
        if (m) showNow(m);
        break;
      }
      case "step": {
        const m = validMatch(msg.match);
        if (!m) return;
        const g = findGame(m.gameId)!;
        const wait = msg.cpu && !g.realtime ? (g.getActors ? CPU_DELAY_MS / 2 : CPU_DELAY_MS) : 0;
        later(wait, () => {
          const cur = matchRef.current;
          if (!cur || cur.id !== m.id) {
            // 手元のゲームが違う：サーバーのゲームを送ってもらう
            linkRef.current?.send({ t: "need-sync" });
            return;
          }
          deps.setMatch(m);
          if (m.result) {
            if (!cur.result) sound.end();
          } else if (!msg.quiet) sound.move();
        });
        break;
      }
      case "held": {
        // みんなが同時にこっそり選ぶゲーム：選んだ席が変わった（何を選んだかは、みんなが選ぶまで届かない）
        const id = msg.id;
        const seats = cleanSeats(msg.seats);
        later(0, () => {
          const cur = matchRef.current;
          if (!cur || cur.id !== id) return;
          const { held: _old, ...rest } = cur;
          deps.setMatch(seats.length ? { ...rest, held: seats } : rest);
        });
        break;
      }
      case "reject": {
        // 送った操作がルールに合わなかった
        const cur = matchRef.current;
        if (!cur || cur.id !== msg.id || typeof msg.reason !== "string") return;
        deps.toast(msg.reason);
        sound.error();
        break;
      }
      case "setup":
        // 誰かが「準備に戻る」を押した。画面がゲームの準備に切り替わるので、お知らせは出さない
        showNow(null);
        break;
      case "stamp": {
        const st = cleanStamp(msg.stamp);
        if (st !== null && typeof msg.by === "number") deps.addStamp(msg.by, st);
        break;
      }
      case "again":
        if (typeof msg.id === "number" && typeof msg.by === "number") deps.addVote(msg.id, msg.by);
        break;
      case "live": {
        // ゲーム中の様子：今のゲームのものだけを、その人の席で配る
        const cur = matchRef.current;
        const data = cleanLive(msg.data);
        if (!cur || msg.id !== cur.id || typeof msg.by !== "number" || data === undefined) return;
        const seat = cur.seats[msg.by];
        if (typeof seat !== "number" || seat < 0) return;
        for (const fn of liveListeners.current) fn(seat, data);
        break;
      }
    }
  };
  return { onMessage, dispose: drop };
}
