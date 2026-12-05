/**
 * オンライン対戦の同期の決まりごと（通信を含まない純粋な関数。テストしやすいように分けている）
 *
 * 部屋に人がそろったら、まず「ゲーム選択」（遊ぶゲーム・席・開始オプション）を決める。
 * 対局中は「履歴に1件足した」ことだけを送る。つながり直したときは、お互いに
 * 進み具合を伝え合い、進んでいる側が対局全体（マッチ）を送り直す。
 *
 * つながり方は host を真ん中にした星形で、host が正。guest からのメッセージは host が確かめてから、
 * 他の guest へ中継する。
 */
import type { MemberId } from "../../shared/room-protocol";
import type { LogEntry, Session } from "../session";

/** 部屋を作った人（host）の席。"random" なら対局開始時にランダムで決める（2人で遊ぶときだけ使う） */
export type HostSeatChoice = 0 | 1 | "random";

/** ゲーム選択（対局前にみんなで決める） */
export interface Lobby {
  gameId: string;
  options: unknown;
  hostSeat: HostSeatChoice;
}

/** 進行中の対局。seats[人の番号] がその人の席（参加していない人は -1 か、なし） */
export interface Match {
  session: Session;
  seats: number[];
}

/** DataChannel で送り合うメッセージ */
export type PeerMessage =
  /** つながった直後に、手元の対局の進み具合を伝える（対局していなければ null） */
  | { t: "hello"; progress: Progress | null }
  /** host → guest：今 host とつながっている人の一覧（host 自身を含む）と、その人たちの名前（names[人の番号]） */
  | { t: "roster"; members: MemberId[]; names?: string[] }
  /** guest → host：自分の名前を入力した・変えた */
  | { t: "name"; name: string }
  /** ゲーム選択を変えた。みんなの画面にも反映する */
  | { t: "lobby"; lobby: Lobby }
  /** この設定で対局を始める */
  | { t: "start"; match: Match }
  /** 履歴の index 番目に entry を追加した */
  | { t: "entry"; index: number; entry: LogEntry }
  /** 対局全体を送り直す（再接続時・食い違い時） */
  | { t: "sync"; match: Match }
  /** 食い違ったので全体を送ってほしい */
  | { t: "need-sync" }
  /** ゲーム選択に戻る：ゲーム選択に戻る。by は対局の途中で「ゲーム選択に戻る」を押した人の番号 */
  | { t: "setup"; by?: MemberId }
  /** ゲームのあとのスタンプ（stamp は STAMPS の番号）。by は送った人（host が中継するときにつける） */
  | { t: "stamp"; by: MemberId; stamp: number }
  /** 「もう一度」を押した（seed はどのゲームのあとか）。みんながそろったら host が始める */
  | { t: "again"; by: MemberId; seed: number };

export interface Progress {
  len: number;
  seed: number;
}

/**
 * hello を受け取ったとき、自分が対局全体を送り直すべきか。
 * - 自分だけが対局中なら送る（相手はリロード等で対局を失っている）
 * - 同じ対局（シードが同じ）なら、履歴が長い側が送る
 * - 別の対局になっていたら、部屋を作った側（host）を正とする
 */
export function shouldSendSync(mine: Progress | null, theirs: Progress | null, isHost: boolean): boolean {
  if (!mine) return false;
  if (!theirs) return true;
  if (mine.seed === theirs.seed) return mine.len > theirs.len;
  return isHost;
}

/**
 * 受け取った entry をどう扱うか。
 * - append：続きなので足す
 * - duplicate：すでに同じものを持っている
 * - conflict：同じ位置に、手元では別の entry がある（みんなが同時に動くゲームで、2人がほぼ同時に送ったとき）。
 *   host は後ろに足して送った人に対局全体を送り返し、guest は送り直しを求める
 * - gap：途中が抜けている
 */
export function classifyEntry(
  log: readonly unknown[],
  index: number,
  entry: unknown,
): "append" | "duplicate" | "conflict" | "gap" {
  if (index === log.length) return "append";
  if (index > log.length) return "gap";
  return JSON.stringify(log[index]) === JSON.stringify(entry) ? "duplicate" : "conflict";
}

/** 対局開始時に host の席を決める。ランダムはシードから決める（決定的） */
export function resolveHostSeat(choice: HostSeatChoice, seed: number): number {
  if (choice === "random") return Math.floor(seed / 2) % 2;
  return choice;
}

/**
 * 対局開始時に、部屋にいる人の席を決める（seats[人の番号] = 席）。
 * - 1人で2席のゲームなら、host の席の選び方（あなたのチーム／ランダム）に従う。もう1席は CPU
 * - 2人なら、host の席の選び方に従い、もう1人は残りの席
 * - 3人以上なら、シードから決まる順番で 0, 1, 2… の席に割り当てる
 * seatCount はゲームの席の数（省略すると人数と同じ）
 */
export function assignSeats(members: MemberId[], hostSeat: HostSeatChoice, seed: number, seatCount?: number): number[] {
  const list = [...new Set(members)].sort((a, b) => a - b);
  const seats: number[] = Array(Math.max(0, ...list) + 1).fill(-1);
  if (list.length === 1) {
    seats[list[0]] = (seatCount ?? 1) >= 2 ? resolveHostSeat(hostSeat, seed) : 0;
    return seats;
  }
  if (list.length === 2) {
    const hs = resolveHostSeat(hostSeat, seed);
    seats[list[0]] = hs;
    seats[list[1]] = 1 - hs;
    return seats;
  }
  // シードで並べかえる（線形合同法。両端末で同じになる）
  const order = list.map((_, i) => i);
  let x = seed >>> 0 || 1;
  for (let i = order.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    const j = x % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  list.forEach((m, i) => (seats[m] = order[i]));
  return seats;
}

/** その人の席（参加していなければ null） */
export function seatOfMember(match: Match, member: MemberId): number | null {
  const s = match.seats[member];
  return typeof s === "number" && s >= 0 ? s : null;
}

/** 対局に参加している人の番号 */
export function playersOf(match: Match): MemberId[] {
  return match.seats.map((s, m) => (s >= 0 ? m : -1)).filter((m) => m >= 0);
}

/** CPU が受け持つ席（誰も座っていない席） */
export function cpuSeatsOf(match: Match): number[] {
  const n = match.session.players ?? 2;
  const taken = new Set(match.seats.filter((s) => s >= 0));
  return Array.from({ length: n }, (_, i) => i).filter((i) => !taken.has(i));
}

/** ゲームの席の数（席の数が決まっていないゲームは、遊ぶ人数） */
export function seatCountFor(game: { seats?: number }, humans: number): number {
  return game.seats ?? humans;
}

/** 名前の長さの上限（文字数） */
export const NAME_MAX = 6;

/** 入力された名前を整える（前後の空白を取り、改行などを除いて NAME_MAX 文字まで） */
export function cleanName(name: unknown): string {
  if (typeof name !== "string") return "";
  return Array.from(name.replace(/[\u0000-\u001f\u007f]/g, "").trim()).slice(0, NAME_MAX).join("");
}

/** 名前を入れていない人の呼び名（人の番号の順。部屋は6人まで） */
export const DEFAULT_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];

/** その人の呼び名（入力した名前、なければ人の番号ごとの動物の名前） */
export function displayName(names: string[], member: MemberId): string {
  return cleanName(names[member]) || DEFAULT_NAMES[member % DEFAULT_NAMES.length];
}

/** 対局を始めるときの、席ごとの名前（memberNames[人の番号] から。名前がない席・CPU の席は ""） */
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

/** 2人までだったころの保存形式（hostSeat）を、今の形（seats）に直す */
export function normalizeMatch(m: unknown): Match | null {
  if (!m || typeof m !== "object") return null;
  const x = m as Partial<Match> & { hostSeat?: unknown };
  if (!x.session || typeof x.session !== "object") return null;
  // 名前は文字列だけを受け取る（おかしなものは名前なしにする）
  const names = (x.session as { names?: unknown }).names;
  if (names !== undefined) {
    const session: Session = { ...x.session };
    if (Array.isArray(names)) session.names = names.map(cleanName);
    else delete session.names;
    x.session = session;
  }
  if (Array.isArray(x.seats) && x.seats.every((s) => typeof s === "number")) return { session: x.session, seats: x.seats };
  if (x.hostSeat === 0 || x.hostSeat === 1) return { session: x.session, seats: [x.hostSeat, 1 - x.hostSeat] };
  return null;
}

/** その人数で遊べるゲームか */
export function fitsPlayers(game: { minPlayers: number; maxPlayers: number }, count: number): boolean {
  return count >= game.minPlayers && count <= game.maxPlayers;
}

/** 切断から何秒で対局を終わりにするか */
export const RECONNECT_LIMIT_MS = 60_000;

/** ゲームのあとに送れるスタンプ（ことばと、いっしょに出すキャラクター） */
export const STAMPS = [
  { text: "たのしかった！", icon: "mugio" },
  { text: "おめでとう！", icon: "mameshiba" },
  { text: "くやしい〜", icon: "munchkin" },
  { text: "もう1回！", icon: "mugio" },
  { text: "つぎは勝つ！", icon: "mameshiba" },
  { text: "またね", icon: "munchkin" },
] as const;

/** 受け取ったスタンプの番号を確かめる（だめなら null） */
export function cleanStamp(v: unknown): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < STAMPS.length ? v : null;
}

/**
 * 「もう一度」がそろったか：今のゲームに参加していて、今も部屋にいる人が、みんな押した。
 * 途中から入ってきた人（参加していない人）は待たない（始めるときには加わる）
 */
export function againReady(match: Match, present: readonly MemberId[], votes: readonly MemberId[]): boolean {
  const need = playersOf(match).filter((m) => present.includes(m));
  return need.length > 0 && need.every((m) => votes.includes(m));
}
