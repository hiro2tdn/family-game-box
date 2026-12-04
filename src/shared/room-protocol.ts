/**
 * 部屋管理サーバー（Worker / Durable Object）とブラウザの間でやりとりする型。
 * サーバーとブラウザの両方から読むので、DOM や Workers 固有の型は使わない。
 */

/** 部屋を作った人が host、部屋コードで入った人が guest */
export type Role = "host" | "guest";

/** 部屋の基本情報。両端末はこれから同じ初期状態を作る */
export interface RoomInfo {
  code: string;
  gameId: string;
  options: unknown;
  seed: number;
  /** host が座る席（0 または 1）。guest はもう一方 */
  hostSeat: number;
}

export interface CreateRoomRequest {
  gameId: string;
  options: unknown;
}

export interface CreateRoomResponse {
  code: string;
  /** 再接続のときに同じ役割で入り直すための合言葉（ブラウザに保存する） */
  token: string;
}

export type JoinErrorReason = "not-found" | "full" | "closed";

/** サーバー → ブラウザ（WebSocket） */
export type RoomToClient =
  | { type: "welcome"; role: Role; token: string; seat: number; room: RoomInfo; peerPresent: boolean }
  | { type: "peer-joined" }
  /** final: 相手が「トップへ」で部屋を出た（戻ってこない） */
  | { type: "peer-left"; final: boolean }
  /** WebRTC の接続情報（SDP・ICE 候補）をそのまま中継したもの */
  | { type: "signal"; data: unknown }
  | { type: "error"; reason: JoinErrorReason; message: string };

/** ブラウザ → サーバー（WebSocket） */
export type ClientToRoom = { type: "signal"; data: unknown } | { type: "leave" };

/** 4桁の部屋コードか */
export const isRoomCode = (s: string): boolean => /^\d{4}$/.test(s);

/** 4桁の部屋コードを作る（0000〜9999） */
export function randomRoomCode(random: () => number = Math.random): string {
  return String(Math.floor(random() * 10000)).padStart(4, "0");
}
