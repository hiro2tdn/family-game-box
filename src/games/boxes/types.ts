/** マスの数（たて・よこ同じ）。3 なら 3×3 のはこ */
export type BoxesSize = 3 | 4 | 5;

export interface BoxesOptions {
  size: BoxesSize;
}

/**
 * 線を1本引く。line は線の番号：
 * - 0 〜 (size+1)*size-1：よこ線。番号 = 行 * size + 列（行は 0〜size、列は 0〜size-1）
 * - それ以降：たて線。番号 = (size+1)*size + 行 * (size+1) + 列（行は 0〜size-1、列は 0〜size）
 */
export type BoxesAction = { type: "line"; line: number };

export interface BoxesState {
  size: number;
  /** 席の数（2〜4） */
  players: number;
  /** 席ごとの呼び名（入力した名前。なければ ""） */
  names: string[];
  /** 線ごとに、引いた席（まだなら -1） */
  lines: number[];
  /** はこごとに、取った席（まだなら -1）。番号 = 行 * size + 列 */
  boxes: number[];
  /** 次に線を引く席 */
  turn: number;
  /** 直前の操作：引いた線と、それで取ったはこ（なければ null） */
  last: { line: number; player: number; made: number[] } | null;
}
