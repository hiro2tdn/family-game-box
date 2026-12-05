/**
 * 部屋管理サーバー（Worker / Durable Object）とブラウザの間でやりとりする型。
 * サーバーとブラウザの両方から読むので、DOM や Workers 固有の型は使わない。
 *
 * 部屋はゲームに依存しない。どのゲームを遊ぶか、誰がどの席かは、
 * 部屋に人がそろってからブラウザ同士で決める（サーバーは知らない）。
 */

/** 1つの部屋に入れる人数（部屋を作った人を含む） */
export const MAX_MEMBERS = 4;

/**
 * 部屋の中の人の番号（0〜5）。部屋に入るときに、空いている番号のうち小さいものを使う。
 * リロードしても同じ合言葉で入り直せば、同じ番号に戻る。
 *
 * 部屋の人はみんな同じことができる。ただし通信は「中継役」（hub）を真ん中にした星形で、
 * 中継役は部屋のサーバーが決める（最初に入った人。その人が部屋を出たり、戻ってこなかったりしたら、残っている人に引き継ぐ）。
 * 中継役は画面には出さない。
 */
export type MemberId = number;

export interface CreateRoomResponse {
  code: string;
  /** 再接続のときに同じ番号で入り直すための合言葉（ブラウザに保存する） */
  token: string;
}

export type JoinErrorReason = "full";

/** サーバー → ブラウザ（WebSocket） */
export type RoomToClient =
  /** present：今つながっている、他の人の番号。hub：中継役の番号 */
  | { type: "welcome"; member: MemberId; token: string; code: string; present: MemberId[]; hub: MemberId }
  /** 中継役が変わった */
  | { type: "hub"; member: MemberId }
  | { type: "peer-joined"; member: MemberId }
  /** final: その人が「部屋を出る」で部屋を出た（戻ってこない） */
  | { type: "peer-left"; member: MemberId; final: boolean }
  /** WebRTC の接続情報（SDP・ICE 候補）をそのまま中継したもの */
  | { type: "signal"; from: MemberId; data: unknown }
  | { type: "error"; reason: JoinErrorReason; message: string };

/**
 * ブラウザ → サーバー（WebSocket）。signal は宛先の人にだけ届ける。
 * name は自分の名前（トップの部屋の一覧に出す。入っていない人は ""）
 */
export type ClientToRoom = { type: "signal"; to: MemberId; data: unknown } | { type: "leave" } | { type: "name"; name: string };

/** トップに出す、今遊んでいる部屋（GET /api/rooms） */
export interface RoomSummary {
  code: string;
  /** 今つながっている人（番号と名前。名前を入れていない人は ""） */
  members: { member: MemberId; name: string }[];
}

/** 名前の長さの上限（文字数） */
export const NAME_MAX = 6;

/** 入力された名前を整える（前後の空白を取り、改行などを除いて NAME_MAX 文字まで） */
export function cleanName(name: unknown): string {
  if (typeof name !== "string") return "";
  // 改行などの制御文字を除く（わざと制御文字を書いている）
  // eslint-disable-next-line no-control-regex
  return Array.from(name.replace(/[\u0000-\u001f\u007f]/g, "").trim()).slice(0, NAME_MAX).join("");
}

/** 名前を入れていない人の呼び名（人の番号の順。部屋は4人まで） */
export const DEFAULT_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];

/** その人の呼び名（入力した名前、なければ人の番号ごとの動物の名前） */
export function displayName(names: string[], member: MemberId): string {
  return cleanName(names[member]) || DEFAULT_NAMES[member % DEFAULT_NAMES.length];
}

/** 4桁の部屋コードか */
export const isRoomCode = (s: string): boolean => /^\d{4}$/.test(s);

/** 4桁の部屋コードを作る（0000〜9999） */
export function randomRoomCode(random: () => number = Math.random): string {
  return String(Math.floor(random() * 10000)).padStart(4, "0");
}
