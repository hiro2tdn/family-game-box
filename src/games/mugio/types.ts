/** カードの種類 */
export type CardKind =
  | "start" // おやつタイム：これを持っている人から始める
  | "mugio" // むぎお：最後の1枚として出せたら、むぎおチームの勝ち
  | "found" // みつけた！：指名した人がむぎおを持っていたら勝ち
  | "sleep" // ねたふり：持っている間は「みつけた！」が効かない
  | "ally" // なかま：むぎおチームに入る
  | "trade" // とりかえっこ：指名した人と1枚ずつ交換
  | "peek" // のぞきみ：指名した人の手札を全部見る
  | "pass" // みんなでパス：全員が1枚えらんで次の人に渡す
  | "lottery" // くじびき：全員が前の人の手札から1枚ひく
  | "sniff" // くんくん：指名した人の手札から1枚かぐ。むぎおなら勝ち
  | "secret" // ないしょばなし：むぎおを持っている人がわかる
  | "nap"; // おひるね：何も起きない

export interface MugioOptions {
  /** CPU の人数（1〜4。全体で3〜6人） */
  cpus: number;
}

export interface Player {
  name: string;
  /** 人なら席番号（0 / 1）、CPU なら null */
  seat: 0 | 1 | null;
  /** 手札（カード番号） */
  hand: number[];
  /** 「なかま」を出して、むぎおチームに入ったか */
  ally: boolean;
}

/**
 * できごとの記録（画面の「テーブル」に出す）。
 * 文中の `@3` は「3番目の人の名前」に置きかえて表示する（自分なら「あなた」）。
 */
export interface LogLine {
  text: string;
  /** 見られる人（並び順の番号）。なければ全員 */
  to?: number[];
  /** 出したカード（あればカードの絵を添える） */
  card?: CardKind;
  /** 出した人 */
  by?: number;
}

/** 手番の人以外に、えらんでもらうことがあるとき */
export type Pending =
  /** とりかえっこ：target が渡すカードをえらぶ */
  | { kind: "trade"; actor: number; target: number; give: number }
  /** みんなでパス：queue の先頭の人が渡すカードをえらぶ。chosen は、えらび終わった人の分 */
  | { kind: "pass"; actor: number; queue: number[]; chosen: Record<number, number> };

export interface MugioResult {
  /** 勝った人（並び順の番号） */
  winners: number[];
  how: "caught" | "escaped";
  /** 見つけた人（caught のとき） */
  finder: number | null;
  /** むぎおを持っていた人 */
  holder: number;
  text: string;
}

export interface MugioState {
  /** 座っている順（番はこの順にまわる。「次の人」＝ひとつ後ろ） */
  players: Player[];
  /** カード番号 → 種類 */
  cards: CardKind[];
  /** 番の人 */
  turn: number;
  /** 終わった番の数（1周目かどうかの判定に使う） */
  turnsTaken: number;
  pending: Pending | null;
  /** 乱数の状態（シードから。CPU の判断とランダムな効果に使う） */
  rng: number;
  log: LogLine[];
  result: MugioResult | null;
  /** CPU が「むぎおを持っている」と思っている人（並び順の番号。わからなければ null） */
  memo: (number | null)[];
}

export type MugioAction =
  /** 手札を出す。target は指名する人、give はとりかえっこ・みんなでパスで渡すカード */
  | { type: "play"; card: number; target?: number; give?: number }
  /** とりかえっこ・みんなでパスで、渡すカードをえらぶ */
  | { type: "choose"; card: number };
