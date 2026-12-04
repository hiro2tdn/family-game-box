import { useMemo, useState } from "react";
import { GAMES } from "./platform/registry";
import { newSession, replay, tryAppend, type Session } from "./platform/session";
import { sound } from "./platform/sound";
import type { AnyGameModule } from "./platform/types";

type Screen =
  | { name: "top" }
  | { name: "setup"; game: AnyGameModule; options: unknown }
  | { name: "play"; game: AnyGameModule; session: Session };

// 席ごとの表示名（部屋成立時にランダムで先手・後手を決める処理はフェーズ2で追加）
const PLAYER_LABELS = ["先手", "後手"];

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "top" });
  return (
    <div className="app">
      <header className="app-header">
        <h1 onClick={() => setScreen({ name: "top" })}>かぞくゲームボックス</h1>
      </header>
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
            onBack={() => setScreen({ name: "top" })}
          />
        )}
        {screen.name === "play" && (
          <PlayScreen
            key={screen.session.seed}
            game={screen.game}
            initial={screen.session}
            onRematch={(options) => setScreen({ name: "play", game: screen.game, session: newSession(screen.game, options) })}
            onExit={() => setScreen({ name: "top" })}
          />
        )}
      </main>
    </div>
  );
}

function TopScreen({ onPick }: { onPick: (game: AnyGameModule) => void }) {
  return (
    <section className="screen">
      <h2>あそぶゲームをえらぶ</h2>
      <div className="game-list">
        {GAMES.map((g) => (
          <button key={g.id} className="game-card" onClick={() => onPick(g)}>
            <strong>{g.name}</strong>
            <span>{g.description}</span>
            <em>1台で交互に遊ぶ（ローカル対戦）</em>
          </button>
        ))}
      </div>
      <h2>部屋コードで参加する</h2>
      <div className="join-box">
        <input inputMode="numeric" maxLength={4} placeholder="4桁の部屋コード" disabled />
        <button disabled>参加</button>
      </div>
      <p className="note">オンライン対戦（部屋の作成・参加）はフェーズ2で対応します。</p>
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
  return (
    <section className="screen">
      <h2>{game.name}</h2>
      <p>{game.description}</p>
      {Editor && <Editor options={props.options} onChange={props.onChange} playerLabels={PLAYER_LABELS} />}
      <div className="button-row">
        <button className="secondary" onClick={props.onBack}>もどる</button>
        <button className="primary" onClick={props.onStart}>はじめる</button>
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
  const [confirmResign, setConfirmResign] = useState(false);
  const replayed = useMemo(() => replay(game, session), [game, session]);
  const { state, result } = replayed;
  const turn = game.getTurn(state);
  const Board = game.Board;

  function handleAction(action: unknown) {
    // ローカル対戦では、いまの手番のプレイヤーの手として扱う
    const r = tryAppend(game, session, { kind: "action", player: turn, action });
    if (!r.ok) {
      setMessage(r.reason);
      sound.error();
      return;
    }
    setMessage(null);
    setSession(r.session);
    if (replay(game, r.session).result) sound.end();
    else sound.move();
  }

  function resign() {
    const r = tryAppend(game, session, { kind: "resign", player: turn });
    if (r.ok) {
      setSession(r.session);
      sound.end();
    }
    setConfirmResign(false);
  }

  return (
    <section className="screen play">
      <div className={"turn-banner" + (result ? " finished" : "")}>
        {result ? "対局終了" : `${PLAYER_LABELS[turn]}の手番`}
      </div>
      <Board state={state} myPlayer={null} onAction={handleAction} disabled={!!result} playerLabels={PLAYER_LABELS} />
      {message && <p className="error">{message}</p>}
      {!result && (
        <div className="button-row">
          {confirmResign ? (
            <>
              <span>{PLAYER_LABELS[turn]}が投了しますか？</span>
              <button className="secondary" onClick={() => setConfirmResign(false)}>やめる</button>
              <button className="danger" onClick={resign}>投了する</button>
            </>
          ) : (
            <button className="secondary" onClick={() => setConfirmResign(true)}>投了</button>
          )}
        </div>
      )}
      {result && (
        <div className="result-panel">
          <h2>
            {result.winner === null ? "引き分け" : `${PLAYER_LABELS[result.winner]}の勝ち！`}
          </h2>
          <p>{result.reason}</p>
          <div className="button-row">
            <button className="secondary" onClick={props.onExit}>トップへ</button>
            <button className="primary" onClick={() => props.onRematch(session.options)}>もう一局</button>
          </div>
        </div>
      )}
    </section>
  );
}
