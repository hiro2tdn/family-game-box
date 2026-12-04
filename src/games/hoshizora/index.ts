import { defineGame } from "../../platform/types";
import { applyAction, createInitialState, DEFAULT_OPTIONS } from "./engine";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import type { HoshizoraAction, HoshizoraOptions, HoshizoraState } from "./types";

const REASONS = { catch: "キャッチ", try: "トライ", repetition: "同一局面3回" } as const;

export const hoshizora = defineGame<HoshizoraState, HoshizoraAction, HoshizoraOptions>({
  id: "hoshizora",
  name: "ほしぞら将棋",
  description: "3×4マスの小さな盤で、宇宙の駒をとりあう2人対戦",
  minPlayers: 2,
  maxPlayers: 2,
  defaultOptions: DEFAULT_OPTIONS,
  createInitialState: (options) => createInitialState(options),
  applyAction,
  getTurn: (s) => s.turn,
  getResult: (s) =>
    s.result ? { winner: s.result.winner, reason: REASONS[s.result.reason] } : null,
  Board,
  OptionsEditor,
});
