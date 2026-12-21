import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { GemsData } from "../../../core/types/gems-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import {
  type Cell,
  cellAt,
  type Point,
  useBoardPointer,
} from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  clashes,
  complete,
  cycle,
  DOT,
  EMPTY,
  emptyGrid,
  GEM,
  type Grid,
  gemsOf,
  nextHint,
  type Pos,
  regionIds,
  reviewGrid,
  setCell,
} from "./logic.ts";
import { DotShape, GemShape } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "gems.board": "Gems board",
    "gems.cell": "Row {row}, column {col}, region {region}",
    "gems.empty": "empty",
    "gems.dot": "marked no gem",
    "gems.gem": "gem",
    "gems.clash": "breaks a rule",
  },
  vi: {
    "gems.board": "Bàn Ngọc",
    "gems.cell": "Hàng {row}, cột {col}, vùng {region}",
    "gems.empty": "trống",
    "gems.dot": "đánh dấu không có ngọc",
    "gems.gem": "ngọc",
    "gems.clash": "phạm luật",
  },
});

/** A touch held this long cycles the cell back instead. */
const LONG_PRESS_MS = 450;
/** A touch that moves this far (cell units) is no long press. */
const HOLD_SLOP = 0.15;

/** Keys that put a mark down, or clear the cell. */
const MARK_KEYS: Record<string, string> = {
  x: DOT,
  X: DOT,
  ".": DOT,
  g: GEM,
  G: GEM,
  q: GEM,
  Q: GEM,
  "1": GEM,
  "0": EMPTY,
  Backspace: EMPTY,
  Delete: EMPTY,
};

// A counter for keyed one-shot animations (settle, nudge, hint ring).
type Shot = Pos & { n: number };
/**
 * A pointer gesture. `empty`: it started on an empty cell, so a drag puts
 * dots down (`dragging` once it has); `pushed`: its one undo step is saved.
 */
type Press = {
  cell: Cell;
  touch: boolean;
  held: boolean;
  timer: number;
  from: Point | null;
  empty: boolean;
  dragging: boolean;
  pushed: boolean;
};

const IS_MAC =
  typeof navigator !== "undefined" &&
  /Macintosh|Mac OS X/.test(navigator.userAgent);

export default function GemsView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as GemsData;
  const { n } = data;
  const t = useT();
  const review = mode === "review";
  const ids = useMemo(() => regionIds(data), [data]);
  const [grid, setGrid] = useState<Grid>(() =>
    review ? reviewGrid(data, props.submission) : emptyGrid(n),
  );
  const gridRef = useRef<Grid>(grid);
  const history = useRef<Grid[]>([]);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  // The last mark put down (settles in), the gems that just started to break
  // a rule (one soft nudge) and the last hint (a ring pulses once).
  const [placed, setPlaced] = useState<Shot | null>(null);
  const [nudge, setNudge] = useState<{ keys: Set<string>; n: number } | null>(
    null,
  );
  const [hinted, setHinted] = useState<Shot | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: Grid) => {
    gridRef.current = next;
    setGrid(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  /** Puts `v` (`.`, `x` or `G`) in `at`, as one undoable step. */
  const apply = (at: Pos, v: string, hint = false) => {
    const prev = gridRef.current;
    const next = setCell(prev, at.r, at.c, v);
    if (next === prev) return;
    history.current.push(prev);
    show(next);
    const k = ++count.current;
    setPlaced(v === EMPTY ? null : { ...at, n: k });
    setHinted(hint ? { ...at, n: k } : null);
    const before = clashes(data, prev);
    const after = clashes(data, next);
    const fresh = new Set([...after].filter((key) => !before.has(key)));
    setNudge(fresh.size > 0 ? { keys: fresh, n: k } : null);
    // n gems that break no rule are the answer; a clash already shows red,
    // so it waits (no board shake mid-play).
    if (!complete(data, next)) return;
    if (onSubmit({ gems: gemsOf(next) }).ok) markSolved(true);
    else setShake(true);
  };

  /** Cycles cell (x, y) forward (a tap) or back (a long press). */
  const step = (x: number, y: number, dir: 1 | -1) => {
    if (review || solvedRef.current) return;
    apply({ r: y, c: x }, cycle(gridRef.current[y]?.[x] ?? EMPTY, dir));
  };

  /** A drag's dot on empty cell (x, y): all of a drag is one undo step. */
  const dragDot = (x: number, y: number, p: Press) => {
    const prev = gridRef.current;
    if ((prev[y]?.[x] ?? EMPTY) !== EMPTY) return;
    if (!p.pushed) history.current.push(prev);
    p.pushed = true;
    show(setCell(prev, y, x, DOT));
    setPlaced({ r: y, c: x, n: ++count.current });
    setHinted(null);
    setNudge(null);
  };

  const undo = () => {
    if (review) return;
    const prev = history.current.pop();
    if (!prev) return;
    show(prev);
    setPlaced(null);
    setNudge(null);
    setHinted(null);
  };

  // Review shows the solved gems with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) show(reviewGrid(data, props.submission));
  }, [review, data, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    history.current = [];
    show(emptyGrid(n));
    setShake(false);
    markSolved(false);
    setPlaced(null);
    setNudge(null);
    setHinted(null);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press removes a wrong gem or places the most deducible one.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    const h = nextHint(data, gridRef.current);
    if (h) apply(h, h.v, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [grid, review, onCanUndo]);

  const bad = clashes(data, grid);

  const focusCell = (x: number, y: number) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };

  // A mouse or pen cycles forward at once on press. A touch waits: a tap
  // cycles forward on release, a long press cycles back when it fires (and
  // its release does nothing). Right-click (contextmenu) cycles back. A press
  // on an empty cell that drags on puts dots on the empty cells it passes
  // (the press cell too), all one undo step.
  const press = useRef<Press | null>(null);
  const lastKind = useRef("");
  const ctrlDown = useRef(false);
  const stopTimer = () => {
    const p = press.current;
    if (p?.timer) clearTimeout(p.timer);
    if (p) p.timer = 0;
  };
  useEffect(() => stopTimer, []);

  useBoardPointer(rootRef, {
    cols: n,
    rows: n,
    enabled: !review,
    onDown: (c, kind) => {
      stopTimer();
      press.current = null;
      focusCell(c.x, c.y);
      // A Ctrl-click is a right click on a Mac: contextmenu handles it.
      if (ctrlDown.current) return;
      const touch = kind === "touch";
      const p: Press = {
        cell: c,
        touch,
        held: false,
        timer: 0,
        from: null,
        empty:
          !solvedRef.current &&
          (gridRef.current[c.y]?.[c.x] ?? EMPTY) === EMPTY,
        dragging: false,
        pushed: false,
      };
      press.current = p;
      if (!touch) {
        // On an empty cell this is the dot (and the undo step) a drag goes on.
        step(c.x, c.y, 1);
        p.pushed = p.empty;
        return;
      }
      p.timer = window.setTimeout(() => {
        p.timer = 0;
        p.held = true;
        tick("touch");
        step(c.x, c.y, -1);
      }, LONG_PRESS_MS);
    },
    onEnter: (c, kind) => {
      stopTimer();
      const p = press.current;
      if (!p?.empty || p.held || solvedRef.current) return;
      if (!p.dragging) {
        p.dragging = true;
        // A mouse's press already put its dot down; a touch's waited.
        if (p.touch) dragDot(p.cell.x, p.cell.y, p);
      }
      dragDot(c.x, c.y, p);
      tick(kind);
    },
    onTrack: (pt) => {
      const p = press.current;
      if (!p?.timer) return;
      if (!p.from) p.from = pt;
      else if (Math.hypot(pt.x - p.from.x, pt.y - p.from.y) > HOLD_SLOP)
        stopTimer();
    },
    onUp: (tap) => {
      const p = press.current;
      stopTimer();
      press.current = null;
      if (p?.touch && tap && !p.held && !p.dragging)
        step(p.cell.x, p.cell.y, 1);
    },
  });

  // Right-click and Ctrl-click: the shared pointer hook skips them. The
  // latest render's handlers, read fresh by the listeners below.
  const live = useRef({ review, step, focusCell });
  live.current = { review, step, focusCell };
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const down = (e: PointerEvent) => {
      lastKind.current = e.pointerType;
      // Only a Mac turns Ctrl-click into contextmenu; elsewhere it is a click.
      ctrlDown.current = e.pointerType === "mouse" && e.ctrlKey && IS_MAC;
    };
    const menu = (e: MouseEvent) => {
      const l = live.current;
      if (l.review) return;
      e.preventDefault();
      // A touch long press (Android fires contextmenu) has its own timer.
      if (lastKind.current === "touch") return;
      const c = cellAt(
        el.getBoundingClientRect(),
        { x: e.clientX, y: e.clientY },
        n,
        n,
      );
      if (!c) return;
      l.focusCell(c.x, c.y);
      l.step(c.x, c.y, -1);
    };
    // Capture: runs before the pointer hook's own listener on the same node.
    el.addEventListener("pointerdown", down, { capture: true });
    el.addEventListener("contextmenu", menu);
    return () => {
      el.removeEventListener("pointerdown", down, { capture: true });
      el.removeEventListener("contextmenu", menu);
    };
  }, [rootRef, n]);

  const markName = (v: string) =>
    t(v === GEM ? "gems.gem" : v === DOT ? "gems.dot" : "gems.empty");

  const keys = useBoardKeys({
    cols: n,
    rows: n,
    label: (x, y) => {
      const parts = [
        t("gems.cell", {
          row: String(y + 1),
          col: String(x + 1),
          region: data.regions[y]?.[x] ?? "",
        }),
        markName(grid[y]?.[x] ?? EMPTY),
      ];
      if (bad.has(`${y},${x}`)) parts.push(t("gems.clash"));
      return parts.join(", ");
    },
    onActivate: (c) => step(c.x, c.y, 1),
  });

  const cellProps = (x: number, y: number): CellAttrs =>
    ({
      ...keys.cellProps(x, y),
      "data-err": bad.has(`${y},${x}`) ? "" : undefined,
    }) as CellAttrs;

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    const { x, y } = keys.focus;
    // Shift with Space or Enter cycles back.
    if (e.shiftKey && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      step(x, y, -1);
      return;
    }
    const v = Object.hasOwn(MARK_KEYS, e.key) ? MARK_KEYS[e.key] : null;
    if (v != null) {
      e.preventDefault();
      if (!solvedRef.current) apply({ r: y, c: x }, v);
      return;
    }
    keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const v = grid[y]?.[x] ?? EMPTY;
    if (v === EMPTY) return null;
    const key = `${y},${x}`;
    const isGem = v === GEM;
    const isPlaced = placed !== null && placed.r === y && placed.c === x;
    const isNudged = nudge?.keys.has(key) ?? false;
    const cls = solved && isGem ? "gems__mark is-solved" : "gems__mark";
    // Outer: the solve pop (a diagonal wave); middle: a nudge when the gem
    // starts to break a rule; inner: the settle of a mark just put down.
    // Keys restart each one-shot.
    return (
      <g
        class={cls}
        data-err={bad.has(key) ? "" : undefined}
        style={{ "--i": String(x + y) }}
      >
        <g
          key={isNudged ? `n${nudge?.n}` : "n"}
          class={isNudged ? "gems__nudge is-on" : "gems__nudge"}
        >
          <g
            key={isPlaced ? `p${placed?.n}` : "p"}
            class={isPlaced ? "gems__settle is-on" : "gems__settle"}
          >
            {isGem ? <GemShape /> : <DotShape />}
          </g>
        </g>
      </g>
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "gems anim-shake" : "gems"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Board
        w={n}
        h={n}
        label={t("gems.board")}
        rootRef={rootRef}
        regions={ids}
        regionTints
        renderCell={renderCell}
        cellProps={review ? undefined : cellProps}
      >
        {hinted && !review && (
          <rect
            key={hinted.n}
            class="gems__hint"
            x={hinted.c + 0.1}
            y={hinted.r + 0.1}
            width={0.8}
            height={0.8}
            rx={0.16}
          />
        )}
      </Board>
    </div>
  );
}
