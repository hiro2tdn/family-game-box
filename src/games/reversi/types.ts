export type PlayerId = 0 | 1;
/** [行, 列]。行0が盤の上端。 */
export type Pos = [number, number];

/** マス：石の持ち主（席0＝黒、席1＝白）か、空き（null） */
export type Stone = PlayerId | null;

/** 開始オプションはなし（黒が先に打つ。どちらが黒かはゲーム選択の「（自分の名前）の色」で決める） */
export type ReversiOptions = Record<string, never>;

export type ReversiAction = { type: "place"; to: Pos };

export interface ReversiResult {
  /** null は引き分け */
  winner: PlayerId | null;
  /** 終局時の石の数（席番号順） */
  counts: [number, number];
}

export interface ReversiState {
  board: Stone[][];
  turn: PlayerId;
  result: ReversiResult | null;
  /** 直前の手：置いたマスと、裏返した石 */
  lastMove: { to: Pos; flipped: Pos[] } | null;
  /** 直前の手のあと、置けるところがなくてパスになった席（なければ null） */
  passed: PlayerId | null;
}
