import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const garden = defineGame({ ...rules, Board });
