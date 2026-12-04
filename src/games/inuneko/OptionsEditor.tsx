import type { OptionsEditorProps } from "../../platform/types";
import type { FirstPlayerChoice, InunekoOptions } from "./types";

export function OptionsEditor({ options, onChange, playerLabels }: OptionsEditorProps<InunekoOptions>) {
  const choices: { id: FirstPlayerChoice; label: string }[] = [
    { id: "dog", label: `${playerLabels[0]}が先手` },
    { id: "cat", label: `${playerLabels[1]}が先手` },
    { id: "random", label: "ランダム" },
  ];
  return (
    <fieldset className="choice-group">
      <legend>どちらから指す？</legend>
      {choices.map((c) => (
        <button
          key={c.id}
          type="button"
          className={"choice" + (options.first === c.id ? " is-selected" : "")}
          aria-pressed={options.first === c.id}
          onClick={() => onChange({ ...options, first: c.id })}
        >
          {c.label}
        </button>
      ))}
    </fieldset>
  );
}
