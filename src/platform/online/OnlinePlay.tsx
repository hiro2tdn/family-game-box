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
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LiveChannel } from "../live";
import type { MemberId } from "../../shared/room-protocol";
import { useBrowserBack } from "../back";
import { roomUrl } from "../family";
import { loadColor, loadName, storeColor, storeName } from "../name";
import { categoryOf, findGame, GAMES } from "../registry";
import { makeSession, playerCount, replay, tryAppend, type LogEntry } from "../session";
import { sound } from "../sound";
import { cleanCpuLevel, type AnyGameModule, type CpuLevel, type GameCategory } from "../types";
import { useCpuTurn } from "./cpuTurn";
import { useReconnectWait, useResultTiming, useToast } from "./hooks";
import { OnlineLink, type LinkPhase } from "./link";
import { LobbyScreen } from "./LobbyScreen";
import { MatchScreen } from "./MatchScreen";
import { MenuBar, StampBadge, StampPicker, type Confirm, type StampEntry } from "./parts";
import { createPeerHandler, entrySound, progressOf, validMatch, type ReadyState } from "./peer";
import {
  assignSeats,
  cleanName,
  displayName,
  cpuSeatsOf,
  fitsPlayers,
  playersOf,
  seatCountFor,
  seatLabels,
  seatNames,
  seatOfMember,
  type Lobby,
  type Match,
  type PeerMessage,
  againReady,
  lobbyKey,
  readyAll,
  COLOR_NAMES,
  isColor,
  resolveColor,
  seatColorsFor,
  cleanLive,
} from "./sync";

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
  // ゲーム選択で見ている種類（自分の画面だけ）。だれかが別の種類のゲームを選んだら、その種類に合わせる
  const [category, setCategory] = useState<GameCategory>(() => categoryOf(findGame(lobby.gameId) ?? GAMES[0]));
  useEffect(() => {
    const g = findGame(lobby.gameId);
    if (g) setCategory(categoryOf(g));
  }, [lobby.gameId]);
  /** 短いお知らせ */
  const { message, toast } = useToast();
  /** 下のメニューで確かめている操作（部屋を出る／ゲームの途中でゲーム選択に戻る） */
  const [confirm, setConfirm] = useState<Confirm>(null);
  /** ゲーム中に「遊び方」を開いているゲーム（シード）。別のゲームになったら閉じる */
  const [guideSeed, setGuideSeed] = useState<number | null>(null);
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
  useBrowserBack(roomUrl(props.code), () => backRef.current());

  /** スタンプ（ゲームの前・あと。新しいものが後ろ。ゲームが変わったら消す） */
  const [stamps, setStamps] = useState<StampEntry[]>([]);
  /** 「もう一度」を押した人（seed のゲームのあと） */
  const [votes, setVotes] = useState<{ seed: number; members: MemberId[] }>({ seed: -1, members: [] });
  const addStamp = useCallback((by: MemberId, stamp: number) => {
    setStamps((list) => [...list.slice(-11), { by, stamp, key: Date.now() + Math.random() }]);
    sound.move();
  }, []);
  /** ゲームのページで「準備OK」を押した人（key のゲーム選択に対して。選び直されたら、だれも押していないことになる） */
  const [ready, setReadyState] = useState<ReadyState>({ key: "", members: [] });
  const readyRef = useRef(ready);
  const setReady = useCallback((r: ReadyState) => {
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

  /** 中継役なら全員（except を除く）へ、そうでなければ中継役へ送る */
  const share = useCallback((msg: PeerMessage, except?: MemberId) => {
    const link = linkRef.current;
    if (!link) return;
    if (amHub()) {
      for (const m of link.links()) if (m !== except) link.send(msg, m);
    } else if (hubRef.current !== null) link.send(msg, hubRef.current);
  }, []);

  /** ゲーム選択を変えて、みんなに知らせる */
  const changeLobby = (l: Lobby) => {
    setLobby(l);
    share({ t: "lobby", lobby: l });
  };
  /** ゲーム選択で見ている画面（みんな同じ）：ゲームの一覧／選んだゲームの説明と設定 */
  const pickView: "list" | "detail" = lobby.page ? "detail" : "list";
  const setPickView = (v: "list" | "detail") => {
    if (v !== pickView) changeLobby({ ...lobby, page: v === "detail" || undefined });
  };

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
    const onPeerMessage = createPeerHandler({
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
    });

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
  const resultKey = result ? `${match?.session.seed}:${match?.session.log.length}` : "";
  const resultTiming = useResultTiming(resultKey);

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
  const remainMs = useReconnectWait(lost);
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

  // ---- CPU の番：中継役の端末が CPU の手を考え、少し間を置いてから指す（cpuTurn.ts） ----
  useCpuTurn({ isHub, match, game, replayed, matchRef, setMatch, share });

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
        <p className="online-text">部屋につないでいます…</p>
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

  /** ゲーム選択に戻る（みんなそろって、ゲームの一覧に戻る）。ゲームの途中なら by で誰がやめたかを伝える */
  const backToSetup = (quit = false) => {
    if (!online) return;
    share(quit ? { t: "setup", by: me } : { t: "setup" });
    setConfirm(null);
    setMatch(null);
    // ゲームのページではなく、ゲームを選ぶ画面（ゲームの一覧）に戻る
    setPickView("list");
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
        ? { label: "ゲーム選択に戻る", run: () => setPickView("list"), disabled: false }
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
    <MenuBar
      confirm={confirm}
      canQuit={canQuit}
      online={online}
      onCancel={() => setConfirm(null)}
      onLeave={leave}
      onQuit={() => backToSetup(true)}
      onRestart={restartMatch}
      back={back}
      guide={match && game && mySeat !== null ? { open: guideOpen, onToggle: () => setGuideSeed(guideOpen ? null : match.session.seed) } : undefined}
      forward={forward}
    />
  );
  const menu = menuBar();

  // ---- スタンプ（ゲームのページと結果。出すスタンプは場面ごとに別） ----
  const sendStamp = (stamp: number) => {
    if (!online) return;
    addStamp(me, stamp);
    share({ t: "stamp", by: me, stamp });
  };
  /** スタンプのボタン（ゲームのページは "start"、結果は "end" のスタンプ） */
  const stampPicker = (when: "start" | "end") => <StampPicker when={when} online={online} onSend={sendStamp} />;
  /** その人の最後のスタンプ（届いたときにぽんと出る） */
  const stampBadge = (m: MemberId) => {
    const st = [...stamps].reverse().find((x) => x.by === m);
    return st ? <StampBadge key={st.key} entry={st} /> : null;
  };

  // ---- 画面：ゲーム選択（ゲーム・席・開始オプション） ----
  if (!match) {
    return (
      <LobbyScreen
        lobby={lobby}
        onChange={changeLobby}
        labelsOf={props.labelsOf}
        roster={roster}
        me={me}
        online={online}
        everConnected={everConnected}
        reconnecting={reconnecting}
        message={message}
        ready={ready}
        onReady={(key, members) => {
          setReady({ key, members });
          share(isHub ? { t: "ready", key, members } : { t: "ready", key });
        }}
        onStartAlone={(g) => startMatch(g, lobby.options, lobby.cpus, lobby.cpuLevel)}
        category={category}
        onCategory={setCategory}
        pickView={pickView}
        onPickView={setPickView}
        myName={myName}
        memberColors={memberColors}
        nameOf={nameOfMember}
        colorOf={colorOfMember}
        onUpdateMe={updateMe}
        onNameDone={() => setMyName(cleanName(myName))}
        menuBar={menuBar}
        stampPicker={stampPicker}
        stampBadge={stampBadge}
      />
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
    entrySound(game, r.session, entry);
    return true;
  }

  return (
    <MatchScreen
      game={game}
      match={match}
      state={replayed.state}
      result={result}
      seat={seat}
      labels={matchLabels}
      me={me}
      nameOf={nameOfMember}
      colorOf={colorOfMember}
      roster={roster}
      players={players}
      online={online}
      ended={ended}
      canQuit={canQuit}
      goneInMatch={goneInMatch}
      lost={lost}
      missing={missing}
      remainMs={remainMs}
      reconnecting={reconnecting}
      message={message}
      votes={votes}
      onAgain={() => {
        addVote(match.session.seed, me);
        share({ t: "again", by: me, seed: match.session.seed });
      }}
      onAppend={append}
      resultTiming={resultTiming}
      liveChannel={liveChannel}
      guideOpen={guideOpen}
      onCloseGuide={() => setGuideSeed(null)}
      onAskRestart={() => setConfirm("restart")}
      onBackToSelect={backToSelect}
      canGoBack={canGoBack}
      menuBar={menuBar}
      stampPicker={stampPicker}
      stampBadge={stampBadge}
    />
  );
}
