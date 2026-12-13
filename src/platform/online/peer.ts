/**
 * 部屋の画面（OnlinePlay.tsx）が受け取ったメッセージの扱い。中継役なら確かめてからほかの人へ中継し、
 * そうでなければ中継役からのメッセージだけを受け取る（決まりの細かいところは sync.ts）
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
  cleanMembers,
  cleanName,
  cleanStamp,
  displayName,
  hostHelloReply,
  isColor,
  lobbyKey,
  normalizeMatch,
  shouldSendSync,
  type Lobby,
  type Match,
  type PeerMessage,
} from "./sync";

/** 受け取った（保存してあった）ゲームが、この端末で再現できるなら、そのゲーム */
export function validMatch(m: unknown): Match | null {
  const match = normalizeMatch(m);
  if (!match) return null;
  const g = findGame(match.session.gameId);
  if (!g || !Array.isArray(match.session.log) || replay(g, match.session).error) return null;
  return match;
}

/** どこまで進んだゲームか（つながったときに、どちらのゲームが新しいかを比べる） */
export const progressOf = (m: Match | null) => (m ? { len: m.session.log.length, seed: m.session.seed } : null);

/** 履歴に1つ足したあとの音（勝負がついた／手を指した。音を出さない操作もある） */
export function entrySound(game: AnyGameModule, session: Session, entry: LogEntry) {
  if (replay(game, session).result) sound.end();
  else if (!game.quietAction?.(entry.kind === "action" ? entry.action : null)) sound.move();
}

export type ReadyState = { key: string; members: MemberId[] };

/** メッセージの扱いに使う、部屋の画面の状態と操作 */
export interface PeerHandlerDeps {
  linkRef: MutableRefObject<OnlineLink | null>;
  matchRef: MutableRefObject<Match | null>;
  lobbyRef: MutableRefObject<Lobby>;
  readyRef: MutableRefObject<ReadyState>;
  hubRef: MutableRefObject<MemberId | null>;
  meRef: MutableRefObject<MemberId | null>;
  namesRef: MutableRefObject<string[]>;
  colorsRef: MutableRefObject<number[]>;
  leftSeedsRef: MutableRefObject<number[]>;
  liveListeners: MutableRefObject<Set<(seat: number, data: unknown) => void>>;
  amHub: () => boolean;
  setHubRoster: (members: MemberId[]) => void;
  setMemberNames: (names: string[]) => void;
  setMemberColors: (colors: number[]) => void;
  adoptMyColor: (c: number | undefined) => void;
  setProfileOf: (member: MemberId, name: string, want: number | null) => void;
  setLobby: (l: Lobby) => void;
  setMatch: (m: Match | null) => void;
  setReady: (r: ReadyState) => void;
  share: (msg: PeerMessage, except?: MemberId) => void;
  toast: (text: string, info?: boolean) => void;
  addStamp: (by: MemberId, stamp: number) => void;
  addVote: (seed: number, by: MemberId) => void;
}

/** 届いたメッセージ（from から）を扱う関数を作る */
export function createPeerHandler(deps: PeerHandlerDeps) {
  const {
    linkRef,
    matchRef,
    lobbyRef,
    readyRef,
    hubRef,
    meRef,
    namesRef,
    colorsRef,
    leftSeedsRef,
    liveListeners,
    amHub,
    setHubRoster,
    setMemberNames,
    setMemberColors,
    adoptMyColor,
    setProfileOf,
    setLobby,
    setMatch,
    setReady,
    share,
    toast,
    addStamp,
    addVote,
  } = deps;
  return (msg: PeerMessage, from: MemberId) => {
    const link = linkRef.current;
    if (!link) return;
    const host = amHub();
    // 中継役でなければ、中継役からのメッセージだけを受け取る
    if (!host && from !== hubRef.current) return;
    const cur = matchRef.current;
    switch (msg.t) {
      case "hello": {
        if (!host) {
          if (shouldSendSync(progressOf(cur), msg.progress, false)) link.send({ t: "sync", match: cur! }, from);
          break;
        }
        const reply = hostHelloReply(progressOf(cur), msg.progress, leftSeedsRef.current);
        if (reply === "sync") link.send({ t: "sync", match: cur! }, from);
        else if (reply === "setup") link.send({ t: "setup" }, from);
        else if (reply === "lobby") {
          link.send({ t: "lobby", lobby: lobbyRef.current }, from);
          // 「準備OK」を押している人がいれば、それも伝える
          const r = readyRef.current;
          if (r.members.length > 0 && r.key === lobbyKey(lobbyRef.current)) link.send({ t: "ready", key: r.key, members: r.members }, from);
        }
        break;
      }
      case "roster":
        if (!host && Array.isArray(msg.members)) setHubRoster([...msg.members].sort((a, b) => a - b));
        if (!host && Array.isArray(msg.names)) {
          namesRef.current = msg.names.map(cleanName);
          setMemberNames(namesRef.current);
        }
        if (!host && Array.isArray(msg.colors)) {
          colorsRef.current = msg.colors.map((c) => (isColor(c) ? c : -1));
          setMemberColors(colorsRef.current);
          adoptMyColor(colorsRef.current[meRef.current!]);
        }
        break;
      case "name":
        if (host) setProfileOf(from, cleanName(msg.name), isColor(msg.color) ? msg.color : -1);
        break;
      case "lobby":
        if (findGame(msg.lobby?.gameId)) {
          setLobby(msg.lobby);
          if (host) share(msg, from);
        }
        break;
      case "start": {
        const m = validMatch(msg.match);
        if (!m) return;
        const restart = typeof msg.restartOf === "number" && msg.restartOf === cur?.session.seed;
        if (
          host &&
          cur &&
          !restart &&
          !replay(findGame(cur.session.gameId)!, cur.session).result &&
          cur.session.seed !== m.session.seed
        ) {
          // 中継役がすでに別のゲームを始めていたら、中継役のゲームにそろえる
          link.send({ t: "sync", match: cur }, from);
          return;
        }
        // 画面がゲーム中に切り替わるので、お知らせは出さない。ゲームの途中のやり直しだけは、誰がやり直したかを伝える
        const by = host ? from : msg.by;
        if (restart && typeof by === "number") toast(`${displayName(namesRef.current, by)}がゲームをやり直しました`, true);
        setMatch(m);
        if (host) share(restart ? { t: "start", match: m, restartOf: msg.restartOf, by } : { t: "start", match: m }, from);
        break;
      }
      case "setup": {
        // 誰かが「ゲーム選択に戻る」を押した。画面がゲーム選択に切り替わるので、お知らせは出さない
        setMatch(null);
        if (host) share(msg, from);
        break;
      }
      case "sync": {
        const m = validMatch(msg.match);
        if (!m) return;
        if (host && leftSeedsRef.current.includes(m.session.seed) && cur?.session.seed !== m.session.seed) {
          // 中継役がもう抜けたゲーム（切れている間に、みんなでゲーム選択に戻った）：引き戻さず、今の画面にそろえてもらう
          link.send(cur ? { t: "sync", match: cur } : { t: "setup" }, from);
          return;
        }
        setMatch(m);
        if (host) share({ t: "sync", match: m }, from);
        break;
      }
      case "need-sync":
        if (cur) link.send({ t: "sync", match: cur }, from);
        break;
      case "stamp": {
        const st = cleanStamp(msg.stamp);
        // 中継役は送ってきた人を、ほかの人は中継役が書いた人を使う
        const by = host ? from : msg.by;
        if (st === null || typeof by !== "number") return;
        addStamp(by, st);
        if (host) share({ t: "stamp", by, stamp: st }, from);
        break;
      }
      case "live": {
        // ゲーム中の様子：今のゲームのものだけを、その人の席で配る（中継役はほかの人へも配る）
        const by = host ? from : msg.by;
        const data = cleanLive(msg.data);
        if (!cur || msg.seed !== cur.session.seed || typeof by !== "number" || data === undefined) return;
        const seat = cur.seats[by];
        if (typeof seat !== "number" || seat < 0) return;
        for (const fn of liveListeners.current) fn(seat, data);
        if (host) share({ t: "live", by, seed: msg.seed, data }, from);
        break;
      }
      case "ready": {
        if (typeof msg.key !== "string") return;
        if (!host) {
          setReady({ key: msg.key, members: cleanMembers(msg.members) });
          break;
        }
        // 中継役：今のゲーム選択に対する「準備OK」だけを数え、押した人の一覧をみんな（押した人も）に知らせる
        if (cur || msg.key !== lobbyKey(lobbyRef.current)) return;
        const prev = readyRef.current;
        const members = cleanMembers([...(prev.key === msg.key ? prev.members : []), from]);
        setReady({ key: msg.key, members });
        share({ t: "ready", key: msg.key, members });
        break;
      }
      case "again": {
        const by = host ? from : msg.by;
        if (typeof msg.seed !== "number" || typeof by !== "number") return;
        addVote(msg.seed, by);
        if (host) share({ t: "again", by, seed: msg.seed }, from);
        break;
      }
      case "entry": {
        if (!cur) {
          link.send(host ? { t: "setup" } : { t: "need-sync" }, from);
          return;
        }
        if (typeof msg.seed === "number" && msg.seed !== cur.session.seed) {
          // 別のゲームの操作（切れている間にゲームが変わった）：中継役は今のゲームを送り、ほかの人は送ってもらう
          link.send(host ? { t: "sync", match: cur } : { t: "need-sync" }, from);
          return;
        }
        const g = findGame(cur.session.gameId)!;
        const kind = classifyEntry(cur.session.log, msg.index, msg.entry);
        if (kind === "duplicate") return;
        if (kind === "conflict" && !host) {
          // 中継役と順番が食い違った：中継役のゲームを送ってもらう
          link.send({ t: "need-sync" }, from);
          return;
        }
        const r = kind === "gap" ? null : tryAppend(g, cur.session, msg.entry);
        if (!r || !r.ok) {
          // 食い違い：中継役は正しいゲームを送り返し、ほかの人は送り直しを求める
          link.send(host ? { t: "sync", match: cur } : { t: "need-sync" }, from);
          return;
        }
        const next = { ...cur, session: r.session };
        setMatch(next);
        if (host) {
          // 同時に送られた手（conflict）は後ろに足し、送った人には順番を直したゲーム全体を送り返す
          share({ t: "entry", index: cur.session.log.length, entry: msg.entry, seed: cur.session.seed }, from);
          if (kind === "conflict") link.send({ t: "sync", match: next }, from);
        }
        entrySound(g, r.session, msg.entry);
        break;
      }
    }
  };
}
