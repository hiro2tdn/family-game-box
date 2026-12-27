import type { ComponentType } from "react";
import type { ChallengeOptions } from "../../platform/kit/challenge";
import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { modeOf, MODES, pickOptions, type PiOptions } from "./rules";

/** 答え方と、「2つから選ぶ」のときだけその設定（桁の数・難しさ） */
export function makeOptionsEditor(PickOptions: ComponentType<OptionsEditorProps<ChallengeOptions>>) {
  return function OptionsEditor({ options, onChange, ...rest }: OptionsEditorProps<PiOptions>) {
    const mode = modeOf(options);
    const picked = pickOptions(options);
    return (
      <>
        <ChoiceGroup legend="答え方" choices={MODES} value={mode} onChange={(m) => onChange({ ...picked, mode: m })} />
        {mode === "pick" && <PickOptions {...rest} options={picked} onChange={(o) => onChange({ ...o, mode })} />}
      </>
    );
  };
}
