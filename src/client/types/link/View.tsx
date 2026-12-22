import type { RefObject } from "preact";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import {
  type Cell,
  type LinkData,
  pairAt,
} from "../../../core/types/link-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
import { tick } from "../../board/haptic";
import { useBoardKeys } from "../../board/keys";
import { PathLayer, type TailHandle } from "../../board/PathLayer";
import { tailPoint } from "../../board/pathStyle.ts";
import { type Point, useBoardPointer } from "../../board/pointer";
import { DELTA, type Dir } from "../../board/steps";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  allJoined,
  canStep,
  cellsLeft,
  extend,
  grab,
  type Held,
  joined,
  type Lines,
  nextHint,
  noLines,
  pathsOf,
  place,
  release,
  reviewLines,
  sameLines,
} from "./logic.ts";
import { PairDot, PairInk } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "link.board": "Color Pairs board",
    "link.cell": "Row {row}, column {col}",
    "link.dot": "dot of pair {n}",
    "link.line": "line of pair {n}",
    "link.empty": "empty",
    "link.left": "{n} cells left",
    "link.leftOne": "1 cell left",
    "link.done": "Every cell is used",
    "link.warn": "Every cell must be used: {n} left",
  },
  vi: {
    "link.board": "Bàn Nối màu",
    "link.cell": "Hàng {row}, cột {col}",
    "link.dot": "chấm của cặp {n}",
    "link.line": "đường của cặp {n}",
    "link.empty": "trống",
    "link.left": "Còn {n} ô trống",
    "link.leftOne": "Còn 1 ô trống",
    "link.done": "Mọi ô đều có đường đi qua",
    "link.warn": "Phải đi qua mọi ô: còn {n} ô trống",
  },
});

const DIRS: Record<string, Dir> = {
  ArrowLeft: "L",
  ArrowRight: "R",
  ArrowUp: "U",
  ArrowDown: "D",
};

export default function LinkView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as LinkData;
  const t = useT();
  const review = mode === "review";
  const [lines, setLines] = useState<Lines>(() =>
    review ? reviewLines(data, props.submission) : noLines(data),
  );
  const linesRef = useRef<Lines>(lines);
  // The line taken up, and the lines before that: what it runs over comes
  // back when it is taken back in the same move.
  const held = useRef<Held | null>(null);
  const base = useRef<Lines>(lines);
  const [heldPair, setHeldPair] = useState(-1);
  // The lines before each move, for Undo.
  const past = useRef<Lines[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  const [shake, setShake] = useState(false);
  // The pair of the last hint, pulsed once (keyed by the hint count).
  const [hinted, setHinted] = useState<{ i: number; n: number } | null>(null);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  // The live tail: the finger while drawing, and each line's handle.
  const finger = useRef<Point | null>(null);
  const tails = useMemo(
    () =>
      data.pairs.map((): RefObject<TailHandle | null> => ({ current: null })),
    [data],
  );
  // The pair whose last step a drag drew (its tail showed it already), or -1.
  const dragged = useRef(-1);

  const show = (next: Lines) => {
    linesRef.current = next;
    setLines(next);
  };
  const remember = (before: Lines) => {
    past.current = [...past.current, before];
    setCanUndo(true);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  const paintTail = () => {
    const p = finger.current;
    const h = held.current;
    if (!p || !h) return;
    const end = h.line[h.line.length - 1] as Cell;
    tails[h.i]?.current?.move(
      tailPoint(end, p, (c) => canStep(data, h, c), h.line[h.line.length - 2]),
    );
  };
  // After each step, redraw the tail from the new end before paint.
  useLayoutEffect(paintTail, [lines]);

  /** Lets go of the line, keeping what it drew. */
  const drop = () => {
    const h = held.current;
    if (!h) return;
    held.current = null;
    finger.current = null;
    // The winning step is still to be drawn, as the drag left it.
    if (!solvedRef.current) dragged.current = -1;
    tails[h.i]?.current?.release();
    setHeldPair(-1);
    const next = solvedRef.current
      ? linesRef.current
      : release(base.current, h);
    if (sameLines(base.current, next)) {
      show(base.current);
      return;
    }
    remember(base.current);
    show(next);
  };

  /** Hands the board in once every pair is joined and no cell is left. */
  const submitIfDone = () => {
    const now = linesRef.current;
    if (!allJoined(data, now) || cellsLeft(data, now) > 0) return;
    if (onSubmit({ paths: pathsOf(data, now) }).ok) {
      markSolved(true);
      drop();
    } else setShake(true);
  };

  /** Takes up the line at cell c; false when there is none. */
  const take = (c: Cell): boolean => {
    const h = grab(data, linesRef.current, c);
    if (review || solvedRef.current || !h) return false;
    setHinted(null);
    dragged.current = -1;
    base.current = linesRef.current;
    held.current = h;
    setHeldPair(h.i);
    show(place(base.current, h));
    return true;
  };

  /** Leads the line taken up to cell c. */
  const lead = (c: Cell, drag = false): boolean => {
    const h = held.current;
    if (!h) return false;
    const next = extend(data, h, c);
    if (next === h) return false;
    held.current = next;
    dragged.current =
      drag && Math.abs(next.line.length - h.line.length) === 1 ? h.i : -1;
    show(place(base.current, next));
    submitIfDone();
    return next.line.length > h.line.length;
  };

  const undo = () => {
    drop();
    const before = past.current.at(-1);
    if (review || solvedRef.current || !before) return;
    past.current = past.current.slice(0, -1);
    setCanUndo(past.current.length > 0);
    setHinted(null);
    show(before);
  };

  // Review shows the solved board with no input; leaving it for play never happens.
  useEffect(() => {
    if (!review) return;
    drop();
    show(reviewLines(data, props.submission));
  }, [review, data, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    drop();
    dragged.current = -1;
    past.current = [];
    setCanUndo(false);
    markSolved(false);
    setShake(false);
    setHinted(null);
    show(noLines(data));
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press cuts back a wrong line, or draws the shortest one missing.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    drop();
    const hint = nextHint(data, linesRef.current);
    if (!hint) return;
    remember(linesRef.current);
    setHinted({ i: hint.i, n: hintKey });
    show(hint.lines);
    submitIfDone();
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && canUndo);
  }, [canUndo, review, solved, onCanUndo]);

  useBoardPointer(rootRef, {
    cols: data.w,
    rows: data.h,
    enabled: !review,
    onDown: (c) => {
      drop();
      take([c.x, c.y]);
    },
    onEnter: (c, pointerType, p) => {
      if (!held.current) return;
      finger.current = p;
      if (lead([c.x, c.y], true)) tick(pointerType);
    },
    onTrack: (p) => {
      if (!held.current) return;
      finger.current = p;
      paintTail();
    },
    onUp: drop,
  });

  const lineAt = (x: number, y: number) =>
    lines.findIndex((line) => line.some((c) => c[0] === x && c[1] === y));

  const keys = useBoardKeys({
    cols: data.w,
    rows: data.h,
    label: (x, y) => {
      const at = t("link.cell", { row: String(y + 1), col: String(x + 1) });
      const dot = pairAt(data, [x, y]);
      const line = lineAt(x, y);
      if (dot >= 0) return `${at}, ${t("link.dot", { n: String(dot + 1) })}`;
      if (line >= 0) return `${at}, ${t("link.line", { n: String(line + 1) })}`;
      return `${at}, ${t("link.empty")}`;
    },
    onActivate: (c) => {
      if (held.current) drop();
      else take([c.x, c.y]);
    },
    onCancel: drop,
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const h = held.current;
    const dir = Object.hasOwn(DIRS, e.key) ? DIRS[e.key] : undefined;
    if (!h || !dir || e.altKey || e.ctrlKey || e.metaKey) {
      keys.onKeyDown(e);
      return;
    }
    // With a line taken up, the arrows draw, and the focus goes with its end.
    e.preventDefault();
    const [x, y] = h.line[h.line.length - 1] as Cell;
    lead([x + DELTA[dir][0], y + DELTA[dir][1]]);
    const now = held.current ?? h;
    const [fx, fy] = now.line[now.line.length - 1] as Cell;
    (e.currentTarget as Element)
      .querySelector<SVGElement>(`[data-x="${fx}"][data-y="${fy}"]`)
      ?.focus();
    // Joined: the arrows move on to the next pair.
    if (held.current && !now.fresh && joined(data, now.i, now.line)) drop();
  };

  const left = cellsLeft(data, lines);
  const warn = heldPair < 0 && left > 0 && allJoined(data, lines);
  let text = t("link.left", { n: String(left) });
  if (warn) text = t("link.warn", { n: String(left) });
  if (left === 1) text = t("link.leftOne");
  if (left === 0) text = t("link.done");

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "link anim-shake" : "link"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <p
        class="link__left"
        data-warn={warn ? "" : undefined}
        aria-live="polite"
      >
        {text}
      </p>
      <Grid
        w={data.w}
        h={data.h}
        label={t("link.board")}
        rootRef={rootRef}
        renderCell={(x, y) => {
          const i = pairAt(data, [x, y]);
          if (i < 0) return null;
          const cls = i === heldPair ? "is-held" : "";
          return (
            <g style={{ "--i": String(i) }}>
              <PairDot i={i} class={solved ? "is-solved" : cls} />
            </g>
          );
        }}
        cellProps={
          review
            ? undefined
            : (keys.cellProps as (x: number, y: number) => CellAttrs)
        }
      >
        {lines.map((line, i) => (
          <PairInk key={i} i={i} held={i === heldPair}>
            <PathLayer
              cells={line}
              animate={!review}
              active={i === heldPair}
              sheen={solved}
              instant={i === dragged.current}
              tailRef={review ? undefined : tails[i]}
            />
          </PairInk>
        ))}
        {warn &&
          Array.from({ length: data.w * data.h }, (_, k) => {
            const [x, y] = [k % data.w, Math.floor(k / data.w)];
            return (
              lineAt(x, y) < 0 && (
                <rect
                  key={k}
                  class="link__empty"
                  x={x + 0.08}
                  y={y + 0.08}
                  width={0.84}
                  height={0.84}
                  rx={0.14}
                />
              )
            );
          })}
        {hinted &&
          !review &&
          [data.pairs[hinted.i]?.a, data.pairs[hinted.i]?.b].map(
            (dot) =>
              dot && (
                <circle
                  key={`${hinted.n},${dot.x},${dot.y}`}
                  class="link__hint"
                  data-pair={hinted.i + 1}
                  cx={dot.x + 0.5}
                  cy={dot.y + 0.5}
                  r={0.44}
                />
              ),
          )}
      </Grid>
    </div>
  );
}
