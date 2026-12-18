/**
 * 全部のゲームのルール（画面を除いたもの）。部屋のサーバー（src/worker）が、操作が正しいかを確かめるのに使う。
 * React も CSS も読まないので、サーバーでも動く。画面つきのゲーム一覧は registry.ts（並びや追加はそちらで決める）。
 * ゲームを足したら、ここにも1行足す（tests/rules-registry.test.ts が、registry.ts と同じゲームがそろっているか確かめる）
 */
import type { AnyGameModule, GameRules } from "./types";
import { rules as amida } from "../games/amida/rules";
import { rules as anagram } from "../games/anagram/rules";
import { rules as artillery } from "../games/artillery/rules";
import { rules as auction } from "../games/auction/rules";
import { rules as babanuki } from "../games/babanuki/rules";
import { rules as backgammon } from "../games/backgammon/rules";
import { rules as balance } from "../games/balance/rules";
import { rules as battleship } from "../games/battleship/rules";
import { rules as bingo } from "../games/bingo/rules";
import { rules as blackjack } from "../games/blackjack/rules";
import { rules as blocks } from "../games/blocks/rules";
import { rules as boxes } from "../games/boxes/rules";
import { rules as cakecut } from "../games/cakecut/rules";
import { rules as calc } from "../games/calc/rules";
import { rules as cardgolf } from "../games/cardgolf/rules";
import { rules as cave } from "../games/cave/rules";
import { rules as chain } from "../games/chain/rules";
import { rules as cheat } from "../games/cheat/rules";
import { rules as checkers } from "../games/checkers/rules";
import { rules as chess } from "../games/chess/rules";
import { rules as chinchiro } from "../games/chinchiro/rules";
import { rules as climb } from "../games/climb/rules";
import { rules as connect } from "../games/connect/rules";
import { rules as curling } from "../games/curling/rules";
import { rules as daruma } from "../games/daruma/rules";
import { rules as dicegrid } from "../games/dicegrid/rules";
import { rules as dominoes } from "../games/dominoes/rules";
import { rules as drawquiz } from "../games/drawquiz/rules";
import { rules as fakeartist } from "../games/fakeartist/rules";
import { rules as fukuwarai } from "../games/fukuwarai/rules";
import { rules as garden } from "../games/garden/rules";
import { rules as gems } from "../games/gems/rules";
import { rules as gofish } from "../games/gofish/rules";
import { rules as gomoku } from "../games/gomoku/rules";
import { rules as goodbad } from "../games/goodbad/rules";
import { rules as gunjin } from "../games/gunjin/rules";
import { rules as halma } from "../games/halma/rules";
import { rules as hangman } from "../games/hangman/rules";
import { rules as hasami } from "../games/hasami/rules";
import { rules as hex } from "../games/hex/rules";
import { rules as hitblow } from "../games/hitblow/rules";
import { rules as hoi } from "../games/hoi/rules";
import { rules as ice } from "../games/ice/rules";
import { rules as inuneko } from "../games/inuneko/rules";
import { rules as isutori } from "../games/isutori/rules";
import { rules as juice } from "../games/juice/rules";
import { rules as jungle } from "../games/jungle/rules";
import { rules as kabuse } from "../games/kabuse/rules";
import { rules as karuta } from "../games/karuta/rules";
import { rules as kingyo } from "../games/kingyo/rules";
import { rules as koikoi } from "../games/koikoi/rules";
import { rules as ludo } from "../games/ludo/rules";
import { rules as mancala } from "../games/mancala/rules";
import { rules as mill } from "../games/mill/rules";
import { rules as mines } from "../games/mines/rules";
import { rules as mole } from "../games/mole/rules";
import { rules as neighbors } from "../games/neighbors/rules";
import { rules as nim } from "../games/nim/rules";
import { rules as onecard } from "../games/onecard/rules";
import { rules as pageone } from "../games/pageone/rules";
import { rules as paint } from "../games/paint/rules";
import { rules as pairs } from "../games/pairs/rules";
import { rules as pig } from "../games/pig/rules";
import { rules as poker } from "../games/poker/rules";
import { rules as quarto } from "../games/quarto/rules";
import { rules as quickshed } from "../games/quickshed/rules";
import { rules as rensa } from "../games/rensa/rules";
import { rules as reversi } from "../games/reversi/rules";
import { rules as rowcards } from "../games/rowcards/rules";
import { rules as rpscards } from "../games/rpscards/rules";
import { rules as rummy } from "../games/rummy/rules";
import { rules as sevens } from "../games/sevens/rules";
import { rules as shiritori } from "../games/shiritori/rules";
import { rules as silent } from "../games/silent/rules";
import { rules as simon } from "../games/simon/rules";
import { rules as snake } from "../games/snake/rules";
import { rules as stacks } from "../games/stacks/rules";
import { rules as stock } from "../games/stock/rules";
import { rules as stopwatch } from "../games/stopwatch/rules";
import { rules as stroop } from "../games/stroop/rules";
import { rules as sumcapture } from "../games/sumcapture/rules";
import { rules as surround } from "../games/surround/rules";
import { rules as sushi } from "../games/sushi/rules";
import { rules as takenoko } from "../games/takenoko/rules";
import { rules as tataite } from "../games/tataite/rules";
import { rules as thief } from "../games/thief/rules";
import { rules as tower } from "../games/tower/rules";
import { rules as tricks } from "../games/tricks/rules";
import { rules as trust } from "../games/trust/rules";
import { rules as tsunahiki } from "../games/tsunahiki/rules";
import { rules as ultimate } from "../games/ultimate/rules";
import { rules as usodice } from "../games/usodice/rules";
import { rules as vector } from "../games/vector/rules";
import { rules as walls } from "../games/walls/rules";
import { rules as whoisit } from "../games/whoisit/rules";
import { rules as wolf } from "../games/wolf/rules";
import { rules as wordsearch } from "../games/wordsearch/rules";
import { rules as wordwolf } from "../games/wordwolf/rules";
import { rules as yacht } from "../games/yacht/rules";
import { rules as yubisuma } from "../games/yubisuma/rules";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameRules = GameRules<any, any, any>;

/** 部屋に入ったときに、はじめに選ばれているゲーム（registry.ts の一覧の最初と同じ） */
export const DEFAULT_GAME_ID = "reversi";

/** 全部のゲームのルール（並びは関係ない） */
export const RULES: AnyGameRules[] = [
  amida, anagram, artillery, auction, babanuki, backgammon, balance, battleship, bingo, blackjack, blocks, boxes,
  cakecut, calc, cardgolf, cave, chain, cheat, checkers, chess, chinchiro, climb, connect, curling, daruma, dicegrid,
  dominoes, drawquiz, fakeartist, fukuwarai, garden, gems, gofish, gomoku, goodbad, gunjin, halma, hangman, hasami,
  hex, hitblow, hoi, ice, inuneko, isutori, juice, jungle, kabuse, karuta, kingyo, koikoi, ludo, mancala, mill, mines,
  mole, neighbors, nim, onecard, pageone, paint, pairs, pig, poker, quarto, quickshed, rensa, reversi, rowcards,
  rpscards, rummy, sevens, shiritori, silent, simon, snake, stacks, stock, stopwatch, stroop, sumcapture, surround,
  sushi, takenoko, tataite, thief, tower, tricks, trust, tsunahiki, ultimate, usodice, vector, walls, whoisit, wolf,
  wordsearch, wordwolf, yacht, yubisuma,
];

/**
 * 画面の確認（e2e）のときだけ：人だけで遊ぶゲームも、一人で部屋を作って始められるように、
 * 足りない席を CPU（テスト用の cpuAction）で埋められるようにする。ふつうに作ったもの（本番・プレビュー）では使わない
 */
export function forE2e<G extends AnyGameRules | AnyGameModule>(g: G): G {
  return g.seats === undefined && g.cpuAction ? { ...g, minPlayers: 1, seats: { min: g.minPlayers, max: g.maxPlayers } } : g;
}

/** id のゲームのルール。e2e なら画面の確認用に直したもの */
export function findRules(id: unknown, e2e = false): AnyGameRules | undefined {
  const r = RULES.find((g) => g.id === id);
  return r && e2e ? forE2e(r) : r;
}
