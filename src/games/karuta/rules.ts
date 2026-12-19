import { labelOf, partyBase, partyRules, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";
import { HIDDEN, hideSeed } from "../../platform/kit/hide";
import { COUNTDOWN_MS } from "../../platform/kit/timing";

/**
 * 絵合わせかるた（取り合い）：みんなで1つの場の札（FIELD 枚の絵）を取り合う。名前が読まれたら、その絵の札をタッチ。
 * 一番早くタッチした人がその札をもらう（READS 回読む。最後に、取った札の多い人の勝ち）。
 * 早さは、それぞれのスマホで「名前が出てから、タッチするまでの時間」（ms）をはかって送る。通信の遅れは勝ち負けに入らない
 * （遅れるのは結果が出るまでの時間だけ）。違う札をタッチしたら「お手つき」で、その回は取れない。
 * みんながタッチする（またはパスする）と、その回が決まる。時間切れや、もう勝てない（だれかがもっと早く正しい札をタッチした）ときは、画面がパスを送る。
 * だれも取れなかった札は「流れ」（場から消える）。絵は platform/ui/Pictures の番号
 */
export const PICTURE_COUNT = 18;
/** 場の札の数（3列×4段） */
export const FIELD = 12;
/** 読む回数（場の札のうちこの数だけ読む。最後まで読まれない札も残る） */
export const READS = 10;
/** 前の回の結果を見せる時間（ms）。そのあと次の名前を読む */
export const REVEAL_MS = 1600;
/** 1回の時間（ms）。これをすぎたらパス */
export const TIMEOUT_MS = 8000;

/** その回のタッチ：card はタッチした絵（null はパス）、ms は名前が出てからの時間 */
export interface KarutaTap {
  card: number | null;
  ms: number;
}

export interface KarutaState extends PartyBase {
  /** 乱数の種（ゲームの途中はスマホに送らない。view で隠す） */
  seed: number;
  /** 場の札（絵の番号。置き場所の順） */
  field: number[];
  /** 読む順（絵の番号） */
  order: number[];
  /** 今何回目か（0 から。READS で終わり） */
  read: number;
  /** その回のタッチ（席ごと。まだなら null） */
  taps: (KarutaTap | null)[];
  /** その回で、今までで一番早い正しいタッチの時間（ms。まだなければ null）。ほかの人のタッチは隠すので、画面は「もう取れない」をこれで知る */
  best: number | null;
  /** 場の札を取った席（置き場所ごと。まだ場にあれば null、流れは -1） */
  owner: (number | null)[];
  /** 前の回の結果（画面で見せる） */
  last: { read: number; card: number; winner: number | null; ms: number | null; wrong: number[] } | null;
}

export type KarutaAction = { type: "tap"; card: number | null; ms: number };

export const answerOf = (s: KarutaState): number | null => (s.read < READS ? s.order[s.read] : null);
export const countsOf = (s: KarutaState): number[] =>
  Array.from({ length: s.players }, (_, p) => s.owner.filter((o) => o === p).length);
export const karutaOver = (s: KarutaState): boolean => s.read >= READS;

export const rules = defineRules<KarutaState, KarutaAction, Record<string, never>>({
  id: "karuta",
  name: "絵合わせかるた",
  category: "action",
  description: "みんなで同じ場の札を取り合う。読まれた名前の絵を、一番早くタッチした人がもらえる",
  howToPlay: [
    `場に${FIELD}枚の絵の札が並びます。上に名前が出たら、その絵の札をすばやくタッチ。一番早くタッチした人が札をもらいます。`,
    "違う札をタッチすると「お手つき」で、その回は取れません。",
    "早さは、それぞれのスマホで名前が出てからタッチするまでの時間で比べます。通信の速さで不公平にはなりません。",
    `${READS}回読んで、取った札が一番多い人の勝ち。`,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    const rand = seededRandom(seed);
    const field = shuffled(
      Array.from({ length: PICTURE_COUNT }, (_, i) => i),
      rand,
    ).slice(0, FIELD);
    const order = shuffled(field, rand).slice(0, READS);
    return { ...base, seed, field, order, read: 0, taps: Array(base.players).fill(null), best: null, owner: Array(FIELD).fill(null), last: null };
  },
  applyAction: (s, a, player) => {
    if (karutaOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (a?.type !== "tap" || typeof a.ms !== "number" || !Number.isFinite(a.ms)) return { ok: false, reason: "その操作はできません" };
    if (s.taps[player] !== null) return { ok: false, reason: "この回はもうタッチしました" };
    if (a.card !== null) {
      const at = s.field.indexOf(a.card);
      if (at < 0 || s.owner[at] !== null) return { ok: false, reason: "その札はありません" };
    }
    const tap: KarutaTap = { card: a.card, ms: Math.round(Math.max(0, Math.min(TIMEOUT_MS, a.ms))) };
    const taps = s.taps.map((t, p) => (p === player ? tap : t));
    const right = tap.card !== null && tap.card === s.order[s.read];
    const best = right && (s.best === null || tap.ms < s.best) ? tap.ms : s.best;
    if (taps.some((t) => t === null)) return { ok: true, state: { ...s, taps, best } };
    return { ok: true, state: resolve(s, taps as KarutaTap[]) };
  },
  getTurn: () => -1,
  // 時間をはかるのは、名前が出てから（始めは 3・2・1 のあと、次からは前の回の結果を見せたあと。Board と同じ）
  clock: (s) =>
    karutaOver(s)
      ? null
      : { key: `r${s.read}`, delayMs: s.read === 0 && s.taps.every((t) => t === null) ? COUNTDOWN_MS : s.last && s.last.read === s.read - 1 ? REVEAL_MS : 0 },
  getActors: (s) => (karutaOver(s) ? [] : s.taps.flatMap((t, p) => (t === null ? [p] : []))),
  cpuAction: (s, _p, seed) => {
    const rand = seededRandom(seed);
    const answer = answerOf(s)!;
    const r = rand();
    const ms = Math.round(600 + rand() * 2400);
    if (r < 0.75) return { type: "tap", card: answer, ms };
    const others = s.field.filter((c, i) => c !== answer && s.owner[i] === null);
    if (r < 0.88 && others.length) return { type: "tap", card: others[Math.floor(rand() * others.length)], ms };
    return { type: "tap", card: null, ms: TIMEOUT_MS };
  },
  // この先に読む札は隠す（今読んでいる札までわかる）。ほかの人のタッチ（札と時間）は、その回が決まるまで隠す
  view: (s, seat) => ({
    ...hideSeed(s),
    order: s.order.map((c, i) => (i <= s.read ? c : HIDDEN)),
    taps: s.taps.map((t, p) => (t && p !== seat ? { card: HIDDEN, ms: HIDDEN } : t)),
  }),
  getResult: (s) =>
    karutaOver(s) ? rankResult(countsOf(s), (i) => labelOf(s.names, i), "枚", "取った札") : null,
});

/** みんながタッチした：一番早く正しい札をタッチした人が取る（同じ時間ならシードで決める） */
function resolve(s: KarutaState, taps: KarutaTap[]): KarutaState {
  const answer = s.order[s.read];
  const right = taps.flatMap((t, p) => (t.card === answer ? [{ p, ms: t.ms }] : []));
  const best = right.length ? Math.min(...right.map((x) => x.ms)) : null;
  const tied = right.filter((x) => x.ms === best);
  const winner = tied.length ? tied[Math.floor(seededRandom(mixSeed(s.seed, 500 + s.read))() * tied.length)].p : null;
  const at = s.field.indexOf(answer);
  const owner = s.owner.map((o, i) => (i === at ? (winner ?? -1) : o));
  const wrong = taps.flatMap((t, p) => (t.card !== null && t.card !== answer ? [p] : []));
  return {
    ...s,
    owner,
    read: s.read + 1,
    taps: Array(s.players).fill(null),
    best: null,
    last: { read: s.read, card: answer, winner, ms: winner === null ? null : best, wrong },
  };
}
