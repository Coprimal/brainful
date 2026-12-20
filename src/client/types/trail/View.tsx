import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { TrailData } from "../../../core/types/trail-sim.ts";
import { check } from "../../../core/types/trail-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { useBoardKeys } from "../../board/keys";
import { PathLayer } from "../../board/PathLayer";
import { type Cell, useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import { enter, full, type Path, undo } from "./path.ts";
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
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo } = props;
  const data = level.data as TrailData;
  const t = useT();
  const review = mode === "review";
  const [path, setPath] = useState<Path>(() =>
    review ? reviewPath(data, props.submission) : [],
  );
  const pathRef = useRef<Path>(path);
  const [shake, setShake] = useState(false);
  const drawing = useRef(false);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const apply = (next: Path) => {
    if (next === pathRef.current) return;
    pathRef.current = next;
    setPath(next);
    if (!full(data, next)) return;
    if (!onSubmit({ path: next }).ok) setShake(true);
  };
  const step = (x: number, y: number) =>
    apply(enter(data, pathRef.current, [x, y]));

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
    pathRef.current = [];
    setPath([]);
    setShake(false);
  }, [resetKey]);

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    if (!review) apply(undo(pathRef.current));
  }, [undoKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && path.length > 0);
  }, [path, review, onCanUndo]);

  const clueAt = new Map(data.clues.map((c) => [`${c.x},${c.y}`, c.n]));
  const onPath = new Set(path.map(([x, y]) => `${x},${y}`));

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
      if (drawing.current) step(c.x, c.y);
    },
    onEnter: (c: Cell) => {
      if (drawing.current) step(c.x, c.y);
    },
    onUp: () => {
      drawing.current = false;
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
    const reached = onPath.has(`${x},${y}`);
    return (
      <g class={reached ? "trail__clue trail__clue--reached" : "trail__clue"}>
        <circle class="trail__clue-disc" cx={0.5} cy={0.5} r={0.34} />
        <text
          class="trail__clue-num"
          x={0.5}
          y={0.5}
          text-anchor="middle"
          dominant-baseline="central"
          font-size={0.36}
          font-weight={700}
        >
          {n}
        </text>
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
        <PathLayer cells={path} animate={!review} />
      </Grid>
    </div>
  );
}
