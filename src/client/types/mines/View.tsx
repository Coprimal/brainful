import type { RefObject } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  countsOf,
  type MinesData,
  widthOf,
} from "../../../core/types/mines-sim.ts";
import { type CellAttrs, Grid } from "../../board/Grid";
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
  closedCells,
  doneMarks,
  FLAG,
  flagged,
  type Hint,
  type Marks,
  minesLeft,
  nextHint,
  OPEN,
  openAt,
  opening,
  reviewMarks,
  solvedBy,
} from "./logic.ts";
import { Flag, Hit, Lid, Num } from "./Shapes.tsx";
import "./view.css";

// The mines board: a tap opens a cell; a long press, the right button, F or
// the switch under the board sets a flag. A mine shows for a moment, then the
// board closes to its opening; the flags stay.

addMessages({
  en: {
    "mines.board": "Minesweeper board",
    "mines.cell": "Row {row}, column {col}",
    "mines.closed": "closed",
    "mines.flag": "flag",
    "mines.none": "no mine around",
    "mines.one": "1 mine around",
    "mines.many": "{n} mines around",
    "mines.left": "Mines left: {n}",
    "mines.hit": "That was a mine. Back to the start!",
    "mines.by": "The outlined numbers tell.",
    "mines.total": "The number of mines left tells: {n}.",
    "mines.wrong": "That flag was in the wrong place.",
    "mines.tap": "A tap",
    "mines.opens": "Opens",
    "mines.flags": "Flags",
  },
  vi: {
    "mines.board": "Bàn Dò mìn",
    "mines.cell": "Hàng {row}, cột {col}",
    "mines.closed": "đóng",
    "mines.flag": "cờ",
    "mines.none": "không có mìn xung quanh",
    "mines.one": "1 mìn xung quanh",
    "mines.many": "{n} mìn xung quanh",
    "mines.left": "Mìn còn lại: {n}",
    "mines.hit": "Trúng mìn rồi. Làm lại từ đầu nhé!",
    "mines.by": "Suy ra từ các số có viền.",
    "mines.total": "Suy ra từ số mìn còn lại: {n}.",
    "mines.wrong": "Lá cờ đó đặt sai chỗ.",
    "mines.tap": "Chạm để",
    "mines.opens": "Mở ô",
    "mines.flags": "Cắm cờ",
  },
});

/** A mine just opened shows this long (ms). */
const HIT_MS = 1200;
/** A press this long sets a flag (ms). */
const LONG_MS = 380;
/** How far a press may slip off its cell, in cells. */
const SLIP = 0.35;
/** An area opens outward: this much later per cell away, and at most (ms). */
const [RING_MS, WAVE_MS] = [35, 210];

type Shot = Hint & { n: number };

export default function MinesView(props: ViewProps) {
  const { level, mode, submission, onSubmit, onCanUndo } = props;
  const { resetKey, undoKey, hintKey } = props;
  const d = level.data as MinesData;
  const h = d.rows.length;
  const w = widthOf(d);
  const t = useT();
  const review = mode === "review";
  const [marks, setMarks] = useState<Marks>(() =>
    review ? reviewMarks(d, submission) : opening(d),
  );
  const marksRef = useRef(marks);
  // The steps since the start or the last mine: no way back over one.
  const history = useRef<Marks[]>([]);
  const [hit, setHit] = useState(-1);
  const hitRef = useRef(-1);
  const timer = useRef(0);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  // What a tap does: opens, or sets a flag.
  const [flagging, setFlagging] = useState(false);
  const [hint, setHint] = useState<Shot | null>(null);
  // The flag just tapped, which keeps its cell shut.
  const [nudge, setNudge] = useState({ i: -1, n: 0 });
  // When each cell's lid goes, after the tap that opened it (ms).
  const [delays, setDelays] = useState<Readonly<Record<number, number>>>({});
  const [pressed, setPressed] = useState(-1);
  const press = useRef<{ c: Cell; timer: number } | null>(null);
  const count = useRef(0);
  const rootRef = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>;
  const counts = useMemo(() => countsOf(d), [d]);

  const live = () => !review && !solvedRef.current && hitRef.current < 0;
  const show = (next: Marks) => {
    marksRef.current = next;
    setMarks(next);
    setHint(null);
  };
  const letGo = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setPressed(-1);
  };
  const setHitAt = (i: number) => {
    hitRef.current = i;
    setHit(i);
  };
  /** The board closes again after a mine; the flags stay. */
  const closeUp = () => {
    window.clearTimeout(timer.current);
    if (hitRef.current < 0) return;
    setHitAt(-1);
    show(opening(d, marksRef.current));
  };
  const commit = (next: Marks) => {
    if (next === marksRef.current) return;
    history.current.push(marksRef.current);
    show(next);
  };

  const flag = (i: number) => {
    if (live()) commit(flagged(marksRef.current, i));
  };
  const open = (i: number) => {
    if (!live()) return;
    const got = openAt(d, marksRef.current, i);
    if (got.kind === "none") {
      if (marksRef.current[i] === FLAG) setNudge({ i, n: ++count.current });
      return;
    }
    if (got.kind === "mine") {
      history.current = [];
      onCanUndo(false);
      setHint(null);
      setHitAt(i);
      timer.current = window.setTimeout(closeUp, HIT_MS);
      return;
    }
    const far = (j: number) =>
      Math.max(
        Math.abs((j % w) - (i % w)),
        Math.abs(Math.floor(j / w) - Math.floor(i / w)),
      );
    const waits = got.cells.map((j) => [
      j,
      Math.min(far(j) * RING_MS, WAVE_MS),
    ]);
    setDelays((old) => ({ ...old, ...Object.fromEntries(waits) }));
    commit(got.marks);
    if (!solvedBy(d, got.marks)) return;
    if (!onSubmit({ mines: closedCells(got.marks) }).ok) return;
    solvedRef.current = true;
    setSolved(true);
  };

  const undo = () => {
    closeUp();
    const prev = live() ? history.current.pop() : undefined;
    if (!prev) return;
    letGo();
    show(prev);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!review || solvedRef.current) return;
    window.clearTimeout(timer.current);
    letGo();
    setHitAt(-1);
    show(reviewMarks(d, submission));
  }, [review, d, submission]); // eslint-disable-line

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    window.clearTimeout(timer.current);
    letGo();
    history.current = [];
    solvedRef.current = false;
    setSolved(false);
    setHitAt(-1);
    show(opening(d));
  }, [resetKey]); // eslint-disable-line

  const lastUndo = useRef(undoKey);
  useEffect(() => {
    if (undoKey === lastUndo.current) return;
    lastUndo.current = undoKey;
    undo();
  }, [undoKey]); // eslint-disable-line

  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    letGo();
    closeUp();
    if (!live()) return;
    const next = nextHint(d, marksRef.current);
    if (!next) return;
    if (next.kind === "open") open(next.i);
    else flag(next.i);
    if (!solvedRef.current) setHint({ ...next, n: ++count.current });
  }, [hintKey]); // eslint-disable-line

  useEffect(() => {
    onCanUndo(!review && !solved && history.current.length > 0);
  }, [marks, review, solved, onCanUndo]);

  const focusCell = ({ x, y }: Cell) => {
    // The roving focus follows, so the arrows go on from the tapped cell.
    rootRef.current
      ?.querySelector<SVGElement>(`[data-x="${x}"][data-y="${y}"]`)
      ?.focus({ preventScroll: true });
  };

  // The press dips the lid; the release opens, so that there is time for a
  // long press or to slide off.
  useBoardPointer(rootRef, {
    cols: w,
    rows: h,
    enabled: !review,
    onDown: (c, kind) => {
      letGo();
      focusCell(c);
      const i = c.y * w + c.x;
      if (!live() || marksRef.current[i] === OPEN) return;
      setPressed(i);
      const wait = window.setTimeout(() => {
        letGo();
        tick(kind);
        flag(i);
      }, LONG_MS);
      press.current = { c, timer: wait };
    },
    onTrack: (p: Point) => {
      const c = press.current?.c;
      if (!c) return;
      const off = Math.max(
        Math.abs(p.x - c.x - 0.5),
        Math.abs(p.y - c.y - 0.5),
      );
      if (off > 0.5 + SLIP) letGo();
    },
    onUp: () => {
      const c = press.current?.c;
      letGo();
      if (!c) return;
      const i = c.y * w + c.x;
      if (flagging) flag(i);
      else open(i);
    },
  });

  // The right button flags (the board pointer takes the left one only).
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 2) return;
    const el = rootRef.current;
    if (!el || !live()) return;
    const at = { x: e.clientX, y: e.clientY };
    const c = cellAt(el.getBoundingClientRect(), at, w, h);
    if (!c) return;
    e.preventDefault();
    letGo();
    focusCell(c);
    flag(c.y * w + c.x);
  };

  const around = (n: number) =>
    n === 0
      ? t("mines.none")
      : n === 1
        ? t("mines.one")
        : t("mines.many", { n: String(n) });
  const keys = useBoardKeys({
    cols: w,
    rows: h,
    label: (x, y) => {
      const i = y * w + x;
      const cell = t("mines.cell", { row: String(y + 1), col: String(x + 1) });
      const m = marks[i];
      const what =
        m === OPEN
          ? around(counts[i] ?? 0)
          : t(m === FLAG ? "mines.flag" : "mines.closed");
      return `${cell}: ${what}`;
    },
    // As a tap, so the switch counts here too; F always flags (below).
    onActivate: (c) => (flagging ? flag : open)(c.y * w + c.x),
    onUndo: undo,
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      if (!e.repeat) flag(keys.focus.y * w + keys.focus.x);
      return;
    }
    // Held down, it would set a flag and take it away again and again.
    if (e.repeat && (e.key === " " || e.key === "Enter")) e.preventDefault();
    else keys.onKeyDown(e);
  };

  // Solved: the mines left without a flag get theirs.
  const shown = solved ? doneMarks(d) : marks;
  const renderCell = (x: number, y: number) => {
    const i = y * w + x;
    const m = shown[i];
    if (i === hit) return <Hit />;
    const lid = [
      m === OPEN && "is-open",
      i === pressed && "is-pressed",
      (review || solved) && "is-done",
    ];
    return (
      <g style={{ "--d": `${delays[i] ?? 0}ms` }}>
        <Lid class={lid.filter(Boolean).join(" ")} />
        {m === OPEN && (
          <g class="mines__num">
            <Num n={counts[i] ?? 0} />
          </g>
        )}
        {m === FLAG && (
          <g
            key={nudge.i === i ? nudge.n : 0}
            class={nudge.i === i ? "mines__flag is-nudged" : "mines__flag"}
          >
            <Flag />
          </g>
        )}
        {hint?.by.includes(i) && (
          <rect
            class="mines__by"
            x={0.07}
            y={0.07}
            width={0.86}
            height={0.86}
            rx={0.13}
          />
        )}
        {hint?.i === i && (
          <rect
            key={hint.n}
            class="mines__hint"
            x={0.05}
            y={0.05}
            width={0.9}
            height={0.9}
            rx={0.13}
          />
        )}
      </g>
    );
  };

  const left = String(minesLeft(d, shown));
  const note =
    hit >= 0
      ? t("mines.hit")
      : hint?.kind === "unflag"
        ? t("mines.wrong")
        : hint?.step === 4
          ? t("mines.total", { n: left })
          : hint?.by.length
            ? t("mines.by")
            : "";
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: key and pointer events bubble from the board inside
    <div
      class="mines"
      data-state={review ? "review" : "play"}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      // The system took the press away: it is no tap (before the board's own
      // listener, which ends the press as a release does).
      onPointerCancelCapture={letGo}
      onContextMenu={(e) => {
        if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
        e.preventDefault();
        // Ctrl-click on a Mac: a press of the left button, then the menu.
        const c = press.current?.c;
        letGo();
        if (c) flag(c.y * w + c.x);
      }}
    >
      <p class={hit >= 0 ? "mines__note is-hit" : "mines__note"} role="status">
        {note || t("mines.left", { n: left })}
      </p>
      <div class={hit >= 0 ? "mines__board anim-shake" : "mines__board"}>
        <Grid
          w={w}
          h={h}
          label={t("mines.board")}
          rootRef={rootRef}
          renderCell={renderCell}
          cellProps={
            review ? undefined : (x, y) => keys.cellProps(x, y) as CellAttrs
          }
        />
      </div>
      {!review && !solved && (
        <div class="mines__switch" dir="auto">
          <span id="mines-tap">{t("mines.tap")}</span>
          <fieldset aria-labelledby="mines-tap">
            {[false, true].map((on) => (
              <button
                key={String(on)}
                type="button"
                aria-pressed={flagging === on}
                onClick={() => setFlagging(on)}
              >
                <svg viewBox="0 0 1 1" aria-hidden="true">
                  <Lid class={on ? "" : "is-half"} />
                  {on ? <Flag /> : <Num n={1} />}
                </svg>
                {t(on ? "mines.flags" : "mines.opens")}
              </button>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
