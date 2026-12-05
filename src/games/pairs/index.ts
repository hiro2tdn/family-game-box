import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { SizeEditor } from "./OptionsEditor";
import { rules } from "./rules";

export const pairs = defineGame({ ...rules, Board, OptionsEditor: SizeEditor });
