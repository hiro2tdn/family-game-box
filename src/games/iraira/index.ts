import { askSensor } from "../../platform/sensor";
import { challengeGame } from "../../platform/ui/ChallengeBoard";
import { Play } from "./Play";
import { rules } from "./rules";

// ゲーム選択の「準備OK」を押したときに、傾きセンサーの許可を聞く（iPhone はボタンを押したときにしか聞けない）
export const iraira = { ...challengeGame(rules, Play), prepare: askSensor };
