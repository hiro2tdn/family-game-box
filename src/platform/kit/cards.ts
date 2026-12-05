/** トランプのようなカードの共通の道具（カードは番号で持ち、CARD でマークと数を引く） */

/** マーク（4種類）。色は画面で使う */
export const SUITS = [
  { name: "ほし", mark: "★", color: "#d9822b" },
  { name: "しずく", mark: "●", color: "#3f7fc8" },
  { name: "はな", mark: "✿", color: "#d0508e" },
  { name: "は", mark: "♣", color: "#3a9a5c" },
] as const;

export interface PlayCard {
  suit: number;
  rank: number;
}

/** 4マーク×1〜ranks の山（番号 = suit * ranks + (rank-1)） */
export function makeDeck(ranks = 13, suits = 4): PlayCard[] {
  return Array.from({ length: suits * ranks }, (_, i) => ({ suit: Math.floor(i / ranks), rank: (i % ranks) + 1 }));
}

/** 数の見せ方（1・11・12・13 も数のまま。読みやすさ優先） */
export const rankText = (rank: number): string => String(rank);

/** 手札をマーク・数の順にならべる */
export function sortHand(hand: readonly number[], deck: readonly PlayCard[]): number[] {
  return [...hand].sort((a, b) => deck[a].suit - deck[b].suit || deck[a].rank - deck[b].rank);
}

/** 山から n 枚ずつ配る（山の後ろから。山は変える） */
export function deal(deck: number[], players: number, n: number): number[][] {
  return Array.from({ length: players }, () => deck.splice(Math.max(0, deck.length - n), n));
}

/** カードの番号 → マークと数（番号 = suit * ranks + (rank-1)） */
export const cardOf = (id: number, ranks = 13): PlayCard => ({ suit: Math.floor(id / ranks), rank: (id % ranks) + 1 });

/** 番号 0〜n-1 の山を、シードの乱数でまぜたもの */
export function shuffledIds(n: number, rand: () => number): number[] {
  const ids = Array.from({ length: n }, (_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** 手札を数・マークの順にならべる（番号のまま） */
export const sortByRank = (ids: readonly number[], ranks = 13): number[] =>
  [...ids].sort((a, b) => cardOf(a, ranks).rank - cardOf(b, ranks).rank || cardOf(a, ranks).suit - cardOf(b, ranks).suit);
