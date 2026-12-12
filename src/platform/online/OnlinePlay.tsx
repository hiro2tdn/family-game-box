/**
 * 部屋に入ってからの画面（ゲーム選択 ⇄ ゲーム中）。トップとの行き来は App.tsx。画面は一度に1つずつしか移らない（ゲーム中からトップへは直接行かない）。
 * 盤そのものはゲームモジュールの Board を使い、ここは通信と同期だけを受け持つ。
 *
 * 部屋には4人まで入れる。部屋の人はみんな同じ画面で、同じことができる（部屋を作った人も、あとから入った人も同じ）。
 * 通信は中継役（hub。部屋のサーバーが決める）を真ん中にした星形で、中継役の手元を正とする。
 * ほかの人からのメッセージは中継役が確かめてから、残りの人へ中継する。中継役は画面には出さない。
 *
 * 部屋にいる人が席の数より少ないゲーム（一人で遊ぶときなど）は、空いた席を CPU が受け持つ。
 * CPU の手は中継役の端末が決めて、人の手と同じく履歴に足して送る。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ResultSlotContext } from "../ui/resultSlot";
import { LiveContext, type LiveChannel } from "../live";
import { SeatNamesContext } from "../ui/seatNames";
import { STAMP_ICONS } from "../ui/stamps";
import type { MemberId } from "../../shared/room-protocol";
import { useBrowserBack } from "../back";
import { loadColor, loadName, storeColor, storeName } from "../name";
import { categoriesInUse, categoryOf, findGame, GAMES, gamesOf } from "../registry";
import { mixSeed } from "../random";
import { makeSession, playerCount, replay, tryAppend, type LogEntry } from "../session";
import { sound } from "../sound";
import { cleanCpuLevel, CPU_LEVEL_NAMES, CPU_LEVELS, type AnyGameModule, type CpuLevel, type GameCategory } from "../types";
import { ChoiceGroup } from "../ui/ChoiceGroup";
import { GameGuide } from "../ui/GameGuide";
import { OnlineLink, type LinkPhase } from "./link";
import { reportLike, useGameStats } from "../stats";
import { LikeMark } from "../ui/Like";
import {
  assignSeats,
  classifyEntry,
  cleanName,
  DEFAULT_NAMES,
  displayName,
  NAME_MAX,
  cpuChoices,
  cpuSeatsOf,
  fitsPlayers,
  playersNote,
  playersRange,
  normalizeMatch,
  playersOf,
  RECONNECT_LIMIT_MS,
  seatCountFor,
  seatLabels,
  seatNames,
  seatOfMember,
  shouldSendSync,
  hostHelloReply,
  type HostSeatChoice,
  type Lobby,
  type Match,
  type PeerMessage,
  againReady,
  cleanMembers,
  cleanStamp,
  lobbyKey,
  readyAll,
  COLOR_NAMES,
  isColor,
  resolveColor,
  seatColorsFor,
  STAMPS,
  stampsFor,
  cleanLive,
} from "./sync";

/** 盤の動きが終わってから結果を出すまでの間（ミリ秒） */
const RESULT_DELAY_MS = 700;

export interface OnlineSave {
  code: string;
  token: string | null;
  /** ゲーム中なら、そのゲーム（ゲーム選択をしている間は null） */
  match: Match | null;
}

interface Props {
  code: string;
  token: string | null;
  /** 保存してあったゲーム（確かめる前のまま。この端末で再現できるときだけ続きから遊ぶ） */
  initialMatch: unknown;
  /** 保存（リロード後に再開するため） */
  onSave: (save: OnlineSave) => void;
  /** トップへ戻る */
  onExit: () => void;
  labelsOf: (game: AnyGameModule) => string[];
}

const defaultLobby = (): Lobby => ({ gameId: GAMES[0].id, options: GAMES[0].defaultOptions, hostSeat: "random" });

/** 受け取った（保存してあった）ゲームが、この端末で再現できるなら、そのゲーム */
export function validMatch(m: unknown): Match | null {
  const match = normalizeMatch(m);
  if (!match) return null;
  const g = findGame(match.session.gameId);
  if (!g || !Array.isArray(match.session.log) || replay(g, match.session).error) return null;
  return match;
}

/** CPU が手を指すまでの間（すぐ指すと、何が起きたか追いにくいため。考えている時間を含む） */
const CPU_DELAY_MS = 700;

/** 選ばれている種類のタブが、横にスクロールしても見えるようにする */
const scrollTabIntoView = (el: HTMLButtonElement | null) => el?.scrollIntoView({ block: "nearest", inline: "nearest" });

const sameMembers = (a: MemberId[], b: MemberId[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function OnlinePlay(props: Props) {
  const [phase, setPhase] = useState<LinkPhase>("connecting");
  const [error, setError] = useState<string | null>(null);
  /** 中継役の番号（部屋に入るまでは null） */
  const [hub, setHub] = useState<MemberId | null>(null);
  const [me, setMe] = useState<MemberId>(0);
  /** 中継役：直接つながっている人。ほかの人：中継役とつながっていれば [中継役] */
  const [links, setLinks] = useState<MemberId[]>([]);
  /** 中継役から受け取った、部屋にいる人の一覧（自分が中継役でないとき） */
  const [hubRoster, setHubRoster] = useState<MemberId[]>([]);
  /** 「部屋を出る」で部屋を出た人 */
  const [gone, setGone] = useState<MemberId[]>([]);
  const [initialMatch] = useState(() => validMatch(props.initialMatch));
  const [match, setMatchState] = useState<Match | null>(initialMatch);
  const [lobby, setLobbyState] = useState<Lobby>(() =>
    initialMatch
      ? { gameId: initialMatch.session.gameId, options: initialMatch.session.options, hostSeat: "random", cpuLevel: initialMatch.session.cpuLevel }
      : defaultLobby(),
  );
  /** いいね（docs/spec/screens.md の 2.8） */
  const stats = useGameStats();
  /** この部屋で変えたいいね（ゲーム → いいね）。部屋に入ったときに読んだいいねより優先する */
  const [likeChanges, setLikeChanges] = useState<ReadonlyMap<string, boolean>>(new Map());
  const setGameLiked = useCallback((game: string, value: boolean) => {
    setLikeChanges((m) => new Map(m).set(game, value));
  }, []);
  /** ゲームのいいね（ゲームごとに1つ。家族みんなで1つ） */
  const likedOf = (game: string): boolean => likeChanges.get(game) ?? stats?.get(game)?.liked ?? false;
  // ゲーム選択で見ている種類（自分の画面だけ）。だれかが別の種類のゲームを選んだら、その種類に合わせる
  const [category, setCategory] = useState<GameCategory>(() => categoryOf(findGame(lobby.gameId) ?? GAMES[0]));
  useEffect(() => {
    const g = findGame(lobby.gameId);
    if (g) setCategory(categoryOf(g));
  }, [lobby.gameId]);
  /** ゲーム選択で見ている画面（自分の画面だけ）：ゲームの一覧／選んだゲームの説明と設定 */
  const [pickView, setPickView] = useState<"list" | "detail">("list");
  /** 短いお知らせ。info は普通のお知らせ（紺色）、そうでなければできない操作のエラー（赤） */
  const [message, setMessage] = useState<{ text: string; info?: boolean } | null>(null);
  /** 下のメニューで確かめている操作（部屋を出る／ゲームの途中でゲーム選択に戻る） */
  const [confirm, setConfirm] = useState<"exit" | "quit" | "restart" | null>(null);
  /** ゲーム中に「遊び方」を開いているゲーム（シード）。別のゲームになったら閉じる */
  const [guideSeed, setGuideSeed] = useState<number | null>(null);
  const [lostAt, setLostAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [everConnected, setEverConnected] = useState(false);
  /** 自分の名前（ゲーム選択で入れる。入力中のまま。送るときに整える） */
  const [myName, setMyName] = useState(loadName);
  /** 自分のほしい色（ゲーム選択で選ぶ。ほかの人が使っていたら、中継役が空いている色にする） */
  const [myColorWant, setMyColorWant] = useState(loadColor);
  /** 部屋にいる人の名前（names[人の番号]）。中継役が集めて、みんなに知らせる */
  const [memberNames, setMemberNames] = useState<string[]>([]);
  /** 部屋にいる人の色（colors[人の番号]。決まっていない人は -1）。中継役が決めて、みんなに知らせる */
  const [memberColors, setMemberColors] = useState<number[]>([]);
  /** スマホやブラウザの「戻る」で行うこと。下のメニューの「‹」の戻るボタンと同じ（画面ごとに下で決める） */
  const backRef = useRef<() => void>(() => {});
  useBrowserBack(`${location.pathname}?room=${props.code}`, () => backRef.current());

  /** スタンプ（ゲームの前・あと。新しいものが後ろ。ゲームが変わったら消す） */
  const [stamps, setStamps] = useState<{ by: MemberId; stamp: number; key: number }[]>([]);
  /** 「もう一度」を押した人（seed のゲームのあと） */
  const [votes, setVotes] = useState<{ seed: number; members: MemberId[] }>({ seed: -1, members: [] });
  const addStamp = useCallback((by: MemberId, stamp: number) => {
    setStamps((list) => [...list.slice(-11), { by, stamp, key: Date.now() + Math.random() }]);
    sound.move();
  }, []);
  /** ゲームのページで「準備OK」を押した人（key のゲーム選択に対して。選び直されたら、だれも押していないことになる） */
  const [ready, setReadyState] = useState<{ key: string; members: MemberId[] }>({ key: "", members: [] });
  const readyRef = useRef(ready);
  const setReady = useCallback((r: { key: string; members: MemberId[] }) => {
    readyRef.current = r;
    setReadyState(r);
  }, []);
  const addVote = useCallback((seed: number, by: MemberId) => {
    setVotes((v) => (v.seed !== seed ? { seed, members: [by] } : v.members.includes(by) ? v : { seed, members: [...v.members, by] }));
  }, []);

  /** ゲーム中の様子（live）を受け取る部品（src/platform/live.ts） */
  const liveListeners = useRef(new Set<(seat: number, data: unknown) => void>());
  const linkRef = useRef<OnlineLink | null>(null);
  const matchRef = useRef<Match | null>(initialMatch);
  const lobbyRef = useRef<Lobby>(lobby);
  const tokenRef = useRef<string | null>(props.token);
  const hubRef = useRef<MemberId | null>(null);
  const meRef = useRef<MemberId | null>(null);
  /** 自分が中継役か */
  const amHub = () => meRef.current !== null && meRef.current === hubRef.current;
  const myNameRef = useRef(cleanName(myName));
  const myColorRef = useRef(myColorWant);
  /** 中継役：部屋にいる人の名前（names[人の番号]） */
  const namesRef = useRef<string[]>([]);
  /** 中継役：部屋にいる人の色（colors[人の番号]） */
  const colorsRef = useRef<number[]>([]);

  const save = useCallback(() => {
    props.onSave({ code: props.code, token: tokenRef.current, match: matchRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  /** 自分が抜けたゲーム（ゲーム選択に戻った・次のゲームを始めた）のシード。中継役になったとき、戻ってきた人に引き戻されないように使う */
  const leftSeedsRef = useRef<number[]>([]);

  const setMatch = useCallback(
    (m: Match | null) => {
      const old = matchRef.current;
      if (old && (!m || m.session.seed !== old.session.seed) && !leftSeedsRef.current.includes(old.session.seed)) {
        leftSeedsRef.current = [...leftSeedsRef.current.slice(-19), old.session.seed];
      }
      matchRef.current = m;
      setMatchState(m);
      save();
    },
    [save],
  );

  const setLobby = useCallback((l: Lobby) => {
    lobbyRef.current = l;
    setLobbyState(l);
  }, []);

  const toastTimer = useRef(0);
  const toast = useCallback((text: string, info?: boolean) => {
    setMessage({ text, info });
    // 前のお知らせを消す時計は止める（あとから出したお知らせが、すぐ消えないように）
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setMessage(null), 2200);
  }, []);

  /** 中継役なら全員（except を除く）へ、そうでなければ中継役へ送る */
  const share = useCallback((msg: PeerMessage, except?: MemberId) => {
    const link = linkRef.current;
    if (!link) return;
    if (amHub()) {
      for (const m of link.links()) if (m !== except) link.send(msg, m);
    } else if (hubRef.current !== null) link.send(msg, hubRef.current);
  }, []);

  /** ゲーム中の様子（ゴースト）を送り合う道。ゲームの画面に LiveContext で渡す */
  const liveChannel = useMemo<LiveChannel>(
    () => ({
      send: (data) => {
        const cur = matchRef.current;
        const me = meRef.current;
        const clean = cleanLive(data);
        if (!cur || me === null || clean === undefined) return;
        share({ t: "live", by: me, seed: cur.session.seed, data: clean });
      },
      subscribe: (fn) => {
        liveListeners.current.add(fn);
        return () => {
          liveListeners.current.delete(fn);
        };
      },
    }),
    [share],
  );

  /** 中継役：部屋にいる人の一覧と名前を、みんなに知らせる */
  const sendRoster = useCallback(() => {
    const link = linkRef.current;
    if (!link || !amHub()) return;
    const ls = [...link.links()];
    const msg: PeerMessage = {
      t: "roster",
      members: [meRef.current!, ...ls].sort((a, b) => a - b),
      names: namesRef.current,
      colors: colorsRef.current,
    };
    for (const m of ls) link.send(msg, m);
  }, []);

  /**
   * 中継役が決めた自分の色を、自分のほしい色にする（ブラウザには残さない）。中継役が変わって名前と色を送り直したときに、
   * ほかの人に使われている色をほしがって、その人の色を取ってしまわないように
   */
  const adoptMyColor = useCallback((c: number | undefined) => {
    if (!isColor(c) || c === myColorRef.current) return;
    myColorRef.current = c;
    setMyColorWant(c);
  }, []);

  /**
   * 中継役：その人の名前と色を覚えて、みんなに知らせる。色はほしい色（want）がほかの人に使われていなければそれ、
   * 使われていたら空いている色。want が null なら色をなくす（部屋を出た人）
   */
  const setProfileOf = useCallback(
    (member: MemberId, name: string, want: number | null) => {
      const names = [...namesRef.current];
      names[member] = name;
      for (let i = 0; i < names.length; i++) names[i] ??= "";
      // 部屋にいる人（中継役とまだつながっていない人も）の色は使用中。部屋を出た人の色は空ける
      const link = linkRef.current;
      const here = new Set([meRef.current!, ...(link?.presentMembers() ?? []), ...(link?.links() ?? [])]);
      const colors = colorsRef.current.map((c, m) => (here.has(m) ? c : -1));
      colors[member] = want === null ? -1 : resolveColor(want, colors.filter((c, m) => m !== member && isColor(c)));
      for (let i = 0; i < colors.length; i++) colors[i] ??= -1;
      namesRef.current = names;
      colorsRef.current = colors;
      setMemberNames(names);
      setMemberColors(colors);
      if (member === meRef.current) adoptMyColor(colors[member]);
      sendRoster();
    },
    [sendRoster, adoptMyColor],
  );

  // ---- 接続 ----
  useEffect(() => {
    const progressOf = (m: Match | null) => (m ? { len: m.session.log.length, seed: m.session.seed } : null);

    const onPeerMessage = (msg: PeerMessage, from: MemberId) => {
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
        case "like": {
          const by = host ? from : msg.by;
          if (typeof msg.game !== "string" || !findGame(msg.game) || typeof by !== "number" || typeof msg.liked !== "boolean") return;
          setGameLiked(msg.game, msg.liked);
          if (host) share({ t: "like", by, game: msg.game, liked: msg.liked }, from);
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
          if (replay(g, r.session).result) sound.end();
          else if (!g.quietAction?.(msg.entry.kind === "action" ? msg.entry.action : null)) sound.move();
          break;
        }
      }
    };

    /** 中継役が決まった・変わった */
    const applyHub = (h: MemberId) => {
      hubRef.current = h;
      setHub(h);
      setHubRoster([]);
      // 中継役になったら、自分の名前と色も一覧に入れてみんなに知らせる
      if (amHub()) setProfileOf(meRef.current!, myNameRef.current, myColorRef.current);
    };

    const link = new OnlineLink(props.code, props.token, {
      onWelcome: (w) => {
        // 前の部屋が片付けられていて、新しく入り直した：前のゲームは続けられない
        if (tokenRef.current && tokenRef.current !== w.token && matchRef.current) {
          matchRef.current = null;
          setMatchState(null);
        }
        tokenRef.current = w.token;
        meRef.current = w.member;
        setMe(w.member);
        applyHub(w.hub);
        save();
      },
      onHub: applyHub,
      onPhase: (p) => setPhase(p),
      onLinks: (ls) => {
        const sorted = [...ls].sort((a, b) => a - b);
        setLinks((prev) => (sameMembers(prev, sorted) ? prev : sorted));
        // 中継役：部屋にいる人の一覧をみんなに知らせる
        if (amHub()) sendRoster();
        else if (hubRef.current === null || !ls.includes(hubRef.current)) setHubRoster([]);
      },
      onOpen: (m) => {
        setEverConnected(true);
        link.send({ t: "hello", progress: progressOf(matchRef.current) }, m);
        if (!amHub()) link.send({ t: "name", name: myNameRef.current, color: myColorRef.current }, m);
      },
      onMessage: onPeerMessage,
      onPeerGone: (m) => {
        setGone((g) => (g.includes(m) ? g : [...g, m]));
        // 中継役が出たときは、次の中継役が決まる前に届くことがあるので、だれでも自分の一覧から消す（中継役ならみんなに知らせる）
        setProfileOf(m, "", null);
      },
      onError: (text) => setError(text),
    });
    linkRef.current = link;
    link.start();
    return () => link.close();
    // 部屋コードが変わらない限り、つなぎ直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  const game = useMemo(() => (match ? findGame(match.session.gameId) : undefined), [match]);
  const replayed = useMemo(() => (game && match ? replay(game, match.session) : null), [game, match]);
  const result = replayed?.result ?? null;
  // 結果は、盤の動きが終わって少ししてから、盤の下の遊ぶ人の欄の位置に重ねて出す（盤の大きさは変えない）
  const [boardBusy, setBoardBusy] = useState(false);
  const [resultReady, setResultReady] = useState(false);
  // 結果の欄を開いているか（閉じると1行になって、盤が全部見える。盤の大きさは変えない）
  const [resultOpen, setResultOpen] = useState(true);
  // 結果を出す枠（PlayerInfo）がゲームの画面にいくつあるか。ない画面では、盤の下に基盤が自分で出す
  const [resultSlots, setResultSlots] = useState(0);
  const registerResultSlot = useCallback(() => {
    setResultSlots((n) => n + 1);
    return () => setResultSlots((n) => n - 1);
  }, []);
  const resultKey = result ? `${match?.session.seed}:${match?.session.log.length}` : "";
  useEffect(() => {
    setResultOpen(true);
    if (!resultKey || boardBusy) {
      setResultReady(false);
      return;
    }
    const id = window.setTimeout(() => setResultReady(true), RESULT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [resultKey, boardBusy]);

  /** 自分が中継役か（通信のためだけに使う。画面やできることは変えない） */
  const isHub = hub !== null && hub === me;
  /** 今部屋でつながっている人（自分を含む） */
  const roster: MemberId[] = isHub
    ? [me, ...links].sort((a, b) => a - b)
    : hub !== null && links.includes(hub)
      ? hubRoster
      : [];
  /** みんなとやりとりできる（中継役なら自分自身、そうでなければ中継役とつながっている） */
  const online = isHub || (hub !== null && links.includes(hub));
  /** いいねのボタン（ゲームの画面の名前の右）。押すと部屋のみんなに伝え、サーバーにも知らせる。もう一度押すと外す */
  const likeOf = (gameId: string) => ({
    liked: likedOf(gameId),
    disabled: !online,
    onToggle: () => {
      if (!online) return;
      const liked = !likedOf(gameId);
      setGameLiked(gameId, liked);
      share({ t: "like", by: me, game: gameId, liked });
      reportLike({ game: gameId, liked });
    },
  });

  // 部屋を出た人の番号は、後から入った人が使うことがある。部屋に戻ってきたら「出た人」から外す
  const rosterKey = roster.join(",");
  useEffect(() => {
    setGone((g) => {
      const next = g.filter((m) => !roster.includes(m));
      return next.length === g.length ? g : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterKey]);
  /** つなぎ直している間に出す文 */
  const reconnecting = !online
    ? phase === "connecting"
      ? "通信が途切れました。つなぎ直しています…"
      : "部屋の人とつなぎ直しています…"
    : phase === "connecting"
      ? "通信が途切れました。つなぎ直しています…"
      : null;

  // ---- ゲーム中の切断・退室 ----
  const players = match ? playersOf(match) : [];
  const goneInMatch = match && !result ? players.find((m) => gone.includes(m) && m !== me) : undefined;
  const missing = match ? players.filter((m) => m !== me && !roster.includes(m)) : [];
  const lost = match !== null && missing.length > 0 && !result && goneInMatch === undefined && !error;
  useEffect(() => {
    if (!lost) {
      setLostAt(null);
      return;
    }
    setLostAt((t) => t ?? Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [lost]);
  const remainMs = lostAt ? RECONNECT_LIMIT_MS - (now - lostAt) : RECONNECT_LIMIT_MS;
  const timedOut = lost && remainMs <= 0;

  // ---- ゲームのあと：スタンプと「もう一度」 ----
  const matchSeed = match?.session.seed ?? -1;
  useEffect(() => {
    setStamps([]);
    setReady({ key: "", members: [] });
  }, [matchSeed, setReady]);
  /** 同じゲームでもう一度始める（中継役が、みんなの「もう一度」がそろったときに使う） */
  const startAgainRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!isHub || !match || !result || votes.seed !== match.session.seed) return;
    if (againReady(match, roster, votes.members)) startAgainRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHub, match, result, votes, rosterKey]);

  // ---- ゲームの前：みんなが「準備OK」を押したら、中継役が始める ----
  const startReadyRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!isHub || match || ready.key !== lobbyKey(lobby)) return;
    if (readyAll(roster, ready.members)) startReadyRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHub, match, ready, lobby, rosterKey]);

  // ---- CPU の番：中継役の端末が CPU の手を考え、少し間を置いてから指す ----
  // みんなが同時に選ぶゲーム（getActors のあるゲーム）は、まだえらんでいない CPU の席を1つずつ受け持つ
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
        if (replay(game, r.session).result) sound.end();
        else if (!game.quietAction?.(action)) sound.move();
      }, Math.max(0, (game.getActors ? CPU_DELAY_MS / 2 : CPU_DELAY_MS) - (Date.now() - begin)));
    }, 50);
    return () => window.clearTimeout(timer);
  }, [isHub, match, game, replayed, setMatch, share]);

  /** 部屋にいる人の呼び名（名前がない人は動物の名前） */
  const namesNow = [...memberNames];
  namesNow[me] = cleanName(myName);
  const nameOfMember = (m: MemberId) => displayName(namesNow, m);
  /** 部屋にいる人の色（中継役が決めたもの。自分の色がまだ届いていなければ、ほしい色を空いている色に直したもの） */
  const colorOfMember = (m: MemberId): number => {
    if (isColor(memberColors[m])) return memberColors[m];
    if (m !== me) return -1;
    return resolveColor(myColorWant, roster.filter((x) => x !== me).map((x) => memberColors[x]).filter(isColor));
  };

  /** ゲーム選択で、自分の名前・色を変えた：ブラウザに残し、中継役に伝える（中継役ならみんなに知らせる） */
  const updateMe = (name: string, color: number) => {
    setMyName(name);
    setMyColorWant(color);
    storeName(name);
    storeColor(color);
    myNameRef.current = cleanName(name);
    myColorRef.current = color;
    if (amHub()) setProfileOf(me, myNameRef.current, color);
    else if (hubRef.current !== null) linkRef.current?.send({ t: "name", name: myNameRef.current, color }, hubRef.current);
  };

  const leave = () => {
    linkRef.current?.leave();
    props.onExit();
  };

  // ---- 画面：入れなかった・つないでいる ----
  backRef.current = props.onExit;
  if (error) {
    return (
      <section className="online-center">
        <p className="online-title">部屋に入れませんでした</p>
        <p className="online-text">{error}</p>
        <button className="btn btn-primary" onClick={props.onExit}>トップに戻る</button>
      </section>
    );
  }
  if (hub === null) {
    return (
      <section className="online-center">
        <p className="online-text">部屋 {props.code} につないでいます…</p>
        <button className="btn btn-quiet" onClick={props.onExit}>トップに戻る</button>
      </section>
    );
  }

  const mySeat = match ? seatOfMember(match, me) : null;
  // 呼び名は遊ぶ席の数だけ（4人まで遊べるゲームを2人で遊ぶときは2つ）
  const matchLabels = match && game ? seatLabels(props.labelsOf(game), match.session.names).slice(0, playerCount(match.session)) : [];
  /** ゲームをやめられるとき（自分が参加していて、まだ勝負がついていない） */
  const canQuit = match !== null && mySeat !== null && !!replayed && !result && goneInMatch === undefined && !timedOut;
  /** ゲームした人は、下のメニューからゲーム選択に戻る（ゲームの画面からは部屋を出られない）。勝負がつく前は canQuit で確かめてから */
  const canBack = match !== null && mySeat !== null && !canQuit;

  /** ゲーム選択に戻る（みんなそろって戻る）。ゲームの途中なら by で誰がやめたかを伝える */
  const backToSetup = (quit = false) => {
    if (!online) return;
    share(quit ? { t: "setup", by: me } : { t: "setup" });
    setConfirm(null);
    setMatch(null);
  };

  /**
   * 今部屋にいる人でゲームを始める（みんなの画面もゲームに切り替わる）。cpus は入れる CPU の数（席の数を選べるゲームだけ）、
   * cpuLevel は CPU の強さ（CPU が入るときだけ使う）
   */
  const startMatch = (g: AnyGameModule, options: unknown, cpus: number | undefined, cpuLevel: CpuLevel | undefined, restartOf?: number) => {
    if (!online || !fitsPlayers(g, roster.length)) return;
    const seatCount = seatCountFor(g, roster.length, cpus);
    const seed = Math.floor(Math.random() * 0x7fffffff);
    // 自分の席を選べないとき（ゲーム選択に欄が出ないとき）は、前に選んだものを使わずランダムにする
    const hostSeat = seatCount === 2 && roster.length <= 2 && !g.usesNames ? lobby.hostSeat : "random";
    const seats = assignSeats(roster, hostSeat, seed, seatCount);
    const colors = seatColorsFor(seats, seats.map((_, m) => colorOfMember(m)), seatCount);
    // CPU の席の呼び名は、その席の色の名前
    const names = g.usesNames
      ? seatNames(seats, seats.map((_, m) => nameOfMember(m)), seatCount).map((n, s) => n || COLOR_NAMES[colors[s]])
      : undefined;
    const session = makeSession(g.id, options, seed, seatCount, names);
    if (g.cpuAction && roster.length < seatCount) session.cpuLevel = cleanCpuLevel(cpuLevel);
    const m: Match = { session, seats, colors };
    share(restartOf === undefined ? { t: "start", match: m } : { t: "start", match: m, restartOf });
    setConfirm(null);
    setMatch(m);
  };

  startAgainRef.current = () => {
    const m = matchRef.current;
    const g = m ? findGame(m.session.gameId) : undefined;
    // CPU の数と強さも前のゲームと同じにする（人が増えたら、席の数の範囲に収まるように減る）
    if (m && g && fitsPlayers(g, roster.length)) startMatch(g, m.session.options, cpuSeatsOf(m).length, m.session.cpuLevel);
  };

  startReadyRef.current = () => {
    const g = findGame(lobby.gameId);
    if (g && fitsPlayers(g, roster.length)) startMatch(g, lobby.options, lobby.cpus, lobby.cpuLevel);
  };

  /** ゲーム中から、ゲーム選択に戻る（みんなそろって戻る） */
  const backToSelect = () => backToSetup();
  const canGoBack = online;

  /** 下のメニューの「‹」の戻るボタン。どの画面でも1つだけで、1つ前の画面に戻る（docs/spec/screens.md の 2.7）。
   *  ゲーム中は部屋を直接出られない。まずゲーム選択に戻る */
  const back: { label: string; run: () => void; disabled: boolean } = canQuit
    ? { label: "ゲーム選択に戻る", run: () => setConfirm("quit"), disabled: !online }
    : canBack
      ? { label: "ゲーム選択に戻る", run: backToSelect, disabled: !canGoBack }
      : !match && pickView === "detail"
        ? { label: "ゲーム一覧に戻る", run: () => setPickView("list"), disabled: false }
        : { label: "部屋を出る", run: () => setConfirm("exit"), disabled: false };
  // スマホの「戻る」：開いている確かめや欄があれば閉じる。なければ「‹」の戻るボタンと同じ
  const guideOpen = match !== null && guideSeed === match.session.seed;
  backRef.current = () => {
    if (confirm) setConfirm(null);
    else if (guideOpen) setGuideSeed(null);
    else if (!back.disabled) back.run();
  };

  /** ゲームの途中で、同じゲーム・同じ設定で最初からやり直す（確かめてから。みんなの画面もやり直しになる） */
  const restartMatch = () => {
    setConfirm(null);
    const g = match ? findGame(match.session.gameId) : undefined;
    if (match && g && canQuit) startMatch(g, match.session.options, cpuSeatsOf(match).length, match.session.cpuLevel, match.session.seed);
  };

  /**
   * 下のメニュー。左に「‹」の戻るボタン、右に進むボタン（forward。ゲーム選択の「次へ」「始める」、ゲーム中の「やり直す」、
   * ゲームのあとの「もう一度」）。ゲーム中は真ん中に「？」（遊び方。「やり直す」と押し間違えないよう離す）
   */
  const menuBar = (forward?: ReactNode) => (
    <div className="play-menu">
      {confirm === "exit" && !canQuit ? (
        <>
          <span>部屋を出る？</span>
          <button className="btn btn-danger btn-small" onClick={leave}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>いいえ</button>
        </>
      ) : confirm === "quit" && canQuit ? (
        <>
          <span>ゲームをやめる？</span>
          <button className="btn btn-danger btn-small" onClick={() => backToSetup(true)} disabled={!online}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>いいえ</button>
        </>
      ) : confirm === "restart" && canQuit ? (
        <>
          <span>最初からやり直す？</span>
          <button className="btn btn-danger btn-small" onClick={restartMatch} disabled={!online}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>いいえ</button>
        </>
      ) : (
        <>
          <button className="btn-text menu-back" onClick={back.run} disabled={back.disabled}>
            <span aria-hidden="true">‹ </span>
            {back.label}
          </button>
          {match && game && mySeat !== null && (
            <button
              type="button"
              className="btn-text menu-guide"
              aria-label="遊び方"
              title="遊び方"
              aria-expanded={guideOpen}
              onClick={() => setGuideSeed(guideOpen ? null : match.session.seed)}
            >
              ？
            </button>
          )}
          {forward}
        </>
      )}
    </div>
  );
  const menu = menuBar();

  // ---- スタンプ（ゲームのページと結果。出すスタンプは場面ごとに別） ----
  const sendStamp = (stamp: number) => {
    if (!online) return;
    addStamp(me, stamp);
    share({ t: "stamp", by: me, stamp });
  };
  /** スタンプのボタン（ゲームのページは "start"、結果は "end" のスタンプ。3つずつ2段） */
  const stampPicker = (when: "start" | "end") => (
    <div className="stamp-picker" aria-label="スタンプ">
      {stampsFor(when).map((i) => {
        const st = STAMPS[i];
        return (
          <button key={i} className="stamp-btn" onClick={() => sendStamp(i)} disabled={!online} aria-label={st.text} title={st.text}>
            <img src={STAMP_ICONS[st.icon]} alt="" />
            <span className="stamp-text">{st.text}</span>
          </button>
        );
      })}
    </div>
  );
  /** その人の最後のスタンプ */
  const lastStamp = (m: MemberId) => [...stamps].reverse().find((x) => x.by === m);
  /** その人の最後のスタンプ（絵と言葉。届いたときにぽんと出る） */
  const stampBadge = (m: MemberId) => {
    const st = lastStamp(m);
    return st ? (
      <span key={st.key} className="again-stamp" title={STAMPS[st.stamp].text}>
        <img src={STAMP_ICONS[STAMPS[st.stamp].icon]} alt="" />
        {STAMPS[st.stamp].text}
      </span>
    ) : null;
  };

  // ---- 画面：ゲーム選択（ゲーム・席・開始オプション） ----
  if (!match) {
    const lobbyGame = findGame(lobby.gameId) ?? GAMES[0];
    const labels = props.labelsOf(lobbyGame);
    const Editor = lobbyGame.OptionsEditor;
    const count = roster.length;
    const fits = fitsPlayers(lobbyGame, count);
    const cpuList = fits ? cpuChoices(lobbyGame, count) : [];
    const seatCount = seatCountFor(lobbyGame, count, lobby.cpus);
    // 自分の席を選べるのは、2席のゲームを2人（または1人と CPU）で遊ぶとき
    // （名前を呼び名にするゲームは、席を選んでも呼び名が変わらないので選ばない）
    const canPickSeat = fits && seatCount === 2 && count <= 2 && !lobbyGame.usesNames;
    const change = (l: Lobby) => {
      setLobby(l);
      share({ t: "lobby", lobby: l });
    };
    // 「自分が○○」を、部屋にいる人のうち番号の小さい人を基準にした席に直す（2人までのときだけ使う。assignSeats と同じ基準）
    const iAmFirst = roster.length === 0 || roster[0] === me;
    const pickMySeat = (mySeat: number | "random"): HostSeatChoice =>
      mySeat === "random" ? "random" : ((iAmFirst ? mySeat : 1 - mySeat) as 0 | 1);
    const mySeatChoice = lobby.hostSeat === "random" ? "random" : iAmFirst ? lobby.hostSeat : 1 - lobby.hostSeat;
    const range = playersRange;

    // 「準備OK」：みんなが押したら中継役が始める（一人のときは押すとすぐ始まる）
    const key = lobbyKey(lobby);
    const readyMembers = ready.key === key ? ready.members : [];
    const isReady = (m: MemberId) => readyMembers.includes(m);
    const iAmReady = isReady(me);
    const readyCount = roster.filter(isReady).length;
    const start = () => {
      if (!fits || !online) return;
      // ボタンを押したときにしかできない準備（センサーの許可など）。ゲームの画面では準備のボタンを押さない
      void lobbyGame.prepare?.();
      if (count <= 1) {
        startMatch(lobbyGame, lobby.options, lobby.cpus, lobby.cpuLevel);
        return;
      }
      if (iAmReady) return;
      const members = cleanMembers([...readyMembers, me]);
      setReady({ key, members });
      share(isHub ? { t: "ready", key, members } : { t: "ready", key });
    };
    const myColor = colorOfMember(me);
    const pick = (g: AnyGameModule) => {
      if (g.id !== lobby.gameId)
        change({ gameId: g.id, options: g.defaultOptions, hostSeat: lobby.hostSeat, ...(lobby.cpuLevel !== undefined && { cpuLevel: lobby.cpuLevel }) });
    };
    // 種類の中は、ゲーム一覧（registry.ts）の順
    const shownGames = gamesOf(category);
    const tabs = categoriesInUse();

    // 自分の色を選ぶ段（押して開く必要はない。ほかの人が使っている色は、その人の名前の1文字目を出して選べなくする）
    const colorChoices = (
      <div className="color-choices" role="group" aria-label="自分の色">
        {COLOR_NAMES.map((name, c) => {
          // 部屋のほかの人が使っている色（中継役が変わってつなぎ直している間も、選べないままにする）
          const owner = memberColors.findIndex((x, m) => m !== me && x === c);
          const by = owner >= 0 ? owner : undefined;
          return (
            <button
              key={c}
              type="button"
              className={"color-choice" + (c === myColor ? " is-selected" : "")}
              style={dotStyle(c)}
              disabled={by !== undefined}
              aria-pressed={c === myColor}
              aria-label={by !== undefined ? `${name}（${nameOfMember(by)}）` : name}
              onClick={() => updateMe(myName, c)}
            >
              {by !== undefined ? [...nameOfMember(by)][0] : ""}
            </button>
          );
        })}
      </div>
    );
    // 上の枠（ゲームの一覧だけ。ゲームのページには出さない）：自分の名前と色、その下に「部屋 1234 にいる人」（自分も含めてみんな。見出しの右に招待のボタン）
    const members = (
      <div className="lobby-members">
        {online && (
          <div className="lobby-section lobby-me">
            <div className="lobby-me-row">
              <span className="lobby-label">名前と色</span>
              <input
                className="name-input"
                type="text"
                aria-label="名前"
                value={myName}
                maxLength={NAME_MAX * 2}
                placeholder={DEFAULT_NAMES[me % DEFAULT_NAMES.length]}
                onChange={(e) => updateMe(e.target.value, myColor)}
                onBlur={() => setMyName(cleanName(myName))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                enterKeyHint="done"
                autoComplete="nickname"
              />
            </div>
            {colorChoices}
          </div>
        )}
        <div className="lobby-section lobby-who">
          {/* 見出しの行：左に部屋コードを入れた「部屋 1234 にいる人」、右に招待のボタン */}
          <div className="lobby-who-head">
            <p className="lobby-label">
              部屋 {props.code} にいる人{online ? `（${roster.length}人）` : ""}
            </p>
            <InviteButtons code={props.code} />
          </div>
          {online ? (
            <ul className="member-list member-chips" aria-label="部屋にいる人">
              {roster.map((m) => (
                <li key={m} className={"member-chip" + (m === me ? " is-me" : "")} title={isReady(m) ? "準備OK" : undefined}>
                  <span className={"member-dot" + (isReady(m) ? " is-ready" : "")} style={dotStyle(colorOfMember(m))} aria-hidden>
                    <svg viewBox="0 0 12 12">
                      <path d="M2.5 6.3 L5 8.6 L9.6 3.6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="member-chip-name">{nameOfMember(m)}</span>
                  {m === me && <small>自分</small>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="online-text">{everConnected && reconnecting ? reconnecting : "部屋の人とつないでいます…"}</p>
          )}
        </div>
      </div>
    );

    // ゲーム選択その1：ゲームの一覧（種類のタブで切りかえる。ゲームを押すとえらび、下に名前と説明。「次へ」でそのゲームの画面へ）
    if (pickView === "list") {
      return (
        <section className="play lobby">
          {members}
          <div className="cat-tabs" role="group" aria-label="ゲームの種類">
            {tabs.map((c) => (
              <button
                key={c.id}
                type="button"
                className={"cat-tab" + (category === c.id ? " is-selected" : "")}
                aria-pressed={category === c.id}
                ref={category === c.id ? scrollTabIntoView : undefined}
                onClick={() => setCategory(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="lobby-body lobby-games" key={category}>
            <div className="game-tiles" role="group" aria-label="ゲーム">
              {shownGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={"game-tile" + (g.id === lobby.gameId ? " is-selected" : "")}
                  aria-pressed={g.id === lobby.gameId}
                  onClick={() => pick(g)}
                >
                  <span className="game-tile-name">{g.name}</span>
                  <span className="game-tile-note">{range(g)}</span>
                  {/* いいねは右下の決まった位置（出ても出なくても人数の文字は動かない） */}
                  <LikeMark liked={likedOf(g.id)} />
                </button>
              ))}
            </div>
          </div>
          {/* 選んでいるゲーム：名前と人数を1行に、その下に説明 */}
          <div className="lobby-dock">
            <p className="lobby-dock-label">
              <strong>{lobbyGame.name}</strong>
              <small>{playersNote(lobbyGame)}</small>
            </p>
            <p className="lobby-dock-desc">{lobbyGame.description}</p>
          </div>
          {/* 進むボタンは、ゲームの画面の「始める」と同じく、下のメニューの右 */}
          {menuBar(
            <button type="button" className="btn btn-primary menu-forward" onClick={() => setPickView("detail")}>
              次へ
            </button>,
          )}
        </section>
      );
    }

    // ゲーム選択その2：選んだゲームの説明と設定。一番下に「始める」
    // CPU が入るとき（人が席の数より少ないとき）は、CPU の強さを選べる
    const hasCpu = fits && !!lobbyGame.cpuAction && count < seatCount;
    const hasSettings = canPickSeat || cpuList.length > 0 || hasCpu || (!!Editor && fits);
    return (
      <section className="play lobby">
        <div className="lobby-body">
          <GameGuide key={lobbyGame.id} game={lobbyGame} note={playersNote(lobbyGame)} like={likeOf(lobbyGame.id)} />
          {hasSettings && (
            <div className="lobby-settings">
              <h2 className="setup-heading">このゲームの設定</h2>
              {canPickSeat && (
                <ChoiceGroup<number | "random">
                  legend={`${nameOfMember(me)}の${lobbyGame.seatLabel ?? "チーム"}`}
                  choices={([0, 1, "random"] as const).map((s) => ({ value: s, label: s === "random" ? "ランダム" : labels[s] }))}
                  value={mySeatChoice}
                  onChange={(s) => change({ ...lobby, hostSeat: pickMySeat(s) })}
                />
              )}
              {cpuList.length > 0 && (
                <ChoiceGroup<number>
                  legend="CPU"
                  choices={cpuList.map((n) => ({ value: n, label: n === 0 ? "なし" : `${n}人` }))}
                  value={seatCount - count}
                  onChange={(n) => change({ ...lobby, cpus: n })}
                />
              )}
              {hasCpu && (
                <ChoiceGroup<CpuLevel>
                  legend="CPU の強さ"
                  choices={CPU_LEVELS.map((v) => ({ value: v, label: CPU_LEVEL_NAMES[v] }))}
                  value={cleanCpuLevel(lobby.cpuLevel)}
                  onChange={(v) => change({ ...lobby, cpuLevel: v })}
                />
              )}
              {Editor && fits && (
                <Editor
                  options={lobby.options}
                  onChange={(o) => change({ ...lobby, options: o })}
                  playerLabels={labels}
                  players={count}
                />
              )}
            </div>
          )}
          {fits && count < seatCount && cpuList.length === 0 && <p className="online-text">CPU と対戦します</p>}
          {fits && seatCount > 2 && (
            <p className="online-text">{lobbyGame.seatLabel ?? "席"}は、始めるときにランダムで決まります</p>
          )}
        </div>
        {/* 2人以上：「準備OK」を押した人（1人1行。届いたスタンプも）と、スタンプのボタン。結果の欄と同じ形 */}
        {online && count >= 2 && fits && (
          <div className="lobby-ready" role="region" aria-label="準備">
            <ul className="again-list" aria-label="準備OKの人">
              {roster.map((m) => (
                <li key={m} className={isReady(m) ? "is-yes" : ""}>
                  <span className="member-dot" style={dotStyle(colorOfMember(m))} aria-hidden />
                  <span className="again-name">{nameOfMember(m)}</span>
                  <span className="again-state">{isReady(m) ? "準備OK" : "まだ"}</span>
                  {stampBadge(m)}
                </li>
              ))}
            </ul>
            <p className="again-note">みんなが「準備OK」を押すと始まります</p>
            {stampPicker("start")}
          </div>
        )}
        {(!fits || (everConnected && reconnecting) || message) && (
          <div className="lobby-start-bar">
            {!fits && (
              <p className="setup-error">
                {lobbyGame.name}は{range(lobbyGame)}のゲームです（今は{count}人）
              </p>
            )}
            {everConnected && reconnecting && <p className="online-text">{reconnecting}</p>}
            {message && <p className="online-text">{message.text}</p>}
          </div>
        )}
        {menuBar(
          <button className="btn btn-primary menu-forward" onClick={start} disabled={!online || !fits || count < 1 || iAmReady}>
            {!online || count < 1 ? (
              "つないでいます…"
            ) : count <= 1 ? (
              "始める"
            ) : (
              /* 押す前と後の文字を重ねて置き、広い方の幅にそろえる（押してもボタンの大きさが変わらない） */
              <span className="again-label">
                <span className={iAmReady ? "is-off" : ""}>準備OK</span>
                <span className={iAmReady ? "" : "is-off"}>{`待っています ${readyCount}/${count}`}</span>
              </span>
            )}
          </button>,
        )}
      </section>
    );
  }

  // ---- 画面：ゲーム ----
  if (!game || !replayed) {
    return (
      <section className="online-center">
        <p className="online-text">このゲームはこの端末では遊べません。ページを読み込み直してください</p>
        <button className="btn btn-primary" onClick={leave}>部屋を出る</button>
      </section>
    );
  }

  // CPU の席も「青」などの名前だけ（「（CPU）」は付けない。名前で分かる）
  const labels = matchLabels;
  const nameOf = nameOfMember;
  // ゲームの画面では、自分の席は自分の名前で呼ぶ（「黒」「いぬ」など席の呼び名のゲームでも、自分だけは名前）
  const boardLabels = labels.map((l, i) => (i === mySeat && !game.usesNames ? nameOfMember(me) : l));

  // ゲームの途中で入ってきた人：終わるまで待つ
  if (mySeat === null) {
    return (
      <section className="play">
        <div className="online-center">
          <p className="online-title">ゲーム中です</p>
          <p className="online-text">{game.name}が終わったら、一緒に遊べます。このまま待っていてください</p>
        </div>
        {menu}
      </section>
    );
  }

  const seat = mySeat;
  const Board = game.Board;
  const ended = goneInMatch !== undefined || timedOut;

  function append(entry: LogEntry): boolean {
    const cur = matchRef.current;
    if (!linkRef.current || !cur || !game || !online) return false;
    const r = tryAppend(game, cur.session, entry);
    if (!r.ok) {
      toast(r.reason);
      sound.error();
      return false;
    }
    setMatch({ ...cur, session: r.session });
    share({ t: "entry", index: cur.session.log.length, entry, seed: cur.session.seed });
    if (replay(game, r.session).result) sound.end();
    else if (!game.quietAction?.(entry.kind === "action" ? entry.action : null)) sound.move();
    return true;
  }

  /** 再戦：同じゲーム・同じ設定で、今部屋にいる人ともう一度始める。ゲームに参加したみんなが「もう一度」を押したら、中継役が始める */
  const canRematch = online && fitsPlayers(game, roster.length);
  const iWantAgain = votes.seed === match.session.seed && votes.members.includes(me);
  const rematch = () => {
    if (!canRematch || iWantAgain) return;
    addVote(match.session.seed, me);
    share({ t: "again", by: me, seed: match.session.seed });
  };
  /** 「もう一度」を待つ人（参加していて、今部屋にいる人） */
  const againPlayers = players.filter((m) => roster.includes(m));
  /** CPU の席。結果の欄では、はじめから「もう一度！」の人として並べる（スタンプは押さない） */
  const againCpus = cpuSeatsOf(match);
  const againTotal = againPlayers.length + againCpus.length;
  const againCount =
    againPlayers.filter((m) => votes.seed === match.session.seed && votes.members.includes(m)).length + againCpus.length;
  /** 「もう一度」のボタンの文字。押す前と後の文字を重ねて置き、広い方の幅にそろえる（押してもボタンの大きさが変わらず、周りがずれない） */
  const againLabel = (
    <span className="again-label">
      <span className={iWantAgain ? "is-off" : ""}>もう一度</span>
      <span className={iWantAgain ? "" : "is-off"}>{`待っています ${againCount}/${againTotal}`}</span>
    </span>
  );
  const voted = (m: MemberId) => votes.seed === match.session.seed && votes.members.includes(m);
  /** ゲームの途中の「やり直す」（同じゲームを最初から。押すと確かめる） */
  const restartButton = (
    <button type="button" className="btn btn-quiet menu-forward menu-again" onClick={() => setConfirm("restart")} disabled={!canRematch}>
      やり直す
    </button>
  );
  const won = result ? (result.winners ? result.winners.includes(seat) : result.winner === seat) : false;
  /** 結果の見出しの色（2席のゲームだけ席の色。3席以上は席の色が2つにおさまらないので付けない） */
  const resultColor = (s: number | null) => (s === null || playerCount(match.session) !== 2 ? "" : ` result-p${s}`);

  /** 結果（勝ち負け・もう一度したい人・スタンプ）。盤の下の遊ぶ人の欄と同じ枠に出す */
  /** 結果の見出し（「（自分の名前）の勝ち」など） */
  const resultTitle = result ? (
    result.winners ? (
      <p className={"result-title" + (won ? resultColor(seat) : "")}>{`${boardLabels[seat]}の${won ? "勝ち" : "負け"}`}</p>
    ) : (
      <p className={"result-title" + resultColor(result.winner)}>
        {result.winner === null ? "引き分け" : `${boardLabels[result.winner]}の勝ち`}
      </p>
    )
  ) : null;
  /** 「もう一度」は、ゲーム選択の「次へ」「始める」と同じく、下のメニューの右（左の「‹ ゲーム選択に戻る」と並べて、続けるかやめるかを選ぶ） */
  const againButton = (
    <button type="button" className="btn btn-primary menu-forward menu-again" onClick={rematch} disabled={!canRematch || iWantAgain}>
      {againLabel}
    </button>
  );
  /**
   * 結果（勝ち負け・もう一度したい人・スタンプ）。盤の下の遊ぶ人の欄の位置から上に重ねて出す。
   * 閉じると欄と同じ高さの1行（見出しだけ）になって、盤が全部見える。「もう一度」は下のメニューの右
   */
  const resultPanel =
    result && !ended && resultReady ? (
      resultOpen ? (
        <div className="result-panel" role="region" aria-label="結果">
          <button type="button" className="result-toggle" onClick={() => setResultOpen(false)} aria-label="結果を閉じる" title="閉じる">
            <svg className="result-toggle-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <path d="M6 9.5 L12 15.5 L18 9.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {resultTitle}
          <p className="result-reason">{result.reason}</p>
          {result.details && result.details.length > 0 && (
            <ul className="result-details">
              {result.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
          {againTotal > 1 && (
            <ul className="again-list" aria-label="もう一度したい人">
              {againPlayers.map((m) => {
                const yes = voted(m);
                return (
                  <li key={m} className={yes ? "is-yes" : ""}>
                    <span className="member-dot" style={dotStyle(colorOfMember(m))} aria-hidden />
                    <span className="again-name">{nameOf(m)}</span>
                    <span className="again-state">{yes ? "もう一度！" : "まだ"}</span>
                    {stampBadge(m)}
                  </li>
                );
              })}
              {againCpus.map((seat) => (
                <li key={`cpu${seat}`} className="is-yes">
                  <span className="member-dot" style={{ background: `var(--seat${seat})` }} aria-hidden />
                  <span className="again-name">{labels[seat]}</span>
                  <span className="again-state">もう一度！</span>
                </li>
              ))}
            </ul>
          )}
          {againTotal > 1 && <p className="again-note">みんなが「もう一度」を押すと始まります</p>}
          {againTotal > 1 && stampPicker("end")}
        </div>
      ) : (
        <div className="result-panel is-closed" role="region" aria-label="結果">
          {resultTitle}
          <button type="button" className="result-toggle is-up" onClick={() => setResultOpen(true)} aria-label="結果を開く" title="開く">
            <svg className="result-toggle-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <path d="M6 9.5 L12 15.5 L18 9.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )
    ) : null;

  return (
    <section className="play">
      <div className="play-board" style={seatColorStyle(match.colors)}>
        <SeatNamesContext.Provider value={boardLabels}>
        <ResultSlotContext.Provider value={{ node: resultPanel, register: registerResultSlot }}>
        <LiveContext.Provider value={liveChannel}>
        <Board
          key={match.session.seed /* 新しいゲーム（「もう一度」も）では画面を作り直し、ゲームの画面が持つ途中の状態を残さない */}
          state={replayed.state}
          myPlayer={seat}
          onAction={(action) => {
            append({ kind: "action", player: seat, action });
          }}
          onResign={(player) => {
            if (player === seat) append({ kind: "resign", player });
          }}
          disabled={!!result || !online || ended}
          playerLabels={boardLabels}
          onBusyChange={setBoardBusy}
        />
        </LiveContext.Provider>
        </ResultSlotContext.Provider>
        </SeatNamesContext.Provider>

        {resultPanel && resultSlots === 0 && <div className="result-dock result-fallback">{resultPanel}</div>}

        {ended && (
          <div className="result" role="dialog" aria-label="ゲーム終了">
            <p className="result-title">ゲーム終了</p>
            <p className="result-reason">
              {goneInMatch !== undefined
                ? `${nameOf(goneInMatch)}が部屋を出ました`
                : "接続が戻らなかったため、ゲームを終わりにしました"}
            </p>
            <div className="button-row">
              <button className="btn btn-primary" onClick={backToSelect} disabled={!canGoBack}>ゲーム選択に戻る</button>
            </div>
          </div>
        )}

        {guideOpen && (
          <div className="result guide-sheet" role="dialog" aria-label="遊び方">
            <GameGuide key={game.id} game={game} open like={likeOf(game.id)} />
            <div className="button-row">
              <button className="btn btn-primary" onClick={() => setGuideSeed(null)}>閉じる</button>
            </div>
          </div>
        )}

        {lost && !ended && (
          <div className="toast toast-info" role="status">
            <p>
              {!online && reconnecting ? reconnecting : `${missing.map(nameOf).join("・")}の再接続を待っています…`}
            </p>
            <p className="toast-sub">あと {Math.max(0, Math.ceil(remainMs / 1000))} 秒</p>
          </div>
        )}

        {message && (
          <div className={message.info ? "toast toast-info" : "toast"} role={message.info ? "status" : "alert"}>
            <p>{message.text}</p>
          </div>
        )}
      </div>
      {menuBar(resultPanel ? againButton : canQuit ? restartButton : undefined)}
    </section>
  );
}

/** 色の丸（選べる色 --color0〜7） */
const dotStyle = (c: number): CSSProperties => (isColor(c) ? { background: `var(--color${c})` } : {});

/** ゲーム中の席の色：席 i の色（--seat{i}）を、その席の人が選んだ色にする。ゲームは席の色を使うだけでよい */
function seatColorStyle(colors: number[] | undefined): CSSProperties | undefined {
  if (!colors) return undefined;
  const style: Record<string, string> = {};
  colors.forEach((c, i) => {
    if (isColor(c)) style[`--seat${i}`] = `var(--color${c})`;
  });
  return style as CSSProperties;
}

/** 招待リンクを送る（共有メニュー／コピー） */
function InviteButtons({ code }: { code: string }) {
  const url = `${location.origin}/?room=${code}`;
  const text = `ファミリーゲームボックスで遊ぼう！部屋コード ${code}`;
  const canShare = typeof navigator.share === "function";

  // 共有メニューのないブラウザ（パソコンなど）では、LINE の送る画面を開く
  function send() {
    if (canShare) {
      navigator.share({ title: "ファミリーゲームボックス", text, url }).catch(() => undefined);
    } else {
      window.open(`https://line.me/R/msg/text/?${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener");
    }
  }

  // コピーできたら、ボタンの下に「コピーしました」を少しだけ出す（ボタンの大きさや並びは変えない）
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("このリンクを送ってください", url);
    }
  }

  return (
    <div className="invite invite-compact">
      <div className="button-row">
        <button className="btn btn-primary btn-small" onClick={send}>
          送る
        </button>
        <button className="btn btn-quiet btn-small" onClick={copy}>
          コピー
        </button>
      </div>
      {copied && (
        <p className="copy-note" role="status">
          コピーしました
        </p>
      )}
    </div>
  );
}
