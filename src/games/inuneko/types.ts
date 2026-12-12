export type PlayerId = 0 | 1;
/** [行, 列]。行0が盤の上端（席1・青の側）、行3が下端（席0・オレンジの側）。 */
export type Pos = [number, number];

/** 自分の向きを基準とした相対方向。N = 前方。 */
export type Dir = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

/** 駒の見た目（どちらのチームも同じ絵。チームは縁の色と向きで見分ける） */
export interface PieceLook {
  name: string;
  /** 駒の絵の名前（src/games/inuneko/art.ts の PIECE_ART のキー。例：mugio） */
  icon: string;
}

export interface PieceDef {
  id: string;
  /** 見た目（両チーム共通。取った駒も絵は変わらない） */
  look: PieceLook;
  /** 王駒かどうか（キャッチ・トライの対象） */
  isKing: boolean;
  moves: Dir[];
  promotesTo: string | null;
}

export interface Cell {
  piece: string;
  owner: PlayerId;
}

/** 先手の決め方：席0（オレンジ。値は昔からの "dog"）／席1（青。"cat"）／ランダム */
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
