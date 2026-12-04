import { useEffect, useMemo, useState } from "react";
import { findGame, GAMES } from "./platform/registry";
import { newSession, replay, tryAppend, type Session } from "./platform/session";
import { sound } from "./platform/sound";
import type { AnyGameModule } from "./platform/types";

type Screen =
  | { name: "top" }
  | { name: "setup"; game: AnyGameModule; options: unknown }
  | { name: "play"; game: AnyGameModule; session: Session };

// 席ごとの表示名の既定値（ゲームが playerNames を持っていればそちらを使う）
// 部屋成立時にランダムで先手・後手を決める処理はフェーズ2で追加
const DEFAULT_LABELS = ["先手", "後手"];
const labelsOf = (game: AnyGameModule) => game.playerNames ?? DEFAULT_LABELS;

// ---- 対局中の状態をブラウザに保存し、リロードしても続きから遊べるようにする ----
// 保存するのは「ゲームid＋セッション（開始オプション・シード・履歴）」だけ。局面は履歴から再現する
const SAVE_KEY = "kazoku-game-box:play";

function loadSavedScreen(): Screen {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { name: "top" };
    const session = JSON.parse(raw) as Session;
    const game = findGame(session.gameId);
    if (!game || !Array.isArray(session.log) || replay(game, session).error) return { name: "top" };
    return { name: "play", game, session };
  } catch {
    return { name: "top" };
  }
}

function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SAVE_KEY, JSON.stringify(session));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

export function App() {
  const [screen, setScreen] = useState<Screen>(loadSavedScreen);
  const goTop = () => {
    saveSession(null);
    setScreen({ name: "top" });
  };
  return (
    <div className={"app" + (screen.name === "play" ? " is-playing" : "")}>
      {/* 対局中はヘッダを出さない（対面の両側から見るので、盤と持ち駒欄だけにする） */}
      {screen.name === "setup" && (
        <header className="app-bar">
          <button className="app-bar-home" onClick={goTop}>
            かぞくゲームボックス
          </button>
          <span className="app-bar-game">{screen.game.name}</span>
        </header>
      )}
      <main className="app-main">
        {screen.name === "top" && (
          <TopScreen
            onPick={(game) =>
              setScreen(
                game.OptionsEditor
                  ? { name: "setup", game, options: game.defaultOptions }
                  : { name: "play", game, session: newSession(game, game.defaultOptions) },
              )
            }
          />
        )}
        {screen.name === "setup" && (
          <SetupScreen
            game={screen.game}
            options={screen.options}
            onChange={(options) => setScreen({ ...screen, options })}
            onStart={() => setScreen({ name: "play", game: screen.game, session: newSession(screen.game, screen.options) })}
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
      </main>
    </div>
  );
}

function TopScreen({ onPick }: { onPick: (game: AnyGameModule) => void }) {
  return (
    <section className="top">
      <h1 className="wordmark">
        <span>かぞく</span>
        <span>ゲームボックス</span>
      </h1>
      <p className="top-lead">家族でいっしょに遊ぶ、小さなゲームの詰め合わせ。</p>

      <div className="game-list">
        {GAMES.map((g) => (
          <button key={g.id} className="game-card" onClick={() => onPick(g)}>
            <span className="game-card-name">{g.name}</span>
            <span className="game-card-desc">{g.description}</span>
            <span className="game-card-foot">
              <span className="game-card-mode">1台をふたりで交互に</span>
              <span className="game-card-play">あそぶ</span>
            </span>
          </button>
        ))}
      </div>

      <div className="join">
        <label className="join-label" htmlFor="room-code">
          部屋コードで参加
        </label>
        <div className="join-row">
          <input id="room-code" inputMode="numeric" maxLength={4} placeholder="0000" disabled />
          <button disabled>参加する</button>
        </div>
        <p className="join-note">オンライン対戦は準備中です。</p>
      </div>
    </section>
  );
}

function SetupScreen(props: {
  game: AnyGameModule;
  options: unknown;
  onChange: (o: unknown) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const { game } = props;
  const Editor = game.OptionsEditor;
  const PLAYER_LABELS = labelsOf(game);
  return (
    <section className="setup">
      <p className="setup-desc">{game.description}</p>
      {Editor && <Editor options={props.options} onChange={props.onChange} playerLabels={PLAYER_LABELS} />}
      <div className="button-row">
        <button className="btn btn-quiet" onClick={props.onBack}>もどる</button>
        <button className="btn btn-primary" onClick={props.onStart}>はじめる</button>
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
