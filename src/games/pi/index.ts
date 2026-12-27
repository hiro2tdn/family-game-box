import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { defineGame } from "../../platform/types";
import { makeBoard } from "./Board";
import { makeOptionsEditor } from "./OptionsEditor";
import { pickRules } from "./pick";
import { Play, Shot } from "./Play";
import { rules } from "./rules";

/** 「2つから選ぶ」の画面と設定は、チャレンジ型の共通のもの */
const pick = challengeGame(pickRules, Play, Shot);

export const pi = defineGame({ ...rules, Board: makeBoard(pick.Board), OptionsEditor: makeOptionsEditor(pick.OptionsEditor!) });
