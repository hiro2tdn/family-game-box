/**
 * 家族の合言葉と家族の部屋（ブラウザ側。docs/spec/online.md の 2.9）。
 * 合言葉は一度入れたらブラウザに覚えておき、/api/* に付けて送る。
 */
import { FAMILY_ROOM, KEY_HEADER, KEY_PARAM } from "../shared/family";
import { isRoomCode } from "../shared/room-protocol";

const KEY_STORE = "kazoku-game-box:key";

/** 覚えている合言葉（まだ合言葉を確かめていなければ null。合言葉なしで使えるサーバーなら ""） */
export function familyKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORE);
  } catch {
    return null;
  }
}

function rememberKey(key: string | null) {
  try {
    if (key === null) localStorage.removeItem(KEY_STORE);
    else localStorage.setItem(KEY_STORE, key);
  } catch {
    /* 覚えられなくても、今は使える（次に開いたときにまた聞く） */
  }
}

/** 合言葉を付けて /api/* を呼ぶ */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set(KEY_HEADER, encodeURIComponent(familyKey() ?? ""));
  return fetch(path, { ...init, headers });
}

/** WebSocket のアドレスに付ける合言葉（?key=...。ほかの項目のあとに付ける） */
export const keyQuery = () => `${KEY_PARAM}=${encodeURIComponent(familyKey() ?? "")}`;

export type KeyCheck = "ok" | "wrong" | "offline";

/**
 * 合言葉を確かめる。合っていれば覚える。違えば忘れる。
 * key を省くと、覚えている合言葉（なければ合言葉なし）で確かめる
 */
export async function checkKey(key?: string): Promise<KeyCheck> {
  const k = key ?? familyKey() ?? "";
  try {
    const res = await fetch("/api/auth", { headers: { [KEY_HEADER]: encodeURIComponent(k) }, cache: "no-store" });
    if (res.status === 401) {
      if (key === undefined) rememberKey(null);
      return "wrong";
    }
    if (!res.ok) return "offline";
    rememberKey(k);
    return "ok";
  } catch {
    return "offline";
  }
}

/** 画面の確認（e2e）のときだけ、テストごとに別の部屋を使えるように、アドレスの ?room=1234 の部屋に入る */
const E2E = import.meta.env.MODE === "e2e";

/** 入る部屋（いつもは家族の部屋） */
export function roomFromUrl(): string {
  if (!E2E) return FAMILY_ROOM;
  const code = new URLSearchParams(location.search).get("room");
  return code && isRoomCode(code) ? code : FAMILY_ROOM;
}

/** 部屋にいる間のアドレス（いつもはトップと同じ。部屋コードは出さない） */
export const roomUrl = (code: string) => (E2E && code !== FAMILY_ROOM ? `${location.pathname}?room=${code}` : location.pathname);
