import type { ReactNode } from "react";

export interface Choice<T> {
  value: T;
  label: ReactNode;
}

/**
 * 見出しつきの「どれか1つを選ぶ」ボタンの列（ゲームを選ぶ画面や、ゲームの開始オプションで使う）。
 * 選ばれているボタンは is-selected になる
 */
export function ChoiceGroup<T extends string | number>({
  legend,
  choices,
  value,
  onChange,
}: {
  legend: ReactNode;
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="choice-group">
      <legend>{legend}</legend>
      {choices.map((c) => (
        <button
          key={c.value}
          type="button"
          className={"choice" + (value === c.value ? " is-selected" : "")}
          aria-pressed={value === c.value}
          onClick={() => onChange(c.value)}
        >
          {c.label}
        </button>
      ))}
    </fieldset>
  );
}
