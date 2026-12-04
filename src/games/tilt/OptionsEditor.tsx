import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { clampLevel, LEVELS } from "./engine";
import type { TiltOptions } from "./types";

export function OptionsEditor({ options, onChange }: OptionsEditorProps<TiltOptions>) {
  return (
    <ChoiceGroup
      legend="コース"
      choices={LEVELS}
      value={clampLevel(options?.level)}
      onChange={(level) => onChange({ ...options, level })}
    />
  );
}
