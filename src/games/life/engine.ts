import type { ApplyResult } from "../../platform/types";
import type { LifeAction, LifeEvent, LifeOptions, LifeState, Player, Square, Table } from "./types";

// ---------------------------------------------------------------------------
// 盤としごと
// ---------------------------------------------------------------------------

const money = (label: string, amount: number, text: string): Square => ({ kind: "money", label, amount, text });
const payday: Square = { kind: "payday", label: "給料日", amount: 0, text: "給料日！" };

/** 盤のマス（0 がスタート、最後がゴール） */
export const SQUARES: Square[] = [
  { kind: "start", label: "スタート", amount: 0, text: "" },
  money("おこづかい", 2, "おてつだいをして、おこづかいをもらった"),
  money("パンク", -2, "じてんしゃがパンク。しゅうりだいをはらう"),
  money("おとしもの", 2, "おとしものをとどけて、お礼をもらった"),
  money("ふくびき", 3, "しょうてんがいのふくびきで当たり！"),
  money("かぜ", -2, "かぜをひいて、びょういんへ"),
  payday,
  { kind: "gift", label: "けっこん", amount: 2, text: "けっこんしき！ みんなからお祝いをもらう" },
  { kind: "jump", label: "ちかみち", amount: 2, text: "ちかみちを見つけた！ 2マスすすむ" },
  money("ボーナス", 5, "しごとをがんばって、ボーナスが出た"),
  money("さいふ", -3, "さいふをおとしちゃった…"),
  money("ひっこし", -4, "ひっこしをする"),
  payday,
  { kind: "gift", label: "あかちゃん", amount: 1, text: "あかちゃんが生まれた！ みんなからお祝いをもらう" },
  money("りょこう", -5, "家族旅行に行く"),
  money("豆柴", -3, "豆柴が家族になった。ごはんやベッドを買う"),
  { kind: "promote", label: "しょうしん", amount: 1, text: "しごとでえらくなった！ これから給料が1万円ふえる" },
  money("くるま", -6, "くるまを買う"),
  payday,
  money("はつめい", 8, "はつめいがみとめられて、しょうきんをもらった"),
  money("やね", -4, "家のやねをしゅうりする"),
  money("マンチカン", -3, "マンチカンが家族になった。おもちゃを買う"),
  money("たからくじ", 6, "たからくじで大当たり！"),
  money("けが", -5, "けがをして入院"),
  payday,
  money("つり大会", 4, "つり大会でゆうしょう！"),
  money("マイホーム", -8, "家をたてる"),
  money("フリマ", 3, "フリーマーケットで、ふるいものが売れた"),
  { kind: "jump", label: "わすれもの", amount: -3, text: "わすれものに気づいた！ 3マスもどる" },
  { kind: "gift", label: "まご", amount: 1, text: "まごが生まれた！ みんなからお祝いをもらう" },
  payday,
  money("せかい旅行", -6, "せかい一周旅行に行く"),
  money("おみせ", 8, "自分のお店をひらいて、大はんじょう"),
  money("ひょうしょう", 2, "ボランティアで表彰された"),
  money("ケーキ", -2, "むぎおのたんじょうび。ケーキを買う"),
  { kind: "goal", label: "ゴール", amount: 0, text: "" },
];
export const GOAL = SQUARES.length - 1;

/** しごと（始めにくじで決まる）。給料は万円 */
export const JOBS: { name: string; salary: number }[] = [
  { name: "パン屋さん", salary: 4 },
  { name: "花屋さん", salary: 4 },
  { name: "大工さん", salary: 5 },
  { name: "先生", salary: 5 },
  { name: "おいしゃさん", salary: 6 },
  { name: "パイロット", salary: 6 },
];

/** 始めのお金（万円） */
export const START_MONEY = 10;
/** ゴールした順のボーナス（万円） */
export const GOAL_BONUS = [4, 3, 2, 1];

/** 人と CPU を合わせた人数 */
export const MIN_TABLE = 2;
export const MAX_TABLE = 4;
export const MIN_HUMANS = 1;
export const MAX_HUMANS = 4;

/** 人の呼び名の既定値（部屋で入れた名前がないときに使う。部屋の既定の名前と同じ並び） */
export const HUMAN_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];
export const CPU_NAMES = ["うさぎ", "ハムスター", "インコ"];

// ---------------------------------------------------------------------------
// 乱数（シードから決まる。どの端末でも同じ結果になる）
// ---------------------------------------------------------------------------

function random(s: { rng: number }): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: { rng: number }, list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------------
// 人数と開始オプション
// ---------------------------------------------------------------------------

const num = (n: unknown, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : d);
export const clampHumans = (n: unknown) => Math.min(MAX_HUMANS, Math.max(MIN_HUMANS, num(n, 2)));
/** 人の人数に合わせて、CPU の人数を全体で2〜4人になる範囲 */
export function cpuRange(humans: number): [number, number] {
  const h = clampHumans(humans);
  return [Math.max(0, MIN_TABLE - h), MAX_TABLE - h];
}
/** CPU の人数を範囲に収める（既定は、全部で4人になる人数） */
export function clampCpus(n: unknown, humans: number): number {
  const [lo, hi] = cpuRange(humans);
  return Math.min(hi, Math.max(lo, num(n, hi)));
}

// ---------------------------------------------------------------------------
// 盤の様子（できごとを1つずつ当てはめる。画面で途中の様子を出すのにも使う）
// ---------------------------------------------------------------------------

/** jump のマスで行く先 */
export const jumpTo = (sq: number) => Math.min(GOAL - 1, Math.max(1, sq + SQUARES[sq].amount));

/** できごとを1つ当てはめた様子 */
export function step(t: Table, ev: LifeEvent): Table {
  const set = (list: number[], i: number, v: number) => list.map((x, j) => (j === i ? v : x));
  switch (ev.t) {
    case "turn":
      return { ...t, turn: ev.by };
    case "roll":
      return t;
    case "step":
      return { ...t, pos: set(t.pos, ev.by, ev.to) };
    case "payday":
      return { ...t, money: set(t.money, ev.by, t.money[ev.by] + t.salary[ev.by]) };
    case "land": {
      const sq = SQUARES[ev.sq];
      switch (sq.kind) {
        case "money":
          return { ...t, money: set(t.money, ev.by, t.money[ev.by] + sq.amount) };
        case "gift": {
          const others = t.money.length - 1;
          return { ...t, money: t.money.map((m, i) => (i === ev.by ? m + sq.amount * others : m - sq.amount)) };
        }
        case "promote":
          return { ...t, salary: set(t.salary, ev.by, t.salary[ev.by] + sq.amount) };
        case "jump":
          return { ...t, pos: set(t.pos, ev.by, jumpTo(ev.sq)) };
        default:
          return t;
      }
    }
    case "goal":
      return {
        ...t,
        money: set(t.money, ev.by, t.money[ev.by] + (GOAL_BONUS[ev.rank] ?? 0)),
        finished: [...t.finished, ev.by],
      };
    case "end":
      return { ...t, over: true };
  }
}

/** できごとを先頭から upTo 個当てはめた様子（画面で、まだ出していないできごとの前の様子を出す） */
export function tableAt(s: LifeState, upTo: number): Table {
  return s.log.slice(0, upTo).reduce(step, s.start);
}

export const posOfSeat = (s: LifeState, seat: number) => s.players.findIndex((p) => p.seat === seat);

// ---------------------------------------------------------------------------
// 始めの状態
// ---------------------------------------------------------------------------

export function createInitialState(options: LifeOptions, seed: number, humanCount = 2, names: string[] = []): LifeState {
  const humans = clampHumans(humanCount);
  const cpus = clampCpus(options?.cpus, humans);
  const rng = { rng: seed | 0 };
  // 席順（人の場所）としごとをシードで決める
  const order = shuffle(rng, [...Array.from({ length: humans }, (_, i) => i), ...CPU_NAMES.slice(0, cpus)]);
  const jobs = shuffle(rng, JOBS.map((_, i) => i));
  const players = order.map(
    (o, i): Player =>
      typeof o === "number" ? { name: names[o] || HUMAN_NAMES[o], seat: o, job: jobs[i] } : { name: o, seat: null, job: jobs[i] },
  );
  const start: Table = {
    money: players.map(() => START_MONEY),
    pos: players.map(() => 0),
    salary: players.map((p) => JOBS[p.job].salary),
    finished: [],
    turn: 0,
    over: false,
  };
  const s: LifeState = { players, start, table: start, rng: rng.rng, log: [], result: null };
  emit(s, { t: "turn", by: 0 });
  runCpus(s);
  return s;
}

// ---------------------------------------------------------------------------
// 進める
// ---------------------------------------------------------------------------

function emit(s: LifeState, ev: LifeEvent) {
  s.log.push(ev);
  s.table = step(s.table, ev);
}

/** サイコロをふって進む */
function roll(s: LifeState) {
  const by = s.table.turn;
  const n = 1 + Math.floor(random(s) * 6);
  emit(s, { t: "roll", by, n });
  for (let i = 0; i < n && s.table.pos[by] < GOAL; i++) {
    const to = s.table.pos[by] + 1;
    emit(s, { t: "step", by, to });
    // 給料日は、止まっても通りすぎてももらえる
    if (SQUARES[to].kind === "payday") emit(s, { t: "payday", by });
  }
  const at = s.table.pos[by];
  if (at === GOAL) emit(s, { t: "goal", by, rank: s.table.finished.length });
  else if (SQUARES[at].kind !== "payday") emit(s, { t: "land", by, sq: at });
  nextTurn(s);
}

/** 次の人へ（ゴールした人はとばす）。全員ゴールしたら終わり */
function nextTurn(s: LifeState) {
  const n = s.players.length;
  const t = s.table;
  if (t.finished.length === n) {
    finish(s);
    return;
  }
  let next = t.turn;
  do next = (next + 1) % n;
  while (t.finished.includes(next));
  emit(s, { t: "turn", by: next });
}

function finish(s: LifeState) {
  emit(s, { t: "end" });
  const m = s.table.money;
  const best = Math.max(...m);
  const winners = m.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  const names = winners.map((i) => s.players[i].name).join("と");
  s.result = {
    winners,
    text: winners.length > 1 ? `${names}が${best}万円で同じ！` : `${names}が${best}万円でいちばんのお金持ち！`,
  };
}

/** CPU の番を、人の番が来るか終わるまで進める（CPU もサイコロをふるだけ） */
function runCpus(s: LifeState) {
  let guard = 0;
  while (!s.result && s.players[s.table.turn].seat === null && guard++ < 1000) roll(s);
}

export function applyAction(state: LifeState, action: LifeAction, player: number): ApplyResult<LifeState> {
  if (state.result) return { ok: false, reason: "もう終わっています" };
  const pos = posOfSeat(state, player);
  if (pos < 0 || pos !== state.table.turn) return { ok: false, reason: "あなたの番ではありません" };
  if (action?.type !== "roll") return { ok: false, reason: "その操作はできません" };
  const s: LifeState = { ...state, log: [...state.log] };
  roll(s);
  runCpus(s);
  return { ok: true, state: s };
}

/** 番の人の席（CPU の番は自動で進むので、終わっていなければ必ず人の席） */
export function getTurn(s: LifeState): number {
  return s.players[s.table.turn]?.seat ?? 0;
}

/** 勝った人の席（人だけ） */
export function winnerSeats(s: LifeState): number[] {
  return (s.result?.winners ?? []).map((i) => s.players[i].seat).filter((x): x is number => x !== null);
}
