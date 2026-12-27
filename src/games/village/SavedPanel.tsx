import { useState, type ReactNode } from "react";
import { SLOTS, type SavedVillages } from "./saved";
import type { Village } from "./village";

/**
 * 「保存した村」の画面（村作りの画面に重ねる）。前回の村と、気に入った村を絵で並べ、使う・保存する・消す。
 * 消すのは2回押したときだけ（まちがって消さないように）。上書きはせず、消してから保存する
 */
export function SavedPanel({
  saved,
  canSave,
  picture,
  onUse,
  onSave,
  onClose,
}: {
  saved: SavedVillages;
  /** 今の村を保存できるか（施設が全部置いてある） */
  canSave: boolean;
  picture: (v: Village) => ReactNode;
  onUse: (v: Village) => void;
  /** i 番めに保存する（null なら消す） */
  onSave: (i: number, keep: boolean) => void;
  onClose: () => void;
}) {
  const [erasing, setErasing] = useState(-1);
  const card = (v: Village | null, name: string, foot: ReactNode) => (
    <div key={name} className="vl-saved">
      <button type="button" className="kit-btn vl-saved-use" disabled={!v} aria-label={`${name}を使う`} onClick={() => v && onUse(v)}>
        {v ? picture(v) : <span className="vl-saved-none">なし</span>}
      </button>
      <b>{name}</b>
      {foot}
    </div>
  );
  return (
    <div className="vl-panel" role="dialog" aria-label="保存した村">
      <p className="vl-panel-title">絵を押すと、その村を使えます</p>
      <div className="vl-panel-grid">
        {card(saved.last, "前回の村", <span className="vl-saved-auto">自動で残ります</span>)}
        {Array.from({ length: SLOTS }, (_, i) => {
          const v = saved.slots[i];
          const foot = v ? (
            <button
              type="button"
              className={"kit-btn vl-saved-foot" + (erasing === i ? " is-erase" : "")}
              onClick={() => {
                if (erasing === i) onSave(i, false);
                setErasing(erasing === i ? -1 : i);
              }}
            >
              {erasing === i ? "本当に消す" : "消す"}
            </button>
          ) : (
            <button type="button" className="kit-btn vl-saved-foot" disabled={!canSave} onClick={() => onSave(i, true)}>
              ここに保存
            </button>
          );
          return card(v, `村${i + 1}`, foot);
        })}
      </div>
      <button type="button" className="kit-btn is-primary" onClick={onClose}>
        閉じる
      </button>
    </div>
  );
}
