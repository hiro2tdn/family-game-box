import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { SIZES } from "./engine";
import type { BoxesOptions, BoxesSize } from "./types";

export function OptionsEditor({ options, onChange }: OptionsEditorProps<BoxesOptions>) {
  return (
    <ChoiceGroup<BoxesSize>
      legend="盤の大きさ"
      choices={SIZES.map((n) => ({ value: n, label: `${n}×${n}（はこ${n * n}こ）` }))}
      value={options.size}
      onChange={(size) => onChange({ ...options, size })}
    />
  );
}
