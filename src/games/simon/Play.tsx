import { useEffect, useMemo, useState } from "react";
import type { ChallengePlayProps } from "../../platform/ui/ChallengeBoard";
import { MAX, sequenceOf } from "./rules";
import "./style.css";

const PAD_COLORS = ["#d4463c", "#3f7fc8", "#e0b000", "#3a9a5c"];

export function Play({ seed, onDone }: ChallengePlayProps) {
  const seq = useMemo(() => sequenceOf(seed), [seed]);
  const [len, setLen] = useState(1);
  const [show, setShow] = useState(-1); // 見せている番号（-1 なら見せていない）
  const [pos, setPos] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  // 長さが変わるたびに、順番を光らせて見せる
  useEffect(() => {
    if (over) return;
    let k = 0;
    setShow(0);
    setPos(0);
    const timer = setInterval(() => {
      k++;
      if (k >= len * 2 + 1) {
        clearInterval(timer);
        setShow(-1);
        setLit(null);
        return;
      }
      const idx = Math.floor((k - 1) / 2);
      setLit(k % 2 === 1 ? seq[idx] : null);
      setShow(idx);
    }, 380);
    return () => clearInterval(timer);
  }, [len, seq, over]);
  const press = (p: number) => {
    if (show >= 0 || over) return;
    setLit(p);
    setTimeout(() => setLit(null), 180);
    if (seq[pos] !== p) {
      setOver(true);
      setTimeout(() => onDone(len - 1), 1000);
      return;
    }
    if (pos + 1 === len) {
      if (len === MAX) {
        setOver(true);
        onDone(MAX);
      } else setTimeout(() => setLen(len + 1), 500);
      setPos(pos + 1);
    } else setPos(pos + 1);
  };
  return (
    <>
      <p className="kit-big">{len}<small style={{ fontSize: "1rem" }}>こ</small></p>
      <p className="kit-lead">{over ? `ざんねん！ ${len - 1}個できました` : show >= 0 ? "よく見て…" : `押してね（${pos} / ${len}）`}</p>
      <div className="sm-pads">
        {PAD_COLORS.map((c, p) => (
          <button key={p} type="button" className={"sm-pad" + (lit === p ? " is-lit" : "")} style={{ backgroundColor: c }} onPointerDown={() => press(p)} aria-label={`ボタン${p + 1}`} />
        ))}
      </div>
    </>
  );
}
