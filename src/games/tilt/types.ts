/** コース（はらっぱ：ダッシュ板、こおりの湖：氷、くいの森：くい） */
export type CourseId = "meadow" | "lake" | "forest";

export interface TiltOptions {
  /** どのコースで遊ぶか */
  course: CourseId;
}

export interface Point {
  x: number;
  y: number;
}

/** ダッシュ板（乗ると、矢印の向きにいきおいがつく） */
export interface Boost extends Point {
  /** 向き（長さ1） */
  dx: number;
  dy: number;
}

/**
 * コース（ひとまわりの道）。横の幅が 1、縦が HEIGHT（engine.ts）。y は下向き。
 * 道のまわりは草むら（ボールがおそくなる）、その外は森（入れない）
 */
export interface Course {
  /** 道のまん中の線。path[0] がスタート・ゴールの線で、ほぼ等間隔の点で一周する（最後の点は path[0] と同じ） */
  path: Point[];
  /** 道幅 */
  width: number;
  /** ダッシュ板 */
  boosts: Boost[];
  /** 氷の道（path の何番めから何番めまで）。すべって、思うように止まれない */
  ice: { from: number; to: number }[];
  /** じゃまなくい（当たるとはね返る） */
  bumpers: Point[];
  /** アイテムの箱（通ると、アイテムを1つもらえる） */
  itemBoxes: Point[];
  ballR: number;
  /** スタートの場所（スタート・ゴールの線の少し手前） */
  start: Point;
}

/** アイテム。dash：自分がビューンと速くなる、mud：うしろにうんちを落とす、thunder：前を走る人をおそくする */
export type ItemKind = "dash" | "mud" | "thunder";

/** 遊んだ記録（それぞれの端末ではかって、場所の知らせといっしょに送る） */
export interface TiltStats {
  /** 草むらにいた時間（ミリ秒） */
  grass: number;
  /** くいに当たった回数 */
  bumps: number;
  /** ダッシュ板に乗った回数 */
  boosts: number;
  /** アイテムを使った回数 */
  items: number;
  /** どこまで進んだか（0〜1000。1000 で3周） */
  progress: number;
}

export interface TiltState {
  /** 席ごとの名前 */
  names: string[];
  courseId: CourseId;
  course: Course;
  /** 席ごとに「じゅんびできた」を押したか。全員そろったらスタート */
  ready: boolean[];
  /** 席ごとの最後に知らされたボールの場所 */
  pos: Point[];
  /** 3周した人（席）とタイム（ミリ秒） */
  winner: { seat: number; ms: number } | null;
  /** 席ごとの最後に知らされた記録 */
  stats: (TiltStats | null)[];
  /** コースに落ちているうんち（当たると少しのあいだおそくなり、うんちは消える） */
  muds: { id: number; x: number; y: number; by: number }[];
  /** 次に落とすうんちの番号 */
  nextMud: number;
  /** これまでに使われた「かみなり」（使った人の席）。画面は新しく増えたものを見て、効きめを出す */
  thunders: number[];
}

export type TiltAction =
  /** じゅんびできた（傾きセンサーをオンにした） */
  | { type: "ready" }
  /** 自分のボールの場所を知らせる（ほかの人の画面に出す） */
  | { type: "pos"; x: number; y: number; st?: TiltStats }
  /** 3周した */
  | { type: "goal"; ms: number; st?: TiltStats }
  /** うんちを落とした */
  | { type: "mud"; x: number; y: number }
  /** うんちに当たった（うんちは消える） */
  | { type: "hit"; id: number }
  /** かみなりを使った */
  | { type: "thunder" };
