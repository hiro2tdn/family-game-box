/**
 * オンライン対戦の同期の決まりごと（通信を含まない純粋な関数。テストしやすいように分けている）
 *
 * 部屋に人がそろったら、まず「ゲーム選択」（遊ぶゲーム・席・開始オプション）を決める。
 * ゲーム中は、スマホは自分の操作を送り、部屋のサーバーがルールで確かめて、その人ごとの見え方（MatchView）を送る。
 *
 * 部屋のサーバーがゲームの判定役で、サーバーの持っているものが正（src/worker/hub.ts）。
 * スマホからのメッセージはサーバーが確かめてから、部屋のみんなへ知らせる。
 */
import type { Look } from "../../shared/avatar";
import { cleanName, type MemberId } from "../../shared/room-protocol";
import { seededRandom } from "../random";
import type { Session } from "../session";
import { cleanCpuLevel, type CpuLevel, type GameResult } from "../types";

/**
 * 部屋にいる人のうち番号の一番小さい人の席。"random" ならゲーム開始時にランダムで決める（2人までで遊ぶときだけ使う）。
 * 名前は、部屋を作った人の席だったころのなごり
 */
export type HostSeatChoice = 0 | 1 | "random";

/** ゲーム選択（ゲーム前にみんなで決める） */
export interface Lobby {
  gameId: string;
  options: unknown;
  hostSeat: HostSeatChoice;
  /** 入れる CPU の数（席の数を選べるゲームだけ。なければ、足りない分だけ） */
  cpus?: number;
  /** CPU の強さ（CPU が入るときだけ使う。なければ「普通」） */
  cpuLevel?: CpuLevel;
  /**
   * みんなが見ている画面：true ならゲームのページ（選んだゲームの説明と設定）、なければゲームの一覧。
   * だれかが「次へ」を押すと、みんなそのゲームのページに進む（「ゲーム選択に戻る」でみんなそろって一覧に戻る。ゲーム中・ゲームのあとの「準備に戻る」は、そのゲームのページに戻る）
   */
  page?: boolean;
}

/**
 * 進行中のゲーム（部屋のサーバーだけが持つ。スマホには送らない）。id はどのゲームかを表す番号（seed とは別の乱数。
 * スマホに送るのはこちら）。seats[人の番号] がその人の席（参加していない人は -1 か、なし）。
 * colors[席] はその席の色（COLOR_NAMES の番号。人の席はその人の色、CPU の席は残りの色）
 */
export interface Match {
  id: number;
  session: Session;
  seats: number[];
  colors?: number[];
}

/**
 * スマホに送る、進行中のゲームの「その人の見え方」（部屋のサーバーが人ごとに作る。docs/spec/online.md 2.2）。
 * 乱数の種（seed）と操作の履歴は入れない。state はルールの view でその席に見えるものだけにした状態
 * （勝負がついたら全部）。ゲームに参加していない人には state は null
 */
export interface MatchView {
  /** どのゲームか（seed とは別の番号） */
  id: number;
  gameId: string;
  options: unknown;
  /** 席の数（CPU の席も含む） */
  players: number;
  /** 遊ぶ人が入力した名前（席の順。名前を使うゲームだけ） */
  names?: string[];
  /** CPU の強さ（CPU が入るゲームだけ） */
  cpuLevel?: CpuLevel;
  seats: number[];
  colors?: number[];
  /** この見え方に入っている操作の数（自分が選んで、サーバーが預かっている操作も数える）。操作を送るときに付ける */
  step: number;
  state: unknown;
  result: GameResult | null;
  /**
   * もう選んだけれど、部屋のサーバーが預かっていて、何を選んだかはまだ配っていない席（みんなが同時にこっそり選ぶゲーム。
   * GameModule の secretChoices）。自分が選んだものは state に入っている
   */
  held?: number[];
  /** この人から届いた操作の番号（act の n）のうち、一番新しいもの（まだなければ、なし）。pending.ts */
  acked?: number;
}

/** 「もう一度」を押した人（id のゲームのあと） */
export interface Votes {
  id: number;
  members: MemberId[];
}

/** ゲームのページの「準備OK」を押した人（key のゲーム選択に対して。lobbyKey） */
export interface ReadyState {
  key: string;
  members: MemberId[];
}

/**
 * スマホ → 部屋のサーバー。部屋のサーバーがゲームの判定役で、確かめてから部屋のみんなに知らせる
 * （src/worker/hub.ts）。ゲームの操作は、サーバーから届いた見え方で画面が変わる（ゲーム選択・スタンプなどは、送った人が先に自分の画面を変える）
 */
export type ClientMessage =
  /** 自分の名前と見た目（src/shared/avatar.ts） */
  | { t: "name"; name: string; look?: Look }
  /** ゲーム選択を変えた */
  | { t: "lobby"; lobby: Lobby }
  /** ゲームのページの「準備OK」（key はどのゲーム選択に対してか）。みんながそろったらサーバーが始める */
  | { t: "ready"; key: string }
  /**
   * ゲームを始める：一人のときの「始める」（今のゲーム選択で）。restartOf があれば、ゲームの途中の「やり直す」
   * （そのゲーム（id）と同じ設定で最初から）
   */
  | { t: "start"; restartOf?: number }
  /**
   * 自分の席の操作（id はどのゲームか、step は操作したときに見ていた見え方の step）。サーバーがルールで確かめて、
   * みんなに新しい見え方を送る。n は操作の番号（送るたびに大きくなる）。つなぎ直して同じ操作を送り直しても、2回数えないため
   */
  | { t: "act"; id: number; step: number; action: unknown; n?: number }
  /** 降参（自分の席） */
  | { t: "resign"; id: number }
  /** 手元のゲームが食い違ったので、全体を送ってほしい */
  | { t: "need-sync" }
  /** ゲームの準備に戻る（quit はゲームの途中でやめた） */
  | { t: "setup"; quit?: boolean }
  /** スタンプ（STAMPS の番号） */
  | { t: "stamp"; stamp: number }
  /** 「もう一度」を押した（id はどのゲームのあとか）。みんながそろったらサーバーが始める */
  | { t: "again"; id: number }
  /** ゲーム中の、今の様子（ゴーストなど。src/platform/live.ts）。サーバーは確かめずに、ほかの人へ配るだけ */
  | { t: "live"; id: number; data: unknown };

/** 部屋のサーバー → スマホ。ゲーム（match）は、どれも受け取る人の見え方 */
export type ServerMessage =
  /** 部屋に入った（入り直した）ときに、今の部屋の状態を全部 */
  | {
      t: "state";
      roster: MemberId[];
      names: string[];
      colors: number[];
      looks: (Look | null)[];
      lobby: Lobby;
      ready: ReadyState;
      match: MatchView | null;
      votes: Votes;
    }
  /** 今部屋でつながっている人（members）と、部屋にいる人の名前（names[人の番号]）・色（colors[人の番号]。決まっていなければ -1）・見た目（looks[人の番号]。なければ null） */
  | { t: "roster"; members: MemberId[]; names: string[]; colors: number[]; looks: (Look | null)[] }
  /** member が「部屋を出る」で部屋を出た */
  | { t: "gone"; member: MemberId }
  | { t: "lobby"; lobby: Lobby }
  | { t: "ready"; key: string; members: MemberId[] }
  /** ゲームが始まった。restartOf・by はゲームの途中の「やり直す」（前のゲームの id）と、押した人 */
  | { t: "start"; match: MatchView; restartOf?: number; by?: MemberId }
  /**
   * ゲームが進んだ（操作・降参・預かっていた操作がそろった）。cpu は CPU の操作（画面は少し間を置いて出す）、
   * quiet は音を鳴らさない操作（GameModule の quietAction）
   */
  | { t: "step"; match: MatchView; cpu?: boolean; quiet?: boolean }
  /**
   * みんなが同時にこっそり選ぶゲームで、預かっている操作のある席（seats）が変わった。何を選んだかは送らない
   */
  | { t: "held"; id: number; seats: number[] }
  /** 送った操作がルールに合わなかった（reason を画面に出す） */
  | { t: "reject"; id: number; reason: string }
  /** 今のゲーム全体（食い違ったとき） */
  | { t: "sync"; match: MatchView }
  /** ゲーム選択に戻った。by はゲームの途中でやめた人 */
  | { t: "setup"; by?: MemberId }
  | { t: "stamp"; by: MemberId; stamp: number }
  | { t: "again"; by: MemberId; id: number }
  | { t: "live"; by: MemberId; id: number; data: unknown };

/** 席の番号の一覧を確かめる（重ならないように、小さい順。おかしな値は捨てる） */
export function cleanSeats(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < 16))].sort((a, b) => a - b);
}

/** ゲーム開始時に、番号の一番小さい人の席を決める。ランダムはシードから決める（決定的） */
export function resolveHostSeat(choice: HostSeatChoice, seed: number): number {
  if (choice === "random") return Math.floor(seed / 2) % 2;
  return choice;
}

/**
 * ゲーム開始時に、部屋にいる人の席を決める（seats[人の番号] = 席）。
 * 席が2つまでのとき：
 * - 1人で2席のゲームなら、席の選び方（自分のチーム／ランダム）に従う。もう1席は CPU
 * - 2人なら、番号の小さい人の席の選び方に従い、もう1人は残りの席
 * 席が3つ以上のとき（3人以上や、CPU を入れて3席以上）は、シードから決まる順番で席に割り当てる。
 * どの人もどの席にもなりうる。人が座らなかった席は CPU
 * seatCount はゲームの席の数（省略すると人数と同じ）
 */
export function assignSeats(members: MemberId[], hostSeat: HostSeatChoice, seed: number, seatCount?: number): number[] {
  const list = [...new Set(members)].sort((a, b) => a - b);
  const seats: number[] = Array(Math.max(0, ...list) + 1).fill(-1);
  const count = Math.max(seatCount ?? list.length, list.length);
  if (list.length === 1 && count <= 2) {
    seats[list[0]] = count >= 2 ? resolveHostSeat(hostSeat, seed) : 0;
    return seats;
  }
  if (list.length === 2 && count <= 2) {
    const hs = resolveHostSeat(hostSeat, seed);
    seats[list[0]] = hs;
    seats[list[1]] = 1 - hs;
    return seats;
  }
  // シードで並べかえる（両端末で同じになる）
  const order = Array.from({ length: count }, (_, i) => i);
  const rand = seededRandom(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  list.forEach((m, i) => (seats[m] = order[i]));
  return seats;
}

/** その人の席（参加していなければ null） */
export function seatOfMember(match: { seats: number[] }, member: MemberId): number | null {
  const s = match.seats[member];
  return typeof s === "number" && s >= 0 ? s : null;
}

/** ゲームに参加している人の番号 */
export function playersOf(match: { seats: number[] }): MemberId[] {
  return match.seats.map((s, m) => (s >= 0 ? m : -1)).filter((m) => m >= 0);
}

/** CPU が受け持つ席（誰も座っていない席）。players は席の数 */
export function cpuSeatsOf(match: { seats: number[] }, players: number): number[] {
  const n = players;
  const taken = new Set(match.seats.filter((s) => s >= 0));
  return Array.from({ length: n }, (_, i) => i).filter((i) => !taken.has(i));
}

type SeatSpec = { seats?: number | { min: number; max: number }; minPlayers?: number; maxPlayers?: number; cpuAction?: unknown };

/**
 * 席の決まり。一人のとき（デバッグ用）は、人だけで遊ぶゲームも、テスト用の CPU（cpuAction）で
 * 足りない席を埋めて始められる（席の数を選べるゲームと同じ扱い。2人以上のときは今までどおり人だけ）
 */
function seatsFor(game: SeatSpec, humans: number): SeatSpec["seats"] {
  const s = game.seats;
  // 一人でも遊べるゲーム（minPlayers: 1）は、CPU を入れずに一人で始める
  if (s !== undefined || humans !== 1 || !game.cpuAction || game.minPlayers === 1) return s;
  const max = game.maxPlayers ?? 0;
  if (max < 2) return s;
  return { min: Math.max(2, game.minPlayers ?? 2), max };
}

/**
 * ゲームの席の数。
 * - 席の数が決まっているゲームは、その数
 * - 席の数を選べるゲームは、人＋CPU（cpus）。範囲に収める（人だけで足りないときは CPU で埋める）
 * - 席の数が決まっていないゲームは、遊ぶ人数
 */
export function seatCountFor(game: SeatSpec, humans: number, cpus = 0): number {
  const s = seatsFor(game, humans);
  if (s === undefined) return humans;
  if (typeof s === "number") return s;
  // 届いたゲーム選択の値がおかしくても、範囲に収める
  const c = Number.isInteger(cpus) && cpus > 0 ? cpus : 0;
  return Math.max(s.min, humans, Math.min(s.max, humans + c));
}

/**
 * ゲーム選択で選べる CPU の数（小さい順）。席の数を選べるゲームで、選べるものが2つ以上あるときだけ並ぶ。
 * それ以外のゲームは空（CPU を選ぶ欄を出さない）
 */
export function cpuChoices(game: SeatSpec, humans: number): number[] {
  const s = seatsFor(game, humans);
  if (s === undefined || typeof s === "number") return [];
  const from = Math.max(0, s.min - humans);
  const to = Math.max(0, s.max - humans);
  const list = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return list.length >= 2 ? list : [];
}

// 名前の決まりは、部屋のサーバーと共通
export { cleanName, DEFAULT_NAMES, displayName, NAME_MAX, nameWarning } from "../../shared/room-protocol";
/** ゲームを始めるときの、席ごとの名前（memberNames[人の番号] から。名前がない席・CPU の席は ""） */
export function seatNames(seats: number[], memberNames: string[], seatCount: number): string[] {
  const names: string[] = Array(seatCount).fill("");
  seats.forEach((s, m) => {
    if (s >= 0 && s < seatCount) names[s] = cleanName(memberNames[m]);
  });
  return names;
}

/** 席の呼び名：入力した名前があればそれ、なければゲームの呼び名 */
export function seatLabels(defaults: string[], names: string[] | undefined): string[] {
  const n = Math.max(defaults.length, names?.length ?? 0);
  return Array.from({ length: n }, (_, i) => names?.[i] || defaults[i] || "");
}

/** 操作の番号（act の n）か */
export const isActNumber = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

const isSeatList = (v: unknown): v is number[] => Array.isArray(v) && v.every((s) => typeof s === "number" && Number.isInteger(s));
const isColorList = (v: unknown): v is number[] => Array.isArray(v) && v.every(isColor);

/**
 * 部屋のサーバーが保存してあったゲームを確かめる（形の違うものは null）。id のない前の版のものは id が -1
 * （サーバーが新しい番号を付ける）
 */
export function normalizeMatch(m: unknown): Match | null {
  if (!m || typeof m !== "object") return null;
  const x = m as Partial<Match>;
  if (!x.session || typeof x.session !== "object" || !isSeatList(x.seats)) return null;
  // 名前は文字列だけを受け取る（おかしなものは名前なしにする）
  const session: Session = { ...x.session };
  const names = (session as { names?: unknown }).names;
  if (Array.isArray(names)) session.names = names.map(cleanName);
  else delete session.names;
  const id = typeof x.id === "number" && Number.isInteger(x.id) && x.id >= 0 ? x.id : -1;
  const match: Match = { id, session, seats: x.seats };
  if (isColorList(x.colors)) match.colors = x.colors;
  return match;
}

/** 受け取った（ブラウザに保存してあった）見え方を確かめる（形の違うものは null。ゲームがあるかは呼ぶ側で確かめる） */
export function cleanView(m: unknown): MatchView | null {
  if (!m || typeof m !== "object") return null;
  const x = m as Partial<MatchView>;
  const int = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
  if (!int(x.id) || typeof x.gameId !== "string" || !int(x.players) || !int(x.step) || !isSeatList(x.seats)) return null;
  if (x.state === undefined || (x.result !== null && (typeof x.result !== "object" || x.result === undefined))) return null;
  const view: MatchView = {
    id: x.id,
    gameId: x.gameId,
    options: x.options,
    players: x.players,
    seats: x.seats,
    step: x.step,
    state: x.state,
    result: x.result,
  };
  if (Array.isArray(x.names)) view.names = x.names.map(cleanName);
  if (x.cpuLevel !== undefined) view.cpuLevel = cleanCpuLevel(x.cpuLevel);
  if (isColorList(x.colors)) view.colors = x.colors;
  const held = cleanSeats(x.held);
  if (held.length) view.held = held;
  if (isActNumber(x.acked)) view.acked = x.acked;
  return view;
}

/**
 * 遊ぶ人数（ゲーム選択に出す。例：「2〜4人用」「2人用」）。説明文には人数を書かず、これだけを使う。
 * 席のあるゲームは CPU も含めた人数（席の数）。席のないゲームは部屋の人数
 */
export function playersRange(game: SeatSpec & { minPlayers: number; maxPlayers: number }): string {
  const s = game.seats;
  const [min, max] = s === undefined ? [game.minPlayers, game.maxPlayers] : typeof s === "number" ? [s, s] : [s.min, s.max];
  return min === max ? `${min}人用` : `${min}〜${max}人用`;
}

/**
 * 遊ぶ人数と、CPU が入るか（例：「2人用（1人なら CPU と対戦）」）。ゲームの設定の値から作る。
 * 席の数を選べるゲーム（画面の確認用のビルドだけ）は「（人が足りない分は CPU）」
 */
export function playersNote(game: SeatSpec & { minPlayers: number; maxPlayers: number }): string {
  const s = game.seats;
  if (s === undefined) return playersRange(game);
  return typeof s === "number" ? `${playersRange(game)}（1人なら CPU と対戦）` : `${playersRange(game)}（人が足りない分は CPU）`;
}

/** その人数で遊べるゲームか（一人なら、テスト用の CPU があるゲームはどれも CPU と遊べる：seatsFor） */
export function fitsPlayers(game: { minPlayers: number; maxPlayers: number; seats?: SeatSpec["seats"]; cpuAction?: unknown }, count: number): boolean {
  if (count === 1 && seatsFor(game, 1) !== undefined) return true;
  return count >= game.minPlayers && count <= game.maxPlayers;
}

/** 切断から何秒でゲームを終わりにするか */
export const RECONNECT_LIMIT_MS = 60_000;

/**
 * 送れるスタンプ（言葉と、一緒に出す絵。絵は `ui/stamps/` でスタンプごとに別）。when は出す場面：
 * "end" はゲームのあと（結果）、"start" はゲームの前（ゲームのページ）。番号は送り合うので、並びは変えずに後ろに足す
 */
export const STAMPS = [
  { text: "たのしかった！", icon: "fun", when: "end" },
  { text: "やったー！", icon: "congrats", when: "end" },
  { text: "くやしい〜", icon: "frustrated", when: "end" },
  { text: "もう1回！", icon: "again", when: "end" },
  { text: "次は勝つ！", icon: "next", when: "end" },
  { text: "またね", icon: "bye", when: "end" },
  { text: "よろしく！", icon: "hello", when: "start" },
  { text: "これやろう！", icon: "letsplay", when: "start" },
  { text: "いいね！", icon: "nice", when: "start" },
  { text: "ちょっと待って", icon: "wait", when: "start" },
  { text: "負けないよ！", icon: "rival", when: "start" },
  { text: "がんばろう！", icon: "cheer", when: "start" },
] as const;

/** その場面で出すスタンプの番号（ゲームの前は "start"、結果は "end"） */
export function stampsFor(when: "start" | "end"): number[] {
  return STAMPS.flatMap((st, i) => (st.when === when ? [i] : []));
}

/** 受け取ったスタンプの番号を確かめる（だめなら null） */
export function cleanStamp(v: unknown): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < STAMPS.length ? v : null;
}

/** live の data の大きさの上限（JSON の文字数） */
export const LIVE_MAX = 400;

/** 受け取った live の data を確かめる（JSON にできて、大きすぎなければそのまま。ほかは undefined） */
export function cleanLive(v: unknown): unknown {
  if (v === undefined) return undefined;
  try {
    const json = JSON.stringify(v);
    return json !== undefined && json.length <= LIVE_MAX ? v : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 「もう一度」がそろったか：今のゲームに参加していて、今も部屋にいる人が、みんな押した。
 * 途中から入ってきた人（参加していない人）は待たない（始めるときには加わる）
 */
export function againReady(match: { seats: number[] }, present: readonly MemberId[], votes: readonly MemberId[]): boolean {
  const need = playersOf(match).filter((m) => present.includes(m));
  return need.length > 0 && need.every((m) => votes.includes(m));
}

/** ゲーム選択を表す文字列（「準備OK」がどのゲーム選択に対してか。だれかが選び直したら変わり、「準備OK」はやり直し） */
export function lobbyKey(l: Lobby): string {
  return JSON.stringify([l.gameId, l.options ?? null, l.hostSeat, l.cpus ?? null, l.cpuLevel ?? null]);
}

/** 「準備OK」がそろったか：今部屋にいる人がみんな押した */
export function readyAll(present: readonly MemberId[], ready: readonly MemberId[]): boolean {
  return present.length > 0 && present.every((m) => ready.includes(m));
}

/** 受け取った人の一覧を確かめる（番号でないものは捨てる） */
export function cleanMembers(v: unknown): MemberId[] {
  return Array.isArray(v) ? [...new Set(v.filter((m): m is number => Number.isInteger(m) && m >= 0))].sort((a, b) => a - b) : [];
}

/** 人の色の名前（色の番号の順。styles.css の --color0〜7 と同じならび） */
export const COLOR_NAMES = ["オレンジ", "青", "ピンク", "緑", "紫", "水色", "赤", "茶色"] as const;

/** 色の番号か */
export function isColor(c: unknown): c is number {
  return typeof c === "number" && Number.isInteger(c) && c >= 0 && c < COLOR_NAMES.length;
}

/** 空いている色のうち番号の小さいもの（taken は使われている色）。部屋の人の色は、これで入った順に決まる */
export function freeColor(taken: readonly number[]): number {
  for (let c = 0; c < COLOR_NAMES.length; c++) if (!taken.includes(c)) return c;
  return 0;
}

/**
 * ゲームを始めるときの、席ごとの色（colors[席]）。人の席はその人の色（memberColors[人の番号]）、
 * CPU の席や色が決まっていない人の席は、まだ使われていない色を番号の小さい順に
 */
export function seatColorsFor(seats: number[], memberColors: readonly number[], seatCount: number): number[] {
  const colors: number[] = Array(seatCount).fill(-1);
  seats.forEach((s, m) => {
    const c = memberColors[m];
    if (s >= 0 && s < seatCount && isColor(c) && !colors.includes(c)) colors[s] = c;
  });
  for (let s = 0; s < seatCount; s++) if (colors[s] < 0) colors[s] = freeColor(colors);
  return colors;
}
