import { lazy, Suspense, useEffect, useState } from "react";
import { leaveBrowserBack } from "./platform/back";
import { loadOrReload } from "./platform/lazy";
import { apiFetch, familyKey, hasKey, keyLongEnough, rememberKey, roomFromUrl, roomUrl } from "./platform/family";
import type { OnlineSave } from "./platform/online/OnlinePlay";
import type { AnyGameModule } from "./platform/types";
import { KEY_MAX, KEY_MIN, normalizeKey } from "./shared/family";
import { loadName, storeName } from "./platform/name";
import { cleanName, isRoomCode, NAME_MAX, nameWarning } from "./shared/room-protocol";

/**
 * 画面は「トップ」と「部屋（オンライン対戦）」の2つ。部屋は合言葉ごとに1つ（同じ合言葉の人どうしが同じ部屋。部屋コードは出さない）。
 * トップは名前と合言葉を入れるところ。入れると、すぐその合言葉の部屋（ゲーム選択）に入る。
 * 合言葉を一度入れたスマホは、サイトを開くとすぐ部屋に入る（src/platform/family.ts）。
 * 「部屋を出る」で出ると、名前と合言葉の画面に戻る（合言葉を変えれば別の部屋に入る）。読み込み直したら、同じ部屋に同じ人として戻る。
 */
type Screen =
  | { name: "top" }
  /** token が null なら、新しく参加する */
  | ({ name: "room" } & SavedRoom);

/** 保存してある部屋。ゲーム（match）は確かめる前のまま（確かめるのは部屋の画面。ゲームの一覧を読んでから） */
type SavedRoom = Omit<OnlineSave, "match"> & { match: unknown };

/**
 * 部屋に入ってからの画面（ゲームを全部含むので大きい）は、あとから読む。
 * トップを出したあと、空いた時間に先に読んでおく（部屋に入るときに待たないように）
 */
// 先読みと表示で同じ読み込みを使う（別々に読むと、1回目が見つからなかったときに2回目が読みに行ってしまう）
let onlinePlayLoad: ReturnType<typeof loadOnlinePlayOnce> | null = null;
const loadOnlinePlayOnce = () => loadOrReload(() => import("./platform/online/OnlinePlay"));
const loadOnlinePlay = () => (onlinePlayLoad ??= loadOnlinePlayOnce());
const OnlinePlay = lazy(() => loadOnlinePlay().then((m) => ({ default: m.OnlinePlay })));
function preloadOnlinePlay() {
  const run = () => void loadOnlinePlay().catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 500);
}

// 席ごとの表示名の既定値（ゲームが playerNames を持っていればそちらを使う）
const DEFAULT_LABELS = ["先手", "後手"];
const labelsOf = (game: AnyGameModule) => game.playerNames ?? DEFAULT_LABELS;

// ---- 部屋とゲームをブラウザに保存し、リロードしても続きから遊べるようにする ----
// 保存するのは「部屋コード・再接続用の合言葉・ゲーム（開始オプション・シード・履歴・席）」だけ。状態は履歴から再現する
const SAVE_KEY = "kazoku-game-box:play";

/** アドレスを今の画面に合わせる */
function setUrl(code: string | null) {
  const url = code ? roomUrl(code) : location.pathname;
  if (location.pathname + location.search !== url) history.replaceState(null, "", url);
}

/**
 * 前にいた部屋から抜ける（別の部屋に入るとき。部屋コードのあったころの部屋など）。
 * 「部屋を出る」を押さずにアプリを閉じた人が、前の部屋に残ったままにならないように
 */
function leavePrevious(nextCode: string) {
  const saved = loadSaved();
  if (saved && saved.code !== nextCode) leaveSaved();
}

/** 保存してある部屋から抜けて、保存を消す（合言葉を変える前に呼ぶ。今の合言葉の部屋から抜ける） */
function leaveSaved() {
  const saved = loadSaved();
  if (!saved) return;
  save(null);
  if (!saved.token) return;
  void apiFetch(`/api/rooms/${saved.code}/leave`, {
    method: "POST",
    body: JSON.stringify({ token: saved.token }),
    keepalive: true,
  }).catch(() => {
    /* 抜けられなくても、前の部屋はしばらくして片付く */
  });
}

/** その部屋に入る（前にその部屋にいたなら、同じ人として戻る。別の部屋にいたなら、そこから抜ける） */
function roomScreen(code: string): Screen {
  leavePrevious(code);
  const saved = loadSaved();
  if (saved && saved.code === code) return { name: "room", ...saved };
  return { name: "room", code, token: null, match: null };
}

function loadSaved(): SavedRoom | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { kind?: string } & Partial<OnlineSave>;
    if (saved.kind !== "online" || typeof saved.code !== "string" || !isRoomCode(saved.code)) return null;
    return { code: saved.code, token: saved.token ?? null, match: saved.match ?? null };
  } catch {
    return null;
  }
}

/** 合言葉を入れてあれば、すぐその部屋に入る */
function loadInitialScreen(): Screen {
  return hasKey() ? roomScreen(roomFromUrl()) : { name: "top" };
}

/** 合言葉を覚える。前と違う合言葉なら別の部屋なので、前の部屋から抜けておく */
function changeKey(key: string) {
  if (normalizeKey(familyKey() ?? "") !== normalizeKey(key)) leaveSaved();
  rememberKey(key.trim());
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
  useEffect(preloadOnlinePlay, []);
  const goTop = () => {
    save(null);
    leaveBrowserBack();
    setScreen({ name: "top" });
  };
  return (
    <div className={"app" + (screen.name === "room" ? " is-playing" : "")}>
      <main className="app-main">
        {screen.name === "top" && (
          <TopScreen onEnter={() => setScreen(roomScreen(roomFromUrl()))} />
        )}
        {screen.name === "room" && (
          <Suspense fallback={<p className="setup-note">読み込んでいます…</p>}>
            <OnlinePlay
              key={screen.code}
              code={screen.code}
              token={screen.token}
              initialMatch={screen.match}
              onSave={(s) => save(s)}
              onExit={goTop}
              labelsOf={labelsOf}
            />
          </Suspense>
        )}
      </main>
    </div>
  );
}

/** トップ：名前と合言葉を聞く（はじめて開いたとき・部屋を出たあと） */
function TopScreen({ onEnter }: { onEnter: () => void }) {
  return (
    <section className="top">
      <h1 className="wordmark">ファミリーゲームボックス</h1>
      <p className="top-lead">小さなゲームの詰め合わせ。それぞれのスマホから、オンラインで一緒に遊べます。</p>
      <KeyForm onOk={onEnter} />
    </section>
  );
}

/**
 * 名前と合言葉を入れて入る（このスマホが覚えて、そのままその合言葉の部屋のゲーム選択へ）。
 * 合言葉は前に入れたものを最初から入れておく。名前は入れなくてもよい（あとからゲーム選択でも変えられる）
 */
function KeyForm({ onOk }: { onOk: () => void }) {
  const [name, setName] = useState(loadName);
  const [key, setKey] = useState(() => familyKey() ?? "");
  // 使えない言葉の入った名前は、注意を出して、直すまで入れない（消さずに残して、どこがだめかわかるように）
  const warn = nameWarning(name);
  const ok = keyLongEnough(key) && !warn;
  return (
    <form
      className="top-block"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        storeName(name);
        changeKey(key);
        onOk();
      }}
    >
      <h2 className="setup-heading">はじめに</h2>
      <p className="setup-note">名前と合言葉を入れてください。同じ合言葉の人どうしで遊べます。一度入れると、このスマホが覚えます。</p>
      <label className="key-label" htmlFor="top-name">
        名前
      </label>
      <input
        id="top-name"
        className="name-input"
        type="text"
        value={name}
        maxLength={NAME_MAX * 2}
        placeholder={`${NAME_MAX}文字まで（なくてもよい）`}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => setName(warn ? name : cleanName(name))}
        autoComplete="nickname"
        enterKeyHint="next"
        aria-invalid={warn ? true : undefined}
      />
      {warn && (
        <p className="setup-note name-warn" role="alert">
          {warn}
        </p>
      )}
      <label className="key-label" htmlFor="top-key">
        合言葉
      </label>
      <input
        id="top-key"
        className="name-input key-input"
        type="text"
        value={key}
        maxLength={KEY_MAX}
        onChange={(e) => setKey(e.target.value)}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="go"
      />
      <p className="setup-note key-hint">{KEY_MIN}文字以上。ほかの人に当てられにくい言葉に</p>
      <button className="btn btn-primary btn-wide" type="submit" disabled={!ok}>
        部屋に入る
      </button>
    </form>
  );
}
