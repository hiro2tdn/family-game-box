import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

export const amida = defineGame({ ...rules, Board });
