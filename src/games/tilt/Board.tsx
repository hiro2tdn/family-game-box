import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { BoardProps } from "../../platform/types";
import { sound } from "../../platform/sound";
import { MUGIO_ART } from "./art";
import {
  allReady,
  BOOST_R,
  BUMPER_R,
  courseSpec,
  dash,
  GRASS_BAND,
  HEIGHT,
  ITEM_R,
  ITEM_RESPAWN_MS,
  LAPS,
  lapLabel,
  lapStep,
  MUD_R,
  MUD_SLOW_MS,
  mudSpot,
  roadNear,
  rollItem,
  seconds,
  startLap,
  stepBall,
  THUNDER_SLOW_MS,
  tiltFromAngles,
  type Ball,
  type LapState,
} from "./engine";
import type { Course, ItemKind, Point, TiltAction, TiltState, TiltStats } from "./types";
import "./style.css";

/** よーいドンまでの秒数 */
const COUNTDOWN_MS = 3000;
/** ボールの場所を知らせる間隔 */
const SEND_MS = 350;
/** 指で引っぱるとき、これだけ引くと「いっぱいに傾けた」 */
const DRAG_FULL_PX = 70;
/** 席ごとのボールの色（基盤が席の色 --seat0〜 を、その席の人がえらんだ色にする。読めないときはこの色） */
const COLORS = ["#ec9a22", "#3f7fc8", "#d0508e", "#3a9a5c", "#8a5cc8", "#2a9fa8"];
/** 席の色を画面の CSS（--seat0〜）から読む */
function seatColors(el: Element | null): string[] {
  if (!el) return COLORS;
  const css = getComputedStyle(el);
  return COLORS.map((c, i) => css.getPropertyValue(`--seat${i}`).trim() || c);
}

const ITEM_NAMES: Record<ItemKind, string> = { dash: "ダッシュ", mud: "うんち", thunder: "かみなり" };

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

/** 道の i 番めでの、進む向き（長さ1） */
function tangent(c: Course, i: number): Point {
  const n = c.path.length - 1;
  const p = c.path[(i - 1 + n) % n];
  const q = c.path[(i + 1) % n];
  const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
}

/** コースの絵（森の中のひとまわりの道とまわりの草むら、ギミック）。コースか大きさが変わったときだけ作る */
function drawCourse(c: Course, w: number, h: number, mugio: HTMLImageElement | null): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const u = w;
  const rand = (() => {
    let a = Math.round(c.path.length * 977 + c.path[0].x * 1e4);
    return () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648;
  })();
  const line = () => {
    ctx.beginPath();
    c.path.forEach((p, i) => (i ? ctx.lineTo(p.x * u, p.y * u) : ctx.moveTo(p.x * u, p.y * u)));
    ctx.closePath();
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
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
  ctx.strokeStyle = "#8cc46a";
  line();
  ctx.lineWidth = (c.width + GRASS_BAND * 2) * u;
  ctx.stroke();
  ctx.strokeStyle = "rgba(60,120,50,0.6)";
  ctx.lineWidth = 1.3;
  for (let i = 0; i < c.path.length - 1; i += 2) {
    const p = c.path[i];
    const t = tangent(c, i);
    const side = rand() < 0.5 ? 1 : -1;
    const off = c.width / 2 + rand() * GRASS_BAND * 0.9;
    const x = (p.x - t.y * off * side) * u;
    const y = (p.y + t.x * off * side) * u;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 4);
    ctx.lineTo(x, y + 2);
    ctx.lineTo(x + 3, y - 4);
    ctx.stroke();
  }
  // 影
  ctx.save();
  ctx.translate(3, 6);
  ctx.strokeStyle = "rgba(40,70,100,0.25)";
  line();
  ctx.lineWidth = c.width * u;
  ctx.stroke();
  ctx.restore();
  // ふちと道
  ctx.strokeStyle = "#8a6237";
  line();
  ctx.lineWidth = c.width * u;
  ctx.stroke();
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
  // スタート・ゴールの線（白黒のチェック）
  {
    const p = c.path[0];
    const t = tangent(c, 0);
    const nx = -t.y;
    const ny = t.x;
    const half = c.width / 2 - 0.004;
    const cells = 8;
    const cs = (half * 2) / cells;
    ctx.save();
    ctx.translate(p.x * u, p.y * u);
    ctx.transform(t.x, t.y, nx, ny, 0, 0);
    for (let k = 0; k < cells; k++) {
      for (let r = 0; r < 2; r++) {
        ctx.fillStyle = (k + r) % 2 ? "#26324f" : "#fff";
        ctx.fillRect((r - 1) * cs * u, (-half + k * cs) * u, cs * u, cs * u);
      }
    }
    ctx.restore();
    // むぎおが線のそばで待つ（コースからはみ出さないように、まわりの広い方に）
    if (mugio?.complete && mugio.naturalWidth) {
      const ms = Math.max(26, c.width * u * 0.75);
      const off = (c.width / 2 + GRASS_BAND / 2) * u + ms * 0.15;
      const cand = [1, -1].map((s) => ({ x: p.x * u + nx * s * off, y: p.y * u + ny * s * off }));
      const room = (q: Point) => Math.min(q.x, w - q.x, q.y, h - q.y);
      const q = room(cand[0]) >= room(cand[1]) ? cand[0] : cand[1];
      const mx = Math.max(0, Math.min(w - ms, q.x - ms / 2));
      const my = Math.max(0, Math.min(h - ms, q.y - ms / 2));
      ctx.drawImage(mugio, mx, my, ms, ms);
    }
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

/** アイテムの絵（ボタンに出す） */
function ItemIcon({ kind }: { kind: ItemKind }) {
  if (kind === "dash")
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M6 10 L20 20 L6 30 L10 20 Z" fill="#e3622f" />
        <path d="M18 10 L32 20 L18 30 L22 20 Z" fill="#f2b630" />
      </svg>
    );
  if (kind === "mud")
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <ellipse cx="20" cy="31" rx="14" ry="5.5" fill="#7a4a1f" />
        <ellipse cx="20" cy="24" rx="10.5" ry="5" fill="#8f5a28" />
        <ellipse cx="20" cy="17.5" rx="7" ry="4.2" fill="#a06a33" />
        <path d="M17 14 Q20 6 24 9 Q21 10 22 13 Z" fill="#a06a33" />
        <ellipse cx="15" cy="23" rx="2.2" ry="1.2" fill="#fff" opacity="0.35" />
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M23 4 L9 23 H18 L14 36 L31 15 H21 Z" fill="#f5c518" stroke="#b07d00" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function loadImage(src: string, onLoad: () => void): HTMLImageElement {
  const img = new Image();
  img.onload = onLoad;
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
  /** 席ごとの色（その席の人がえらんだ色） */
  const colorsRef = useRef<string[]>(COLORS);
  const [, setColorsRead] = useState(false);
  useEffect(() => {
    colorsRef.current = seatColors(wrapRef.current);
    setColorsRead(true);
  }, []);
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

  // ---- 進み方 ----
  const phaseRef = useRef<Phase>("wait");
  const [phase, setPhase] = useState<Phase>("wait");
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const ballRef = useRef<Ball>({ ...course.start, vx: 0, vy: 0 });
  const lapRef = useRef<LapState>(startLap());
  const goAtRef = useRef(0);
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [lapShown, setLapShown] = useState(0);

  // ---- アイテム ----
  const itemRef = useRef<ItemKind | null>(null);
  const [item, setItemState] = useState<ItemKind | null>(null);
  const setItem = (k: ItemKind | null) => {
    itemRef.current = k;
    setItemState(k);
  };
  /** 取った箱が、いつまで消えているか（箱ごと。自分の画面だけ） */
  const boxGoneRef = useRef<number[]>([]);
  /** かみなりを受けたとき（いなずまを描く） */
  const thunderAtRef = useRef(-1e9);
  /** いつまでおそいか（うんち・かみなり） */
  const slowUntilRef = useRef(0);
  const hitSentRef = useRef(new Set<number>());
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const toastTimer = useRef(0);
  const showToast = (text: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, key: performance.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), 1600);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // 自分の記録（ゲームの難しさを調べるため。場所の知らせといっしょに送る）
  const statRef = useRef({ grassMs: 0, bumps: 0, boosts: 0, items: 0 });

  // 新しいゲーム（コースが変わった）ら、はじめから
  useEffect(() => {
    ballRef.current = { ...course.start, vx: 0, vy: 0 };
    lapRef.current = startLap();
    boxGoneRef.current = course.itemBoxes.map(() => 0);
    slowUntilRef.current = 0;
    hitSentRef.current = new Set();
    statRef.current = { grassMs: 0, bumps: 0, boosts: 0, items: 0 };
    setItem(null);
    setLapShown(0);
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

  // だれかが3周したら止める
  useEffect(() => {
    if (state.winner && phaseRef.current !== "goal") go("over");
  }, [state.winner]);

  /** 自分の進み（0〜1000。記録と同じものさし） */
  const myProgress = () => Math.round((lapRef.current.progress / LAPS) * 1000);
  const stats = (): TiltStats => ({
    grass: Math.round(statRef.current.grassMs),
    bumps: statRef.current.bumps,
    boosts: statRef.current.boosts,
    items: statRef.current.items,
    progress: myProgress(),
  });

  // かみなり：ほかの人が使ったら、その人より前にいる人はおそくなる
  const thundersSeen = useRef(state.thunders.length);
  useEffect(() => {
    const list = state.thunders;
    if (list.length < thundersSeen.current) thundersSeen.current = 0;
    for (let k = thundersSeen.current; k < list.length; k++) {
      const by = list[k];
      if (by === me || phaseRef.current !== "run") continue;
      if (myProgress() > (state.stats[by]?.progress ?? 0)) {
        // その場で止まり、しばらくおそくなる。持っていたアイテムも落とす
        const now = performance.now();
        slowUntilRef.current = now + THUNDER_SLOW_MS;
        thunderAtRef.current = now;
        ballRef.current = { ...ballRef.current, vx: 0, vy: 0 };
        setItem(null);
        navigator.vibrate?.([80, 40, 80]);
        showToast(`${state.names[by]}のかみなり！`);
      }
    }
    thundersSeen.current = list.length;
    // 読み直しても、見たかみなり（thundersSeen）より後だけを数えるので、何度動いても同じ
  }, [state.thunders, state.stats, state.names, me]);

  // ---- 1コマごと：ボールを動かして描く ----
  const courseImgRef = useRef<HTMLCanvasElement | null>(null);
  const mugio = useRef<HTMLImageElement | null>(null);
  const [mugioReady, setMugioReady] = useState(false);
  useEffect(() => {
    mugio.current = loadImage(MUGIO_ART, () => setMugioReady(true));
  }, []);
  useEffect(() => {
    courseImgRef.current = drawCourse(course, size.w, size.h, mugio.current);
  }, [course, size, mugioReady]);

  // ほかの人のボールは、知らされた場所へなめらかに動かす
  const shownRef = useRef<Point[]>(state.pos.map((p) => ({ ...p })));
  const stateRef = useRef(state);
  stateRef.current = state;
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  /** 自分の順位（0 が1位） */
  const myRank = () => {
    const mine = myProgress();
    return stateRef.current.stats.filter((st, i) => i !== me && (st?.progress ?? 0) > mine).length;
  };

  /** 持っているアイテムを使う */
  const fireItem = () => {
    const k = itemRef.current;
    if (!k || phaseRef.current !== "run" || disabledRef.current) return;
    setItem(null);
    statRef.current.items++;
    const b = ballRef.current;
    if (k === "dash") {
      ballRef.current = dash(stateRef.current.course, b);
      sound.move();
    } else if (k === "mud") {
      // ボールのすぐうしろ（進んでいる向きの反対）に落とす
      const spot = mudSpot(stateRef.current.course, b);
      onActionRef.current({ type: "mud", x: spot.x, y: spot.y });
    } else {
      onActionRef.current({ type: "thunder" });
      showToast("かみなりを落とした！");
    }
  };
  const fireItemRef = useRef(fireItem);
  fireItemRef.current = fireItem;

  // ---- 指で引っぱる・矢印キー（センサーが使えないとき）。スペースでアイテム ----
  const dragRef = useRef<{ from: Point; tilt: Point } | null>(null);
  const keysRef = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.startsWith("Arrow")) {
        keysRef.current.add(e.key);
        e.preventDefault();
      } else if (e.key === " " && itemRef.current && phaseRef.current === "run") {
        e.preventDefault();
        fireItemRef.current();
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

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let sentAt = 0;
    let sent: Point = { ...course.start };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const c = s.course;

      // 自分のボール
      if (phaseRef.current === "run" && !disabledRef.current) {
        let tilt: Point = { x: 0, y: 0 };
        if (dragRef.current) tilt = dragRef.current.tilt;
        else if (keysRef.current.size) {
          const k = keysRef.current;
          tilt = { x: (k.has("ArrowRight") ? 1 : 0) - (k.has("ArrowLeft") ? 1 : 0), y: (k.has("ArrowDown") ? 1 : 0) - (k.has("ArrowUp") ? 1 : 0) };
        } else if (rawRef.current) {
          tilt = tiltFromAngles(rawRef.current.beta - zeroRef.current.beta, rawRef.current.gamma - zeroRef.current.gamma);
        }
        const slow = now < slowUntilRef.current;
        // 小さく区切って進める（速いときにくいを飛びこえないように）
        const sub = Math.ceil(dt / (1 / 240));
        for (let i = 0; i < sub; i++) {
          const r = stepBall(c, ballRef.current, tilt, dt / sub, slow);
          ballRef.current = r.ball;
          if (r.event === "boost") {
            sound.move();
            statRef.current.boosts++;
          }
          if (r.event === "bump") {
            navigator.vibrate?.(30);
            statRef.current.bumps++;
          }
        }
        const b = ballRef.current;
        const near = roadNear(c, b);
        if (near.edge > 0) statRef.current.grassMs += dt * 1000;

        // アイテムの箱（持っていないときだけ取れる。持っているときは通りぬけ、箱はそのまま。取った箱は少しのあいだ消える）
        const gone = boxGoneRef.current;
        c.itemBoxes.forEach((box, i) => {
          if (itemRef.current) return;
          if (now < (gone[i] ?? 0)) return;
          if (Math.hypot(b.x - box.x, b.y - box.y) > c.ballR + ITEM_R) return;
          gone[i] = now + ITEM_RESPAWN_MS;
          const k = rollItem(Math.random(), myRank(), s.names.length);
          setItem(k);
          sound.move();
          showToast(`${ITEM_NAMES[k]}をゲット！`);
        });

        // うんち（当たると少しのあいだおそくなる。自分で落としたうんちには当たらない）
        for (const m of s.muds) {
          if (hitSentRef.current.has(m.id)) continue;
          if (m.by === me) continue;
          if (Math.hypot(b.x - m.x, b.y - m.y) > c.ballR + MUD_R) continue;
          hitSentRef.current.add(m.id);
          slowUntilRef.current = Math.max(slowUntilRef.current, now + MUD_SLOW_MS);
          ballRef.current = { ...ballRef.current, vx: ballRef.current.vx * 0.3, vy: ballRef.current.vy * 0.3 };
          navigator.vibrate?.(50);
          showToast(`${s.names[m.by] ?? ""}のうんちをふんだ！`);
          onActionRef.current({ type: "hit", id: m.id });
        }

        // 何周したか
        const before = lapRef.current.lap;
        lapRef.current = lapStep(c, lapRef.current, near.index);
        if (lapRef.current.lap !== before) {
          setLapShown(lapRef.current.lap);
          if (lapRef.current.lap < LAPS) {
            sound.move();
            showToast(lapRef.current.lap === LAPS - 1 ? "さいごの1周！" : `${lapRef.current.lap + 1}周め！`);
          }
        }
        if (lapRef.current.lap >= LAPS) {
          go("goal");
          setItem(null);
          navigator.vibrate?.([60, 40, 120]);
          onActionRef.current({ type: "goal", ms: now - goAtRef.current, st: stats() });
        }

        // 表示は0.1秒ごとに
        const t = Math.floor((now - goAtRef.current) / 100) * 100;
        setElapsed((v) => (v === t ? v : t));
      }
      // 自分の場所を知らせる
      if (phaseRef.current === "run" && !disabledRef.current && now - sentAt > SEND_MS) {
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
        // 大きく動いたときは、すぐにそこへ
        if (Math.hypot(p.x - q.x, p.y - q.y) > 0.25) return { ...p };
        const k = Math.min(1, dt * 6);
        return { x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k };
      });

      draw(now);
    };

    const draw = (now: number) => {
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

      // アイテムの箱（取ったあと少しのあいだ消える）
      c.itemBoxes.forEach((box, i) => {
        if (now < (boxGoneRef.current[i] ?? 0)) return;
        const q = at(box);
        const r = ITEM_R * u;
        ctx.save();
        ctx.translate(q.x, q.y + Math.sin(now / 300 + i) * 1.5);
        ctx.rotate(Math.sin(now / 500 + i) * 0.15);
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.roundRect(-r + 2, -r + 3, r * 2, r * 2, r * 0.4);
        ctx.fill();
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, "#ffd25e");
        g.addColorStop(0.5, "#ff8fb3");
        g.addColorStop(1, "#7fb8ff");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.4);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = `bold ${Math.round(r * 1.5)}px 'Zen Maru Gothic', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", 0, 1);
        ctx.restore();
      });

      // うんち（落とした人の色の輪の上に）
      for (const m of s.muds) {
        if (hitSentRef.current.has(m.id)) continue;
        const q = at(m);
        const r = MUD_R * u;
        ctx.fillStyle = colorsRef.current[m.by % COLORS.length];
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(q.x, q.y + r * 0.55, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        const tier = (cy: number, rx: number, ry: number, color: string) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.ellipse(q.x, q.y + cy * r, rx * r, ry * r, 0, 0, Math.PI * 2);
          ctx.fill();
        };
        tier(0.35, 0.8, 0.32, "#7a4a1f");
        tier(0.0, 0.6, 0.28, "#8f5a28");
        tier(-0.32, 0.4, 0.24, "#a06a33");
        ctx.fillStyle = "#a06a33";
        ctx.beginPath();
        ctx.moveTo(q.x - r * 0.15, q.y - r * 0.45);
        ctx.quadraticCurveTo(q.x, q.y - r * 0.95, q.x + r * 0.25, q.y - r * 0.75);
        ctx.quadraticCurveTo(q.x + r * 0.05, q.y - r * 0.65, q.x + r * 0.12, q.y - r * 0.45);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.ellipse(q.x - r * 0.3, q.y - r * 0.02, r * 0.12, r * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // ボール
      const tags: { x: number; y: number; seat: number; mine: boolean }[] = [];
      const ball = (p: Point, seat: number, mine: boolean, scale: number, slow: boolean) => {
        const q = at(p);
        const r = c.ballR * u * scale;
        if (r <= 0.5) return;
        const color = colorsRef.current[seat % COLORS.length];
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
        // おそいあいだは、まわりがちかちか
        if (slow) {
          ctx.strokeStyle = Math.floor(now / 150) % 2 ? "#f5c518" : "#8a5a2b";
          ctx.lineWidth = 3;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(q.x, q.y, r + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
        if (scale > 0.5) tags.push({ x: q.x, y: q.y - r - 4, seat, mine });
      };
      shownRef.current.forEach((p, i) => {
        if (i !== me) ball(p, i, false, s.winner?.seat === i ? 0.6 : 1, false);
      });
      const phaseNow = phaseRef.current;
      ball(ballRef.current, me, true, phaseNow === "goal" ? 0.6 : 1, phaseNow === "run" && now < slowUntilRef.current);
      // かみなりを受けた直後：画面が光り、ボールにいなずまが落ちる
      const since = now - thunderAtRef.current;
      if (since >= 0 && since < 900) {
        const k = 1 - since / 900;
        ctx.fillStyle = `rgba(255,250,200,${0.45 * k * (Math.floor(since / 90) % 2 ? 0.4 : 1)})`;
        ctx.fillRect(0, 0, w, h);
        const q = at(ballRef.current);
        const top = Math.max(0, q.y - 120);
        ctx.fillStyle = "#f5c518";
        ctx.strokeStyle = "#b07d00";
        ctx.lineWidth = 2;
        ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.beginPath();
        ctx.moveTo(q.x + 6, top);
        ctx.lineTo(q.x - 14, q.y - (q.y - top) * 0.45);
        ctx.lineTo(q.x - 2, q.y - (q.y - top) * 0.45);
        ctx.lineTo(q.x - 8, q.y - 4);
        ctx.lineTo(q.x + 14, q.y - (q.y - top) * 0.6);
        ctx.lineTo(q.x + 2, q.y - (q.y - top) * 0.6);
        ctx.lineTo(q.x + 16, top);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // ボールの上に名前の札（その人の色）。2人以上のときだけ
      if (s.names.length > 1) {
        ctx.font = "bold 11px 'Zen Maru Gothic', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const t of tags) {
          const text = t.mine ? "あなた" : s.names[t.seat];
          const tw = ctx.measureText(text).width + 10;
          const x = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, t.x));
          const y = Math.max(10, t.y - 8);
          ctx.fillStyle = colorsRef.current[t.seat % COLORS.length];
          ctx.beginPath();
          ctx.roundRect(x - tw / 2, y - 8, tw, 16, 8);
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
    // myRank・stats は ref だけを読むので、1コマごとの動きを作り直さなくてよい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, size, me]);

  // 指で引っぱる
  const onPointerDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    dragRef.current = { from: { x: e.clientX, y: e.clientY }, tilt: { x: 0, y: 0 } };
  };
  const onPointerMove = (e: RPointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const cl = (v: number) => Math.max(-1, Math.min(1, v / DRAG_FULL_PX));
    d.tilt = { x: cl(e.clientX - d.from.x), y: cl(e.clientY - d.from.y) };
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
  else status = `${Math.min(LAPS, lapShown + 1)}/${LAPS}周 ${seconds(elapsed)}秒`;

  // 何周めか（自分は手元の数え方で、ほかの人は送られてきた記録で）
  const lapOf = (i: number) => (i === me ? `${Math.min(LAPS, lapShown + 1)}周め` : lapLabel(state.stats[i]?.progress ?? 0));

  return (
    <div className="tl" ref={wrapRef}>
      <div className="tl-top">
        <span className="tl-status">{status}</span>
        <span className="tl-course">{courseSpec(state.courseId).label}</span>
      </div>

      {n > 1 && (
        <ol className="tl-players">
          {state.names.map((nm, i) => (
            <li
              key={i}
              className={(i === me ? "is-me" : "") + (state.winner?.seat === i ? " is-win" : "")}
              style={{ background: colorsRef.current[i % COLORS.length] }}
            >
              {i === me ? "あなた" : nm}
              <small>{!started ? (state.ready[i] ? "OK" : "…") : state.winner?.seat === i ? "ゴール" : lapOf(i)}</small>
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
        {phase === "run" && !state.winner && (
          <button
            className={"tl-item" + (item ? " has-item" : "")}
            disabled={!item || disabled}
            onClick={fireItem}
            aria-label={item ? `${ITEM_NAMES[item]}を使う` : "アイテムなし"}
          >
            {item ? (
              <>
                <ItemIcon kind={item} />
                <span>{ITEM_NAMES[item]}</span>
              </>
            ) : (
              <span className="tl-item-empty">？</span>
            )}
          </button>
        )}
        {toast && (
          <div className="tl-toast" key={toast.key}>
            {toast.text}
          </div>
        )}
        {phase === "count" && (
          <div className="tl-overlay">
            <span className="tl-count" key={count}>{count > 0 ? count : "GO!"}</span>
            <small>スマホを水平に持ってね</small>
          </div>
        )}
        {!started && !iAmReady && (
          <div className="tl-overlay tl-overlay-ready">
            <p>
              スマホを地面と水平に持って、傾けてボールをころがすレースです。ひとまわりの道を{LAPS}周したら勝ち！ 草むらではおそくなり、森には入れないよ。「？」の箱を通るとアイテムがもらえます。
            </p>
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
