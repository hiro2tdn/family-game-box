/**
 * 合言葉と部屋（ブラウザ側。docs/spec/online.md の 2.9）。
 * 合言葉は一度入れたらブラウザに覚えておき、/api/* に付けて送る。同じ合言葉の人どうしが同じ部屋に入る。
 */
import { FAMILY_ROOM, KEY_HEADER, KEY_MIN, KEY_PARAM, normalizeKey } from "../shared/family";
import { isRoomCode } from "../shared/room-protocol";

const KEY_STORE = "kazoku-game-box:key";

/** 覚えている合言葉（まだ入れていなければ null） */
export function familyKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORE);
  } catch {
    return null;
  }
}

export function rememberKey(key: string | null) {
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

/** 合言葉として使えるか（そろえたあとで KEY_MIN 文字以上） */
export const keyLongEnough = (key: string) => [...normalizeKey(key)].length >= KEY_MIN;

/** 画面の確認（e2e）のときだけ、テストごとに別の部屋を使えるように、アドレスの ?room=1234 の部屋に入る */
const E2E = import.meta.env.MODE === "e2e";

/** 画面の確認（e2e）で ?room=1234 を付けて開いたか（そのときは合言葉を聞かずに入る） */
export const e2eRoom = () => E2E && isRoomCode(new URLSearchParams(location.search).get("room") ?? "");

/** 合言葉を入れてあるか（入れてあれば、サイトを開くとすぐ部屋に入る） */
export const hasKey = () => keyLongEnough(familyKey() ?? "") || e2eRoom();

/** 入る部屋（いつもは部屋コード 0000。合言葉ごとに別の部屋になる） */
export function roomFromUrl(): string {
  if (!E2E) return FAMILY_ROOM;
  const code = new URLSearchParams(location.search).get("room");
  return code && isRoomCode(code) ? code : FAMILY_ROOM;
}

/** 部屋にいる間のアドレス（いつもはトップと同じ。部屋コードは出さない） */
export const roomUrl = (code: string) => (E2E && code !== FAMILY_ROOM ? `${location.pathname}?room=${code}` : location.pathname);
