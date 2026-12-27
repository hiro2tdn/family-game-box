import type { ComponentType } from "react";
import type { ChallengeAction, ChallengeState } from "../../platform/kit/challenge";
import type { BoardProps } from "../../platform/types";
import { isVoice, type PiAction, type PiState } from "./rules";
import { VoiceBoard } from "./VoiceBoard";

/** 選んだ答え方の画面を出す */
export function makeBoard(PickBoard: ComponentType<BoardProps<ChallengeState, ChallengeAction>>) {
  return function Board({ state, ...rest }: BoardProps<PiState, PiAction>) {
    return isVoice(state) ? <VoiceBoard {...rest} state={state} /> : <PickBoard {...rest} state={state} />;
  };
}
