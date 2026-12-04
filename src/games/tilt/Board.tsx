import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import { MUGIO_ART } from "./art";
import { allReady, BOOST_R, BUMPER_R, GRASS_BAND, HEIGHT, roadNear, seconds, stepBall, tiltFromAngles, WARP_R, type Ball } from "./engine";
import type { Course, Point, TiltAction, TiltState } from "./types";
import "./style.css";

/** よーいドンまでの秒数 */
const COUNTDOWN_MS = 3000;
/** ボールの場所を知らせる間隔 */
const SEND_MS = 350;
/** 指で引っぱるとき、これだけ引くと「いっぱいに傾けた」 */
const DRAG_FULL_PX = 70;
/** 席ごとのボールの色 */
const COLORS = ["#ec9a22", "#3f7fc8", "#d4463c", "#3f9a55", "#8a5ad0", "#d0609a"];

type Phase = "wait" | "count" | "run" | "goal" | "over";

interface Orientation {
  beta: number;
  gamma: number;
}

/** iPhone などは、傾きセンサーを使う前に許可が要る（ボタンを押したときに聞く） */
async function askSensor(): Promise<boolean> {
  const D = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission !== "function") return true;
  try {
    return (await D.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/** コースの絵（森の中の道とまわりの草むら、ギミック）。コースか大きさが変わったときだけ作る */
function drawCourse(c: Course, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const u = w;
  const rand = (() => {
    let a = Math.round(c.path.length * 977 + c.goal.x * 1e4);
    return () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648;
  })();
  const line = () => {
    ctx.beginPath();
    c.path.forEach((p, i) => (i ? ctx.lineTo(p.x * u, p.y * u) : ctx.moveTo(p.x * u, p.y * u)));
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const bridge = (sc: Course["shortcuts"][number]) => {
    ctx.beginPath();
    ctx.moveTo(sc.from.x * u, sc.from.y * u);
    ctx.lineTo(sc.to.x * u, sc.to.y * u);
  };
  // いちばん外は森（入れない）
  ctx.fillStyle = "#2f6b3a";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 6 + rand() * 7;
    ctx.fillStyle = rand() < 0.5 ? "#3d8047" : "#357540";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // 道のまわりの草むら（ボールがおそくなる）
  ctx.strokeStyle = "#24502c";
  line();
  ctx.lineWidth = (c.width + GRASS_BAND * 2) * u + 3;
  ctx.stroke();
  for (const sc of c.shortcuts) {
    bridge(sc);
    ctx.lineWidth = (sc.width + GRASS_BAND * 2) * u + 3;
    ctx.stroke();
  }
  ctx.strokeStyle = "#8cc46a";
  line();
  ctx.lineWidth = (c.width + GRASS_BAND * 2) * u;
  ctx.stroke();
  for (const sc of c.shortcuts) {
    bridge(sc);
    ctx.lineWidth = (sc.width + GRASS_BAND * 2) * u;
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(60,120,50,0.6)";
  ctx.lineWidth = 1.3;
  for (let i = 0; i < c.path.length; i += 2) {
    const p = c.path[i];
    const q = c.path[Math.min(c.path.length - 1, i + 1)];
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const side = rand() < 0.5 ? 1 : -1;
    const off = c.width / 2 + rand() * GRASS_BAND * 0.9;
    const x = (p.x - ((q.y - p.y) / l) * off * side) * u;
    const y = (p.y + ((q.x - p.x) / l) * off * side) * u;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 4);
    ctx.lineTo(x, y + 2);
    ctx.lineTo(x + 3, y - 4);
    ctx.stroke();
  }
  // 影（本道と近道）
  ctx.save();
  ctx.translate(3, 6);
  ctx.strokeStyle = "rgba(40,70,100,0.25)";
  line();
  ctx.lineWidth = c.width * u;
  ctx.stroke();
  for (const sc of c.shortcuts) {
    bridge(sc);
    ctx.lineWidth = sc.width * u;
    ctx.stroke();
  }
  ctx.restore();
  // ふち
  ctx.strokeStyle = "#8a6237";
  line();
  ctx.lineWidth = c.width * u;
  ctx.stroke();
  for (const sc of c.shortcuts) {
    bridge(sc);
    ctx.lineWidth = sc.width * u;
    ctx.stroke();
  }
  // 近道は細い木の橋（板を横にならべる）
  for (const sc of c.shortcuts) {
    bridge(sc);
    ctx.strokeStyle = "#d29a5c";
    ctx.lineWidth = sc.width * u - 4;
    ctx.stroke();
    const len = Math.hypot(sc.to.x - sc.from.x, sc.to.y - sc.from.y) * u;
    const ux = ((sc.to.x - sc.from.x) * u) / len;
    const uy = ((sc.to.y - sc.from.y) * u) / len;
    const half = (sc.width * u) / 2 - 2;
    ctx.strokeStyle = "rgba(110,70,35,0.45)";
    ctx.lineWidth = 1;
    for (let d = 5; d < len; d += 6) {
      const x = sc.from.x * u + ux * d;
      const y = sc.from.y * u + uy * d;
      ctx.beginPath();
      ctx.moveTo(x - uy * half, y + ux * half);
      ctx.lineTo(x + uy * half, y - ux * half);
      ctx.stroke();
    }
  }
  // 本道（近道の端はこの下にかくれる）
  line();
  ctx.strokeStyle = "#ecd29e";
  ctx.lineWidth = c.width * u - 5;
  ctx.stroke();
  // 道のまん中の点線
  line();
  ctx.strokeStyle = "rgba(160,115,60,0.25)";
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  // 氷の道
  for (const z of c.ice) {
    ctx.beginPath();
    for (let i = z.from; i <= z.to; i++) {
      const p = c.path[i];
      if (i === z.from) ctx.moveTo(p.x * u, p.y * u);
      else ctx.lineTo(p.x * u, p.y * u);
    }
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#bfe6f7";
    ctx.lineWidth = c.width * u - 5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    ctx.setLineDash([2, 10]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = "round";
  }
  // ダッシュ板（矢印の向きにいきおいがつく）
  for (const o of c.boosts) {
    const r = BOOST_R * u;
    ctx.save();
    ctx.translate(o.x * u, o.y * u);
    ctx.rotate(Math.atan2(o.dy, o.dx));
    ctx.fillStyle = "#f2b630";
    ctx.beginPath();
    ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.35);
    ctx.fill();
    ctx.fillStyle = "#c0392b";
    for (const dx of [-r * 0.45, r * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(dx - r * 0.25, -r * 0.6);
      ctx.lineTo(dx + r * 0.35, 0);
      ctx.lineTo(dx - r * 0.25, r * 0.6);
      ctx.lineTo(dx - r * 0.05, 0);
      ctx.fill();
    }
    ctx.restore();
  }
  // ワープ（入口はうずまき、出口は輪）
  for (const wp of c.warps) {
    const r = WARP_R * u;
    const fx = wp.from.x * u;
    const fy = wp.from.y * u;
    const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, r * 1.2);
    g.addColorStop(0, "#2a1450");
    g.addColorStop(1, "#9b6bd6");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e9dcff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let t = 0; t < 14; t += 0.2) {
      const rr = (t / 14) * r;
      const x = fx + Math.cos(t) * rr;
      const y = fy + Math.sin(t) * rr;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#9b6bd6";
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(wp.to.x * u, wp.to.y * u, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // じゃまなくい
  for (const o of c.bumpers) {
    const r = BUMPER_R * u;
    ctx.fillStyle = "rgba(40,30,20,0.3)";
    ctx.beginPath();
    ctx.arc(o.x * u + 2, o.y * u + 3, r, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(o.x * u - r * 0.3, o.y * u - r * 0.3, 1, o.x * u, o.y * u, r);
    g.addColorStop(0, "#ff9a8a");
    g.addColorStop(1, "#c8412f");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(o.x * u, o.y * u, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(o.x * u, o.y * u, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  }
  return canvas;
}

function loadImage(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}

export function Board({ state, myPlayer, onAction, disabled }: BoardProps<TiltState, TiltAction>) {
  const me = myPlayer ?? 0;
  const n = state.names.length;
  const course = state.course;
  const started = allReady(state);
  const iAmReady = state.ready[me];

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 320, h: 480 });

  // ---- 画面の大きさ（横はいっぱい、縦は画面に収まるように） ----
  useEffect(() => {
    const fit = () => {
      const avail = wrapRef.current?.clientWidth ?? 320;
      const w = Math.floor(Math.min(avail, 460, (window.innerHeight - 190) / HEIGHT));
      setSize({ w, h: Math.round(w * HEIGHT) });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // ---- 傾きセンサー ----
  const rawRef = useRef<Orientation | null>(null);
  const zeroRef = useRef<Orientation>({ beta: 0, gamma: 0 });
  const [sensorWorks, setSensorWorks] = useState(false);
  useEffect(() => {
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      rawRef.current = { beta: e.beta, gamma: e.gamma };
      setSensorWorks(true);
    };
    window.addEventListener("deviceorientation", on);
    return () => window.removeEventListener("deviceorientation", on);
  }, []);
  const [sensorAsked, setSensorAsked] = useState(false);
  const turnOnSensor = async () => {
    setSensorAsked(true);
    await askSensor();
  };
  /** 今の持ち方を「水平」にする */
  const level = () => {
    if (rawRef.current) zeroRef.current = { ...rawRef.current };
  };

  // ---- 指で引っぱる・矢印キー（センサーが使えないとき） ----
  const dragRef = useRef<{ from: Point; tilt: Point } | null>(null);
  const keysRef = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.startsWith("Arrow")) {
        keysRef.current.add(e.key);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // ---- 進み方 ----
  const phaseRef = useRef<Phase>("wait");
  const [phase, setPhase] = useState<Phase>("wait");
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const ballRef = useRef<Ball>({ ...course.start, vx: 0, vy: 0 });
  const goAtRef = useRef(0);
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);

  // 新しい対局（コースが変わった）ら、はじめから
  useEffect(() => {
    ballRef.current = { ...course.start, vx: 0, vy: 0 };
    go("wait");
  }, [course]);

  // 全員のじゅんびがそろったら、カウントダウン
  useEffect(() => {
    if (!started || state.winner || phaseRef.current !== "wait") return;
    go("count");
    const begin = performance.now();
    const id = window.setInterval(() => {
      const left = COUNTDOWN_MS - (performance.now() - begin);
      setCount(Math.ceil(left / 1000));
      if (left <= 0) {
        window.clearInterval(id);
        level();
        goAtRef.current = performance.now();
        go("run");
        sound.move();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [started, state.winner]);

  // だれかがゴールしたら止める
  useEffect(() => {
    if (state.winner && phaseRef.current !== "goal") go("over");
  }, [state.winner]);

  // ---- 1コマごと：ボールを動かして描く ----
  const courseImgRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    courseImgRef.current = drawCourse(course, size.w, size.h);
  }, [course, size]);
  const mugio = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    mugio.current = loadImage(MUGIO_ART);
  }, []);

  // ほかの人のボールは、知らされた場所へなめらかに動かす
  const shownRef = useRef<Point[]>(state.pos.map((p) => ({ ...p })));
  const stateRef = useRef(state);
  stateRef.current = state;
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let sentAt = 0;
    let sent: Point = { ...course.start };
    // 自分の記録（ゲームの難しさを調べるため。場所の知らせといっしょに送る）
    let grassMs = 0;
    let bumps = 0;
    let boosts = 0;
    let warps = 0;
    let farthest = 0;
    const usedShortcuts = new Set<number>();
    const stats = () => ({
      grass: Math.round(grassMs),
      shortcuts: usedShortcuts.size,
      bumps,
      boosts,
      warps,
      progress: Math.round((100 * farthest) / Math.max(1, course.path.length - 1)),
    });
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const phaseNow = phaseRef.current;

      // 自分のボール
      if (phaseNow === "run" && !disabledRef.current) {
        let tilt: Point = { x: 0, y: 0 };
        if (dragRef.current) tilt = dragRef.current.tilt;
        else if (keysRef.current.size) {
          const k = keysRef.current;
          tilt = { x: (k.has("ArrowRight") ? 1 : 0) - (k.has("ArrowLeft") ? 1 : 0), y: (k.has("ArrowDown") ? 1 : 0) - (k.has("ArrowUp") ? 1 : 0) };
        } else if (rawRef.current) {
          tilt = tiltFromAngles(rawRef.current.beta - zeroRef.current.beta, rawRef.current.gamma - zeroRef.current.gamma);
        }
        // 小さく区切って進める（速いときに穴を飛びこえないように）
        const sub = Math.ceil(dt / (1 / 240));
        for (let i = 0; i < sub; i++) {
          const r = stepBall(s.course, ballRef.current, tilt, dt / sub);
          ballRef.current = r.ball;
          if (r.event === "boost" || r.event === "warp") sound.move();
          if (r.event === "bump") navigator.vibrate?.(30);
          if (r.event === "boost") boosts++;
          if (r.event === "warp") warps++;
          if (r.event === "bump") bumps++;
          if (r.goal) {
            ballRef.current = { ...s.course.goal, vx: 0, vy: 0 };
            go("goal");
            navigator.vibrate?.([60, 40, 120]);
            farthest = s.course.path.length - 1;
            onActionRef.current({ type: "goal", ms: now - goAtRef.current, st: stats() });
            break;
          }
        }
        const near = roadNear(s.course, ballRef.current);
        if (near.edge > 0) grassMs += dt * 1000;
        else if (near.onMain) farthest = Math.max(farthest, near.index);
        else usedShortcuts.add(near.shortcut);
        // 表示は0.1秒ごとに
        const t = Math.floor((now - goAtRef.current) / 100) * 100;
        setElapsed((v) => (v === t ? v : t));
      }
      // 自分の場所を知らせる
      if (phaseNow === "run" && !disabledRef.current && now - sentAt > SEND_MS) {
        const b = ballRef.current;
        if (Math.hypot(b.x - sent.x, b.y - sent.y) > 0.004) {
          sent = { x: b.x, y: b.y };
          sentAt = now;
          onActionRef.current({ type: "pos", x: b.x, y: b.y, st: stats() });
        }
      }

      // ほかの人のボール
      shownRef.current = s.pos.map((p, i) => {
        const q = shownRef.current[i] ?? p;
        // ワープなどで大きく動いたときは、すぐにそこへ
        if (Math.hypot(p.x - q.x, p.y - q.y) > 0.25) return { ...p };
        const k = Math.min(1, dt * 6);
        return { x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k };
      });

      draw();
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d")!;
      const { w, h } = size;
      const u = w; // 1 = 横の幅
      const s = stateRef.current;
      const c = s.course;
      ctx.clearRect(0, 0, w, h);
      if (courseImgRef.current) ctx.drawImage(courseImgRef.current, 0, 0, w, h);
      const at = (p: Point) => ({ x: p.x * u, y: p.y * u });

      // スタート
      const st = at(c.start);
      ctx.strokeStyle = "rgba(120,80,40,0.6)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(st.x, st.y, c.ballR * u * 1.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 穴
      const hole = (p: Point, r: number, rim: string) => {
        const q = at(p);
        const g = ctx.createRadialGradient(q.x, q.y - r * u * 0.2, r * u * 0.1, q.x, q.y, r * u);
        g.addColorStop(0, "#05070c");
        g.addColorStop(0.75, "#1b2133");
        g.addColorStop(1, "#3a4258");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(q.x, q.y, r * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rim;
        ctx.lineWidth = 3;
        ctx.stroke();
      };
      hole(c.goal, c.goalR, "#f2c14e");
      // ゴールのそばでむぎおが待つ（コースからはみ出さないように）
      const gq = at(c.goal);
      const m = mugio.current;
      if (m?.complete && m.naturalWidth) {
        const ms = c.goalR * u * 2;
        const side = c.goal.x < 0.5 ? 1 : -1;
        const mx = Math.max(0, Math.min(w - ms, gq.x + side * c.goalR * u * 1.05 - ms / 2));
        const my = Math.max(0, Math.min(h - ms, gq.y - ms * 0.95));
        ctx.drawImage(m, mx, my, ms, ms);
      }

      // ボール
      const tags: { x: number; y: number; seat: number; mine: boolean }[] = [];
      const ball = (p: Point, seat: number, mine: boolean, scale: number) => {
        const q = at(p);
        const r = c.ballR * u * scale;
        if (r <= 0.5) return;
        const color = COLORS[seat % COLORS.length];
        ctx.globalAlpha = mine ? 1 : 0.85;
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.beginPath();
        ctx.ellipse(q.x + r * 0.25, q.y + r * 0.35, r, r * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        // ボールはその人の色（光って見えるように）
        const g = ctx.createRadialGradient(q.x - r * 0.35, q.y - r * 0.35, r * 0.1, q.x, q.y, r);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.35, color);
        g.addColorStop(1, color);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = mine ? "#fff" : "#26324f";
        ctx.lineWidth = mine ? 3 : 1.5;
        ctx.beginPath();
        ctx.arc(q.x, q.y, r + (mine ? 1.5 : 0.5), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (scale > 0.5) tags.push({ x: q.x, y: q.y - r - 4, seat, mine });
      };
      shownRef.current.forEach((p, i) => {
        if (i !== me) ball(p, i, false, s.winner?.seat === i ? 0.6 : 1);
      });
      const phaseNow = phaseRef.current;
      const scale = phaseNow === "goal" ? 0.6 : 1;
      ball(ballRef.current, me, true, scale);

      // ボールの上に名前の札（その人の色）。2人以上のときだけ
      if (s.names.length > 1) {
        ctx.font = "bold 11px 'Zen Maru Gothic', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const t of tags) {
          const text = t.mine ? "あなた" : s.names[t.seat];
          const w = ctx.measureText(text).width + 10;
          const x = Math.max(w / 2 + 2, Math.min(size.w - w / 2 - 2, t.x));
          const y = Math.max(10, t.y - 8);
          ctx.fillStyle = COLORS[t.seat % COLORS.length];
          ctx.beginPath();
          ctx.roundRect(x - w / 2, y - 8, w, 16, 8);
          ctx.fill();
          if (t.mine) {
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.fillStyle = "#fff";
          ctx.fillText(text, x, y + 0.5);
        }
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [course, size, me]);

  // 指で引っぱる
  const onPointerDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    dragRef.current = { from: { x: e.clientX, y: e.clientY }, tilt: { x: 0, y: 0 } };
  };
  const onPointerMove = (e: RPointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const c = (v: number) => Math.max(-1, Math.min(1, v / DRAG_FULL_PX));
    d.tilt = { x: c(e.clientX - d.from.x), y: c(e.clientY - d.from.y) };
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const readyCount = state.ready.filter((r) => r).length;
  const name = (i: number) => (i === me ? "あなた" : state.names[i]);
  let status: string;
  if (!started) status = n > 1 ? `じゅんびOK ${readyCount}/${n}` : "じゅんびしてね";
  else if (phase === "count") status = "よーい…";
  else if (state.winner) status = state.winner.seat === me ? `ゴール！ ${seconds(state.winner.ms)}秒` : `${name(state.winner.seat)}がゴール`;
  else if (phase === "goal") status = "ゴール！";
  else status = `${seconds(elapsed)}秒`;

  return (
    <div className="tl" ref={wrapRef}>
      <div className="tl-top">
        <span className="tl-status">{status}</span>
        <span className="tl-level">{{ easy: "やさしい", normal: "ふつう", hard: "むずかしい" }[state.level]}コース</span>
      </div>

      {n > 1 && (
        <ol className="tl-players">
          {state.names.map((nm, i) => (
            <li
              key={i}
              className={(i === me ? "is-me" : "") + (state.winner?.seat === i ? " is-win" : "")}
              style={{ background: COLORS[i % COLORS.length] }}
            >
              {i === me ? "あなた" : nm}
              {!started && <small>{state.ready[i] ? "OK" : "…"}</small>}
            </li>
          ))}
        </ol>
      )}

      <div className="tl-field" style={{ width: size.w, height: size.h }}>
        <canvas
          ref={canvasRef}
          width={size.w}
          height={size.h}
          className="tl-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {phase === "count" && (
          <div className="tl-overlay">
            <span className="tl-count" key={count}>{count > 0 ? count : "GO!"}</span>
            <small>スマホを水平に持ってね</small>
          </div>
        )}
        {!started && !iAmReady && (
          <div className="tl-overlay tl-overlay-ready">
            <p>スマホを地面と水平に持って、傾けてボールをころがします。道の外の草むらではおそくなり、森には入れないよ。むぎおの横の穴に先に入れた人の勝ち！ 細い木の橋は近道。</p>
            <button
              className="btn btn-primary tl-ready"
              disabled={disabled}
              onClick={async () => {
                await turnOnSensor();
                onAction({ type: "ready" });
              }}
            >
              じゅんびOK
            </button>
            <small>押すと傾きセンサーを使う許可を聞かれることがあります。「許可」を選んでね</small>
          </div>
        )}
        {!started && iAmReady && (
          <div className="tl-overlay tl-overlay-soft">
            <span className="tl-msg">みんなのじゅんびを待っています…</span>
          </div>
        )}
      </div>

      <div className="tl-foot">
        {started && !sensorWorks ? (
          <>
            <span>傾きが使えないときは、画面を指で引っぱって転がせます</span>
            {!sensorAsked && (
              <button className="btn btn-quiet btn-small" onClick={turnOnSensor}>
                センサーをオン
              </button>
            )}
          </>
        ) : started && !state.winner ? (
          <>
            <span>まっすぐ持っているのに転がるときは</span>
            <button className="btn btn-quiet btn-small" onClick={level}>
              今を水平にする
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
