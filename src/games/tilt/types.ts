export type Level = "easy" | "normal" | "hard";

export interface TiltOptions {
  /** コースのむずかしさ */
  level: Level;
}

export interface Point {
  x: number;
  y: number;
}

/** 山（h が正）か、くぼみ（h が負）。高さは中心からの距離でなだらかに下がる */
export interface Bump extends Point {
  r: number;
  h: number;
}

/** コース。横の幅が 1、縦が HEIGHT（engine.ts）。y は下向き */
export interface Course {
  start: Point;
  goal: Point;
  bumps: Bump[];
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
