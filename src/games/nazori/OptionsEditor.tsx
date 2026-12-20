import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { DEFAULT_SIZE, SIZES, type NazoriOptions, type Size } from "./rules";
import { LANG_NAMES, LANGS, langOf, type Lang } from "./words";

export function NazoriEditor({ options, onChange }: OptionsEditorProps<NazoriOptions>) {
  return (
    <>
      <ChoiceGroup<Lang>
        legend="文字"
        choices={LANGS.map((lang) => ({ value: lang, label: LANG_NAMES[lang] }))}
        value={langOf(options?.lang)}
        onChange={(lang) => onChange({ ...options, lang })}
      />
      <ChoiceGroup<Size>
        legend="マスの数"
        choices={SIZES.map((n) => ({ value: n, label: `${n}×${n}` }))}
        value={SIZES.includes(options?.size) ? options.size : DEFAULT_SIZE}
        onChange={(size) => onChange({ ...options, size })}
      />
    </>
  );
}
