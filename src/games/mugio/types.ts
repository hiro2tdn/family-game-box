/** カードの種類 */
export type CardKind =
  | "start" // スタート：これを持っている人から始める
  | "mugio" // むぎお：最後の1枚として出せたら、むぎおチームの勝ち
  | "found" // ずばり当てる：指名した人がむぎおを持っていたら勝ち
  | "sleep" // 当てられガード：持っている間は「ずばり当てる」が効かない
  | "ally" // むぎおの味方：むぎおチームに入る
  | "trade" // 1枚交換：指名した人と1枚ずつ交換
  | "peek" // 手札全部見る：指名した人の手札を全部見る
  | "pass" // みんな次へ1枚：全員が1枚選んで次の人に渡す
  | "lottery" // 前の人から1枚：全員が前の人の手札から1枚引く
  | "sniff" // 1枚くんくん：指名した人の手札から1枚かぐ。むぎおなら勝ち
  | "secret" // むぎおのありか：むぎおを持っている人が分かる
  | "nap"; // 何もなし：何も起きない

export interface MugioOptions {
  /** CPU の人数（人と合わせて3〜5人になる範囲） */
  cpus: number;
}

export interface Player {
  name: string;
  /** 人なら席番号（0〜5）、CPU なら null */
  seat: number | null;
  /** 手札（カード番号） */
  hand: number[];
  /** 「むぎおの味方」を出して、むぎおチームに入ったか */
  ally: boolean;
}

/**
 * できごとの記録（画面の「テーブル」に出す）。
 * 文中の `@3` は「3番目の人の名前」に置き換えて表示する（自分なら「あなた」）。
 */
export interface LogLine {
  text: string;
  /** 見られる人（並び順の番号）。なければ全員 */
  to?: number[];
  /** 出したカード（あればカードの絵を添える） */
  card?: CardKind;
  /** 番の人（カードを出した人・とばされた人）。画面ではこの行から次の番までを1つのまとまりとして出す */
  by?: number;
  /** 指名した人 */
  target?: number;
  /** カードが動いたこと（誰から誰へ1枚ずつ。1枚交換・みんな次へ1枚・前の人から1枚）。全員に見える */
  moves?: [number, number][];
  /** 自分の手札の出入り（カード番号）。gave を to に渡し、got を from からもらった */
  swap?: { gave?: number; to?: number; got?: number; from?: number };
  /** こっそり分かったカード（手札全部見る・1枚くんくん・むぎおのありか。カード番号）。who の手札にあったもの */
  shows?: { who: number; cards: number[] };
  /** 画面では絵（指名・カードの動き）で分かるので、今の番には文を出さない */
  quiet?: boolean;
  /** 出したカードの番号（card と組で） */
  played?: number;
}

/** 手番の人以外に、選んでもらうことがあるとき */
export type Pending =
  /** 1枚交換：target が渡すカードを選ぶ */
  | { kind: "trade"; actor: number; target: number; give: number }
  /** みんな次へ1枚：queue の先頭の人が渡すカードを選ぶ。chosen は、選び終わった人の分 */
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
  /** 座っている順（番はこの順に回る。「次の人」＝一つ後ろ） */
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
  /** CPU が「むぎおを持っている」と思っている人（並び順の番号。分からなければ null） */
  memo: (number | null)[];
}

export type MugioAction =
  /** 手札を出す。target は指名する人、give は1枚交換・みんな次へ1枚で渡すカード */
  | { type: "play"; card: number; target?: number; give?: number }
  /** 1枚交換・みんな次へ1枚で、渡すカードを選ぶ */
  | { type: "choose"; card: number };
