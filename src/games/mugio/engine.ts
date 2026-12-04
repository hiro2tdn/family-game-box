import type { ApplyResult } from "../../platform/types";
import type { CardKind, LogLine, MugioAction, MugioOptions, MugioResult, MugioState, Pending, Player } from "./types";

// ---------------------------------------------------------------------------
// カードの定義
// ---------------------------------------------------------------------------

export interface CardDef {
  name: string;
  /** カードの中に出す名前（長い名前は「|」で区切った所で折り返せる。絵は art.ts の CARD_ART） */
  label: string;
  /** 効果の説明（カードを選んだときに出す） */
  text: string;
  /** 1人を指名するか */
  target: boolean;
  /** 出すときに、渡すカードも1枚選ぶか */
  give: boolean;
  /** カードの色分け */
  tone: "mugio" | "hunt" | "move" | "info" | "plain";
}

export const CARD_DEFS: Record<CardKind, CardDef> = {
  start: { name: "スタート", label: "スタート", text: "これを持っている人から始めます。最初の番にこれを出します。出しても何も起きません。", target: false, give: false, tone: "plain" },
  mugio: { name: "むぎお", label: "むぎお", text: "これを持っている人が、むぎおを隠している人。手札がこの1枚だけのときに出せます。出せたら、むぎおは逃げ切り！ むぎおチームの勝ちです。", target: false, give: false, tone: "mugio" },
  found: { name: "ずばり当てる", label: "ずばり|当てる", text: "1人を指名。その人が「むぎお」を持っていたら、当てた側の勝ち。外れたら何も起きません。「当てられガード」を持っている人には効きません。1周目は出せません。", target: true, give: false, tone: "hunt" },
  sniff: { name: "1枚くんくん", label: "1枚|くんくん", text: "1人を指名して、その人の手札を1枚だけランダムに見ます（自分だけ見られます）。それが「むぎお」なら、当てた側の勝ち。1周目は出せません。", target: true, give: false, tone: "hunt" },
  sleep: { name: "当てられガード", label: "当てられ|ガード", text: "手札に持っている間は、「ずばり当てる」で当てられません。出しても何も起きません。", target: false, give: false, tone: "plain" },
  ally: { name: "むぎおの味方", label: "むぎおの|味方", text: "出すと、むぎおの味方になります（みんなに分かります）。むぎおが逃げ切れば勝ち、見つかったら負けです。", target: false, give: false, tone: "mugio" },
  trade: { name: "1枚交換", label: "1枚交換", text: "1人を指名して、お互いに1枚ずつ選んで交換します。", target: true, give: true, tone: "move" },
  pass: { name: "みんな次へ1枚", label: "みんな|次へ1枚", text: "全員が手札を1枚選んで、次の番の人に渡します。", target: false, give: true, tone: "move" },
  lottery: { name: "前の人から1枚", label: "前の人|から1枚", text: "全員が、一つ前の番の人の手札から1枚ランダムに引きます。", target: false, give: false, tone: "move" },
  peek: { name: "手札全部見る", label: "手札|全部見る", text: "1人を指名して、その人の手札を全部こっそり見ます（自分だけ見られます）。", target: true, give: false, tone: "info" },
  secret: { name: "むぎおのありか", label: "むぎおの|ありか", text: "今「むぎお」を持っている人が、自分だけに分かります。", target: false, give: false, tone: "info" },
  nap: { name: "何もなし", label: "何もなし", text: "何も起きません。", target: false, give: false, tone: "plain" },
};

/**
 * 配るカード＝人数ごとの「必ず入るカード」＋「ランダムに引くカード」。
 * 合わせて 人数×4 枚。ランダムな分は山（POOL）からシードで引くので、毎回中身が変わる
 */
const BASE: CardKind[] = ["start", "mugio", "found", "sleep"];
export const REQUIRED: Record<number, CardKind[]> = {
  3: [...BASE],
  4: [...BASE, "ally"],
  5: [...BASE, "ally", "ally"],
};

/** ランダムに引く山（種類ごとの枚数）。ここから 人数×4 −「必ず入るカード」の枚数だけ引く */
export const POOL: Partial<Record<CardKind, number>> = {
  found: 1,
  sleep: 1,
  ally: 2,
  trade: 3,
  pass: 2,
  lottery: 2,
  peek: 2,
  sniff: 2,
  secret: 2,
  nap: 5,
};

/** その人数で配るカード。`rand` は 0 以上 1 未満の乱数（シードから） */
export function deckFor(n: number, rand: () => number): CardKind[] {
  const required = REQUIRED[n] ?? REQUIRED[MIN_TABLE];
  const pool = (Object.entries(POOL) as [CardKind, number][]).flatMap(([k, c]) => Array<CardKind>(c).fill(k));
  const deck = [...required];
  while (deck.length < n * HAND_SIZE && pool.length > 0) {
    deck.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  }
  return deck;
}

export const HAND_SIZE = 4;
/** 人と CPU を合わせた人数 */
export const MIN_TABLE = 3;
export const MAX_TABLE = 5;
export const MIN_HUMANS = 1;
export const MAX_HUMANS = 5;

/** 人の呼び名の既定値（部屋で入れた名前がないときに使う。部屋の既定の名前と同じ並び） */
export const HUMAN_NAMES = ["豆柴", "こねこ", "パンダ", "きつね", "ペンギン", "くま"];
export const CPU_NAMES = ["うさぎ", "ハムスター", "インコ", "カメ", "ひよこ"];

// ---------------------------------------------------------------------------
// 乱数（シードから決まる。両端末で同じ結果になる）
// ---------------------------------------------------------------------------

function random(s: MugioState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function pick<T>(s: MugioState, list: T[]): T {
  return list[Math.floor(random(s) * list.length)];
}
function shuffle<T>(s: MugioState, list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------------
// 状態を調べる
// ---------------------------------------------------------------------------

export const clampHumans = (n: unknown) =>
  Math.min(MAX_HUMANS, Math.max(MIN_HUMANS, Math.round(typeof n === "number" && Number.isFinite(n) ? n : 2)));
/** 人の人数に合わせて、CPU の人数を全体で3〜5人になる範囲に収める */
export function cpuRange(humans: number): [number, number] {
  const h = clampHumans(humans);
  return [Math.max(0, MIN_TABLE - h), MAX_TABLE - h];
}
export function clampCpus(n: unknown, humans: number): number {
  const [lo, hi] = cpuRange(humans);
  return Math.min(hi, Math.max(lo, Math.round(typeof n === "number" && Number.isFinite(n) ? n : 2)));
}

export const kindOf = (s: MugioState, card: number): CardKind => s.cards[card];
const nextPos = (s: MugioState, pos: number) => (pos + 1) % s.players.length;
const prevPos = (s: MugioState, pos: number) => (pos + s.players.length - 1) % s.players.length;
export const holderOf = (s: MugioState): number => s.players.findIndex((p) => p.hand.some((c) => s.cards[c] === "mugio"));
const has = (s: MugioState, pos: number, kind: CardKind) => s.players[pos].hand.some((c) => s.cards[c] === kind);
export const posOfSeat = (s: MugioState, seat: number) => s.players.findIndex((p) => p.seat === seat);
/** 1周目（全員が1回ずつ番を終えるまで）か */
export const isFirstRound = (s: MugioState) => s.turnsTaken < s.players.length;

/** 手番の人以外に、選んでもらうことがあるとき、その人 */
export function chooserOf(p: Pending): number {
  return p.kind === "trade" ? p.target : p.queue[0];
}

/** 今操作する人（並び順の番号） */
export function actorPos(s: MugioState): number {
  return s.pending ? chooserOf(s.pending) : s.turn;
}

/** そのカードを出せないなら理由。出せるなら null */
export function cannotPlay(s: MugioState, pos: number, card: number): string | null {
  const hand = s.players[pos].hand;
  if (!hand.includes(card)) return "手札にないカードです";
  const kind = kindOf(s, card);
  if (s.turnsTaken === 0) return kind === "start" ? null : "最初は「スタート」を出します";
  if (kind === "mugio") return hand.length === 1 ? null : "「むぎお」は最後の1枚のときしか出せません";
  if ((kind === "found" || kind === "sniff") && isFirstRound(s)) {
    // 他に出せるカードがなければ、1周目でも出してよい
    const other = hand.some((c) => {
      const k = kindOf(s, c);
      return k !== "found" && k !== "sniff" && k !== "mugio";
    });
    if (other) return `「${CARD_DEFS[kind].name}」は1周目は出せません`;
  }
  return null;
}

export function playableCards(s: MugioState, pos: number): number[] {
  return s.players[pos].hand.filter((c) => cannotPlay(s, pos, c) === null);
}

/** 指名できる人 */
export function targetsFor(s: MugioState, pos: number): number[] {
  // 自分の次の番の人から順に
  return Array.from({ length: s.players.length - 1 }, (_, i) => (pos + 1 + i) % s.players.length);
}

/**
 * そのカードを出すとき、渡すカードも要るか（出したあと手元にカードが残っていて、
 * 1枚交換なら相手もカードを持っているとき）
 */
export function needsGive(s: MugioState, pos: number, card: number, target?: number): boolean {
  const kind = kindOf(s, card);
  if (!CARD_DEFS[kind].give) return false;
  if (s.players[pos].hand.length <= 1) return false;
  if (kind === "trade") return target !== undefined && s.players[target].hand.length > 0;
  return true;
}

/** 記録の `@3` を名前にする（自分なら「あなた」） */
export function renderText(s: MugioState, text: string, me: number | null = null): string {
  return text.replace(/@(\d)/g, (_, d: string) => (Number(d) === me ? "あなた" : s.players[Number(d)].name));
}

/** その人が見られる記録 */
export function visibleLog(s: MugioState, me: number | null): LogLine[] {
  return s.log.filter((l) => !l.to || (me !== null && l.to.includes(me)));
}

/**
 * 記録の一部（まだ画面に出していない分）を巻き戻して、その前の手札の枚数と、自分の手札を求める。
 * 画面で、カードが動いた場面を出すまで手札を変えないために使う（自分が出したカードも手札に戻す）
 */
export function rewindView(s: MugioState, me: number, unseen: LogLine[]): { counts: number[]; hand: number[] } {
  const counts = s.players.map((p) => p.hand.length);
  let hand = [...(s.players[me]?.hand ?? [])];
  for (const l of [...unseen].reverse()) {
    for (const [from, to] of l.moves ?? []) {
      counts[from]++;
      counts[to]--;
    }
    if (l.card && l.by !== undefined) counts[l.by]++;
    if (l.card && l.by === me && l.played !== undefined) hand.push(l.played);
    if (l.swap && l.to?.includes(me)) {
      if (l.swap.got !== undefined) hand = hand.filter((c) => c !== l.swap!.got);
      if (l.swap.gave !== undefined) hand.push(l.swap.gave);
    }
  }
  return { counts, hand: hand.sort((a, b) => a - b) };
}

/**
 * viewer から見て、他の人が「確かに持っている」と分かっているカード（並び順の番号 → カード番号）。
 * 記録の先頭から upTo 行目の前まで（viewer に見える行だけ）をたどって求める。
 * 手札全部見る・1枚くんくん・むぎおのありかで見たカード、自分が渡したカードは分かる。
 * 分からないカードを手放したら（どれが動いたか分からないので）、その人について分かっていたことは消える。
 * 画面で、相手の手札のうち分かっているカードを表にして出すのと、自分のカードを誰に知られているかを出すのに使う。
 * 同じ種類のカードは区別しないことがあるので、カード番号ではなく種類で使うこと
 */
export function knownCards(s: MugioState, viewer: number, upTo = s.log.length): number[][] {
  const n = s.players.length;
  const known: Set<number>[] = s.players.map(() => new Set());
  const log = s.log.slice(0, upTo);
  // 記録の先頭の手札の枚数（今の枚数から、記録を全部巻き戻す）
  const counts = rewindView(s, viewer, s.log).counts;
  const sees = (l: LogLine) => !l.to || l.to.includes(viewer);
  // 手放したカードを消す（同じ種類は区別しないので、番号が違えば同じ種類のものを消す）
  const drop = (k: Set<number>, card: number) => {
    if (k.delete(card)) return;
    const same = [...k].find((c) => s.cards[c] === s.cards[card]);
    if (same !== undefined) k.delete(same);
  };
  log.forEach((l, i) => {
    if (!sees(l)) return;
    if (l.by !== undefined && l.card) {
      if (l.played !== undefined) drop(known[l.by], l.played);
      counts[l.by]--;
    }
    if (l.shows) {
      // 分かっているカードは必ず手札にあるので、足すだけでよい
      for (const c of l.shows.cards) known[l.shows.who].add(c);
    }
    if (l.moves) {
      // 同じ番の中の、viewer の手札の出入り
      let sw: LogLine["swap"];
      for (let j = i + 1; j < log.length && log[j].by === undefined; j++) {
        if (log[j].swap && log[j].to?.includes(viewer)) sw = log[j].swap;
      }
      const moved = l.moves.map(([from, to]) => {
        let card: number | null = null;
        if (from === viewer) card = sw?.gave ?? null;
        else if (to === viewer) card = sw?.got ?? null;
        else {
          // 手札が全部分かっていて、どれも同じ種類なら、動いたカードの種類も分かる
          const k = [...known[from]];
          if (k.length > 0 && k.length === counts[from] && k.every((c) => s.cards[c] === s.cards[k[0]])) card = k[0];
        }
        return { from, to, card };
      });
      for (const m of moved) {
        if (m.from === viewer) continue;
        if (m.card !== null) drop(known[m.from], m.card);
        else known[m.from].clear();
      }
      for (const m of moved) {
        if (m.to !== viewer && m.card !== null) known[m.to].add(m.card);
        counts[m.from]--;
        counts[m.to]++;
      }
    }
  });
  known[viewer]?.clear();
  return known.map((k) => [...k].sort((a, b) => a - b)).slice(0, n);
}

const q = (kind: CardKind) => `「${CARD_DEFS[kind].name}」`;

// ---------------------------------------------------------------------------
// 始めの状態
// ---------------------------------------------------------------------------

export function createInitialState(options: MugioOptions, seed: number, humanCount = 2, names: string[] = []): MugioState {
  const humans = clampHumans(humanCount);
  const cpus = clampCpus(options?.cpus, humans);
  const n = humans + cpus;
  const s: MugioState = {
    players: [],
    cards: [],
    turn: 0,
    turnsTaken: 0,
    pending: null,
    rng: seed | 0,
    log: [],
    result: null,
    memo: Array(n).fill(null),
  };
  // 配るカード（必ず入るカード＋ランダムに引くカード）をシードで決める
  s.cards = deckFor(n, () => random(s));
  // 席順（人の場所）をシードで決める
  const order = shuffle(s, [...Array.from({ length: humans }, (_, i) => i), ...CPU_NAMES.slice(0, cpus)]);
  s.players = order.map(
    (o): Player =>
      typeof o === "number"
        ? { name: names[o] || HUMAN_NAMES[o], seat: o, hand: [], ally: false }
        : { name: o, seat: null, hand: [], ally: false },
  );
  const deck = shuffle(s, s.cards.map((_, i) => i));
  deck.forEach((c, i) => s.players[i % n].hand.push(c));
  for (const p of s.players) p.hand.sort((a, b) => a - b);
  s.turn = s.players.findIndex((p) => p.hand.some((c) => s.cards[c] === "start"));
  s.log.push({ text: `カードを${HAND_SIZE}枚ずつ配りました。${q("start")}を持っている@${s.turn}から始めます` });
  s.players.forEach((p, i) => {
    if (p.hand.some((c) => s.cards[c] === "mugio")) s.memo[i] = i;
  });
  runAuto(s);
  return s;
}

// ---------------------------------------------------------------------------
// 進める
// ---------------------------------------------------------------------------

function removeCard(p: Player, card: number) {
  p.hand = p.hand.filter((c) => c !== card);
}
function addCard(p: Player, card: number) {
  p.hand = [...p.hand, card].sort((a, b) => a - b);
}

function finish(s: MugioState, how: MugioResult["how"], holder: number, finder: number | null) {
  const team = new Set(s.players.map((p, i) => (p.ally || i === holder ? i : -1)).filter((i) => i >= 0));
  const all = s.players.map((_, i) => i);
  const winners = how === "escaped" ? all.filter((i) => team.has(i)) : all.filter((i) => !team.has(i));
  const allies = [...team].filter((i) => i !== holder);
  const allyText = allies.length ? `（味方：${allies.map((i) => `@${i}`).join("・")}）` : "";
  const text =
    how === "escaped"
      ? `むぎおは逃げ切って踊っています！ 隠していたのは@${holder}${allyText}`
      : `@${finder}がむぎおを見つけました！ 隠していたのは@${holder}${allyText}`;
  s.result = { winners, how, finder, holder, text };
  s.log.push({ text });
  s.pending = null;
}

/** 番を終えて、次の人へ（手札がない人はとばす） */
function endTurn(s: MugioState) {
  if (s.result) return;
  s.turnsTaken++;
  let pos = nextPos(s, s.turn);
  for (let i = 0; i < s.players.length; i++) {
    if (s.players[pos].hand.length > 0) break;
    s.log.push({ text: `@${pos}は手札がないので、とばします`, by: pos });
    pos = nextPos(s, pos);
  }
  s.turn = pos;
}

/** カードを出す（出せるかどうかは確かめ済み） */
function play(s: MugioState, pos: number, card: number, target?: number, give?: number) {
  const me = s.players[pos];
  const kind = kindOf(s, card);
  removeCard(me, card);
  const t = target ?? -1;
  s.log.push({
    text: CARD_DEFS[kind].target ? `@${pos}が${q(kind)}を出した → @${t}` : `@${pos}が${q(kind)}を出した`,
    card: kind,
    played: card,
    by: pos,
    target: CARD_DEFS[kind].target ? t : undefined,
  });

  switch (kind) {
    case "mugio":
      finish(s, "escaped", pos, null);
      return;
    case "found": {
      s.log.push({ text: `「むぎおを隠しているのは、@${t}！」`, quiet: true });
      if (has(s, t, "mugio") && !has(s, t, "sleep")) {
        finish(s, "caught", t, pos);
        return;
      }
      s.log.push({ text: "はずれ" });
      if (s.memo[pos] === t) s.memo[pos] = null;
      break;
    }
    case "sniff": {
      const hand = s.players[t].hand;
      if (hand.length === 0) {
        s.log.push({ text: `@${t}は手札がなかった` });
        break;
      }
      const c = pick(s, hand);
      s.log.push({ text: `@${pos}は@${t}の手札を1枚くんくん`, quiet: true });
      s.log.push({ text: `@${t}の${q(kindOf(s, c))}をかいだ`, to: [pos], shows: { who: t, cards: [c] } });
      if (kindOf(s, c) === "mugio") {
        finish(s, "caught", t, pos);
        return;
      }
      if (s.memo[pos] === t) s.memo[pos] = null;
      break;
    }
    case "peek": {
      const hand = s.players[t].hand;
      s.log.push({ text: `@${pos}は@${t}の手札をこっそり見た`, quiet: true });
      s.log.push({
        text: hand.length ? `@${t}の手札：${hand.map((c) => q(kindOf(s, c))).join("")}` : `@${t}は手札がなかった`,
        to: [pos],
        shows: { who: t, cards: [...hand] },
      });
      if (has(s, t, "mugio")) s.memo[pos] = t;
      else if (s.memo[pos] === t) s.memo[pos] = null;
      break;
    }
    case "secret": {
      const h = holderOf(s);
      s.log.push({ text: `@${pos}は、むぎおのありかをこっそり知った`, quiet: true });
      s.log.push({ text: `今「むぎお」を持っているのは@${h}`, to: [pos], shows: { who: h, cards: s.players[h].hand.filter((c) => kindOf(s, c) === "mugio") } });
      s.memo[pos] = h;
      break;
    }
    case "ally":
      me.ally = true;
      s.log.push({ text: `@${pos}はむぎおの味方になった`, quiet: true });
      break;
    case "trade": {
      if (me.hand.length === 0 || s.players[t].hand.length === 0) {
        s.log.push({ text: "交換できるカードがなかった" });
        break;
      }
      s.pending = { kind: "trade", actor: pos, target: t, give: give! };
      return;
    }
    case "pass": {
      const chosen: Record<number, number> = {};
      if (give !== undefined) chosen[pos] = give;
      const queue: number[] = [];
      for (let i = 1; i < s.players.length; i++) {
        const p = (pos + i) % s.players.length;
        if (s.players[p].hand.length > 0) queue.push(p);
      }
      s.pending = { kind: "pass", actor: pos, queue, chosen };
      if (queue.length === 0) resolvePass(s);
      return;
    }
    case "lottery": {
      const n = s.players.length;
      // 全員同時に引く：引く前の手札から決める
      const before = s.players.map((p) => [...p.hand]);
      const drawn: (number | null)[] = before.map((_, i) => {
        const from = before[prevPos(s, i)];
        return from.length ? pick(s, from) : null;
      });
      for (let i = 0; i < n; i++) {
        const c = drawn[i];
        if (c === null) continue;
        removeCard(s.players[prevPos(s, i)], c);
        addCard(s.players[i], c);
      }
      s.log.push({
        text: "みんな、一つ前の人の手札から1枚引いた",
        quiet: true,
        moves: drawn.flatMap((c, i): [number, number][] => (c === null ? [] : [[prevPos(s, i), i]])),
      });
      for (let i = 0; i < n; i++) {
        const got = drawn[i];
        const lost = drawn[nextPos(s, i)];
        const parts = [
          got !== null ? `@${prevPos(s, i)}から${q(kindOf(s, got))}を引いた` : `@${prevPos(s, i)}は手札がなかった`,
          lost !== null ? `${q(kindOf(s, lost))}を@${nextPos(s, i)}にひかれた` : "",
        ].filter(Boolean);
        s.log.push({
          text: parts.join("。"),
          to: [i],
          swap: {
            ...(got !== null ? { got, from: prevPos(s, i) } : {}),
            ...(lost !== null ? { gave: lost, to: nextPos(s, i) } : {}),
          },
        });
        if (got !== null && kindOf(s, got) === "mugio") s.memo[i] = i;
        if (lost !== null && kindOf(s, lost) === "mugio") s.memo[i] = nextPos(s, i);
      }
      break;
    }
    case "start":
    case "sleep":
    case "nap":
      break;
  }
  endTurn(s);
}

function resolveTrade(s: MugioState, back: number) {
  const p = s.pending;
  if (!p || p.kind !== "trade") return;
  const a = s.players[p.actor];
  const b = s.players[p.target];
  removeCard(a, p.give);
  removeCard(b, back);
  addCard(a, back);
  addCard(b, p.give);
  s.log.push({
    text: `@${p.actor}と@${p.target}が1枚ずつ交換した`,
    quiet: true,
    moves: [
      [p.actor, p.target],
      [p.target, p.actor],
    ],
  });
  s.log.push({
    text: `@${p.target}に${q(kindOf(s, p.give))}を渡して、${q(kindOf(s, back))}をもらった`,
    to: [p.actor],
    swap: { gave: p.give, to: p.target, got: back, from: p.target },
  });
  s.log.push({
    text: `@${p.actor}に${q(kindOf(s, back))}を渡して、${q(kindOf(s, p.give))}をもらった`,
    to: [p.target],
    swap: { gave: back, to: p.actor, got: p.give, from: p.actor },
  });
  if (kindOf(s, p.give) === "mugio") s.memo[p.actor] = p.target;
  if (kindOf(s, back) === "mugio") s.memo[p.target] = p.actor;
  s.pending = null;
  endTurn(s);
}

function resolvePass(s: MugioState) {
  const p = s.pending;
  if (!p || p.kind !== "pass") return;
  const n = s.players.length;
  const givers = Object.keys(p.chosen).map(Number);
  for (const g of givers) removeCard(s.players[g], p.chosen[g]);
  for (const g of givers) addCard(s.players[nextPos(s, g)], p.chosen[g]);
  s.log.push({ text: "みんな、1枚ずつ次の人に渡した", quiet: true, moves: givers.map((g): [number, number] => [g, nextPos(s, g)]) });
  for (let i = 0; i < n; i++) {
    const gave = p.chosen[i];
    const got = p.chosen[prevPos(s, i)];
    const parts = [
      gave !== undefined ? `@${nextPos(s, i)}に${q(kindOf(s, gave))}を渡した` : "",
      got !== undefined ? `@${prevPos(s, i)}から${q(kindOf(s, got))}をもらった` : "",
    ].filter(Boolean);
    if (parts.length)
      s.log.push({
        text: parts.join("。"),
        to: [i],
        swap: {
          ...(gave !== undefined ? { gave, to: nextPos(s, i) } : {}),
          ...(got !== undefined ? { got, from: prevPos(s, i) } : {}),
        },
      });
    if (gave !== undefined && kindOf(s, gave) === "mugio") s.memo[i] = nextPos(s, i);
    if (got !== undefined && kindOf(s, got) === "mugio") s.memo[i] = i;
  }
  s.pending = null;
  endTurn(s);
}

function choose(s: MugioState, pos: number, card: number) {
  const p = s.pending!;
  if (p.kind === "trade") {
    resolveTrade(s, card);
    return;
  }
  p.chosen[pos] = card;
  p.queue = p.queue.slice(1);
  if (p.queue.length === 0) resolvePass(s);
}

/** CPU の番と、CPU が選ぶことを、人の操作が要るところまで進める */
function runAuto(s: MugioState) {
  for (let guard = 0; guard < 500 && !s.result; guard++) {
    if (s.pending) {
      const c = chooserOf(s.pending);
      if (s.players[c].seat !== null) return;
      choose(s, c, cpuGive(s, c));
      continue;
    }
    if (s.players[s.turn].seat !== null) return;
    const m = cpuPlay(s, s.turn);
    play(s, s.turn, m.card, m.target, m.give);
  }
}

// ---------------------------------------------------------------------------
// CPU の考え方（シードの乱数で決まる）
// ---------------------------------------------------------------------------

/** 渡すカード：むぎおを持っていたら手放す。それ以外は「当てられガード」「ずばり当てる」をなるべく残す */
function cpuGive(s: MugioState, pos: number, except?: number): number {
  const hand = s.players[pos].hand.filter((c) => c !== except);
  const mugio = hand.find((c) => kindOf(s, c) === "mugio");
  if (mugio !== undefined) return mugio;
  const keep: CardKind[] = ["sleep", "found", "mugio"];
  const rest = hand.filter((c) => !keep.includes(kindOf(s, c)));
  return pick(s, rest.length ? rest : hand);
}

function cpuPlay(s: MugioState, pos: number): { card: number; target?: number; give?: number } {
  const me = s.players[pos];
  const legal = playableCards(s, pos);
  const byKind = (k: CardKind) => legal.find((c) => kindOf(s, c) === k);
  const others = targetsFor(s, pos);
  const withCards = others.filter((i) => s.players[i].hand.length > 0);
  const anyone = withCards.length ? withCards : others;
  const iHold = has(s, pos, "mugio");
  const onTeam = iHold || me.ally;
  const suspect = s.memo[pos] !== null && s.memo[pos] !== pos ? s.memo[pos] : null;

  const done = (card: number, target?: number) => {
    const give = needsGive(s, pos, card, target) ? cpuGive(s, pos, card) : undefined;
    return { card, target, give };
  };

  if (legal.length === 1) {
    const only = legal[0];
    return done(only, CARD_DEFS[kindOf(s, only)].target ? (suspect ?? pick(s, anyone)) : undefined);
  }

  if (onTeam) {
    // むぎおを持っていたら、まず手放したい
    if (iHold) {
      const trade = byKind("trade");
      if (trade !== undefined && withCards.length) return done(trade, pick(s, withCards));
      const pass = byKind("pass");
      if (pass !== undefined) return done(pass);
    }
    // 見つける側のカードは、むぎおを持っていない人に向けて使う
    const safe = legal.filter((c) => !["sleep", "found", "sniff"].includes(kindOf(s, c)));
    const card = pick(s, safe.length ? safe : legal);
    const k = kindOf(s, card);
    if (!CARD_DEFS[k].target) return done(card);
    const h = holderOf(s);
    const notHolder = anyone.filter((i) => i !== h);
    return done(card, pick(s, notHolder.length ? notHolder : anyone));
  }

  // 見つける側
  if (suspect !== null) {
    const found = byKind("found");
    if (found !== undefined) return done(found, suspect);
    const sniff = byKind("sniff");
    if (sniff !== undefined && s.players[suspect].hand.length <= 2) return done(sniff, suspect);
  }
  if (suspect === null) {
    const secret = byKind("secret");
    if (secret !== undefined) return done(secret);
    const peek = byKind("peek");
    if (peek !== undefined && withCards.length) return done(peek, pick(s, withCards));
    const found = byKind("found");
    if (found !== undefined && random(s) < 0.25) return done(found, pick(s, anyone));
  }
  const sniff = byKind("sniff");
  if (sniff !== undefined && withCards.length && random(s) < 0.5) return done(sniff, suspect ?? pick(s, withCards));

  const casual = legal.filter((c) => !["sleep", "found", "sniff"].includes(kindOf(s, c)));
  const card = pick(s, casual.length ? casual : legal);
  const k = kindOf(s, card);
  if (!CARD_DEFS[k].target) return done(card);
  if (k === "found" || k === "sniff") return done(card, suspect ?? pick(s, anyone));
  // 1枚交換・手札全部見るは、あやしい人以外へ（むぎおを受け取らないように）
  const notSuspect = withCards.filter((i) => i !== suspect);
  return done(card, pick(s, notSuspect.length ? notSuspect : anyone));
}

// ---------------------------------------------------------------------------
// 基盤から呼ばれるところ
// ---------------------------------------------------------------------------

const clone = (s: MugioState): MugioState => JSON.parse(JSON.stringify(s)) as MugioState;

export function applyAction(state: MugioState, action: MugioAction, player: number): ApplyResult<MugioState> {
  if (state.result) return { ok: false, reason: "ゲームは終わっています" };
  const pos = posOfSeat(state, player);
  if (pos < 0) return { ok: false, reason: "この席はゲームに参加していません" };
  if (actorPos(state) !== pos) return { ok: false, reason: "あなたの番ではありません" };
  if (!action || typeof action !== "object") return { ok: false, reason: "不正な操作です" };
  const s = clone(state);

  if (s.pending) {
    if (action.type !== "choose") return { ok: false, reason: "渡すカードを選んでください" };
    if (!s.players[pos].hand.includes(action.card)) return { ok: false, reason: "手札にないカードです" };
    choose(s, pos, action.card);
    runAuto(s);
    return { ok: true, state: s };
  }

  if (action.type !== "play") return { ok: false, reason: "カードを1枚出してください" };
  const why = cannotPlay(s, pos, action.card);
  if (why) return { ok: false, reason: why };
  const def = CARD_DEFS[kindOf(s, action.card)];
  let target: number | undefined;
  if (def.target) {
    if (typeof action.target !== "number" || !targetsFor(s, pos).includes(action.target)) {
      return { ok: false, reason: "指名する人を選んでください" };
    }
    target = action.target;
  }
  let give: number | undefined;
  if (needsGive(s, pos, action.card, target)) {
    if (typeof action.give !== "number" || action.give === action.card || !s.players[pos].hand.includes(action.give)) {
      return { ok: false, reason: "渡すカードを選んでください" };
    }
    give = action.give;
  }
  play(s, pos, action.card, target, give);
  runAuto(s);
  return { ok: true, state: s };
}

/** 次に操作する人の席（CPU の番は自動で進むので、ここでは必ず人の席になる） */
export function getTurn(s: MugioState): number {
  const seat = s.players[actorPos(s)]?.seat;
  return seat ?? 0;
}

/** 勝った人の席（人だけ） */
export function winnerSeats(s: MugioState): number[] {
  if (!s.result) return [];
  return s.result.winners.map((i) => s.players[i].seat).filter((x): x is number => x !== null);
}
