import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import type { ViewProps } from "../types/registry";
import {
  cellOf,
  type Grid as Digits,
  EMPTY,
  full,
  type Givens,
  type Hint,
  isGiven,
  type Peers,
  type Pos,
  setCell,
} from "./digits.ts";
import { type CellAttrs, Grid } from "./Grid";
import { useBoardKeys } from "./keys";
import { NumberPad } from "./NumberPad";
import { padKey } from "./pad.ts";
import { useBoardPointer } from "./pointer";
import "./digits.css";

// A square board that takes a digit per cell, with its number pad: select a
// cell, write a digit; undo, reset, hints, clashes and the solve wave. What
// clashes, what is lit with the selected cell and what a hint says comes from
// the type.

addMessages({
  en: {
    "digits.cell": "Row {row}, column {col}",
    "digits.given": "given {n}",
    "digits.empty": "empty",
    "digits.clash": "clashes",
  },
  vi: {
    "digits.cell": "Hàng {row}, cột {col}",
    "digits.given": "số cho sẵn {n}",
    "digits.empty": "trống",
    "digits.clash": "sai luật",
  },
});

/** The first empty cell (row by row), selected when play starts. */
function firstEmpty(grid: Digits): Pos | null {
  const r = grid.findIndex((row) => row.includes(EMPTY));
  return r < 0 ? null : { r, c: (grid[r] as string).indexOf(EMPTY) };
}

// A counter for keyed one-shot animations (settle, nudge, hint ring).
type Mark = Pos & { n: number };

type Props = {
  /** What the shell gave the view. */
  view: ViewProps;
  data: Givens;
  /** The board's name for screen readers. */
  label: string;
  /** The submission's grid when it solves the level; else the givens. */
  review(submission: unknown): Digits;
  /** Keys "r,c" of the filled cells that break a rule. */
  clashes(grid: Digits): Set<string>;
  /** Whether the selected cell lights up the other one. */
  peers: Peers;
  hint(grid: Digits): Hint | null;
  /** More words about cell (x, y) for its screen-reader label. */
  words?(x: number, y: number): string[];
  /** Layers over the grid lines, under the digits. */
  children?(grid: Digits): ComponentChildren;
};

export function DigitBoard({ view, data, label, ...rules }: Props) {
  const { mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } = view;
  const { clashes, peers } = rules;
  const size = data.givens.length;
  const t = useT();
  const review = mode === "review";
  const [grid, setGrid] = useState<Digits>(() =>
    review ? rules.review(view.submission) : data.givens,
  );
  const gridRef = useRef<Digits>(grid);
  const history = useRef<Digits[]>([]);
  const [sel, setSel] = useState<Pos | null>(() =>
    review ? null : firstEmpty(data.givens),
  );
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  // The last digit put down (settles in), the last clash entered (one soft
  // nudge) and the last hint (a ring pulses once).
  const [placed, setPlaced] = useState<Mark | null>(null);
  const [nudge, setNudge] = useState<Mark | null>(null);
  const [hinted, setHinted] = useState<Mark | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: Digits) => {
    gridRef.current = next;
    setGrid(next);
  };

  /** Puts digit `d` (or "." to erase) in `at`, as one undoable step. */
  const apply = (at: Pos, d: string, hint = false) => {
    const prev = gridRef.current;
    const next = setCell(data, prev, at.r, at.c, d);
    if (next === prev) return;
    history.current.push(prev);
    show(next);
    const n = ++count.current;
    setPlaced(d === EMPTY ? null : { ...at, n });
    setHinted(hint ? { ...at, n } : null);
    setNudge(
      d !== EMPTY && clashes(next).has(`${at.r},${at.c}`) ? { ...at, n } : null,
    );
    if (!full(next)) return;
    if (onSubmit({ grid: next }).ok) {
      setSolved(true);
      setSel(null);
    } else setShake(true);
  };

  const enter = (d: string) => {
    if (!review && sel) apply(sel, d);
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
    if (review) show(rules.review(view.submission));
  }, [review, data, view.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    history.current = [];
    show(data.givens);
    setSel(firstEmpty(data.givens));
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

  // Each Hint press fixes a wrong digit or fills the most deducible cell.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review) return;
    const h = rules.hint(gridRef.current);
    if (!h) return;
    setSel({ r: h.r, c: h.c });
    apply(h, h.d, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [grid, review, onCanUndo]);

  const bad = clashes(grid);
  const selDigit = sel ? cellOf(grid, sel.r, sel.c) : EMPTY;

  const select = (x: number, y: number) => {
    if (!sel || sel.r !== y || sel.c !== x) setSel({ r: y, c: x });
  };

  useBoardPointer(rootRef, {
    cols: size,
    rows: size,
    enabled: !review,
    onDown: (c) => {
      select(c.x, c.y);
      // The roving focus follows, so the arrows go on from the tapped cell.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${c.x}"][data-y="${c.y}"]`)
        ?.focus({ preventScroll: true });
    },
  });

  const keys = useBoardKeys({
    cols: size,
    rows: size,
    // The arrows go on from the selected cell, wherever a hint put it.
    at: sel && { x: sel.c, y: sel.r },
    label: (x, y) => {
      const d = cellOf(grid, y, x);
      const parts = [
        t("digits.cell", { row: String(y + 1), col: String(x + 1) }),
      ];
      if (d === EMPTY) parts.push(t("digits.empty"));
      else if (isGiven(data, y, x)) parts.push(t("digits.given", { n: d }));
      else parts.push(d);
      parts.push(...(rules.words?.(x, y) ?? []));
      if (bad.has(`${y},${x}`)) parts.push(t("digits.clash"));
      return parts.join(", ");
    },
    onActivate: (c) => select(c.x, c.y),
  });

  // Highlights sit on each cell's inset hit area: under the digits, never
  // over a grid line. The selected cell, then its digit elsewhere, then the
  // cells that share a rule with it.
  const cellProps = (x: number, y: number): CellAttrs => {
    const p = keys.cellProps(x, y);
    const d = cellOf(grid, y, x);
    let hl: string | undefined;
    if (sel && !solved) {
      if (sel.r === y && sel.c === x) hl = "sel";
      else if (selDigit !== EMPTY && d === selDigit) hl = "same";
      else if (peers(sel, { r: y, c: x })) hl = "peer";
    }
    return {
      ...p,
      "data-hl": hl,
      "data-err": bad.has(`${y},${x}`) ? "" : undefined,
      onFocus: () => {
        p.onFocus();
        select(x, y);
      },
    } as CellAttrs;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = padKey(e.key, size);
    if (k !== null) {
      e.preventDefault();
      enter(k === "erase" ? EMPTY : String(k));
      return;
    }
    // Arrows, Enter and Space move or select only on the board, so a pad
    // key keeps its own Enter and Space.
    if ((e.target as Element | null)?.closest?.(".bf-grid")) keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const d = cellOf(grid, y, x);
    if (d === EMPTY) return null;
    const given = isGiven(data, y, x);
    const cls = given ? "bf-digit is-given" : "bf-digit is-user";
    const at = (m: Mark | null) => m !== null && m.r === y && m.c === x;
    // Outer: the solve pop (a diagonal wave); middle: a clash nudge; inner:
    // the settle of a digit just put down. Keys restart each one-shot.
    return (
      <g
        class={solved ? `${cls} is-solved` : cls}
        data-err={bad.has(`${y},${x}`) ? "" : undefined}
        style={{ "--i": String(x + y) }}
      >
        <g
          key={at(nudge) ? `n${nudge?.n}` : "n"}
          class={at(nudge) ? "bf-digits__nudge is-on" : "bf-digits__nudge"}
        >
          <g
            key={at(placed) ? `p${placed?.n}` : "p"}
            class={at(placed) ? "bf-digits__settle is-on" : "bf-digits__settle"}
          >
            <text
              x={0.5}
              y={0.53}
              text-anchor="middle"
              dominant-baseline="central"
              font-size={0.5}
            >
              {d}
            </text>
          </g>
        </g>
      </g>
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells and pad keys inside
    <div
      class={shake ? "bf-digits anim-shake" : "bf-digits"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Grid
        w={size}
        h={size}
        label={label}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={review ? undefined : cellProps}
      >
        {rules.children?.(grid)}
        {hinted && !review && (
          <rect
            key={hinted.n}
            class="bf-digits__hint"
            x={hinted.c + 0.1}
            y={hinted.r + 0.1}
            width={0.8}
            height={0.8}
            rx={0.16}
          />
        )}
      </Grid>
      {!review && (
        <NumberPad
          n={size}
          onDigit={(d) => enter(String(d))}
          onErase={() => enter(EMPTY)}
        />
      )}
    </div>
  );
}
