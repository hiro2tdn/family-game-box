import type { OptionsEditorProps } from "../../platform/types";
import type { HandicapKind, HoshizoraOptions } from "./types";

const KINDS: { id: HandicapKind; label: string; help: string }[] = [
  { id: "none", label: "ハンデなし", help: "ふつうに対戦" },
  { id: "promoted", label: "最初から成り", help: "コメットが最初からスーパーノバ" },
  { id: "extraRocket", label: "ロケット追加", help: "持ち駒にロケットが1つ" },
  { id: "sunRevival", label: "サン復活1回", help: "サンを1回取られても復活（持ち駒に戻る）" },
];

export function OptionsEditor({ options, onChange, playerLabels }: OptionsEditorProps<HoshizoraOptions>) {
  return (
    <div className="options">
      <h3>ハンデ</h3>
      <div className="choice-list">
        {KINDS.map((k) => (
          <button
            key={k.id}
            className={"choice" + (options.handicap === k.id ? " selected" : "")}
            onClick={() => onChange({ ...options, handicap: k.id })}
          >
            <strong>{k.label}</strong>
            <span>{k.help}</span>
          </button>
        ))}
      </div>
      {options.handicap !== "none" && (
        <>
          <h3>ハンデを受ける側</h3>
          <div className="choice-row">
            {([0, 1] as const).map((p) => (
              <button
                key={p}
                className={"choice" + (options.receiver === p ? " selected" : "")}
                onClick={() => onChange({ ...options, receiver: p })}
              >
                <strong>{playerLabels[p]}</strong>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
