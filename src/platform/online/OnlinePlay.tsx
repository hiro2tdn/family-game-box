/**
 * オンライン対戦の画面（待機 → 接続 → 対局 → 終了）。
 * 盤そのものはゲームモジュールの Board を使い、ここは通信と同期だけを受け持つ。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findGame } from "../registry";
import { makeSession, replay, tryAppend, type LogEntry, type Session } from "../session";
import { sound } from "../sound";
import type { AnyGameModule } from "../types";
import { OnlineLink, type LinkPhase } from "./link";
import { classifyEntry, RECONNECT_LIMIT_MS, shouldSendSync, type PeerMessage } from "./sync";

export interface OnlineSave {
  code: string;
  token: string | null;
  session: Session | null;
}

interface Props {
  code: string;
  token: string | null;
  initialSession: Session | null;
  /** 保存（リロード後に再開するため） */
  onSave: (save: OnlineSave) => void;
  /** トップへ戻る */
  onExit: () => void;
  labelsOf: (game: AnyGameModule) => string[];
}

const DEFAULT_GAME_MISSING = "このゲームはこの端末では遊べません。ページを読み込み直してください";

export function OnlinePlay(props: Props) {
  const [phase, setPhase] = useState<LinkPhase>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [peerGone, setPeerGone] = useState(false);
  const [seat, setSeat] = useState<number | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [session, setSessionState] = useState<Session | null>(props.initialSession);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [lostAt, setLostAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [everConnected, setEverConnected] = useState(false);
  // 対局前の設定（先手など）が決まって、対局が始まっているか。指し手が1つでもあれば始まっている
  const [readyFlag, setReadyFlag] = useState(false);
  const [pendingOptions, setPendingOptions] = useState<unknown>(props.initialSession?.options);

  const linkRef = useRef<OnlineLink | null>(null);
  const sessionRef = useRef<Session | null>(props.initialSession);
  const tokenRef = useRef<string | null>(props.token);
  const hostRef = useRef(false);

  const save = useCallback(() => {
    props.onSave({ code: props.code, token: tokenRef.current, session: sessionRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  const setSession = useCallback(
    (s: Session) => {
      sessionRef.current = s;
      setSessionState(s);
      save();
    },
    [save],
  );

  const game = useMemo(() => (session ? findGame(session.gameId) : undefined), [session]);

  // ---- 接続 ----
  useEffect(() => {
    const showToast = (text: string) => {
      setMessage(text);
      window.setTimeout(() => setMessage(null), 2200);
    };

    const onPeerMessage = (msg: PeerMessage) => {
      const link = linkRef.current;
      const cur = sessionRef.current;
      if (!link || !cur) return;
      const g = findGame(cur.gameId);
      if (!g) return;
      switch (msg.t) {
        case "hello":
          if (shouldSendSync({ len: cur.log.length, seed: cur.seed }, { len: msg.len, seed: msg.seed }, hostRef.current)) {
            link.send({ t: "sync", session: cur });
          }
          break;
        case "entry": {
          const kind = classifyEntry(cur.log.length, msg.index);
          if (kind === "duplicate") return;
          if (kind === "gap") {
            link.send({ t: "need-sync" });
            return;
          }
          const r = tryAppend(g, cur, msg.entry);
          if (!r.ok) {
            link.send({ t: "need-sync" });
            return;
          }
          setSession(r.session);
          if (replay(g, r.session).result) sound.end();
          else sound.move();
          break;
        }
        case "need-sync":
          link.send({ t: "sync", session: cur });
          break;
        case "sync": {
          const sg = findGame(msg.session?.gameId);
          if (sg && Array.isArray(msg.session.log) && !replay(sg, msg.session).error) setSession(msg.session);
          break;
        }
        case "options":
          setPendingOptions(msg.options);
          break;
        case "start":
          setSession(makeSession(cur.gameId, msg.options, msg.seed));
          setPendingOptions(msg.options);
          setReadyFlag(true);
          showToast("対局をはじめます");
          break;
        case "setup":
          setReadyFlag(false);
          setPendingOptions(cur.options);
          break;
      }
    };

    const link = new OnlineLink(props.code, props.token, {
      onWelcome: (w) => {
        tokenRef.current = w.token;
        hostRef.current = w.role === "host";
        setIsHost(w.role === "host");
        setSeat(w.seat);
        const cur = sessionRef.current;
        if (!cur || cur.gameId !== w.room.gameId) {
          setSession(makeSession(w.room.gameId, w.room.options, w.room.seed));
          setPendingOptions(w.room.options);
        } else save();
      },
      onPhase: (p) => setPhase(p),
      onOpen: () => {
        setEverConnected(true);
        const cur = sessionRef.current;
        if (cur) link.send({ t: "hello", len: cur.log.length, seed: cur.seed });
      },
      onMessage: onPeerMessage,
      onPeerGone: () => setPeerGone(true),
      onError: (text) => setError(text),
    });
    linkRef.current = link;
    link.start();
    return () => link.close();
    // 部屋コードが変わらない限り、つなぎ直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.code]);

  const replayed = useMemo(() => (game && session ? replay(game, session) : null), [game, session]);
  const result = replayed?.result ?? null;
  const started = everConnected || (session?.log.length ?? 0) > 0;
  const ready = readyFlag || (session?.log.length ?? 0) > 0;

  // ---- 切断から 60 秒で終了 ----
  const lost = started && phase !== "connected" && !result && !peerGone && !error;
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

  const leave = () => {
    linkRef.current?.leave();
    props.onExit();
  };

  // ---- 画面 ----
  if (error) {
    return (
      <section className="online-center">
        <p className="online-title">部屋に入れませんでした</p>
        <p className="online-text">{error}</p>
        <button className="btn btn-primary" onClick={props.onExit}>トップへ</button>
      </section>
    );
  }

  if (!game || !session || !replayed || seat === null) {
    if (session && !findGame(session.gameId)) {
      return (
        <section className="online-center">
          <p className="online-text">{DEFAULT_GAME_MISSING}</p>
          <button className="btn btn-primary" onClick={props.onExit}>トップへ</button>
        </section>
      );
    }
    return (
      <section className="online-center">
        <p className="online-text">部屋 {props.code} につないでいます…</p>
        <button className="btn btn-quiet" onClick={leave}>やめる</button>
      </section>
    );
  }

  const labels = props.labelsOf(game);
  const myLabel = labels[seat];

  // 相手がまだ来ていない（対局前）
  if (!started) {
    return (
      <section className="online-center">
        {isHost ? (
          <>
            <p className="online-text">相手にこのリンクか部屋コードを送ってください</p>
            <p className="room-code" aria-label={`部屋コード ${props.code}`}>{props.code}</p>
            <InviteButtons code={props.code} gameName={game.name} />
            <p className="online-text">
              {phase === "linking" ? "相手が入りました。つないでいます…" : "相手が入るのを待っています…"}
            </p>
          </>
        ) : (
          <>
            <p className="room-code room-code-small">{props.code}</p>
            <p className="online-text">{phase === "linking" ? "相手とつないでいます…" : "部屋に入っています…"}</p>
          </>
        )}
        <p className="online-text online-you">あなたは「{myLabel}」チームです</p>
        <button className="btn btn-quiet" onClick={leave}>部屋を出る</button>
      </section>
    );
  }

  const Board = game.Board;
  const turn = game.getTurn(replayed.state);

  function handleAction(action: unknown) {
    const link = linkRef.current;
    const cur = sessionRef.current;
    if (!link || !cur || !game || phase !== "connected") return;
    const entry: LogEntry = { kind: "action", player: seat!, action };
    const r = tryAppend(game, cur, entry);
    if (!r.ok) {
      setMessage(r.reason);
      sound.error();
      window.setTimeout(() => setMessage(null), 2200);
      return;
    }
    setSession(r.session);
    link.send({ t: "entry", index: cur.log.length, entry });
    if (replay(game, r.session).result) sound.end();
    else sound.move();
  }

  function handleResign(player: number) {
    const link = linkRef.current;
    const cur = sessionRef.current;
    if (!link || !cur || !game || player !== seat || phase !== "connected") return;
    const entry: LogEntry = { kind: "resign", player };
    const r = tryAppend(game, cur, entry);
    if (!r.ok) return;
    setSession(r.session);
    link.send({ t: "entry", index: cur.log.length, entry });
    sound.end();
  }

  /** もう一局：対局前の設定に戻る（相手の画面も戻る） */
  function backToSetup() {
    const link = linkRef.current;
    const cur = sessionRef.current;
    if (!link || !cur || phase !== "connected") return;
    link.send({ t: "setup" });
    setPendingOptions(cur.options);
    setReadyFlag(false);
  }

  function changeOptions(options: unknown) {
    setPendingOptions(options);
    linkRef.current?.send({ t: "options", options });
  }

  function startGame() {
    const link = linkRef.current;
    const cur = sessionRef.current;
    if (!link || !cur || phase !== "connected") return;
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const options = pendingOptions ?? cur.options;
    link.send({ t: "start", seed, options });
    setSession(makeSession(cur.gameId, options, seed));
    setReadyFlag(true);
  }

  const Editor = game.OptionsEditor;

  const ended = peerGone || timedOut;

  return (
    <section className="play">
      <div className="play-board">
        <Board
          state={replayed.state}
          myPlayer={seat}
          onAction={handleAction}
          onResign={handleResign}
          disabled={!!result || phase !== "connected" || ended || !ready}
          playerLabels={labels}
        />

        {!ready && !ended && (
          <div className="result setup-panel" role="dialog" aria-label="対局前の設定">
            {Editor ? (
              <Editor options={pendingOptions ?? session.options} onChange={changeOptions} playerLabels={labels} />
            ) : (
              <p className="result-title">対局をはじめます</p>
            )}
            <p className="result-reason">どちらの画面から選んでも、相手の画面に反映されます</p>
            <div className="button-row">
              <button className="btn btn-primary" onClick={startGame} disabled={phase !== "connected"}>
                はじめる
              </button>
            </div>
          </div>
        )}

        {ready && result && !ended && (
          <div className="result" role="dialog" aria-label="対局結果">
            <p className={"result-title" + (result.winner === null ? "" : ` result-p${result.winner}`)}>
              {result.winner === null ? "引き分け" : result.winner === seat ? "あなたの勝ち" : `${labels[result.winner]}の勝ち`}
            </p>
            <p className="result-reason">{result.reason}</p>
            <div className="button-row">
              <button className="btn btn-quiet" onClick={leave}>トップへ</button>
              <button className="btn btn-primary" onClick={backToSetup} disabled={phase !== "connected"}>もう一局</button>
            </div>
          </div>
        )}

        {ended && (
          <div className="result" role="dialog" aria-label="対局終了">
            <p className="result-title">対局終了</p>
            <p className="result-reason">
              {peerGone ? "相手が部屋を出ました" : "相手との接続が戻らなかったため、対局を終わりにしました"}
            </p>
            <div className="button-row">
              <button className="btn btn-primary" onClick={leave}>トップへ</button>
            </div>
          </div>
        )}

        {lost && !ended && (
          <div className="toast toast-info" role="status">
            <p>{phase === "connecting" ? "通信がとぎれました。つなぎ直しています…" : "再接続を待っています…"}</p>
            <p className="toast-sub">あと {Math.max(0, Math.ceil(remainMs / 1000))} 秒</p>
          </div>
        )}

        {message && (
          <div className="toast" role="alert">
            <p>{message}</p>
          </div>
        )}
      </div>

      <div className="play-menu">
        {confirmExit ? (
          <>
            <span>対局をやめてトップへ戻る？</span>
            <button className="btn btn-danger btn-small" onClick={leave}>はい</button>
            <button className="btn btn-quiet btn-small" onClick={() => setConfirmExit(false)}>やめる</button>
          </>
        ) : (
          <>
            <span className="online-status">
              <span>部屋 {props.code}</span>
              <span>
                あなたは{myLabel}
                {ready && turn === seat && !result && phase === "connected" ? "（あなたの番）" : ""}
              </span>
            </span>
            <button className="btn-text" onClick={() => setConfirmExit(true)}>トップへ</button>
          </>
        )}
      </div>
    </section>
  );
}

/** 招待リンクを送る（共有メニュー／コピー） */
function InviteButtons({ code, gameName }: { code: string; gameName: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/?room=${code}`;
  const text = `${gameName}で対戦しよう！部屋コード ${code}`;
  const canShare = typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("このリンクを相手に送ってください", url);
    }
  }

  return (
    <div className="invite">
      <p className="invite-url">{url}</p>
      <div className="button-row">
        {canShare && (
          <button
            className="btn btn-primary"
            onClick={() => navigator.share({ title: gameName, text, url }).catch(() => undefined)}
          >
            LINE などで送る
          </button>
        )}
        <button className="btn btn-quiet" onClick={copy}>
          {copied ? "コピーしました" : "リンクをコピー"}
        </button>
      </div>
    </div>
  );
}
