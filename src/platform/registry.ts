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
import { hata } from "../games/hata";
import { tsunahiki } from "../games/tsunahiki";
import { kingyo } from "../games/kingyo";
import { balance } from "../games/balance";
import { babanuki } from "../games/babanuki";
import { stock } from "../games/stock";
import { silent } from "../games/silent";
import { quickshed } from "../games/quickshed";
import { buta } from "../games/buta";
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
import { guriko } from "../games/guriko";
import { bou } from "../games/bou";
import { dicegrid } from "../games/dicegrid";
import { cakecut } from "../games/cakecut";
import { thief } from "../games/thief";
import { shiritori } from "../games/shiritori";
import { juice } from "../games/juice";
import { goodbad } from "../games/goodbad";
import { blocks } from "../games/blocks";
import { backgammon } from "../games/backgammon";
import { tafl } from "../games/tafl";
import { onecard } from "../games/onecard";
import { forE2e } from "./rules";
import { CATEGORIES, type AnyGameModule, type GameCategory } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
const ALL: AnyGameModule[] = [
  // 種類ごとに、ゲーム選択の一覧に出る順
  // 盤・コマ（ゲーム選択の一番左。最初に開くのもここ）
  reversi, inuneko, chess, checkers, hasami, gunjin, jungle, tafl, wolf, goodbad, mancala, nim,
  // 並べる・つなぐ
  gomoku, connect, kabuse, ultimate, quarto, hex, mill,
  // 陣取り
  boxes, blocks, paint, surround, chain, stacks, garden, neighbors, snake, ice, gems,
  // レース
  ludo, backgammon, halma, walls, vector, guriko,
  // カード
  babanuki, buta, cheat, climb, gofish, pageone, rummy, sevens, tricks, cardgolf, sumcapture, dominoes, onecard, quickshed, rowcards, sushi,
  // サイコロ・運
  yacht, bou, pig, stock, dicegrid,
  // かけひき
  amida, auction, bingo, cave, rpscards, silent, trust, cakecut, yubisuma,
  // 推理・記憶
  hitblow, battleship, mines, thief, whoisit, pairs, simon,
  // 言葉・お絵かき
  anagram, drawquiz, fakeartist, hangman, shiritori, wordsearch, wordwolf, fukuwarai,
  // 早押し
  karuta, kingyo, mole, hata, hoi, tataite, isutori, takenoko, daruma, calc, stroop,
  // アクション
  curling, juice, tower, artillery, stopwatch, tsunahiki, rensa, balance,
];

export const GAMES: AnyGameModule[] = import.meta.env.MODE === "e2e" ? ALL.map((g) => forE2e(g)) : ALL;

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

/** ゲームの種類 */
export const categoryOf = (g: AnyGameModule): GameCategory => g.category;

/** その種類のゲーム（一覧の順） */
export const gamesOf = (c: GameCategory): AnyGameModule[] => GAMES.filter((g) => categoryOf(g) === c);

/** ゲームが1つ以上ある種類（決めた順） */
export const categoriesInUse = () => CATEGORIES.filter((c) => gamesOf(c.id).length > 0);
