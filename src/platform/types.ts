import type { ComponentType } from "react";

/** 勝敗・引き分けと、その理由。winner が null なら引き分け。 */
export interface GameResult {
  winner: number | null;
  /**
   * 勝った席の一覧（任意）。CPU も加わるゲームのように「2人とも勝ち」「2人とも負け」がありうるときに使う。
   * あれば winner より優先して、自分が入っていれば「（自分の名前）の勝ち」、いなければ「（自分の名前）の負け」と出す
   */
  winners?: number[];
  /** 画面に表示する理由（例：「キャッチ」） */
  reason: string;
  /** 理由の下に出す、詳しい記録（任意。1行ずつ） */
  details?: string[];
}

export type ApplyResult<S> = { ok: true; state: S } | { ok: false; reason: string };

export interface BoardProps<S, A> {
  /** 今の状態（自分の席の見え方。GameModule の view。勝負がついたら全部） */
  state: S;
  /** 自分の席番号（0 から。3人以上なら 0〜人数-1）。1台で交互に指すローカル対戦では null */
  myPlayer: number | null;
  /** 操作をアクションとして基盤へ渡す（基盤がサーバーに送り、サーバーが確かめた結果の state が届く） */
  onAction: (action: A) => void;
  /** ゲーム終了後などで操作を止めたいとき true */
  disabled: boolean;
  playerLabels: string[];
  /**
   * 降参を基盤へ伝える。降参ボタンはゲーム画面に置く
   * （対面で遊ぶとき、それぞれの手元から押せる位置にするため）
   */
  onResign: (player: number) => void;
  /**
   * 任意。盤が動きの途中（アニメーションや、他の人の番を順に見せている間）なら true を伝える。
   * 基盤は、動きが終わるまで結果を出さない（最後の一手が見えるように）
   */
  onBusyChange?: (busy: boolean) => void;
  /**
   * 任意。もう選んだけれど、何を選んだかはまだ見えない席（みんなが同時にこっそり選ぶゲーム。GameModule の secretChoices）。
   * 自分の席の選んだものは state に入っている。ほかの席はここで「選んだ」とだけ出す
   */
  held?: readonly number[];
}

export interface OptionsEditorProps<O> {
  options: O;
  onChange: (options: O) => void;
  playerLabels: string[];
  /** 部屋にいる人数（人だけ） */
  players: number;
}

/** CPU の強さ（0 弱い・1 普通・2 強い） */
export type CpuLevel = 0 | 1 | 2;
export const CPU_LEVELS: readonly CpuLevel[] = [0, 1, 2];
export const CPU_LEVEL_NAMES = ["弱い", "普通", "強い"] as const;
/** ゲーム選択で、はじめに選ばれている強さ */
export const DEFAULT_CPU_LEVEL: CpuLevel = 1;
/** 受け取った値を強さに直す（おかしな値は「普通」） */
export const cleanCpuLevel = (v: unknown): CpuLevel => (v === 0 || v === 1 || v === 2 ? v : DEFAULT_CPU_LEVEL);

/** 席の数を選べるゲームの、席の数の範囲（画面の確認用。types の seats を見る） */
export interface SeatRange {
  min: number;
  max: number;
}

/**
 * ゲームモジュールの規約（基盤はゲームの中身を知らない）。
 * 新しいゲームは、この型を満たすモジュールを作って registry.ts に1行足すだけで追加できる。
 * ゲームは決定的に動作すること。乱数が必要なら seed を使う。
 */
export interface GameModule<S = unknown, A = unknown, O = unknown> {
  id: string;
  name: string;
  description: string;
  /** ゲームの種類（ゲーム選択で、種類ごとに分けて出す） */
  category: GameCategory;
  /** 遊び方（ゲーム選択のゲームの説明に箇条書きで出す。任意） */
  howToPlay?: string[];
  /** 席ごとの呼び名（任意。省略時は「先手」「後手」。例：いぬねこ将棋は「いぬ」「ねこ」） */
  playerNames?: string[];
  /** ゲーム選択で、自分の席を選ぶ欄の見出し（任意。「（自分の名前）の」に続けて出す。省略時は「チーム」。例：リバーシは「色」） */
  seatLabel?: string;
  /**
   * 遊ぶ人が入力した名前を、席の呼び名に使うか（任意）。true ならゲーム選択に「名前」の欄が出て、
   * 入力した名前が createInitialState の names と、画面の playerLabels に入る（名前がなければ playerNames）
   */
  usesNames?: boolean;
  /** 対応する人数（人だけ。部屋にいる人数がこの範囲のときに遊べる） */
  minPlayers: number;
  maxPlayers: number;
  /**
   * 席の数（任意。2人用のゲームだけ）。
   * - 数（例：いぬねこ将棋は2）：席の数が決まっているゲーム。部屋にいる人がこれより少ないときは、空いた席を CPU が受け持つ
   *   （ゲーム選択に「CPU の強さ」の欄が出る）
   * - { min, max }：席の数を選べる（人＋CPU）。画面の確認（e2e）で、一人で部屋を作ってどのゲームも始められるようにするときだけ使う
   *   （registry.ts。ふつうのゲームには書かない）
   * 省略したゲームは、部屋にいる人数がそのまま席の数になる（CPU は入らない）
   */
  seats?: number | SeatRange;
  /**
   * CPU の手。その席の番のときに部屋のサーバーが呼び、返した手を履歴に足す。level は強さ（0 弱い・1 普通・2 強い）。
   * 合法手を返すこと。揺らぎがほしいときは seed を使う（同じ状態・同じ seed・同じ強さなら同じ手）。
   * 2人用でないゲームでは、テストで自動で遊ぶためだけに使う（ゲームの中に CPU は入らない）
   */
  cpuAction?(state: S, player: number, seed: number, level: CpuLevel): A;
  defaultOptions: O;
  /** 初期状態の生成（開始オプション・シード・遊ぶ人数・遊ぶ人の名前を受け取る。names は席の順で、名前がなければ ""） */
  createInitialState(options: O, seed: number, players: number, names: string[]): S;
  /** 現在の状態＋アクション → 新しい状態。合法手でなければ ok:false で弾く */
  applyAction(state: S, action: A, player: number): ApplyResult<S>;
  /** 次に指す席番号（みんなが同時に動くゲームでは -1） */
  getTurn(state: S): number;
  /**
   * 今操作できる席の一覧（任意。みんなが同時に選ぶゲームで使う）。
   * あれば、CPU の席がこの中にいるとき基盤が cpuAction を呼ぶ（getTurn より優先）。下のメニューの「（自分の名前）の番」もこれで決める
   */
  getActors?(state: S): number[];
  /**
   * 任意。みんなが同時にこっそり選ぶゲーム：state が「選んだ人と、まだ選んでいない人がいる」途中なら true。
   * true の間、部屋のサーバーは届いた操作を預かり、ほかの人には「選んだ」ことだけを知らせる（BoardProps の held）。
   * false になったら（みんなが選んだら）、預かった操作をまとめて配る（docs/spec/online.md 2.2）
   */
  secretChoices?(state: S): boolean;
  /**
   * 任意。seat の席の人に見せてよい状態（ほかの人の手札、山札の並び、乱数の種など、その人が知ってはいけないものを
   * 隠したもの。形は state と同じで、隠した値は「わからない」を表す値にする）。部屋のサーバーは、ゲームの途中は
   * これを通した状態だけをその人のスマホに送る（勝負がついたら全部）。盤（Board）はこれを受け取って画面を出す。
   * 省略したゲームは、全部をそのまま送る（隠すもののないゲーム）。docs/spec/online.md 2.2
   */
  view?(state: S, seat: number): S;
  /**
   * 任意。時間をはかる操作（ms を入れて送る操作。早押しなど）の時計。今の状態で時間をはかっているなら、
   * はかっている「できごと」の名前（key。変わったら新しくはかる）と、スマホがこの状態を受け取ってから時間をはかり始めるまで（delayMs。
   * 3・2・1 や、前の結果を見せる時間）。はかっていないなら null。
   * 部屋のサーバーは、この状態を送った時刻と届いた操作の時刻から、ms が短すぎないか確かめて直す（docs/spec/online.md 2.2）
   */
  clock?(state: S): GameClock | null;
  /**
   * 鳴らさない手（任意）。true を返した手は、履歴に足しても「コツ」の音を鳴らさない
   * （例：何度も送る、位置の知らせ）
   */
  quietAction?(action: A): boolean;
  /** 終了判定（未終了なら null） */
  getResult(state: S): GameResult | null;
  /** ゲーム中に出す盤 */
  Board: ComponentType<BoardProps<S, A>>;
  /** 開始オプションの選択UI（任意） */
  OptionsEditor?: ComponentType<OptionsEditorProps<O>>;
  /**
   * ゲーム選択の「準備OK」（一人なら「始める」）を押したときに呼ぶ（任意）。ボタンを押したときにしかできないこと
   * （例：傾けて遊ぶゲーム（ジュースつぎなど）の傾きセンサーの許可。src/platform/sensor.ts の askSensor）をここでしておく。ゲームの画面には「準備OK」や「スタート」のボタンを置かない
   */
  prepare?(): void | Promise<unknown>;
}

/**
 * ゲーム選択の大きな分け方（グループ）。並びはこの順。「定番」は日本でよく知られた昔からある遊び、「世界の遊び」は海外で昔から
 * 遊ばれている遊びを、どちらもふつうの名前とルールのまま入れたもの。「オリジナル」はこのサイトで作った遊びで、中をさらに種類で分ける
 */
export const GROUPS = [
  { id: "classic", name: "定番" },
  { id: "world", name: "世界の遊び" },
  { id: "original", name: "オリジナル" },
] as const;
export type GameGroup = (typeof GROUPS)[number]["id"];

/** ゲームの種類（ゲーム選択の分け方）。並びはこの順。どれも1つのグループに入る（定番と世界の遊びは、グループと種類が同じ） */
export const CATEGORIES = [
  { id: "classic", name: "定番", group: "classic" },
  { id: "world", name: "世界の遊び", group: "world" },
  { id: "duo", name: "2人で対戦", group: "original" },
  { id: "board", name: "盤・陣取り", group: "original" },
  { id: "cards", name: "カード", group: "original" },
  { id: "dice", name: "サイコロ・運", group: "original" },
  { id: "mind", name: "かけひき", group: "original" },
  { id: "words", name: "言葉・お絵かき", group: "original" },
  { id: "action", name: "速さ・アクション", group: "original" },
  { id: "brain", name: "頭・記憶", group: "original" },
] as const satisfies readonly { id: string; name: string; group: GameGroup }[];
export type GameCategory = (typeof CATEGORIES)[number]["id"];

/**
 * ゲームのルールの部分（画面を除いたもの）。React も CSS も使わないので、テストからそのまま読める。
 * ゲームは src/games/<id>/rules.ts にこれを書き、index.ts で画面とあわせる（defineGame({ ...rules, Board })）
 */
export type GameRules<S = unknown, A = unknown, O = unknown> = Omit<GameModule<S, A, O>, "Board" | "OptionsEditor">;

/** 時間をはかっているできごと（GameModule の clock） */
export interface GameClock {
  key: string;
  delayMs: number;
}

/** 型引数を保ったままルールを定義するためのヘルパー */
export function defineRules<S, A, O>(r: GameRules<S, A, O>): GameRules<S, A, O> {
  return r;
}

/** 型引数を保ったままモジュールを定義するためのヘルパー */
export function defineGame<S, A, O>(m: GameModule<S, A, O>): GameModule<S, A, O> {
  return m;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any>;
