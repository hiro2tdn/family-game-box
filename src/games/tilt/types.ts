export type Level = "easy" | "normal" | "hard";

export interface TiltOptions {
  /** コースのむずかしさ */
  level: Level;
}

export interface Point {
  x: number;
  y: number;
}

/** かべ（長方形）。x, y は左上 */
export interface Wall extends Point {
  w: number;
  h: number;
}

/**
 * コース（迷路）。横の幅が 1、縦が HEIGHT（engine.ts）。y は下向き。
 * マスは横 cols × 縦 rows。open はマスごとの通り道（1: 右へ通れる、2: 下へ通れる）
 */
export interface Course {
  cols: number;
  rows: number;
  open: number[];
  walls: Wall[];
  /** ボール・ゴールの穴・落とし穴の半径（マスの大きさで変わる） */
  ballR: number;
  goalR: number;
  trapR: number;
  start: Point;
  goal: Point;
  /** 落とし穴（落ちるとスタートにもどる） */
  traps: Point[];
}

export interface TiltState {
  /** 席ごとの名前 */
  names: string[];
  level: Level;
  course: Course;
  /** 席ごとに「じゅんびできた」を押したか。全員そろったらスタート */
  ready: boolean[];
  /** 席ごとの最後に知らされたボールの場所 */
  pos: Point[];
  /** ゴールした人（席）とタイム（ミリ秒） */
  winner: { seat: number; ms: number } | null;
}

export type TiltAction =
  /** じゅんびできた（傾きセンサーをオンにした） */
  | { type: "ready" }
  /** 自分のボールの場所を知らせる（ほかの人の画面に出す） */
  | { type: "pos"; x: number; y: number }
  /** 穴に入れた */
  | { type: "goal"; ms: number };
