import type { ChallengeAction, ChallengeOptions, ChallengeState } from "../../platform/kit/challenge";
import { partyRules } from "../../platform/kit/party";
import { defineRules } from "../../platform/types";
import { pickRules } from "./pick";
import { MISSES, voiceRules, type PiVoiceAction, type PiVoiceState } from "./voice";

/**
 * 円周率チャレンジ：円周率の続きを、どこまで言えるか。答え方をゲームの準備で選ぶ。
 * - pick（2つから選ぶ）：みんな同時に、それぞれのペースで進む（pick.ts）
 * - voice（声で言う）：1人ずつ順番に、マイクに向かって言う（voice.ts）
 * 進み方が違うので、状態も操作も別々に持ち、ここは選んだ方に渡すだけ
 */
export type PiMode = "pick" | "voice";
export const MODES: { value: PiMode; label: string }[] = [
  { value: "pick", label: "2つから選ぶ" },
  { value: "voice", label: "声で言う" },
];

/** mode のほかは、「2つから選ぶ」の設定（pick.ts） */
export type PiOptions = { mode?: PiMode; size?: number; differ?: number };
export type PiState = ChallengeState | PiVoiceState;
export type PiAction = ChallengeAction | PiVoiceAction;

/** 選んだ答え方（知らない値は「2つから選ぶ」） */
export const modeOf = (o: { mode?: unknown } | null | undefined): PiMode => (o?.mode === "voice" ? "voice" : "pick");
/** 「2つから選ぶ」の設定だけ */
export const pickOptions = (o: PiOptions | null | undefined): ChallengeOptions => {
  const { mode: _mode, ...rest } = o ?? {};
  return rest as ChallengeOptions;
};
/** 「声で言う」のゲームか */
export const isVoice = (s: PiState): s is PiVoiceState => "runs" in s;

export const rules = defineRules<PiState, PiAction, PiOptions>({
  id: "pi",
  name: "円周率チャレンジ",
  description: "3.14159… の続きを、何桁まで言えるかな。答え方は、2つから選ぶか、声で言うか",
  category: "deduce",
  howToPlay: [
    "円周率の続きを答えます。一番多くの桁まで進んだ人の勝ち。答え方は準備のときに選びます。",
    "「2つから選ぶ」：みんな同時に、続きの5桁か10桁を2つから選びます。まちがえるまで、自分のペースで続けられます。時間の制限はありません。",
    "「声で言う」：順番に、マイクのボタンを押して「いち、よん、いち、ご…」と声に出します。順番はゲームの最初にランダムで決まり、挑戦は1人1回です。",
    `「声で言う」は${MISSES}回まちがえるまで続けられます。聞きまちがいもあるので、2回までは同じ桁から言い直せます。声が途切れても、続きから言えば大丈夫。`,
    "マイクを使えないときは、数字のボタンでも遊べます。声の聞き取りにはスマホ（ブラウザ）の機能を使います。",
  ],
  ...partyRules(1),
  defaultOptions: { mode: "pick", ...pickRules.defaultOptions },
  createInitialState: (o, seed, players, names) =>
    modeOf(o) === "voice" ? voiceRules.createInitialState(seed, players, names) : pickRules.createInitialState(pickOptions(o), seed, players, names),
  applyAction: (s, a, player) => (isVoice(s) ? voiceRules.applyAction(s, a as PiVoiceAction, player) : pickRules.applyAction(s, a as ChallengeAction, player)),
  getTurn: (s) => (isVoice(s) ? voiceRules.getTurn(s) : pickRules.getTurn(s)),
  getActors: (s) => (isVoice(s) ? [voiceRules.getTurn(s)].filter((p) => p >= 0) : pickRules.getActors!(s)),
  view: (s, seat) => (isVoice(s) ? s : pickRules.view!(s, seat)),
  quietAction: (a) => a?.type === "say" && voiceRules.quietAction(a),
  getResult: (s) => (isVoice(s) ? voiceRules.getResult(s) : pickRules.getResult(s)),
  cpuAction: (s, p, seed, level) => (isVoice(s) ? voiceRules.cpuAction(s, seed) : pickRules.cpuAction!(s, p, seed, level)),
});
