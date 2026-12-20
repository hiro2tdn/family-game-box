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
import { yubisuma } from "../games/yubisuma";
import { hoi } from "../games/hoi";
import { whoisit } from "../games/whoisit";
import { mancala } from "../games/mancala";
import { tricks } from "../games/tricks";
import { sevens } from "../games/sevens";
import { climb } from "../games/climb";
import { cheat } from "../games/cheat";
import { mines } from "../games/mines";
import { halma } from "../games/halma";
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
import { artillery } from "../games/artillery";
import { dominoes } from "../games/dominoes";
import { hitblow } from "../games/hitblow";
import { nazori } from "../games/nazori";
import { fukuwarai } from "../games/fukuwarai";
import { tower } from "../games/tower";
import { hata } from "../games/hata";
import { kingyo } from "../games/kingyo";
import { babanuki } from "../games/babanuki";
import { silent } from "../games/silent";
import { quickshed } from "../games/quickshed";
import { gomoku } from "../games/gomoku";
import { curling } from "../games/curling";
import { drawquiz } from "../games/drawquiz";
import { kabuse } from "../games/kabuse";
import { hasami } from "../games/hasami";
import { checkers } from "../games/checkers";
import { mill } from "../games/mill";
import { hex } from "../games/hex";
import { chess } from "../games/chess";
import { gunjin } from "../games/gunjin";
import { fakeartist } from "../games/fakeartist";
import { thief } from "../games/thief";
import { juice } from "../games/juice";
import { goodbad } from "../games/goodbad";
import { blocks } from "../games/blocks";
import { backgammon } from "../games/backgammon";
import { onecard } from "../games/onecard";
import { forE2e } from "./rules";
import { CATEGORIES, type AnyGameModule, type GameCategory } from "./types";

/** ゲーム一覧。新しいゲームはここに1行足すだけで追加できる。 */
const ALL: AnyGameModule[] = [
  // 種類ごとに、ゲーム選択の一覧に出る順
  // 盤・コマ（ゲーム選択の一番左。最初に開くのもここ）
  reversi, inuneko, chess, checkers, hasami, gunjin, goodbad, mancala,
  // 並べる・つなぐ
  gomoku, connect, kabuse, hex, mill,
  // 陣取り
  boxes, blocks,
  // レース
  ludo, backgammon, halma, walls,
  // カード
  babanuki, cheat, climb, sevens, tricks, dominoes, onecard, quickshed, rowcards, sushi,
  // サイコロ・運
  yacht,
  // かけひき
  auction, cave, silent, yubisuma,
  // 推理・記憶
  hitblow, battleship, mines, thief, whoisit, pairs,
  // 言葉・お絵かき
  drawquiz, fakeartist, nazori, wordwolf, fukuwarai,
  // 早押し
  karuta, kingyo, mole, hata, hoi, tataite, isutori, takenoko, daruma,
  // アクション
  curling, juice, tower, artillery, stopwatch, rensa,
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
