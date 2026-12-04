import type { OptionsEditorProps } from "../../platform/types";
import { clampCpus, MAX_CPUS, MIN_CPUS } from "./engine";
import type { MugioOptions } from "./types";

export function OptionsEditor({ options, onChange }: OptionsEditorProps<MugioOptions>) {
  const cpus = clampCpus(options?.cpus);
  const counts = Array.from({ length: MAX_CPUS - MIN_CPUS + 1 }, (_, i) => MIN_CPUS + i);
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
          {n}人（全部で{n + 2}人）
        </button>
      ))}
    </fieldset>
  );
}
