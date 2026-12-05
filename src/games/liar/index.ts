import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const liar = defineGame({ ...rules, Board });
