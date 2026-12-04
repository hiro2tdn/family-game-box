import { useState } from "react";
import { createRoom } from "./platform/online/link";
import { GAMES } from "./platform/registry";
import { OnlinePlay, validMatch, type OnlineSave } from "./platform/online/OnlinePlay";
import type { AnyGameModule } from "./platform/types";
import { isRoomCode } from "./shared/room-protocol";

/**
 * 画面は「トップ」と「部屋（オンライン対戦）」の2つ。
 * 遊ぶゲーム・チーム・先手は、部屋に2人そろってから部屋の中で決める。
 */
type Screen =
  | { name: "top" }
  /** token が null なら、部屋コード（招待リンク）で新しく参加する */
  | ({ name: "room" } & OnlineSave);

// 席ごとの表示名の既定値（ゲームが playerNames を持っていればそちらを使う）
const DEFAULT_LABELS = ["先手", "後手"];
const labelsOf = (game: AnyGameModule) => game.playerNames ?? DEFAULT_LABELS;

// ---- 部屋と対局をブラウザに保存し、リロードしても続きから遊べるようにする ----
// 保存するのは「部屋コード・再接続用の合言葉・対局（開始オプション・シード・履歴・席）」だけ。局面は履歴から再現する
const SAVE_KEY = "kazoku-game-box:play";

/** 招待リンク（?room=1234）で開かれたら、その部屋コード */
function roomFromUrl(): string | null {
  const code = new URLSearchParams(location.search).get("room");
  if (!code || !isRoomCode(code)) return null;
  // リロードで入り直しにならないよう、アドレス欄からは消しておく
  history.replaceState(null, "", location.pathname);
  return code;
}

function loadSaved(): OnlineSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { kind?: string } & Partial<OnlineSave>;
    if (saved.kind !== "online" || typeof saved.code !== "string" || !isRoomCode(saved.code)) return null;
    return { code: saved.code, token: saved.token ?? null, match: validMatch(saved.match) };
  } catch {
    return null;
  }
}

function loadInitialScreen(): Screen {
  const invited = roomFromUrl();
  const saved = loadSaved();
  if (invited) {
    // 同じ部屋に入っていた（自分で作った部屋のリンクを開いた等）なら、その役割のまま戻る
    if (saved && saved.code === invited) return { name: "room", ...saved };
    return { name: "room", code: invited, token: null, match: null };
  }
  return saved ? { name: "room", ...saved } : { name: "top" };
}

function save(saved: OnlineSave | null) {
  try {
    if (saved) localStorage.setItem(SAVE_KEY, JSON.stringify({ kind: "online", ...saved }));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    /* 保存できなくても遊べるので無視 */
  }
}

export function App() {
  const [screen, setScreen] = useState<Screen>(loadInitialScreen);
  const goTop = () => {
    save(null);
    setScreen({ name: "top" });
  };
  return (
    <div className={"app" + (screen.name === "room" ? " is-playing" : "")}>
      <main className="app-main">
        {screen.name === "top" && (
          <TopScreen
            onCreate={async () => {
              const room = await createRoom();
              setScreen({ name: "room", code: room.code, token: room.token, match: null });
            }}
            onJoin={(code) => setScreen({ name: "room", code, token: null, match: null })}
          />
        )}
        {screen.name === "room" && (
          <OnlinePlay
            key={screen.code}
            code={screen.code}
            token={screen.token}
            initialMatch={screen.match}
            onSave={(s) => save(s)}
            onExit={goTop}
            labelsOf={labelsOf}
          />
        )}
      </main>
    </div>
  );
}

function TopScreen({ onCreate, onJoin }: { onCreate: () => Promise<void>; onJoin: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = isRoomCode(code);
  return (
    <section className="top">
      <h1 className="wordmark">ファミリーゲームボックス</h1>
      <p className="top-lead">家族でいっしょに遊ぶ、小さなゲームの詰め合わせ。それぞれのスマホから、オンラインで遊べます。</p>

      <div className="top-block">
        <h2 className="setup-heading">部屋を作る</h2>
        <p className="setup-note">部屋を作ったら、相手にリンクを送ります。ひとりで遊ぶときは、部屋を作って「ひとりで遊ぶ」を押すと CPU と対戦できます。遊ぶゲームは部屋の中で選びます。</p>
        <button
          className="btn btn-primary btn-wide"
          disabled={creating}
          onClick={async () => {
            setCreating(true);
            setError(null);
            try {
              await onCreate();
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

      <div className="top-block">
        <label className="setup-heading" htmlFor="room-code">
          部屋に入る
        </label>
        <p className="setup-note">届いたリンクを開くか、4桁の部屋コードを入れてください。</p>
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
          <button type="submit" disabled={!ready}>入る</button>
        </form>
      </div>

      <h2 className="games-heading">遊べるゲーム</h2>
      <ul className="games">
        {GAMES.map((g) => (
          <li key={g.id} className="game-guide">
            <p className="game-guide-name">{g.name}</p>
            <p className="game-guide-desc">{g.description}</p>
            {g.howToPlay && (
              <details className="game-guide-rules">
                <summary>遊び方</summary>
                <ul>
                  {g.howToPlay.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
