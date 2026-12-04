/** 袋に入っているカードの種類 */
export type CardKind =
  | "bone" // ほね：1点
  | "cookie" // クッキー：2点
  | "jerky" // ささみ：3点
  | "feast" // ごちそう：5点
  | "crow" // カラス：2羽そろうと、その番のおやつが床に落ちる
  | "mugio"; // むぎお：踊ってカラスを1羽追い払う。使わずに持ち帰ると2点

export interface MugioOptions {
  /** CPU の人数（人と合わせて2〜4人になる範囲） */
  cpus: number;
  /** 1人が番をする回数（3〜5） */
  rounds: number;
}

export interface Player {
  name: string;
  /** 人なら席番号（0〜3）、CPU なら null */
  seat: number | null;
}

/** テーブルの上の見えている様子（できごとを先頭から順に当てはめると作れる） */
export interface Table {
  /** 並び順ごとの点数 */
  scores: number[];
  /** 番の人（並び順の番号） */
  turn: number;
  /** 何周目か（1から） */
  round: number;
  /** この周の番の順（並び順の番号）。点数の多い人から */
  order: number[];
  /** この番にめくって、場に出ているカード（めくった順。追い払われたカラスとむぎおは除く） */
  field: CardKind[];
  /** 床に落ちているおやつ（次に持ち帰った人がもらえる） */
  floor: CardKind[];
  /** この番にめくった枚数 */
  drawn: number;
  /** 袋に残っているカードの種類ごとの枚数 */
  left: Record<CardKind, number>;
  /** 終わったか */
  over: boolean;
}

/**
 * できごと（画面はこれを1つずつ出して、流れを見せる）。
 * by は番の人（並び順の番号）
 */
export type MugioEvent =
  /** by の番が始まった */
  | { t: "turn"; by: number; round: number; order: number[] }
  /** 袋から1枚めくった */
  | { t: "draw"; by: number; card: CardKind }
  /** むぎおが踊って、カラスを1羽追い払った（場のむぎお1枚とカラス1羽がなくなる） */
  | { t: "chase"; by: number }
  /** カラスが2羽そろって、場のおやつが床に落ちた */
  | { t: "bust"; by: number }
  /** やめて持ち帰った（場と床のおやつ＋むぎお1枚につき2点） */
  | { t: "bank"; by: number; points: number }
  /** 袋が空になったので、使い終わったカードを袋に戻した（戻したあとの枚数） */
  | { t: "refill"; left: Record<CardKind, number> }
  /** 終わり */
  | { t: "end" };

export interface MugioResult {
  /** 勝った人（並び順の番号。同点なら全員） */
  winners: number[];
  text: string;
}

export interface MugioState {
  /** 座っている順（番はこの順に回る） */
  players: Player[];
  /** 1人が番をする回数 */
  rounds: number;
  /** 始めの様子（できごとを当てはめる前） */
  start: Table;
  /** 今の様子 */
  table: Table;
  /** 袋の中（最後の要素から順にめくる） */
  bag: CardKind[];
  /** 使い終わったカード（袋が空になったら、混ぜて袋に戻す） */
  used: CardKind[];
  /** 乱数の状態（シードから。CPU の判断と袋を混ぜるのに使う） */
  rng: number;
  /** CPU の大胆さ（並び順ごと。人は 1） */
  bold: number[];
  log: MugioEvent[];
  result: MugioResult | null;
}

/** めくる・やめて持ち帰る */
export type MugioAction = { type: "draw" } | { type: "stop" };
