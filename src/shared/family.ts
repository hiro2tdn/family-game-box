/**
 * 合言葉と部屋（docs/spec/online.md の 2.9）。サーバーとブラウザの両方から読む。
 *
 * 部屋は合言葉ごとに1つ。同じ合言葉を入れた人どうしが、同じ部屋に入る（部屋コードは画面に出さない）。
 * サーバーは合言葉そのものを覚えず、ハッシュにしたもの（groupOf）で部屋を分ける。
 */

/** 部屋コード（画面には出さない。合言葉ごとに別の部屋になる） */
export const FAMILY_ROOM = "0000";

/** ブラウザが合言葉を送るヘッダー（日本語も送れるように encodeURIComponent したもの） */
export const KEY_HEADER = "x-family-key";
/** WebSocket ではヘッダーを付けられないので、アドレスの ?key= で送る */
export const KEY_PARAM = "key";

/** 合言葉の長さの下限・上限（文字数）。短すぎると、知らない人とたまたま同じになりやすい */
export const KEY_MIN = 4;
export const KEY_MAX = 40;

/**
 * 合言葉をそろえる（前後の空白を取り、全角・半角の英数字や、カタカナの書き方の違いを同じにする）。
 * 大文字と小文字は区別しない
 */
export function normalizeKey(key: unknown): string {
  if (typeof key !== "string") return "";
  return key.normalize("NFKC").trim().toLowerCase();
}

async function digest(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

/**
 * 合言葉から、部屋を分けるための名前を作る（そろえた合言葉の SHA-256 の先頭 128 ビット、16進数）。
 * 書き方の違い（全角・半角、大文字・小文字、前後の空白）は同じ部屋になる
 */
export async function groupOf(key: unknown): Promise<string> {
  const bytes = (await digest(normalizeKey(key))).slice(0, 16);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** ヘッダー・アドレスで届いた合言葉を読む（読めなければ ""） */
export function decodeKey(raw: string | null): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}
