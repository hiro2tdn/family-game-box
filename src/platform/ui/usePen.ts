import { useRef, useState, type PointerEvent as RPointerEvent } from "react";

/** 点を足す間（これより近い点は足さない） */
const MIN_STEP = 10;

/** 線（x, y の並び）を SVG の path にする */
export const toPath = (p: number[]) => {
  if (p.length === 2) return `M${p[0]} ${p[1]} l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += ` L${p[i]} ${p[i + 1]}`;
  return d;
};

/**
 * 紙（svg）に、指で線を1本かく（お絵かきのゲームで使う）。penProps を svg に渡す。
 * pending はかいている途中・かきおえてまだ送っていない線。onStroke があれば、指をはなしたときに線を渡して pending を消す
 */
export function usePen(opts: {
  /** 座標の大きさ（0〜size） */
  size: number;
  /** 点の数の上限（ふえすぎたら、1つおきに間引く） */
  maxPoints: number;
  canDraw: boolean;
  onStroke?: (points: number[]) => void;
}) {
  const { size, maxPoints, canDraw, onStroke } = opts;
  const ref = useRef<SVGSVGElement>(null);
  const [pending, setPending] = useState<number[] | null>(null);
  const drawing = useRef(false);

  const thin = (p: number[]) => (p.length / 2 > maxPoints ? p.filter((_, i) => Math.floor(i / 2) % 2 === 0 || i >= p.length - 2) : p);
  const at = (e: RPointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    const k = (v: number) => Math.max(0, Math.min(size, Math.round(v)));
    return [k(((e.clientX - r.left) / r.width) * size), k(((e.clientY - r.top) / r.height) * size)];
  };
  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    setPending(at(e));
  };
  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    const [x, y] = at(e);
    setPending((p) => {
      if (!p) return [x, y];
      return Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < MIN_STEP ? p : thin([...p, x, y]);
    });
  };
  const onPointerUp = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (!onStroke) return;
    if (pending && canDraw) onStroke(pending);
    setPending(null);
  };

  return { pending, setPending, drawing, penProps: { ref, onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
}
