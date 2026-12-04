/**
 * オンライン対戦の画面（待機 → 部屋の中の設定 → 対局 → 部屋の中の設定 …）。
 * 盤そのものはゲームモジュールの Board を使い、ここは通信と同期だけを受け持つ。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findGame, GAMES } from "../registry";
import { makeSession, replay, tryAppend, type LogEntry } from "../session";
import { sound } from "../sound";
import type { AnyGameModule } from "../types";
import { OnlineLink, type LinkPhase } from "./link";
import {
  classifyEntry,
  RECONNECT_LIMIT_MS,
  resolveHostSeat,
  seatOf,
  shouldSendSync,
  type HostSeatChoice,
  type Lobby,
  type Match,
  type PeerMessage,
} from "./sync";

export interface OnlineSave {
  code: string;
  token: string | null;
  /** 対局中なら、その対局（部屋の中の設定をしている間は null） */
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

/** 受け取った対局が、この端末で再現できるか */
export function validMatch(m: Match | null | undefined): m is Match {
  if (!m || typeof m.hostSeat !== "number" || !m.session) return false;
  const g = findGame(m.session.gameId);
  return !!g && Array.isArray(m.session.log) && !replay(g, m.session).error;
}

export function OnlinePlay(props: Props) {
  const [phase, setPhase] = useState<LinkPhase>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [peerGone, setPeerGone] = useState(false);
  const [isHost, setIsHost] = useState<boolean | null>(null);
  const [match, setMatchState] = useState<Match | null>(props.initialMatch);
  const [lobby, setLobbyState] = useState<Lobby>(() =>
    props.initialMatch
      ? { gameId: props.initialMatch.session.gameId, options: props.initialMatch.session.options, hostSeat: "random" }
      : defaultLobby(),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [lostAt, setLostAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [everConnected, setEverConnected] = useState(false);

  const linkRef = useRef<OnlineLink | null>(null);
  const matchRef = useRef<Match | null>(props.initialMatch);
  const lobbyRef = useRef<Lobby>(lobby);
  const tokenRef = useRef<string | null>(props.token);
  const hostRef = useRef(false);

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

  const toast = useCallback((text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(null), 2200);
  }, []);

  // ---- 接続 ----
  useEffect(() => {
    const progressOf = (m: Match | null) => (m ? { len: m.session.log.length, seed: m.session.seed } : null);

    const onPeerMessage = (msg: PeerMessage) => {
      const link = linkRef.current;
      if (!link) return;
      const cur = matchRef.current;
      switch (msg.t) {
        case "hello":
          if (shouldSendSync(progressOf(cur), msg.progress, hostRef.current)) link.send({ t: "sync", match: cur! });
          else if (!cur && !msg.progress && hostRef.current) link.send({ t: "lobby", lobby: lobbyRef.current });
          break;
        case "lobby":
          if (findGame(msg.lobby?.gameId)) setLobby(msg.lobby);
          break;
        case "start":
          if (validMatch(msg.match)) {
            setMatch(msg.match);
            toast("対局をはじめます");
          }
          break;
        case "setup":
          setMatch(null);
          break;
        case "sync":
          if (validMatch(msg.match)) setMatch(msg.match);
          break;
        case "need-sync":
          if (cur) link.send({ t: "sync", match: cur });
          break;
        case "entry": {
          if (!cur) {
            link.send({ t: "need-sync" });
            return;
          }
          const g = findGame(cur.session.gameId)!;
          const kind = classifyEntry(cur.session.log.length, msg.index);
          if (kind === "duplicate") return;
          if (kind === "gap") {
            link.send({ t: "need-sync" });
            return;
          }
          const r = tryAppend(g, cur.session, msg.entry);
          if (!r.ok) {
            link.send({ t: "need-sync" });
            return;
          }
          setMatch({ ...cur, session: r.session });
          if (replay(g, r.session).result) sound.end();
          else sound.move();
          break;
        }
      }
    };

    const link = new OnlineLink(props.code, props.token, {
      onWelcome: (w) => {
        tokenRef.current = w.token;
        hostRef.current = w.role === "host";
        setIsHost(w.role === "host");
        save();
      },
      onPhase: (p) => setPhase(p),
      onOpen: () => {
        setEverConnected(true);
        link.send({ t: "hello", progress: progressOf(matchRef.current) });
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

  const game = useMemo(() => (match ? findGame(match.session.gameId) : undefined), [match]);
  const replayed = useMemo(() => (game && match ? replay(game, match.session) : null), [game, match]);
  const result = replayed?.result ?? null;
  const started = everConnected || match !== null;

  // ---- 対局中の切断から 60 秒で終了 ----
  const lost = match !== null && started && phase !== "connected" && !result && !peerGone && !error;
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

  // ---- 画面：入れなかった・つないでいる ----
  if (error) {
    return (
      <section className="online-center">
        <p className="online-title">部屋に入れませんでした</p>
        <p className="online-text">{error}</p>
        <button className="btn btn-primary" onClick={props.onExit}>トップへ</button>
      </section>
    );
  }
  if (isHost === null) {
    return (
      <section className="online-center">
        <p className="online-text">部屋 {props.code} につないでいます…</p>
        <button className="btn btn-quiet" onClick={props.onExit}>やめる</button>
      </section>
    );
  }

  // ---- 画面：相手がまだ来ていない ----
  if (!started) {
    return (
      <section className="online-center">
        {isHost ? (
          <>
            <p className="online-text">相手にこのリンクか部屋コードを送ってください</p>
            <p className="room-code" aria-label={`部屋コード ${props.code}`}>{props.code}</p>
            <InviteButtons code={props.code} />
          </>
        ) : (
          <p className="room-code room-code-small">{props.code}</p>
        )}
        <p className="online-text">
          {phase === "linking" ? "相手とつないでいます…" : isHost ? "相手が入るのを待っています…" : "部屋に入っています…"}
        </p>
        <button className="btn btn-quiet" onClick={leave}>部屋を出る</button>
      </section>
    );
  }

  const menu = (
    <div className="play-menu">
      {confirmExit ? (
        <>
          <span>部屋を出てトップへ戻る？</span>
          <button className="btn btn-danger btn-small" onClick={leave}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirmExit(false)}>やめる</button>
        </>
      ) : (
        <>
          <span className="online-status">
            <span>部屋 {props.code}</span>
            {match && game && replayed && (
              <span>
                あなたは{props.labelsOf(game)[seatOf(isHost, match.hostSeat)]}
                {game.getTurn(replayed.state) === seatOf(isHost, match.hostSeat) && !result && phase === "connected"
                  ? "（あなたの番）"
                  : ""}
              </span>
            )}
          </span>
          <button className="btn-text" onClick={() => setConfirmExit(true)}>トップへ</button>
        </>
      )}
    </div>
  );

  // ---- 画面：部屋の中の設定（ゲーム・チーム・開始オプション） ----
  if (!match) {
    const lobbyGame = findGame(lobby.gameId) ?? GAMES[0];
    const labels = props.labelsOf(lobbyGame);
    const Editor = lobbyGame.OptionsEditor;
    const change = (l: Lobby) => {
      setLobby(l);
      linkRef.current?.send({ t: "lobby", lobby: l });
    };
    // 「あなたが○○」を、host 基準の席に直す
    const pickMySeat = (mySeat: number | "random"): HostSeatChoice =>
      mySeat === "random" ? "random" : ((isHost ? mySeat : 1 - mySeat) as 0 | 1);
    const mySeatChoice = lobby.hostSeat === "random" ? "random" : seatOf(isHost, lobby.hostSeat);

    const start = () => {
      const link = linkRef.current;
      if (!link || phase !== "connected") return;
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const m: Match = {
        session: makeSession(lobby.gameId, lobby.options, seed),
        hostSeat: resolveHostSeat(lobby.hostSeat, seed),
      };
      link.send({ t: "start", match: m });
      setMatch(m);
    };

    return (
      <section className="play lobby">
        <div className="lobby-body">
          <p className="online-text">どちらの画面から選んでも、相手の画面に反映されます</p>

          <fieldset className="choice-group">
            <legend>ゲーム</legend>
            {GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                className={"choice" + (g.id === lobby.gameId ? " is-selected" : "")}
                aria-pressed={g.id === lobby.gameId}
                onClick={() => change({ ...lobby, gameId: g.id, options: g.defaultOptions })}
              >
                {g.name}
              </button>
            ))}
          </fieldset>

          <fieldset className="choice-group">
            <legend>{lobbyGame.seatLabel ?? "あなたのチーム"}</legend>
            {([0, 1, "random"] as const).map((s) => (
              <button
                key={String(s)}
                type="button"
                className={"choice" + (mySeatChoice === s ? " is-selected" : "")}
                aria-pressed={mySeatChoice === s}
                onClick={() => change({ ...lobby, hostSeat: pickMySeat(s) })}
              >
                {s === "random" ? "ランダム" : labels[s]}
              </button>
            ))}
          </fieldset>

          {Editor && <Editor options={lobby.options} onChange={(o) => change({ ...lobby, options: o })} playerLabels={labels} />}

          <button className="btn btn-primary btn-wide" onClick={start} disabled={phase !== "connected"}>
            {phase === "connected" ? "はじめる" : "相手の接続を待っています…"}
          </button>
          {message && <p className="online-text">{message}</p>}
        </div>
        {menu}
      </section>
    );
  }

  // ---- 画面：対局 ----
  if (!game || !replayed) {
    return (
      <section className="online-center">
        <p className="online-text">このゲームはこの端末では遊べません。ページを読み込み直してください</p>
        <button className="btn btn-primary" onClick={leave}>トップへ</button>
      </section>
    );
  }

  const seat = seatOf(isHost, match.hostSeat);
  const labels = props.labelsOf(game);
  const Board = game.Board;
  const ended = peerGone || timedOut;

  function append(entry: LogEntry): boolean {
    const link = linkRef.current;
    const cur = matchRef.current;
    if (!link || !cur || !game || phase !== "connected") return false;
    const r = tryAppend(game, cur.session, entry);
    if (!r.ok) {
      toast(r.reason);
      sound.error();
      return false;
    }
    setMatch({ ...cur, session: r.session });
    link.send({ t: "entry", index: cur.session.log.length, entry });
    if (replay(game, r.session).result) sound.end();
    else sound.move();
    return true;
  }

  const backToSetup = () => {
    if (phase !== "connected") return;
    linkRef.current?.send({ t: "setup" });
    setMatch(null);
  };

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
          disabled={!!result || phase !== "connected" || ended}
          playerLabels={labels}
        />

        {result && !ended && (
          <div className="result" role="dialog" aria-label="対局結果">
            {result.winners ? (
              <p className={"result-title" + (result.winners.includes(seat) ? ` result-p${seat}` : "")}>
                {result.winners.includes(seat) ? "あなたの勝ち" : "あなたの負け"}
              </p>
            ) : (
              <p className={"result-title" + (result.winner === null ? "" : ` result-p${result.winner}`)}>
                {result.winner === null ? "引き分け" : result.winner === seat ? "あなたの勝ち" : `${labels[result.winner]}の勝ち`}
              </p>
            )}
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
      {menu}
    </section>
  );
}

/** 招待リンクを送る（共有メニュー／コピー） */
function InviteButtons({ code }: { code: string }) {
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
            onClick={() => navigator.share({ title: "ファミリーゲームボックス", text, url }).catch(() => undefined)}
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
