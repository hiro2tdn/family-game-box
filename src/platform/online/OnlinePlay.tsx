/**
 * 部屋に入ってからの画面（ゲーム選択 ⇄ ゲーム中）。トップとの行き来は App.tsx。画面は一度に1つずつしか移らない（ゲーム中からトップへは直接行かない）。
 * 盤そのものはゲームモジュールの Board を使い、ここは通信と同期だけを受け持つ。
 *
 * 部屋には4人まで入れる。部屋の人はみんな同じ画面で、同じことができる（部屋を作った人も、あとから入った人も同じ）。
 * 部屋のサーバーがゲームの判定役（src/worker/hub.ts）。ゲームを始めるのも、操作が正しいかを確かめるのもサーバーで、
 * スマホは操作などをサーバーに送り、サーバーから届いたものに合わせる。ゲームは、サーバーが作った自分の見え方（MatchView）が届く
 * （乱数の種や、ほかの人の手札などは届かない）。自分の操作も、サーバーから届いた見え方で画面に出る。
 *
 * 部屋にいる人が席の数より少ないゲーム（一人で遊ぶときなど）は、空いた席を CPU が受け持つ。CPU の手はサーバーが考える。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LiveChannel } from "../live";
import type { Look } from "../../shared/avatar";
import type { MemberId } from "../../shared/room-protocol";
import { useBrowserBack } from "../back";
import { reloadForUpdate } from "../build";
import { roomUrl } from "../family";
import { loadColor, loadLook, loadName, storeColor, storeLook, storeName } from "../name";
import { DEFAULT_GAME, findGame } from "../registry";
import { sound } from "../sound";
import type { AnyGameModule } from "../types";
import { useReconnectWait, useResultTiming, useToast } from "./hooks";
import { OnlineLink, type LinkPhase } from "./link";
import { LobbyScreen } from "./LobbyScreen";
import { LookEditor } from "./LookEditor";
import { MatchScreen } from "./MatchScreen";
import { MenuBar, StampBadge, StampPicker, type Confirm, type StampEntry } from "./parts";
import { createServerHandler, validMatch } from "./peer";
import {
  cleanName,
  nameWarning,
  displayName,
  playersOf,
  seatLabels,
  seatOfMember,
  type ClientMessage,
  type Lobby,
  type MatchView,
  type ReadyState,
  type Votes,
  isColor,
  resolveColor,
  cleanLive,
} from "./sync";

export interface OnlineSave {
  code: string;
  token: string | null;
  /** ゲーム中なら、そのゲーム（自分の見え方。ゲーム選択をしている間は null） */
  match: MatchView | null;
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

const defaultLobby = (): Lobby => ({ gameId: DEFAULT_GAME.id, options: DEFAULT_GAME.defaultOptions, hostSeat: "random" });


export function OnlinePlay(props: Props) {
  const [phase, setPhase] = useState<LinkPhase>("connecting");
  const [error, setError] = useState<string | null>(null);
  /** 部屋での自分の番号（部屋に入るまでは null） */
  const [me, setMe] = useState<MemberId | null>(null);
  /** 部屋のサーバーから届いた、今部屋につながっている人の一覧（自分を含む） */
  const [serverRoster, setServerRoster] = useState<MemberId[]>([]);
  /** 「部屋を出る」で部屋を出た人 */
  const [gone, setGone] = useState<MemberId[]>([]);
  const [initialMatch] = useState(() => validMatch(props.initialMatch));
  const [match, setMatchState] = useState<MatchView | null>(initialMatch);
  const [lobby, setLobbyState] = useState<Lobby>(() =>
    initialMatch
      ? { gameId: initialMatch.gameId, options: initialMatch.options, hostSeat: "random", cpuLevel: initialMatch.cpuLevel }
      : defaultLobby(),
  );
  /** 短いお知らせ */
  const { message, toast } = useToast();
  /** 下のメニューで確かめている操作（部屋を出る／ゲームの途中で準備に戻る） */
  const [confirm, setConfirm] = useState<Confirm>(null);
  /** ゲーム中に「遊び方」を開いているゲーム（id）。別のゲームになったら閉じる */
  const [guideId, setGuideId] = useState<number | null>(null);
  const [everConnected, setEverConnected] = useState(false);
  /** 自分の名前（ゲーム選択で入れる。入力中のまま。送るときに整える） */
  const [myName, setMyName] = useState(loadName);
  /** 自分のほしい色（ゲーム選択で選ぶ。ほかの人が使っていたら、部屋のサーバーが空いている色にする） */
  const [myColorWant, setMyColorWant] = useState(loadColor);
  /** 自分の見た目（ゲーム選択で作る） */
  const [myLook, setMyLook] = useState(loadLook);
  /** 見た目を作る画面を開いている */
  const [lookOpen, setLookOpen] = useState(false);
  /** 部屋にいる人の見た目（looks[人の番号]。届いていない人は null） */
  const [memberLooks, setMemberLooks] = useState<(Look | null)[]>([]);
  /** 部屋にいる人の名前（names[人の番号]）。部屋のサーバーが集めて、みんなに知らせる */
  const [memberNames, setMemberNames] = useState<string[]>([]);
  /** 部屋にいる人の色（colors[人の番号]。決まっていない人は -1）。部屋のサーバーが決めて、みんなに知らせる */
  const [memberColors, setMemberColors] = useState<number[]>([]);
  /** スマホやブラウザの「戻る」で行うこと。下のメニューの「‹」の戻るボタンと同じ（画面ごとに下で決める） */
  const backRef = useRef<() => void>(() => {});
  useBrowserBack(roomUrl(props.code), () => backRef.current());

  /** スタンプ（ゲームの前・あと。新しいものが後ろ。ゲームが変わったら消す） */
  const [stamps, setStamps] = useState<StampEntry[]>([]);
  /** 「もう一度」を押した人（id のゲームのあと） */
  const [votes, setVotes] = useState<Votes>({ id: -1, members: [] });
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
  const addVote = useCallback((id: number, by: MemberId) => {
    setVotes((v) => (v.id !== id ? { id, members: [by] } : v.members.includes(by) ? v : { id, members: [...v.members, by] }));
  }, []);

  /** ゲーム中の様子（live）を受け取る部品（src/platform/live.ts） */
  const liveListeners = useRef(new Set<(seat: number, data: unknown) => void>());
  const linkRef = useRef<OnlineLink | null>(null);
  const matchRef = useRef<MatchView | null>(initialMatch);
  const lobbyRef = useRef<Lobby>(lobby);
  const tokenRef = useRef<string | null>(props.token);
  const meRef = useRef<MemberId | null>(null);
  const myNameRef = useRef(cleanName(myName));
  const myColorRef = useRef(myColorWant);
  const myLookRef = useRef(myLook);
  /** 部屋にいる人の名前（names[人の番号]。お知らせに使う） */
  const namesRef = useRef<string[]>([]);

  const save = useCallback(() => {
    props.onSave({ code: props.code, token: tokenRef.current, match: matchRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  const setMatch = useCallback(
    (m: MatchView | null) => {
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

  /** 部屋のサーバーへ送る */
  const share = useCallback((msg: ClientMessage) => {
    linkRef.current?.send(msg);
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
        const clean = cleanLive(data);
        if (!cur || clean === undefined) return;
        share({ t: "live", id: cur.id, data: clean });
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

  /**
   * 部屋のサーバーが決めた自分の色を、自分のほしい色にする（ブラウザには残さない）。ほかの人が使っている色を
   * ほしがり続けないように
   */
  const adoptMyColor = useCallback((c: number | undefined) => {
    if (!isColor(c) || c === myColorRef.current) return;
    myColorRef.current = c;
    setMyColorWant(c);
  }, []);

  // ---- 接続 ----
  useEffect(() => {
    const handler = createServerHandler({
      linkRef,
      matchRef,
      meRef,
      namesRef,
      liveListeners,
      setRoster: (members) => setServerRoster((prev) => (prev.join(",") === members.join(",") ? prev : members)),
      setProfiles: (names, colors, looks) => {
        namesRef.current = names;
        setMemberNames(names);
        setMemberColors(colors);
        setMemberLooks(looks);
        if (meRef.current !== null) adoptMyColor(colors[meRef.current]);
      },
      addGone: (m) => setGone((g) => (g.includes(m) ? g : [...g, m])),
      setLobby,
      setMatch,
      setReady,
      setVotes,
      toast,
      addStamp,
      addVote,
    });

    const link = new OnlineLink(props.code, props.token, {
      onWelcome: (w) => {
        tokenRef.current = w.token;
        meRef.current = w.member;
        setMe(w.member);
        setEverConnected(true);
        save();
        // 自分の名前・色・見た目をサーバーに知らせる（つなぎ直したときも）
        link.send({ t: "name", name: myNameRef.current, color: myColorRef.current, look: myLookRef.current });
      },
      onPhase: (p) => setPhase(p),
      onMessage: handler.onMessage,
      onError: (reason, text) => {
        if (reason === "version" && reloadForUpdate()) return;
        setError(text);
      },
    });
    linkRef.current = link;
    link.start();
    return () => {
      link.close();
      handler.dispose();
    };
    // 部屋コードが変わらない限り、つなぎ直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  const game = useMemo(() => (match ? findGame(match.gameId) : undefined), [match]);
  const result = match?.result ?? null;
  const resultKey = result ? `${match?.id}:${match?.step}` : "";
  const resultTiming = useResultTiming(resultKey);

  /** 部屋のサーバーとつながっている */
  const online = phase === "connected" && me !== null;
  /** 今部屋でつながっている人（自分を含む。つながっていなければ分からないので空） */
  const roster: MemberId[] = online ? serverRoster : [];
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
  const reconnecting = online ? null : "通信が途切れました。つなぎ直しています…";

  // ---- ゲーム中の切断・退室 ----
  const players = match ? playersOf(match) : [];
  const goneInMatch = match && !result ? players.find((m) => gone.includes(m) && m !== me) : undefined;
  const missing = match ? players.filter((m) => m !== me && !roster.includes(m)) : [];
  const lost = match !== null && missing.length > 0 && !result && goneInMatch === undefined && !error;
  const remainMs = useReconnectWait(lost);
  const timedOut = lost && remainMs <= 0;

  // ---- ゲームのあと：スタンプと「もう一度」 ----
  const matchId = match?.id ?? -1;
  useEffect(() => {
    setStamps([]);
    setLookOpen(false);
    setReady({ key: "", members: [] });
  }, [matchId, setReady]);

  /** 部屋にいる人の呼び名（名前がない人は動物の名前） */
  const namesNow = [...memberNames];
  if (me !== null) namesNow[me] = cleanName(myName);
  const nameOfMember = (m: MemberId) => displayName(namesNow, m);
  /** 部屋にいる人の色（サーバーが決めたもの。自分の色がまだ届いていなければ、ほしい色を空いている色に直したもの） */
  const colorOfMember = (m: MemberId): number => {
    if (isColor(memberColors[m])) return memberColors[m];
    if (m !== me) return -1;
    return resolveColor(myColorWant, roster.filter((x) => x !== me).map((x) => memberColors[x]).filter(isColor));
  };

  const lookOfMember = (m: MemberId): Look | null => (m === me ? myLook : (memberLooks[m] ?? null));

  /** 自分の見た目を変えた：ブラウザに残し、サーバーに伝える */
  const updateLook = (look: Look) => {
    setMyLook(look);
    storeLook(look);
    myLookRef.current = look;
    share({ t: "name", name: myNameRef.current, color: myColorRef.current, look });
  };

  /** ゲーム選択で、自分の名前・色を変えた：ブラウザに残し、サーバーに伝える（サーバーがみんなに知らせる） */
  const updateMe = (name: string, color: number) => {
    setMyName(name);
    setMyColorWant(color);
    storeName(name);
    storeColor(color);
    myNameRef.current = cleanName(name);
    myColorRef.current = color;
    share({ t: "name", name: myNameRef.current, color });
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
  if (me === null) {
    return (
      <section className="online-center">
        <p className="online-text">部屋につないでいます…</p>
        <button className="btn btn-quiet" onClick={props.onExit}>トップに戻る</button>
      </section>
    );
  }

  const mySeat = match ? seatOfMember(match, me) : null;
  // 呼び名は遊ぶ席の数だけ（4人まで遊べるゲームを2人で遊ぶときは2つ）
  const matchLabels = match && game ? seatLabels(props.labelsOf(game), match.names).slice(0, match.players) : [];
  /** ゲームをやめられるとき（自分が参加していて、まだ勝負がついていない） */
  const canQuit = match !== null && mySeat !== null && !!game && !result && goneInMatch === undefined && !timedOut;
  /** ゲームした人は、下のメニューからゲームの準備に戻る（ゲームの画面からは部屋を出られない）。勝負がつく前は canQuit で確かめてから */
  const canBack = match !== null && mySeat !== null && !canQuit;

  /** ゲームの準備に戻る（みんなそろって、そのゲームの説明と設定のページに戻る）。ゲームの途中なら by で誰がやめたかを伝える */
  const backToSetup = (quit = false) => {
    if (!online) return;
    share(quit ? { t: "setup", quit: true } : { t: "setup" });
    setConfirm(null);
    setMatch(null);
    // ゲームの一覧ではなく、遊んでいたゲームのページ（人数などの設定と「準備OK」）に戻る
    setPickView("detail");
  };

  /** ゲーム中から、ゲームの準備に戻る（みんなそろって戻る） */
  const backToSelect = () => backToSetup();
  const canGoBack = online;

  /** 下のメニューの「‹」の戻るボタン。どの画面でも1つだけで、1つ前の画面に戻る（docs/spec/screens.md の 2.7）。
   *  ゲーム中は部屋を直接出られない。まずゲームの準備（そのゲームのページ）に戻る */
  const back: { label: string; run: () => void; disabled: boolean } = canQuit
    ? { label: "準備に戻る", run: () => setConfirm("quit"), disabled: !online }
    : canBack
      ? { label: "準備に戻る", run: backToSelect, disabled: !canGoBack }
      : !match && pickView === "detail"
        ? { label: "ゲーム選択に戻る", run: () => setPickView("list"), disabled: false }
        : { label: "部屋を出る", run: () => setConfirm("exit"), disabled: false };
  // スマホの「戻る」：開いている確かめや欄があれば閉じる。なければ「‹」の戻るボタンと同じ
  const guideOpen = match !== null && guideId === match.id;
  backRef.current = () => {
    if (lookOpen) setLookOpen(false);
    else if (confirm) setConfirm(null);
    else if (guideOpen) setGuideId(null);
    else if (!back.disabled) back.run();
  };

  /** ゲームの途中で、同じゲーム・同じ設定で最初からやり直す（確かめてから。みんなの画面もやり直しになる） */
  const restartMatch = () => {
    setConfirm(null);
    // 始めるのはサーバー（同じゲーム・同じ設定で、新しい種）
    if (match && canQuit && online) share({ t: "start", restartOf: match.id });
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
      guide={match && game && mySeat !== null ? { open: guideOpen, onToggle: () => setGuideId(guideOpen ? null : match.id) } : undefined}
      forward={forward}
    />
  );
  const menu = menuBar();

  // ---- スタンプ（ゲームのページと結果。出すスタンプは場面ごとに別） ----
  const sendStamp = (stamp: number) => {
    if (!online) return;
    addStamp(me, stamp);
    share({ t: "stamp", stamp });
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
      <>
      <LobbyScreen
        code={props.code}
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
          share({ t: "ready", key });
        }}
        onStartAlone={() => share({ t: "start" })}
        pickView={pickView}
        onPickView={setPickView}
        myName={myName}
        memberColors={memberColors}
        nameOf={nameOfMember}
        colorOf={colorOfMember}
        lookOf={lookOfMember}
        onEditLook={() => setLookOpen(true)}
        onUpdateMe={updateMe}
        onNameDone={() => setMyName(nameWarning(myName) ? myName : cleanName(myName))}
        menuBar={menuBar}
        stampPicker={stampPicker}
        stampBadge={stampBadge}
      />
      {lookOpen && <LookEditor look={myLook} color={`var(--color${colorOfMember(me)})`} onChange={updateLook} onClose={() => setLookOpen(false)} />}
      </>
    );
  }

  // ---- 画面：ゲーム ----
  if (!game) {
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

  /** 自分の席の操作をサーバーに送る（ルールで確かめた結果の見え方が届く。だめなら理由が届く） */
  const act = (action: unknown) => {
    const cur = matchRef.current;
    if (!cur || !online || cur.result) return;
    share({ t: "act", id: cur.id, step: cur.step, action });
  };
  const resign = () => {
    const cur = matchRef.current;
    if (!cur || !online || cur.result) return;
    share({ t: "resign", id: cur.id });
  };

  return (
    <MatchScreen
      game={game}
      match={match}
      result={result}
      seat={seat}
      labels={matchLabels}
      me={me}
      nameOf={nameOfMember}
      colorOf={colorOfMember}
      lookOf={lookOfMember}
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
        addVote(match.id, me);
        share({ t: "again", id: match.id });
      }}
      onAction={act}
      onResign={resign}
      resultTiming={resultTiming}
      liveChannel={liveChannel}
      guideOpen={guideOpen}
      onCloseGuide={() => setGuideId(null)}
      onAskRestart={() => setConfirm("restart")}
      onBackToSelect={backToSelect}
      canGoBack={canGoBack}
      menuBar={menuBar}
      stampPicker={stampPicker}
      stampBadge={stampBadge}
    />
  );
}
