/**
 * 家族の部屋と合言葉（docs/spec/online.md の 2.9）。サーバーとブラウザの両方から読む。
 *
 * 部屋は家族の部屋1つだけ（部屋コードは画面に出さない）。
 * 知らない人が入らないように、/api/* は家族の合言葉を知っている人だけが使える。
 * 合言葉は Worker の秘密の設定 FAMILY_PASSWORD に入れる（プログラムには書かない）。
 * 設定していなければ、合言葉なしで誰でも使える（手元での確認・画面のテスト用）。
 */

/** 家族の部屋の部屋コード（画面には出さない） */
export const FAMILY_ROOM = "0000";

/** ブラウザが合言葉を送るヘッダー（日本語も送れるように encodeURIComponent したもの） */
export const KEY_HEADER = "x-family-key";
/** WebSocket ではヘッダーを付けられないので、アドレスの ?key= で送る */
export const KEY_PARAM = "key";

/** 合言葉の長さの上限（文字数） */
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
 * 合言葉が合っているか。secret が空（設定していない）なら、いつでも合っている。
 * 比べるのにかかる時間から合言葉を推し量られないよう、ハッシュにして全部の文字を比べる
 */
export async function keyMatches(given: unknown, secret: string | undefined): Promise<boolean> {
  const want = normalizeKey(secret);
  if (!want) return true;
  const [a, b] = await Promise.all([digest(normalizeKey(given)), digest(want)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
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
