import type { OptionsEditorProps } from "../../platform/types";
import { clampCpus, cpuRange } from "./engine";
import type { MugioOptions } from "./types";

export function OptionsEditor({ options, onChange, players }: OptionsEditorProps<MugioOptions>) {
  const cpus = clampCpus(options?.cpus, players);
  const [lo, hi] = cpuRange(players);
  const counts = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return (
    <fieldset className="choice-group">
      <legend>CPU の人数</legend>
      {counts.map((n) => (
        <button
          key={n}
          type="button"
          className={"choice" + (cpus === n ? " is-selected" : "")}
          aria-pressed={cpus === n}
          onClick={() => onChange({ ...options, cpus: n })}
        >
          {n === 0 ? "なし" : `${n}人`}（全部で{n + players}人）
        </button>
      ))}
    </fieldset>
  );
}
