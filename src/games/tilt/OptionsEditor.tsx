import type { OptionsEditorProps } from "../../platform/types";
import { ChoiceGroup } from "../../platform/ui/ChoiceGroup";
import { clampCourse, COURSES, courseSpec } from "./engine";
import type { TiltOptions } from "./types";

export function OptionsEditor({ options, onChange }: OptionsEditorProps<TiltOptions>) {
  const value = clampCourse(options?.course);
  return (
    <>
      <ChoiceGroup
        legend="コース"
        choices={COURSES.map((c) => ({ value: c.id, label: c.label }))}
        value={value}
        onChange={(course) => onChange({ ...options, course })}
      />
      <p className="tl-course-note">{courseSpec(value).note}</p>
    </>
  );
}
