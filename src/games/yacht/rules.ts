import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, BONUS, BONUS_AT, createInitialState, getResult, getTurn, SEAT_NAMES, type YachtAction, type YachtState } from "./engine";

/** yacht のルール（画面を除く。テストからも読む） */
export const rules = defineRules<YachtState, YachtAction, Record<string, never>>({
  id: "yacht",
  name: "サイコロ役づくり",
  category: "dice",
  description: "5つのサイコロを1回の番に3回までふって役を作り、表に点をつけていく。合計点がいちばん高い人の勝ち（2〜4人。足りない席は CPU）",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "自分の番に「ふる」で5つのサイコロをふります。1回の番に3回までふれます。",
    "2回目からは、のこしたいサイコロをタップすると「のこす」になり、それ以外だけふりなおせます。",
    "ふったら、表の自分の列から役を1つえらび（もう一度タップで決定）、点をつけます。うすい数字が、つけられる点です。役に合わなければ0点です。",
    "役：1〜6の目（その目の合計）、チョイス（ぜんぶの合計）、4つ同じ・3つと2つ（ぜんぶの合計）、4つならび（15点）、5つならび（30点）、5つ同じ（50点）。",
    `1〜6の目の合計が${BONUS_AT}点以上なら、ボーナス${BONUS}点。`,
    "みんなの表がうまったら終わり。合計点がいちばん高い人の勝ちです。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームのはじめにランダムで決まります。",
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => createInitialState(seed, players, names),
  applyAction,
  getTurn,
  getResult,
});
