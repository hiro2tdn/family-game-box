import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import type { FirstPlayerChoice, InunekoOptions } from "./types";

export function OptionsEditor({ options, onChange, playerLabels }: OptionsEditorProps<InunekoOptions>) {
  return (
    <ChoiceGroup<FirstPlayerChoice>
      legend="どちらから指す？"
      choices={[
        { value: "dog", label: `${playerLabels[0]}が先手` },
        { value: "cat", label: `${playerLabels[1]}が先手` },
        { value: "random", label: "ランダム" },
      ]}
      value={options.first}
      onChange={(first) => onChange({ ...options, first })}
    />
  );
}
