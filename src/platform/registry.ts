import { boxes } from "../games/boxes";
import { connect } from "../games/connect";
import { inuneko } from "../games/inuneko";
import { pairs } from "../games/pairs";
import { reversi } from "../games/reversi";
import { yacht } from "../games/yacht";
import { takenoko } from "../games/takenoko";
import { stopwatch } from "../games/stopwatch";
import { mole } from "../games/mole";
import { auction } from "../games/auction";
import { whoisit } from "../games/whoisit";
import { sevens } from "../games/sevens";
import { climb } from "../games/climb";
import { cheat } from "../games/cheat";
import { mines } from "../games/mines";
import { halma } from "../games/halma";
import { battleship } from "../games/battleship";
import { checkers } from "../games/checkers";
import { rensa } from "../games/rensa";
import { daruma } from "../games/daruma";
import { isutori } from "../games/isutori";
import { tataite } from "../games/tataite";
import { karuta } from "../games/karuta";
import { wordwolf } from "../games/wordwolf";
import { rowcards } from "../games/rowcards";
import { cave } from "../games/cave";
import { sushi } from "../games/sushi";
import { artillery } from "../games/artillery";
import { hitblow } from "../games/hitblow";
import { nazori } from "../games/nazori";
import { pancake } from "../games/pancake";
import { hata } from "../games/hata";
import { kingyo } from "../games/kingyo";
import { silent } from "../games/silent";
import { quickshed } from "../games/quickshed";
import { gomoku } from "../games/gomoku";
import { curling } from "../games/curling";
import { drawquiz } from "../games/drawquiz";
import { kabuse } from "../games/kabuse";
import { hasami } from "../games/hasami";
import { mill } from "../games/mill";
import { hex } from "../games/hex";
import { chess } from "../games/chess";
import { gunjin } from "../games/gunjin";
import { fakeartist } from "../games/fakeartist";
import { thief } from "../games/thief";
import { juice } from "../games/juice";
import { goodbad } from "../games/goodbad";
import { blocks } from "../games/blocks";
import { onecard } from "../games/onecard";
import { bamboo } from "../games/bamboo";
import { village } from "../games/village";
import { pi } from "../games/pi";
import { pivoice } from "../games/pivoice";
import { DEFAULT_GAME_ID, forE2e } from "./rules";
import type { AnyGameModule } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足し、READINGS に名前の読みを足すだけで追加できる（並びは名前の読みで決まる） */
const ALL: AnyGameModule[] = [
  // 並びは関係ない（画面では名前の読みの順）
  reversi, inuneko, chess, checkers, hasami, gunjin, goodbad, halma,
  gomoku, connect, kabuse, hex, mill, boxes, blocks,
  cheat, climb, sevens, onecard, quickshed, rowcards, sushi, bamboo,
  yacht, auction, cave, silent,
  hitblow, battleship, mines, thief, whoisit, pairs, drawquiz, fakeartist, nazori, wordwolf, pi, pivoice,
  karuta, kingyo, mole, hata, tataite, isutori, takenoko, daruma, curling, juice, pancake, artillery, stopwatch, rensa, village,
];

/** ゲームの名前の読み（ひらがな）。ゲーム選択の一覧は、この五十音順に並べる */
export const READINGS: Record<string, string> = {
  artillery: "ゆきがっせん",
  auction: "すうじおおくしょん",
  bamboo: "ばんぶうまあじゃん",
  battleship: "ふねさがし",
  blocks: "ぶろっくじんとり",
  boxes: "どっとあんどぼっくす",
  cave: "どうくつたんけん",
  cheat: "だうと",
  checkers: "ちぇっかあ",
  chess: "ちぇす",
  climb: "だいふごう",
  connect: "よんもくならべ",
  curling: "かありんぐ",
  daruma: "だるまさんがころんだ",
  drawquiz: "おえかきくいず",
  fakeartist: "おえかきすぱい",
  gomoku: "ごもくならべ",
  goodbad: "いいこわるいこ",
  gunjin: "ぐんじんしょうぎ",
  halma: "ぴょんぴょんおひっこし",
  hasami: "はさみしょうぎ",
  hata: "はたあげげえむ",
  hex: "へっくす",
  hitblow: "ひっとあんどぶろお",
  inuneko: "いぬねこしょうぎ",
  isutori: "いすとりげえむ",
  juice: "じゅうすつぎ",
  kabuse: "かぶせてさんもく",
  karuta: "えあわせかるた",
  kingyo: "きんぎょすくい",
  mill: "ないんめんずもりす",
  mines: "おばけさがし",
  mole: "もぐらたたき",
  nazori: "ことばなぞり",
  onecard: "ひみつのいちまい",
  pairs: "ぺあさがし",
  pi: "えんしゅうりつどこまで",
  pivoice: "えんしゅうりつとなえ",
  pancake: "ぱんけえきたわあ",
  quickshed: "はやだし",
  rensa: "れんさどろっぷ",
  reversi: "りばあし",
  rowcards: "れつかあど",
  sevens: "しちならべ",
  silent: "だまってかずならべ",
  stopwatch: "ぴったりじゅうびょう",
  sushi: "かいてんずし",
  takenoko: "たけのこにょっき",
  tataite: "たたいてかぶってじゃんけんぽん",
  thief: "どろぼうをさがせ",
  village: "むらぜめばとる",
  whoisit: "だれでしょう",
  wordwolf: "ことばすぱい",
  yacht: "よっと",
};

/** 名前の読みの五十音順（長い音「ー」は母音で書いておく） */
const byReading = (a: AnyGameModule, b: AnyGameModule) => (READINGS[a.id] ?? a.id).localeCompare(READINGS[b.id] ?? b.id, "ja");

const SORTED = [...ALL].sort(byReading);
export const GAMES: AnyGameModule[] = import.meta.env.MODE === "e2e" ? SORTED.map((g) => forE2e(g)) : SORTED;

/** 部屋ができたときに選ばれているゲーム */
export const DEFAULT_GAME: AnyGameModule = GAMES.find((g) => g.id === DEFAULT_GAME_ID) ?? GAMES[0];

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}
