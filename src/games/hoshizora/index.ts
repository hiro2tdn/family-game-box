import { defineGame } from "../../platform/types";
import { applyAction, createInitialState } from "./engine";
import { Board } from "./Board";
import type { HoshizoraAction, HoshizoraOptions, HoshizoraState } from "./types";

const REASONS = { catch: "サンをキャッチ", try: "トライ成功", repetition: "同じ局面が3回あらわれました" } as const;

export const hoshizora = defineGame<HoshizoraState, HoshizoraAction, HoshizoraOptions>({
  id: "hoshizora",
  name: "ほしぞら将棋",
  description: "3×4マスの小さな盤で、宇宙の駒をとりあう2人対戦",
  minPlayers: 2,
  maxPlayers: 2,
  defaultOptions: {},
  createInitialState: () => createInitialState(),
  applyAction,
  getTurn: (s) => s.turn,
  getResult: (s) =>
    s.result ? { winner: s.result.winner, reason: REASONS[s.result.reason] } : null,
  Board,
});
