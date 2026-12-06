import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** 流れる速さ（1秒に何 px） */
const SPEED = 30;

/**
 * 1行の文字。枠に入りきらないときだけ、ゆっくり横に流れて（端まで行ったら戻って）全部読めるようにする。
 * 入りきるときは動かない。文や枠の幅が変わったら測り直す
 */
export function Marquee({ children, className }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => setShift(Math.max(0, Math.ceil(i.scrollWidth - o.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  const moving = shift > 1;
  const style = moving
    ? ({ "--marquee-shift": `-${shift}px`, "--marquee-time": `${(shift / SPEED + 1.5).toFixed(1)}s` } as CSSProperties)
    : undefined;
  return (
    <span ref={outer} className={`marquee${moving ? " is-moving" : ""}${className ? ` ${className}` : ""}`}>
      <span ref={inner} className="marquee-inner" style={style}>
        {children}
      </span>
    </span>
  );
}
