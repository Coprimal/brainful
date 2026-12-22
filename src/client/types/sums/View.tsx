import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { inRect, type Rect, rectOf, sameRect } from "../../../core/rect.ts";
import { findsOf, type SumsData, sumOf } from "../../../core/types/sums-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { LiveRect, useRectDraw } from "../../board/rects";
import { addMessages, useT } from "../../i18n";
import type { ViewProps } from "../registry";
import {
  addFind,
  type Finds,
  nextHint,
  reviewFinds,
  stepsIn,
} from "./logic.ts";
import { Digit, Goal, Outline, SumBadge } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "sums.board": "Sum Hunt board",
    "sums.cell": "Row {row}, column {col}, digit {n}",
    "sums.in": "in {n} found",
    "sums.anchor": "first corner",
    "sums.target": "Target",
    "sums.left": "{n} left to find",
    "sums.leftOne": "1 left to find",
    "sums.all": "All found",
    "sums.sum": "Sum: {n}",
  },
  vi: {
    "sums.board": "Bàn Săn tổng",
    "sums.cell": "Hàng {row}, cột {col}, số {n}",
    "sums.in": "nằm trong {n} hình đã tìm được",
    "sums.anchor": "góc thứ nhất",
    "sums.target": "Tổng cần tìm",
    "sums.left": "Còn {n} hình",
    "sums.leftOne": "Còn 1 hình",
    "sums.all": "Đã tìm đủ",
    "sums.sum": "Tổng: {n}",
  },
});

/** Room around the grid for a badge on its edge, in cell units. */
const PAD = 0.3;
/** How long a wrong rectangle stays with its sum. */
const WRONG_MS = 1400;

// A counter for keyed one-shot animations.
type Shot = { r: Rect; n: number };

export default function SumsView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const data = level.data as SumsData;
  const [w, h] = [data.rows[0]?.length ?? 0, data.rows.length];
  const t = useT();
  const review = mode === "review";
  const [finds, setFinds] = useState<Finds>(() =>
    review ? reviewFinds(data, props.submission) : [],
  );
  const findsRef = useRef<Finds>(finds);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  // A wrong rectangle, shown with its sum for a moment, and a find that
  // pulses once: just found, or drawn again.
  const [wrong, setWrong] = useState<Shot | null>(null);
  const [pulse, setPulse] = useState<Shot | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const total = useMemo(() => findsOf(data).length, [data]);

  const show = (next: Finds) => {
    findsRef.current = next;
    setFinds(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  /** Rectangle r is drawn: a find stays, any other shows its sum and goes. */
  const draw = (r: Rect) => {
    if (review || solvedRef.current) return;
    const shot = { r, n: ++count.current };
    if (sumOf(data, r) !== data.target) {
      setWrong(shot);
      return;
    }
    setPulse(shot);
    const next = addFind(findsRef.current, r);
    if (next === findsRef.current) return;
    show(next);
    if (next.length < total) return;
    // In the order found, so the review keeps each outline's hue and place.
    if (onSubmit({ rects: [...next] }).ok) markSolved(true);
    else setShake(true);
  };

  const { live, drop, cellProps, onKeyDown } = useRectDraw(rootRef, {
    cols: w,
    rows: h,
    pad: PAD,
    enabled: !review,
    open: () => !solvedRef.current,
    onStart: () => setWrong(null),
    onRect: draw,
    onTap: (c) => draw(rectOf(c, c)),
    label: (x, y, first) => {
      const parts = [
        t("sums.cell", {
          row: String(y + 1),
          col: String(x + 1),
          n: data.rows[y]?.[x] ?? "",
        }),
      ];
      const n = finds.filter((r) => inRect(r, x, y)).length;
      if (n > 0) parts.push(t("sums.in", { n: String(n) }));
      if (first) parts.push(t("sums.anchor"));
      return parts.join(", ");
    },
    // Backspace takes the last find back, like the Undo button.
    onUndo: () => undo(),
  });

  /** Forgets what is being drawn and what shows for a moment. */
  const clear = () => {
    drop();
    setWrong(null);
    setPulse(null);
  };

  const undo = () => {
    if (review || solvedRef.current || findsRef.current.length === 0) return;
    clear();
    show(findsRef.current.slice(0, -1));
  };

  useEffect(() => {
    if (!wrong) return;
    const id = setTimeout(() => setWrong(null), WRONG_MS);
    return () => clearTimeout(id);
  }, [wrong]);

  // Review shows the solved board with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) show(reviewFinds(data, props.submission));
  }, [review, data, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show([]);
    setShake(false);
    markSolved(false);
    clear();
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press finds the smallest rectangle left.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    clear();
    const r = nextHint(data, findsRef.current);
    if (r) draw(r);
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && finds.length > 0);
  }, [finds, review, solved, onCanUndo]);

  const steps = stepsIn(finds);
  const left = total - finds.length;
  const liveRect = live && rectOf(live.a, live.b);

  let progress = t("sums.left", { n: String(left) });
  if (left === 1) progress = t("sums.leftOne");
  if (left === 0) progress = t("sums.all");

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "sums anim-shake" : "sums"}
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div class="sums__top">
        <Goal
          label={t("sums.target")}
          target={data.target}
          total={total}
          dot={(i) => ({ "data-on": i < finds.length ? "" : undefined })}
        />
        <p class="sums__left" aria-live="polite">
          {progress}
        </p>
        <p class="sums__sr" aria-live="polite">
          {wrong && t("sums.sum", { n: String(sumOf(data, wrong.r)) })}
        </p>
      </div>
      <Board
        w={w}
        h={h}
        pad={PAD}
        label={t("sums.board")}
        rootRef={rootRef}
        renderCell={(x, y) => (
          <g
            class={solved ? "sums__pop is-solved" : "sums__pop"}
            style={{ "--i": String(x + y) }}
          >
            <Digit n={data.rows[y]?.[x] ?? ""} />
          </g>
        )}
        cellProps={review ? undefined : (x, y) => cellProps(x, y) as CellAttrs}
        over={
          // The badge sits at the top, on the side away from the finger.
          liveRect && live ? (
            <SumBadge
              x={live.b.x < live.a.x ? liveRect.x + liveRect.w : liveRect.x}
              y={liveRect.y}
              n={sumOf(data, liveRect)}
            />
          ) : (
            wrong && (
              <g key={wrong.n} class="sums__wrong">
                <SumBadge
                  x={wrong.r.x}
                  y={wrong.r.y}
                  n={sumOf(data, wrong.r)}
                  wrong
                />
              </g>
            )
          )
        }
      >
        {finds.map((r, i) => {
          const n = pulse && sameRect(pulse.r, r) ? pulse.n : 0;
          return (
            <g key={`${i},${n}`} class={n ? "sums__find is-new" : "sums__find"}>
              <Outline r={r} i={i} step={steps[i]} />
            </g>
          );
        })}
        {wrong && (
          <g key={`w${wrong.n}`} class="sums__wrong">
            <Outline r={wrong.r} />
          </g>
        )}
        {live && <LiveRect live={live} />}
      </Board>
    </div>
  );
}
