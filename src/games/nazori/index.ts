import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { NazoriEditor } from "./OptionsEditor";
import { rules } from "./rules";

import "./style.css";

export const nazori = defineGame({ ...rules, Board, OptionsEditor: NazoriEditor });
