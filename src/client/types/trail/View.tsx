import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { TrailData } from "../../../core/types/trail-sim.ts";
import { check } from "../../../core/types/trail-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { PathLayer, type TailHandle } from "../../board/PathLayer";
import { mixStyle, tailPoint } from "../../board/pathStyle.ts";
import { type Cell, type Point, useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { canStep, enter, full, nextHint, type Path, undo } from "./path.ts";
import "./view.css";

addMessages({
  en: {
    "trail.board": "Trail board",
    "trail.cell": "Row {row}, column {col}",
    "trail.clue": "clue {n}",
    "trail.onPath": "on the path",
  },
  vi: {
    "trail.board": "Bàn Lối đi",
    "trail.cell": "Hàng {row}, cột {col}",
    "trail.clue": "số {n}",
    "trail.onPath": "trên đường đi",
  },
});

const DIRS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The submission of a review, only when it is a path the core rules accept. */
function reviewPath(data: TrailData, submission: unknown): Path {
  const p = (submission as { path?: unknown } | null)?.path;
  return Array.isArray(p) && check(data, p).ok ? (p as Path) : [];
}

export default function TrailView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as TrailData;
  const t = useT();
  const review = mode === "review";
  const [path, setPath] = useState<Path>(() =>
    review ? reviewPath(data, props.submission) : [],
  );
  const pathRef = useRef<Path>(path);
  const [shake, setShake] = useState(false);
  // The cell the last hint drew, pulsed once (keyed by the hint count).
  const [hinted, setHinted] = useState<{
    cell: Path[number];
    n: number;
  } | null>(null);
  const drawing = useRef(false);
  // A drag is on (the head's halo breathes); just solved (sheen and pops).
  const [dragging, setDragging] = useState(false);
  const [solved, setSolved] = useState(false);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The live tail: the finger in board units while drawing, and the layer's handle.
  const finger = useRef<Point | null>(null);
  const tail = useRef<TailHandle | null>(null);
  // The last change came from a drag (the tail drew it already: no draw anim).
  const byDrag = useRef(false);

  const endTail = () => {
    finger.current = null;
    tail.current?.release();
  };
  const paintTail = () => {
    const p = finger.current;
    const cur = pathRef.current;
    const head = cur[cur.length - 1];
    if (!p || !head || !drawing.current) return;
    const can = (c: Path[number]) => canStep(data, cur, c);
    tail.current?.move(tailPoint(head, p, can, cur[cur.length - 2]));
  };

  const apply = (next: Path, hint?: number, drag = false) => {
    if (next === pathRef.current) return;
    const head = next[next.length - 1];
    setHinted(hint !== undefined && head ? { cell: head, n: hint } : null);
    // Only one step is ever drawn or retracted by the tail beforehand; a longer
    // cut (the finger crossed an older path cell) still fades out.
    byDrag.current =
      drag && Math.abs(next.length - pathRef.current.length) === 1;
    pathRef.current = next;
    setPath(next);
    if (!full(data, next)) return;
    if (onSubmit({ path: next }).ok) {
      // Solved: the drawing stops here and the last step settles in full.
      drawing.current = false;
      endTail();
      setSolved(true);
    } else setShake(true);
  };
  const step = (x: number, y: number, drag = false) =>
    apply(enter(data, pathRef.current, [x, y]), undefined, drag);

  // After each new path, redraw the tail from the new head before paint.
  useLayoutEffect(paintTail, [path]);

  // Review shows the solved path with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) {
      const p = reviewPath(data, props.submission);
      pathRef.current = p;
      setPath(p);
    }
  }, [review, data, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    byDrag.current = false;
    pathRef.current = [];
    setPath([]);
    setShake(false);
    setHinted(null);
    setSolved(false);
  }, [resetKey]);

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    if (!review) apply(undo(pathRef.current));
  }, [undoKey]); // eslint-disable-line

  // Each Hint press draws the next correct cell (repairing a wrong path first).
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (!review) apply(nextHint(data, pathRef.current), hintKey);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && path.length > 0);
  }, [path, review, onCanUndo]);

  const clueAt = new Map(data.clues.map((c) => [`${c.x},${c.y}`, c.n]));
  // Each path cell's step, for the colour at that point of the path.
  const onPath = new Map(path.map(([x, y], i) => [`${x},${y}`, i]));
  const last = data.w * data.h - 1;

  useBoardPointer(rootRef, {
    cols: data.w,
    rows: data.h,
    enabled: !review,
    onDown: (c: Cell) => {
      // Each gesture starts fresh: it draws only from clue 1 or from the path.
      const cur = pathRef.current;
      drawing.current =
        cur.length === 0
          ? clueAt.get(`${c.x},${c.y}`) === 1
          : onPath.has(`${c.x},${c.y}`);
      setDragging(drawing.current);
      if (drawing.current) step(c.x, c.y);
    },
    onEnter: (c: Cell, pointerType: string, p: Point) => {
      if (!drawing.current) return;
      finger.current = p;
      const before = pathRef.current.length;
      step(c.x, c.y, true);
      if (pathRef.current.length > before) tick(pointerType);
    },
    onTrack: (p: Point) => {
      if (!drawing.current) return;
      finger.current = p;
      paintTail();
    },
    onUp: () => {
      drawing.current = false;
      endTail();
      setDragging(false);
    },
  });

  const keys = useBoardKeys({
    cols: data.w,
    rows: data.h,
    label: (x, y) => {
      const parts = [
        t("trail.cell", { row: String(y + 1), col: String(x + 1) }),
      ];
      const n = clueAt.get(`${x},${y}`);
      if (n !== undefined) parts.push(t("trail.clue", { n: String(n) }));
      if (onPath.has(`${x},${y}`)) parts.push(t("trail.onPath"));
      return parts.join(", ");
    },
    onActivate: (c) => {
      if (!review) step(c.x, c.y);
    },
    onUndo: () => {
      if (!review) apply(undo(pathRef.current));
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const head = pathRef.current[pathRef.current.length - 1];
    const d = Object.hasOwn(DIRS, e.key) ? DIRS[e.key] : undefined;
    if (review) return;
    if (d && head && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      step(head[0] + d[0], head[1] + d[1]);
      const now = pathRef.current[pathRef.current.length - 1];
      if (now)
        (e.currentTarget as Element)
          .querySelector<SVGElement>(`[data-x="${now[0]}"][data-y="${now[1]}"]`)
          ?.focus();
      return;
    }
    keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const n = clueAt.get(`${x},${y}`);
    if (n === undefined) return null;
    const at = onPath.get(`${x},${y}`);
    const cls = at === undefined ? "trail__clue" : "trail__clue is-reached";
    // Outer group: the solve pop (staggered by the number); inner: the settle.
    return (
      <g
        class={solved ? `${cls} is-solved` : cls}
        style={{
          ...(at === undefined ? {} : mixStyle(at, last)),
          "--i": String(n - 1),
        }}
      >
        <g class="trail__clue-body">
          <circle class="trail__clue-disc" cx={0.5} cy={0.5} r={0.29} />
          <text
            class="trail__clue-num"
            x={0.5}
            y={0.5}
            text-anchor="middle"
            dominant-baseline="central"
            font-size={0.3}
            font-weight={700}
          >
            {n}
          </text>
        </g>
      </g>
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "trail anim-shake" : "trail"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Grid
        w={data.w}
        h={data.h}
        walls={data.walls}
        label={t("trail.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={
          review
            ? undefined
            : (keys.cellProps as (x: number, y: number) => CellAttrs)
        }
      >
        <PathLayer
          cells={path}
          animate={!review}
          total={data.w * data.h}
          active={dragging}
          sheen={solved}
          instant={byDrag.current}
          tailRef={review ? undefined : tail}
        />
        {hinted && !review && (
          <circle
            key={hinted.n}
            class="trail__hint"
            cx={hinted.cell[0] + 0.5}
            cy={hinted.cell[1] + 0.5}
            r={0.42}
          />
        )}
      </Grid>
    </div>
  );
}
