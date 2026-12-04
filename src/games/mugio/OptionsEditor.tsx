import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { clampCpus, cpuRange } from "./engine";
import type { MugioOptions } from "./types";

export function OptionsEditor({ options, onChange, players }: OptionsEditorProps<MugioOptions>) {
  const [lo, hi] = cpuRange(players);
  return (
    <ChoiceGroup
      legend="CPU の人数"
      choices={Array.from({ length: hi - lo + 1 }, (_, i) => {
        const n = lo + i;
        return { value: n, label: `${n === 0 ? "なし" : `${n}人`}（全部で${n + players}人）` };
      })}
      value={clampCpus(options?.cpus, players)}
      onChange={(cpus) => onChange({ ...options, cpus })}
    />
  );
}
