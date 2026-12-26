import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import type { BambooOptions } from "./rules";

export function HintsEditor({ options, onChange }: OptionsEditorProps<BambooOptions>) {
  return (
    <ChoiceGroup<"on" | "off">
      legend="待ちのヒント"
      choices={[
        { value: "on", label: "あり：待ちの牌を教える" },
        { value: "off", label: "なし：自分で見つける" },
      ]}
      value={options.hints ? "on" : "off"}
      onChange={(v) => onChange({ ...options, hints: v === "on" })}
    />
  );
}
