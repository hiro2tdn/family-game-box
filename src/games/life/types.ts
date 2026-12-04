/** マスの種類 */
export type SquareKind =
  | "start" // スタート
  | "goal" // ゴール
  | "money" // お金がふえる・へる
  | "payday" // 給料日（止まっても、通りすぎても、給料をもらう）
  | "gift" // みんなからお祝いをもらう
  | "promote" // 給料がふえる
  | "jump"; // 何マスか進む・もどる（行った先のマスでは何も起きない）

export interface Square {
  kind: SquareKind;
  /** マスに書く短いことば */
  label: string;
  /** 止まったときのひとこと */
  text: string;
  /** money：ふえる（+）・へる（-）お金。gift：1人からもらうお金。promote：ふえる給料。jump：進む（+）・もどる（-）マス */
  amount: number;
}

export interface LifeOptions {
  /** CPU の人数（人と合わせて2〜4人になる範囲） */
  cpus: number;
}

export interface Player {
  name: string;
  /** 人なら席番号（0〜3）、CPU なら null */
  seat: number | null;
  /** しごと（JOBS の番号） */
  job: number;
}

/** 盤の上の見えている様子（できごとを先頭から順に当てはめると作れる） */
export interface Table {
  /** 並び順ごとのお金（万円） */
  money: number[];
  /** 並び順ごとのコマの場所（マスの番号） */
  pos: number[];
  /** 並び順ごとの給料（万円） */
  salary: number[];
  /** ゴールした順（並び順の番号） */
  finished: number[];
  /** 番の人（並び順の番号） */
  turn: number;
  /** 終わったか */
  over: boolean;
}

/** できごと（画面はこれを1つずつ出して、流れを見せる）。by は番の人（並び順の番号） */
export type LifeEvent =
  /** by の番が始まった */
  | { t: "turn"; by: number }
  /** サイコロをふった */
  | { t: "roll"; by: number; n: number }
  /** 1マス進んだ */
  | { t: "step"; by: number; to: number }
  /** 給料日を通った（止まった） */
  | { t: "payday"; by: number }
  /** マスに止まった（そのマスのことが起きる） */
  | { t: "land"; by: number; sq: number }
  /** ゴールした（rank は 0 から。ボーナスがもらえる） */
  | { t: "goal"; by: number; rank: number }
  /** 終わり */
  | { t: "end" };

export interface LifeResult {
  /** 勝った人（並び順の番号。同点なら全員） */
  winners: number[];
  text: string;
}

export interface LifeState {
  /** 座っている順（番はこの順に回る） */
  players: Player[];
  /** 始めの様子 */
  start: Table;
  /** 今の様子 */
  table: Table;
  /** 乱数の状態（シードから。サイコロに使う） */
  rng: number;
  log: LifeEvent[];
  result: LifeResult | null;
}

/** サイコロをふる */
export type LifeAction = { type: "roll" };
