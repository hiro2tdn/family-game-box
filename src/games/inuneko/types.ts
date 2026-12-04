export type PlayerId = 0 | 1;
/** [行, 列]。行0が盤の上端（猫側）、行3が下端（犬側）。 */
export type Pos = [number, number];

/** 自分の向きを基準とした相対方向。N = 前方。 */
export type Dir = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

/** チームごとの見た目（席0＝犬、席1＝猫） */
export interface PieceLook {
  name: string;
  /** 駒の絵の名前（src/games/inuneko/art.ts の PIECE_ART のキー。例：mugio） */
  icon: string;
}

export interface PieceDef {
  id: string;
  /** [犬（席0）の見た目, 猫（席1）の見た目] */
  looks: [PieceLook, PieceLook];
  /** 王駒かどうか（キャッチ・トライの対象） */
  isKing: boolean;
  moves: Dir[];
  promotesTo: string | null;
}

export interface Cell {
  piece: string;
  owner: PlayerId;
}

/** 先手の決め方：犬（席0）／猫（席1）／ランダム */
export type FirstPlayerChoice = "dog" | "cat" | "random";

export interface InunekoOptions {
  first: FirstPlayerChoice;
}

export type InunekoAction =
  | { type: "move"; from: Pos; to: Pos }
  | { type: "drop"; piece: string; to: Pos };

export interface InunekoResult {
  /** null は引き分け */
  winner: PlayerId | null;
  reason: "catch" | "try" | "repetition";
}

export interface InunekoState {
  board: (Cell | null)[][];
  /** 持ち駒（未成りの駒id） */
  hands: [string[], string[]];
  turn: PlayerId;
  /** 局面ごとの出現回数（千日手判定用） */
  positions: Record<string, number>;
  result: InunekoResult | null;
  lastMove: { from: Pos | null; to: Pos } | null;
}
