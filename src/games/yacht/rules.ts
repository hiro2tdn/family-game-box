import { defineRules } from "../../platform/types";
import { cpuAction } from "./cpu";
import { applyAction, BONUS, BONUS_AT, createInitialState, getResult, getTurn, SEAT_NAMES, type YachtAction, type YachtState } from "./engine";

/** yacht のルール（画面を除く。テストからも読む） */
export const rules = defineRules<YachtState, YachtAction, Record<string, never>>({
  id: "yacht",
  name: "サイコロ役作り",
  category: "dice",
  description: "5つのサイコロを1回の番に3回まで振って役を作り、表に点をつけていく。合計点が一番高い人の勝ち",
  minPlayers: 1,
  maxPlayers: 4,
  seats: { min: 2, max: 4 },
  cpuAction,
  playerNames: SEAT_NAMES.slice(0, 4),
  usesNames: true,
  howToPlay: [
    "自分の番に「振る」で5つのサイコロを振ります。1回の番に3回までふれます。",
    "2回目からは、残したいサイコロをタップすると「残す」になり、それ以外だけふりなおせます。",
    "振ったら、表の自分の列から役を1つ選び（もう一度タップで決定）、点をつけます。うすい数字が、つけられる点です。役に合わなければ0点です。",
    "役：1〜6の目（その目の合計）、チョイス（全部の合計）、4つ同じ・3つと2つ（全部の合計）、4つ並び（15点）、5つ並び（30点）、5つ同じ（50点）。",
    `1〜6の目の合計が${BONUS_AT}点以上なら、ボーナス${BONUS}点。`,
    "みんなの表がうまったら終わり。合計点が一番高い人の勝ちです。",
    "2〜4人で遊べます。人が足りないときや、もっと大ぜいで遊びたいときは CPU を入れられます。順番はゲームの最初にランダムで決まります。",
  ],
  defaultOptions: {},
  createInitialState: (_o, seed, players, names) => createInitialState(seed, players, names),
  applyAction,
  getTurn,
  getResult,
});
