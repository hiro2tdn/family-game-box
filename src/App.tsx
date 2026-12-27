import { lazy, Suspense, useEffect, useState, type CSSProperties } from "react";
import { leaveBrowserBack } from "./platform/back";
import { loadOrReload } from "./platform/lazy";
import { apiFetch, createRoom, rememberedRoom, rememberRoom, roomFromUrl, roomUrl } from "./platform/family";
import type { OnlineSave } from "./platform/online/OnlinePlay";
import type { AnyGameModule } from "./platform/types";
import { CODE_LENGTH, normalizeCode } from "./shared/family";
import { loadLook, loadName, storeLook, storeName } from "./platform/name";
import { LookButton, LookEditor, NO_COLOR } from "./platform/ui/LookEditor";
import { cleanName, isRoomCode, NAME_MAX, nameWarning } from "./shared/room-protocol";

/**
 * 画面は「トップ」と「部屋（オンライン対戦）」の2つ。部屋はアプリが作り、6文字の部屋コードで分ける（docs/spec/online.md の 2.9）。
 * トップは名前を入れて「部屋を作る」か、部屋コードを入れて「部屋に入る」ところ。
 * 招待リンク（/?room=K7M2QX）を開くと、すぐその部屋（ゲーム選択）に入る。一度入った部屋はスマホが覚えて、
 * サイトを開くとすぐその部屋に入る（src/platform/family.ts）。
 * 「部屋を出る」で出ると、トップに戻る。読み込み直したら、同じ部屋に同じ人として戻る。
 */
type Screen =
  /** last：前にいた部屋コード（部屋を出たあと、入れる欄に入れておく） */
  | { name: "top"; last?: string }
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

/** 保存してある部屋から抜けて、保存を消す（別の部屋に入る前に呼ぶ） */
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
  rememberRoom(code);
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

/** 招待リンクで開いたらその部屋に、前に入った部屋があればその部屋に、すぐ入る */
function loadInitialScreen(): Screen {
  const code = roomFromUrl() ?? rememberedRoom();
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
  useEffect(preloadOnlinePlay, []);
  const goTop = () => {
    save(null);
    rememberRoom(null);
    leaveBrowserBack();
    setScreen({ name: "top", last: roomCode ?? "" });
  };
  return (
    <div className={"app" + (screen.name === "room" ? " is-playing" : "")}>
      <main className="app-main">
        {screen.name === "top" && (
          <TopScreen last={screen.last ?? ""} onEnter={(code) => setScreen(roomScreen(code))} />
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

/** トップの上に並べる、ゲームの画面の絵（public/previews/<id>.webp） */
const TOP_SHOTS = ["pairs", "connect", "inuneko", "reversi", "chess"];

/** トップ：名前を聞いて、部屋を作るか、部屋コードで入る（はじめて開いたとき・部屋を出たあと） */
function TopScreen({ last, onEnter }: { last: string; onEnter: (code: string) => void }) {
  return (
    <section className="top">
      <div className="top-hero">
        <h1 className="wordmark">ファミリーゲームボックス</h1>
        <p className="top-lead">小さなゲームの詰め合わせ。それぞれのスマホから、オンラインで一緒に遊べます。</p>
        <div className="top-shots" aria-hidden>
          {TOP_SHOTS.map((id, i) => (
            <img
              key={id}
              src={`/previews/${id}.webp`}
              alt=""
              width={88}
              height={118}
              style={{ "--r": `${(i - 2) * 6}deg`, "--y": `${(i - 2) ** 2 * 5}px` } as CSSProperties}
            />
          ))}
        </div>
      </div>
      <RoomForm last={last} onOk={onEnter} />
      {/* プライバシーポリシー（public/privacy.html。別のページなので、ふつうのリンクで開く） */}
      <p className="top-foot">
        <a href="/privacy.html">プライバシーポリシー</a>
      </p>
    </section>
  );
}

/**
 * 名前を入れて、新しい部屋を作るか、部屋コードを入れて入る（このスマホが部屋を覚えて、そのままゲーム選択へ）。
 * 見た目（顔の絵）もここで作れる。名前は入れなくてもよい（どちらも、あとからゲーム選択でも変えられる）。部屋を作ったら、ゲーム選択の「送る」で招待リンクを送る
 */
function RoomForm({ last, onOk }: { last: string; onOk: (code: string) => void }) {
  const [name, setName] = useState(loadName);
  const [look, setLook] = useState(loadLook);
  const [lookOpen, setLookOpen] = useState(false);
  const [code, setCode] = useState(last);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // 見た目を作る画面を開いている間は、ブラウザの履歴を1つ重ねておき、スマホの「戻る」でサイトを出ずに閉じる
  useEffect(() => {
    if (!lookOpen) return;
    const close = () => setLookOpen(false);
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, [lookOpen]);
  const openLook = () => {
    history.pushState(null, "");
    setLookOpen(true);
  };
  // 使えない言葉の入った名前は、注意を出して、直すまで入れない（消さずに残して、どこがだめかわかるように）
  const warn = nameWarning(name);
  const roomCode = normalizeCode(code);
  async function create() {
    if (warn || busy) return;
    setBusy(true);
    setFailed(false);
    const made = await createRoom();
    setBusy(false);
    if (!made) {
      setFailed(true);
      return;
    }
    storeName(name);
    onOk(made);
  }
  return (
    <div className="top-block">
      <h2 className="setup-heading">はじめに</h2>
      <p className="setup-note">部屋を作って、招待リンクを家族に送ってください。招待された人は、リンクを開くか部屋コードを入れて入ります。</p>
      <label className="key-label" htmlFor="top-name">
        名前
      </label>
      <div className="top-me">
      <LookButton look={look} color={NO_COLOR} onClick={openLook} />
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
        enterKeyHint="done"
        aria-invalid={warn ? true : undefined}
      />
      </div>
      {lookOpen && (
        <LookEditor
          look={look}
          color={NO_COLOR}
          onChange={(l) => {
            setLook(l);
            storeLook(l);
          }}
          onClose={() => history.back()}
        />
      )}
      {warn && (
        <p className="setup-note name-warn" role="alert">
          {warn}
        </p>
      )}
      <button className="btn btn-primary btn-wide" type="button" disabled={!!warn || busy} onClick={() => void create()}>
        部屋を作る
      </button>
      {failed && (
        <p className="setup-note name-warn" role="alert">
          部屋を作れませんでした。少し待ってから、もう一度押してください
        </p>
      )}
      <form
        className="top-join"
        onSubmit={(e) => {
          e.preventDefault();
          if (!roomCode || warn) return;
          storeName(name);
          onOk(roomCode);
        }}
      >
        <label className="key-label" htmlFor="top-code">
          部屋コード（招待された人）
        </label>
        <input
          id="top-code"
          className="name-input key-input"
          type="text"
          value={code}
          maxLength={CODE_LENGTH * 2}
          placeholder="例：K7M2QX"
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
        />
        <button className="btn btn-wide" type="submit" disabled={!roomCode || !!warn}>
          部屋に入る
        </button>
      </form>
    </div>
  );
}
