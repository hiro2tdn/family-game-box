import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const numbers = defineGame({ ...rules, Board });
