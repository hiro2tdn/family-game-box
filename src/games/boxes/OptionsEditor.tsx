import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { GRIDS, SIZES } from "./engine";
import type { BoxesOptions, BoxesSize } from "./types";

const SIZE_NAMES = { small: "小", medium: "中", large: "大" } as const;

export function OptionsEditor({ options, onChange }: OptionsEditorProps<BoxesOptions>) {
  return (
    <ChoiceGroup<BoxesSize>
      legend="盤の大きさ"
      choices={SIZES.map((size) => {
        const { cols, rows } = GRIDS[size];
        return { value: size, label: `${SIZE_NAMES[size]}：よこ${cols}×たて${rows}（はこ${cols * rows}こ）` };
      })}
      value={options.size}
      onChange={(size) => onChange({ ...options, size })}
    />
  );
}
