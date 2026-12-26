import type { ComponentChildren } from "preact";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { mixStyle } from "../board/pathStyle.ts";
import type { Locale } from "../i18n";
import { Icon } from "../ui/Icon";
import { fitStage } from "./fitStage";
import { type DemoText, prefersStill } from "./script";
import { StepsContext } from "./steps";
import { cumulative, type Pt, pointAt, reached, runTrace } from "./trace";
import "./help.css";

// A path-tracing demo on a cell board: the hand glides along the walk at a
// steady speed and the stroke grows right under the fingertip, both driven by
// one requestAnimationFrame clock (trace.ts). The frames write transform,
// opacity and stroke-dashoffset straight to the elements, never through a
// render. The stroke is one segment per step, coloured like the game's path
// (--board-path to --board-path-2 by step). The full path rests with a green
// check, fades out with the hand and the check, and the loop restarts.
// Reduced motion: the full path, the hand on its end and the check, no frames.
// `onReach` hears how many cells the hand has reached, each time it changes
// (back down when the loop restarts; the full count in the still frame).
// With `starts` the walk is several strokes: the hand lifts on its way to the
// first cell of each next one, and draws nothing there.

type Cell = readonly [number, number];

export function TraceDemo({
  locale,
  text,
  cells,
  starts,
  mark,
  tints = true,
  slow = 1,
  children,
  onReach,
}: {
  locale: Locale;
  text: DemoText;
  /** The walk, one cell after another (board cells). */
  cells: readonly Cell[];
  /** Where in `cells` another stroke starts. */
  starts?: readonly number[];
  /** Attributes of cell i's tint and of the segment that leads to it. */
  mark?: (i: number) => Record<string, unknown>;
  /** Tint each cell the hand has reached (off: the walk may meet a cell twice). */
  tints?: boolean;
  /** How many times slower than usual, when each step has something to read. */
  slow?: number;
  /** The board, with `layer` (cell units) placed inside its SVG. */
  children: (layer: ComponentChildren) => ComponentChildren;
  /** Called with the number of cells reached, only when it changes. */
  onReach?: (n: number) => void;
}) {
  const [calm] = useState(prefersStill);
  const { replay } = useContext(StepsContext);
  const stage = useRef<HTMLDivElement>(null);
  const group = useRef<SVGGElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const check = useRef<HTMLSpanElement>(null);
  // Read in the frames, so a new callback never restarts the animation.
  const reach = useRef(onReach);
  reach.current = onReach;
  const points = useMemo(
    () => cells.map(([x, y]): Pt => [x + 0.5, y + 0.5]),
    [cells],
  );

  // Before it is painted, and before the places of the hand are measured
  useLayoutEffect(() => fitStage(stage.current), []);

  useEffect(() => {
    const st = stage.current;
    const g = group.current;
    const h = hand.current;
    const ok = check.current;
    if (!st || !g || !h || !ok) return;
    const tinted = [...g.querySelectorAll<SVGRectElement>(".demo-tint")];
    const segs = [...g.querySelectorAll<SVGLineElement>(".demo-seg")];
    const lifts = new Set(starts);
    const cum = cumulative(points);
    const length = cum[cum.length - 1] ?? 0;

    // The walk in stage pixels. Measured as fractions of the stage's box, so a
    // transform on the dialog (its opening scale) does not skew them.
    let px: Pt[] = [];
    const measure = () => {
      const ctm = g.getScreenCTM();
      const box = st.getBoundingClientRect();
      if (!ctm || box.width === 0 || box.height === 0) return;
      const sx = st.clientWidth / box.width;
      const sy = st.clientHeight / box.height;
      px = points.map(
        ([x, y]): Pt => [
          (ctm.a * x + ctm.c * y + ctm.e - box.left) * sx,
          (ctm.b * x + ctm.d * y + ctm.f - box.top) * sy,
        ],
      );
    };

    let progress = 0;
    let lastN = -1;
    const place = () => {
      const [x, y] = pointAt(px, progress);
      h.style.transform = `translate(${x}px, ${y}px)`;
    };

    measure();
    const ro =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            measure();
            place();
          });
    ro?.observe(st);

    const stop = runTrace(
      length,
      {
        still: calm,
        raf: (cb) => requestAnimationFrame(cb),
        caf: (id) => cancelAnimationFrame(id),
      },
      (f) => {
        progress = f.progress;
        place();
        const o = String(f.opacity);
        g.style.opacity = o;
        h.style.opacity = o;
        // Each segment draws its share of the length; unreached ones stay
        // hidden, so their round caps never show as dots.
        const d = f.progress * length;
        segs.forEach((s, i) => {
          const from = cum[i] ?? 0;
          const span = (cum[i + 1] ?? from) - from;
          const k = span > 0 ? Math.min(Math.max((d - from) / span, 0), 1) : 0;
          s.style.strokeDashoffset = String(1 - k);
          s.style.opacity = k > 0 && !lifts.has(i + 1) ? "1" : "0";
        });
        const done = f.phase === "hold" || f.phase === "fade";
        ok.style.opacity = done ? o : "0";
        ok.classList.toggle("is-on", done);
        const n = reached(points, f.progress);
        tinted.forEach((t, i) => {
          t.classList.toggle("is-on", i < n);
        });
        if (n !== lastN) {
          lastN = n;
          reach.current?.(n);
        }
        h.classList.toggle("is-held", f.phase === "draw" && !lifts.has(n));
      },
      slow,
    );
    return () => {
      stop();
      ro?.disconnect();
    };
  }, [replay, points, starts, calm, slow]);

  const last = Math.max(1, points.length - 1);
  const layer = (
    <g ref={group} class="demo-trace">
      {(tints ? cells : []).map(([x, y], i) => (
        <rect
          key={`${x},${y}`}
          class="demo-tint"
          style={mixStyle(i, last)}
          x={x}
          y={y}
          width={1}
          height={1}
          {...mark?.(i)}
        />
      ))}
      {points.slice(1).map(([x2, y2], i) => {
        const [x1, y1] = points[i] as Pt;
        return (
          <line
            key={`${x1},${y1}-${x2},${y2}`}
            class="bf-path demo-seg"
            style={mixStyle(i + 0.5, last)}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            pathLength={1}
            {...mark?.(i + 1)}
          />
        );
      })}
    </g>
  );

  return (
    <div class={`demo${calm ? " is-still" : ""}`}>
      <div class="demo-stage" ref={stage} aria-hidden="true">
        {children(layer)}
        <div class="demo-layer">
          <span ref={check} class="demo-check">
            <span class="demo-check__badge">
              <Icon name="check" size={22} />
            </span>
          </span>
          <span ref={hand} class="demo-hand">
            <Glove />
          </span>
        </div>
      </div>
      <p class="demo-text">{text[locale]}</p>
    </div>
  );
}

/** The demo's hand (also TapDemo's): a glove pointing up, the fingertip at the top. */
export function Glove() {
  return (
    <span class="demo-glove">
      <svg viewBox="0 0 40 48" aria-hidden="true">
        <g class="demo-lip" transform="translate(0 3)">
          <HandShape />
        </g>
        <g class="demo-body">
          <HandShape />
        </g>
        <path class="demo-shine" d="M17 8v10" />
      </svg>
    </span>
  );
}

// A finger, a palm and a thumb, the fingertip at the top.
function HandShape() {
  return (
    <>
      <rect x="14" y="1" width="9" height="26" rx="4.5" />
      <rect x="7" y="20" width="27" height="25" rx="10" />
      <rect x="3" y="24" width="12" height="11" rx="5.5" />
    </>
  );
}
