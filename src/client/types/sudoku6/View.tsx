import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  BOX_H,
  BOX_W,
  boxOf,
  EMPTY,
  SIZE,
  type Sudoku6Data,
} from "../../../core/types/sudoku6-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { useBoardKeys } from "../../board/keys";
import { NumberPad } from "../../board/NumberPad";
import { padKey } from "../../board/pad.ts";
import { useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  clashes,
  full,
  type Grid,
  isGiven,
  nextHint,
  type Pos,
  reviewGrid,
  setCell,
} from "./logic.ts";
import "./view.css";

addMessages({
  en: {
    "sudoku6.board": "Sudoku board",
    "sudoku6.cell": "Row {row}, column {col}",
    "sudoku6.given": "given {n}",
    "sudoku6.digit": "{n}",
    "sudoku6.empty": "empty",
    "sudoku6.clash": "clashes",
  },
  vi: {
    "sudoku6.board": "Bàn Sudoku",
    "sudoku6.cell": "Hàng {row}, cột {col}",
    "sudoku6.given": "số cho sẵn {n}",
    "sudoku6.digit": "{n}",
    "sudoku6.empty": "trống",
    "sudoku6.clash": "bị trùng",
  },
});

/** The first empty cell (row by row), selected when play starts. */
function firstEmpty(grid: Grid): Pos | null {
  const r = grid.findIndex((row) => row.includes(EMPTY));
  return r < 0 ? null : { r, c: (grid[r] as string).indexOf(EMPTY) };
}

// A counter for keyed one-shot animations (settle, nudge, hint ring).
type Mark = Pos & { n: number };

export default function Sudoku6View(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as Sudoku6Data;
  const t = useT();
  const review = mode === "review";
  const [grid, setGrid] = useState<Grid>(() =>
    review ? reviewGrid(data, props.submission) : data.givens,
  );
  const gridRef = useRef<Grid>(grid);
  const history = useRef<Grid[]>([]);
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

  const show = (next: Grid) => {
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
    const h = nextHint(data, gridRef.current);
    if (!h) return;
    setSel({ r: h.r, c: h.c });
    apply(h, h.d, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [grid, review, onCanUndo]);

  const bad = clashes(grid);
  const selDigit = sel ? (grid[sel.r]?.[sel.c] ?? EMPTY) : EMPTY;

  const select = (x: number, y: number) => {
    if (!sel || sel.r !== y || sel.c !== x) setSel({ r: y, c: x });
  };

  useBoardPointer(rootRef, {
    cols: SIZE,
    rows: SIZE,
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
    cols: SIZE,
    rows: SIZE,
    label: (x, y) => {
      const d = grid[y]?.[x] ?? EMPTY;
      const parts = [
        t("sudoku6.cell", { row: String(y + 1), col: String(x + 1) }),
      ];
      if (d === EMPTY) parts.push(t("sudoku6.empty"));
      else if (isGiven(data, y, x)) parts.push(t("sudoku6.given", { n: d }));
      else parts.push(t("sudoku6.digit", { n: d }));
      if (bad.has(`${y},${x}`)) parts.push(t("sudoku6.clash"));
      return parts.join(", ");
    },
    onActivate: (c) => select(c.x, c.y),
  });

  // Highlights sit on each cell's inset hit area: under the digits, never
  // over a grid line. The selected cell, then its digit elsewhere, then its
  // row, column and box.
  const cellProps = (x: number, y: number): CellAttrs => {
    const p = keys.cellProps(x, y);
    const d = grid[y]?.[x] ?? EMPTY;
    let hl: string | undefined;
    if (sel && !solved) {
      if (sel.r === y && sel.c === x) hl = "sel";
      else if (selDigit !== EMPTY && d === selDigit) hl = "same";
      else if (
        sel.r === y ||
        sel.c === x ||
        boxOf(sel.r, sel.c) === boxOf(y, x)
      )
        hl = "peer";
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
    const k = padKey(e.key, SIZE);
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
    const d = grid[y]?.[x] ?? EMPTY;
    if (d === EMPTY) return null;
    const given = isGiven(data, y, x);
    const cls = given ? "sudoku__digit is-given" : "sudoku__digit is-user";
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
          class={at(nudge) ? "sudoku__nudge is-on" : "sudoku__nudge"}
        >
          <g
            key={at(placed) ? `p${placed?.n}` : "p"}
            class={at(placed) ? "sudoku__settle is-on" : "sudoku__settle"}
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

  const boxLines = [];
  for (let x = BOX_W; x < SIZE; x += BOX_W)
    boxLines.push(<line key={`bx${x}`} x1={x} y1={0} x2={x} y2={SIZE} />);
  for (let y = BOX_H; y < SIZE; y += BOX_H)
    boxLines.push(<line key={`by${y}`} x1={0} y1={y} x2={SIZE} y2={y} />);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells and pad keys inside
    <div
      class={shake ? "sudoku anim-shake" : "sudoku"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <Board
        w={SIZE}
        h={SIZE}
        label={t("sudoku6.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={review ? undefined : cellProps}
      >
        <g class="bf-regions-border">{boxLines}</g>
        {hinted && !review && (
          <rect
            key={hinted.n}
            class="sudoku__hint"
            x={hinted.c + 0.1}
            y={hinted.r + 0.1}
            width={0.8}
            height={0.8}
            rx={0.16}
          />
        )}
      </Board>
      {!review && (
        <NumberPad
          n={SIZE}
          onDigit={(d) => enter(String(d))}
          onErase={() => enter(EMPTY)}
        />
      )}
    </div>
  );
}
