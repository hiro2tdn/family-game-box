import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const mancala = defineGame({ ...rules, Board });
