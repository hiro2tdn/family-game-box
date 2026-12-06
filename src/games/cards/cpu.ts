import { seededRandom } from "../../platform/random";
import { canPlay, DECK, isWild, SUITS, type CardsAction, type CardsState } from "./engine";

/**
 * CPU の手（決定的）。
 * - 出せる普通のカードがあれば、手札に多い色のカードを出す（あとで出しやすいように）
 * - 普通のカードがなく、どれでもカードがあれば出して、手札に一番多い色を選ぶ
 * - 出せなければ1枚引く
 */
export function cpuAction(s: CardsState, player: number, seed: number): CardsAction {
  const rand = seededRandom(seed);
  const hand = s.hands[player];
  const bySuit = SUITS.map((_, k) => hand.filter((id) => DECK[id].suit === k).length);
  const normal = hand.filter((id) => !isWild(id) && canPlay(s, id));
  if (normal.length) {
    const best = Math.max(...normal.map((id) => bySuit[DECK[id].suit]));
    const list = normal.filter((id) => bySuit[DECK[id].suit] === best);
    return { type: "play", card: list[Math.floor(rand() * list.length)] };
  }
  const wild = hand.find(isWild);
  if (wild !== undefined) {
    const most = Math.max(...bySuit);
    const suits = bySuit.map((n, k) => (n === most ? k : -1)).filter((k) => k >= 0);
    return { type: "play", card: wild, suit: suits[Math.floor(rand() * suits.length)] };
  }
  return { type: "draw" };
}
