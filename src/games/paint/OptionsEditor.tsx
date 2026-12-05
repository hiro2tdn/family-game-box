import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { GRIDS, SIZES, type PaintOptions, type PaintSize } from "./engine";

const NAMES = { small: "小", medium: "中", large: "大" } as const;

export function OptionsEditor({ options, onChange }: OptionsEditorProps<PaintOptions>) {
  return (
    <ChoiceGroup<PaintSize>
      legend="盤の大きさ"
      choices={SIZES.map((id) => ({ value: id, label: `${NAMES[id]}：よこ${GRIDS[id].cols}×たて${GRIDS[id].rows}` }))}
      value={options.size}
      onChange={(size) => onChange({ ...options, size })}
    />
  );
}
