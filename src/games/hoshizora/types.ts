export type PlayerId = 0 | 1;
/** [行, 列]。行0が盤の上端（後手側）、行3が下端（先手側）。 */
export type Pos = [number, number];

/** 自分の向きを基準とした相対方向。N = 前方。 */
export type Dir = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export interface PieceDef {
  id: string;
  name: string;
  /** 画面表示用の文字（オリジナルの記号） */
  symbol: string;
  /** 王駒かどうか（キャッチ・トライの対象） */
  isKing: boolean;
  moves: Dir[];
  promotesTo: string | null;
}

export interface Cell {
  piece: string;
  owner: PlayerId;
}

export type HandicapKind = "none" | "promoted" | "extraRocket" | "sunRevival";

export interface HoshizoraOptions {
  handicap: HandicapKind;
  /** ハンデを受ける側 */
  receiver: PlayerId;
}

export type HoshizoraAction =
  | { type: "move"; from: Pos; to: Pos }
  | { type: "drop"; piece: string; to: Pos };

export interface HoshizoraResult {
  /** null は引き分け */
  winner: PlayerId | null;
  reason: "catch" | "try" | "repetition";
}

export interface HoshizoraState {
  board: (Cell | null)[][];
  /** 持ち駒（未成りの駒id） */
  hands: [string[], string[]];
  turn: PlayerId;
  /** 王駒の復活権が残っているか */
  revive: [boolean, boolean];
  /** 局面ごとの出現回数（千日手判定用） */
  positions: Record<string, number>;
  result: HoshizoraResult | null;
  lastMove: { from: Pos | null; to: Pos } | null;
}
