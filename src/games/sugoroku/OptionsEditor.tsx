import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { COURSE_IDS, COURSES, type SugorokuCourse, type SugorokuOptions } from "./engine";

const NAMES = { short: "みじかい", long: "ながい" } as const;

export function OptionsEditor({ options, onChange }: OptionsEditorProps<SugorokuOptions>) {
  return (
    <ChoiceGroup<SugorokuCourse>
      legend="コース"
      choices={COURSE_IDS.map((id) => ({ value: id, label: `${NAMES[id]}（${COURSES[id].cols * COURSES[id].rows}マス）` }))}
      value={options.course}
      onChange={(course) => onChange({ ...options, course })}
    />
  );
}
