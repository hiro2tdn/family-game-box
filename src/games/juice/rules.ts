import { randInt } from "../../platform/kit/cpu";
import { labelOf, nextSeat, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { turnRules } from "../../platform/kit/turns";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ジュースつぎ（表面張力ゲーム）：1つのコップに、順番にジュースを注ぐ。スマホの右の端を下げるとピッチャーから出る。
 * ふちを超えても、水面がぷくっと盛り上がって少しのあいだはあふれない（表面張力）。どこまで耐えるかはコップごとに違い、見えない。
 * 自分の番には少しは必ず注ぐ（MIN 以上）。「おしまい」を押しても、出ているジュースは少しのあいだ流れつづける。
 * あふれさせた人に「こぼし」が1つ。コップを替えて、次の人から。全部のコップが終わって、こぼしが少ない人の勝ち
 */
/** 1回に注ぐ最低の量（コップの高さの％） */
export const MIN = 2;
/** 1回に注げる一番多い量（これより多くは弾く。あふれる前に止まらないことはないが、念のため） */
export const MAX = 120;
/** 一番勢いよく出たときに、1秒でたまる量（％） */
export const RATE = 30;
/** これより浅い傾き（度）では出ない／この傾きで一番勢いよく出る */
export const START_DEG = 6;
export const FULL_DEG = 30;
/** 流れが傾きに追いつくまでの時間（秒）：戻しても少し流れつづける */
export const LAG = 0.3;
/** 1回の番の時間（秒）。過ぎたら「おしまい」を押したことにする */
export const TURN_TIME = 15;

export interface JuiceCup {
  /** 始めに入っている量（％） */
  start: number;
  /** ここをこえたらあふれる（％。100 がふち。見えない） */
  limit: number;
  /** ジュースの種類（色） */
  juice: number;
}

export const JUICES = [
  { name: "オレンジ", color: "#f59a23", light: "#ffc56b" },
  { name: "ぶどう", color: "#8a4fc4", light: "#b98ae6" },
  { name: "りんご", color: "#e8b923", light: "#f8dc78" },
  { name: "いちご", color: "#ec5a7a", light: "#f79bb0" },
];

/** コップの数：始める人が全員同じ回数になるように（2人は4杯） */
export const cupCount = (players: number) => (players === 2 ? 4 : players);

/** k 杯目のコップ（seed で決まる。どの画面でも同じ） */
export function cupOf(seed: number, k: number): JuiceCup {
  const rand = seededRandom(mixSeed(seed, 100 + k));
  return { start: randInt(rand, 30, 55), limit: 100 + randInt(rand, 30, 100) / 10, juice: k % JUICES.length };
}

/** 傾き（右の端が下がると正の度）から、出る勢い（0〜1） */
export function pourOf(gamma: number): number {
  const f = (gamma - START_DEG) / (FULL_DEG - START_DEG);
  return Math.max(0, Math.min(1, f)) ** 1.5;
}

/** 流れを dt 秒すすめる（want は出したい勢い 0〜1）。弱まっていく流れは細くなったら止まる */
export function stepFlow(flow: number, want: number, dt: number): number {
  const f = flow + (want - flow) * Math.min(1, dt / LAG);
  return want < f && f < 0.03 ? 0 : f;
}

export interface JuiceState extends PartyBase {
  seed: number;
  turn: number;
  /** 今のコップ（0 から） */
  cup: number;
  /** 今のコップの量（％） */
  level: number;
  /** 席ごとのこぼした回数 */
  spills: number[];
  /** 直前のできごと（絵とひとことに使う） */
  last: { seat: number; amount: number; spilled: boolean; cup: number } | null;
}
export type JuiceAction = { type: "pour"; amount: number };

export const cupsOf = (s: JuiceState) => cupCount(s.players);
export const isOver = (s: JuiceState) => s.cup >= cupsOf(s);
/** k 杯目を始める人（1杯ごとに1人ずつずれる） */
export const starterOf = (s: { players: number }, k: number) => k % s.players;

export const rules = defineRules<JuiceState, JuiceAction, Record<string, never>>({
  id: "juice",
  name: "ジュースつぎ",
  description: "1つのコップに順番にジュースを注ぐ。ふちを超えても表面張力でぷくっと耐える。あふれさせた人の負け",
  category: "action",
  howToPlay: [
    "1つのコップに、順番にジュースを注ぎます。スマホを水平に持って、右の端を下げるとジュースが出ます（深く傾けるほど勢いよく）。",
    `自分の番には少しは必ず注ぎます。注いだら「おしまい」。押しても、出ているジュースは少しのあいだ流れて入ります。${TURN_TIME}秒たつと「おしまい」を押したことになります。`,
    "ふちを超えても、水面がぷくっと盛り上がって少しは耐えます（表面張力）。どこまで耐えるかはコップごとに違います。ふるえだしたら危ない！",
    "あふれさせた人に「こぼし」が1つ。コップを替えて次の人から始めます。全部のコップが終わって、こぼしが少ない人の勝ちです。",
    "傾きセンサーが使えないときは、コップのところを指で右に引っぱると傾けたことになります。画面の自動回転はオフにしておくと遊びやすいです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, turn: 0, cup: 0, level: cupOf(seed, 0).start, spills: Array(base.players).fill(0), last: null };
  },
  ...turnRules(isOver, (s, a, player) => {
    if (a?.type !== "pour" || typeof a.amount !== "number" || !Number.isFinite(a.amount) || a.amount < MIN || a.amount > MAX)
      return { ok: false, reason: "注ぐ量がおかしい" };
    const amount = Math.round(a.amount * 100) / 100;
    const level = s.level + amount;
    if (level <= cupOf(s.seed, s.cup).limit)
      return { ok: true, state: { ...s, level, turn: nextSeat(s, s.turn), last: { seat: player, amount, spilled: false, cup: s.cup } } };
    // あふれた：こぼしを1つ。次のコップは、次の人から
    const cup = s.cup + 1;
    return {
      ok: true,
      state: {
        ...s,
        cup,
        level: cupOf(s.seed, cup).start,
        turn: starterOf(s, cup),
        spills: s.spills.map((n, i) => (i === player ? n + 1 : n)),
        last: { seat: player, amount, spilled: true, cup: s.cup },
      },
    };
  }),
  getResult: (s) => (isOver(s) ? rankResult(s.spills, (i) => labelOf(s.names, i), "回", "こぼした回数が少ない", true) : null),
  // CPU：ふちの下では大きめに、ふちを超えたら少しずつ（強いほど、ふちを超えてからの見きわめがうまい）
  cpuAction: (s, _p, seed, level) => {
    const rand = seededRandom(seed);
    if (s.level < 96) return { type: "pour", amount: Math.max(MIN, Math.min(30, 97 - s.level) * (0.4 + rand() * 0.6)) };
    return { type: "pour", amount: MIN + rand() * [3, 1.5, 0.8][level] };
  },
});
