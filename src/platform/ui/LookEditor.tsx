/**
 * 見た目を作る画面と、それを開く顔のボタン。トップとゲーム選択の、名前の左に置く。
 * 押すとすぐに変わる（「できた」は閉じるだけ）。残したり、部屋のみんなに伝えたりするのは使う側
 */
import { useState } from "react";
import { LOOK_PARTS, lookIndex, randomLook, type Look, type LookKey } from "../../shared/avatar";
import { Avatar, LOOK_COLORS } from "./Avatar";

const TABS = [
  { group: "face", label: "顔" },
  { group: "hair", label: "髪" },
  { group: "wear", label: "小物" },
  { group: "clothes", label: "服" },
  { group: "back", label: "背景" },
] as const;

/** 顔のパーツだけを見比べるとき、隠してしまう物を外す */
const HIDERS: Partial<Record<LookKey, LookKey[]>> = { hair: ["hat"], eyes: ["glasses"] };

/** 部屋に入る前など、自分の色が決まっていないときの背景の色 */
export const NO_COLOR = "#b9c6d6";

/** 自分の顔のボタン（押すと、見た目を作る画面を開く） */
export function LookButton({ look, color, onClick }: { look: Look; color: string; onClick: () => void }) {
  return (
    <button type="button" className="look-open" onClick={onClick} aria-label="見た目を変える" title="見た目を変える">
      <Avatar look={look} color={color} />
      <svg className="look-open-pen" viewBox="0 0 12 12" aria-hidden>
        <path d="M1.5 10.5 L2.2 7.8 L8.2 1.8 L10.2 3.8 L4.2 9.8 Z" fill="#fff" />
      </svg>
    </button>
  );
}

export function LookEditor({ look, color, onChange, onClose }: { look: Look; color: string; onChange: (look: Look) => void; onClose: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["group"]>("face");
  const withPart = (base: Look, key: LookKey, n: number) => base.map((v, i) => (i === lookIndex(key) ? n : v));
  const sample = (key: LookKey, n: number) => (HIDERS[key] ?? []).reduce((l, k) => withPart(l, k, 0), withPart(look, key, n));
  return (
    <div className="look-editor" role="dialog" aria-modal="true" aria-label="見た目を作る">
      <div className="look-sheet">
        <div className="look-head">
          <Avatar look={look} color={color} className="look-big" />
          <button type="button" className="btn btn-quiet btn-small" onClick={() => onChange(randomLook())}>
            おまかせ
          </button>
        </div>
        <div className="look-tabs" role="group" aria-label="選ぶところ">
          {TABS.map((t) => (
            <button key={t.group} type="button" aria-pressed={t.group === tab} className={"look-tab" + (t.group === tab ? " is-selected" : "")} onClick={() => setTab(t.group)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="look-body" key={tab}>
          {LOOK_PARTS.filter((p) => p.group === tab).map((p) => {
            const colors = LOOK_COLORS[p.key];
            const now = look[lookIndex(p.key)];
            return (
              <div key={p.key} role="group" aria-label={p.label}>
                <p className="lobby-label">{p.label}</p>
                <div className={colors ? "look-colors" : "look-choices"}>
                  {Array.from({ length: p.count }, (_, n) => (
                    <button
                      key={n}
                      type="button"
                      className={(colors ? "look-color" : "look-choice") + (n === now ? " is-selected" : "")}
                      style={colors ? { background: colors[n] } : undefined}
                      aria-pressed={n === now}
                      aria-label={`${p.label} ${n + 1}`}
                      onClick={() => onChange(withPart(look, p.key, n))}
                    >
                      {!colors && <Avatar look={sample(p.key, n)} color={color} />}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {tab === "back" && <p className="setup-note">背景の色は、部屋に入ると自動で決まります。ゲーム中の自分の色と同じです</p>}
        </div>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          できた
        </button>
      </div>
    </div>
  );
}
