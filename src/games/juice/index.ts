import { askSensor } from "../../platform/sensor";
import { defineGame } from "../../platform/types";
import { Board } from "./Board";
import { rules } from "./rules";

// ゲーム選択の「準備OK」を押したときに、傾きセンサーの許可を聞く（iPhone はボタンを押したときにしか聞けない）
export const juice = { ...defineGame({ ...rules, Board }), prepare: askSensor };
