/**
 * 部屋管理サーバー（Worker / Durable Object）とブラウザの間でやりとりする型。
 * サーバーとブラウザの両方から読むので、DOM や Workers 固有の型は使わない。
 *
 * 部屋の接続（入る・出る）はここ。ゲームのメッセージの中身は src/platform/online/sync.ts。
 */
import { isBadName } from "./badwords";

/** 1つの部屋に入れる人数（部屋を作った人を含む） */
export const MAX_MEMBERS = 4;

/**
 * 部屋の中の人の番号（0〜5）。部屋に入るときに、空いている番号のうち小さいものを使う。
 * リロードしても同じ合言葉で入り直せば、同じ番号に戻る。
 *
 * 部屋の人はみんな同じことができる。
 */
export type MemberId = number;

/** full：満員。version：アプリの版が古い。noroom：作られていない部屋コード */
export type JoinErrorReason = "full" | "version" | "noroom";

/** サーバー → ブラウザ（WebSocket） */
export type RoomToClient =
  /** 部屋に入れた。token は入り直すときの合言葉 */
  | { type: "welcome"; member: MemberId; token: string; code: string }
  /** ゲームのメッセージ（src/platform/online/sync.ts の ServerMessage。部屋の判定役 src/worker/hub.ts から） */
  | { type: "game"; msg: unknown }
  /** full：満員。version：アプリの版が古い（読み込み直してもらう） */
  | { type: "error"; reason: JoinErrorReason; message: string };

/** ブラウザ → サーバー（WebSocket）。game はゲームのメッセージ（sync.ts の ClientMessage） */
export type ClientToRoom = { type: "game"; msg: unknown } | { type: "leave" };

/** 1つのメッセージの長さの上限（文字数）。ゲームの全部の記録を送り直すときも、これより十分小さい */
export const MESSAGE_MAX = 256 * 1024;

/** 部屋の一覧に知らせていた、部屋にいる人（今は使っていない。room-index.ts） */
export interface RoomSummary {
  code: string;
  /** 今つながっている人（番号と名前。名前を入れていない人は ""） */
  members: { member: MemberId; name: string }[];
}

/** 名前の長さの上限（文字数） */
export const NAME_MAX = 6;

/**
 * 入力された名前を整える（前後の空白を取り、改行などを除いて NAME_MAX 文字まで）。
 * 使えない言葉（badwords.ts）が入っていたら ""（名前なし。ほかの人には決まった呼び名で出る）
 */
export function cleanName(name: unknown): string {
  if (typeof name !== "string") return "";
  // 改行などの制御文字を除く（わざと制御文字を書いている）
  // eslint-disable-next-line no-control-regex
  const n = Array.from(name.replace(/[\u0000-\u001f\u007f]/g, "").trim()).slice(0, NAME_MAX).join("");
  // 切りつめる前も確かめる（空白をはさんで長くした言葉が、切りつめで見えなくならないように）
  return isBadName(n) || isBadName(name) ? "" : n;
}

/** 名前の欄に出す注意（使えない言葉が入っていたら。なければ ""） */
export const nameWarning = (name: string) => (isBadName(name) ? "その名前は使えません" : "");

/** 名前を入れていない人の呼び名（人の番号の順。部屋は4人まで） */
export const DEFAULT_NAMES = ["こいぬ", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];

/** その人の呼び名（入力した名前、なければ人の番号ごとの動物の名前） */
export function displayName(names: string[], member: MemberId): string {
  return cleanName(names[member]) || DEFAULT_NAMES[member % DEFAULT_NAMES.length];
}

/** 部屋コードの形か（src/shared/family.ts） */
export { isRoomCode } from "./family";
