import { useEffect, useState } from "react";
import { loadName, storeName } from "./platform/name";
import { createRoom } from "./platform/online/link";
import { categoriesInUse, gamesOf } from "./platform/registry";
import { OnlinePlay, validMatch, type OnlineSave } from "./platform/online/OnlinePlay";
import type { AnyGameModule } from "./platform/types";
import { cleanName, displayName, isRoomCode, MAX_MEMBERS, NAME_MAX, type RoomSummary } from "./shared/room-protocol";

/**
 * 画面は「トップ」と「部屋（オンライン対戦）」の2つ。
 * トップでは、今遊んでいる部屋の一覧から選んで入るか、新しく部屋を作る。遊ぶゲームは部屋の中で決める。
 * 部屋にいる間は、アドレスに部屋コードを付けておく（/?room=1234）。読み込み直しても同じ部屋に戻れる。
 * 部屋コードのないアドレスで開いたら、前の部屋には入らずにトップを出す。
 */
type Screen =
  | { name: "top" }
  /** token が null なら、部屋コード（一覧・招待リンク）で新しく参加する */
  | ({ name: "room" } & OnlineSave);

// 席ごとの表示名の既定値（ゲームが playerNames を持っていればそちらを使う）
const DEFAULT_LABELS = ["先手", "後手"];
const labelsOf = (game: AnyGameModule) => game.playerNames ?? DEFAULT_LABELS;

// ---- 部屋とゲームをブラウザに保存し、リロードしても続きから遊べるようにする ----
// 保存するのは「部屋コード・再接続用の合言葉・ゲーム（開始オプション・シード・履歴・席）」だけ。状態は履歴から再現する
const SAVE_KEY = "kazoku-game-box:play";

/** アドレスの部屋コード（?room=1234） */
function roomFromUrl(): string | null {
  const code = new URLSearchParams(location.search).get("room");
  return code && isRoomCode(code) ? code : null;
}

/** アドレスを今の画面に合わせる（部屋にいる間は部屋コードを付ける） */
function setUrl(code: string | null) {
  const url = code ? `${location.pathname}?room=${code}` : location.pathname;
  if (location.pathname + location.search !== url) history.replaceState(null, "", url);
}

/** その部屋に入る（前にその部屋にいたなら、同じ人として戻る） */
function roomScreen(code: string): Screen {
  const saved = loadSaved();
  if (saved && saved.code === code) return { name: "room", ...saved };
  return { name: "room", code, token: null, match: null };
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
  const code = roomFromUrl();
  return code ? roomScreen(code) : { name: "top" };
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
  const roomCode = screen.name === "room" ? screen.code : null;
  useEffect(() => setUrl(roomCode), [roomCode]);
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
            onJoin={(code) => setScreen(roomScreen(code))}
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

/** 一覧を読み直す間隔（使用量を抑えるため、見ている間だけ読み直す） */
const ROOMS_REFRESH_MS = 10_000;

/** 今遊んでいる部屋の一覧（null は読み込み中）。画面が見えていない間は読み直さず、戻ってきたらすぐ読み直す */
function useRooms(): RoomSummary[] | null {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  useEffect(() => {
    let alive = true;
    let timer = 0;
    const load = async () => {
      try {
        const res = await fetch("/api/rooms", { cache: "no-store" });
        const body = (await res.json()) as { rooms?: RoomSummary[] };
        if (alive && Array.isArray(body.rooms)) setRooms(body.rooms);
      } catch {
        if (alive) setRooms((r) => r ?? []);
      }
    };
    const stop = () => window.clearInterval(timer);
    const start = () => {
      stop();
      void load();
      timer = window.setInterval(load, ROOMS_REFRESH_MS);
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return rooms;
}

function TopScreen({ onCreate, onJoin }: { onCreate: () => Promise<void>; onJoin: (code: string) => void }) {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rooms = useRooms();
  /** あなたの名前（入力中のまま。保存するときに整える。部屋に入るときに使い、部屋の中では変えない） */
  const [name, setName] = useState(loadName);
  return (
    <section className="top">
      <h1 className="wordmark">ファミリーゲームボックス</h1>
      <p className="top-lead">家族で一緒に遊ぶ、小さなゲームの詰め合わせ。それぞれのスマホから、オンラインで遊べます。</p>

      <div className="top-block">
        <label className="name-field">
          <span className="setup-heading">あなたの名前</span>
          <input
            className="name-input"
            type="text"
            value={name}
            maxLength={NAME_MAX * 2}
            placeholder="なまえ"
            onChange={(e) => {
              setName(e.target.value);
              storeName(e.target.value);
            }}
            onBlur={() => setName(cleanName(name))}
            enterKeyHint="done"
            autoComplete="nickname"
          />
          <span className="name-note">
            {NAME_MAX}文字まで。部屋に入る前に入れてください。入れないときは、部屋に入った順に「豆柴」「こねこ」などになります
          </span>
        </label>
      </div>

      <div className="top-block">
        <h2 className="setup-heading">遊んでいる部屋</h2>
        {rooms === null ? (
          <p className="setup-note">さがしています…</p>
        ) : rooms.length === 0 ? (
          <p className="setup-note">今は誰も遊んでいません。下の「部屋を作る」で始めてください。</p>
        ) : (
          <>
            <p className="setup-note">入りたい部屋を選んでください。</p>
            <ul className="room-list">
              {rooms.map((r) => {
                const names: string[] = [];
                for (const m of r.members) names[m.member] = m.name;
                const full = r.members.length >= MAX_MEMBERS;
                return (
                  <li key={r.code}>
                    <button className="room-item" onClick={() => onJoin(r.code)} disabled={full}>
                      <span className="room-item-code">部屋 {r.code}</span>
                      <span className="room-item-names">{r.members.map((m) => displayName(names, m.member)).join("・")}</span>
                      <span className="room-item-count">{full ? "満員" : `${r.members.length}人`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <div className="top-block">
        <h2 className="setup-heading">部屋を作る</h2>
        <p className="setup-note">新しい部屋を作ると、すぐにゲームを選べます。一人なら CPU と対戦、あとから入ってきた人とはそのまま一緒に遊べます。</p>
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

      <h2 className="games-heading">遊べるゲーム</h2>
      {categoriesInUse().map((c) => (
        <details key={c.id} className="games-category" open={c.id === "classic"}>
          <summary>
            {c.name}
            <span className="games-count">{gamesOf(c.id).length}こ</span>
          </summary>
          <ul className="games">
            {gamesOf(c.id).map((g) => (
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
        </details>
      ))}
    </section>
  );
}
