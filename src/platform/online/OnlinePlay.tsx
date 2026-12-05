/**
 * 部屋に入ってからの画面（ゲーム選択 ⇄ ゲーム中）。トップとの行き来は App.tsx。画面は一度に1つずつしか移らない（ゲーム中からトップへは直接行かない）。
 * 盤そのものはゲームモジュールの Board を使い、ここは通信と同期だけを受け持つ。
 *
 * 部屋には6人まで入れる。部屋の人はみんな同じ画面で、同じことができる（部屋を作った人も、あとから入った人も同じ）。
 * 通信は中継役（hub。部屋のサーバーが決める）を真ん中にした星形で、中継役の手元を正とする。
 * ほかの人からのメッセージは中継役が確かめてから、残りの人へ中継する。中継役は画面には出さない。
 *
 * 部屋にいる人が席の数より少ないゲーム（一人で遊ぶときなど）は、空いた席を CPU が受け持つ。
 * CPU の手は中継役の端末が決めて、人の手と同じく履歴に足して送る。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHARACTER_ICONS } from "../../characters";
import type { MemberId } from "../../shared/room-protocol";
import { findGame, GAMES } from "../registry";
import { mixSeed } from "../random";
import { makeSession, replay, tryAppend, type LogEntry } from "../session";
import { sound } from "../sound";
import type { AnyGameModule } from "../types";
import { ChoiceGroup } from "../ui/ChoiceGroup";
import { OnlineLink, type LinkPhase } from "./link";
import {
  assignSeats,
  classifyEntry,
  cleanName,
  DEFAULT_NAMES,
  displayName,
  cpuSeatsOf,
  fitsPlayers,
  normalizeMatch,
  playersOf,
  RECONNECT_LIMIT_MS,
  NAME_MAX,
  seatCountFor,
  seatLabels,
  seatNames,
  seatOfMember,
  shouldSendSync,
  type HostSeatChoice,
  type Lobby,
  type Match,
  type PeerMessage,
  againReady,
  cleanStamp,
  STAMPS,
} from "./sync";

/** 盤の動きが終わってから結果を出すまでの間（ミリ秒） */
const RESULT_DELAY_MS = 700;
/** 届いたスタンプを盤の上に出しておく時間 */
const STAMP_SHOW_MS = 3500;

export interface OnlineSave {
  code: string;
  token: string | null;
  /** ゲーム中なら、そのゲーム（ゲーム選択をしている間は null） */
  match: Match | null;
}

interface Props {
  code: string;
  token: string | null;
  initialMatch: Match | null;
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

/** 自分の名前の保存先（部屋を出ても残し、次に遊ぶときにも使う） */
const NAME_KEY = "kazoku-game-box:name";
function loadName(): string {
  try {
    return cleanName(localStorage.getItem(NAME_KEY));
  } catch {
    return "";
  }
}
function storeName(name: string) {
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

/** CPU が手を指すまでの間（すぐ指すと、何が起きたか追いにくいため。考えている時間を含む） */
const CPU_DELAY_MS = 700;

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
  const [match, setMatchState] = useState<Match | null>(props.initialMatch);
  const [lobby, setLobbyState] = useState<Lobby>(() =>
    props.initialMatch
      ? { gameId: props.initialMatch.session.gameId, options: props.initialMatch.session.options, hostSeat: "random" }
      : defaultLobby(),
  );
  const [message, setMessage] = useState<string | null>(null);
  /** 下のメニューで確かめている操作（部屋を出る／ゲームの途中でゲーム選択に戻る） */
  const [confirm, setConfirm] = useState<"exit" | "quit" | null>(null);
  const [lostAt, setLostAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [everConnected, setEverConnected] = useState(false);
  /** 「一人で遊ぶ」を押した（誰も来ていなくてもゲーム選択に進む） */
  const [solo, setSolo] = useState(false);
  /** 自分の名前（入力中のまま。送るときと使うときに整える） */
  const [myName, setMyName] = useState(loadName);
  /** 部屋にいる人の名前（names[人の番号]）。中継役が集めて、みんなに知らせる */
  const [memberNames, setMemberNames] = useState<string[]>([]);

  /** ゲームのあとのスタンプ（新しいものが後ろ。ゲームが変わったら消す） */
  const [stamps, setStamps] = useState<{ by: MemberId; stamp: number; key: number }[]>([]);
  /** 「もう一度」を押した人（seed のゲームのあと） */
  const [votes, setVotes] = useState<{ seed: number; members: MemberId[] }>({ seed: -1, members: [] });
  const addStamp = useCallback((by: MemberId, stamp: number) => {
    setStamps((list) => [...list.slice(-11), { by, stamp, key: Date.now() + Math.random() }]);
    sound.move();
  }, []);
  const addVote = useCallback((seed: number, by: MemberId) => {
    setVotes((v) => (v.seed !== seed ? { seed, members: [by] } : v.members.includes(by) ? v : { seed, members: [...v.members, by] }));
  }, []);

  const linkRef = useRef<OnlineLink | null>(null);
  const matchRef = useRef<Match | null>(props.initialMatch);
  const lobbyRef = useRef<Lobby>(lobby);
  const tokenRef = useRef<string | null>(props.token);
  const hubRef = useRef<MemberId | null>(null);
  const meRef = useRef<MemberId | null>(null);
  /** 自分が中継役か */
  const amHub = () => meRef.current !== null && meRef.current === hubRef.current;
  const myNameRef = useRef(cleanName(myName));
  /** 中継役：部屋にいる人の名前（names[人の番号]） */
  const namesRef = useRef<string[]>([]);

  const save = useCallback(() => {
    props.onSave({ code: props.code, token: tokenRef.current, match: matchRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  const setMatch = useCallback(
    (m: Match | null) => {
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
  const toast = useCallback((text: string) => {
    setMessage(text);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 中継役：部屋にいる人の一覧と名前を、みんなに知らせる */
  const sendRoster = useCallback(() => {
    const link = linkRef.current;
    if (!link || !amHub()) return;
    const ls = [...link.links()];
    const msg: PeerMessage = { t: "roster", members: [meRef.current!, ...ls].sort((a, b) => a - b), names: namesRef.current };
    for (const m of ls) link.send(msg, m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 中継役：その人の名前を覚えて、みんなに知らせる */
  const setNameOf = useCallback(
    (member: MemberId, name: string) => {
      const names = [...namesRef.current];
      names[member] = name;
      for (let i = 0; i < names.length; i++) names[i] ??= "";
      namesRef.current = names;
      setMemberNames(names);
      sendRoster();
    },
    [sendRoster],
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
        case "hello":
          if (shouldSendSync(progressOf(cur), msg.progress, host)) link.send({ t: "sync", match: cur! }, from);
          else if (host && !cur && !msg.progress) link.send({ t: "lobby", lobby: lobbyRef.current }, from);
          break;
        case "roster":
          if (!host && Array.isArray(msg.members)) setHubRoster([...msg.members].sort((a, b) => a - b));
          if (!host && Array.isArray(msg.names)) {
            namesRef.current = msg.names.map(cleanName);
            setMemberNames(namesRef.current);
          }
          break;
        case "name":
          if (host) setNameOf(from, cleanName(msg.name));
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
          if (host && cur && !replay(findGame(cur.session.gameId)!, cur.session).result && cur.session.seed !== m.session.seed) {
            // 中継役がすでに別のゲームを始めていたら、中継役のゲームにそろえる
            link.send({ t: "sync", match: cur }, from);
            return;
          }
          // 画面がゲーム中に切り替わるので、お知らせは出さない
          setMatch(m);
          if (host) share({ t: "start", match: m }, from);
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
            share({ t: "entry", index: cur.session.log.length, entry: msg.entry }, from);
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
      // 中継役になったら、自分の名前も一覧に入れてみんなに知らせる
      if (amHub()) setNameOf(meRef.current!, myNameRef.current);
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
        if (!amHub()) link.send({ t: "name", name: myNameRef.current }, m);
      },
      onMessage: onPeerMessage,
      onPeerGone: (m) => {
        setGone((g) => (g.includes(m) ? g : [...g, m]));
        if (amHub()) setNameOf(m, "");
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
  // 結果は、盤の動きが終わって少ししてから出す（最後の一手を見られるように）。「画面を見る」で小さくできる
  const [boardBusy, setBoardBusy] = useState(false);
  const [resultReady, setResultReady] = useState(false);
  const [resultOpen, setResultOpen] = useState(true);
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
  const started = everConnected || match !== null || solo;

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
  const lost = match !== null && started && missing.length > 0 && !result && goneInMatch === undefined && !error;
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
  useEffect(() => setStamps([]), [matchSeed]);
  /** 同じゲームでもう一度始める（中継役が、みんなの「もう一度」がそろったときに使う） */
  const startAgainRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!isHub || !match || !result || votes.seed !== match.session.seed) return;
    if (againReady(match, roster, votes.members)) startAgainRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHub, match, result, votes, rosterKey]);

  // ---- CPU の番：中継役の端末が CPU の手を考え、少し間をおいてから指す ----
  useEffect(() => {
    if (!isHub || !match || !game?.cpuAction || !replayed || replayed.result) return;
    const turn = game.getTurn(replayed.state);
    if (!cpuSeatsOf(match).includes(turn)) return;
    let timer = 0;
    // 人の手が画面に出てから考えはじめる。考えた時間も「間」に含める
    timer = window.setTimeout(() => {
      const begin = Date.now();
      const action = game.cpuAction!(replayed.state, turn, mixSeed(match.session.seed, match.session.log.length));
      timer = window.setTimeout(() => {
        const cur = matchRef.current;
        if (cur !== match) return;
        const entry: LogEntry = { kind: "action", player: turn, action };
        const r = tryAppend(game, cur.session, entry);
        if (!r.ok) return;
        setMatch({ ...cur, session: r.session });
        share({ t: "entry", index: cur.session.log.length, entry });
        if (replay(game, r.session).result) sound.end();
        else if (!game.quietAction?.(action)) sound.move();
      }, Math.max(0, CPU_DELAY_MS - (Date.now() - begin)));
    }, 50);
    return () => window.clearTimeout(timer);
  }, [isHub, match, game, replayed, setMatch, share]);

  const changeName = (text: string) => {
    setMyName(text);
    const name = cleanName(text);
    if (name === myNameRef.current) return;
    myNameRef.current = name;
    storeName(name);
    if (amHub()) setNameOf(me, name);
    else if (hubRef.current !== null) linkRef.current?.send({ t: "name", name }, hubRef.current);
  };
  /** 部屋にいる人の呼び名（自分の分は入力中のもの。名前がない人は動物の名前） */
  const namesNow = [...memberNames];
  namesNow[me] = cleanName(myName);
  const nameOfMember = (m: MemberId) => displayName(namesNow, m);

  /** あなたの名前（部屋に入ったら、待っている間もゲーム選択でも変えられる） */
  const nameField = (
    <label className="name-field">
      <span className="choice-legend">あなたの名前</span>
      <input
        className="name-input"
        type="text"
        value={myName}
        maxLength={NAME_MAX * 2}
        placeholder={DEFAULT_NAMES[me % DEFAULT_NAMES.length]}
        onChange={(e) => changeName(e.target.value)}
        onBlur={() => setMyName(cleanName(myName))}
        enterKeyHint="done"
        autoComplete="nickname"
      />
      <span className="name-note">
        {NAME_MAX}文字まで。入れないときは「{DEFAULT_NAMES[me % DEFAULT_NAMES.length]}」になります
      </span>
    </label>
  );

  const leave = () => {
    linkRef.current?.leave();
    props.onExit();
  };

  // ---- 画面：入れなかった・つないでいる ----
  if (error) {
    return (
      <section className="online-center">
        <p className="online-title">部屋に入れませんでした</p>
        <p className="online-text">{error}</p>
        <button className="btn btn-primary" onClick={props.onExit}>戻る</button>
      </section>
    );
  }
  if (hub === null) {
    return (
      <section className="online-center">
        <p className="online-text">部屋 {props.code} につないでいます…</p>
        <button className="btn btn-quiet" onClick={props.onExit}>やめる</button>
      </section>
    );
  }

  // ---- 画面：まだ誰も来ていない ----
  if (!started) {
    return (
      <section className="online-center">
        <p className="online-text">一緒に遊ぶ人に、このリンクか部屋コードを送ってください</p>
        <p className="room-code" aria-label={`部屋コード ${props.code}`}>{props.code}</p>
        <InviteButtons code={props.code} />
        <p className="online-text">{phase === "linking" ? "つないでいます…" : "誰かが入るのを待っています…"}</p>
        {nameField}
        <button className="btn btn-primary" onClick={() => setSolo(true)}>一人で遊ぶ（CPU と対戦）</button>
        <button className="btn btn-quiet" onClick={leave}>部屋を出る</button>
      </section>
    );
  }

  const mySeat = match ? seatOfMember(match, me) : null;
  const matchLabels = match && game ? seatLabels(props.labelsOf(game), match.session.names) : [];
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

  /** 今部屋にいる人でゲームを始める（みんなの画面もゲームに切り替わる） */
  const startMatch = (g: AnyGameModule, options: unknown) => {
    if (!online || !fitsPlayers(g, roster.length)) return;
    const seatCount = seatCountFor(g, roster.length);
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const seats = assignSeats(roster, lobby.hostSeat, seed, seatCount);
    const names = g.usesNames ? seatNames(seats, seats.map((_, m) => nameOfMember(m)), seatCount) : undefined;
    const m: Match = { session: makeSession(g.id, options, seed, seatCount, names), seats };
    share({ t: "start", match: m });
    setConfirm(null);
    setMatch(m);
  };

  startAgainRef.current = () => {
    const m = matchRef.current;
    const g = m ? findGame(m.session.gameId) : undefined;
    if (m && g && fitsPlayers(g, roster.length)) startMatch(g, m.session.options);
  };

  /** ゲーム中から、ゲーム選択に戻る（みんなそろって戻る） */
  const backToSelect = () => backToSetup();
  const canGoBack = online;

  const menu = (
    <div className="play-menu">
      {confirm === "exit" && !canQuit ? (
        <>
          <span>部屋を出る？</span>
          <button className="btn btn-danger btn-small" onClick={leave}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>やめる</button>
        </>
      ) : confirm === "quit" && canQuit ? (
        <>
          <span>ゲームをやめる？</span>
          <button className="btn btn-danger btn-small" onClick={() => backToSetup(true)} disabled={!online}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>続ける</button>
        </>
      ) : (
        <>
          <span className="online-status">
            <span>部屋 {props.code}</span>
            {match && game && replayed && mySeat !== null && (
              <span>
                あなたは{matchLabels[mySeat]}
                {game.getTurn(replayed.state) === mySeat && !result && online ? "（あなたの番）" : ""}
              </span>
            )}
          </span>
          {/* ゲーム中は部屋を直接出られない。まず「ゲーム選択に戻る」でゲーム選択に戻る */}
          {canQuit ? (
            <button className="btn-text" onClick={() => setConfirm("quit")} disabled={!online}>ゲーム選択に戻る</button>
          ) : canBack ? (
            <button className="btn-text" onClick={backToSelect} disabled={!canGoBack}>ゲーム選択に戻る</button>
          ) : (
            <button className="btn-text" onClick={() => setConfirm("exit")}>部屋を出る</button>
          )}
        </>
      )}
    </div>
  );

  // ---- 画面：ゲーム選択（ゲーム・席・開始オプション） ----
  if (!match) {
    const lobbyGame = findGame(lobby.gameId) ?? GAMES[0];
    const labels = props.labelsOf(lobbyGame);
    const Editor = lobbyGame.OptionsEditor;
    const count = roster.length;
    const fits = fitsPlayers(lobbyGame, count);
    const seatCount = seatCountFor(lobbyGame, count);
    // 自分の席を選べるのは、2席のゲームを2人（または1人と CPU）で遊ぶとき
    // （名前を呼び名にするゲームは、席を選んでも呼び名が変わらないので選ばない）
    const canPickSeat = fits && seatCount === 2 && count <= 2 && !lobbyGame.usesNames;
    const change = (l: Lobby) => {
      setLobby(l);
      share({ t: "lobby", lobby: l });
    };
    // 「あなたが○○」を、部屋にいる人のうち番号の小さい人を基準にした席に直す（2人までのときだけ使う。assignSeats と同じ基準）
    const iAmFirst = roster.length === 0 || roster[0] === me;
    const pickMySeat = (mySeat: number | "random"): HostSeatChoice =>
      mySeat === "random" ? "random" : ((iAmFirst ? mySeat : 1 - mySeat) as 0 | 1);
    const mySeatChoice = lobby.hostSeat === "random" ? "random" : iAmFirst ? lobby.hostSeat : 1 - lobby.hostSeat;
    const range = (g: AnyGameModule) =>
      g.minPlayers === g.maxPlayers ? `${g.minPlayers}人用` : `${g.minPlayers}〜${g.maxPlayers}人`;

    const start = () => {
      if (fits) startMatch(lobbyGame, lobby.options);
    };

    return (
      <section className="play lobby">
        <div className="lobby-body">
          <div className="lobby-members">
            <p className="online-text">
              部屋にいる人：<strong className="online-you">{count}人</strong>
              {count < 6 && "（後から入ることもできます）"}
            </p>
            <p className="online-text member-names">{roster.map(nameOfMember).join("・")}</p>
            {count < 6 && <InviteButtons code={props.code} compact />}
          </div>
          {nameField}
          <p className="online-text">どの画面から選んでも、みんなの画面に反映されます</p>


          <ChoiceGroup
            legend="ゲーム"
            choices={GAMES.map((g) => ({
              value: g.id,
              label: (
                <>
                  {g.name}
                  <span className="choice-note">{range(g)}</span>
                </>
              ),
            }))}
            value={lobby.gameId}
            onChange={(id) => change({ ...lobby, gameId: id, options: findGame(id)!.defaultOptions })}
          />

          {canPickSeat && (
            <ChoiceGroup<number | "random">
              legend={lobbyGame.seatLabel ?? "あなたのチーム"}
              choices={([0, 1, "random"] as const).map((s) => ({ value: s, label: s === "random" ? "ランダム" : labels[s] }))}
              value={mySeatChoice}
              onChange={(s) => change({ ...lobby, hostSeat: pickMySeat(s) })}
            />
          )}
          {fits && count < seatCount && (
            <p className="online-text">空いている席には CPU が入ります</p>
          )}
          {count > 2 && fits && (
            <p className="online-text">{lobbyGame.seatLabel ?? "席"}は、始めるときにランダムで決まります</p>
          )}

          {Editor && fits && (
            <Editor
              options={lobby.options}
              onChange={(o) => change({ ...lobby, options: o })}
              playerLabels={labels}
              players={count}
            />
          )}

          {!fits && (
            <p className="setup-error">
              {lobbyGame.name}は{range(lobbyGame)}のゲームです（今は{count}人）
            </p>
          )}
          <button className="btn btn-primary btn-wide" onClick={start} disabled={!online || !fits || count < 1}>
            {!online || count < 1 ? "他の人の接続を待っています…" : "始める"}
          </button>
          {everConnected && reconnecting && <p className="online-text">{reconnecting}</p>}
          {message && <p className="online-text">{message}</p>}
        </div>
        {menu}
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

  const cpuSeats = cpuSeatsOf(match);
  const labels = matchLabels.map((l, i) => (cpuSeats.includes(i) ? `${l}（CPU）` : l));
  const nameOf = nameOfMember;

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
    share({ t: "entry", index: cur.session.log.length, entry });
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
  const againCount = againPlayers.filter((m) => votes.seed === match.session.seed && votes.members.includes(m)).length;
  const againLabel = iWantAgain ? `みんなを待っています（${againCount}/${againPlayers.length}）` : "もう一度";
  const sendStamp = (stamp: number) => {
    if (!online) return;
    addStamp(me, stamp);
    share({ t: "stamp", by: me, stamp });
  };
  const voted = (m: MemberId) => votes.seed === match.session.seed && votes.members.includes(m);
  /** スタンプのボタン（結果の画面と、小さくした帯の両方で使う） */
  const stampPicker = (small: boolean) => (
    <div className={"stamp-picker" + (small ? " stamp-picker-small" : "")} aria-label="スタンプ">
      {STAMPS.map((st, i) => (
        <button key={i} className="stamp-btn" onClick={() => sendStamp(i)} disabled={!online}>
          <img src={CHARACTER_ICONS[st.icon]} alt="" />
          {st.text}
        </button>
      ))}
    </div>
  );
  /** その人の最後のスタンプ */
  const lastStamp = (m: MemberId) => [...stamps].reverse().find((x) => x.by === m);

  const won = result ? (result.winners ? result.winners.includes(seat) : result.winner === seat) : false;

  return (
    <section className="play">
      <div className="play-board">
        <Board
          state={replayed.state}
          myPlayer={seat}
          onAction={(action) => {
            append({ kind: "action", player: seat, action });
          }}
          onResign={(player) => {
            if (player === seat) append({ kind: "resign", player });
          }}
          disabled={!!result || !online || ended}
          playerLabels={labels}
          onBusyChange={setBoardBusy}
        />

        {result && !ended && resultReady && resultOpen && (
          <div className="result" role="dialog" aria-label="結果">
            {result.winners ? (
              <p className={"result-title" + (won ? ` result-p${seat % 2}` : "")}>{won ? "あなたの勝ち" : "あなたの負け"}</p>
            ) : (
              <p className={"result-title" + (result.winner === null ? "" : ` result-p${result.winner % 2}`)}>
                {result.winner === null ? "引き分け" : won ? "あなたの勝ち" : `${labels[result.winner]}の勝ち`}
              </p>
            )}
            <p className="result-reason">{result.reason}</p>
            {result.details && result.details.length > 0 && (
              <ul className="result-details">
                {result.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
            {againPlayers.length > 1 && (
              <ul className="again-list" aria-label="もう一度したい人">
                {againPlayers.map((m) => {
                  const yes = voted(m);
                  const st = lastStamp(m);
                  return (
                    <li key={m} className={yes ? "is-yes" : ""}>
                      <span className="again-name">{m === me ? "あなた" : nameOf(m)}</span>
                      <span className="again-state">{yes ? "もう一度！" : "…"}</span>
                      {st && <span className="again-stamp">「{STAMPS[st.stamp].text}」</span>}
                    </li>
                  );
                })}
              </ul>
            )}
            {againPlayers.length > 1 && <p className="again-note">みんなが「もう一度」を押すと、次のゲームが始まります</p>}
            {againPlayers.length > 1 && stampPicker(false)}
            <div className="button-row">
              <button className="btn btn-quiet" onClick={() => setResultOpen(false)}>画面を見る</button>
              <button className="btn btn-primary" onClick={rematch} disabled={!canRematch || iWantAgain}>{againLabel}</button>
            </div>
            <button className="btn-text result-back" onClick={backToSelect} disabled={!canGoBack}>ゲーム選択に戻る</button>
          </div>
        )}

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

        {lost && !ended && (
          <div className="toast toast-info" role="status">
            <p>
              {!online && reconnecting ? reconnecting : `${missing.map(nameOf).join("・")}の再接続を待っています…`}
            </p>
            <p className="toast-sub">あと {Math.max(0, Math.ceil(remainMs / 1000))} 秒</p>
          </div>
        )}

        <StampBubbles stamps={stamps} nameOf={(m) => (m === me ? "あなた" : nameOf(m))} />

        {message && (
          <div className="toast" role="alert">
            <p>{message}</p>
          </div>
        )}
      </div>
      {result && !ended && resultReady && !resultOpen && (
        <div className="result-bar" role="status">
          <button type="button" className="result-bar-title" onClick={() => setResultOpen(true)}>
            {result.winners ? (won ? "あなたの勝ち" : "あなたの負け") : result.winner === null ? "引き分け" : won ? "あなたの勝ち" : `${labels[result.winner]}の勝ち`}
            <span className="result-bar-more">結果 ›</span>
          </button>
          <button className="btn btn-primary btn-small" onClick={rematch} disabled={!canRematch || iWantAgain}>
            {iWantAgain ? `待っています ${againCount}/${againPlayers.length}` : "もう一度"}
          </button>
          {againPlayers.length > 1 && (
            <ul className="again-chips" aria-label="もう一度したい人">
              {againPlayers.map((m) => (
                <li key={m} className={voted(m) ? "is-yes" : ""}>
                  {m === me ? "あなた" : nameOf(m)}
                  <small>{voted(m) ? "もう一度！" : "…"}</small>
                </li>
              ))}
            </ul>
          )}
          {againPlayers.length > 1 && stampPicker(true)}
        </div>
      )}
      {menu}
    </section>
  );
}

/** 届いたスタンプを、盤の上に少しのあいだ出す */
function StampBubbles({ stamps, nameOf }: { stamps: { by: MemberId; stamp: number; key: number }[]; nameOf: (m: MemberId) => string }) {
  const [now, setNow] = useState(Date.now());
  const last = stamps[stamps.length - 1]?.key ?? 0;
  useEffect(() => {
    setNow(Date.now());
    if (!last) return;
    const id = window.setTimeout(() => setNow(Date.now()), STAMP_SHOW_MS + 50);
    return () => window.clearTimeout(id);
  }, [last]);
  const shown = stamps.filter((s) => now - s.key < STAMP_SHOW_MS).slice(-3);
  if (!shown.length) return null;
  return (
    <div className="stamp-bubbles" aria-live="polite">
      {shown.map((s) => (
        <div key={s.key} className="stamp-bubble">
          <img src={CHARACTER_ICONS[STAMPS[s.stamp].icon]} alt="" />
          <span>
            <small>{nameOf(s.by)}</small>
            {STAMPS[s.stamp].text}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 招待リンクを送る（共有メニュー／コピー） */
function InviteButtons({ code, compact }: { code: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/?room=${code}`;
  const text = `ファミリーゲームボックスで遊ぼう！部屋コード ${code}`;
  const canShare = typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("このリンクを送ってください", url);
    }
  }

  return (
    <div className={"invite" + (compact ? " invite-compact" : "")}>
      {!compact && <p className="invite-url">{url}</p>}
      <div className="button-row">
        {canShare && (
          <button
            className={"btn btn-primary" + (compact ? " btn-small" : "")}
            onClick={() => navigator.share({ title: "ファミリーゲームボックス", text, url }).catch(() => undefined)}
          >
            LINE などで送る
          </button>
        )}
        <button className={"btn btn-quiet" + (compact ? " btn-small" : "")} onClick={copy}>
          {copied ? "コピーしました" : "リンクをコピー"}
        </button>
      </div>
    </div>
  );
}
