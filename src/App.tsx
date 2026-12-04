import { useEffect, useMemo, useState } from "react";
import { isRoomCode } from "./shared/room-protocol";
import { createRoom } from "./platform/online/link";
import { OnlinePlay, type OnlineSave } from "./platform/online/OnlinePlay";
import { findGame, GAMES } from "./platform/registry";
import { newSession, replay, tryAppend, type Session } from "./platform/session";
import { sound } from "./platform/sound";
import type { AnyGameModule } from "./platform/types";

type Screen =
  | { name: "top" }
  | { name: "setup"; game: AnyGameModule; options: unknown }
  | { name: "play"; game: AnyGameModule; session: Session }
  /** オンライン対戦。token が null なら部屋コードで新しく参加する */
  | { name: "online"; code: string; token: string | null; session: Session | null };

// 席ごとの表示名の既定値（ゲームが playerNames を持っていればそちらを使う）
const DEFAULT_LABELS = ["先手", "後手"];
const labelsOf = (game: AnyGameModule) => game.playerNames ?? DEFAULT_LABELS;

// ---- 対局中の状態をブラウザに保存し、リロードしても続きから遊べるようにする ----
// 保存するのは「ゲームid＋セッション（開始オプション・シード・履歴）」だけ。局面は履歴から再現する。
// オンライン対戦では、部屋コードと再接続用の合言葉（token）も保存する
const SAVE_KEY = "kazoku-game-box:play";

type Saved = { kind: "local"; session: Session } | ({ kind: "online" } & OnlineSave);

const validSession = (session: Session | null | undefined): session is Session => {
  const game = session ? findGame(session.gameId) : undefined;
  return !!game && !!session && Array.isArray(session.log) && !replay(game, session).error;
};

/** 招待リンク（?room=1234）で開かれたら、その部屋コード */
function roomFromUrl(): string | null {
  const code = new URLSearchParams(location.search).get("room");
  if (!code || !isRoomCode(code)) return null;
  // リロードで入り直しにならないよう、アドレス欄からは消しておく
  history.replaceState(null, "", location.pathname);
  return code;
}

function loadSavedScreen(): Screen {
  const invited = roomFromUrl();
  const saved = loadSaved();
  if (invited) {
    // 同じ部屋に入っていた（自分で作った部屋のリンクを開いた等）なら、その役割のまま戻る
    if (saved.name === "online" && saved.code === invited) return saved;
    return { name: "online", code: invited, token: null, session: null };
  }
  return saved;
}

function loadSaved(): Screen {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { name: "top" };
    const parsed = JSON.parse(raw) as Saved | Session;
    // 以前の形式（セッションだけを保存していた）
    const saved: Saved = "kind" in parsed ? parsed : { kind: "local", session: parsed };
    if (saved.kind === "online") {
      if (!isRoomCode(saved.code)) return { name: "top" };
      return { name: "online", code: saved.code, token: saved.token, session: validSession(saved.session) ? saved.session : null };
    }
    if (!validSession(saved.session)) return { name: "top" };
    return { name: "play", game: findGame(saved.session.gameId)!, session: saved.session };
  } catch {
    return { name: "top" };
  }
}

function save(saved: Saved | null) {
  try {
    if (saved) localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

const saveSession = (session: Session) => save({ kind: "local", session });

export function App() {
  const [screen, setScreen] = useState<Screen>(loadSavedScreen);
  const goTop = () => {
    save(null);
    setScreen({ name: "top" });
  };
  return (
    <div className={"app" + (screen.name === "play" || screen.name === "online" ? " is-playing" : "")}>
      {/* 対局中はヘッダを出さない（対面の両側から見るので、盤と持ち駒欄だけにする） */}
      {screen.name === "setup" && (
        <header className="app-bar">
          <button className="app-bar-home" onClick={goTop}>
            ファミリーゲームボックス
          </button>
          <span className="app-bar-game">{screen.game.name}</span>
        </header>
      )}
      <main className="app-main">
        {screen.name === "top" && (
          <TopScreen
            onPick={(game) => setScreen({ name: "setup", game, options: game.defaultOptions })}
            onJoin={(code) => setScreen({ name: "online", code, token: null, session: null })}
          />
        )}
        {screen.name === "setup" && (
          <SetupScreen
            game={screen.game}
            options={screen.options}
            onChange={(options) => setScreen({ ...screen, options })}
            onStart={() => setScreen({ name: "play", game: screen.game, session: newSession(screen.game, screen.options) })}
            onCreateRoom={async () => {
              // 先手などの設定は、部屋に2人そろってから決める
              const room = await createRoom(screen.game.id, screen.game.defaultOptions);
              setScreen({ name: "online", code: room.code, token: room.token, session: null });
            }}
            onBack={goTop}
          />
        )}
        {screen.name === "play" && (
          <PlayScreen
            key={screen.session.seed}
            game={screen.game}
            initial={screen.session}
            onRematch={(options) => setScreen({ name: "play", game: screen.game, session: newSession(screen.game, options) })}
            onExit={goTop}
          />
        )}
        {screen.name === "online" && (
          <OnlinePlay
            key={screen.code}
            code={screen.code}
            token={screen.token}
            initialSession={screen.session}
            onSave={(s) => save({ kind: "online", ...s })}
            onExit={goTop}
            labelsOf={labelsOf}
          />
        )}
      </main>
    </div>
  );
}

function TopScreen({ onPick, onJoin }: { onPick: (game: AnyGameModule) => void; onJoin: (code: string) => void }) {
  const [code, setCode] = useState("");
  const ready = isRoomCode(code);
  return (
    <section className="top">
      <h1 className="wordmark">ファミリーゲームボックス</h1>
      <p className="top-lead">家族でいっしょに遊ぶ、小さなゲームの詰め合わせ。</p>

      <div className="game-list">
        {GAMES.map((g) => (
          <button key={g.id} className="game-card" onClick={() => onPick(g)}>
            <span className="game-card-name">{g.name}</span>
            <span className="game-card-desc">{g.description}</span>
            <span className="game-card-foot">
              <span className="game-card-mode">1台でも、オンラインでも</span>
              <span className="game-card-play">あそぶ</span>
            </span>
          </button>
        ))}
      </div>

      <div className="join">
        <label className="join-label" htmlFor="room-code">
          部屋コードで参加
        </label>
        <form
          className="join-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) onJoin(code);
          }}
        >
          <input
            id="room-code"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="0000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          />
          <button type="submit" disabled={!ready}>参加する</button>
        </form>
        <p className="join-note">部屋を作った人から、4桁の部屋コードを教えてもらってください。</p>
      </div>
    </section>
  );
}

function SetupScreen(props: {
  game: AnyGameModule;
  options: unknown;
  onChange: (o: unknown) => void;
  onStart: () => void;
  onCreateRoom: () => Promise<void>;
  onBack: () => void;
}) {
  const { game } = props;
  const Editor = game.OptionsEditor;
  const PLAYER_LABELS = labelsOf(game);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="setup">
      <p className="setup-desc">{game.description}</p>

      <div className="setup-block">
        <h2 className="setup-heading">この端末で、向かい合って遊ぶ</h2>
        {Editor && <Editor options={props.options} onChange={props.onChange} playerLabels={PLAYER_LABELS} />}
        <button className="btn btn-primary btn-wide" onClick={props.onStart}>
          はじめる
        </button>
      </div>

      <div className="setup-block">
        <h2 className="setup-heading">オンラインで遊ぶ</h2>
        <p className="setup-note">部屋を作って、相手にリンクを送ります。先手は2人そろってから決めます。</p>
        <button
          className="btn btn-primary btn-wide"
          disabled={creating}
          onClick={async () => {
            setCreating(true);
            setError(null);
            try {
              await props.onCreateRoom();
            } catch (e) {
              setError(e instanceof Error ? e.message : "部屋を作れませんでした");
              setCreating(false);
            }
          }}
        >
          {creating ? "部屋を作っています…" : "部屋を作る"}
        </button>
        {error && <p className="setup-error" role="alert">{error}</p>}
      </div>

      <div className="button-row">
        <button className="btn btn-quiet" onClick={props.onBack}>もどる</button>
      </div>
    </section>
  );
}

function PlayScreen(props: {
  game: AnyGameModule;
  initial: Session;
  onRematch: (options: unknown) => void;
  onExit: () => void;
}) {
  const { game } = props;
  const [session, setSession] = useState(props.initial);
  const [message, setMessage] = useState<string | null>(null);
  // 対局の途中で「はじめから」「トップへ」を押したときの確認
  const [confirm, setConfirm] = useState<null | "restart" | "exit">(null);
  const replayed = useMemo(() => replay(game, session), [game, session]);
  // 指すたびに保存（リロード後はここから再開）
  useEffect(() => saveSession(session), [session]);
  const { state, result } = replayed;
  const turn = game.getTurn(state);
  const Board = game.Board;
  const PLAYER_LABELS = labelsOf(game);

  function handleAction(action: unknown) {
    // ローカル対戦では、いまの手番のプレイヤーの手として扱う
    const r = tryAppend(game, session, { kind: "action", player: turn, action });
    if (!r.ok) {
      setMessage(r.reason);
      sound.error();
      window.setTimeout(() => setMessage(null), 2200);
      return;
    }
    setMessage(null);
    setSession(r.session);
    if (replay(game, r.session).result) sound.end();
    else sound.move();
  }

  function resign(player: number) {
    const r = tryAppend(game, session, { kind: "resign", player });
    if (r.ok) {
      setSession(r.session);
      sound.end();
    }
  }

  return (
    <section className="play">
      {/* 手番はゲーム画面が盤の両側に出す（対面で遊ぶ人の両方から読めるように） */}

      <div className="play-board">
        <Board
          state={state}
          myPlayer={null}
          onAction={handleAction}
          onResign={resign}
          disabled={!!result}
          playerLabels={PLAYER_LABELS}
        />
        {result && (
          <div className="result" role="dialog" aria-label="対局結果">
            <p className={"result-title" + (result.winner === null ? "" : ` result-p${result.winner}`)}>
              {result.winner === null ? "引き分け" : `${PLAYER_LABELS[result.winner]}の勝ち`}
            </p>
            <p className="result-reason">{result.reason}</p>
            <div className="button-row">
              <button className="btn btn-quiet" onClick={props.onExit}>トップへ</button>
              <button className="btn btn-primary" onClick={() => props.onRematch(session.options)}>もう一局</button>
            </div>
          </div>
        )}
        {message && (
          <div className="toast" role="alert">
            <p className="is-far" aria-hidden>{message}</p>
            <p>{message}</p>
          </div>
        )}
      </div>

      {/* 対局の途中でやめる・やり直す（手前側だけに置く） */}
      {!result && (
        <div className="play-menu">
          {confirm ? (
            <>
              <span>{confirm === "restart" ? "はじめからやり直す？" : "対局をやめてトップへ戻る？"}</span>
              <button
                className="btn btn-danger btn-small"
                onClick={() => (confirm === "restart" ? props.onRematch(session.options) : props.onExit())}
              >
                はい
              </button>
              <button className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>やめる</button>
            </>
          ) : (
            <>
              <button className="btn-text" onClick={() => setConfirm("exit")}>トップへ</button>
              <button className="btn-text" onClick={() => setConfirm("restart")}>はじめから</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
