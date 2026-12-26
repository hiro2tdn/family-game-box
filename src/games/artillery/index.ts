import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const artillery = defineGame({ ...rules, Board, landscape: true });
