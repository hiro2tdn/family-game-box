import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const walls = defineGame({ ...rules, Board });
