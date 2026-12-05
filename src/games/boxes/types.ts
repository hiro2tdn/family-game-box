/** 盤の大きさ（スマホの縦長の画面に合わせて、どれも縦長）。大きさごとの列・行は engine.ts の GRIDS */
export type BoxesSize = "small" | "medium" | "large";

export interface BoxesOptions {
  size: BoxesSize;
}

/** はこの並び：よこに cols 個、たてに rows 個 */
export interface Grid {
  cols: number;
  rows: number;
}

/**
 * 線を1本引く。line は線の番号：
 * - 0 〜 (rows+1)*cols-1：よこ線。番号 = 行 * cols + 列（行は 0〜rows、列は 0〜cols-1）
 * - それ以降：たて線。番号 = (rows+1)*cols + 行 * (cols+1) + 列（行は 0〜rows-1、列は 0〜cols）
 */
export type BoxesAction = { type: "line"; line: number };

export interface BoxesState extends Grid {
  /** 席の数（2〜4） */
  players: number;
  /** 席ごとの呼び名（入力した名前。なければ ""） */
  names: string[];
  /** 線ごとに、引いた席（まだなら -1） */
  lines: number[];
  /** はこごとに、取った席（まだなら -1）。番号 = 行 * cols + 列 */
  boxes: number[];
  /** 次に線を引く席 */
  turn: number;
  /** 直前の操作：引いた線と、それで取ったはこ（なければ null） */
  last: { line: number; player: number; made: number[] } | null;
}
