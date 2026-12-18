import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { OptionsEditor } from "./OptionsEditor";
import { rules } from "./rules";

export const inuneko = defineGame({ ...rules, Board, OptionsEditor });
