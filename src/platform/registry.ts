import { boxes } from "../games/boxes";
import { cards } from "../games/cards";
import { connect } from "../games/connect";
import { inuneko } from "../games/inuneko";
import { pairs } from "../games/pairs";
import { paint } from "../games/paint";
import { reversi } from "../games/reversi";
import { sugoroku } from "../games/sugoroku";
import { tilt } from "../games/tilt";
import { yacht } from "../games/yacht";
import { renda } from "../games/renda";
import { stopwatch } from "../games/stopwatch";
import { mole } from "../games/mole";
import { order } from "../games/order";
import { calc } from "../games/calc";
import { stroop } from "../games/stroop";
import { simon } from "../games/simon";
import { rps } from "../games/rps";
import { average } from "../games/average";
import { unique } from "../games/unique";
import { nim } from "../games/nim";
import { pig } from "../games/pig";
import { shutbox } from "../games/shutbox";
import { mancala } from "../games/mancala";
import { oldmaid } from "../games/oldmaid";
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
import { halma } from "../games/halma";
import { pushout } from "../games/pushout";
import { stacks } from "../games/stacks";
import { battleship } from "../games/battleship";
import { walls } from "../games/walls";
import { dicewar } from "../games/dicewar";
import { hayaoshi } from "../games/hayaoshi";
import { darts } from "../games/darts";
import { daruma } from "../games/daruma";
import { fruit } from "../games/fruit";
import { runner } from "../games/runner";
import { breakout } from "../games/breakout";
import { karuta } from "../games/karuta";
import { odd } from "../games/odd";
import { count } from "../games/count";
import { shell } from "../games/shell";
import { maze } from "../games/maze";
import { lights } from "../games/lights";
import { quarto } from "../games/quarto";
import { ice } from "../games/ice";
import { artillery } from "../games/artillery";
import { vector } from "../games/vector";
import { domino } from "../games/domino";
import { horses } from "../games/horses";
import { trust } from "../games/trust";
import { bingo } from "../games/bingo";
import { code } from "../games/code";
import { anagram } from "../games/anagram";
import { wordsearch } from "../games/wordsearch";
import { hangman } from "../games/hangman";
import { fukuwarai } from "../games/fukuwarai";
import { tower } from "../games/tower";
import { slide } from "../games/slide";
import { rhythm } from "../games/rhythm";
import { kingyo } from "../games/kingyo";
import { tone } from "../games/tone";
import { pyramid } from "../games/pyramid";
import { balance } from "../games/balance";
import { draft } from "../games/draft";
import { stock } from "../games/stock";
import { rollwrite } from "../games/rollwrite";
import { balloonrace } from "../games/balloonrace";
import { workers } from "../games/workers";
import { auction } from "../games/auction";
import { chain } from "../games/chain";
import { corners } from "../games/corners";
import { colors } from "../games/colors";
import { amida } from "../games/amida";
import { bowling } from "../games/bowling";
import { robot } from "../games/robot";
import { rummy } from "../games/rummy";
import { garden } from "../games/garden";
import { kabuse } from "../games/kabuse";
import { hasami } from "../games/hasami";
import { checkers } from "../games/checkers";
import { mill } from "../games/mill";
import { jungle } from "../games/jungle";
import { hex } from "../games/hex";
import { breakthrough } from "../games/breakthrough";
import { wolf } from "../games/wolf";
import { ultimate } from "../games/ultimate";
import { numbers } from "../games/numbers";
import { flags } from "../games/flags";
import { fakeartist } from "../games/fakeartist";
import { CATEGORIES, type AnyGameModule, type GameCategory } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
export const GAMES: AnyGameModule[] = [inuneko, reversi, tilt, boxes, pairs, sugoroku, paint, connect, cards, yacht,
  // 2人で対戦するゲーム
  kabuse, hasami, checkers, mill, jungle, hex, breakthrough, wolf, ultimate, numbers, flags,
  // 2〜4人で遊ぶゲーム（種類ごとに分けて出る）
  renda, stopwatch, mole, order, calc, stroop, simon, rps, average, unique, nim, pig, shutbox, mancala,
  oldmaid, gofish, tricks, sevens, climb, cardgolf, sumcapture, cheat,
  snake, surround, mines, neighbors, halma, pushout, stacks, battleship, walls, dicewar,
  hayaoshi, darts, daruma, fruit, runner, breakout, karuta, odd, count, shell, maze, lights,
  quarto, ice, artillery, vector, domino,
  horses, trust, bingo, code, anagram, wordsearch, hangman, fukuwarai,
  tower, slide, rhythm, kingyo, tone, pyramid, balance,
  draft, stock, rollwrite, balloonrace, workers, auction,
  chain, corners, colors, amida,
  bowling, robot, rummy, garden,
  fakeartist,
];

export function findGame(id: string): AnyGameModule | undefined {
  return GAMES.find((g) => g.id === id);
}

/** ゲームの種類（省略したゲームは「定番」） */
export const categoryOf = (g: AnyGameModule): GameCategory => g.category ?? "classic";

/** その種類のゲーム（一覧の順） */
export const gamesOf = (c: GameCategory): AnyGameModule[] => GAMES.filter((g) => categoryOf(g) === c);

/** ゲームが1つ以上ある種類（決めた順） */
export const categoriesInUse = () => CATEGORIES.filter((c) => gamesOf(c.id).length > 0);
