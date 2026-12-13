import { randInt } from "../../platform/kit/cpu";
import { labelOf, partyBase, partyRules, PARTY_HOWTO, type PartyBase } from "../../platform/kit/party";
import { mixSeed, seededRandom } from "../../platform/random";
import { rankResult } from "../../platform/ranking";
import { defineRules } from "../../platform/types";

/**
 * ジュースつぎ（表面張力ゲーム）：ひとり1つずつ、同じコップにジュースを注ぐ（みんな同時）。スマホの右の端を下げるとピッチャーから出る。
 * ふちを超えても、水面がぷくっと盛り上がって少しのあいだはあふれない（表面張力）。どこまで耐えるかは見えない（みんな同じ）。
 * 「おしまい」を押しても、出ているジュースは少しのあいだ流れつづける。あふれさせたら負け。あふれさせずに一番多く入れた人の勝ち。
 * 注いでいるあいだは、みんなのコップが見える（記録に残るのは、最後に入った量だけ）
 */
/** ふちまでの量（mL） */
export const FULL_ML = 200;
/** 記録できる一番多い量（mL。これより多くは弾く） */
export const MAX = 300;
/** 一番勢いよく出たときに、1秒でたまる量（mL） */
export const RATE = 200;
/** これより浅い傾き（度）では出ない／この傾きで一番勢いよく出る */
export const START_DEG = 6;
export const FULL_DEG = 30;
/** 流れが傾きに追いつくまでの時間（秒）：戻しても少し流れつづける */
export const LAG = 0.12;
/** 注げる時間（秒）。過ぎたら「おしまい」を押したことにする */
export const TIME = 10;

export interface JuiceCup {
  /** ここをこえたらあふれる（mL。200 がふち。見えない） */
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

/** このゲームのコップ（seed で決まる。みんな同じ） */
export function cupOf(seed: number): JuiceCup {
  const rand = seededRandom(mixSeed(seed, 100));
  return { limit: FULL_ML + randInt(rand, 8, 30) / 2, juice: randInt(rand, 0, JUICES.length - 1) };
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
  /** 席ごとの入れた量（mL。まだなら null） */
  amounts: (number | null)[];
}
export type JuiceAction = { type: "done"; amount: number };

export const isOver = (s: JuiceState) => s.amounts.every((a) => a !== null);
export const spilledOf = (s: JuiceState, amount: number) => amount > cupOf(s.seed).limit;
/** 順位の点：あふれさせた人は −1 */
export const scoresOf = (s: JuiceState) => s.amounts.map((a) => (a === null ? 0 : spilledOf(s, a) ? -1 : a));
export const mlText = (v: number) => `${v.toFixed(1)}mL`;

export const rules = defineRules<JuiceState, JuiceAction, Record<string, never>>({
  id: "juice",
  name: "ジュースつぎ",
  description: "ひとり1つのコップに、あふれる寸前まで注ぐ。表面張力でぷくっと耐える。あふれさせずに一番多く入れた人の勝ち",
  category: "action",
  howToPlay: [
    "みんな同時に、自分のコップにジュースを注ぎます。スマホを水平に持って、右の端を下げるとジュースが出ます（深く傾けるほど勢いよく）。",
    `注いだら「おしまい」。押しても、出ているジュースは少しのあいだ流れて入ります。${TIME}秒たつと「おしまい」を押したことになります。`,
    "ふちを超えても、水面がぷくっと盛り上がって少しは耐えます（表面張力）。どこまで耐えるかは分かりません（みんな同じコップ）。ふるえだしたら危ない！",
    "あふれさせたら負け。あふれさせずに一番多く入れた人の勝ちです。注いでいるあいだ、ほかの人のコップも見えます。",
    "傾きセンサーが使えないときは、コップのところを指で右に引っぱると傾けたことになります。画面の自動回転はオフにしておくと遊びやすいです。",
    PARTY_HOWTO,
  ],
  ...partyRules(),
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => {
    const base = partyBase(players, names);
    return { ...base, seed, amounts: Array(base.players).fill(null) };
  },
  applyAction: (s, a, player) => {
    if (isOver(s)) return { ok: false, reason: "ゲームはもう終わっています" };
    if (s.amounts[player] !== null) return { ok: false, reason: "もう注ぎ終わっています" };
    if (a?.type !== "done" || typeof a.amount !== "number" || !Number.isFinite(a.amount) || a.amount < 0 || a.amount > MAX) return { ok: false, reason: "注ぐ量がおかしい" };
    const amount = Math.round(a.amount * 10) / 10;
    return { ok: true, state: { ...s, amounts: s.amounts.map((v, i) => (i === player ? amount : v)) } };
  },
  getTurn: () => -1,
  getActors: (s) => s.amounts.flatMap((a, p) => (a === null ? [p] : [])),
  getResult: (s) =>
    isOver(s) ? rankResult(scoresOf(s), (i) => labelOf(s.names, i), "", "あふれさせずに入れた量", false, (v) => (v < 0 ? "あふれた" : mlText(v))) : null,
  // CPU（テスト用）：ふちを少し超えたあたりで止める（ときどきあふれる）
  cpuAction: (_s, _p, seed) => {
    const rand = seededRandom(seed);
    return { type: "done", amount: FULL_ML + rand() * 14 };
  },
});
