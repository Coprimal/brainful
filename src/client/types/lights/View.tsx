import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { LightsData } from "../../../core/types/lights-sim.ts";
import { Grid as Board, type CellAttrs } from "../../board/Grid";
import { useBoardKeys } from "../../board/keys";
import { type Cell, useBoardPointer } from "../../board/pointer";
import { boardSize, CELL_FLOOR, fitWidth, GRID_PAD } from "../../board/size";
import { addMessages, useT } from "../../i18n";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  addTap,
  atCap,
  boardOf,
  hintFrom,
  reviewTaps,
  solvedBy,
  submissionOf,
  tapsLeft,
  targetOf,
} from "./logic.ts";
import { GoalPicture, Lantern } from "./Shapes.tsx";
import "./view.css";

addMessages({
  en: {
    "lights.board": "Lanterns board",
    "lights.cell": "Row {row}, column {col}",
    "lights.lit": "lit",
    "lights.dark": "dark",
    "lights.goalLit": "goal lit",
    "lights.goalDark": "goal dark",
    "lights.goal": "Goal",
    "lights.taps": "Taps: {n}",
    "lights.left": "{n} taps left",
    "lights.leftOne": "1 tap left",
    "lights.cap": "No taps left. Undo or reset to try again.",
    "lights.stuck":
      "The goal can't be reached with the taps left. Undo or reset.",
  },
  vi: {
    "lights.board": "Bàn Đèn lồng",
    "lights.cell": "Hàng {row}, cột {col}",
    "lights.lit": "đang sáng",
    "lights.dark": "đang tắt",
    "lights.goalLit": "mục tiêu sáng",
    "lights.goalDark": "mục tiêu tắt",
    "lights.goal": "Mục tiêu",
    "lights.taps": "Lần chạm: {n}",
    "lights.left": "Còn {n} lần chạm",
    "lights.leftOne": "Còn 1 lần chạm",
    "lights.cap": "Hết lượt chạm. Hãy hoàn tác hoặc làm lại.",
    "lights.stuck":
      "Không thể đạt mục tiêu với số lần chạm còn lại. Hãy hoàn tác hoặc làm lại.",
  },
});

/** Goal picture size: px per lantern. */
const GOAL_CELL = 12;

// A counter for keyed one-shot animations (hint ring, cap line).
type Shot = { i: number; n: number };

/** A ring on a lantern to tap. */
const HintRing = () => (
  <rect
    class="lights__hint"
    x={0.08}
    y={0.08}
    width={0.84}
    height={0.84}
    rx={0.18}
  />
);

export default function LightsView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const { onHintIdle } = props;
  const data = level.data as LightsData;
  const { w, h } = data;
  const t = useT();
  const review = mode === "review";
  const [taps, setTaps] = useState<readonly number[]>(() =>
    review ? reviewTaps(data, props.submission) : [],
  );
  const tapsRef = useRef<readonly number[]>(taps);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  // The hinted lantern (a ring until the next tap), the lantern under a
  // press, and a refused tap at the cap (the line fades in again).
  const [hinted, setHinted] = useState<Shot | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);
  const [refused, setRefused] = useState(0);
  const count = useRef(0);
  // The boards (their taps) a hint was shown on since the last reset.
  const hintedAt = useRef(new Set<string>());
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;

  const show = (next: readonly number[]) => {
    tapsRef.current = next;
    setTaps(next);
  };
  const markSolved = (on: boolean) => {
    solvedRef.current = on;
    setSolved(on);
  };

  /** A tap on lantern i: it and its neighbours flip at once. */
  const tapCell = (i: number) => {
    if (review || solvedRef.current) return;
    const prev = tapsRef.current;
    const next = addTap(data, prev, i);
    if (next === prev) {
      if (atCap(data, prev.length)) setRefused((r) => r + 1);
      return;
    }
    show(next);
    setHinted(null);
    if (!solvedBy(data, next)) return;
    if (onSubmit(submissionOf(data, next)).ok) markSolved(true);
    else setShake(true);
  };

  const undo = () => {
    if (review) return;
    const prev = tapsRef.current;
    if (prev.length === 0) return;
    show(prev.slice(0, -1));
    setHinted(null);
  };

  // Review shows the solved board with no input; leaving it for play never happens.
  useEffect(() => {
    if (review) show(reviewTaps(data, props.submission));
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
    setHinted(null);
    hintedAt.current.clear();
    setPressed(null);
    setRefused(0);
  }, [resetKey]); // eslint-disable-line

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]); // eslint-disable-line

  // Each Hint press rings one lantern of the shortest way to the goal (it
  // does not tap it); with no way left within the cap, a toast says so.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (review || solvedRef.current) return;
    const used = tapsRef.current;
    const hnt = hintFrom(data, boardOf(data, used), used.length);
    if (hnt?.kind === "cell") {
      setHinted({ i: hnt.i, n: ++count.current });
      hintedAt.current.add(used.join());
    } else if (hnt?.kind === "stuck") {
      setHinted(null);
      toast(t("lights.stuck"));
    }
  }, [hintKey]); // eslint-disable-line

  // A stuck board has no hint, and the same board always the same one.
  useEffect(() => {
    onHintIdle(
      !review &&
        !solved &&
        (hintedAt.current.has(taps.join()) ||
          hintFrom(data, boardOf(data, taps), taps.length)?.kind === "stuck"),
    );
  }, [taps, hinted, review, solved, data, onHintIdle]);

  useEffect(() => {
    onCanUndo(!review && taps.length > 0);
  }, [taps, review, onCanUndo]);

  // An admin's solution: the starting board, the lanterns to tap ringed.
  const board = useMemo(
    () => boardOf(data, props.revealed ? [] : taps),
    [data, taps, props.revealed],
  );
  const goal = useMemo(() => targetOf(data), [data]);
  const capped = data.maxTaps !== undefined;
  const left = tapsLeft(data, taps.length);
  const stuck = !review && !solved && atCap(data, taps.length);

  const focusCell = (x: number, y: number) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };

  // A tap is a press and a release on the same lantern; a press that slides
  // into another cell does nothing (no painting across lanterns).
  const press = useRef<Cell | null>(null);
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c) => {
      focusCell(c.x, c.y);
      press.current = null;
      if (solvedRef.current) return;
      press.current = c;
      setPressed(c.y * w + c.x);
    },
    onEnter: () => {
      press.current = null;
      setPressed(null);
    },
    // Sliding off the board (no cell to enter) cancels the press too.
    onTrack: (pt) => {
      const c = press.current;
      if (!c || (Math.floor(pt.x) === c.x && Math.floor(pt.y) === c.y)) return;
      press.current = null;
      setPressed(null);
    },
    onUp: () => {
      const c = press.current;
      press.current = null;
      setPressed(null);
      if (c) tapCell(c.y * w + c.x);
    },
  });

  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const i = y * w + x;
      return [
        t("lights.cell", { row: String(y + 1), col: String(x + 1) }),
        t(board[i] ? "lights.lit" : "lights.dark"),
        t(goal[i] ? "lights.goalLit" : "lights.goalDark"),
      ].join(", ");
    },
    onActivate: (c) => tapCell(c.y * w + c.x),
    // Backspace takes the last tap back, like the Undo button.
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    keys.onKeyDown(e);
  };

  const renderCell = (x: number, y: number) => {
    const i = y * w + x;
    let cls = "lights__lantern";
    if (pressed === i) cls += " is-pressed";
    if (solved) cls += " is-solved";
    return (
      <>
        <g class={cls} style={{ "--i": String(x + y) }}>
          <Lantern on={board[i] ?? false} />
        </g>
        {props.revealed && taps.includes(i) && <HintRing />}
        {/* Over the lantern and its glow; keyed so each press pulses anew */}
        {hinted?.i === i && !review && <HintRing key={hinted.n} />}
      </>
    );
  };

  const remaining =
    left === 1 ? t("lights.leftOne") : t("lights.left", { n: String(left) });

  const { cell } = boardSize(w, h, Number.POSITIVE_INFINITY);
  // As wide as its Grid at any time, also when that follows the room
  const boardW = fitWidth(
    Math.round((w + 2 * GRID_PAD) * cell),
    CELL_FLOOR * w,
    (w + 2 * GRID_PAD) / (h + 2 * GRID_PAD),
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key events bubble from the focusable cells inside
    <div
      class={shake ? "lights anim-shake" : "lights"}
      data-state={review ? "review" : "play"}
      style={{ "--lights-board-w": boardW }}
      onKeyDown={onKeyDown}
      onAnimationEnd={(e) => {
        if (e.animationName === "shake") setShake(false);
      }}
    >
      <div class="lights__side">
        {/* The picture is drawn for the eye; each cell's label says its goal */}
        <figure class="lights__goal">
          <GoalPicture w={w} h={h} rows={data.target} cell={GOAL_CELL} />
          <figcaption class="lights__goal-label">{t("lights.goal")}</figcaption>
        </figure>
        {!review && (
          <div class="lights__status" dir="auto">
            <p class="lights__count" aria-live="polite">
              {t("lights.taps", { n: String(taps.length) })}
              {capped && <span class="lights__left">{remaining}</span>}
            </p>
            {capped && (
              <p class="lights__line" aria-live="polite">
                {stuck && (
                  <span key={refused} class="lights__cap">
                    {t("lights.cap")}
                  </span>
                )}
              </p>
            )}
          </div>
        )}
      </div>
      <div class="lights__board">
        <Board
          w={w}
          h={h}
          label={t("lights.board")}
          rootRef={rootRef}
          renderCell={renderCell}
          cellProps={
            review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
          }
        />
      </div>
    </div>
  );
}
