import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const ultimate = defineGame({ ...rules, Board });
