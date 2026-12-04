/**
 * 部屋管理サーバー（Worker / Durable Object）とブラウザの間でやりとりする型。
 * サーバーとブラウザの両方から読むので、DOM や Workers 固有の型は使わない。
 *
 * 部屋はゲームに依存しない。どのゲームを遊ぶか、だれがどの席かは、
 * 部屋に人がそろってからブラウザ同士で決める（サーバーは知らない）。
 */

/** 部屋を作った人が host、部屋コードで入った人が guest */
export type Role = "host" | "guest";

/** 1つの部屋に入れる人数（部屋を作った人を含む） */
export const MAX_MEMBERS = 6;

/**
 * 部屋の中の人の番号。部屋を作った人（host）が 0、入った人（guest）は入った順に 1〜5。
 * リロードしても同じ合言葉で入り直せば、同じ番号に戻る。
 */
export type MemberId = number;
export const HOST_MEMBER: MemberId = 0;

export interface CreateRoomResponse {
  code: string;
  /** 再接続のときに同じ役割で入り直すための合言葉（ブラウザに保存する） */
  token: string;
}

export type JoinErrorReason = "not-found" | "full" | "closed";

/** サーバー → ブラウザ（WebSocket） */
export type RoomToClient =
  /** present：いまつながっている、ほかの人の番号 */
  | { type: "welcome"; role: Role; member: MemberId; token: string; code: string; present: MemberId[] }
  | { type: "peer-joined"; member: MemberId }
  /** final: その人が「部屋を出る」で部屋を出た（戻ってこない） */
  | { type: "peer-left"; member: MemberId; final: boolean }
  /** WebRTC の接続情報（SDP・ICE 候補）をそのまま中継したもの */
  | { type: "signal"; from: MemberId; data: unknown }
  | { type: "error"; reason: JoinErrorReason; message: string };

/** ブラウザ → サーバー（WebSocket）。signal は宛先の人にだけ届ける */
export type ClientToRoom = { type: "signal"; to: MemberId; data: unknown } | { type: "leave" };

/** 4桁の部屋コードか */
export const isRoomCode = (s: string): boolean => /^\d{4}$/.test(s);

/** 4桁の部屋コードを作る（0000〜9999） */
export function randomRoomCode(random: () => number = Math.random): string {
  return String(Math.floor(random() * 10000)).padStart(4, "0");
}
