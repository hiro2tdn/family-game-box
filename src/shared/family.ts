/**
 * 部屋コード（docs/spec/online.md の 2.9）。サーバーとブラウザの両方から読む。
 *
 * 部屋はアプリが作り、6文字の部屋コードで分ける（英大文字と数字。まぎらわしい 0・O・1・I は使わない）。
 * 作った部屋はずっと使える。部屋コードを知っている人（招待リンクを受け取った人）が入れる。
 */

/** 部屋コードに使う文字（32文字。0・O・1・I は使わない） */
export const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 部屋コードの長さ（32^6 = 約10億通り） */
export const CODE_LENGTH = 6;

const CODE_RE = new RegExp(`^[${CODE_CHARS}]{${CODE_LENGTH}}$`);

/** 部屋コードの形か（そろえたあとのもの） */
export const isRoomCode = (s: string): boolean => CODE_RE.test(s);

/**
 * 入力された部屋コードをそろえる（全角・小文字・空白・ハイフンを直す）。部屋コードにならなければ ""
 */
export function normalizeCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[\s\-‐ー－]/g, "");
  return isRoomCode(s) ? s : "";
}

/** 新しい部屋コード（ランダム。サーバーが作る） */
export function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}
