import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  type BalanceData,
  EMPTY,
  markOther,
} from "../../../core/types/balance-sim.ts";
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
  brokenMarks,
  clashes,
  cycle,
  full,
  type Grid,
  isGiven,
  nextHint,
  type Pos,
  reviewGrid,
  setCell,
} from "./logic.ts";
import { MarkGlyph, Shape } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "balance.board": "Balance board",
    "balance.cell": "Row {row}, column {col}",
    "balance.circle": "circle",
    "balance.square": "square",
    "balance.given": "given {s}",
    "balance.empty": "empty",
    "balance.clash": "breaks a rule",
    "balance.same": "same as the cell {dir}",
    "balance.diff": "different from the cell {dir}",
    "balance.left": "to the left",
    "balance.right": "to the right",
    "balance.up": "above",
    "balance.down": "below",
  },
  vi: {
    "balance.board": "Bàn Cân bằng",
    "balance.cell": "Hàng {row}, cột {col}",
    "balance.circle": "hình tròn",
    "balance.square": "hình vuông",
    "balance.given": "cho sẵn {s}",
    "balance.empty": "trống",
    "balance.clash": "phạm luật",
    "balance.same": "giống ô {dir}",
    "balance.diff": "khác ô {dir}",
    "balance.left": "bên trái",
    "balance.right": "bên phải",
    "balance.up": "phía trên",
    "balance.down": "phía dưới",
  },
});

/** A touch held this long cycles the cell back instead. */
const LONG_PRESS_MS = 450;
/** A touch that moves this far (cell units) is no long press. */
const HOLD_SLOP = 0.15;

/** Keys that put a symbol down, or clear the cell (`.`). */
const SYMBOL_KEYS: Record<string, string> = {
  "1": "0",
  o: "0",
  O: "0",
  "2": "1",
  s: "1",
  S: "1",
  "0": EMPTY,
  Backspace: EMPTY,
  Delete: EMPTY,
};

// A counter for keyed one-shot animations (settle, nudge, hint ring).
type Shot = Pos & { n: number };
type Press = { cell: Cell; held: boolean; timer: number; from: Point | null };

const IS_MAC =
  typeof navigator !== "undefined" &&
  /Macintosh|Mac OS X/.test(navigator.userAgent);

export default function BalanceView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as BalanceData;
  const { n } = data;
  const marks = data.marks ?? [];
  const t = useT();
  const review = mode === "review";
  const [grid, setGrid] = useState<Grid>(() =>
    review ? reviewGrid(data, props.submission) : data.givens,
  );
  const gridRef = useRef<Grid>(grid);
  const history = useRef<Grid[]>([]);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  // The last symbol put down (settles in), the cells that just started to
  // break a rule (one soft nudge) and the last hint (a ring pulses once).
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

  /** Puts `v` (`0`, `1` or "." to clear) in `at`, as one undoable step. */
  const apply = (at: Pos, v: string, hint = false) => {
    const prev = gridRef.current;
    const next = setCell(data, prev, at.r, at.c, v);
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
    // A full grid that breaks no rule is the answer; one that breaks a rule
    // already shows red cells, so it waits (no board shake mid-cycle).
    if (!full(next) || after.size > 0) return;
    if (onSubmit({ grid: next }).ok) setSolved(true);
    else setShake(true);
  };

  /** Cycles cell (x, y) forward (a tap) or back (a long press). */
  const step = (x: number, y: number, dir: 1 | -1) => {
    if (review || solved || isGiven(data, y, x)) return;
    apply({ r: y, c: x }, cycle(gridRef.current[y]?.[x] ?? EMPTY, dir));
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

  // Review shows the solved grid with no input; leaving it for play never happens.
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
    show(data.givens);
    setShake(false);
    setSolved(false);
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

  // Each Hint press fixes a wrong symbol or fills the most deducible cell.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solved) return;
    const h = nextHint(data, gridRef.current);
    if (h) apply(h, h.v, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [grid, review, onCanUndo]);

  const bad = clashes(data, grid);
  const broken = brokenMarks(data, grid);

  const focusCell = (x: number, y: number) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };

  // A mouse or pen cycles forward at once on press. A touch waits: a tap
  // cycles forward on release, a long press cycles back when it fires (and
  // its release does nothing). Right-click (contextmenu) cycles back.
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
      if (kind !== "touch") {
        step(c.x, c.y, 1);
        return;
      }
      const p: Press = { cell: c, held: false, timer: 0, from: null };
      p.timer = window.setTimeout(() => {
        p.timer = 0;
        p.held = true;
        tick("touch");
        step(c.x, c.y, -1);
      }, LONG_PRESS_MS);
      press.current = p;
    },
    onEnter: () => stopTimer(),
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
      if (p && tap && !p.held) step(p.cell.x, p.cell.y, 1);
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

  const symName = (v: string) =>
    t(v === "0" ? "balance.circle" : "balance.square");

  /** The marks on cell (x, y), as words for its label. */
  const markWords = (x: number, y: number) =>
    marks.flatMap((m) => {
      const [ox, oy] = markOther(m);
      let dir: string | null = null;
      if (m.x === x && m.y === y) dir = m.side === "r" ? "right" : "down";
      else if (ox === x && oy === y) dir = m.side === "r" ? "left" : "up";
      if (!dir) return [];
      const where = t(`balance.${dir}`);
      return [
        t(m.kind === "=" ? "balance.same" : "balance.diff", { dir: where }),
      ];
    });

  const keys = useBoardKeys({
    cols: n,
    rows: n,
    label: (x, y) => {
      const v = grid[y]?.[x] ?? EMPTY;
      const parts = [
        t("balance.cell", { row: String(y + 1), col: String(x + 1) }),
      ];
      if (v === EMPTY) parts.push(t("balance.empty"));
      else if (isGiven(data, y, x))
        parts.push(t("balance.given", { s: symName(v) }));
      else parts.push(symName(v));
      parts.push(...markWords(x, y));
      if (bad.has(`${y},${x}`)) parts.push(t("balance.clash"));
      return parts.join(", ");
    },
    onActivate: (c) => step(c.x, c.y, 1),
  });

  const cellProps = (x: number, y: number): CellAttrs =>
    ({
      ...keys.cellProps(x, y),
      "data-given": isGiven(data, y, x) ? "" : undefined,
      "data-err": bad.has(`${y},${x}`) ? "" : undefined,
    }) as CellAttrs;

  // Review keeps the given tint only (no focus, no roles).
  const givenProps = (x: number, y: number): CellAttrs => ({
    "data-given": isGiven(data, y, x) ? "" : undefined,
  });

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
    const v = Object.hasOwn(SYMBOL_KEYS, e.key) ? SYMBOL_KEYS[e.key] : null;
    if (v != null) {
      e.preventDefault();
      if (!solved) apply({ r: y, c: x }, v);
      return;
    }
    keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const v = grid[y]?.[x] ?? EMPTY;
    if (v === EMPTY) return null;
    const given = isGiven(data, y, x);
    const cls = given ? "balance__sym is-given" : "balance__sym is-user";
    const key = `${y},${x}`;
    const isPlaced = placed !== null && placed.r === y && placed.c === x;
    const isNudged = nudge?.keys.has(key) ?? false;
    // Outer: the solve pop (a diagonal wave); middle: a nudge when the cell
    // starts to break a rule; inner: the settle of a symbol just put down.
    // Keys restart each one-shot.
    return (
      <g
        class={solved ? `${cls} is-solved` : cls}
        data-err={bad.has(key) ? "" : undefined}
        style={{ "--i": String(x + y) }}
      >
        <g
          key={isNudged ? `n${nudge?.n}` : "n"}
          class={isNudged ? "balance__nudge is-on" : "balance__nudge"}
        >
          <g
            key={isPlaced ? `p${placed?.n}` : "p"}
            class={isPlaced ? "balance__settle is-on" : "balance__settle"}
          >
            <Shape v={v} />
          </g>
        </g>
      </g>
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "balance anim-shake" : "balance"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Board
        w={n}
        h={n}
        label={t("balance.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={review ? givenProps : cellProps}
      >
        <g class="balance__marks">
          {marks.map((m, i) => (
            <MarkGlyph
              key={`${m.x},${m.y},${m.side}`}
              m={m}
              err={broken.has(i)}
            />
          ))}
        </g>
        {hinted && !review && (
          <rect
            key={hinted.n}
            class="balance__hint"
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
