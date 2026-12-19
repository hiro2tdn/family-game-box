import { raceRules } from "../../platform/kit/race";
import { seededRandom } from "../../platform/random";

/**
 * 旗揚げゲーム（早押し）：「赤上げて」「白下げないで、赤上げて」のような指示が出る。
 * 指示どおりの操作（赤上げ・赤下げ・白上げ・白下げの4つのボタンから1つ）を一番早く押した人に1点。
 * 間違えたら1点へる。「〜ないで」だけの指示は、だれも押さないのが正解
 */
export const FLAGS = [
  { name: "赤", css: "#d4463c" },
  { name: "白", css: "#ffffff" },
] as const;
/** 答えの番号：旗×2 + (上げる 0 / 下げる 1) */
export const answerOf = (flag: number, down: boolean) => flag * 2 + (down ? 1 : 0);
export const ANSWER_NAMES = ["赤上げ", "赤下げ", "白上げ", "白下げ"];

export interface Command {
  /** 画面に出す指示 */
  text: string;
  /** 正しい答え（null ならだれも押さないのが正解） */
  answer: number | null;
}

const verb = (down: boolean, not: boolean) => (down ? (not ? "下げないで" : "下げて") : not ? "上げないで" : "上げて");

/** できごとの種から指示を決める：ふつう5割・「〜ないで」だけ2割・「〜ないで、〜して」3割 */
export function commandOf(eventSeed: number): Command {
  const rand = seededRandom(eventSeed);
  const flag = Math.floor(rand() * 2);
  const down = rand() < 0.5;
  const kind = rand();
  if (kind < 0.5) return { text: `${FLAGS[flag].name}${verb(down, false)}`, answer: answerOf(flag, down) };
  if (kind < 0.7) return { text: `${FLAGS[flag].name}${verb(down, true)}`, answer: null };
  // ひっかけ：前半は「〜ないで」、後半の指示が本当
  const other = 1 - flag;
  const down2 = rand() < 0.5;
  return { text: `${FLAGS[other].name}${verb(down2, true)}、${FLAGS[flag].name}${verb(down, false)}`, answer: answerOf(flag, down) };
}

export const EVENTS = 14;

export const rules = raceRules({
  id: "hata",
  name: "旗揚げゲーム",
  description: "「赤上げて」「白下げないで」…指示どおりに旗のボタンを早く押す。ひっかけに注意",
  category: "classic",
  howToPlay: [
    "「赤上げて」「白下げて」のような指示が出ます。指示どおりのボタン（赤上げ・赤下げ・白上げ・白下げ）を押します。",
    "一番早く正しく押した人に1点。間違えたら1点へります。",
    "「赤上げないで」のように「〜ないで」だけの指示は、だれも押さないのが正解です。「白下げないで、赤上げて」なら「赤上げ」が正解です。",
  ],
  events: EVENTS,
  timeoutMs: 2600,
  answers: 4,
  judge: (seed, _event, answer) => commandOf(seed).answer === answer,
  cpuAnswer: (seed, _event, rand) => {
    const c = commandOf(seed);
    if (c.answer === null) return rand() < 0.15 ? Math.floor(rand() * 4) : null;
    return rand() < 0.8 ? c.answer : Math.floor(rand() * 4);
  },
});
