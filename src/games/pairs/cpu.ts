import { seededRandom } from "../../platform/random";
import { canFlip, type PairsAction, type PairsState } from "./engine";

/** CPU が、一度見たカードを覚えている確率（人と同じく、ときどき忘れる） */
const MEMORY = 0.75;

/**
 * CPU のめくるカード（決定的）。CPU は、めくられたことのあるカードの絵だけを使う（伏せたままの絵は見ない）。
 * - 1枚目：覚えているカードの中にそろう2枚があれば、その1枚。なければ、まだ誰もめくっていないカード
 * - 2枚目：1枚目と同じ絵を覚えていれば、それ。なければ、まだ誰もめくっていないカード
 */
export function cpuAction(s: PairsState, _player: number, seed: number): PairsAction {
  const rand = seededRandom(seed);
  const pick = (list: number[]) => list[Math.floor(rand() * list.length)];
  const first = s.open.length === 1 ? s.open[0] : null;
  const can = s.cards.map((_, i) => i).filter((i) => canFlip(s, i));
  const remembered = can.filter((i) => s.seen[i] && i !== first && rand() < MEMORY);
  const unseen = can.filter((i) => !s.seen[i]);

  if (first === null) {
    for (const a of remembered) {
      if (remembered.some((b) => b !== a && s.cards[b] === s.cards[a])) return { type: "flip", pos: a };
    }
    return { type: "flip", pos: pick(unseen.length ? unseen : can) };
  }
  const mate = remembered.find((i) => s.cards[i] === s.cards[first]);
  if (mate !== undefined) return { type: "flip", pos: mate };
  const rest = unseen.filter((i) => i !== first);
  return { type: "flip", pos: pick(rest.length ? rest : can.filter((i) => i !== first)) };
}
