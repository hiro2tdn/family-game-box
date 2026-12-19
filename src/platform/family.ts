/**
 * 部屋コードと招待リンク（ブラウザ側。docs/spec/online.md の 2.9）。
 * 入った部屋のコードはブラウザに覚えておき、次にサイトを開くとすぐその部屋に入る。
 * 招待リンク（/?room=K7M2QX）を開くと、その部屋に入る。部屋にいる間のアドレスも招待リンクと同じ。
 */
import { isRoomCode, normalizeCode } from "../shared/family";

const ROOM_STORE = "kazoku-game-box:room";
/** 合言葉のころに覚えていたもの（もう使わないので消す） */
const OLD_KEY_STORE = "kazoku-game-box:key";

try {
  localStorage.removeItem(OLD_KEY_STORE);
} catch {
  /* 消せなくても困らない */
}

/** 覚えている部屋コード（まだ入っていなければ null） */
export function rememberedRoom(): string | null {
  try {
    const code = localStorage.getItem(ROOM_STORE) ?? "";
    return isRoomCode(code) ? code : null;
  } catch {
    return null;
  }
}

export function rememberRoom(code: string | null) {
  try {
    if (code === null) localStorage.removeItem(ROOM_STORE);
    else localStorage.setItem(ROOM_STORE, code);
  } catch {
    /* 覚えられなくても、今は使える（次に開いたときにまた聞く） */
  }
}

/** アドレスの ?room= に付いている部屋コード（招待リンク。なければ null） */
export function roomFromUrl(): string | null {
  return normalizeCode(new URLSearchParams(location.search).get("room") ?? "") || null;
}

/** 部屋にいる間のアドレス（招待リンクと同じ） */
export const roomUrl = (code: string) => `${location.pathname}?room=${code}`;

/** 招待リンク（ほかの人に送るアドレス） */
export const inviteLink = (code: string) => `${location.origin}/?room=${code}`;

/** /api/* を呼ぶ */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(path, init);
}

/** 新しい部屋を作る（部屋コードを返す。作れなければ null） */
export async function createRoom(): Promise<string | null> {
  try {
    const res = await apiFetch("/api/rooms", { method: "POST" });
    if (!res.ok) return null;
    const { code } = (await res.json()) as { code?: unknown };
    return typeof code === "string" && isRoomCode(code) ? code : null;
  } catch {
    return null;
  }
}
