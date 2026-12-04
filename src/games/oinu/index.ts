import { defineGame } from "../../platform/types";
import { applyAction, createInitialState } from "./engine";
import { Board } from "./Board";
import type { OinuAction, OinuOptions, OinuState } from "./types";

const REASONS = { catch: "秋田犬をつかまえた", try: "トライ成功", repetition: "同じ局面が3回あらわれました" } as const;

export const oinu = defineGame<OinuState, OinuAction, OinuOptions>({
  id: "oinu",
  name: "お犬将棋",
  description: "3×4マスの小さな盤で、犬たちが相手の秋田犬をつかまえにいく2人対戦",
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
