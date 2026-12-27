/**
 * 2〜4人で遊ぶゲーム（パーティーゲーム）の共通の決まり。
 * 新しいゲームは rules.ts で `...partyRules()` を書くと、人数・呼び名の設定がそろう。
 * 2人用でないゲームに CPU は入らない（部屋にいる人だけで遊ぶ）。ゲームの cpuAction は、テストで自動で遊ぶためだけに使う
 */

/** 席の呼び名（名前を入れていない席・CPU の席）。席の色（styles.css の --seat0〜5）の名前 */
export const SEAT_NAMES = ["オレンジ", "青", "ピンク", "緑", "紫", "水色"];

/** 席 i の呼び名（入力した名前があればそれ） */
export const labelOf = (names: readonly string[], i: number): string => names[i] || SEAT_NAMES[i] || `${i + 1}番`;

/** 席の数を範囲に収める */
export const clampSeats = (players: number, min = 2, max = 4): number => Math.max(min, Math.min(max, players));

/** 席の数と呼び名（どのパーティーゲームの状態にも入れる） */
export interface PartyBase {
  players: number;
  names: string[];
}
export function partyBase(players: number, names: readonly string[], min = 2, max = 4): PartyBase {
  const n = clampSeats(players, min, max);
  return { players: n, names: Array.from({ length: n }, (_, i) => names[i] ?? "") };
}

/**
 * 選んだ席と、まだ選んでいない席がある（みんなが同時にこっそり選ぶゲームの途中。ルールの secretChoices に使う）。
 * chosen[i] は、選ぶ席 i がもう選んだか（選ばない席は入れない）
 */
export const partlyChosen = (chosen: readonly boolean[]): boolean => chosen.some(Boolean) && !chosen.every(Boolean);

/** 投票で一番票を集めた席（同じ票数がいたら -1）。votes[i] は席 i が選んだ席（まだなら -1） */
export function mostVoted(votes: readonly number[]): number {
  const count = votes.map((_, seat) => votes.filter((v) => v === seat).length);
  const max = Math.max(...count);
  const top = count.flatMap((c, i) => (c === max ? [i] : []));
  return top.length === 1 ? top[0] : -1;
}

/** 次の席（番を回す） */
export const nextSeat = (s: { players: number }, seat: number): number => (seat + 1) % s.players;

/** 席 seat から見た、ほかの席（番の順） */
export const othersOf = (players: number, seat: number): number[] =>
  Array.from({ length: players - 1 }, (_, i) => (seat + 1 + i) % players);

/**
 * パーティーゲームの共通の設定：部屋の min〜max 人で遊ぶ（CPU は入らない。2人だと成り立たないゲームは min を3に、一人でも遊べるゲームは1にする）。
 * 遊ぶ人の名前を呼び名に使う
 */
export function partyRules(min = 2, max = 4) {
  return {
    minPlayers: min,
    maxPlayers: max,
    usesNames: true,
    playerNames: SEAT_NAMES.slice(0, max),
  };
}

/** 共通の遊び方の最後の1行 */
export const PARTY_HOWTO = "順番はゲームの最初にランダムで決まります。";
