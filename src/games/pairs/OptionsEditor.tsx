import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { GRIDS, SIZES, type PairsOptions, type PairsSize } from "./engine";

const SIZE_NAMES = { small: "小", medium: "中", large: "大" } as const;

export function SizeEditor({ options, onChange }: OptionsEditorProps<PairsOptions>) {
  return (
    <ChoiceGroup<PairsSize>
      legend="カードの数"
      choices={SIZES.map((size) => {
        const { cols, rows } = GRIDS[size];
        return { value: size, label: `${SIZE_NAMES[size]}：${cols * rows}枚（${(cols * rows) / 2}組）` };
      })}
      value={options.size}
      onChange={(size) => onChange({ ...options, size })}
    />
  );
}
