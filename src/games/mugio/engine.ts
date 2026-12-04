import type { ApplyResult } from "../../platform/types";
import type { CardKind, MugioAction, MugioEvent, MugioOptions, MugioState, Player, Table } from "./types";

// ---------------------------------------------------------------------------
// カードの定義
// ---------------------------------------------------------------------------

export interface CardDef {
  name: string;
  /** おやつなら点数（おやつでなければ 0） */
  points: number;
  /** 説明 */
  text: string;
}

export const CARD_DEFS: Record<CardKind, CardDef> = {
  bone: { name: "ほね", points: 1, text: "おやつ。1点。" },
  cookie: { name: "クッキー", points: 2, text: "おやつ。2点。" },
  jerky: { name: "ささみ", points: 3, text: "おやつ。3点。" },
  feast: { name: "ごちそう", points: 5, text: "おやつ。5点。" },
  crow: { name: "カラス", points: 0, text: "1羽目はだいじょうぶ。2羽目が来ると、場のおやつが床に落ちて番がおわり。" },
  mugio: { name: "むぎお", points: 0, text: "踊って、カラスを1羽追い払う。使わずに持ち帰ると2点。" },
};

/** カードの並び（説明や袋の中身を出す順） */
export const KINDS: CardKind[] = ["bone", "cookie", "jerky", "feast", "mugio", "crow"];
export const TREATS: CardKind[] = ["bone", "cookie", "jerky", "feast"];

/** 袋の中身（種類ごとの枚数） */
export const BAG: Record<CardKind, number> = { bone: 9, cookie: 7, jerky: 5, feast: 3, mugio: 3, crow: 13 };
/** むぎおを使わずに持ち帰ったときの点数 */
export const MUGIO_BONUS = 2;

/** 人と CPU を合わせた人数 */
export const MIN_TABLE = 2;
export const MAX_TABLE = 4;
export const MIN_HUMANS = 1;
export const MAX_HUMANS = 4;
export const ROUND_CHOICES = [3, 4, 5];
export const DEFAULT_ROUNDS = 4;

/** 人の呼び名の既定値（部屋で入れた名前がないときに使う。部屋の既定の名前と同じ並び） */
export const HUMAN_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];
export const CPU_NAMES = ["うさぎ", "ハムスター", "インコ"];

// ---------------------------------------------------------------------------
// 乱数（シードから決まる。両端末で同じ結果になる）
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
/** 人の人数に合わせて、CPU の人数を全体で2〜4人になる範囲に収める */
export function cpuRange(humans: number): [number, number] {
  const h = clampHumans(humans);
  return [Math.max(0, MIN_TABLE - h), MAX_TABLE - h];
}
export function clampCpus(n: unknown, humans: number): number {
  const [lo, hi] = cpuRange(humans);
  return Math.min(hi, Math.max(lo, num(n, 2)));
}
export function clampRounds(n: unknown): number {
  const r = num(n, DEFAULT_ROUNDS);
  return ROUND_CHOICES.includes(r) ? r : DEFAULT_ROUNDS;
}

// ---------------------------------------------------------------------------
// テーブルの様子（できごとを1つずつ当てはめる。画面で途中の様子を出すのにも使う）
// ---------------------------------------------------------------------------

const count = (list: CardKind[], kind: CardKind) => list.filter((k) => k === kind).length;
const removeOne = (list: CardKind[], kind: CardKind) => {
  const i = list.indexOf(kind);
  return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
};
export const treatPoints = (list: CardKind[]) => list.reduce((a, k) => a + CARD_DEFS[k].points, 0);
export const bagLeft = (t: Table) => KINDS.reduce((a, k) => a + t.left[k], 0);

/** 今やめたら持ち帰れる点数（場と床のおやつ＋場のむぎお） */
export function stake(t: Table): number {
  return treatPoints(t.field) + treatPoints(t.floor) + count(t.field, "mugio") * MUGIO_BONUS;
}

/** できごとを1つ当てはめた様子 */
export function step(t: Table, ev: MugioEvent): Table {
  switch (ev.t) {
    case "turn":
      return { ...t, turn: ev.by, round: ev.round, order: ev.order, field: [], drawn: 0 };
    case "draw":
      return { ...t, field: [...t.field, ev.card], drawn: t.drawn + 1, left: { ...t.left, [ev.card]: t.left[ev.card] - 1 } };
    case "chase":
      return { ...t, field: removeOne(removeOne(t.field, "crow"), "mugio") };
    case "bust":
      return { ...t, floor: [...t.floor, ...t.field.filter((k) => CARD_DEFS[k].points > 0)], field: [] };
    case "bank": {
      const scores = [...t.scores];
      scores[ev.by] += ev.points;
      return { ...t, scores, field: [], floor: [] };
    }
    case "refill":
      return { ...t, left: { ...ev.left } };
    case "end":
      return { ...t, over: true };
  }
}

/** できごとを先頭から upTo 個当てはめた様子（画面で、まだ出していないできごとの前の様子を出す） */
export function tableAt(s: MugioState, upTo: number): Table {
  return s.log.slice(0, upTo).reduce(step, s.start);
}

// ---------------------------------------------------------------------------
// 状態を調べる
// ---------------------------------------------------------------------------

export const posOfSeat = (s: MugioState, seat: number) => s.players.findIndex((p) => p.seat === seat);

/** 番の人が「やめて持ち帰る」を選べるか（1枚もめくっていなければ選べない） */
export const canStop = (t: Table) => t.drawn > 0 && !t.over;

/** 次にめくったら、おやつが床に落ちるかもしれないか（場にカラスが1羽いる） */
export const inDanger = (t: Table) => count(t.field, "crow") > 0;

/** 次にめくるとカラスが出る見込み（0〜1） */
export function crowChance(t: Table): number {
  const n = bagLeft(t);
  return n > 0 ? t.left.crow / n : 0;
}

// ---------------------------------------------------------------------------
// 始めの状態
// ---------------------------------------------------------------------------

export function createInitialState(options: MugioOptions, seed: number, humanCount = 2, names: string[] = []): MugioState {
  const humans = clampHumans(humanCount);
  const cpus = clampCpus(options?.cpus, humans);
  const rounds = clampRounds(options?.rounds);
  const rng = { rng: seed | 0 };
  // 席順（人の場所）をシードで決める
  const order = shuffle(rng, [...Array.from({ length: humans }, (_, i) => i), ...CPU_NAMES.slice(0, cpus)]);
  const players = order.map(
    (o): Player => (typeof o === "number" ? { name: names[o] || HUMAN_NAMES[o], seat: o } : { name: o, seat: null }),
  );
  const bag = shuffle(
    rng,
    KINDS.flatMap((k) => Array<CardKind>(BAG[k]).fill(k)),
  );
  // CPU の大胆さ（0.75〜1.35）。人それぞれのクセを出す
  const bold = players.map((p) => (p.seat === null ? 0.75 + random(rng) * 0.6 : 1));
  const start: Table = {
    scores: players.map(() => 0),
    turn: 0,
    round: 1,
    order: [],
    field: [],
    floor: [],
    drawn: 0,
    left: { ...BAG },
    over: false,
  };
  const s: MugioState = { players, rounds, start, table: start, bag, used: [], rng: rng.rng, bold, log: [], result: null };
  const first = roundOrder(start.scores, 1);
  emit(s, { t: "turn", by: first[0], round: 1, order: first });
  runCpus(s);
  return s;
}

// ---------------------------------------------------------------------------
// 進める
// ---------------------------------------------------------------------------

function emit(s: MugioState, ev: MugioEvent) {
  s.log.push(ev);
  s.table = step(s.table, ev);
}

/** 番を終えて次の人へ。全員が決まった回数の番を終えたら終わり */
function nextTurn(s: MugioState) {
  const t = s.table;
  const i = t.order.indexOf(t.turn);
  if (i + 1 < t.order.length) {
    emit(s, { t: "turn", by: t.order[i + 1], round: t.round, order: t.order });
    return;
  }
  const round = t.round + 1;
  if (round > s.rounds) {
    finish(s);
    return;
  }
  const order = roundOrder(t.scores, round);
  emit(s, { t: "turn", by: order[0], round, order });
}

/**
 * その周の番の順：点数の多い人から（いちばん少ない人が最後）。
 * 最後の番の人は点差を見て勝負でき、床のおやつももらいやすいので、その有利を負けている人に回す。
 * 同点なら席順で、最初の人を1周ごとに1つずつずらす
 */
export function roundOrder(scores: number[], round: number): number[] {
  const n = scores.length;
  const seats = scores.map((_, i) => (i + round - 1) % n);
  return [...seats].sort((a, b) => scores[b] - scores[a] || seats.indexOf(a) - seats.indexOf(b));
}

function finish(s: MugioState) {
  emit(s, { t: "end" });
  const scores = s.table.scores;
  const best = Math.max(...scores);
  const winners = scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  const names = winners.map((i) => s.players[i].name).join("と");
  s.result = { winners, text: winners.length > 1 ? `${names}が${best}点で同点！` : `${names}が${best}点でいちばん！` };
}

/** 1枚めくる */
function draw(s: MugioState) {
  const by = s.table.turn;
  if (s.bag.length === 0) {
    // 使い終わったカードを混ぜて袋に戻す
    s.bag = shuffle(s, s.used);
    s.used = [];
    const left = Object.fromEntries(KINDS.map((k) => [k, count(s.bag, k)])) as Record<CardKind, number>;
    emit(s, { t: "refill", left });
  }
  const card = s.bag.pop()!;
  emit(s, { t: "draw", by, card });
  const f = s.table.field;
  if (count(f, "crow") > 0 && count(f, "mugio") > 0) {
    // むぎおが踊って、カラスを1羽追い払う
    emit(s, { t: "chase", by });
    s.used.push("crow", "mugio");
  } else if (count(f, "crow") >= 2) {
    // カラスが2羽そろった：おやつは床へ、カラスは袋の外へ
    s.used.push(...f.filter((k) => CARD_DEFS[k].points === 0));
    emit(s, { t: "bust", by });
    nextTurn(s);
  }
}

/** やめて持ち帰る */
function stop(s: MugioState) {
  const t = s.table;
  s.used.push(...t.field, ...t.floor);
  emit(s, { t: "bank", by: t.turn, points: stake(t) });
  nextTurn(s);
}

/** CPU の判断：もう1枚めくるか */
export function cpuWantsDraw(s: MugioState): boolean {
  const t = s.table;
  if (t.drawn === 0) return true;
  // 場にカラスがいなければ、次で落とすことはない
  if (!inDanger(t)) return true;
  const p = crowChance(t);
  const pot = stake(t);
  // 次の1枚の平均の点数（カラス以外）
  const rest = bagLeft(t) - t.left.crow;
  const gain = rest > 0 ? (TREATS.reduce((a, k) => a + t.left[k] * CARD_DEFS[k].points, 0) + t.left.mugio * MUGIO_BONUS) / rest : 0;
  let bold = s.bold[t.turn];
  // 最後の番で負けていたら、追いつくまでめくる
  const last = t.round === s.rounds && t.turn === t.order[t.order.length - 1];
  const leader = Math.max(...t.scores.filter((_, i) => i !== t.turn));
  if (last) return t.scores[t.turn] + pot <= leader;
  if (t.round === s.rounds && t.scores[t.turn] + pot < leader) bold *= 1.4;
  return (1 - p) * gain * bold > p * pot;
}

/** CPU の番を、人の番が来るか終わるまで進める */
function runCpus(s: MugioState) {
  let guard = 0;
  while (!s.result && s.players[s.table.turn].seat === null && guard++ < 1000) {
    if (cpuWantsDraw(s)) draw(s);
    else stop(s);
  }
}

export function applyAction(state: MugioState, action: MugioAction, player: number): ApplyResult<MugioState> {
  if (state.result) return { ok: false, reason: "もう終わっています" };
  const pos = posOfSeat(state, player);
  if (pos < 0 || pos !== state.table.turn) return { ok: false, reason: "あなたの番ではありません" };
  if (action?.type !== "draw" && action?.type !== "stop") return { ok: false, reason: "その操作はできません" };
  if (action.type === "stop" && !canStop(state.table)) return { ok: false, reason: "まず1枚めくってください" };
  const s: MugioState = { ...state, bag: [...state.bag], used: [...state.used], log: [...state.log] };
  if (action.type === "draw") draw(s);
  else stop(s);
  runCpus(s);
  return { ok: true, state: s };
}

/** 番の人の席（CPU の番は自動で進むので、終わっていなければ必ず人の席） */
export function getTurn(s: MugioState): number {
  return s.players[s.table.turn]?.seat ?? 0;
}

/** 勝った人の席（人だけ） */
export function winnerSeats(s: MugioState): number[] {
  return (s.result?.winners ?? []).map((i) => s.players[i].seat).filter((x): x is number => x !== null);
}
