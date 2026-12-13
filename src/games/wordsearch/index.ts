import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

import "./style.css";

export const wordsearch = defineGame({ ...rules, Board });
