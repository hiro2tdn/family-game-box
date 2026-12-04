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

/** ダッシュ板（乗ると、矢印の向きにいきおいがつく） */
export interface Boost extends Point {
  /** 向き（長さ1） */
  dx: number;
  dy: number;
}

/** ワープ（入口に入ると出口へ飛ぶ。出口からは入れない） */
export interface Warp {
  from: Point;
  to: Point;
}

/**
 * コース。横の幅が 1、縦が HEIGHT（engine.ts）。y は下向き。
 * 草原の中の道で、道の外（草むら）ではボールがおそくなる。本道のほかに、細い近道がある
 */
export interface Course {
  /** 本道のまん中の線（スタートからゴールまで、ほぼ等間隔の点） */
  path: Point[];
  /** 本道の道幅 */
  width: number;
  shortcuts: Shortcut[];
  /** ダッシュ板 */
  boosts: Boost[];
  /** 氷の道（本道の path の何番めから何番めまで）。すべって、思うように止まれない */
  ice: { from: number; to: number }[];
  /** じゃまなくい（当たるとはね返る） */
  bumpers: Point[];
  warps: Warp[];
  ballR: number;
  goalR: number;
  start: Point;
  goal: Point;
}

/** 遊んだ記録（それぞれの端末ではかって、場所の知らせといっしょに送る） */
export interface TiltStats {
  /** 草むらにいた時間（ミリ秒） */
  grass: number;
  /** 通った近道の数 */
  shortcuts: number;
  /** くいに当たった回数 */
  bumps: number;
  /** ダッシュ板に乗った回数 */
  boosts: number;
  /** ワープした回数 */
  warps: number;
  /** 本道のどこまで進んだか（0〜100） */
  progress: number;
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
  /** 席ごとの最後に知らされた記録 */
  stats: (TiltStats | null)[];
}

export type TiltAction =
  /** じゅんびできた（傾きセンサーをオンにした） */
  | { type: "ready" }
  /** 自分のボールの場所を知らせる（ほかの人の画面に出す） */
  | { type: "pos"; x: number; y: number; st?: TiltStats }
  /** 穴に入れた */
  | { type: "goal"; ms: number; st?: TiltStats };
