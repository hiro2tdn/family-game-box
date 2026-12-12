import { challengeRules } from "../../platform/kit/challenge";
import { randInt } from "../../platform/kit/cpu";
import { mixSeed, seededRandom, shuffled } from "../../platform/random";

/**
 * そろいカード：9枚のカードから、「形」「色」「数」のどれもが「3枚とも同じ」か「3枚ともばらばら」になる3枚を見つける。
 * 見つけたら1点で、次の9枚へ。違ったら1点へる。時間内にいくつ見つけられるか
 */
export const TIME = 60;
/** 1回に並ぶカード */
export const BOARD = 9;
export const SHAPES = ["まる", "さんかく", "しかく"];
export const COLORS = [
  { name: "赤", css: "#d4463c" },
  { name: "青", css: "#3f7fc8" },
  { name: "緑", css: "#3a9a5c" },
];

/** カード：形・色・数（数は 0〜2 で、1〜3個） */
export interface Card {
  shape: number;
  color: number;
  count: number;
}
export const ALL: Card[] = [0, 1, 2].flatMap((shape) => [0, 1, 2].flatMap((color) => [0, 1, 2].map((count) => ({ shape, color, count }))));

/** 3枚が「そろい」か（どの見た目も、3枚とも同じか、3枚ともばらばら） */
export function isTrio(a: Card, b: Card, c: Card): boolean {
  return (["shape", "color", "count"] as const).every((k) => (a[k] + b[k] + c[k]) % 3 === 0);
}

/** 並んだカードの中の「そろい」の数 */
export function triosIn(cards: Card[]): number {
  let n = 0;
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) for (let k = j + 1; k < cards.length; k++) if (isTrio(cards[i], cards[j], cards[k])) n++;
  return n;
}

/** k 番めの9枚（シードで決まる。「そろい」が1〜2組あるように選ぶ） */
export function boardOf(seed: number, k: number): Card[] {
  const rand = seededRandom(mixSeed(seed, 300 + k));
  for (;;) {
    const cards = shuffled(ALL, rand).slice(0, BOARD);
    const n = triosIn(cards);
    if (n >= 1 && n <= 2) return cards;
  }
}

export const rules = challengeRules({
  id: "trio",
  name: "そろいカード",
  description: "9枚のカードから、形・色・数がどれも「全部同じ」か「全部違う」になる3枚を見つける",
  category: "brain",
  howToPlay: [
    "9枚の中から、形も色も数も、それぞれ「3枚とも同じ」か「3枚とも違う」になる3枚を選ぼう。",
    "カードには、形（まる・さんかく・しかく）、色（赤・青・緑）、数（1〜3個）があります。たとえば「形は全部同じ、色は全部違う、数は全部違う」3枚はそろいです。",
    `見つけたら1点で、次の9枚になります。違う3枚を選ぶと1点へります。時間は${TIME}秒。`,
  ],
  rounds: 2,
  min: -40,
  max: 60,
  unit: "点",
  cpuScore: (rand) => randInt(rand, 3, 9),
});
