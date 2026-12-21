import type { JSX, RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { mixStyle, pathMix, sheenDash, type TailPoint } from "./pathStyle.ts";

export type PathCell = [number, number];

/** Drives the live tail of a drag without a re-render per frame. */
export type TailHandle = {
  /** Draw the tail to this point (from tailPoint) and put the head there. */
  move(point: TailPoint): void;
  /** The drag is over: the tail eases back to the head cell, then hides. */
  release(): void;
};

type Seg = { key: string; p: PathCell; c: PathCell; at: number };

const keyOf = (p: PathCell, c: PathCell) => `${p[0]},${p[1]}-${c[0]},${c[1]}`;

type PathLayerProps = {
  cells: PathCell[];
  animate?: boolean;
  /** Cells on the full board: the colour runs from start to end over them. */
  total?: number;
  /** A drag is on: the head's halo breathes. */
  active?: boolean;
  /** Just solved: a light sheen runs once along the whole path. */
  sheen?: boolean;
  /**
   * This change came from a drag the live tail already drew: added segments
   * skip the draw animation and removed ones skip the fade.
   */
  instant?: boolean;
  /** Receives the handle that drives the live tail during a drag. */
  tailRef?: RefObject<TailHandle | null>;
};

/**
 * Round-capped segments through cell centres, coloured from --board-path to
 * --board-path-2 by step, over a light tint on visited cells. Segments added
 * after the first paint grow from the previous cell (`draw`) while the head
 * glides along; retracted ones fade out (`bf-path--leaving`). `animate={false}`
 * disables both. During a drag, `tailRef` draws a live tail from the head
 * toward the finger (or shortens the last segment as it goes back), written
 * straight to the DOM once per frame.
 */
export function PathLayer({
  cells,
  animate = true,
  total,
  active,
  sheen,
  instant,
  tailRef,
}: PathLayerProps): JSX.Element {
  const last = Math.max(1, (total ?? cells.length) - 1);
  // key -> animates. Pruned each render so a retracted then re-added segment replays.
  const seen = useRef<Map<string, boolean> | null>(null);
  const first = seen.current === null;
  const next = new Map<string, boolean>();
  const segments: Seg[] = cells.slice(1).map((c, i) => {
    const p = cells[i] as PathCell;
    const key = keyOf(p, c);
    next.set(key, seen.current?.get(key) ?? (!first && animate && !instant));
    return { key, p, c, at: i + 0.5 };
  });
  seen.current = next;
  const head = cells[cells.length - 1];
  const lastKey = segments.at(-1)?.key;

  const prev = useRef<Seg[]>([]);
  const [leaving, setLeaving] = useState<Seg[]>([]);
  useEffect(() => {
    const now = new Set(segments.map((s) => s.key));
    const gone =
      animate && !instant ? prev.current.filter((s) => !now.has(s.key)) : [];
    prev.current = segments;
    setLeaving((l) => {
      const kept = l.filter((s) => !now.has(s.key));
      return gone.length || kept.length !== l.length ? [...kept, ...gone] : l;
    });
  });

  const layerEl = useRef<SVGGElement>(null);
  const tailEl = useRef<SVGLineElement>(null);
  const headEl = useRef<SVGGElement>(null);
  const now = useRef({ cells, last });
  now.current = { cells, last };
  const live = useRef<{ at: TailPoint | null; raf: number }>({
    at: null,
    raf: 0,
  });

  // Tail from the head toward `p`; when `p` points back at the previous cell,
  // the last segment hides and the tail redraws it shortened from there.
  const paint = (p: TailPoint) => {
    const { cells: cs, last: end } = now.current;
    const n = cs.length;
    const h = cs[n - 1];
    const layer = layerEl.current;
    const tail = tailEl.current;
    const dot = headEl.current;
    if (!h || !layer || !tail || !dot) {
      tail?.removeAttribute("data-on");
      layer?.removeAttribute("data-retract");
      return;
    }
    const b = cs[n - 2];
    const back =
      !!b &&
      (p.x - h[0] - 0.5) * (b[0] - h[0]) + (p.y - h[1] - 0.5) * (b[1] - h[1]) >
        0;
    const from = back && b ? b : h;
    tail.setAttribute("x1", String(from[0] + 0.5));
    tail.setAttribute("y1", String(from[1] + 0.5));
    tail.setAttribute("x2", String(p.x));
    tail.setAttribute("y2", String(p.y));
    tail.style.setProperty(
      "--bf-mix",
      `${pathMix(n - (back ? 1.5 : 0.5), end)}%`,
    );
    tail.setAttribute("data-on", "");
    layer.toggleAttribute("data-retract", back);
    dot.style.transition = "none";
    dot.style.transform = `translate(${p.x}px, ${p.y}px)`;
  };

  const reset = () => {
    const l = live.current;
    l.at = null;
    if (l.raf) cancelAnimationFrame(l.raf);
    l.raf = 0;
    const h = now.current.cells.at(-1);
    tailEl.current?.removeAttribute("data-on");
    layerEl.current?.removeAttribute("data-retract");
    const dot = headEl.current;
    if (dot && h) {
      dot.style.transform = `translate(${h[0] + 0.5}px, ${h[1] + 0.5}px)`;
      dot.style.transition = "";
    }
  };

  const handle: TailHandle = {
    move(p) {
      const l = live.current;
      if (l.raf) cancelAnimationFrame(l.raf);
      l.raf = 0;
      l.at = p;
      paint(p);
    },
    release() {
      const l = live.current;
      const from = l.at;
      const el = layerEl.current;
      const ms = el
        ? Number.parseFloat(
            getComputedStyle(el).getPropertyValue("--dur-press"),
          )
        : 0;
      if (l.raf) cancelAnimationFrame(l.raf);
      l.raf = 0;
      if (!from || !(ms > 0) || typeof requestAnimationFrame !== "function")
        return reset();
      const t0 = performance.now();
      // The target is read each frame: a path that changes meanwhile (the
      // winning step, a key press) is where the tail settles.
      const frame = (t: number) => {
        const h = now.current.cells.at(-1);
        const k = Math.min(1, Math.max(0, (t - t0) / ms));
        if (!h || k >= 1) return reset();
        const e = 1 - (1 - k) ** 3;
        const p = {
          x: from.x + (h[0] + 0.5 - from.x) * e,
          y: from.y + (h[1] + 0.5 - from.y) * e,
        };
        l.at = p;
        paint(p);
        l.raf = requestAnimationFrame(frame);
      };
      l.raf = requestAnimationFrame(frame);
    },
  };
  useLayoutEffect(() => {
    if (tailRef) tailRef.current = handle;
  });
  useEffect(
    () => () => {
      const l = live.current;
      if (l.raf) cancelAnimationFrame(l.raf);
    },
    [],
  );

  const line = (s: Seg, cls: string, onEnd?: () => void) => (
    <line
      key={`${cls}${s.key}`}
      class={cls}
      style={mixStyle(s.at, last)}
      x1={s.p[0] + 0.5}
      y1={s.p[1] + 0.5}
      x2={s.c[0] + 0.5}
      y2={s.c[1] + 0.5}
      pathLength={1}
      data-last={s.key === lastKey ? "" : undefined}
      onAnimationEnd={onEnd}
    />
  );

  const dash = sheenDash(cells.length - 1);
  return (
    <g class="bf-path-layer" ref={layerEl}>
      {cells.map(([x, y], i) => (
        <rect
          key={`${x},${y}`}
          class="bf-path-tint"
          style={mixStyle(i, last)}
          x={x}
          y={y}
          width={1}
          height={1}
        />
      ))}
      {leaving.map((s) =>
        line(s, "bf-path bf-path--leaving", () =>
          setLeaving((l) => l.filter((o) => o.key !== s.key)),
        ),
      )}
      {segments.map((s) =>
        line(s, next.get(s.key) ? "bf-path anim-draw" : "bf-path"),
      )}
      {tailRef && <line class="bf-path bf-path-tail" ref={tailEl} />}
      {sheen && cells.length > 1 && (
        <polyline
          class="bf-path-sheen"
          points={cells.map(([x, y]) => `${x + 0.5},${y + 0.5}`).join(" ")}
          style={{
            strokeDasharray: dash.dasharray,
            "--sheen-from": String(dash.from),
            "--sheen-to": String(dash.to),
          }}
        />
      )}
      {head && (
        <g
          key="head"
          ref={headEl}
          class={animate ? "bf-path-head bf-path-head--glide" : "bf-path-head"}
          style={{
            ...mixStyle(cells.length - 1, last),
            transform: `translate(${head[0] + 0.5}px, ${head[1] + 0.5}px)`,
          }}
        >
          {animate && (
            <circle
              class={active ? "bf-path-halo is-live" : "bf-path-halo"}
              r={0.42}
            />
          )}
          <circle class="bf-path-dot" r={0.17} />
        </g>
      )}
    </g>
  );
}
