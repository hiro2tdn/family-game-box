import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { HintsEditor } from "./OptionsEditor";
import { rules } from "./rules";

export const bamboo = defineGame({ ...rules, Board, landscape: true, OptionsEditor: HintsEditor });
