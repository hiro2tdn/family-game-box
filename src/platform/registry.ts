import { boxes } from "../games/boxes";
import { connect } from "../games/connect";
import { inuneko } from "../games/inuneko";
import { pairs } from "../games/pairs";
import { paint } from "../games/paint";
import { reversi } from "../games/reversi";
import { yacht } from "../games/yacht";
import { takenoko } from "../games/takenoko";
import { stopwatch } from "../games/stopwatch";
import { mole } from "../games/mole";
import { auction } from "../games/auction";
import { calc } from "../games/calc";
import { stroop } from "../games/stroop";
import { simon } from "../games/simon";
import { yubisuma } from "../games/yubisuma";
import { hoi } from "../games/hoi";
import { whoisit } from "../games/whoisit";
import { rpscards } from "../games/rpscards";
import { nim } from "../games/nim";
import { pig } from "../games/pig";
import { mancala } from "../games/mancala";
import { gofish } from "../games/gofish";
import { tricks } from "../games/tricks";
import { sevens } from "../games/sevens";
import { climb } from "../games/climb";
import { cardgolf } from "../games/cardgolf";
import { sumcapture } from "../games/sumcapture";
import { cheat } from "../games/cheat";
import { snake } from "../games/snake";
import { surround } from "../games/surround";
import { mines } from "../games/mines";
import { neighbors } from "../games/neighbors";
import { gems } from "../games/gems";
import { halma } from "../games/halma";
import { stacks } from "../games/stacks";
import { battleship } from "../games/battleship";
import { walls } from "../games/walls";
import { ludo } from "../games/ludo";
import { rensa } from "../games/rensa";
import { daruma } from "../games/daruma";
import { isutori } from "../games/isutori";
import { tataite } from "../games/tataite";
import { karuta } from "../games/karuta";
import { wordwolf } from "../games/wordwolf";
import { rowcards } from "../games/rowcards";
import { cave } from "../games/cave";
import { sushi } from "../games/sushi";
import { quarto } from "../games/quarto";
import { ice } from "../games/ice";
import { artillery } from "../games/artillery";
import { vector } from "../games/vector";
import { dominoes } from "../games/dominoes";
import { trust } from "../games/trust";
import { bingo } from "../games/bingo";
import { hitblow } from "../games/hitblow";
import { anagram } from "../games/anagram";
import { wordsearch } from "../games/wordsearch";
import { hangman } from "../games/hangman";
import { fukuwarai } from "../games/fukuwarai";
import { tower } from "../games/tower";
import { poker } from "../games/poker";
import { tsunahiki } from "../games/tsunahiki";
import { kingyo } from "../games/kingyo";
import { balance } from "../games/balance";
import { babanuki } from "../games/babanuki";
import { stock } from "../games/stock";
import { silent } from "../games/silent";
import { quickshed } from "../games/quickshed";
import { blackjack } from "../games/blackjack";
import { chain } from "../games/chain";
import { gomoku } from "../games/gomoku";
import { pageone } from "../games/pageone";
import { amida } from "../games/amida";
import { curling } from "../games/curling";
import { drawquiz } from "../games/drawquiz";
import { rummy } from "../games/rummy";
import { garden } from "../games/garden";
import { kabuse } from "../games/kabuse";
import { hasami } from "../games/hasami";
import { checkers } from "../games/checkers";
import { mill } from "../games/mill";
import { jungle } from "../games/jungle";
import { hex } from "../games/hex";
import { chess } from "../games/chess";
import { wolf } from "../games/wolf";
import { ultimate } from "../games/ultimate";
import { gunjin } from "../games/gunjin";
import { fakeartist } from "../games/fakeartist";
import { chinchiro } from "../games/chinchiro";
import { usodice } from "../games/usodice";
import { dicegrid } from "../games/dicegrid";
import { cakecut } from "../games/cakecut";
import { thief } from "../games/thief";
import { shiritori } from "../games/shiritori";
import { juice } from "../games/juice";
import { goodbad } from "../games/goodbad";
import { blocks } from "../games/blocks";
import { backgammon } from "../games/backgammon";
import { twister } from "../games/twister";
import { onecard } from "../games/onecard";
import { CATEGORIES, type AnyGameModule, type GameCategory } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
const ALL: AnyGameModule[] = [
  // 定番（日本でよく知られた昔からある遊びを、ふつうの名前とルールのまま。ゲーム選択の一番左。最初に開くのもここ）
  reversi, chess, checkers, hasami, gomoku, gunjin,
  boxes, connect, yacht, poker, climb, cheat, sevens, rummy, tricks, gofish, babanuki, pageone, blackjack, chinchiro, quickshed, hitblow, hoi, yubisuma, daruma, fukuwarai,
  // 世界の遊び（海外で昔から遊ばれている遊びを、ふつうの名前とルールのまま）
  mill, jungle, hex, wolf, nim, mancala,
  usodice, sumcapture, cardgolf, dominoes, ludo,
  // 2人で対戦するゲーム
  inuneko, kabuse, ultimate, whoisit,
  // 2〜4人で遊ぶゲーム（種類ごとに分けて出る）
  pairs, paint,
  takenoko, stopwatch, mole, auction, calc, stroop, simon, rpscards, pig,
  snake, surround, mines, neighbors, halma, stacks, gems, battleship, walls,
  rensa, isutori, tataite, karuta, rowcards, cave, sushi,
  quarto, ice, artillery, vector,
  trust, bingo, anagram, wordsearch, hangman,
  tower, tsunahiki, kingyo, balance,
  stock, silent,
  chain, amida,
  curling, drawquiz, garden,
  fakeartist, wordwolf,
  dicegrid, cakecut, thief, shiritori,
  // スマホならではの操作（傾ける・何本もの指）
  juice, goodbad, blocks, backgammon, twister, onecard,
];

/**
 * 画面の確認（e2e。`vite build --mode e2e`）のときだけ：人だけで遊ぶゲームも、一人で部屋を作って始められるように、
 * 足りない席を CPU（テスト用の cpuAction）で埋められるようにする。ふつうに作ったもの（本番・プレビュー）では何も変えない
 */
const forE2e = (g: AnyGameModule): AnyGameModule =>
  g.seats === undefined && g.cpuAction ? { ...g, minPlayers: 1, seats: { min: g.minPlayers, max: g.maxPlayers } } : g;

export const GAMES: AnyGameModule[] = import.meta.env.MODE === "e2e" ? ALL.map(forE2e) : ALL;

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

/** ゲームの種類 */
export const categoryOf = (g: AnyGameModule): GameCategory => g.category;

/** その種類のゲーム（一覧の順） */
export const gamesOf = (c: GameCategory): AnyGameModule[] => GAMES.filter((g) => categoryOf(g) === c);

/** ゲームが1つ以上ある種類（決めた順） */
export const categoriesInUse = () => CATEGORIES.filter((c) => gamesOf(c.id).length > 0);
