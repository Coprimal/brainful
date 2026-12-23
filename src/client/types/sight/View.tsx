import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  check,
  NONE,
  type SightData,
  shapesOf,
} from "../../../core/types/sight-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { useBoardKeys } from "../../board/keys";
import { useBoardPointer } from "../../board/pointer";
import { addMessages, useT } from "../../i18n";
import { Icon } from "../../ui/Icon";
import type { ViewProps } from "../registry";
import {
  type Board,
  cellOf,
  clashes,
  isGiven,
  keyCell,
  MARK,
  nextHint,
  nextInCell,
  type Pos,
  reviewBoard,
  rowsOf,
  setCell,
  startBoard,
  viewsOf,
} from "./logic.ts";
import { EdgeShape, Note, Shape } from "./Shapes.tsx";
import "../../board/digits.css";
import "./view.css";

// The sight board: the shapes seen from the edges stand around the grid, a
// row of keys with the shapes under it. Tap a cell, then a shape; or tap the
// same cell again to go through the shapes and the note for "empty".

addMessages({
  en: {
    "sight.board": "Lines of Sight board",
    "sight.pad": "Shapes",
    "sight.cell": "Row {row}, column {col}",
    "sight.a": "circle",
    "sight.b": "square",
    "sight.c": "triangle",
    "sight.x": "marked empty",
    "sight.none": "not filled",
    "sight.given": "given",
    "sight.clash": "clashes",
    "sight.top": "from the top you see: {shape}",
    "sight.right": "from the right you see: {shape}",
    "sight.bottom": "from the bottom you see: {shape}",
    "sight.left": "from the left you see: {shape}",
    "sight.mark": "Mark as empty",
    "sight.erase": "Erase",
  },
  vi: {
    "sight.board": "Bàn Góc nhìn",
    "sight.pad": "Các hình",
    "sight.cell": "Hàng {row}, cột {col}",
    "sight.a": "hình tròn",
    "sight.b": "hình vuông",
    "sight.c": "hình tam giác",
    "sight.x": "ghi chú là ô trống",
    "sight.none": "chưa điền",
    "sight.given": "cho sẵn",
    "sight.clash": "sai luật",
    "sight.top": "nhìn từ trên thấy: {shape}",
    "sight.right": "nhìn từ phải thấy: {shape}",
    "sight.bottom": "nhìn từ dưới thấy: {shape}",
    "sight.left": "nhìn từ trái thấy: {shape}",
    "sight.mark": "Ghi chú là ô trống",
    "sight.erase": "Xoá",
  },
});

/** Room around the grid for the shapes at the edge, in cell units. */
const PAD = 0.8;

// A counter for keyed one-shot animations (settle, nudge, hint ring).
type Shot = Pos & { n: number };
const isAt = (m: Shot | null, x: number, y: number) =>
  m !== null && m.x === x && m.y === y;

/** The first cell with nothing in it, selected when play starts. */
function firstOpen(board: Board): Pos | null {
  const y = board.findIndex((r) => r.includes(NONE));
  return y < 0 ? null : { x: board[y]?.indexOf(NONE) ?? 0, y };
}

// A press keeps the focus where it is (the board's cell), so the keyboard
// goes on working after a tap on the pad.
const keepFocus = (e: MouseEvent) => e.preventDefault();

export default function SightView(props: ViewProps) {
  const { level, mode, submission, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const data = level.data as SightData;
  const { n } = data;
  const t = useT();
  const review = mode === "review";
  const [board, setBoard] = useState<Board>(() =>
    review ? reviewBoard(data, submission) : startBoard(data),
  );
  const boardRef = useRef(board);
  const history = useRef<Board[]>([]);
  const [sel, setSel] = useState<Pos | null>(() =>
    review ? null : firstOpen(startBoard(data)),
  );
  const [solved, setSolved] = useState(false);
  const [placed, setPlaced] = useState<Shot | null>(null);
  const [nudge, setNudge] = useState<Shot | null>(null);
  const [hinted, setHinted] = useState<Shot | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: Board) => {
    boardRef.current = next;
    setBoard(next);
  };
  const calm = () => {
    setPlaced(null);
    setNudge(null);
    setHinted(null);
  };

  /** Writes `c` in cell `at`, as one undoable step. */
  const apply = (at: Pos, c: string, hint = false) => {
    const prev = boardRef.current;
    const next = setCell(data, prev, at, c);
    if (next === prev) {
      if (isGiven(data, at)) setNudge({ ...at, n: ++count.current });
      return;
    }
    history.current.push(prev);
    show(next);
    const shot = { ...at, n: ++count.current };
    setPlaced(c === NONE ? null : shot);
    setHinted(hint ? shot : null);
    setNudge(
      c !== NONE && clashes(data, next).has(`${at.x},${at.y}`) ? shot : null,
    );
    const rows = rowsOf(next);
    if (check(data, rows).ok && onSubmit({ rows }).ok) {
      setSolved(true);
      setSel(null);
    }
  };

  const enter = (c: string) => {
    if (!review && sel) apply(sel, c);
  };

  useEffect(() => {
    if (review) show(reviewBoard(data, submission));
  }, [review, data, submission]);

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    history.current = [];
    show(startBoard(data));
    setSel(firstOpen(startBoard(data)));
    setSolved(false);
    calm();
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    const prev = review ? undefined : history.current.pop();
    if (!prev) return;
    show(prev);
    calm();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    const h = review ? null : nextHint(data, boardRef.current);
    if (!h) return;
    setSel({ x: h.x, y: h.y });
    apply(h, h.c, true);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && history.current.length > 0);
  }, [board, review, onCanUndo]);

  const bad = clashes(data, board);
  const views = viewsOf(data, board);

  const select = (x: number, y: number) => {
    if (sel?.x !== x || sel.y !== y) setSel({ x, y });
  };
  /** Selects a cell; one that is selected already goes on to its next shape. */
  const tap = (at: Pos) => {
    if (sel?.x === at.x && sel.y === at.y)
      apply(at, nextInCell(data, cellOf(boardRef.current, at)));
    else select(at.x, at.y);
  };

  useBoardPointer(rootRef, {
    cols: n,
    rows: n,
    pad: PAD,
    enabled: !review,
    onDown: (c, _n, at) => {
      // The shapes at the edge are not cells.
      if (Math.min(at.x, at.y) < 0 || Math.max(at.x, at.y) > n) return;
      tap(c);
      // The roving focus follows, so the arrows go on from the tapped cell.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${c.x}"][data-y="${c.y}"]`)
        ?.focus({ preventScroll: true });
    },
  });

  const keys = useBoardKeys({
    cols: n,
    rows: n,
    // The arrows go on from the selected cell, wherever a hint put it.
    at: sel,
    label: (x, y) => {
      const c = cellOf(board, { x, y });
      const parts = [
        t("sight.cell", { row: String(y + 1), col: String(x + 1) }),
        t(c === NONE ? "sight.none" : `sight.${c}`),
      ];
      if (isGiven(data, { x, y })) parts.push(t("sight.given"));
      if (bad.has(`${x},${y}`)) parts.push(t("sight.clash"));
      // The first and last cell of a line say what is seen from there.
      for (const { side, at, shape } of views) {
        const across = side === "left" || side === "right";
        const end = side === "left" || side === "top" ? 0 : n - 1;
        if ((across ? y : x) === at && (across ? x : y) === end)
          parts.push(t(`sight.${side}`, { shape: t(`sight.${shape}`) }));
      }
      return parts.join(", ");
    },
    onActivate: (c) => tap(c),
  });

  const cellProps = (x: number, y: number): CellAttrs => {
    const p = keys.cellProps(x, y);
    let hl: string | undefined;
    if (sel && !solved) {
      if (sel.x === x && sel.y === y) hl = "sel";
      else if (sel.x === x || sel.y === y) hl = "peer";
    }
    return {
      ...p,
      "data-hl": hl,
      "data-err": bad.has(`${x},${y}`) ? "" : undefined,
      onFocus: () => {
        p.onFocus();
        select(x, y);
      },
    } as CellAttrs;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    const c = keyCell(data, e.key);
    if (c !== null) {
      e.preventDefault();
      enter(c);
      return;
    }
    // Arrows, Enter and Space move or tap only on the board, so a pad key
    // keeps its own Enter and Space.
    if ((e.target as Element | null)?.closest?.(".bf-grid")) keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const c = cellOf(board, { x, y });
    if (c === NONE) return null;
    const on = isAt(placed, x, y);
    const off = isAt(nudge, x, y);
    // Outer: the solve pop; middle: a clash nudge; inner: the settle of what
    // was just put down. Keys restart each one-shot.
    return (
      <g
        class={solved ? "bf-digit is-solved" : "bf-digit"}
        style={{ "--i": String(x + y) }}
      >
        <g
          key={off ? `n${nudge?.n}` : "n"}
          class={off ? "bf-digits__nudge is-on" : "bf-digits__nudge"}
        >
          <g
            key={on ? `p${placed?.n}` : "p"}
            class={on ? "bf-digits__settle is-on" : "bf-digits__settle"}
          >
            {c === MARK ? <Note /> : <Shape s={c} />}
          </g>
        </g>
      </g>
    );
  };

  const pad = [...shapesOf(data), MARK];

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells and pad keys inside
    <div
      class="bf-digits sight"
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
    >
      <Grid
        w={n}
        h={n}
        pad={PAD}
        label={t("sight.board")}
        rootRef={rootRef}
        renderCell={renderCell}
        cellProps={review ? undefined : cellProps}
        over={views.map((v) => (
          <EdgeShape
            key={`${v.side}${v.at}`}
            side={v.side}
            at={v.at}
            n={n}
            s={v.shape}
            state={review || solved ? "open" : v.state}
          />
        ))}
      >
        {hinted && !review && (
          <rect
            key={hinted.n}
            class="bf-digits__hint"
            x={hinted.x + 0.1}
            y={hinted.y + 0.1}
            width={0.8}
            height={0.8}
            rx={0.16}
          />
        )}
      </Grid>
      {!review && (
        <fieldset
          class="bf-pad"
          aria-label={t("sight.pad")}
          style={{ "--keys": String(pad.length + 1) }}
        >
          {pad.map((c) => (
            <button
              key={c}
              type="button"
              class="bf-pad__key"
              aria-label={t(c === MARK ? "sight.mark" : `sight.${c}`)}
              data-tip={c === MARK ? t("sight.mark") : undefined}
              onMouseDown={keepFocus}
              onClick={() => enter(c)}
            >
              <svg class="sight-key" viewBox="0 0 1 1" aria-hidden="true">
                {c === MARK ? <Note /> : <Shape s={c} />}
              </svg>
            </button>
          ))}
          <button
            type="button"
            class="bf-pad__key bf-pad__key--erase"
            aria-label={t("sight.erase")}
            onMouseDown={keepFocus}
            onClick={() => enter(NONE)}
          >
            <Icon name="erase" size={18} />
          </button>
        </fieldset>
      )}
    </div>
  );
}
