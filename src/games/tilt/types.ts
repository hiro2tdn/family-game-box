export type Level = "easy" | "normal" | "hard";

export interface TiltOptions {
  /** コースのむずかしさ */
  level: Level;
}

export interface Point {
  x: number;
  y: number;
}

/** 近道（本道の、となり合う2か所をまっすぐつなぐ細い橋） */
export interface Shortcut {
  from: Point;
  to: Point;
  /** 道幅（近くなる分が多いほどせまい） */
  width: number;
  /** 本道を通るより、どれだけ近いか（道の長さ） */
  saves: number;
}

/**
 * コース。横の幅が 1、縦が HEIGHT（engine.ts）。y は下向き。
 * 空中に浮かぶ道で、道からはみ出すと落ちる。本道のほかに、細い近道がある
 */
export interface Course {
  /** 本道のまん中の線（スタートからゴールまで、ほぼ等間隔の点） */
  path: Point[];
  /** 本道の道幅 */
  width: number;
  shortcuts: Shortcut[];
  ballR: number;
  goalR: number;
  start: Point;
  goal: Point;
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
